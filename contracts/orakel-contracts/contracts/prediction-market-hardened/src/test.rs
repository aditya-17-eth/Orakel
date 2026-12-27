#![cfg(test)]

use super::*;
use soroban_sdk::testutils::storage::Persistent as _;
use soroban_sdk::testutils::{
    Address as _, EnvTestConfig, Events, Ledger, MockAuth, MockAuthInvoke,
};
use soroban_sdk::{token::StellarAssetClient, Address, Env, IntoVal, String, Symbol, TryFromVal};

const UNIT: i128 = 10_000_000; // 1 USDC at 7 decimals
const BOND: i128 = 1_000 * UNIT;
const SEED: i128 = 1_000 * UNIT;
const DISPUTE_WINDOW: u64 = 3_600;
const CRITERIA_CID: &str = "QmYwAPJzv5CZsnAzt8auVZRnGiPcqxnaGDbpJpCPnPHHRx";

struct Setup {
    env: Env,
    contract: OrakelMarketClient<'static>,
    token_admin: StellarAssetClient<'static>,
    token: token::Client<'static>,
    admin: Address,
    arbiter: Address,
}

fn setup() -> Setup {
    setup_with_config(EnvTestConfig::default())
}

// Cases with many independent ledgers assert balances directly. Avoid writing
// a second set of full host snapshots for every parameter combination.
fn scenario() -> Setup {
    setup_with_config(EnvTestConfig {
        capture_snapshot_at_drop: false,
    })
}

fn setup_with_config(config: EnvTestConfig) -> Setup {
    let env = Env::new_with_config(config);
    env.mock_all_auths();
    env.ledger().with_mut(|l| l.timestamp = 1_000);

    let admin = Address::generate(&env);
    let arbiter = Address::generate(&env);

    let token_id = env.register_stellar_asset_contract_v2(admin.clone());
    let token_admin = StellarAssetClient::new(&env, &token_id.address());
    let token = token::Client::new(&env, &token_id.address());

    let contract_id = env.register_contract(None, OrakelMarket);
    let contract = OrakelMarketClient::new(&env, &contract_id);

    // 1% protocol fee, 1% LP fee.
    contract.initialize(&admin, &arbiter, &token_id.address(), &100, &100, &BOND);

    token_admin.mint(&admin, &(100_000 * UNIT));

    Setup {
        env,
        contract,
        token_admin,
        token,
        admin,
        arbiter,
    }
}

fn create_default_market(s: &Setup) -> u64 {
    s.contract.create_market(
        &s.admin,
        &String::from_str(&s.env, "Will Team A beat Team B?"),
        &Symbol::new(&s.env, "football"),
        &String::from_str(&s.env, CRITERIA_CID),
        &10_000u64,      // lock_time
        &20_000u64,      // resolve_time
        &DISPUTE_WINDOW, // dispute_window
        &(500 * UNIT),   // position_cap
        &BOND,
        &SEED,
    )
}

fn fund(s: &Setup, who: &Address, amount: i128) {
    s.token_admin.mint(who, &amount);
}

fn warp(s: &Setup, t: u64) {
    s.env.ledger().with_mut(|l| l.timestamp = t);
}

fn commitment(s: &Setup) -> BytesN<32> {
    BytesN::from_array(&s.env, &[0x42; 32])
}

#[test]
fn happy_path_buy_propose_finalize_claim() {
    let s = setup();
    let id = create_default_market(&s);
    let alice = Address::generate(&s.env);
    fund(&s, &alice, 1_000 * UNIT);

    // Alice buys YES with 100 USDC.
    let shares = s.contract.buy(&id, &alice, &true, &(100 * UNIT), &0);
    assert!(shares > 100 * UNIT); // YES cheaper than 1.0 pre-resolution
    let price = s.contract.yes_price_bps(&id);
    assert!(price > 5_000); // buying YES pushed the price above 50%

    // Match ends; keeper proposes YES.
    warp(&s, 20_001);
    let keeper = Address::generate(&s.env);
    fund(&s, &keeper, BOND);
    s.contract
        .propose(&id, &keeper, &Outcome::Yes, &commitment(&s));

    // Window passes undisputed; anyone finalizes; keeper's bond returned.
    warp(&s, 20_001 + DISPUTE_WINDOW);
    s.contract.finalize(&id);
    assert_eq!(s.token.balance(&keeper), BOND);

    // Alice claims 1 USDC per YES share.
    let payout = s.contract.claim(&id, &alice);
    assert_eq!(payout, shares);
    // She spent 100, got back more than 100.
    assert!(s.token.balance(&alice) > 1_000 * UNIT - 100 * UNIT + 100 * UNIT - UNIT);

    // Admin (sole LP) redeems the pool.
    let lp_payout = s.contract.claim_lp(&id, &s.admin);
    assert!(lp_payout > 0);

    // Solvency: contract still covers everything outstanding (dust only left).
    let m = s.contract.get_market(&id);
    assert_eq!(m.collateral_locked, 912); // permanent LP share + integer dust
    assert_eq!(
        s.token.balance(&s.contract.address),
        m.collateral_locked + UNIT
    );
    assert_eq!(m.evidence_hash, Some(commitment(&s).into()));
}

#[test]
fn dispute_overturns_bad_proposal() {
    let s = setup();
    let id = create_default_market(&s);
    let alice = Address::generate(&s.env);
    fund(&s, &alice, 1_000 * UNIT);
    s.contract.buy(&id, &alice, &false, &(50 * UNIT), &0); // Alice holds NO

    warp(&s, 20_001);
    let liar = Address::generate(&s.env);
    fund(&s, &liar, BOND);
    s.contract
        .propose(&id, &liar, &Outcome::Yes, &commitment(&s)); // wrong outcome

    let watcher = Address::generate(&s.env);
    fund(&s, &watcher, BOND);
    s.contract.dispute(&id, &watcher);

    // Arbiter (multisig account) overturns to NO.
    s.contract.arbiter_resolve(&id, &Outcome::No);

    // Watcher got bond back + half the liar's bond.
    assert_eq!(s.token.balance(&watcher), BOND + BOND / 2);
    // Liar lost the whole bond.
    assert_eq!(s.token.balance(&liar), 0);

    // Alice's NO shares pay out.
    let payout = s.contract.claim(&id, &alice);
    assert!(payout > 0);
    let settled = s.contract.get_market(&id);
    assert_eq!(settled.proposed_outcome, Some(Outcome::Yes as u32));
    assert_eq!(settled.outcome, Some(Outcome::No as u32));
    assert_eq!(settled.evidence_hash, Some(commitment(&s).into()));
}

#[test]
#[should_panic(expected = "Error(Contract, #8)")] // TradingLocked
fn cannot_trade_after_lock_time() {
    let s = setup();
    let id = create_default_market(&s);
    let alice = Address::generate(&s.env);
    fund(&s, &alice, 1_000 * UNIT);
    warp(&s, 10_000); // exactly lock_time
    s.contract.buy(&id, &alice, &true, &(10 * UNIT), &0);
}

#[test]
#[should_panic(expected = "Error(Contract, #21)")] // PositionCapExceeded
fn position_cap_enforced() {
    let s = setup();
    let id = create_default_market(&s);
    let whale = Address::generate(&s.env);
    fund(&s, &whale, 10_000 * UNIT);
    s.contract.buy(&id, &whale, &true, &(400 * UNIT), &0);
    s.contract.buy(&id, &whale, &true, &(101 * UNIT), &0); // 501 > 500 cap
}

#[test]
#[should_panic(expected = "Error(Contract, #11)")] // TooEarlyToPropose
fn cannot_propose_before_resolve_time() {
    let s = setup();
    let id = create_default_market(&s);
    let keeper = Address::generate(&s.env);
    fund(&s, &keeper, BOND);
    warp(&s, 15_000); // after lock, before resolve_time
    s.contract
        .propose(&id, &keeper, &Outcome::Yes, &commitment(&s));
}

#[test]
#[should_panic(expected = "Error(Contract, #14)")] // DisputeWindowOpen
fn cannot_finalize_during_window() {
    let s = setup();
    let id = create_default_market(&s);
    warp(&s, 20_001);
    let keeper = Address::generate(&s.env);
    fund(&s, &keeper, BOND);
    s.contract
        .propose(&id, &keeper, &Outcome::Yes, &commitment(&s));
    warp(&s, 20_001 + DISPUTE_WINDOW - 1);
    s.contract.finalize(&id);
}

#[test]
#[should_panic(expected = "Error(Contract, #15)")] // DisputeWindowClosed
fn cannot_dispute_after_window() {
    let s = setup();
    let id = create_default_market(&s);
    warp(&s, 20_001);
    let keeper = Address::generate(&s.env);
    fund(&s, &keeper, BOND);
    s.contract
        .propose(&id, &keeper, &Outcome::Yes, &commitment(&s));
    warp(&s, 20_001 + DISPUTE_WINDOW);
    let d = Address::generate(&s.env);
    fund(&s, &d, BOND);
    s.contract.dispute(&id, &d);
}

#[test]
fn void_pays_half_to_both_sides() {
    let s = setup();
    let id = create_default_market(&s);
    let alice = Address::generate(&s.env);
    let bob = Address::generate(&s.env);
    fund(&s, &alice, 1_000 * UNIT);
    fund(&s, &bob, 1_000 * UNIT);
    let ya = s.contract.buy(&id, &alice, &true, &(100 * UNIT), &0);
    let nb = s.contract.buy(&id, &bob, &false, &(100 * UNIT), &0);

    warp(&s, 20_001);
    let keeper = Address::generate(&s.env);
    fund(&s, &keeper, BOND);
    s.contract
        .propose(&id, &keeper, &Outcome::Void, &commitment(&s)); // match cancelled
    warp(&s, 20_001 + DISPUTE_WINDOW);
    s.contract.finalize(&id);

    assert_eq!(s.contract.claim(&id, &alice), ya / 2);
    assert_eq!(s.contract.claim(&id, &bob), nb / 2);
}

#[test]
fn sell_roundtrip_never_profits_trader() {
    let s = setup();
    let id = create_default_market(&s);
    let alice = Address::generate(&s.env);
    fund(&s, &alice, 1_000 * UNIT);
    let start = s.token.balance(&alice);

    let shares = s.contract.buy(&id, &alice, &true, &(100 * UNIT), &0);
    let out = s.contract.sell(&id, &alice, &true, &shares, &0);
    // Fees + rounding guarantee a loss on an immediate round trip.
    assert!(out < 100 * UNIT);
    assert!(s.token.balance(&alice) < start);

    // AMM invariant never decreased.
    let m = s.contract.get_market(&id);
    assert!(m.yes_reserve * m.no_reserve >= SEED * SEED);
}

#[test]
fn pause_blocks_trading_but_not_exits() {
    let s = setup();
    let id = create_default_market(&s);
    let alice = Address::generate(&s.env);
    fund(&s, &alice, 1_000 * UNIT);
    let shares = s.contract.buy(&id, &alice, &true, &(100 * UNIT), &0);

    warp(&s, 20_001);
    let keeper = Address::generate(&s.env);
    fund(&s, &keeper, BOND);
    s.contract
        .propose(&id, &keeper, &Outcome::Yes, &commitment(&s));

    s.contract.set_paused(&true);

    // Exits still work while paused.
    warp(&s, 20_001 + DISPUTE_WINDOW);
    s.contract.finalize(&id);
    assert_eq!(s.contract.claim(&id, &alice), shares);
}

#[test]
#[should_panic(expected = "Error(Contract, #4)")] // Paused
fn pause_blocks_buys() {
    let s = setup();
    let id = create_default_market(&s);
    s.contract.set_paused(&true);
    let alice = Address::generate(&s.env);
    fund(&s, &alice, 1_000 * UNIT);
    s.contract.buy(&id, &alice, &true, &(10 * UNIT), &0);
}

#[test]
fn lp_add_remove_roundtrip() {
    let s = setup();
    let id = create_default_market(&s);
    let lp = Address::generate(&s.env);
    fund(&s, &lp, 1_000 * UNIT);

    let minted = s.contract.add_liquidity(&id, &lp, &(200 * UNIT));
    assert!(minted > 0);
    s.contract.remove_liquidity(&id, &lp, &minted);

    // Got back ~equal YES and NO shares (reserves were balanced).
    let pos = s.contract.get_user_position(&id, &lp);
    assert!(pos.yes > 0 && pos.no > 0);
}

#[test]
#[should_panic(expected = "Error(Contract, #27)")] // SelfDispute
fn proposer_cannot_dispute_self() {
    let s = setup();
    let id = create_default_market(&s);
    warp(&s, 20_001);
    let keeper = Address::generate(&s.env);
    fund(&s, &keeper, 2 * BOND);
    s.contract
        .propose(&id, &keeper, &Outcome::Yes, &commitment(&s));
    s.contract.dispute(&id, &keeper);
}

#[test]
fn slippage_protection_reverts() {
    let s = setup();
    let id = create_default_market(&s);
    let alice = Address::generate(&s.env);
    fund(&s, &alice, 1_000 * UNIT);
    let res = s
        .contract
        .try_buy(&id, &alice, &true, &(100 * UNIT), &(1_000 * UNIT));
    assert!(res.is_err()); // demanded impossible output
}

#[test]
fn initialize_requires_the_admins_authorization() {
    let env = Env::default();
    let admin = Address::generate(&env);
    let arbiter = Address::generate(&env);
    let token_admin = Address::generate(&env);
    let token_id = env.register_stellar_asset_contract_v2(token_admin);
    let contract_id = env.register_contract(None, OrakelMarket);
    let contract = OrakelMarketClient::new(&env, &contract_id);

    assert!(contract
        .try_initialize(&admin, &arbiter, &token_id.address(), &100, &100, &BOND,)
        .is_err());
}

#[test]
fn arbiter_rotation_is_timelocked() {
    let s = setup();
    let replacement = Address::generate(&s.env);
    s.contract.set_arbiter(&replacement);

    let pending = s.contract.get_pending_arbiter();
    assert_eq!(pending.0, Some(replacement.clone()));
    assert_eq!(pending.1, 1_000 + ARBITER_TIMELOCK);
    assert!(s.contract.try_execute_arbiter().is_err());
    assert_eq!(s.contract.get_arbiter(), s.arbiter);

    warp(&s, pending.1);
    s.contract.execute_arbiter();
    assert_eq!(s.contract.get_arbiter(), replacement);
    assert_eq!(s.contract.get_pending_arbiter(), (None, 0));
}

#[test]
fn duplicate_market_is_rejected() {
    let s = setup();
    create_default_market(&s);
    assert!(s
        .contract
        .try_create_market(
            &s.admin,
            &String::from_str(&s.env, "Will Team A beat Team B?"),
            &Symbol::new(&s.env, "football"),
            &String::from_str(&s.env, CRITERIA_CID),
            &10_000u64,
            &20_000u64,
            &DISPUTE_WINDOW,
            &(500 * UNIT),
            &BOND,
            &SEED,
        )
        .is_err());
}

#[test]
fn malformed_market_metadata_is_rejected() {
    let s = setup();
    let create = |question: &str, category: &str, criteria: &str| {
        s.contract.try_create_market(
            &s.admin,
            &String::from_str(&s.env, question),
            &Symbol::new(&s.env, category),
            &String::from_str(&s.env, criteria),
            &10_000u64,
            &20_000u64,
            &DISPUTE_WINDOW,
            &(500 * UNIT),
            &BOND,
            &SEED,
        )
    };

    assert!(create("", "football", CRITERIA_CID).is_err());
    assert!(create(" Will Team A beat Team B?", "football", CRITERIA_CID).is_err());
    assert!(create("Will Team A beat Team B?", "casino", CRITERIA_CID).is_err());
    assert!(create(
        "Will Team A beat Team B?",
        "football",
        "https://example.com"
    )
    .is_err());
}

#[test]
fn bond_must_cover_initial_liquidity() {
    let s = setup();
    assert!(s
        .contract
        .try_create_market(
            &s.admin,
            &String::from_str(&s.env, "Will the final score exceed two?"),
            &Symbol::new(&s.env, "football"),
            &String::from_str(&s.env, CRITERIA_CID),
            &10_000u64,
            &20_000u64,
            &DISPUTE_WINDOW,
            &(500 * UNIT),
            &BOND,
            &(2 * SEED),
        )
        .is_err());
}

#[test]
fn signed_maintenance_extends_position_and_lp_ttl() {
    let s = setup();
    let id = create_default_market(&s);
    let user = Address::generate(&s.env);
    fund(&s, &user, 1_000 * UNIT);
    s.contract.buy(&id, &user, &true, &(100 * UNIT), &0);
    s.contract.add_liquidity(&id, &user, &(100 * UNIT));

    s.env.ledger().with_mut(|ledger| {
        ledger.sequence_number += PERSISTENT_TTL_EXTEND - PERSISTENT_TTL_THRESHOLD + 1;
    });
    s.contract.bump_user_ttl(&id, &user);

    s.env.as_contract(&s.contract.address, || {
        let position_ttl = s
            .env
            .storage()
            .persistent()
            .get_ttl(&DataKey::Position(id, user.clone()));
        let lp_ttl = s
            .env
            .storage()
            .persistent()
            .get_ttl(&DataKey::LpShares(id, user.clone()));
        assert!(position_ttl >= PERSISTENT_TTL_EXTEND - 1);
        assert!(lp_ttl >= PERSISTENT_TTL_EXTEND - 1);
    });
}

#[test]
fn sell_rounding_preserves_product_on_both_sides() {
    for yes in [true, false] {
        let s = scenario();
        let id = create_default_market(&s);
        let trader = Address::generate(&s.env);
        fund(&s, &trader, 100 * UNIT);
        s.contract.buy(&id, &trader, &yes, &(100 * UNIT), &0);
        let m = s.contract.get_market(&id);
        let (a, b) = if yes {
            (m.yes_reserve, m.no_reserve)
        } else {
            (m.no_reserve, m.yes_reserve)
        };
        assert!(a * b >= SEED * SEED);
        // Flooring the subtracted root paid out one extra raw unit.
        let old = 5_464_861;
        assert_eq!((a + UNIT - old) * (b - old) - a * b, -5_043_841_443);
        let paid = s.contract.sell(&id, &trader, &yes, &UNIT, &0);
        assert_eq!(paid, 5_355_564); // gross 5_464_860 minus two 1% fees
        let after = s.contract.get_market(&id);
        assert_eq!(m.collateral_locked - after.collateral_locked, old - 1);
        assert!(after.yes_reserve * after.no_reserve >= a * b);
    }
}

#[test]
fn exact_and_non_square_discriminants() {
    let e = Env::default();
    for (n, expected) in [(0, 0), (1, 1), (2, 2), (15, 4), (16, 4), (17, 5)] {
        assert_eq!(ceil_sqrt(&e, n), expected);
    }
    assert_eq!(ceil_sqrt(&e, i128::MAX), 13_043_817_825_332_782_213);
}

#[test]
fn evidence_is_required_and_cannot_be_replaced() {
    let s = scenario();
    let id = create_default_market(&s);
    let keeper = Address::generate(&s.env);
    fund(&s, &keeper, 2 * BOND);
    warp(&s, 20_000);
    let proposal = symbol_short!("propose");
    // Exercise the ABI directly. The typed client cannot omit the fourth argument.
    for args in [
        (id, keeper.clone(), Outcome::Yes).into_val(&s.env),
        (
            id,
            keeper.clone(),
            Outcome::Yes,
            BytesN::from_array(&s.env, &[1; 31]),
        )
            .into_val(&s.env),
    ] {
        assert!(s
            .env
            .try_invoke_contract::<(), Error>(&s.contract.address, &proposal, args)
            .is_err());
    }
    let zero = BytesN::from_array(&s.env, &[0; 32]);
    assert_eq!(
        s.contract.try_propose(&id, &keeper, &Outcome::Yes, &zero),
        Err(Ok(Error::InvalidEvidence.into()))
    );
    assert_eq!(s.contract.get_market(&id).evidence_hash, None);
    assert_eq!(s.token.balance(&keeper), 2 * BOND);

    s.contract
        .propose(&id, &keeper, &Outcome::Yes, &commitment(&s));
    // Existing indexers expect three topics and the numeric outcome.
    let events = s.env.events().all();
    let (contract, topics, data) = events.get(events.len() - 2).unwrap();
    assert_eq!(contract, s.contract.address);
    assert_eq!(topics, (proposal, id, keeper.clone()).into_val(&s.env));
    assert_eq!(
        u32::try_from_val(&s.env, &data).unwrap(),
        Outcome::Yes as u32
    );
    let (contract, topics, data) = events.last().unwrap();
    assert_eq!(contract, s.contract.address);
    assert_eq!(topics, (symbol_short!("evidence"), id).into_val(&s.env));
    assert_eq!(
        BytesN::<32>::try_from_val(&s.env, &data).unwrap(),
        commitment(&s)
    );
    let other = BytesN::from_array(&s.env, &[1; 32]);
    assert_eq!(
        s.contract.try_propose(&id, &keeper, &Outcome::No, &other),
        Err(Ok(Error::AlreadyProposed.into()))
    );
    assert_eq!(
        s.contract.get_market(&id).evidence_hash,
        Some(commitment(&s).into())
    );
    assert_eq!(s.token.balance(&keeper), BOND);
}

#[test]
fn only_the_authorized_arbiter_can_resolve_a_challenge() {
    let s = scenario();
    let id = create_default_market(&s);
    let keeper = Address::generate(&s.env);
    let watcher = Address::generate(&s.env);
    fund(&s, &keeper, BOND);
    fund(&s, &watcher, BOND);
    warp(&s, 20_000);
    assert!(s
        .contract
        .set_auths(&[])
        .try_propose(&id, &keeper, &Outcome::Yes, &commitment(&s))
        .is_err());
    s.contract
        .propose(&id, &keeper, &Outcome::Yes, &commitment(&s));
    assert!(s
        .contract
        .set_auths(&[])
        .try_dispute(&id, &watcher)
        .is_err());
    s.contract.dispute(&id, &watcher);

    // Match a single authority and invocation instead of blanket authorization.
    // Native Stellar threshold signatures must also be verified on testnet.
    let invoke = MockAuthInvoke {
        contract: &s.contract.address,
        fn_name: "arbiter_resolve",
        args: (id, Outcome::No).into_val(&s.env),
        sub_invokes: &[],
    };
    let resolve_as = |signer: &Address| {
        s.contract
            .mock_auths(&[MockAuth {
                address: signer,
                invoke: &invoke,
            }])
            .try_arbiter_resolve(&id, &Outcome::No)
    };
    assert!(resolve_as(&s.admin).is_err());
    assert_eq!(s.contract.get_market(&id).state, MarketState::Disputed);
    assert_eq!(resolve_as(&s.arbiter), Ok(Ok(())));
    assert_eq!(s.token.balance(&watcher), BOND + BOND / 2);
    assert_eq!(s.contract.withdraw_protocol_fees(&s.admin), BOND / 2);
    assert_eq!(s.token.balance(&s.contract.address), SEED);
}

#[test]
fn lp_and_trader_claims_reconcile_in_both_orders() {
    for (outcome, price) in [
        (Outcome::Yes, 10_000),
        (Outcome::No, 0),
        (Outcome::Void, 5_000),
    ] {
        for lp_first in [true, false] {
            let s = scenario();
            let id = create_default_market(&s);
            let lp = Address::generate(&s.env);
            let trader = Address::generate(&s.env);
            let keeper = Address::generate(&s.env);
            fund(&s, &lp, 201 * UNIT);
            fund(&s, &trader, 200 * UNIT);
            fund(&s, &keeper, BOND);
            let minted = s.contract.add_liquidity(&id, &lp, &(200 * UNIT + 1));

            s.contract.buy(&id, &trader, &true, &(100 * UNIT), &0);
            s.contract.buy(&id, &trader, &false, &(100 * UNIT), &0);
            s.contract.remove_liquidity(&id, &lp, &(minted / 3));
            let before = s.contract.get_market(&id);
            assert!(before.lp_fees_accrued > 0 && before.lp_fees_accrued < 2 * UNIT);

            warp(&s, 20_000);
            s.contract.propose(&id, &keeper, &outcome, &commitment(&s));
            warp(&s, 20_000 + DISPUTE_WINDOW);
            s.contract.finalize(&id);
            let resolved = s.contract.get_market(&id);
            assert_eq!(s.contract.yes_price_bps(&id), price);
            assert_eq!(resolved.lp_fees_accrued, 0);
            assert_eq!(
                resolved.collateral_locked,
                before.collateral_locked + before.lp_fees_accrued
            );
            let pool_value = payout_for(&s.env, &before.yes_reserve, &before.no_reserve, outcome);
            assert_eq!(
                resolved.pool_payout_total,
                pool_value + before.lp_fees_accrued
            );
            let receipt = s.contract.get_resolution_receipt(&id);
            assert_eq!(receipt.initial_pool_payout, resolved.pool_payout_total);
            assert_eq!(receipt.final_outcome, outcome as u32);
            assert_eq!(s.contract.withdraw_protocol_fees(&s.admin), 2 * UNIT);

            let assert_balanced = || {
                let m = s.contract.get_market(&id);
                assert!(m.collateral_locked >= m.pool_payout_total && m.pool_payout_total >= 0);
                assert_eq!(s.token.balance(&s.contract.address), m.collateral_locked);
            };
            assert_balanced();
            let claim_shares = || {
                for who in [&trader, &lp] {
                    let p = s.contract.get_user_position(&id, who);
                    let expected = payout_for(&s.env, &p.yes, &p.no, outcome);
                    assert_eq!(s.contract.claim(&id, who), expected);
                    assert_eq!(
                        s.contract.try_claim(&id, who),
                        Err(Ok(Error::NothingToClaim.into()))
                    );
                    assert_balanced();
                }
            };
            if !lp_first {
                claim_shares();
            }
            let order = if lp_first {
                [&lp, &s.admin]
            } else {
                [&s.admin, &lp]
            };
            for who in order {
                let m = s.contract.get_market(&id);
                let shares = s.contract.get_user_lp(&id, who);
                let expected = m.pool_payout_total * shares / m.total_lp_shares;
                assert_eq!(s.contract.claim_lp(&id, who), expected);
                assert_eq!(
                    s.contract.try_claim_lp(&id, who),
                    Err(Ok(Error::NothingToClaim.into()))
                );
                assert_balanced();
            }
            if lp_first {
                claim_shares();
            }
            let after = s.contract.get_market(&id);
            assert_eq!(after.total_lp_shares, MIN_LOCKED_LIQUIDITY);
            assert_eq!(s.contract.get_resolution_receipt(&id), receipt);
            // Independent floors on both positions and pool can strand one raw unit.
            assert!(after.collateral_locked - after.pool_payout_total <= 1);
            assert_eq!(after.evidence_hash, Some(commitment(&s).into()));
            assert_eq!(s.contract.yes_price_bps(&id), price);
        }
    }
}

#[test]
fn overflowing_deadlines_fail_before_taking_collateral_or_bonds() {
    let s = scenario();
    let create = |window| {
        s.contract.try_create_market(
            &s.admin,
            &String::from_str(&s.env, "Checked deadline"),
            &Symbol::new(&s.env, "football"),
            &String::from_str(&s.env, CRITERIA_CID),
            &10_000,
            &20_000,
            &window,
            &0,
            &BOND,
            &SEED,
        )
    };
    let latest_window = u64::MAX - 20_000;
    assert_eq!(
        create(latest_window + 1),
        Err(Ok(Error::InvalidTimes.into()))
    );
    assert_eq!(s.contract.market_count(), 0);
    assert_eq!(s.token.balance(&s.contract.address), 0);
    // A deadline equal to u64::MAX fits. One second late no longer fits.
    assert_eq!(create(latest_window), Ok(Ok(0)));
    let keeper = Address::generate(&s.env);
    fund(&s, &keeper, BOND);
    warp(&s, 20_001);
    assert_eq!(
        s.contract
            .try_propose(&0, &keeper, &Outcome::Yes, &commitment(&s)),
        Err(Ok(Error::InvalidTimes.into()))
    );
    assert_eq!(s.token.balance(&keeper), BOND);
    assert_eq!(s.contract.get_market(&0).state, MarketState::Open);
}

#[test]
fn receipts_capture_resolution_once_even_after_claims_and_arbiter_rotation() {
    for contested in [false, true] {
        let s = scenario();
        let get = |id| s.contract.try_get_resolution_receipt(&id);
        assert_eq!(get(0), Err(Ok(Error::MarketNotFound.into())));
        let id = create_default_market(&s);
        assert_eq!(get(id), Err(Ok(Error::NotResolved.into())));
        let keeper = Address::generate(&s.env);
        let watcher = Address::generate(&s.env);
        let trader = Address::generate(&s.env);
        fund(&s, &keeper, BOND);
        fund(&s, &watcher, BOND);
        fund(&s, &trader, 10 * UNIT);
        s.contract.buy(&id, &trader, &true, &(10 * UNIT), &0);
        warp(&s, 20_003);
        let proposed = if contested { Outcome::No } else { Outcome::Yes };
        s.contract.propose(&id, &keeper, &proposed, &commitment(&s));
        assert_eq!(get(id), Err(Ok(Error::NotResolved.into())));
        let close = 20_003 + DISPUTE_WINDOW;
        let settled_at = if contested { close - 1 } else { close };
        warp(&s, close - 1);
        assert_eq!(
            s.contract.try_finalize(&id),
            Err(Ok(Error::DisputeWindowOpen.into()))
        );
        if contested {
            s.contract.dispute(&id, &watcher);
            assert_eq!(get(id), Err(Ok(Error::NotResolved.into())));
        }
        warp(&s, settled_at);
        s.env.ledger().with_mut(|l| l.sequence_number = 123);
        if contested {
            s.contract.arbiter_resolve(&id, &Outcome::Yes);
        } else {
            assert_eq!(
                s.contract.try_dispute(&id, &watcher),
                Err(Ok(Error::DisputeWindowClosed.into()))
            );
            s.contract.finalize(&id);
        }
        let snapshot = ResolutionReceipt {
            market_id: id,
            proposed_outcome: proposed as u32,
            final_outcome: Outcome::Yes as u32,
            evidence_hash: commitment(&s),
            proposer: keeper,
            disputer: contested.then_some(watcher),
            arbiter: contested.then_some(s.arbiter.clone()),
            proposal_time: 20_003,
            resolved_at: settled_at,
            resolution_ledger: 123,
            initial_pool_payout: s.contract.get_market(&id).pool_payout_total,
            bond: BOND,
        };
        assert_eq!(s.contract.get_resolution_receipt(&id), snapshot);
        assert!(s.contract.try_finalize(&id).is_err());
        assert!(s.contract.try_arbiter_resolve(&id, &Outcome::Void).is_err());
        s.contract.set_arbiter(&Address::generate(&s.env));
        warp(&s, settled_at + ARBITER_TIMELOCK);
        s.contract.execute_arbiter();
        s.env.ledger().with_mut(|l| l.sequence_number = 456);
        assert!(s.contract.claim(&id, &trader) > 0);
        assert!(s.contract.claim_lp(&id, &s.admin) > 0);
        assert!(s.contract.get_market(&id).pool_payout_total < snapshot.initial_pool_payout);
        assert_eq!(s.contract.get_resolution_receipt(&id), snapshot);
    }
}

#[test]
fn listing_needs_both_admin_and_funded_creator() {
    let s = scenario();
    let creator = Address::generate(&s.env);
    fund(&s, &creator, SEED);
    let question = String::from_str(&s.env, "Will Team A beat Team B?");
    let category = Symbol::new(&s.env, "football");
    let rules = String::from_str(&s.env, CRITERIA_CID);
    let cap = 500 * UNIT;
    let args = (
        creator.clone(),
        question.clone(),
        category.clone(),
        rules.clone(),
        10_000u64,
        20_000u64,
        DISPUTE_WINDOW,
        cap,
        BOND,
        SEED,
    );
    let transfer = MockAuthInvoke {
        contract: &s.token.address,
        fn_name: "transfer",
        args: (creator.clone(), s.contract.address.clone(), SEED).into_val(&s.env),
        sub_invokes: &[],
    };
    let admin_call = MockAuthInvoke {
        contract: &s.contract.address,
        fn_name: "create_market",
        args: args.into_val(&s.env),
        sub_invokes: &[],
    };
    let creator_call = MockAuthInvoke {
        contract: &s.contract.address,
        fn_name: "create_market",
        args: args.into_val(&s.env),
        sub_invokes: &[transfer],
    };
    let create = |auths: &[MockAuth]| {
        s.contract.mock_auths(auths).try_create_market(
            &creator,
            &question,
            &category,
            &rules,
            &10_000,
            &20_000,
            &DISPUTE_WINDOW,
            &cap,
            &BOND,
            &SEED,
        )
    };
    let admin_auth = || MockAuth {
        address: &s.admin,
        invoke: &admin_call,
    };
    let creator_auth = || MockAuth {
        address: &creator,
        invoke: &creator_call,
    };
    assert!(create(&[creator_auth()]).is_err());
    assert!(create(&[admin_auth()]).is_err());
    assert_eq!(s.contract.market_count(), 0);
    assert_eq!(s.token.balance(&creator), SEED);
    assert_eq!(create(&[admin_auth(), creator_auth()]), Ok(Ok(0)));
    assert_eq!(s.token.balance(&creator), 0);
    assert_eq!(s.contract.market_count(), 1);
}
