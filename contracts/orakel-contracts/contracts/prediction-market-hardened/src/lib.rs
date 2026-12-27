//! Orakel Prediction Market — Soroban binary prediction market with
//! bonded optimistic resolution and a multisig arbiter fallback.
//!
//! DESIGN OVERVIEW
//! ---------------
//! * Collateral: any SEP-41 token (USDC SAC on Stellar mainnet/testnet, 7 decimals).
//! * Shares: each market has YES and NO shares. 1 unit of collateral always
//!   backs exactly one complete set (1 YES + 1 NO), so the contract is
//!   solvent by construction: shares_outstanding(YES) == shares_outstanding(NO)
//!   == collateral locked for trading.
//! * AMM: Gnosis-style Fixed Product Market Maker (x * y = k on the two
//!   share reserves). Rounding always favors the pool.
//! * Resolution: bonded proposer -> dispute window -> permissionless
//!   finalize. If disputed, only the arbiter (a Stellar account configured
//!   as 2-of-3 multisig OFF-contract, via native signer weights/thresholds)
//!   can settle.
//! * Outcomes: Yes / No / Void. Void pays 0.5 collateral per share
//!   (both sides), used for cancelled/abandoned fixtures.
//!
//! SECURITY INVARIANTS (see SECURITY_REVIEW.md for the full threat model)
//! I1. token_balance(contract) >= trading_collateral + bonds_held + fees_accrued
//! I2. yes_outstanding == no_outstanding until settlement (complete-set minting only)
//! I3. yes_reserve * no_reserve never decreases on a trade (rounding favors pool)
//! I4. No state transition can be skipped: Open -> (lock by time) ->
//!     Proposed -> [Disputed] -> Resolved. Claims only in Resolved.
//! I5. Trading is impossible at/after lock_time regardless of state flags.
//! I6. Pausing blocks new risk (trading/liquidity/market creation) but can
//!     never block exits (finalize, arbiter_resolve, claim, claim_lp).

#![no_std]

use soroban_sdk::{
    contract, contracterror, contractimpl, contracttype, panic_with_error, symbol_short, token,
    Address, Bytes, BytesN, Env, String, Symbol,
};

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const BPS_DENOM: i128 = 10_000;
/// Hard cap on combined fees (5%) — admin can never set abusive fees.
const MAX_TOTAL_FEE_BPS: u32 = 500;
/// Governance delay before a newly nominated arbiter can take control.
const ARBITER_TIMELOCK: u64 = 48 * 60 * 60;
const MIN_QUESTION_BYTES: u32 = 10;
const MAX_QUESTION_BYTES: u32 = 280;
const MIN_CID_BYTES: usize = 46;
const MAX_CID_BYTES: usize = 96;
/// Minimum liquidity permanently locked in a pool on creation, so reserves
/// can never be fully drained and division by ~zero cannot occur.
const MIN_LOCKED_LIQUIDITY: i128 = 1_000; // 0.0001 USDC at 7 decimals
/// Minimum dispute window (seconds). Prevents creating markets whose
/// proposals finalize before anyone could realistically dispute.
const MIN_DISPUTE_WINDOW: u64 = 15 * 60; // 15 min (use >= 2h in production)
/// Storage TTL management (ledgers). ~17,280 ledgers/day at 5s.
const INSTANCE_TTL_THRESHOLD: u32 = 17_280 * 30;
const INSTANCE_TTL_EXTEND: u32 = 17_280 * 365;
const PERSISTENT_TTL_THRESHOLD: u32 = 17_280 * 30;
const PERSISTENT_TTL_EXTEND: u32 = 17_280 * 365;

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    AlreadyInitialized = 1,
    NotInitialized = 2,
    NotAuthorized = 3,
    Paused = 4,
    MarketNotFound = 5,
    InvalidTimes = 6,
    InvalidAmount = 7,
    TradingLocked = 8,
    TradingNotLocked = 9,
    WrongState = 10,
    TooEarlyToPropose = 11,
    AlreadyProposed = 12,
    NothingProposed = 13,
    DisputeWindowOpen = 14,
    DisputeWindowClosed = 15,
    AlreadyDisputed = 16,
    NotDisputed = 17,
    NotResolved = 18,
    NothingToClaim = 19,
    SlippageExceeded = 20,
    PositionCapExceeded = 21,
    InsufficientShares = 22,
    InsufficientLiquidity = 23,
    BondTooSmall = 24,
    FeeTooHigh = 25,
    Overflow = 26,
    SelfDispute = 27,
    InvalidOutcome = 28,
    InvalidEvidence = 29,
    InvariantViolation = 30,
    InvalidQuestion = 31,
    InvalidCategory = 32,
    InvalidCriteria = 33,
    DuplicateMarket = 34,
    BondBelowLiquidity = 35,
    ArbiterChangeNotReady = 36,
    NoPendingArbiter = 37,
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

#[contracttype]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
pub enum Outcome {
    Yes = 0,
    No = 1,
    /// Match cancelled / question unresolvable. Every share pays 0.5.
    Void = 2,
}

#[contracttype]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
pub enum MarketState {
    /// Trading allowed until `lock_time` (enforced by time, not this flag).
    Open = 0,
    /// An outcome has been proposed and its bond escrowed.
    Proposed = 1,
    /// Proposal was disputed; only the arbiter can settle now.
    Disputed = 2,
    /// Outcome is final. Claims are enabled.
    Resolved = 3,
}

#[contracttype]
#[derive(Clone, Debug)]
pub struct Market {
    pub id: u64,
    /// Human-readable question, e.g. "Will Team A beat Team B on 2026-07-10?"
    pub question: String,
    /// Category tag, e.g. "football", "cricket", "f1". Sport-agnostic.
    pub category: Symbol,
    /// Off-chain pointer (IPFS CID / URL hash) to full resolution criteria +
    /// the NAMED official data source. Judges will ask; put it on-chain.
    pub criteria_ref: String,
    /// Trading halts at this unix time (set BEFORE event start / info release).
    pub lock_time: u64,
    /// Earliest time an outcome may be proposed (event end estimate).
    pub resolve_time: u64,
    /// Seconds after a proposal during which it can be disputed.
    pub dispute_window: u64,
    /// Max cumulative collateral a single address may spend buying into this
    /// market. Part of the insider-trading mitigation. 0 = no cap.
    pub position_cap: i128,
    /// Required bond for propose() and dispute().
    pub bond: i128,
    pub state: MarketState,
    // ---- AMM ----
    pub yes_reserve: i128,
    pub no_reserve: i128,
    pub total_lp_shares: i128,
    /// Collateral owed to LPs from trading fees.
    pub lp_fees_accrued: i128,
    /// Complete-set backing until resolution. Afterwards this is the remaining
    /// redemption balance, including LP fees, locked liquidity and rounding dust.
    pub collateral_locked: i128,
    // ---- Resolution ----
    pub proposer: Option<Address>,
    /// Encoded Outcome (0=Yes,1=No,2=Void); None until proposed.
    /// Stored as u32 because Option<enum> lacks infallible ScVal conversion.
    pub proposed_outcome: Option<u32>,
    /// SHA-256 of the exact evidence file bytes. Retained even after an overturn.
    /// SDK 21 needs an infallible ScVal conversion for optional fields.
    /// The typed propose argument enforces the 32-byte length on the sole write.
    pub evidence_hash: Option<Bytes>,
    pub proposal_time: u64,
    pub disputer: Option<Address>,
    /// Encoded final Outcome; None until Resolved.
    pub outcome: Option<u32>,
    /// Remaining pool payout for unclaimed LP shares, including locked dust.
    pub pool_payout_total: i128,
}

/// A write-once snapshot of the transition to Resolved. Times are UNIX seconds.
/// Unlike Market, this value does not change when LPs redeem or admin rotates keys.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ResolutionReceipt {
    pub market_id: u64,
    pub proposed_outcome: u32,
    pub final_outcome: u32,
    pub evidence_hash: BytesN<32>,
    pub proposer: Address,
    pub disputer: Option<Address>,
    pub arbiter: Option<Address>,
    pub proposal_time: u64,
    pub resolved_at: u64,
    pub resolution_ledger: u32,
    pub initial_pool_payout: i128,
    pub bond: i128,
}

#[contracttype]
#[derive(Clone, Debug, Default)]
pub struct Position {
    pub yes: i128,
    pub no: i128,
    /// Cumulative collateral spent on buys (for position_cap enforcement).
    pub spent: i128,
}

#[contracttype]
#[derive(Clone)]
pub enum DataKey {
    Admin,
    /// Arbiter address. MUST be a Stellar account configured as a real
    /// multisig (e.g. 2-of-3 med_threshold) — the contract only sees one
    /// Address and calls require_auth() on it; the M-of-N logic lives in
    /// Stellar's native signer weights.
    Arbiter,
    PendingArbiter,
    PendingArbiterEta,
    /// SEP-41 collateral token (USDC SAC).
    Token,
    Paused,
    ProtocolFeeBps,
    LpFeeBps,
    MinBond,
    MarketCount,
    ProtocolFees,
    Market(u64),
    MarketQuestion(String),
    Position(u64, Address),
    LpShares(u64, Address),
    Receipt(u64),
}

// ---------------------------------------------------------------------------
// Contract
// ---------------------------------------------------------------------------

#[contract]
pub struct OrakelMarket;

#[contractimpl]
impl OrakelMarket {
    // ------------------------------------------------------------------
    // Init & admin
    // ------------------------------------------------------------------

    pub fn initialize(
        env: Env,
        admin: Address,
        arbiter: Address,
        token: Address,
        protocol_fee_bps: u32,
        lp_fee_bps: u32,
        min_bond: i128,
    ) {
        // Prevent a third party from front-running a separately deployed
        // contract instance and installing an admin address they do not own.
        admin.require_auth();
        if env.storage().instance().has(&DataKey::Admin) {
            panic_with_error!(&env, Error::AlreadyInitialized);
        }
        if admin == arbiter {
            panic_with_error!(&env, Error::NotAuthorized);
        }
        if protocol_fee_bps + lp_fee_bps > MAX_TOTAL_FEE_BPS {
            panic_with_error!(&env, Error::FeeTooHigh);
        }
        if min_bond <= 0 {
            panic_with_error!(&env, Error::InvalidAmount);
        }
        let s = env.storage().instance();
        s.set(&DataKey::Admin, &admin);
        s.set(&DataKey::Arbiter, &arbiter);
        s.set(&DataKey::Token, &token);
        s.set(&DataKey::Paused, &false);
        s.set(&DataKey::ProtocolFeeBps, &protocol_fee_bps);
        s.set(&DataKey::LpFeeBps, &lp_fee_bps);
        s.set(&DataKey::MinBond, &min_bond);
        s.set(&DataKey::MarketCount, &0u64);
        s.set(&DataKey::ProtocolFees, &0i128);
        extend_instance(&env);
    }

    /// Emergency stop. Blocks NEW risk only — never blocks exits (I6).
    pub fn set_paused(env: Env, paused: bool) {
        require_admin(&env);
        env.storage().instance().set(&DataKey::Paused, &paused);
        env.events().publish((symbol_short!("paused"),), paused);
    }

    /// Schedule an arbiter rotation. The delay gives users and operators time
    /// to inspect the new Stellar multisig account before it gains authority.
    pub fn set_arbiter(env: Env, new_arbiter: Address) {
        require_admin(&env);
        let current: Address = env
            .storage()
            .instance()
            .get(&DataKey::Arbiter)
            .unwrap_or_else(|| panic_with_error!(&env, Error::NotInitialized));
        if new_arbiter == current {
            panic_with_error!(&env, Error::InvalidAmount);
        }
        let eta = env
            .ledger()
            .timestamp()
            .checked_add(ARBITER_TIMELOCK)
            .unwrap_or_else(|| panic_with_error!(&env, Error::Overflow));
        let s = env.storage().instance();
        s.set(&DataKey::PendingArbiter, &new_arbiter);
        s.set(&DataKey::PendingArbiterEta, &eta);
        env.events()
            .publish((symbol_short!("arb_sched"), new_arbiter), eta);
    }

    /// Execute a previously scheduled arbiter rotation after the timelock.
    pub fn execute_arbiter(env: Env) {
        require_admin(&env);
        let s = env.storage().instance();
        let new_arbiter: Address = s
            .get(&DataKey::PendingArbiter)
            .unwrap_or_else(|| panic_with_error!(&env, Error::NoPendingArbiter));
        let eta: u64 = s
            .get(&DataKey::PendingArbiterEta)
            .unwrap_or_else(|| panic_with_error!(&env, Error::NoPendingArbiter));
        if env.ledger().timestamp() < eta {
            panic_with_error!(&env, Error::ArbiterChangeNotReady);
        }
        env.storage()
            .instance()
            .set(&DataKey::Arbiter, &new_arbiter);
        s.remove(&DataKey::PendingArbiter);
        s.remove(&DataKey::PendingArbiterEta);
        env.events()
            .publish((symbol_short!("arbiter"),), new_arbiter);
    }

    pub fn cancel_arbiter(env: Env) {
        require_admin(&env);
        let s = env.storage().instance();
        if !s.has(&DataKey::PendingArbiter) {
            panic_with_error!(&env, Error::NoPendingArbiter);
        }
        s.remove(&DataKey::PendingArbiter);
        s.remove(&DataKey::PendingArbiterEta);
        env.events().publish((symbol_short!("arb_can"),), ());
    }

    pub fn get_pending_arbiter(env: Env) -> (Option<Address>, u64) {
        let s = env.storage().instance();
        (
            s.get(&DataKey::PendingArbiter),
            s.get(&DataKey::PendingArbiterEta).unwrap_or(0),
        )
    }

    pub fn get_arbiter(env: Env) -> Address {
        env.storage()
            .instance()
            .get(&DataKey::Arbiter)
            .unwrap_or_else(|| panic_with_error!(&env, Error::NotInitialized))
    }

    pub fn set_fees(env: Env, protocol_fee_bps: u32, lp_fee_bps: u32) {
        require_admin(&env);
        if protocol_fee_bps + lp_fee_bps > MAX_TOTAL_FEE_BPS {
            panic_with_error!(&env, Error::FeeTooHigh);
        }
        let s = env.storage().instance();
        s.set(&DataKey::ProtocolFeeBps, &protocol_fee_bps);
        s.set(&DataKey::LpFeeBps, &lp_fee_bps);
    }

    pub fn withdraw_protocol_fees(env: Env, to: Address) -> i128 {
        require_admin(&env);
        let s = env.storage().instance();
        let amount: i128 = s.get(&DataKey::ProtocolFees).unwrap_or(0);
        if amount <= 0 {
            panic_with_error!(&env, Error::NothingToClaim);
        }
        s.set(&DataKey::ProtocolFees, &0i128);
        token_client(&env).transfer(&env.current_contract_address(), &to, &amount);
        env.events().publish((symbol_short!("feeswd"),), amount);
        amount
    }

    // ------------------------------------------------------------------
    // Market lifecycle
    // ------------------------------------------------------------------

    /// Create a market and seed its AMM. Admin-gated in hackathon scope
    /// (permissionless creation = spam + malicious-question risk; see L-1).
    /// The creator's `initial_liquidity` is split into equal YES/NO reserves
    /// (starting price 0.50) and the creator receives LP shares, minus a
    /// small permanently-locked amount (prevents full-drain / div-by-zero).
    #[allow(clippy::too_many_arguments)]
    pub fn create_market(
        env: Env,
        creator: Address,
        question: String,
        category: Symbol,
        criteria_ref: String,
        lock_time: u64,
        resolve_time: u64,
        dispute_window: u64,
        position_cap: i128,
        bond: i128,
        initial_liquidity: i128,
    ) -> u64 {
        require_admin(&env); // admin == creator in practice; both auths checked
        creator.require_auth();
        require_not_paused(&env);
        validate_question(&env, &question);
        validate_category(&env, &category);
        validate_criteria(&env, &criteria_ref);

        let question_key = DataKey::MarketQuestion(question.clone());
        if env.storage().persistent().has(&question_key) {
            panic_with_error!(&env, Error::DuplicateMarket);
        }

        let now = env.ledger().timestamp();
        if !(now < lock_time && lock_time <= resolve_time) {
            panic_with_error!(&env, Error::InvalidTimes);
        }
        if dispute_window < MIN_DISPUTE_WINDOW {
            panic_with_error!(&env, Error::InvalidTimes);
        }
        // Reject an impossible earliest deadline before taking any collateral.
        challenge_deadline(&env, resolve_time, dispute_window);
        let min_bond: i128 = env.storage().instance().get(&DataKey::MinBond).unwrap_or(0);
        if bond < min_bond {
            panic_with_error!(&env, Error::BondTooSmall);
        }
        if initial_liquidity < 2 * MIN_LOCKED_LIQUIDITY {
            panic_with_error!(&env, Error::InsufficientLiquidity);
        }
        if bond < initial_liquidity {
            panic_with_error!(&env, Error::BondBelowLiquidity);
        }
        if position_cap < 0 {
            panic_with_error!(&env, Error::InvalidAmount);
        }

        // Pull collateral, mint complete sets into the pool.
        token_client(&env).transfer(
            &creator,
            &env.current_contract_address(),
            &initial_liquidity,
        );

        let id: u64 = env
            .storage()
            .instance()
            .get(&DataKey::MarketCount)
            .unwrap_or(0);

        let market = Market {
            id,
            question,
            category: category.clone(),
            criteria_ref,
            lock_time,
            resolve_time,
            dispute_window,
            position_cap,
            bond,
            state: MarketState::Open,
            yes_reserve: initial_liquidity,
            no_reserve: initial_liquidity,
            total_lp_shares: initial_liquidity,
            lp_fees_accrued: 0,
            collateral_locked: initial_liquidity,
            proposer: None,
            proposed_outcome: None,
            evidence_hash: None,
            proposal_time: 0,
            disputer: None,
            outcome: None,
            pool_payout_total: 0,
        };
        save_market(&env, &market);
        env.storage().persistent().set(&question_key, &id);
        env.storage().persistent().extend_ttl(
            &question_key,
            PERSISTENT_TTL_THRESHOLD,
            PERSISTENT_TTL_EXTEND,
        );

        // Creator LP shares, minus permanently locked dust.
        let creator_lp = initial_liquidity - MIN_LOCKED_LIQUIDITY;
        set_lp_shares(&env, id, &creator, creator_lp);

        env.storage()
            .instance()
            .set(&DataKey::MarketCount, &(id + 1));
        env.events().publish(
            (symbol_short!("mkt_new"), id, category),
            (creator, bond, initial_liquidity, lock_time, resolve_time),
        );
        extend_instance(&env);
        id
    }

    // ------------------------------------------------------------------
    // Liquidity
    // ------------------------------------------------------------------

    /// Add liquidity proportional to current reserves (Gnosis FPMM style):
    /// deposit `amount` collateral -> mint `amount` complete sets -> add the
    /// proportional amounts to reserves -> refund the surplus outcome shares
    /// to the LP as a position. LP shares minted pro-rata on the larger reserve.
    pub fn add_liquidity(env: Env, market_id: u64, from: Address, amount: i128) -> i128 {
        from.require_auth();
        require_not_paused(&env);
        if amount <= 0 {
            panic_with_error!(&env, Error::InvalidAmount);
        }
        let mut m = load_market(&env, market_id);
        require_open_for_trading(&env, &m);

        token_client(&env).transfer(&from, &env.current_contract_address(), &amount);

        let (y, n) = (m.yes_reserve, m.no_reserve);
        let max_r = if y >= n { y } else { n };

        // Proportional adds (floor). Surplus of the cheaper side goes to the LP.
        let add_y = mul_div_floor(&env, amount, y, max_r);
        let add_n = mul_div_floor(&env, amount, n, max_r);
        let surplus_y = amount - add_y;
        let surplus_n = amount - add_n;

        let lp_minted = mul_div_floor(&env, amount, m.total_lp_shares, max_r);
        if lp_minted <= 0 {
            panic_with_error!(&env, Error::InvalidAmount);
        }

        m.yes_reserve = checked_add(&env, m.yes_reserve, add_y);
        m.no_reserve = checked_add(&env, m.no_reserve, add_n);
        m.total_lp_shares = checked_add(&env, m.total_lp_shares, lp_minted);
        m.collateral_locked = checked_add(&env, m.collateral_locked, amount);

        if surplus_y > 0 || surplus_n > 0 {
            let mut pos = get_position(&env, market_id, &from);
            pos.yes = checked_add(&env, pos.yes, surplus_y);
            pos.no = checked_add(&env, pos.no, surplus_n);
            set_position(&env, market_id, &from, &pos);
        }

        let cur = get_lp_shares(&env, market_id, &from);
        set_lp_shares(&env, market_id, &from, checked_add(&env, cur, lp_minted));
        save_market(&env, &m);

        env.events()
            .publish((symbol_short!("liq_add"), market_id, from), amount);
        lp_minted
    }

    /// Remove liquidity BEFORE resolution: burn LP shares, receive pro-rata
    /// YES/NO shares from the reserves (NOT collateral — the pool cannot know
    /// final value yet). After resolution use `claim_lp` instead.
    pub fn remove_liquidity(env: Env, market_id: u64, from: Address, lp_amount: i128) {
        from.require_auth();
        if lp_amount <= 0 {
            panic_with_error!(&env, Error::InvalidAmount);
        }
        let mut m = load_market(&env, market_id);
        if m.state == MarketState::Resolved {
            panic_with_error!(&env, Error::WrongState); // use claim_lp
        }
        let bal = get_lp_shares(&env, market_id, &from);
        if lp_amount > bal {
            panic_with_error!(&env, Error::InsufficientShares);
        }
        // Keep the permanently locked floor in the pool.
        if m.total_lp_shares - lp_amount < MIN_LOCKED_LIQUIDITY {
            panic_with_error!(&env, Error::InsufficientLiquidity);
        }

        let out_y = mul_div_floor(&env, m.yes_reserve, lp_amount, m.total_lp_shares);
        let out_n = mul_div_floor(&env, m.no_reserve, lp_amount, m.total_lp_shares);
        // Pro-rata share of accrued LP fees is paid out in collateral now.
        let fee_out = mul_div_floor(&env, m.lp_fees_accrued, lp_amount, m.total_lp_shares);

        m.yes_reserve -= out_y;
        m.no_reserve -= out_n;
        m.lp_fees_accrued -= fee_out;
        m.total_lp_shares -= lp_amount;

        set_lp_shares(&env, market_id, &from, bal - lp_amount);
        let mut pos = get_position(&env, market_id, &from);
        pos.yes = checked_add(&env, pos.yes, out_y);
        pos.no = checked_add(&env, pos.no, out_n);
        set_position(&env, market_id, &from, &pos);
        save_market(&env, &m);

        if fee_out > 0 {
            token_client(&env).transfer(&env.current_contract_address(), &from, &fee_out);
        }
        env.events()
            .publish((symbol_short!("liq_rem"), market_id, from), lp_amount);
    }

    // ------------------------------------------------------------------
    // Trading (FPMM)
    // ------------------------------------------------------------------

    /// Buy YES (buy_yes=true) or NO shares with `amount_in` collateral.
    /// Fees are taken from the input. Reverts if output < `min_shares_out`
    /// (caller-side slippage protection) or the position cap is exceeded.
    pub fn buy(
        env: Env,
        market_id: u64,
        from: Address,
        buy_yes: bool,
        amount_in: i128,
        min_shares_out: i128,
    ) -> i128 {
        from.require_auth();
        require_not_paused(&env);
        if amount_in <= 0 {
            panic_with_error!(&env, Error::InvalidAmount);
        }
        let mut m = load_market(&env, market_id);
        require_open_for_trading(&env, &m);

        // Position cap (insider-trading mitigation; 0 = uncapped).
        let mut pos = get_position(&env, market_id, &from);
        let new_spent = checked_add(&env, pos.spent, amount_in);
        if m.position_cap > 0 && new_spent > m.position_cap {
            panic_with_error!(&env, Error::PositionCapExceeded);
        }

        token_client(&env).transfer(&from, &env.current_contract_address(), &amount_in);

        let (proto_fee, lp_fee) = split_fees(&env, amount_in);
        let invest = amount_in - proto_fee - lp_fee;
        if invest <= 0 {
            panic_with_error!(&env, Error::InvalidAmount);
        }
        accrue_fees(&env, &mut m, proto_fee, lp_fee);

        // Mint `invest` complete sets, swap the unwanted side into the pool.
        // yes_out = invest + y - ceil(y*n / (n+invest))   [buying YES]
        let (y, n) = (m.yes_reserve, m.no_reserve);
        let shares_out = if buy_yes {
            let new_y = mul_div_ceil(&env, y, n, checked_add(&env, n, invest));
            let out = checked_add(&env, invest, y) - new_y;
            m.yes_reserve = new_y;
            m.no_reserve = checked_add(&env, n, invest);
            out
        } else {
            let new_n = mul_div_ceil(&env, y, n, checked_add(&env, y, invest));
            let out = checked_add(&env, invest, n) - new_n;
            m.no_reserve = new_n;
            m.yes_reserve = checked_add(&env, y, invest);
            out
        };

        if shares_out < min_shares_out {
            panic_with_error!(&env, Error::SlippageExceeded);
        }
        if shares_out <= 0 {
            panic_with_error!(&env, Error::InvalidAmount);
        }
        require_product_preserved(&env, y, n, &m);

        m.collateral_locked = checked_add(&env, m.collateral_locked, invest);
        if buy_yes {
            pos.yes = checked_add(&env, pos.yes, shares_out);
        } else {
            pos.no = checked_add(&env, pos.no, shares_out);
        }
        pos.spent = new_spent;
        set_position(&env, market_id, &from, &pos);
        save_market(&env, &m);

        env.events().publish(
            (symbol_short!("buy"), market_id, from),
            (buy_yes, amount_in, shares_out),
        );
        shares_out
    }

    /// Sell `shares_in` YES/NO shares back to the pool for collateral.
    /// Uses the closed-form FPMM sell: solve (y + s - x)(n - x) = y*n for x
    /// (selling YES), pay x minus fees. Rounding favors the pool.
    pub fn sell(
        env: Env,
        market_id: u64,
        from: Address,
        sell_yes: bool,
        shares_in: i128,
        min_amount_out: i128,
    ) -> i128 {
        from.require_auth();
        require_not_paused(&env);
        if shares_in <= 0 {
            panic_with_error!(&env, Error::InvalidAmount);
        }
        let mut m = load_market(&env, market_id);
        require_open_for_trading(&env, &m);

        let mut pos = get_position(&env, market_id, &from);
        if sell_yes {
            if pos.yes < shares_in {
                panic_with_error!(&env, Error::InsufficientShares);
            }
        } else if pos.no < shares_in {
            panic_with_error!(&env, Error::InsufficientShares);
        }

        // x = ((a + s + b) - sqrt((a + s + b)^2 - 4*s*b)) / 2
        // where a = reserve of the side being sold, b = the other reserve.
        let (a, b) = if sell_yes {
            (m.yes_reserve, m.no_reserve)
        } else {
            (m.no_reserve, m.yes_reserve)
        };
        let sum = checked_add(&env, checked_add(&env, a, shares_in), b);
        let four_sb = checked_mul(&env, 4, checked_mul(&env, shares_in, b));
        let disc = checked_debit(&env, checked_mul(&env, sum, sum), four_sb);
        // The root is subtracted. Round it UP so x never exceeds the smaller
        // root of the pricing quadratic, even for a non-square discriminant.
        let root = ceil_sqrt(&env, disc);
        let x = checked_debit(&env, sum, root) / 2;
        if x <= 0 || x >= b {
            // x >= b would drain the opposite reserve entirely.
            panic_with_error!(&env, Error::InsufficientLiquidity);
        }

        // Burn x complete sets from the pool; return collateral minus fees.
        if sell_yes {
            m.yes_reserve = checked_add(&env, a, shares_in) - x;
            m.no_reserve = b - x;
            pos.yes -= shares_in;
        } else {
            m.no_reserve = checked_add(&env, a, shares_in) - x;
            m.yes_reserve = b - x;
            pos.no -= shares_in;
        }
        if m.yes_reserve < MIN_LOCKED_LIQUIDITY || m.no_reserve < MIN_LOCKED_LIQUIDITY {
            panic_with_error!(&env, Error::InsufficientLiquidity);
        }
        require_product_preserved(&env, a, b, &m);

        let (proto_fee, lp_fee) = split_fees(&env, x);
        let payout = x - proto_fee - lp_fee;
        if payout < min_amount_out {
            panic_with_error!(&env, Error::SlippageExceeded);
        }
        accrue_fees(&env, &mut m, proto_fee, lp_fee);
        m.collateral_locked = checked_debit(&env, m.collateral_locked, x);

        set_position(&env, market_id, &from, &pos);
        save_market(&env, &m);
        token_client(&env).transfer(&env.current_contract_address(), &from, &payout);

        env.events().publish(
            (symbol_short!("sell"), market_id, from),
            (sell_yes, shares_in, payout),
        );
        payout
    }

    // ------------------------------------------------------------------
    // Resolution: propose -> (dispute) -> finalize / arbiter_resolve
    // ------------------------------------------------------------------

    /// Propose an outcome after `resolve_time`, escrowing the market's bond.
    /// The proposer authorizes the outcome and its evidence commitment together.
    /// Watchers and arbiters must verify the contents of the evidence off-chain.
    pub fn propose(
        env: Env,
        market_id: u64,
        proposer: Address,
        outcome: Outcome,
        evidence_hash: BytesN<32>,
    ) {
        proposer.require_auth();
        let mut m = load_market(&env, market_id);
        if m.state != MarketState::Open {
            panic_with_error!(&env, Error::AlreadyProposed);
        }
        let now = env.ledger().timestamp();
        if now < m.resolve_time {
            panic_with_error!(&env, Error::TooEarlyToPropose);
        }
        // A proposal may land later than resolve_time. Check the actual deadline too.
        challenge_deadline(&env, now, m.dispute_window);
        if evidence_hash == BytesN::from_array(&env, &[0; 32]) {
            panic_with_error!(&env, Error::InvalidEvidence);
        }
        token_client(&env).transfer(&proposer, &env.current_contract_address(), &m.bond);

        m.state = MarketState::Proposed;
        m.proposer = Some(proposer.clone());
        m.proposed_outcome = Some(outcome as u32);
        m.evidence_hash = Some(evidence_hash.clone().into());
        m.proposal_time = now;
        save_market(&env, &m);

        env.events().publish(
            (symbol_short!("propose"), market_id, proposer),
            outcome as u32,
        );
        // Preserve the scalar proposal payload for deployed indexers.
        env.events()
            .publish((symbol_short!("evidence"), market_id), evidence_hash);
    }

    /// Dispute an active proposal within the dispute window, escrowing an
    /// equal bond. Escalates settlement to the arbiter multisig.
    pub fn dispute(env: Env, market_id: u64, disputer: Address) {
        disputer.require_auth();
        let mut m = load_market(&env, market_id);
        if m.state != MarketState::Proposed {
            panic_with_error!(&env, Error::NothingProposed);
        }
        let now = env.ledger().timestamp();
        if now >= challenge_deadline(&env, m.proposal_time, m.dispute_window) {
            panic_with_error!(&env, Error::DisputeWindowClosed);
        }
        // Self-disputes burn your own bond for nothing but could stall the
        // market to arbitration; cheap to block, so block it.
        if m.proposer == Some(disputer.clone()) {
            panic_with_error!(&env, Error::SelfDispute);
        }
        token_client(&env).transfer(&disputer, &env.current_contract_address(), &m.bond);

        m.state = MarketState::Disputed;
        m.disputer = Some(disputer.clone());
        save_market(&env, &m);

        env.events()
            .publish((symbol_short!("dispute"), market_id), disputer);
    }

    /// Permissionless finalize after an undisputed window. Returns the
    /// proposer's bond and freezes the outcome. Callable even when paused (I6).
    pub fn finalize(env: Env, market_id: u64) {
        let mut m = load_market(&env, market_id);
        if m.state != MarketState::Proposed {
            panic_with_error!(&env, Error::NothingProposed);
        }
        let now = env.ledger().timestamp();
        if now < challenge_deadline(&env, m.proposal_time, m.dispute_window) {
            panic_with_error!(&env, Error::DisputeWindowOpen);
        }
        let outcome = outcome_from_u32(&env, m.proposed_outcome.unwrap());
        let proposer = m.proposer.clone().unwrap();
        resolve_market(&env, &mut m, outcome, None);
        save_market(&env, &m);

        // Effects done; now interact: return the bond.
        token_client(&env).transfer(&env.current_contract_address(), &proposer, &m.bond);
        env.events()
            .publish((symbol_short!("final"), market_id), outcome as u32);
    }

    /// Arbiter (2-of-3 multisig Stellar account) settles a disputed market.
    /// Winner of the bond game gets their bond back + half the loser's bond;
    /// the other half accrues to the protocol (anti-collusion: disputing your
    /// own proposal from a second wallet always loses you half a bond).
    /// Callable even when paused (I6).
    pub fn arbiter_resolve(env: Env, market_id: u64, outcome: Outcome) {
        let arbiter: Address = env
            .storage()
            .instance()
            .get(&DataKey::Arbiter)
            .unwrap_or_else(|| panic_with_error!(&env, Error::NotInitialized));
        arbiter.require_auth();

        let mut m = load_market(&env, market_id);
        if m.state != MarketState::Disputed {
            panic_with_error!(&env, Error::NotDisputed);
        }
        let proposer = m.proposer.clone().unwrap();
        let disputer = m.disputer.clone().unwrap();
        let proposed = outcome_from_u32(&env, m.proposed_outcome.unwrap());
        let bond = m.bond;

        resolve_market(&env, &mut m, outcome, Some(arbiter));
        save_market(&env, &m);

        let half = bond / 2;
        let (winner_payout, winner) = if outcome == proposed {
            (checked_add(&env, bond, half), proposer)
        } else {
            (checked_add(&env, bond, half), disputer)
        };
        // Remaining half (plus rounding dust) to protocol.
        let to_protocol = checked_mul(&env, 2, bond) - winner_payout;
        let s = env.storage().instance();
        let pf: i128 = s.get(&DataKey::ProtocolFees).unwrap_or(0);
        s.set(&DataKey::ProtocolFees, &checked_add(&env, pf, to_protocol));

        token_client(&env).transfer(&env.current_contract_address(), &winner, &winner_payout);
        env.events()
            .publish((symbol_short!("arb_res"), market_id), outcome as u32);
    }

    // ------------------------------------------------------------------
    // Claims
    // ------------------------------------------------------------------

    /// Redeem a resolved position. Yes/No pay 1 per winning share; Void pays
    /// 0.5 per share on BOTH sides (floor — dust stays in the contract).
    /// Callable even when paused (I6).
    pub fn claim(env: Env, market_id: u64, user: Address) -> i128 {
        user.require_auth();
        let mut m = load_market(&env, market_id);
        if m.state != MarketState::Resolved {
            panic_with_error!(&env, Error::NotResolved);
        }
        let pos = get_position(&env, market_id, &user);
        let payout = payout_for(
            &env,
            &pos.yes,
            &pos.no,
            outcome_from_u32(&env, m.outcome.unwrap()),
        );
        if payout <= 0 {
            panic_with_error!(&env, Error::NothingToClaim);
        }
        // Effects before interaction: zero the position first.
        set_position(
            &env,
            market_id,
            &user,
            &Position {
                yes: 0,
                no: 0,
                spent: pos.spent,
            },
        );
        m.collateral_locked = checked_debit(&env, m.collateral_locked, payout);
        save_market(&env, &m);
        token_client(&env).transfer(&env.current_contract_address(), &user, &payout);
        env.events()
            .publish((symbol_short!("claim"), market_id, user), payout);
        payout
    }

    /// LP redemption after resolution: pro-rata share of the pool's final
    /// value (winning reserves valued at 1, plus accrued fees).
    /// Callable even when paused (I6).
    pub fn claim_lp(env: Env, market_id: u64, user: Address) -> i128 {
        user.require_auth();
        let mut m = load_market(&env, market_id);
        if m.state != MarketState::Resolved {
            panic_with_error!(&env, Error::NotResolved);
        }
        let lp = get_lp_shares(&env, market_id, &user);
        if lp <= 0 {
            panic_with_error!(&env, Error::NothingToClaim);
        }
        let payout = mul_div_floor(&env, m.pool_payout_total, lp, m.total_lp_shares);
        set_lp_shares(&env, market_id, &user, 0);
        m.pool_payout_total = checked_debit(&env, m.pool_payout_total, payout);
        m.total_lp_shares = checked_debit(&env, m.total_lp_shares, lp);
        m.collateral_locked = checked_debit(&env, m.collateral_locked, payout);
        save_market(&env, &m);
        if payout > 0 {
            token_client(&env).transfer(&env.current_contract_address(), &user, &payout);
        }
        env.events()
            .publish((symbol_short!("claim_lp"), market_id, user), payout);
        payout
    }

    // ------------------------------------------------------------------
    // Views
    // ------------------------------------------------------------------

    pub fn get_market(env: Env, market_id: u64) -> Market {
        load_market(&env, market_id)
    }

    /// Returns NotResolved for an open, proposed or disputed market.
    pub fn get_resolution_receipt(env: Env, market_id: u64) -> ResolutionReceipt {
        let key = DataKey::Receipt(market_id);
        let storage = env.storage().persistent();
        let receipt = storage.get(&key).unwrap_or_else(|| {
            // Distinguish an unknown ID from an unsettled or inconsistent market.
            if load_market(&env, market_id).state != MarketState::Resolved {
                panic_with_error!(&env, Error::NotResolved);
            }
            panic_with_error!(&env, Error::InvariantViolation)
        });
        storage.extend_ttl(&key, PERSISTENT_TTL_THRESHOLD, PERSISTENT_TTL_EXTEND);
        receipt
    }

    pub fn get_user_position(env: Env, market_id: u64, user: Address) -> Position {
        get_position(&env, market_id, &user)
    }

    pub fn get_user_lp(env: Env, market_id: u64, user: Address) -> i128 {
        get_lp_shares(&env, market_id, &user)
    }

    /// Signed maintenance transaction that keeps a user's position and LP
    /// entries live. If an entry has already been archived, clients must first
    /// submit the RestoreFootprint transaction returned by simulation.
    pub fn bump_user_ttl(env: Env, market_id: u64, user: Address) {
        user.require_auth();
        load_market(&env, market_id);
        extend_user_entries(&env, market_id, &user);
        extend_instance(&env);
        env.events()
            .publish((symbol_short!("ttl_bump"), market_id, user), ());
    }

    /// Current implied YES probability in bps (0..10_000).
    pub fn yes_price_bps(env: Env, market_id: u64) -> i128 {
        let m = load_market(&env, market_id);
        if let Some(outcome) = m.outcome {
            return match outcome_from_u32(&env, outcome) {
                Outcome::Yes => BPS_DENOM,
                Outcome::No => 0,
                Outcome::Void => BPS_DENOM / 2,
            };
        }
        // P(yes) = no_reserve / (yes_reserve + no_reserve)
        mul_div_floor(
            &env,
            m.no_reserve,
            BPS_DENOM,
            checked_add(&env, m.yes_reserve, m.no_reserve),
        )
    }

    pub fn market_count(env: Env) -> u64 {
        env.storage()
            .instance()
            .get(&DataKey::MarketCount)
            .unwrap_or(0)
    }
}

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

fn challenge_deadline(env: &Env, proposal_time: u64, dispute_window: u64) -> u64 {
    proposal_time
        .checked_add(dispute_window)
        .unwrap_or_else(|| panic_with_error!(env, Error::InvalidTimes))
}

fn resolve_market(env: &Env, m: &mut Market, outcome: Outcome, arbiter: Option<Address>) {
    m.state = MarketState::Resolved;
    m.outcome = Some(outcome as u32);
    // Freeze the pool's final value now so LP claims are O(1) and immune to
    // later reserve mutation: winning reserves pay 1 each, void pays 0.5 each,
    // plus all LP fees accrued.
    let pool_value = payout_for(env, &m.yes_reserve, &m.no_reserve, outcome);
    m.pool_payout_total = checked_add(env, pool_value, m.lp_fees_accrued);
    // Buys and sells exclude LP fees from trading collateral. Transfer the
    // unpaid fees to the redemption balance exactly once before clearing them.
    m.collateral_locked = checked_add(env, m.collateral_locked, m.lp_fees_accrued);
    m.lp_fees_accrued = 0;
    m.yes_reserve = 0;
    m.no_reserve = 0;

    // Snapshot in the same invocation as the state change and bond transfer.
    // A later read must never use the current ledger or administrator settings.
    let key = DataKey::Receipt(m.id);
    let storage = env.storage().persistent();
    if storage.has(&key) || arbiter.is_some() != m.disputer.is_some() {
        panic_with_error!(env, Error::InvariantViolation);
    }
    let receipt = ResolutionReceipt {
        market_id: m.id,
        proposed_outcome: m
            .proposed_outcome
            .unwrap_or_else(|| panic_with_error!(env, Error::InvariantViolation)),
        final_outcome: outcome as u32,
        evidence_hash: m
            .evidence_hash
            .clone()
            .and_then(|bytes| BytesN::try_from(bytes).ok())
            .unwrap_or_else(|| panic_with_error!(env, Error::InvalidEvidence)),
        proposer: m
            .proposer
            .clone()
            .unwrap_or_else(|| panic_with_error!(env, Error::InvariantViolation)),
        disputer: m.disputer.clone(),
        arbiter,
        proposal_time: m.proposal_time,
        resolved_at: env.ledger().timestamp(),
        resolution_ledger: env.ledger().sequence(),
        initial_pool_payout: m.pool_payout_total,
        bond: m.bond,
    };
    storage.set(&key, &receipt);
    storage.extend_ttl(&key, PERSISTENT_TTL_THRESHOLD, PERSISTENT_TTL_EXTEND);
}

fn outcome_from_u32(env: &Env, v: u32) -> Outcome {
    match v {
        0 => Outcome::Yes,
        1 => Outcome::No,
        2 => Outcome::Void,
        _ => panic_with_error!(env, Error::InvalidOutcome),
    }
}

fn payout_for(env: &Env, yes: &i128, no: &i128, outcome: Outcome) -> i128 {
    match outcome {
        Outcome::Yes => *yes,
        Outcome::No => *no,
        Outcome::Void => checked_add(env, *yes, *no) / 2,
    }
}

fn validate_question(env: &Env, question: &String) {
    let len = question.len();
    if !(MIN_QUESTION_BYTES..=MAX_QUESTION_BYTES).contains(&len) {
        panic_with_error!(env, Error::InvalidQuestion);
    }
    let mut buffer = [0u8; MAX_QUESTION_BYTES as usize];
    let bytes = &mut buffer[..len as usize];
    question.copy_into_slice(bytes);
    if bytes[0].is_ascii_whitespace() || bytes[bytes.len() - 1].is_ascii_whitespace() {
        panic_with_error!(env, Error::InvalidQuestion);
    }
    for byte in bytes {
        if *byte < 0x20 || *byte == 0x7f {
            panic_with_error!(env, Error::InvalidQuestion);
        }
    }
}

fn validate_category(env: &Env, category: &Symbol) {
    let valid = *category == symbol_short!("football")
        || *category == symbol_short!("cricket")
        || *category == symbol_short!("f1")
        || *category == symbol_short!("sports")
        || *category == symbol_short!("crypto")
        || *category == symbol_short!("politics")
        || *category == symbol_short!("business")
        || *category == symbol_short!("economy")
        || *category == symbol_short!("science")
        || *category == symbol_short!("weather")
        || *category == symbol_short!("general")
        || *category == symbol_short!("other");
    if !valid {
        panic_with_error!(env, Error::InvalidCategory);
    }
}

fn validate_criteria(env: &Env, criteria: &String) {
    let len = criteria.len() as usize;
    if len > MAX_CID_BYTES + 7 {
        panic_with_error!(env, Error::InvalidCriteria);
    }
    let mut buffer = [0u8; MAX_CID_BYTES + 7];
    let bytes = &mut buffer[..len];
    criteria.copy_into_slice(bytes);
    let cid = if bytes.starts_with(b"ipfs://") {
        &bytes[7..]
    } else {
        &bytes[..]
    };
    if cid.len() < MIN_CID_BYTES || cid.len() > MAX_CID_BYTES {
        panic_with_error!(env, Error::InvalidCriteria);
    }

    let cid_v0 = cid.len() == 46
        && cid.starts_with(b"Qm")
        && cid.iter().all(|byte| {
            byte.is_ascii_alphanumeric() && !matches!(*byte, b'0' | b'O' | b'I' | b'l')
        });
    let cid_v1 = cid.starts_with(b"b")
        && cid
            .iter()
            .all(|byte| byte.is_ascii_lowercase() || matches!(*byte, b'2'..=b'7'));
    if !cid_v0 && !cid_v1 {
        panic_with_error!(env, Error::InvalidCriteria);
    }
}

fn require_admin(env: &Env) {
    let admin: Address = env
        .storage()
        .instance()
        .get(&DataKey::Admin)
        .unwrap_or_else(|| panic_with_error!(env, Error::NotInitialized));
    admin.require_auth();
    extend_instance(env);
}

fn require_not_paused(env: &Env) {
    let paused: bool = env
        .storage()
        .instance()
        .get(&DataKey::Paused)
        .unwrap_or(false);
    if paused {
        panic_with_error!(env, Error::Paused);
    }
}

/// Trading requires: state Open AND now < lock_time. Time is the source of
/// truth (I5) — even if a state flag were somehow wrong, late trades revert.
fn require_open_for_trading(env: &Env, m: &Market) {
    if m.state != MarketState::Open {
        panic_with_error!(env, Error::TradingLocked);
    }
    if env.ledger().timestamp() >= m.lock_time {
        panic_with_error!(env, Error::TradingLocked);
    }
}

fn token_client(env: &Env) -> token::Client<'_> {
    let addr: Address = env
        .storage()
        .instance()
        .get(&DataKey::Token)
        .unwrap_or_else(|| panic_with_error!(env, Error::NotInitialized));
    token::Client::new(env, &addr)
}

fn split_fees(env: &Env, amount: i128) -> (i128, i128) {
    let s = env.storage().instance();
    let p: u32 = s.get(&DataKey::ProtocolFeeBps).unwrap_or(0);
    let l: u32 = s.get(&DataKey::LpFeeBps).unwrap_or(0);
    (
        mul_div_floor(env, amount, p as i128, BPS_DENOM),
        mul_div_floor(env, amount, l as i128, BPS_DENOM),
    )
}

fn accrue_fees(env: &Env, m: &mut Market, proto_fee: i128, lp_fee: i128) {
    if proto_fee > 0 {
        let s = env.storage().instance();
        let pf: i128 = s.get(&DataKey::ProtocolFees).unwrap_or(0);
        s.set(&DataKey::ProtocolFees, &checked_add(env, pf, proto_fee));
    }
    if lp_fee > 0 {
        m.lp_fees_accrued = checked_add(env, m.lp_fees_accrued, lp_fee);
    }
}

// ---- storage ----

fn load_market(env: &Env, id: u64) -> Market {
    let key = DataKey::Market(id);
    let m: Market = env
        .storage()
        .persistent()
        .get(&key)
        .unwrap_or_else(|| panic_with_error!(env, Error::MarketNotFound));
    env.storage()
        .persistent()
        .extend_ttl(&key, PERSISTENT_TTL_THRESHOLD, PERSISTENT_TTL_EXTEND);
    m
}

fn save_market(env: &Env, m: &Market) {
    let key = DataKey::Market(m.id);
    env.storage().persistent().set(&key, m);
    env.storage()
        .persistent()
        .extend_ttl(&key, PERSISTENT_TTL_THRESHOLD, PERSISTENT_TTL_EXTEND);
}

fn get_position(env: &Env, id: u64, user: &Address) -> Position {
    let key = DataKey::Position(id, user.clone());
    let value = env.storage().persistent().get(&key);
    if value.is_some() {
        env.storage().persistent().extend_ttl(
            &key,
            PERSISTENT_TTL_THRESHOLD,
            PERSISTENT_TTL_EXTEND,
        );
    }
    value.unwrap_or(Position {
        yes: 0,
        no: 0,
        spent: 0,
    })
}

fn set_position(env: &Env, id: u64, user: &Address, pos: &Position) {
    let key = DataKey::Position(id, user.clone());
    env.storage().persistent().set(&key, pos);
    env.storage()
        .persistent()
        .extend_ttl(&key, PERSISTENT_TTL_THRESHOLD, PERSISTENT_TTL_EXTEND);
}

fn get_lp_shares(env: &Env, id: u64, user: &Address) -> i128 {
    let key = DataKey::LpShares(id, user.clone());
    let value = env.storage().persistent().get(&key);
    if value.is_some() {
        env.storage().persistent().extend_ttl(
            &key,
            PERSISTENT_TTL_THRESHOLD,
            PERSISTENT_TTL_EXTEND,
        );
    }
    value.unwrap_or(0)
}

fn set_lp_shares(env: &Env, id: u64, user: &Address, amount: i128) {
    let key = DataKey::LpShares(id, user.clone());
    env.storage().persistent().set(&key, &amount);
    env.storage()
        .persistent()
        .extend_ttl(&key, PERSISTENT_TTL_THRESHOLD, PERSISTENT_TTL_EXTEND);
}

fn extend_user_entries(env: &Env, id: u64, user: &Address) {
    let position_key = DataKey::Position(id, user.clone());
    if env.storage().persistent().has(&position_key) {
        env.storage().persistent().extend_ttl(
            &position_key,
            PERSISTENT_TTL_THRESHOLD,
            PERSISTENT_TTL_EXTEND,
        );
    }
    let lp_key = DataKey::LpShares(id, user.clone());
    if env.storage().persistent().has(&lp_key) {
        env.storage().persistent().extend_ttl(
            &lp_key,
            PERSISTENT_TTL_THRESHOLD,
            PERSISTENT_TTL_EXTEND,
        );
    }
}

fn extend_instance(env: &Env) {
    env.storage()
        .instance()
        .extend_ttl(INSTANCE_TTL_THRESHOLD, INSTANCE_TTL_EXTEND);
}

// ---- math (all overflow-checked; rounding always favors the pool) ----

fn checked_add(env: &Env, a: i128, b: i128) -> i128 {
    a.checked_add(b)
        .unwrap_or_else(|| panic_with_error!(env, Error::Overflow))
}

fn checked_debit(env: &Env, balance: i128, amount: i128) -> i128 {
    if amount < 0 || amount > balance {
        panic_with_error!(env, Error::InvariantViolation);
    }
    balance - amount
}

fn require_product_preserved(env: &Env, a: i128, b: i128, after: &Market) {
    if checked_mul(env, after.yes_reserve, after.no_reserve) < checked_mul(env, a, b) {
        panic_with_error!(env, Error::InvariantViolation);
    }
}

fn checked_mul(env: &Env, a: i128, b: i128) -> i128 {
    a.checked_mul(b)
        .unwrap_or_else(|| panic_with_error!(env, Error::Overflow))
}

fn mul_div_floor(env: &Env, a: i128, b: i128, d: i128) -> i128 {
    if d == 0 {
        panic_with_error!(env, Error::Overflow);
    }
    checked_mul(env, a, b) / d
}

fn mul_div_ceil(env: &Env, a: i128, b: i128, d: i128) -> i128 {
    if d == 0 {
        panic_with_error!(env, Error::Overflow);
    }
    let p = checked_mul(env, a, b);
    let q = p / d;
    if p % d != 0 {
        q + 1
    } else {
        q
    }
}

fn ceil_sqrt(env: &Env, v: i128) -> i128 {
    let floor = v.isqrt();
    if checked_mul(env, floor, floor) == v {
        floor
    } else {
        checked_add(env, floor, 1)
    }
}

#[cfg(test)]
mod test;
