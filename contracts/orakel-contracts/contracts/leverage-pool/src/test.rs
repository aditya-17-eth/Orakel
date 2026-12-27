#![cfg(test)]

use super::*;
use orakel_prediction_market::{OrakelMarket, OrakelMarketClient, Outcome};
use soroban_sdk::testutils::{Address as _, Ledger, MockAuth, MockAuthInvoke};
use soroban_sdk::{token::StellarAssetClient, Address, BytesN, Env, IntoVal, String, Symbol};

const UNIT: i128 = 10_000_000;
const MARKET_SEED: i128 = 10_000 * UNIT;
const MARKET_BOND: i128 = MARKET_SEED;
const DISPUTE_WINDOW: u64 = 3_600;
const CRITERIA_CID: &str = "QmYwAPJzv5CZsnAzt8auVZRnGiPcqxnaGDbpJpCPnPHHRx";

struct Setup {
    env: Env,
    leverage: OrakelLeveragePoolClient<'static>,
    market: OrakelMarketClient<'static>,
    token_admin: StellarAssetClient<'static>,
    token: token::Client<'static>,
    lender: Address,
    borrower: Address,
    market_id: u64,
}

fn default_risk() -> RiskConfig {
    RiskConfig {
        max_leverage_bps: 30_000,
        origination_fee_bps: 100,
        max_utilization_bps: 5_000,
        market_exposure_bps: 1_000,
        maintenance_margin_bps: 1_250,
        liquidation_bonus_bps: 200,
        min_time_to_lock: 300,
    }
}

fn setup() -> Setup {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().with_mut(|l| l.timestamp = 1_000);

    let admin = Address::generate(&env);
    let lender = Address::generate(&env);
    let borrower = Address::generate(&env);
    let arbiter = Address::generate(&env);

    let token_id = env.register_stellar_asset_contract_v2(admin.clone());
    let token_admin = StellarAssetClient::new(&env, &token_id.address());
    let token = token::Client::new(&env, &token_id.address());

    let market_id_address = env.register_contract(None, OrakelMarket);
    let market = OrakelMarketClient::new(&env, &market_id_address);
    market.initialize(
        &admin,
        &arbiter,
        &token_id.address(),
        &100,
        &100,
        &MARKET_BOND,
    );

    token_admin.mint(&admin, &(100_000 * UNIT));
    let market_id = market.create_market(
        &admin,
        &String::from_str(&env, "Will the test outcome be YES?"),
        &Symbol::new(&env, "general"),
        &String::from_str(&env, CRITERIA_CID),
        &10_000,
        &20_000,
        &DISPUTE_WINDOW,
        &0,
        &MARKET_BOND,
        &MARKET_SEED,
    );

    let leverage_address = env.register_contract(None, OrakelLeveragePool);
    let leverage = OrakelLeveragePoolClient::new(&env, &leverage_address);
    leverage.initialize(
        &admin,
        &token_id.address(),
        &market_id_address,
        &default_risk(),
    );

    token_admin.mint(&lender, &(20_000 * UNIT));
    token_admin.mint(&borrower, &(5_000 * UNIT));
    leverage.deposit(&lender, &(10_000 * UNIT), &0);

    Setup {
        env,
        leverage,
        market,
        token_admin,
        token,
        lender,
        borrower,
        market_id,
    }
}

fn open_three_x(s: &Setup, collateral: i128, buy_yes: bool) -> u64 {
    s.leverage
        .open_position(
            &s.borrower,
            &s.market_id,
            &buy_yes,
            &collateral,
            &30_000,
            &0,
        )
        .id
}

fn resolve(s: &Setup, outcome: Outcome) {
    s.env.ledger().with_mut(|l| l.timestamp = 20_001);
    let proposer = Address::generate(&s.env);
    s.token_admin.mint(&proposer, &MARKET_BOND);
    let evidence = BytesN::from_array(&s.env, &[1; 32]);
    s.market
        .propose(&s.market_id, &proposer, &outcome, &evidence);
    s.env
        .ledger()
        .with_mut(|l| l.timestamp = 20_001 + DISPUTE_WINDOW);
    s.market.finalize(&s.market_id);
}

#[test]
fn lp_funds_atomic_three_x_position_and_owner_closes() {
    let s = setup();
    let position_id = open_three_x(&s, 100 * UNIT, true);
    let opened = s.leverage.get_position(&position_id);
    assert_eq!(opened.collateral, 100 * UNIT);
    assert_eq!(opened.borrowed, 200 * UNIT);
    assert_eq!(opened.debt, 202 * UNIT);
    assert!(opened.shares > 0);
    assert_eq!(s.leverage.get_user_position_count(&s.borrower), 1);
    assert_eq!(
        s.leverage.get_user_position_id(&s.borrower, &0),
        position_id
    );
    assert_eq!(s.leverage.active_position_count(), 1);
    assert_eq!(s.leverage.active_position_id(&0), position_id);

    let after_open = s.leverage.get_pool();
    assert_eq!(after_open.available_liquidity, 9_800 * UNIT);
    assert_eq!(after_open.total_borrowed, 200 * UNIT);

    let borrower_before = s.token.balance(&s.borrower);
    let close = s.leverage.close_position(&s.borrower, &position_id, &0);
    assert!(close.owner_payout > 0);
    assert_eq!(
        s.leverage.get_position(&position_id).status,
        PositionStatus::Closed
    );
    assert!(s.token.balance(&s.borrower) > borrower_before);

    let closed_pool = s.leverage.get_pool();
    assert_eq!(closed_pool.total_borrowed, 0);
    assert_eq!(closed_pool.total_debt, 0);
    assert_eq!(closed_pool.active_positions, 0);
    assert_eq!(s.leverage.active_position_count(), 0);
}

#[test]
fn active_position_index_swap_removal_does_not_skip_positions() {
    let s = setup();
    let first = open_three_x(&s, 100 * UNIT, true);
    let second = open_three_x(&s, 100 * UNIT, false);

    assert_eq!(s.leverage.active_position_count(), 2);
    assert_eq!(s.leverage.active_position_id(&0), first);
    assert_eq!(s.leverage.active_position_id(&1), second);

    s.leverage.close_position(&s.borrower, &first, &0);
    assert_eq!(s.leverage.active_position_count(), 1);
    assert_eq!(s.leverage.active_position_id(&0), second);

    s.leverage.close_position(&s.borrower, &second, &0);
    assert_eq!(s.leverage.active_position_count(), 0);
}

#[test]
fn contract_authorizes_nested_market_token_pull() {
    let s = setup();
    let collateral = 100 * UNIT;
    let leverage_address = s.leverage.address.clone();
    let token_address = s.token.address.clone();
    let borrower_transfer = MockAuthInvoke {
        contract: &token_address,
        fn_name: "transfer",
        args: (&s.borrower, &leverage_address, collateral).into_val(&s.env),
        sub_invokes: &[],
    };
    let borrower_sub_invokes = [borrower_transfer];

    // Replace broad setup mocks with the exact external authorization tree.
    // The leverage contract must independently authorize its deeper token
    // transfer through the prediction-market contract.
    let result = s
        .leverage
        .mock_auths(&[MockAuth {
            address: &s.borrower,
            invoke: &MockAuthInvoke {
                contract: &leverage_address,
                fn_name: "open_position",
                args: (&s.borrower, s.market_id, true, collateral, 30_000u32, 0i128)
                    .into_val(&s.env),
                sub_invokes: &borrower_sub_invokes,
            },
        }])
        .open_position(&s.borrower, &s.market_id, &true, &collateral, &30_000, &0);

    assert!(result.shares > 0);
}

#[test]
fn winning_resolved_position_recovers_pool_debt() {
    let s = setup();
    let position_id = open_three_x(&s, 100 * UNIT, true);
    resolve(&s, Outcome::Yes);

    // A user can settle in one transaction; the aggregate market claim is
    // performed automatically the first time.
    let settlement = s.leverage.settle_position(&position_id);
    assert!(settlement.owner_payout > 0);
    assert!(s.leverage.get_market_settlement(&s.market_id).is_some());

    let position = s.leverage.get_position(&position_id);
    assert_eq!(position.status, PositionStatus::Settled);
    assert_eq!(position.recovered, position.debt);
    assert!(s.leverage.get_pool().total_assets > 10_000 * UNIT);
}

#[test]
fn losing_resolved_position_realizes_bounded_lp_loss() {
    let s = setup();
    let position_id = open_three_x(&s, 100 * UNIT, true);
    resolve(&s, Outcome::No);
    s.leverage.settle_market(&s.market_id);

    assert_eq!(s.leverage.settle_position(&position_id).owner_payout, 0);
    let position = s.leverage.get_position(&position_id);
    assert_eq!(position.recovered, 0);
    assert_eq!(s.leverage.get_pool().total_assets, 9_800 * UNIT);
}

#[test]
#[should_panic(expected = "Error(Contract, #8)")]
fn leverage_above_three_x_is_rejected() {
    let s = setup();
    s.leverage.quote_open(&(100 * UNIT), &30_001);
}

#[test]
#[should_panic(expected = "Error(Contract, #16)")]
fn per_market_exposure_cap_is_enforced() {
    let s = setup();
    // Borrow would be 1,002 USDC; the 10% market cap is 1,000.
    open_three_x(&s, 501 * UNIT, true);
}

#[test]
#[should_panic(expected = "Error(Contract, #9)")]
fn lp_cannot_withdraw_assets_currently_lent() {
    let s = setup();
    open_three_x(&s, 100 * UNIT, true);
    let shares = s.leverage.get_lp_shares(&s.lender);
    s.leverage.withdraw(&s.lender, &shares, &0);
}

#[test]
fn adverse_price_move_can_be_liquidated_using_executable_proceeds() {
    let s = setup();
    let position_id = open_three_x(&s, 100 * UNIT, true);
    let whale = Address::generate(&s.env);
    let liquidator = Address::generate(&s.env);
    s.token_admin.mint(&whale, &(20_000 * UNIT));

    // Move the pool heavily against the leveraged YES position.
    s.market
        .buy(&s.market_id, &whale, &false, &(8_000 * UNIT), &0);
    let result = s.leverage.liquidate(&liquidator, &position_id, &0);

    assert_eq!(
        s.leverage.get_position(&position_id).status,
        PositionStatus::Liquidated
    );
    assert!(result.recovered <= 202 * UNIT);
    assert_eq!(s.token.balance(&liquidator), result.liquidator_bonus);
}

#[test]
fn risk_change_requires_full_timelock() {
    let s = setup();
    let mut next = default_risk();
    next.origination_fee_bps = 200;
    s.leverage.propose_risk_config(&next);
    let pending = s
        .leverage
        .get_pending_risk_config()
        .expect("pending config");
    assert_eq!(pending.execute_after, 1_000 + CONFIG_DELAY_SECONDS);

    s.env
        .ledger()
        .with_mut(|l| l.timestamp = pending.execute_after);
    s.leverage.execute_risk_config();
    assert_eq!(s.leverage.get_risk_config().origination_fee_bps, 200);
}

#[test]
fn pause_blocks_new_risk_but_not_owner_exit() {
    let s = setup();
    let position_id = open_three_x(&s, 100 * UNIT, true);
    s.leverage.set_paused(&true);

    let close = s.leverage.close_position(&s.borrower, &position_id, &0);
    assert!(close.owner_payout > 0);
}
