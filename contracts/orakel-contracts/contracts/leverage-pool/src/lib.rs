//! Orakel isolated leverage pool.
//!
//! The pool is deliberately separate from the prediction-market contract:
//! lenders fund this contract, borrowers escrow collateral here, and this
//! contract atomically opens and custodies prediction-market positions. A
//! borrower never receives borrowed USDC directly.
//!
//! Binary outcomes can gap to zero after trading locks. Losses that exceed a
//! borrower's equity are therefore borne by LPs. Hard utilization and
//! per-market exposure caps bound that risk; they do not eliminate it.

#![no_std]

use soroban_sdk::{
    auth::{ContractContext, InvokerContractAuthEntry, SubContractInvocation},
    contract, contractclient, contracterror, contractimpl, contracttype, panic_with_error,
    symbol_short, token, vec, Address, Bytes, Env, IntoVal, String, Symbol, Val, Vec,
};

const BPS_DENOM: i128 = 10_000;
const MAX_LEVERAGE_BPS: u32 = 30_000;
const MAX_FEE_BPS: u32 = 500;
const MAX_UTILIZATION_BPS: u32 = 8_000;
const MAX_MARKET_EXPOSURE_BPS: u32 = 2_500;
const MAX_MAINTENANCE_MARGIN_BPS: u32 = 5_000;
const CONFIG_DELAY_SECONDS: u64 = 24 * 60 * 60;

const LEDGERS_PER_DAY: u32 = 17_280;
const INSTANCE_TTL_THRESHOLD: u32 = LEDGERS_PER_DAY * 30;
const INSTANCE_TTL_EXTEND: u32 = LEDGERS_PER_DAY * 365;
const PERSISTENT_TTL_THRESHOLD: u32 = LEDGERS_PER_DAY * 30;
const PERSISTENT_TTL_EXTEND: u32 = LEDGERS_PER_DAY * 365;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    AlreadyInitialized = 1,
    NotInitialized = 2,
    NotAuthorized = 3,
    Paused = 4,
    InvalidAmount = 5,
    InvalidConfig = 6,
    FeeTooHigh = 7,
    LeverageTooHigh = 8,
    InsufficientLiquidity = 9,
    PositionNotFound = 10,
    WrongOwner = 11,
    WrongState = 12,
    MarketNotOpen = 13,
    TooCloseToLock = 14,
    UtilizationExceeded = 15,
    MarketExposureExceeded = 16,
    NotLiquidatable = 17,
    MarketNotResolved = 18,
    AlreadySettled = 19,
    SettlementMissing = 20,
    TimelockPending = 21,
    TimelockNotReady = 22,
    Overflow = 23,
    Insolvent = 24,
    SlippageExceeded = 25,
}

#[contracttype]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
pub enum MarketState {
    Open = 0,
    Proposed = 1,
    Disputed = 2,
    Resolved = 3,
}

/// Wire-compatible view of the prediction-market `Market` type.
#[contracttype]
#[derive(Clone, Debug)]
pub struct MarketView {
    pub id: u64,
    pub question: String,
    pub category: Symbol,
    pub criteria_ref: String,
    pub lock_time: u64,
    pub resolve_time: u64,
    pub dispute_window: u64,
    pub position_cap: i128,
    pub bond: i128,
    pub state: MarketState,
    pub yes_reserve: i128,
    pub no_reserve: i128,
    pub total_lp_shares: i128,
    pub lp_fees_accrued: i128,
    pub collateral_locked: i128,
    pub proposer: Option<Address>,
    pub proposed_outcome: Option<u32>,
    pub evidence_hash: Option<Bytes>,
    pub proposal_time: u64,
    pub disputer: Option<Address>,
    pub outcome: Option<u32>,
    pub pool_payout_total: i128,
}

#[contractclient(name = "PredictionMarketClient")]
pub trait PredictionMarketInterface {
    fn buy(
        env: Env,
        market_id: u64,
        from: Address,
        buy_yes: bool,
        amount_in: i128,
        min_shares_out: i128,
    ) -> i128;

    fn sell(
        env: Env,
        market_id: u64,
        from: Address,
        sell_yes: bool,
        shares_in: i128,
        min_amount_out: i128,
    ) -> i128;

    fn claim(env: Env, market_id: u64, user: Address) -> i128;
    fn get_market(env: Env, market_id: u64) -> MarketView;
}

#[contracttype]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
pub enum PositionStatus {
    Open = 0,
    Closed = 1,
    Liquidated = 2,
    Settled = 3,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct RiskConfig {
    /// 10_000 = 1x, 30_000 = 3x.
    pub max_leverage_bps: u32,
    /// Charged on borrowed principal and realized only when recoverable.
    pub origination_fee_bps: u32,
    /// Maximum borrowed principal as a fraction of LP assets.
    pub max_utilization_bps: u32,
    /// Maximum borrowed principal in one market as a fraction of LP assets.
    pub market_exposure_bps: u32,
    /// Position may be liquidated when executable proceeds are below
    /// debt * (1 + maintenance margin).
    pub maintenance_margin_bps: u32,
    /// Paid only from borrower equity remaining after debt recovery.
    pub liquidation_bonus_bps: u32,
    /// Prevents opening immediately before the market becomes unsellable.
    pub min_time_to_lock: u64,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PendingRiskConfig {
    pub config: RiskConfig,
    pub execute_after: u64,
}

#[contracttype]
#[derive(Clone, Debug, Default, Eq, PartialEq)]
pub struct PoolState {
    /// LP accounting NAV. Active loans remain represented at borrowed
    /// principal until they close, when profit/loss is realized.
    pub total_assets: i128,
    /// Pool USDC that is not lent or reserved for unsettled borrower payouts.
    pub available_liquidity: i128,
    pub total_lp_shares: i128,
    pub total_borrowed: i128,
    pub total_debt: i128,
    pub active_positions: u64,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct OpenQuote {
    pub collateral: i128,
    pub borrowed: i128,
    pub fee: i128,
    pub debt: i128,
    pub position_size: i128,
    pub leverage_bps: u32,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct OpenResult {
    pub id: u64,
    pub shares: i128,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct CloseResult {
    pub proceeds: i128,
    pub recovered: i128,
    pub owner_payout: i128,
    pub bad_debt: i128,
    pub liquidator_bonus: i128,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct LeveragePosition {
    pub id: u64,
    pub owner: Address,
    pub market_id: u64,
    pub buy_yes: bool,
    pub collateral: i128,
    pub borrowed: i128,
    pub debt: i128,
    pub shares: i128,
    pub leverage_bps: u32,
    pub opened_at: u64,
    pub closed_at: u64,
    pub proceeds: i128,
    pub recovered: i128,
    pub status: PositionStatus,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct MarketSettlement {
    pub outcome: u32,
    pub remaining: i128,
    pub claimed_at: u64,
}

#[contracttype]
#[derive(Clone)]
pub enum DataKey {
    Admin,
    Token,
    MarketContract,
    Paused,
    RiskConfig,
    PendingRiskConfig,
    PoolState,
    NextPositionId,
    LpShares(Address),
    Position(u64),
    MarketBorrowed(u64),
    MarketYesShares(u64),
    MarketNoShares(u64),
    MarketOpenCount(u64),
    MarketSettlement(u64),
    UserPositionCount(Address),
    UserPositionAt(Address, u64),
    ActivePositionAt(u64),
    ActivePositionIndex(u64),
}

#[contract]
pub struct OrakelLeveragePool;

#[contractimpl]
impl OrakelLeveragePool {
    pub fn initialize(
        env: Env,
        admin: Address,
        token: Address,
        market_contract: Address,
        risk: RiskConfig,
    ) {
        if env.storage().instance().has(&DataKey::Admin) {
            panic_with_error!(&env, Error::AlreadyInitialized);
        }
        admin.require_auth();
        validate_risk(&env, &risk);

        let s = env.storage().instance();
        s.set(&DataKey::Admin, &admin);
        s.set(&DataKey::Token, &token);
        s.set(&DataKey::MarketContract, &market_contract);
        s.set(&DataKey::Paused, &false);
        s.set(&DataKey::RiskConfig, &risk);
        s.set(&DataKey::PoolState, &PoolState::default());
        s.set(&DataKey::NextPositionId, &0u64);
        bump_instance(&env);

        env.events().publish(
            (symbol_short!("init"), admin),
            (token, market_contract, risk),
        );
    }

    /// Emergency pause blocks deposits and new leverage, never exits.
    pub fn set_paused(env: Env, paused: bool) {
        require_admin(&env);
        env.storage().instance().set(&DataKey::Paused, &paused);
        bump_instance(&env);
        env.events().publish((symbol_short!("paused"),), paused);
    }

    /// Risk changes are delayed so LPs can withdraw before they take effect.
    pub fn propose_risk_config(env: Env, risk: RiskConfig) {
        require_admin(&env);
        validate_risk(&env, &risk);
        let pending = PendingRiskConfig {
            config: risk,
            execute_after: checked_add_u64(&env, env.ledger().timestamp(), CONFIG_DELAY_SECONDS),
        };
        env.storage()
            .instance()
            .set(&DataKey::PendingRiskConfig, &pending);
        bump_instance(&env);
        env.events().publish((symbol_short!("risk_prop"),), pending);
    }

    /// Permissionless execution after the disclosed delay.
    pub fn execute_risk_config(env: Env) {
        require_initialized(&env);
        let pending: PendingRiskConfig = env
            .storage()
            .instance()
            .get(&DataKey::PendingRiskConfig)
            .unwrap_or_else(|| panic_with_error!(&env, Error::TimelockPending));
        if env.ledger().timestamp() < pending.execute_after {
            panic_with_error!(&env, Error::TimelockNotReady);
        }
        env.storage()
            .instance()
            .set(&DataKey::RiskConfig, &pending.config);
        env.storage().instance().remove(&DataKey::PendingRiskConfig);
        bump_instance(&env);
        env.events()
            .publish((symbol_short!("risk_exec"),), pending.config);
    }

    pub fn deposit(env: Env, lender: Address, amount: i128, min_shares_out: i128) -> i128 {
        lender.require_auth();
        require_not_paused(&env);
        if amount <= 0 || min_shares_out < 0 {
            panic_with_error!(&env, Error::InvalidAmount);
        }

        let mut pool = load_pool(&env);
        let shares = if pool.total_lp_shares == 0 {
            amount
        } else {
            if pool.total_assets <= 0 {
                panic_with_error!(&env, Error::Insolvent);
            }
            mul_div_floor(&env, amount, pool.total_lp_shares, pool.total_assets)
        };
        if shares <= 0 || shares < min_shares_out {
            panic_with_error!(&env, Error::SlippageExceeded);
        }

        token_client(&env).transfer(&lender, &env.current_contract_address(), &amount);

        pool.total_assets = checked_add(&env, pool.total_assets, amount);
        pool.available_liquidity = checked_add(&env, pool.available_liquidity, amount);
        pool.total_lp_shares = checked_add(&env, pool.total_lp_shares, shares);
        save_pool(&env, &pool);

        let current = get_lp_shares_internal(&env, &lender);
        set_lp_shares(&env, &lender, checked_add(&env, current, shares));
        env.events()
            .publish((symbol_short!("deposit"), lender), (amount, shares));
        shares
    }

    pub fn withdraw(env: Env, lender: Address, shares: i128, min_assets_out: i128) -> i128 {
        lender.require_auth();
        require_initialized(&env);
        if shares <= 0 || min_assets_out < 0 {
            panic_with_error!(&env, Error::InvalidAmount);
        }

        let mut pool = load_pool(&env);
        let balance = get_lp_shares_internal(&env, &lender);
        if shares > balance || pool.total_lp_shares <= 0 {
            panic_with_error!(&env, Error::InvalidAmount);
        }
        let assets = mul_div_floor(&env, shares, pool.total_assets, pool.total_lp_shares);
        if assets <= 0 || assets < min_assets_out {
            panic_with_error!(&env, Error::SlippageExceeded);
        }
        if assets > pool.available_liquidity {
            panic_with_error!(&env, Error::InsufficientLiquidity);
        }

        pool.total_assets = checked_sub(&env, pool.total_assets, assets);
        pool.available_liquidity = checked_sub(&env, pool.available_liquidity, assets);
        pool.total_lp_shares = checked_sub(&env, pool.total_lp_shares, shares);
        set_lp_shares(&env, &lender, checked_sub(&env, balance, shares));
        save_pool(&env, &pool);

        token_client(&env).transfer(&env.current_contract_address(), &lender, &assets);
        env.events()
            .publish((symbol_short!("withdraw"), lender), (shares, assets));
        assets
    }

    pub fn open_position(
        env: Env,
        owner: Address,
        market_id: u64,
        buy_yes: bool,
        collateral: i128,
        leverage_bps: u32,
        min_shares_out: i128,
    ) -> OpenResult {
        owner.require_auth();
        require_not_paused(&env);
        if min_shares_out < 0 {
            panic_with_error!(&env, Error::InvalidAmount);
        }

        let risk = get_risk_internal(&env);
        let quote = quote_open_internal(&env, collateral, leverage_bps, &risk);
        let market = market_client(&env).get_market(&market_id);
        if market.state != MarketState::Open {
            panic_with_error!(&env, Error::MarketNotOpen);
        }
        let now = env.ledger().timestamp();
        let earliest_lock = checked_add_u64(&env, now, risk.min_time_to_lock);
        if market.lock_time <= earliest_lock {
            panic_with_error!(&env, Error::TooCloseToLock);
        }

        let mut pool = load_pool(&env);
        if quote.borrowed > pool.available_liquidity {
            panic_with_error!(&env, Error::InsufficientLiquidity);
        }
        let max_utilized = mul_div_floor(
            &env,
            pool.total_assets,
            risk.max_utilization_bps as i128,
            BPS_DENOM,
        );
        let new_total_borrowed = checked_add(&env, pool.total_borrowed, quote.borrowed);
        if new_total_borrowed > max_utilized {
            panic_with_error!(&env, Error::UtilizationExceeded);
        }

        let market_borrowed = get_market_borrowed(&env, market_id);
        let max_market = mul_div_floor(
            &env,
            pool.total_assets,
            risk.market_exposure_bps as i128,
            BPS_DENOM,
        );
        let new_market_borrowed = checked_add(&env, market_borrowed, quote.borrowed);
        if new_market_borrowed > max_market {
            panic_with_error!(&env, Error::MarketExposureExceeded);
        }

        let current_contract = env.current_contract_address();
        token_client(&env).transfer(&owner, &current_contract, &collateral);
        authorize_market_token_pull(&env, &current_contract, &quote.position_size);
        let shares = market_client(&env).buy(
            &market_id,
            &current_contract,
            &buy_yes,
            &quote.position_size,
            &min_shares_out,
        );
        if shares <= 0 {
            panic_with_error!(&env, Error::InvalidAmount);
        }

        let id = next_position_id(&env);
        let position = LeveragePosition {
            id,
            owner: owner.clone(),
            market_id,
            buy_yes,
            collateral,
            borrowed: quote.borrowed,
            debt: quote.debt,
            shares,
            leverage_bps,
            opened_at: now,
            closed_at: 0,
            proceeds: 0,
            recovered: 0,
            status: PositionStatus::Open,
        };

        pool.available_liquidity = checked_sub(&env, pool.available_liquidity, quote.borrowed);
        pool.total_borrowed = new_total_borrowed;
        pool.total_debt = checked_add(&env, pool.total_debt, quote.debt);
        let active_index = pool.active_positions;
        pool.active_positions = checked_add_u64(&env, active_index, 1);
        save_pool(&env, &pool);
        set_market_borrowed(&env, market_id, new_market_borrowed);
        add_market_shares(&env, market_id, buy_yes, shares);
        increment_market_count(&env, market_id);
        save_position(&env, &position);
        append_user_position(&env, &owner, id);
        append_active_position(&env, id, active_index);

        env.events().publish(
            (symbol_short!("lev_open"), id, owner),
            (
                market_id,
                buy_yes,
                collateral,
                quote.borrowed,
                quote.debt,
                shares,
            ),
        );
        OpenResult { id, shares }
    }

    /// Owner-controlled exit while the market is still tradable.
    pub fn close_position(
        env: Env,
        owner: Address,
        position_id: u64,
        min_amount_out: i128,
    ) -> CloseResult {
        owner.require_auth();
        require_initialized(&env);
        if min_amount_out < 0 {
            panic_with_error!(&env, Error::InvalidAmount);
        }
        let mut position = load_position(&env, position_id);
        if position.owner != owner {
            panic_with_error!(&env, Error::WrongOwner);
        }
        require_open_position(&env, &position);
        require_market_tradable(&env, position.market_id);

        let proceeds = market_client(&env).sell(
            &position.market_id,
            &env.current_contract_address(),
            &position.buy_yes,
            &position.shares,
            &min_amount_out,
        );
        let result = finalize_position(
            &env,
            &mut position,
            proceeds,
            PositionStatus::Closed,
            None,
            0,
        );
        env.events().publish(
            (symbol_short!("lev_close"), position_id, owner),
            result.clone(),
        );
        result
    }

    /// Uses executable sell proceeds, not a manipulable spot-price estimate.
    /// If the sale proves the position healthy, the entire transaction reverts,
    /// including the nested market sale.
    pub fn liquidate(
        env: Env,
        liquidator: Address,
        position_id: u64,
        min_amount_out: i128,
    ) -> CloseResult {
        liquidator.require_auth();
        require_initialized(&env);
        if min_amount_out < 0 {
            panic_with_error!(&env, Error::InvalidAmount);
        }
        let mut position = load_position(&env, position_id);
        require_open_position(&env, &position);
        require_market_tradable(&env, position.market_id);

        let proceeds = market_client(&env).sell(
            &position.market_id,
            &env.current_contract_address(),
            &position.buy_yes,
            &position.shares,
            &min_amount_out,
        );
        let risk = get_risk_internal(&env);
        let threshold = mul_div_floor(
            &env,
            position.debt,
            checked_add(&env, BPS_DENOM, risk.maintenance_margin_bps as i128),
            BPS_DENOM,
        );
        if proceeds > threshold {
            panic_with_error!(&env, Error::NotLiquidatable);
        }

        let surplus = if proceeds > position.debt {
            proceeds - position.debt
        } else {
            0
        };
        let requested_bonus = mul_div_floor(
            &env,
            position.debt,
            risk.liquidation_bonus_bps as i128,
            BPS_DENOM,
        );
        let bonus = min_i128(surplus, requested_bonus);
        let owner = position.owner.clone();
        let result = finalize_position(
            &env,
            &mut position,
            proceeds,
            PositionStatus::Liquidated,
            Some(liquidator.clone()),
            bonus,
        );
        env.events().publish(
            (symbol_short!("lev_liq"), position_id, liquidator),
            (owner, result.clone()),
        );
        result
    }

    /// Claims this contract's aggregate prediction-market position once.
    pub fn settle_market(env: Env, market_id: u64) -> i128 {
        require_initialized(&env);
        settle_market_internal(&env, market_id)
    }

    /// Permissionless settlement pays the owner and realizes LP profit/loss.
    pub fn settle_position(env: Env, position_id: u64) -> CloseResult {
        require_initialized(&env);
        let mut position = load_position(&env, position_id);
        require_open_position(&env, &position);
        let key = DataKey::MarketSettlement(position.market_id);
        if !env.storage().persistent().has(&key) {
            settle_market_internal(&env, position.market_id);
        }
        let mut settlement: MarketSettlement = env
            .storage()
            .persistent()
            .get(&key)
            .unwrap_or_else(|| panic_with_error!(&env, Error::SettlementMissing));

        let gross = match settlement.outcome {
            0 if position.buy_yes => position.shares,
            1 if !position.buy_yes => position.shares,
            2 => position.shares / 2,
            0 | 1 => 0,
            _ => panic_with_error!(&env, Error::MarketNotResolved),
        };
        if gross > settlement.remaining {
            panic_with_error!(&env, Error::Insolvent);
        }
        settlement.remaining = checked_sub(&env, settlement.remaining, gross);
        env.storage().persistent().set(&key, &settlement);
        bump_persistent(&env, &key);

        let owner = position.owner.clone();
        let market_id = position.market_id;
        let result =
            finalize_position(&env, &mut position, gross, PositionStatus::Settled, None, 0);

        if get_market_open_count(&env, market_id) == 0 && settlement.remaining > 0 {
            let dust = settlement.remaining;
            settlement.remaining = 0;
            env.storage().persistent().set(&key, &settlement);
            bump_persistent(&env, &key);
            let mut pool = load_pool(&env);
            pool.total_assets = checked_add(&env, pool.total_assets, dust);
            pool.available_liquidity = checked_add(&env, pool.available_liquidity, dust);
            save_pool(&env, &pool);
        }

        env.events().publish(
            (symbol_short!("pos_set"), position_id, owner),
            result.clone(),
        );
        result
    }

    pub fn quote_open(env: Env, collateral: i128, leverage_bps: u32) -> OpenQuote {
        require_initialized(&env);
        quote_open_internal(&env, collateral, leverage_bps, &get_risk_internal(&env))
    }

    pub fn get_pool(env: Env) -> PoolState {
        load_pool(&env)
    }

    pub fn get_risk_config(env: Env) -> RiskConfig {
        require_initialized(&env);
        get_risk_internal(&env)
    }

    pub fn get_pending_risk_config(env: Env) -> Option<PendingRiskConfig> {
        require_initialized(&env);
        bump_instance(&env);
        env.storage().instance().get(&DataKey::PendingRiskConfig)
    }

    pub fn get_position(env: Env, position_id: u64) -> LeveragePosition {
        require_initialized(&env);
        load_position(&env, position_id)
    }

    pub fn get_lp_shares(env: Env, lender: Address) -> i128 {
        require_initialized(&env);
        get_lp_shares_internal(&env, &lender)
    }

    pub fn get_user_position_count(env: Env, user: Address) -> u64 {
        require_initialized(&env);
        get_user_position_count_internal(&env, &user)
    }

    pub fn position_count(env: Env) -> u64 {
        require_initialized(&env);
        instance_get(&env, DataKey::NextPositionId)
    }

    pub fn active_position_count(env: Env) -> u64 {
        load_pool(&env).active_positions
    }

    pub fn active_position_id(env: Env, index: u64) -> u64 {
        let pool = load_pool(&env);
        if index >= pool.active_positions {
            panic_with_error!(&env, Error::PositionNotFound);
        }
        let key = DataKey::ActivePositionAt(index);
        let id = env
            .storage()
            .persistent()
            .get(&key)
            .unwrap_or_else(|| panic_with_error!(&env, Error::PositionNotFound));
        bump_persistent(&env, &key);
        id
    }

    pub fn get_user_position_id(env: Env, user: Address, index: u64) -> u64 {
        require_initialized(&env);
        let count = get_user_position_count_internal(&env, &user);
        if index >= count {
            panic_with_error!(&env, Error::PositionNotFound);
        }
        let key = DataKey::UserPositionAt(user, index);
        let id = env
            .storage()
            .persistent()
            .get(&key)
            .unwrap_or_else(|| panic_with_error!(&env, Error::PositionNotFound));
        bump_persistent(&env, &key);
        id
    }

    pub fn get_market_settlement(env: Env, market_id: u64) -> Option<MarketSettlement> {
        require_initialized(&env);
        let key = DataKey::MarketSettlement(market_id);
        let value = env.storage().persistent().get(&key);
        if value.is_some() {
            bump_persistent(&env, &key);
        }
        value
    }

    /// Permissionless keepalive for a still-existing position entry.
    pub fn keepalive_position(env: Env, position_id: u64) {
        require_initialized(&env);
        let key = DataKey::Position(position_id);
        if !env.storage().persistent().has(&key) {
            panic_with_error!(&env, Error::PositionNotFound);
        }
        bump_persistent(&env, &key);
    }

    pub fn get_addresses(env: Env) -> (Address, Address, Address) {
        require_initialized(&env);
        bump_instance(&env);
        (
            instance_get(&env, DataKey::Admin),
            instance_get(&env, DataKey::Token),
            instance_get(&env, DataKey::MarketContract),
        )
    }

    pub fn version(_env: Env) -> u32 {
        1
    }
}

fn settle_market_internal(env: &Env, market_id: u64) -> i128 {
    let key = DataKey::MarketSettlement(market_id);
    if env.storage().persistent().has(&key) {
        panic_with_error!(env, Error::AlreadySettled);
    }
    if get_market_open_count(env, market_id) == 0 {
        panic_with_error!(env, Error::InvalidAmount);
    }

    let market = market_client(env).get_market(&market_id);
    if market.state != MarketState::Resolved {
        panic_with_error!(env, Error::MarketNotResolved);
    }
    let outcome = market
        .outcome
        .unwrap_or_else(|| panic_with_error!(env, Error::MarketNotResolved));
    let yes_shares = get_market_shares(env, market_id, true);
    let no_shares = get_market_shares(env, market_id, false);
    let expected_payout = match outcome {
        0 => yes_shares,
        1 => no_shares,
        2 => checked_add(env, yes_shares, no_shares) / 2,
        _ => panic_with_error!(env, Error::MarketNotResolved),
    };
    // The current prediction contract rejects `claim` for a losing
    // zero-value position. Skipping that no-op lets LP loss accounting and
    // borrower settlement continue without weakening any authorization.
    let payout = if expected_payout == 0 {
        0
    } else {
        market_client(env).claim(&market_id, &env.current_contract_address())
    };
    if payout != expected_payout {
        panic_with_error!(env, Error::Insolvent);
    }
    let settlement = MarketSettlement {
        outcome,
        remaining: payout,
        claimed_at: env.ledger().timestamp(),
    };
    env.storage().persistent().set(&key, &settlement);
    bump_persistent(env, &key);
    env.events()
        .publish((symbol_short!("mkt_set"), market_id), (outcome, payout));
    payout
}

fn validate_risk(env: &Env, risk: &RiskConfig) {
    if risk.max_leverage_bps <= BPS_DENOM as u32 || risk.max_leverage_bps > MAX_LEVERAGE_BPS {
        panic_with_error!(env, Error::LeverageTooHigh);
    }
    if risk.origination_fee_bps > MAX_FEE_BPS || risk.liquidation_bonus_bps > MAX_FEE_BPS {
        panic_with_error!(env, Error::FeeTooHigh);
    }
    if risk.max_utilization_bps == 0
        || risk.max_utilization_bps > MAX_UTILIZATION_BPS
        || risk.market_exposure_bps == 0
        || risk.market_exposure_bps > MAX_MARKET_EXPOSURE_BPS
        || risk.market_exposure_bps > risk.max_utilization_bps
        || risk.maintenance_margin_bps > MAX_MAINTENANCE_MARGIN_BPS
        || risk.min_time_to_lock == 0
    {
        panic_with_error!(env, Error::InvalidConfig);
    }
}

fn quote_open_internal(
    env: &Env,
    collateral: i128,
    leverage_bps: u32,
    risk: &RiskConfig,
) -> OpenQuote {
    if collateral <= 0 || leverage_bps <= BPS_DENOM as u32 {
        panic_with_error!(env, Error::InvalidAmount);
    }
    if leverage_bps > risk.max_leverage_bps || leverage_bps > MAX_LEVERAGE_BPS {
        panic_with_error!(env, Error::LeverageTooHigh);
    }
    let borrowed = mul_div_floor(
        env,
        collateral,
        (leverage_bps - BPS_DENOM as u32) as i128,
        BPS_DENOM,
    );
    if borrowed <= 0 {
        panic_with_error!(env, Error::InvalidAmount);
    }
    let fee = mul_div_ceil(env, borrowed, risk.origination_fee_bps as i128, BPS_DENOM);
    OpenQuote {
        collateral,
        borrowed,
        fee,
        debt: checked_add(env, borrowed, fee),
        position_size: checked_add(env, collateral, borrowed),
        leverage_bps,
    }
}

fn finalize_position(
    env: &Env,
    position: &mut LeveragePosition,
    proceeds: i128,
    status: PositionStatus,
    liquidator: Option<Address>,
    bonus: i128,
) -> CloseResult {
    if proceeds < 0 || bonus < 0 {
        panic_with_error!(env, Error::InvalidAmount);
    }
    let recovered = min_i128(proceeds, position.debt);
    let surplus = checked_sub(env, proceeds, recovered);
    if bonus > surplus {
        panic_with_error!(env, Error::Insolvent);
    }
    let owner_payout = checked_sub(env, surplus, bonus);
    let bad_debt = checked_sub(env, position.debt, recovered);

    let mut pool = load_pool(env);
    pool.available_liquidity = checked_add(env, pool.available_liquidity, recovered);
    if recovered >= position.borrowed {
        pool.total_assets = checked_add(env, pool.total_assets, recovered - position.borrowed);
    } else {
        let loss = position.borrowed - recovered;
        pool.total_assets = if loss >= pool.total_assets {
            0
        } else {
            pool.total_assets - loss
        };
    }
    pool.total_borrowed = checked_sub(env, pool.total_borrowed, position.borrowed);
    pool.total_debt = checked_sub(env, pool.total_debt, position.debt);
    remove_active_position(env, position.id, pool.active_positions);
    pool.active_positions = checked_sub_u64(env, pool.active_positions, 1);
    save_pool(env, &pool);

    let market_borrowed = get_market_borrowed(env, position.market_id);
    set_market_borrowed(
        env,
        position.market_id,
        checked_sub(env, market_borrowed, position.borrowed),
    );
    subtract_market_shares(env, position.market_id, position.buy_yes, position.shares);
    decrement_market_count(env, position.market_id);

    position.closed_at = env.ledger().timestamp();
    position.proceeds = proceeds;
    position.recovered = recovered;
    position.status = status;
    save_position(env, position);

    let token = token_client(env);
    if owner_payout > 0 {
        token.transfer(
            &env.current_contract_address(),
            &position.owner,
            &owner_payout,
        );
    }
    if bonus > 0 {
        let recipient = liquidator.unwrap_or_else(|| panic_with_error!(env, Error::InvalidAmount));
        token.transfer(&env.current_contract_address(), &recipient, &bonus);
    }
    CloseResult {
        proceeds,
        recovered,
        owner_payout,
        bad_debt,
        liquidator_bonus: bonus,
    }
}

fn require_market_tradable(env: &Env, market_id: u64) {
    let market = market_client(env).get_market(&market_id);
    if market.state != MarketState::Open || env.ledger().timestamp() >= market.lock_time {
        panic_with_error!(env, Error::MarketNotOpen);
    }
}

fn authorize_market_token_pull(env: &Env, from: &Address, amount: &i128) {
    let token = instance_get::<Address>(env, DataKey::Token);
    let market = instance_get::<Address>(env, DataKey::MarketContract);
    env.authorize_as_current_contract(vec![
        env,
        InvokerContractAuthEntry::Contract(SubContractInvocation {
            context: ContractContext {
                contract: token,
                fn_name: symbol_short!("transfer"),
                args: vec![
                    env,
                    from.clone().into_val(env),
                    market.into_val(env),
                    amount.into_val(env),
                ],
            },
            sub_invocations: Vec::<InvokerContractAuthEntry>::new(env),
        }),
    ]);
}

fn require_open_position(env: &Env, position: &LeveragePosition) {
    if position.status != PositionStatus::Open {
        panic_with_error!(env, Error::WrongState);
    }
}

fn require_initialized(env: &Env) {
    if !env.storage().instance().has(&DataKey::Admin) {
        panic_with_error!(env, Error::NotInitialized);
    }
    bump_instance(env);
}

fn require_admin(env: &Env) {
    require_initialized(env);
    let admin = instance_get::<Address>(env, DataKey::Admin);
    admin.require_auth();
}

fn require_not_paused(env: &Env) {
    require_initialized(env);
    let paused: bool = instance_get(env, DataKey::Paused);
    if paused {
        panic_with_error!(env, Error::Paused);
    }
}

fn market_client(env: &Env) -> PredictionMarketClient<'_> {
    let address = instance_get::<Address>(env, DataKey::MarketContract);
    PredictionMarketClient::new(env, &address)
}

fn token_client(env: &Env) -> token::Client<'_> {
    let address = instance_get::<Address>(env, DataKey::Token);
    token::Client::new(env, &address)
}

fn get_risk_internal(env: &Env) -> RiskConfig {
    instance_get(env, DataKey::RiskConfig)
}

fn instance_get<T>(env: &Env, key: DataKey) -> T
where
    T: soroban_sdk::TryFromVal<Env, Val>,
{
    env.storage()
        .instance()
        .get(&key)
        .unwrap_or_else(|| panic_with_error!(env, Error::NotInitialized))
}

fn load_pool(env: &Env) -> PoolState {
    require_initialized(env);
    instance_get(env, DataKey::PoolState)
}

fn save_pool(env: &Env, pool: &PoolState) {
    env.storage().instance().set(&DataKey::PoolState, pool);
    bump_instance(env);
}

fn next_position_id(env: &Env) -> u64 {
    let id: u64 = instance_get(env, DataKey::NextPositionId);
    env.storage()
        .instance()
        .set(&DataKey::NextPositionId, &checked_add_u64(env, id, 1));
    id
}

fn load_position(env: &Env, id: u64) -> LeveragePosition {
    let key = DataKey::Position(id);
    let position = env
        .storage()
        .persistent()
        .get(&key)
        .unwrap_or_else(|| panic_with_error!(env, Error::PositionNotFound));
    bump_persistent(env, &key);
    position
}

fn save_position(env: &Env, position: &LeveragePosition) {
    let key = DataKey::Position(position.id);
    env.storage().persistent().set(&key, position);
    bump_persistent(env, &key);
}

fn get_lp_shares_internal(env: &Env, lender: &Address) -> i128 {
    let key = DataKey::LpShares(lender.clone());
    let value = env.storage().persistent().get(&key).unwrap_or(0);
    if value > 0 {
        bump_persistent(env, &key);
    }
    value
}

fn set_lp_shares(env: &Env, lender: &Address, amount: i128) {
    let key = DataKey::LpShares(lender.clone());
    env.storage().persistent().set(&key, &amount);
    bump_persistent(env, &key);
}

fn get_market_borrowed(env: &Env, market_id: u64) -> i128 {
    let key = DataKey::MarketBorrowed(market_id);
    let value = env.storage().persistent().get(&key).unwrap_or(0);
    if value > 0 {
        bump_persistent(env, &key);
    }
    value
}

fn set_market_borrowed(env: &Env, market_id: u64, amount: i128) {
    let key = DataKey::MarketBorrowed(market_id);
    env.storage().persistent().set(&key, &amount);
    bump_persistent(env, &key);
}

fn market_shares_key(market_id: u64, buy_yes: bool) -> DataKey {
    if buy_yes {
        DataKey::MarketYesShares(market_id)
    } else {
        DataKey::MarketNoShares(market_id)
    }
}

fn get_market_shares(env: &Env, market_id: u64, buy_yes: bool) -> i128 {
    let key = market_shares_key(market_id, buy_yes);
    let value = env.storage().persistent().get(&key).unwrap_or(0);
    if value > 0 {
        bump_persistent(env, &key);
    }
    value
}

fn add_market_shares(env: &Env, market_id: u64, buy_yes: bool, amount: i128) {
    let key = market_shares_key(market_id, buy_yes);
    let value = checked_add(env, get_market_shares(env, market_id, buy_yes), amount);
    env.storage().persistent().set(&key, &value);
    bump_persistent(env, &key);
}

fn subtract_market_shares(env: &Env, market_id: u64, buy_yes: bool, amount: i128) {
    let key = market_shares_key(market_id, buy_yes);
    let value = checked_sub(env, get_market_shares(env, market_id, buy_yes), amount);
    env.storage().persistent().set(&key, &value);
    bump_persistent(env, &key);
}

fn get_market_open_count(env: &Env, market_id: u64) -> u64 {
    let key = DataKey::MarketOpenCount(market_id);
    let value = env.storage().persistent().get(&key).unwrap_or(0);
    if value > 0 {
        bump_persistent(env, &key);
    }
    value
}

fn get_user_position_count_internal(env: &Env, user: &Address) -> u64 {
    let key = DataKey::UserPositionCount(user.clone());
    let value = env.storage().persistent().get(&key).unwrap_or(0);
    if value > 0 {
        bump_persistent(env, &key);
    }
    value
}

fn append_user_position(env: &Env, user: &Address, position_id: u64) {
    let count = get_user_position_count_internal(env, user);
    let item_key = DataKey::UserPositionAt(user.clone(), count);
    env.storage().persistent().set(&item_key, &position_id);
    bump_persistent(env, &item_key);

    let count_key = DataKey::UserPositionCount(user.clone());
    let next = checked_add_u64(env, count, 1);
    env.storage().persistent().set(&count_key, &next);
    bump_persistent(env, &count_key);
}

fn append_active_position(env: &Env, position_id: u64, index: u64) {
    let item_key = DataKey::ActivePositionAt(index);
    let index_key = DataKey::ActivePositionIndex(position_id);
    env.storage().persistent().set(&item_key, &position_id);
    env.storage().persistent().set(&index_key, &index);
    bump_persistent(env, &item_key);
    bump_persistent(env, &index_key);
}

fn remove_active_position(env: &Env, position_id: u64, count: u64) {
    if count == 0 {
        panic_with_error!(env, Error::Overflow);
    }
    let index_key = DataKey::ActivePositionIndex(position_id);
    let index: u64 = env
        .storage()
        .persistent()
        .get(&index_key)
        .unwrap_or_else(|| panic_with_error!(env, Error::PositionNotFound));
    let last_index = count - 1;
    let last_key = DataKey::ActivePositionAt(last_index);
    let last_id: u64 = env
        .storage()
        .persistent()
        .get(&last_key)
        .unwrap_or_else(|| panic_with_error!(env, Error::PositionNotFound));

    if index != last_index {
        let item_key = DataKey::ActivePositionAt(index);
        env.storage().persistent().set(&item_key, &last_id);
        bump_persistent(env, &item_key);
        let moved_index_key = DataKey::ActivePositionIndex(last_id);
        env.storage().persistent().set(&moved_index_key, &index);
        bump_persistent(env, &moved_index_key);
    }
    env.storage().persistent().remove(&last_key);
    env.storage().persistent().remove(&index_key);
}

fn increment_market_count(env: &Env, market_id: u64) {
    let key = DataKey::MarketOpenCount(market_id);
    let value = checked_add_u64(env, get_market_open_count(env, market_id), 1);
    env.storage().persistent().set(&key, &value);
    bump_persistent(env, &key);
}

fn decrement_market_count(env: &Env, market_id: u64) {
    let key = DataKey::MarketOpenCount(market_id);
    let value = checked_sub_u64(env, get_market_open_count(env, market_id), 1);
    env.storage().persistent().set(&key, &value);
    bump_persistent(env, &key);
}

fn bump_instance(env: &Env) {
    env.storage()
        .instance()
        .extend_ttl(INSTANCE_TTL_THRESHOLD, INSTANCE_TTL_EXTEND);
}

fn bump_persistent(env: &Env, key: &DataKey) {
    env.storage()
        .persistent()
        .extend_ttl(key, PERSISTENT_TTL_THRESHOLD, PERSISTENT_TTL_EXTEND);
}

fn checked_add(env: &Env, a: i128, b: i128) -> i128 {
    a.checked_add(b)
        .unwrap_or_else(|| panic_with_error!(env, Error::Overflow))
}

fn checked_sub(env: &Env, a: i128, b: i128) -> i128 {
    a.checked_sub(b)
        .filter(|v| *v >= 0)
        .unwrap_or_else(|| panic_with_error!(env, Error::Overflow))
}

fn checked_mul(env: &Env, a: i128, b: i128) -> i128 {
    a.checked_mul(b)
        .unwrap_or_else(|| panic_with_error!(env, Error::Overflow))
}

fn checked_add_u64(env: &Env, a: u64, b: u64) -> u64 {
    a.checked_add(b)
        .unwrap_or_else(|| panic_with_error!(env, Error::Overflow))
}

fn checked_sub_u64(env: &Env, a: u64, b: u64) -> u64 {
    a.checked_sub(b)
        .unwrap_or_else(|| panic_with_error!(env, Error::Overflow))
}

fn mul_div_floor(env: &Env, a: i128, b: i128, denominator: i128) -> i128 {
    if a < 0 || b < 0 || denominator <= 0 {
        panic_with_error!(env, Error::InvalidAmount);
    }
    checked_mul(env, a, b) / denominator
}

fn mul_div_ceil(env: &Env, a: i128, b: i128, denominator: i128) -> i128 {
    if a < 0 || b < 0 || denominator <= 0 {
        panic_with_error!(env, Error::InvalidAmount);
    }
    let product = checked_mul(env, a, b);
    if product == 0 {
        0
    } else {
        checked_add(env, product, denominator - 1) / denominator
    }
}

fn min_i128(a: i128, b: i128) -> i128 {
    if a < b {
        a
    } else {
        b
    }
}

#[cfg(test)]
mod test;
