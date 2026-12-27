import * as StellarSdk from "@stellar/stellar-sdk";
import { minimumOutput, positionPayout } from "./trade-quote";
import { evidenceDigest, matchesReceipt } from "./evidence";
import {
  rpc,
  submitRpc,
  config,
  CONTRACT_ID,
  USDC_SAC,
  stroopToUSDC,
  DEFAULT_SLIPPAGE_BPS,
} from "./stellar";
import { Market, MarketState, Outcome, ParsedMarket, Position, ParsedPosition, ResolutionReceipt } from "./types";

// Throwaway source for read-only simulations (never signed/submitted).
const READ_SOURCE_ACCOUNT = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF";

/**
 * Read a wallet's Test-USDC balance via a free `balance` simulation on the SAC.
 * Returns a USDC number (7-decimal base units converted), or null if the SAC
 * is not configured / the read fails.
 */
export async function getUsdcBalance(address: string): Promise<number | null> {
  if (!USDC_SAC) return null;
  try {
    const contract = new StellarSdk.Contract(USDC_SAC);
    const tx = new StellarSdk.TransactionBuilder(
      new StellarSdk.Account(READ_SOURCE_ACCOUNT, "0"),
      { fee: "100", networkPassphrase: config.networkPassphrase }
    )
      .addOperation(contract.call("balance", new StellarSdk.Address(address).toScVal()))
      .setTimeout(30)
      .build();

    const sim = await rpc.simulateTransaction(tx);
    if (StellarSdk.rpc.Api.isSimulationError(sim) || !sim.result?.retval) return null;
    const raw = StellarSdk.scValToNative(sim.result.retval) as bigint;
    return stroopToUSDC(BigInt(raw));
  } catch {
    return null;
  }
}

// --- Read helpers ---

export async function getMarket(id: number, includeReceipt = false): Promise<ParsedMarket | null> {
  try {
    const keyFor = (name: "Market" | "Receipt") => StellarSdk.xdr.LedgerKey.contractData(
      new StellarSdk.xdr.LedgerKeyContractData({
        contract: new StellarSdk.Address(CONTRACT_ID).toScAddress(),
        key: StellarSdk.xdr.ScVal.scvVec([
          StellarSdk.xdr.ScVal.scvSymbol(name),
          StellarSdk.nativeToScVal(id, { type: "u64" }),
        ]),
        durability: StellarSdk.xdr.ContractDataDurability.persistent(),
      })
    );

    // Read the two keys at a common ledger height. Earlier contracts only
    // have Market, and RPC response order is not a key association.
    const keys = [keyFor("Market")];
    if (includeReceipt) keys.push(keyFor("Receipt"));
    const { entries } = await rpc.getLedgerEntries(...keys);
    const value = (key: StellarSdk.xdr.LedgerKey) => {
      const entry = entries.find(e => e.key.toXDR("base64") === key.toXDR("base64"));
      return entry && StellarSdk.scValToNative(entry.val.contractData().val());
    };
    const raw = value(keys[0]) as Market | undefined;
    if (!raw) return null;
    const market = parseMarket(raw);
    if (includeReceipt && raw.state === MarketState.Resolved) {
      const receipt = value(keys[1]) as ResolutionReceipt | undefined;
      if (receipt && matchesReceipt(raw, receipt)) market.receipt = receipt;
      else if (receipt) market.receiptMismatch = true;
    }
    return market;
  } catch {
    return null;
  }
}

// Read-only simulations need a *source account*, but it is never signed or
// submitted, so any well-formed account works. A contract address (C…) is NOT a
// classic account — rpc.getAccount(CONTRACT_ID) throws — so use the well-known
// all-zero account with a synthetic sequence (matches bots/shared/simulate.js).
const READ_SOURCE = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF";

export async function getMarketCount(strict = false): Promise<number> {
  try {
    const contract = new StellarSdk.Contract(CONTRACT_ID);
    // Read-only call: use a throwaway source (never signed/submitted).
    const tx = new StellarSdk.TransactionBuilder(
      new StellarSdk.Account(READ_SOURCE, "0"),
      { fee: "100", networkPassphrase: config.networkPassphrase }
    )
      .addOperation(contract.call("market_count"))
      .setTimeout(30)
      .build();

    const sim = await rpc.simulateTransaction(tx);
    if (StellarSdk.rpc.Api.isSimulationError(sim) || !sim.result?.retval) {
      throw new Error("Market count unavailable");
    }
    const count = Number(StellarSdk.scValToNative(sim.result.retval));
    if (!Number.isSafeInteger(count) || count < 0) throw new Error("Invalid market count");
    return count;
  } catch (error) {
    if (strict) throw error;
    return 0;
  }
}

export async function getUserPosition(
  marketId: number,
  address: string,
  strict = false
): Promise<ParsedPosition | null> {
  try {
    const contract = new StellarSdk.Contract(CONTRACT_ID);
    const tx = new StellarSdk.TransactionBuilder(
      new StellarSdk.Account(READ_SOURCE, "0"),
      { fee: StellarSdk.BASE_FEE, networkPassphrase: config.networkPassphrase }
    )
      .addOperation(
        contract.call(
          "get_user_position",
          StellarSdk.nativeToScVal(marketId, { type: "u64" }),
          new StellarSdk.Address(address).toScVal()
        )
      )
      .setTimeout(30)
      .build();
    const sim = await rpc.simulateTransaction(tx);
    if (StellarSdk.rpc.Api.isSimulationError(sim) || !sim.result?.retval) {
      throw new Error("Could not read the market position");
    }
    const raw = StellarSdk.scValToNative(sim.result.retval) as Position;
    return {
      raw: { yes: raw.yes, no: raw.no },
      yes: stroopToUSDC(raw.yes),
      no: stroopToUSDC(raw.no),
      spent: stroopToUSDC(raw.spent),
      archived: StellarSdk.rpc.Api.isSimulationRestore(sim),
    };
  } catch (error) {
    if (strict) throw error;
    return null;
  }
}

export async function getUserLpShares(
  marketId: number,
  address: string
): Promise<bigint | null> {
  try {
    const contract = new StellarSdk.Contract(CONTRACT_ID);
    const tx = new StellarSdk.TransactionBuilder(
      new StellarSdk.Account(READ_SOURCE, "0"),
      { fee: StellarSdk.BASE_FEE, networkPassphrase: config.networkPassphrase }
    )
      .addOperation(
        contract.call(
          "get_user_lp",
          StellarSdk.nativeToScVal(marketId, { type: "u64" }),
          new StellarSdk.Address(address).toScVal()
        )
      )
      .setTimeout(30)
      .build();
    const sim = await rpc.simulateTransaction(tx);
    if (StellarSdk.rpc.Api.isSimulationError(sim) || !sim.result?.retval) {
      return null;
    }
    const raw = StellarSdk.scValToNative(sim.result.retval) as bigint;
    return raw;
  } catch {
    return null;
  }
}

// --- Write helpers (build XDR for wallet signing) ---
//
// Contract signatures (lib.rs):
//   buy(env, market_id: u64, from: Address, buy_yes: bool, amount_in: i128, min_shares_out: i128)
//   sell(env, market_id: u64, from: Address, sell_yes: bool, shares_in: i128, min_amount_out: i128)
//   claim(env, market_id: u64, user: Address)
//   claim_lp(env, market_id: u64, user: Address)
//   add_liquidity(env, market_id: u64, from: Address, amount: i128)
//   remove_liquidity(env, market_id: u64, from: Address, lp_amount: i128)

export class RestoreFootprintRequiredError extends Error {
  readonly restoreXdr: string;

  constructor(restoreXdr: string) {
    super("Archived Soroban storage must be restored before this claim.");
    this.name = "RestoreFootprintRequiredError";
    this.restoreXdr = restoreXdr;
  }
}

export function isRestoreFootprintRequired(
  error: unknown
): error is RestoreFootprintRequiredError {
  return error instanceof RestoreFootprintRequiredError;
}

export async function buildRestoreFootprintTx(
  sourceAddress: string,
  transactionData: StellarSdk.SorobanDataBuilder,
  minResourceFee: string
): Promise<string> {
  // Fetch a fresh sequence: the invocation transaction built before simulation
  // must not consume the sequence used by this separate restore transaction.
  const account = await rpc.getAccount(sourceAddress);
  const restoreTx = new StellarSdk.TransactionBuilder(account, {
    fee: minResourceFee,
    networkPassphrase: config.networkPassphrase,
  })
    .setSorobanData(transactionData.build())
    .addOperation(StellarSdk.Operation.restoreFootprint({}))
    .setTimeout(180)
    .build();

  const restoreSim = await rpc.simulateTransaction(restoreTx);
  if (StellarSdk.rpc.Api.isSimulationError(restoreSim)) {
    throw new Error(`Restore simulation failed: ${restoreSim.error}`);
  }
  return StellarSdk.rpc.assembleTransaction(restoreTx, restoreSim).build().toXDR();
}

/**
 * Thrown when a trade's slippage guard cannot be derived. We fail closed —
 * submitting with a zero floor would fill at any price, which is the exact
 * exposure the guard exists to prevent.
 */
export class NoQuoteError extends Error {
  constructor() {
    super("Simulation returned no quote, so no slippage guard could be set.");
    this.name = "NoQuoteError";
  }
}

/**
 * Build a `buy`/`sell` transaction with a real on-chain slippage guard.
 *
 * The pool's price is a closed-form function of its reserves, so the only
 * trustworthy quote is the contract's own. Pass 1 simulates with a zero floor
 * purely to read the returned amount; pass 2 rebuilds the identical call with
 * `quote × (1 − tolerance)` as `min_shares_out` / `min_amount_out`. If the
 * price moves further than the tolerance between simulation and execution, the
 * contract reverts the trade instead of filling it at any price.
 *
 * Each pass loads the account afresh: `TransactionBuilder` consumes the
 * sequence number, so reusing the pass-1 `Account` would build pass 2 one
 * sequence too high and the submission would fail.
 */
export async function prepareTrade(
  method: "buy" | "sell",
  sourceAddress: string,
  marketId: number,
  amountIn: bigint,
  isYes: boolean,
  slippageBps: number = DEFAULT_SLIPPAGE_BPS
) {

  const build = async (minOut: bigint) => {
    const account = await rpc.getAccount(sourceAddress);
    const contract = new StellarSdk.Contract(CONTRACT_ID);
    return new StellarSdk.TransactionBuilder(account, {
      fee: StellarSdk.BASE_FEE,
      networkPassphrase: config.networkPassphrase,
    })
      .addOperation(
        contract.call(
          method,
          StellarSdk.nativeToScVal(marketId, { type: "u64" }),   // market_id first
          new StellarSdk.Address(sourceAddress).toScVal(),         // from
          StellarSdk.xdr.ScVal.scvBool(isYes),                    // buy_yes / sell_yes
          StellarSdk.nativeToScVal(amountIn, { type: "i128" }),   // amount_in / shares_in
          StellarSdk.nativeToScVal(minOut, { type: "i128" })      // min_*_out
        )
      )
      .setTimeout(180)
      .build();
  };

  const simulateOrThrow = async (tx: StellarSdk.Transaction) => {
    const sim = await rpc.simulateTransaction(tx);
    if (StellarSdk.rpc.Api.isSimulationRestore(sim)) {
      const { transactionData, minResourceFee } = sim.restorePreamble;
      throw new RestoreFootprintRequiredError(
        await buildRestoreFootprintTx(sourceAddress, transactionData, minResourceFee)
      );
    }
    if (StellarSdk.rpc.Api.isSimulationError(sim)) {
      throw new Error(`Simulation failed: ${sim.error}`);
    }
    return sim;
  };

  // Pass 1 — quote the trade. Both entrypoints return an i128 (shares out for
  // buy, collateral out for sell).
  const quoteSim = await simulateOrThrow(await build(0n));
  const retval = quoteSim.result?.retval;
  const quoted = retval
    ? (StellarSdk.scValToNative(retval) as unknown)
    : undefined;
  if (typeof quoted !== "bigint" || quoted <= 0n) throw new NoQuoteError();

  // Pass 2 — the same call, now floored.
  const minOut = minimumOutput(quoted, slippageBps);
  const guarded = await build(minOut);
  const sim = await simulateOrThrow(guarded);
  return { quoted, minOut, xdr: StellarSdk.rpc.assembleTransaction(guarded, sim).build().toXDR(),
    validUntil: Date.now() + 45000 };
}

async function buildGuardedTradeTx(...args: Parameters<typeof prepareTrade>): Promise<string> {
  return (await prepareTrade(...args)).xdr;
}

export async function buildBuyTx(
  sourceAddress: string,
  marketId: number,
  collateralIn: bigint,
  buyYes: boolean,
  slippageBps: number = DEFAULT_SLIPPAGE_BPS
): Promise<string> {
  return buildGuardedTradeTx(
    "buy",
    sourceAddress,
    marketId,
    collateralIn,
    buyYes,
    slippageBps
  );
}

/**
 * Return the contract's authoritative buy quote. This uses the same contract
 * simulation as execution and avoids treating the displayed spot price as an
 * executable quote.
 */
export async function quoteBuy(
  sourceAddress: string,
  marketId: number,
  collateralIn: bigint,
  buyYes: boolean
): Promise<bigint> {
  const account = await rpc.getAccount(sourceAddress);
  const contract = new StellarSdk.Contract(CONTRACT_ID);
  const tx = new StellarSdk.TransactionBuilder(account, {
    fee: StellarSdk.BASE_FEE,
    networkPassphrase: config.networkPassphrase,
  })
    .addOperation(
      contract.call(
        "buy",
        StellarSdk.nativeToScVal(marketId, { type: "u64" }),
        new StellarSdk.Address(sourceAddress).toScVal(),
        StellarSdk.xdr.ScVal.scvBool(buyYes),
        StellarSdk.nativeToScVal(collateralIn, { type: "i128" }),
        StellarSdk.nativeToScVal(0n, { type: "i128" })
      )
    )
    .setTimeout(180)
    .build();

  const sim = await rpc.simulateTransaction(tx);
  if (StellarSdk.rpc.Api.isSimulationRestore(sim)) {
    throw new RestoreFootprintRequiredError(
      await buildRestoreFootprintTx(
        sourceAddress,
        sim.restorePreamble.transactionData,
        sim.restorePreamble.minResourceFee
      )
    );
  }
  if (StellarSdk.rpc.Api.isSimulationError(sim)) {
    throw new Error(`Simulation failed: ${sim.error}`);
  }
  if (!sim.result?.retval) {
    throw new Error("Simulation returned no buy quote.");
  }
  return BigInt(StellarSdk.scValToNative(sim.result.retval));
}

export async function buildSellTx(
  sourceAddress: string,
  marketId: number,
  sharesIn: bigint,
  sellYes: boolean,
  slippageBps: number = DEFAULT_SLIPPAGE_BPS
): Promise<string> {
  return buildGuardedTradeTx(
    "sell",
    sourceAddress,
    marketId,
    sharesIn,
    sellYes,
    slippageBps
  );
}

export async function buildClaimTx(
  sourceAddress: string,
  marketId: number
): Promise<string> {
  const account = await rpc.getAccount(sourceAddress);
  const contract = new StellarSdk.Contract(CONTRACT_ID);

  const tx = new StellarSdk.TransactionBuilder(account, {
    fee: StellarSdk.BASE_FEE,
    networkPassphrase: config.networkPassphrase,
  })
    .addOperation(
      contract.call(
        "claim",
        StellarSdk.nativeToScVal(marketId, { type: "u64" }),  // market_id first
        new StellarSdk.Address(sourceAddress).toScVal()          // user
      )
    )
    .setTimeout(180)
    .build();

  const sim = await rpc.simulateTransaction(tx);
  if (StellarSdk.rpc.Api.isSimulationRestore(sim)) {
    throw new RestoreFootprintRequiredError(
      await buildRestoreFootprintTx(
        sourceAddress,
        sim.restorePreamble.transactionData,
        sim.restorePreamble.minResourceFee
      )
    );
  }
  if (StellarSdk.rpc.Api.isSimulationError(sim)) {
    throw new Error(`Simulation failed: ${sim.error}`);
  }

  return StellarSdk.rpc.assembleTransaction(tx, sim).build().toXDR();
}

export async function buildClaimLpTx(
  sourceAddress: string,
  marketId: number
): Promise<string> {
  const account = await rpc.getAccount(sourceAddress);
  const contract = new StellarSdk.Contract(CONTRACT_ID);

  const tx = new StellarSdk.TransactionBuilder(account, {
    fee: StellarSdk.BASE_FEE,
    networkPassphrase: config.networkPassphrase,
  })
    .addOperation(
      contract.call(
        "claim_lp",
        StellarSdk.nativeToScVal(marketId, { type: "u64" }),  // market_id first
        new StellarSdk.Address(sourceAddress).toScVal()          // user
      )
    )
    .setTimeout(180)
    .build();

  const sim = await rpc.simulateTransaction(tx);
  if (StellarSdk.rpc.Api.isSimulationRestore(sim)) {
    throw new RestoreFootprintRequiredError(
      await buildRestoreFootprintTx(
        sourceAddress,
        sim.restorePreamble.transactionData,
        sim.restorePreamble.minResourceFee
      )
    );
  }
  if (StellarSdk.rpc.Api.isSimulationError(sim)) {
    throw new Error(`Simulation failed: ${sim.error}`);
  }

  return StellarSdk.rpc.assembleTransaction(tx, sim).build().toXDR();
}

export async function buildAddLiquidityTx(
  sourceAddress: string,
  marketId: number,
  amount: bigint
): Promise<string> {
  const account = await rpc.getAccount(sourceAddress);
  const contract = new StellarSdk.Contract(CONTRACT_ID);

  const tx = new StellarSdk.TransactionBuilder(account, {
    fee: StellarSdk.BASE_FEE,
    networkPassphrase: config.networkPassphrase,
  })
    .addOperation(
      contract.call(
        "add_liquidity",
        StellarSdk.nativeToScVal(marketId, { type: "u64" }),  // market_id first
        new StellarSdk.Address(sourceAddress).toScVal(),        // from
        StellarSdk.nativeToScVal(amount, { type: "i128" })     // amount (no minSharesOut)
      )
    )
    .setTimeout(180)
    .build();

  const sim = await rpc.simulateTransaction(tx);
  if (StellarSdk.rpc.Api.isSimulationError(sim)) {
    throw new Error(`Simulation failed: ${sim.error}`);
  }

  return StellarSdk.rpc.assembleTransaction(tx, sim).build().toXDR();
}

export async function buildRemoveLiquidityTx(
  sourceAddress: string,
  marketId: number,
  lpAmount: bigint
): Promise<string> {
  const account = await rpc.getAccount(sourceAddress);
  const contract = new StellarSdk.Contract(CONTRACT_ID);

  const tx = new StellarSdk.TransactionBuilder(account, {
    fee: StellarSdk.BASE_FEE,
    networkPassphrase: config.networkPassphrase,
  })
    .addOperation(
      contract.call(
        "remove_liquidity",
        StellarSdk.nativeToScVal(marketId, { type: "u64" }),  // market_id first
        new StellarSdk.Address(sourceAddress).toScVal(),        // from
        StellarSdk.nativeToScVal(lpAmount, { type: "i128" })   // lp_amount (no minCollateralOut)
      )
    )
    .setTimeout(180)
    .build();

  const sim = await rpc.simulateTransaction(tx);
  if (StellarSdk.rpc.Api.isSimulationError(sim)) {
    throw new Error(`Simulation failed: ${sim.error}`);
  }

  return StellarSdk.rpc.assembleTransaction(tx, sim).build().toXDR();
}

// create_market(env, creator: Address, question: String, category: Symbol,
//   criteria_ref: String, lock_time: u64, resolve_time: u64, dispute_window: u64,
//   position_cap: i128, bond: i128, initial_liquidity: i128) -> u64
//
// Admin-only on-chain (require_admin + creator.require_auth). The connected
// wallet must be the admin account or simulation fails here.
export interface CreateMarketParams {
  question: string;
  category: string;
  criteriaRef: string;
  lockTime: number; // unix seconds
  resolveTime: number; // unix seconds
  disputeWindow: number; // seconds
  positionCap: bigint; // 7-decimal base units
  bond: bigint; // 7-decimal base units
  initialLiquidity: bigint; // 7-decimal base units
}

export async function buildCreateMarketTx(
  sourceAddress: string,
  p: CreateMarketParams
): Promise<string> {
  const account = await rpc.getAccount(sourceAddress);
  const contract = new StellarSdk.Contract(CONTRACT_ID);

  const tx = new StellarSdk.TransactionBuilder(account, {
    fee: StellarSdk.BASE_FEE,
    networkPassphrase: config.networkPassphrase,
  })
    .addOperation(
      contract.call(
        "create_market",
        new StellarSdk.Address(sourceAddress).toScVal(), // creator
        StellarSdk.nativeToScVal(p.question, { type: "string" }),
        StellarSdk.nativeToScVal(p.category, { type: "symbol" }),
        StellarSdk.nativeToScVal(p.criteriaRef, { type: "string" }),
        StellarSdk.nativeToScVal(p.lockTime, { type: "u64" }),
        StellarSdk.nativeToScVal(p.resolveTime, { type: "u64" }),
        StellarSdk.nativeToScVal(p.disputeWindow, { type: "u64" }),
        StellarSdk.nativeToScVal(p.positionCap, { type: "i128" }),
        StellarSdk.nativeToScVal(p.bond, { type: "i128" }),
        StellarSdk.nativeToScVal(p.initialLiquidity, { type: "i128" })
      )
    )
    .setTimeout(180)
    .build();

  const sim = await rpc.simulateTransaction(tx);
  if (StellarSdk.rpc.Api.isSimulationError(sim)) {
    throw new Error(`Simulation failed: ${sim.error}`);
  }

  return StellarSdk.rpc.assembleTransaction(tx, sim).build().toXDR();
}

// --- Submit ---

export async function submitSignedTx(signedXdr: string): Promise<{ hash: string }> {
  const tx = StellarSdk.TransactionBuilder.fromXDR(
    signedXdr,
    config.networkPassphrase
  ) as StellarSdk.Transaction;

  // Submit on the write RPC (same node as `rpc` unless the network splits them),
  // and poll it too — it is guaranteed to know the tx it just accepted.
  const response = await submitRpc.sendTransaction(tx);
  if (response.status === "ERROR") {
    throw new Error(`Transaction failed: ${response.errorResult}`);
  }

  const MAX_POLL_MS = 30_000;
  const POLL_INTERVAL_MS = 1_000;
  const deadline = Date.now() + MAX_POLL_MS;

  let getResponse = await submitRpc.getTransaction(response.hash);
  while (getResponse.status === "NOT_FOUND") {
    if (Date.now() > deadline) {
      throw new Error(`Transaction timed out after ${MAX_POLL_MS / 1000}s (hash: ${response.hash})`);
    }
    await new Promise((r) => setTimeout(r, POLL_INTERVAL_MS));
    getResponse = await submitRpc.getTransaction(response.hash);
  }

  if (getResponse.status === "SUCCESS") {
    return { hash: response.hash };
  }

  throw new Error(`Transaction failed: ${getResponse.status}`);
}

// --- Helpers ---

function parseMarket(raw: Market): ParsedMarket {
  return {
    id: Number(raw.id),
    question: raw.question,
    category: raw.category,
    criteriaRef: raw.criteria_ref,
    lockTime: new Date(Number(raw.lock_time) * 1000),
    resolveTime: new Date(Number(raw.resolve_time) * 1000),
    disputeWindow: Number(raw.dispute_window),
    positionCap: Number(stroopToUSDC(raw.position_cap)),
    bond: stroopToUSDC(raw.bond),
    state: raw.state,
    yesReserve: stroopToUSDC(raw.yes_reserve),
    noReserve: stroopToUSDC(raw.no_reserve),
    totalLpShares: Number(raw.total_lp_shares),
    lpFeesAccrued: stroopToUSDC(raw.lp_fees_accrued),
    collateralLocked: stroopToUSDC(raw.collateral_locked),
    proposer: raw.proposer,
    proposedOutcome: raw.proposed_outcome,
    evidenceHash: evidenceDigest(raw.evidence_hash),
    proposalTime: new Date(Number(raw.proposal_time) * 1000),
    disputer: raw.disputer,
    outcome: raw.outcome,
    poolRaw: raw.pool_payout_total,
    lpRaw: raw.total_lp_shares,
    poolPayoutTotal: stroopToUSDC(raw.pool_payout_total),
  };
}

export function yesPriceBps(market: ParsedMarket): number {
  const total = market.yesReserve + market.noReserve;
  if (total === 0) return 5000;
  // Matches the contract: P(yes) = no_reserve / (yes_reserve + no_reserve)
  // (Gnosis FPMM — an outcome's price is proportional to the *opposite* reserve).
  return Math.round((market.noReserve / total) * 10000);
}

/**
 * YES price as a fraction (0..1) for display. After resolution the AMM price is
 * meaningless — `resolve_market` zeroes both reserves — so show the settled
 * outcome price instead: YES → 1.00, NO → 0.00, VOID → 0.50.
 */
export function displayYesFraction(market: ParsedMarket): number {
  if (market.state === MarketState.Resolved) {
    if (market.outcome === Outcome.Yes) return 1;
    if (market.outcome === Outcome.No) return 0;
    if (market.outcome === Outcome.Void) return 0.5;
  }
  return yesPriceBps(market) / 10000;
}

/**
 * Collateral (USDC) a user can claim from a resolved market. Winning shares pay
 * 1 each; Void pays 0.5 on both sides. 0 while unresolved or for the losing side.
 */
export function claimablePayout(market: ParsedMarket, pos: ParsedPosition): number {
  if (market.state !== MarketState.Resolved || market.outcome == null) return 0;
  return stroopToUSDC(positionPayout(pos.raw.yes, pos.raw.no, market.outcome));
}

/**
 * Read the protocol + LP fee (basis points) from the contract's instance
 * storage. Returns null if the read fails so callers can hide the fee line.
 */
export async function getFeeBps(): Promise<
  { protocolBps: number; lpBps: number; totalBps: number } | null
> {
  try {
    const instKey = StellarSdk.xdr.LedgerKey.contractData(
      new StellarSdk.xdr.LedgerKeyContractData({
        contract: new StellarSdk.Address(CONTRACT_ID).toScAddress(),
        key: StellarSdk.xdr.ScVal.scvLedgerKeyContractInstance(),
        durability: StellarSdk.xdr.ContractDataDurability.persistent(),
      })
    );
    const e = await rpc.getLedgerEntries(instKey);
    if (!e.entries.length) return null;
    const storage =
      e.entries[0].val.contractData().val().instance().storage() ?? [];
    let protocolBps = 0;
    let lpBps = 0;
    for (const kv of storage) {
      const k = String(StellarSdk.scValToNative(kv.key()));
      if (k === "ProtocolFeeBps") protocolBps = Number(StellarSdk.scValToNative(kv.val()));
      else if (k === "LpFeeBps") lpBps = Number(StellarSdk.scValToNative(kv.val()));
    }
    return { protocolBps, lpBps, totalBps: protocolBps + lpBps };
  } catch {
    return null;
  }
}

export function stateLabel(state: MarketState): string {
  switch (state) {
    case MarketState.Open: return "Open";
    case MarketState.Proposed: return "Proposed";
    case MarketState.Disputed: return "Disputed";
    case MarketState.Resolved: return "Resolved";
  }
}

export function outcomeLabel(outcome: Outcome | null): string {
  if (outcome === null) return "—";
  switch (outcome) {
    case Outcome.Yes: return "Yes";
    case Outcome.No: return "No";
    case Outcome.Void: return "Void";
  }
}
