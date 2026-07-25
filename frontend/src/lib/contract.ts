import * as StellarSdk from "@stellar/stellar-sdk";
import { rpc, config, CONTRACT_ID, USDC_SAC, stroopToUSDC } from "./stellar";
import { Market, MarketState, Outcome, ParsedMarket, Position, ParsedPosition } from "./types";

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

export async function getMarket(id: number): Promise<ParsedMarket | null> {
  try {
    const ledgerKey = StellarSdk.xdr.LedgerKey.contractData(
      new StellarSdk.xdr.LedgerKeyContractData({
        contract: new StellarSdk.Address(CONTRACT_ID).toScAddress(),
        key: StellarSdk.xdr.ScVal.scvVec([
          StellarSdk.xdr.ScVal.scvSymbol("Market"),
          StellarSdk.nativeToScVal(id, { type: "u64" }),
        ]),
        durability: StellarSdk.xdr.ContractDataDurability.persistent(),
      })
    );

    const entries = await rpc.getLedgerEntries(ledgerKey);
    if (!entries.entries.length) return null;

    const raw = StellarSdk.scValToNative(entries.entries[0].val.contractData().val()) as Market;
    return parseMarket(raw);
  } catch {
    return null;
  }
}

// Read-only simulations need a *source account*, but it is never signed or
// submitted, so any well-formed account works. A contract address (C…) is NOT a
// classic account — rpc.getAccount(CONTRACT_ID) throws — so use the well-known
// all-zero account with a synthetic sequence (matches bots/shared/simulate.js).
const READ_SOURCE = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF";

export async function getMarketCount(): Promise<number> {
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
    if (StellarSdk.rpc.Api.isSimulationError(sim)) return 0;
    if (!sim.result?.retval) return 0;
    return Number(StellarSdk.scValToNative(sim.result.retval));
  } catch {
    return 0;
  }
}

export async function getUserPosition(
  marketId: number,
  address: string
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
      return null;
    }
    const raw = StellarSdk.scValToNative(sim.result.retval) as Position;
    return {
      yes: stroopToUSDC(raw.yes),
      no: stroopToUSDC(raw.no),
      spent: stroopToUSDC(raw.spent),
      archived: StellarSdk.rpc.Api.isSimulationRestore(sim),
    };
  } catch {
    return null;
  }
}

export async function getUserLpShares(
  marketId: number,
  address: string
): Promise<number> {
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
      return 0;
    }
    const raw = StellarSdk.scValToNative(sim.result.retval) as bigint;
    return Number(raw);
  } catch {
    return 0;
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

export async function buildBuyTx(
  sourceAddress: string,
  marketId: number,
  collateralIn: bigint,
  minSharesOut: bigint,
  buyYes: boolean
): Promise<string> {
  const account = await rpc.getAccount(sourceAddress);
  const contract = new StellarSdk.Contract(CONTRACT_ID);

  const tx = new StellarSdk.TransactionBuilder(account, {
    fee: StellarSdk.BASE_FEE,
    networkPassphrase: config.networkPassphrase,
  })
    .addOperation(
      contract.call(
        "buy",
        StellarSdk.nativeToScVal(marketId, { type: "u64" }),      // market_id first
        new StellarSdk.Address(sourceAddress).toScVal(),            // from
        StellarSdk.xdr.ScVal.scvBool(buyYes),                      // buy_yes: bool
        StellarSdk.nativeToScVal(collateralIn, { type: "i128" }),  // amount_in
        StellarSdk.nativeToScVal(minSharesOut, { type: "i128" })   // min_shares_out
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
  minCollateralOut: bigint,
  sellYes: boolean
): Promise<string> {
  const account = await rpc.getAccount(sourceAddress);
  const contract = new StellarSdk.Contract(CONTRACT_ID);

  const tx = new StellarSdk.TransactionBuilder(account, {
    fee: StellarSdk.BASE_FEE,
    networkPassphrase: config.networkPassphrase,
  })
    .addOperation(
      contract.call(
        "sell",
        StellarSdk.nativeToScVal(marketId, { type: "u64" }),           // market_id first
        new StellarSdk.Address(sourceAddress).toScVal(),                 // from
        StellarSdk.xdr.ScVal.scvBool(sellYes),                          // sell_yes: bool
        StellarSdk.nativeToScVal(sharesIn, { type: "i128" }),           // shares_in
        StellarSdk.nativeToScVal(minCollateralOut, { type: "i128" })    // min_amount_out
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

  const response = await rpc.sendTransaction(tx);
  if (response.status === "ERROR") {
    throw new Error(`Transaction failed: ${response.errorResult}`);
  }

  const MAX_POLL_MS = 30_000;
  const POLL_INTERVAL_MS = 1_000;
  const deadline = Date.now() + MAX_POLL_MS;

  let getResponse = await rpc.getTransaction(response.hash);
  while (getResponse.status === "NOT_FOUND") {
    if (Date.now() > deadline) {
      throw new Error(`Transaction timed out after ${MAX_POLL_MS / 1000}s (hash: ${response.hash})`);
    }
    await new Promise((r) => setTimeout(r, POLL_INTERVAL_MS));
    getResponse = await rpc.getTransaction(response.hash);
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
    proposalTime: new Date(Number(raw.proposal_time) * 1000),
    disputer: raw.disputer,
    outcome: raw.outcome,
    poolPayoutTotal: stroopToUSDC(raw.pool_payout_total),
  };
}

export function yesPriceBps(market: ParsedMarket): number {
  const total = market.yesReserve + market.noReserve;
  if (total === 0) return 5000;
  return Math.round((market.yesReserve / total) * 10000);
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
  switch (market.outcome) {
    case Outcome.Yes:
      return pos.yes;
    case Outcome.No:
      return pos.no;
    case Outcome.Void:
      return (pos.yes + pos.no) / 2;
    default:
      return 0;
  }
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
