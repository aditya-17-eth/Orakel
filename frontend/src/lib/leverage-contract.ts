import * as StellarSdk from "@stellar/stellar-sdk";
import {
  config,
  LEVERAGE_CONTRACT_ID,
  rpc,
  stroopToUSDC,
} from "./stellar";
import {
  buildRestoreFootprintTx,
  RestoreFootprintRequiredError,
} from "./contract";

const READ_SOURCE =
  "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF";

export enum LeveragePositionStatus {
  Open = 0,
  Closed = 1,
  Liquidated = 2,
  Settled = 3,
}

interface RawPoolState {
  total_assets: bigint;
  available_liquidity: bigint;
  total_lp_shares: bigint;
  total_borrowed: bigint;
  total_debt: bigint;
  active_positions: bigint;
}

interface RawRiskConfig {
  max_leverage_bps: number;
  origination_fee_bps: number;
  max_utilization_bps: number;
  market_exposure_bps: number;
  maintenance_margin_bps: number;
  liquidation_bonus_bps: number;
  min_time_to_lock: bigint;
}

interface RawOpenQuote {
  collateral: bigint;
  borrowed: bigint;
  fee: bigint;
  debt: bigint;
  position_size: bigint;
  leverage_bps: number;
}

interface RawOpenResult {
  id: bigint;
  shares: bigint;
}

interface RawCloseResult {
  proceeds: bigint;
  recovered: bigint;
  owner_payout: bigint;
  bad_debt: bigint;
  liquidator_bonus: bigint;
}

interface RawLeveragePosition {
  id: bigint;
  owner: string;
  market_id: bigint;
  buy_yes: boolean;
  collateral: bigint;
  borrowed: bigint;
  debt: bigint;
  shares: bigint;
  leverage_bps: number;
  opened_at: bigint;
  closed_at: bigint;
  proceeds: bigint;
  recovered: bigint;
  status: LeveragePositionStatus;
}

export interface LeveragePoolState {
  totalAssets: number;
  availableLiquidity: number;
  totalLpShares: bigint;
  totalBorrowed: number;
  totalDebt: number;
  activePositions: number;
}

export interface LeverageRiskConfig {
  maxLeverage: number;
  originationFeeBps: number;
  maxUtilizationBps: number;
  marketExposureBps: number;
  maintenanceMarginBps: number;
  liquidationBonusBps: number;
  minTimeToLock: number;
}

export interface LeverageOpenQuote {
  collateral: number;
  borrowed: number;
  fee: number;
  debt: number;
  positionSize: number;
  leverage: number;
}

export interface ParsedLeveragePosition {
  id: number;
  owner: string;
  marketId: number;
  buyYes: boolean;
  collateral: number;
  borrowed: number;
  debt: number;
  shares: number;
  leverage: number;
  openedAt: Date;
  closedAt: Date | null;
  proceeds: number;
  recovered: number;
  status: LeveragePositionStatus;
}

export interface LeverageCloseResult {
  proceeds: number;
  recovered: number;
  ownerPayout: number;
  badDebt: number;
  liquidatorBonus: number;
}

export function leverageEnabled(): boolean {
  return Boolean(LEVERAGE_CONTRACT_ID);
}

function leverageContract(): StellarSdk.Contract {
  if (!LEVERAGE_CONTRACT_ID) {
    throw new Error(
      "Leverage is not configured. Set NEXT_PUBLIC_LEVERAGE_CONTRACT_ID."
    );
  }
  return new StellarSdk.Contract(LEVERAGE_CONTRACT_ID);
}

function callArgs(
  fn: string,
  args: StellarSdk.xdr.ScVal[]
): StellarSdk.xdr.Operation {
  return leverageContract().call(fn, ...args);
}

async function simulateRead<T>(
  fn: string,
  args: StellarSdk.xdr.ScVal[] = []
): Promise<T> {
  const tx = new StellarSdk.TransactionBuilder(
    new StellarSdk.Account(READ_SOURCE, "0"),
    { fee: StellarSdk.BASE_FEE, networkPassphrase: config.networkPassphrase }
  )
    .addOperation(callArgs(fn, args))
    .setTimeout(30)
    .build();
  const sim = await rpc.simulateTransaction(tx);
  if (StellarSdk.rpc.Api.isSimulationError(sim)) {
    throw new Error(`Leverage simulation failed: ${sim.error}`);
  }
  if (!sim.result?.retval) {
    throw new Error("Leverage simulation returned no value.");
  }
  return StellarSdk.scValToNative(sim.result.retval) as T;
}

async function simulateWrite(
  sourceAddress: string,
  fn: string,
  args: StellarSdk.xdr.ScVal[]
): Promise<{
  tx: StellarSdk.Transaction;
  simulation: StellarSdk.rpc.Api.SimulateTransactionSuccessResponse;
}> {
  const account = await rpc.getAccount(sourceAddress);
  const tx = new StellarSdk.TransactionBuilder(account, {
    fee: StellarSdk.BASE_FEE,
    networkPassphrase: config.networkPassphrase,
  })
    .addOperation(callArgs(fn, args))
    .setTimeout(180)
    .build();
  const simulation = await rpc.simulateTransaction(tx);
  if (StellarSdk.rpc.Api.isSimulationRestore(simulation)) {
    throw new RestoreFootprintRequiredError(
      await buildRestoreFootprintTx(
        sourceAddress,
        simulation.restorePreamble.transactionData,
        simulation.restorePreamble.minResourceFee
      )
    );
  }
  if (StellarSdk.rpc.Api.isSimulationError(simulation)) {
    throw new Error(`Leverage simulation failed: ${simulation.error}`);
  }
  return { tx, simulation };
}

function assembledXdr(
  tx: StellarSdk.Transaction,
  simulation: StellarSdk.rpc.Api.SimulateTransactionSuccessResponse
): string {
  return StellarSdk.rpc
    .assembleTransaction(tx, simulation)
    .build()
    .toXDR();
}

export async function getLeveragePool(): Promise<LeveragePoolState> {
  const raw = await simulateRead<RawPoolState>("get_pool");
  return {
    totalAssets: stroopToUSDC(BigInt(raw.total_assets)),
    availableLiquidity: stroopToUSDC(BigInt(raw.available_liquidity)),
    totalLpShares: BigInt(raw.total_lp_shares),
    totalBorrowed: stroopToUSDC(BigInt(raw.total_borrowed)),
    totalDebt: stroopToUSDC(BigInt(raw.total_debt)),
    activePositions: Number(raw.active_positions),
  };
}

export async function getLeverageRisk(): Promise<LeverageRiskConfig> {
  const raw = await simulateRead<RawRiskConfig>("get_risk_config");
  return {
    maxLeverage: raw.max_leverage_bps / 10_000,
    originationFeeBps: raw.origination_fee_bps,
    maxUtilizationBps: raw.max_utilization_bps,
    marketExposureBps: raw.market_exposure_bps,
    maintenanceMarginBps: raw.maintenance_margin_bps,
    liquidationBonusBps: raw.liquidation_bonus_bps,
    minTimeToLock: Number(raw.min_time_to_lock),
  };
}

export async function quoteLeverageOpen(
  collateral: bigint,
  leverageBps: number
): Promise<LeverageOpenQuote> {
  const raw = await simulateRead<RawOpenQuote>("quote_open", [
    StellarSdk.nativeToScVal(collateral, { type: "i128" }),
    StellarSdk.nativeToScVal(leverageBps, { type: "u32" }),
  ]);
  return {
    collateral: stroopToUSDC(BigInt(raw.collateral)),
    borrowed: stroopToUSDC(BigInt(raw.borrowed)),
    fee: stroopToUSDC(BigInt(raw.fee)),
    debt: stroopToUSDC(BigInt(raw.debt)),
    positionSize: stroopToUSDC(BigInt(raw.position_size)),
    leverage: raw.leverage_bps / 10_000,
  };
}

function openArgs(
  sourceAddress: string,
  marketId: number,
  buyYes: boolean,
  collateral: bigint,
  leverageBps: number,
  minSharesOut: bigint
): StellarSdk.xdr.ScVal[] {
  return [
    new StellarSdk.Address(sourceAddress).toScVal(),
    StellarSdk.nativeToScVal(marketId, { type: "u64" }),
    StellarSdk.xdr.ScVal.scvBool(buyYes),
    StellarSdk.nativeToScVal(collateral, { type: "i128" }),
    StellarSdk.nativeToScVal(leverageBps, { type: "u32" }),
    StellarSdk.nativeToScVal(minSharesOut, { type: "i128" }),
  ];
}

export async function buildOpenLeverageTx(
  sourceAddress: string,
  marketId: number,
  buyYes: boolean,
  collateral: bigint,
  leverageBps: number
): Promise<{ xdr: string; quotedShares: bigint; minSharesOut: bigint }> {
  const quoteSim = await simulateWrite(
    sourceAddress,
    "open_position",
    openArgs(
      sourceAddress,
      marketId,
      buyYes,
      collateral,
      leverageBps,
      0n
    )
  );
  if (!quoteSim.simulation.result?.retval) {
    throw new Error("Leverage quote returned no shares.");
  }
  const result = StellarSdk.scValToNative(
    quoteSim.simulation.result.retval
  ) as RawOpenResult;
  const quotedShares = BigInt(result.shares);
  const minSharesOut = (quotedShares * 9_850n) / 10_000n;

  const finalSim = await simulateWrite(
    sourceAddress,
    "open_position",
    openArgs(
      sourceAddress,
      marketId,
      buyYes,
      collateral,
      leverageBps,
      minSharesOut
    )
  );
  return {
    xdr: assembledXdr(finalSim.tx, finalSim.simulation),
    quotedShares,
    minSharesOut,
  };
}

export async function getLeveragePosition(
  positionId: number
): Promise<ParsedLeveragePosition> {
  const raw = await simulateRead<RawLeveragePosition>("get_position", [
    StellarSdk.nativeToScVal(positionId, { type: "u64" }),
  ]);
  return parsePosition(raw);
}

export async function getUserLeveragePositions(
  address: string,
  limit = 50
): Promise<ParsedLeveragePosition[]> {
  const addressVal = new StellarSdk.Address(address).toScVal();
  const count = Number(
    await simulateRead<bigint>("get_user_position_count", [addressVal])
  );
  const start = Math.max(0, count - limit);
  const ids = await Promise.all(
    Array.from({ length: count - start }, (_, offset) =>
      simulateRead<bigint>("get_user_position_id", [
        addressVal,
        StellarSdk.nativeToScVal(start + offset, { type: "u64" }),
      ])
    )
  );
  return Promise.all(
    ids.reverse().map((id) => getLeveragePosition(Number(id)))
  );
}

export async function getLeverageLpShares(
  address: string
): Promise<bigint> {
  return BigInt(
    await simulateRead<bigint>("get_lp_shares", [
      new StellarSdk.Address(address).toScVal(),
    ])
  );
}

export async function buildCloseLeverageTx(
  sourceAddress: string,
  positionId: number
): Promise<{ xdr: string; quote: LeverageCloseResult }> {
  const args = (minAmountOut: bigint) => [
    new StellarSdk.Address(sourceAddress).toScVal(),
    StellarSdk.nativeToScVal(positionId, { type: "u64" }),
    StellarSdk.nativeToScVal(minAmountOut, { type: "i128" }),
  ];
  const quoteSim = await simulateWrite(
    sourceAddress,
    "close_position",
    args(0n)
  );
  if (!quoteSim.simulation.result?.retval) {
    throw new Error("Close quote returned no value.");
  }
  const raw = StellarSdk.scValToNative(
    quoteSim.simulation.result.retval
  ) as RawCloseResult;
  const minAmountOut =
    (BigInt(raw.proceeds) * 9_850n) / 10_000n;
  const finalSim = await simulateWrite(
    sourceAddress,
    "close_position",
    args(minAmountOut)
  );
  return {
    xdr: assembledXdr(finalSim.tx, finalSim.simulation),
    quote: parseCloseResult(raw),
  };
}

export async function buildSettleMarketTx(
  sourceAddress: string,
  marketId: number
): Promise<string> {
  const sim = await simulateWrite(sourceAddress, "settle_market", [
    StellarSdk.nativeToScVal(marketId, { type: "u64" }),
  ]);
  return assembledXdr(sim.tx, sim.simulation);
}

export async function buildSettleLeveragePositionTx(
  sourceAddress: string,
  positionId: number
): Promise<string> {
  const sim = await simulateWrite(sourceAddress, "settle_position", [
    StellarSdk.nativeToScVal(positionId, { type: "u64" }),
  ]);
  return assembledXdr(sim.tx, sim.simulation);
}

export async function buildDepositLeverageTx(
  sourceAddress: string,
  amount: bigint
): Promise<string> {
  const args = (minSharesOut: bigint) => [
    new StellarSdk.Address(sourceAddress).toScVal(),
    StellarSdk.nativeToScVal(amount, { type: "i128" }),
    StellarSdk.nativeToScVal(minSharesOut, { type: "i128" }),
  ];
  const quoteSim = await simulateWrite(sourceAddress, "deposit", args(0n));
  if (!quoteSim.simulation.result?.retval) {
    throw new Error("LP deposit quote returned no value.");
  }
  const quotedShares = BigInt(
    StellarSdk.scValToNative(quoteSim.simulation.result.retval)
  );
  const minSharesOut = (quotedShares * 9_950n) / 10_000n;
  const finalSim = await simulateWrite(
    sourceAddress,
    "deposit",
    args(minSharesOut)
  );
  return assembledXdr(finalSim.tx, finalSim.simulation);
}

export async function buildWithdrawLeverageTx(
  sourceAddress: string,
  shares: bigint
): Promise<string> {
  const args = (minAssetsOut: bigint) => [
    new StellarSdk.Address(sourceAddress).toScVal(),
    StellarSdk.nativeToScVal(shares, { type: "i128" }),
    StellarSdk.nativeToScVal(minAssetsOut, { type: "i128" }),
  ];
  const quoteSim = await simulateWrite(sourceAddress, "withdraw", args(0n));
  if (!quoteSim.simulation.result?.retval) {
    throw new Error("LP withdrawal quote returned no value.");
  }
  const quotedAssets = BigInt(
    StellarSdk.scValToNative(quoteSim.simulation.result.retval)
  );
  const minAssetsOut = (quotedAssets * 9_950n) / 10_000n;
  const finalSim = await simulateWrite(
    sourceAddress,
    "withdraw",
    args(minAssetsOut)
  );
  return assembledXdr(finalSim.tx, finalSim.simulation);
}

function parsePosition(raw: RawLeveragePosition): ParsedLeveragePosition {
  const closedAt = Number(raw.closed_at);
  return {
    id: Number(raw.id),
    owner: raw.owner,
    marketId: Number(raw.market_id),
    buyYes: raw.buy_yes,
    collateral: stroopToUSDC(BigInt(raw.collateral)),
    borrowed: stroopToUSDC(BigInt(raw.borrowed)),
    debt: stroopToUSDC(BigInt(raw.debt)),
    shares: stroopToUSDC(BigInt(raw.shares)),
    leverage: raw.leverage_bps / 10_000,
    openedAt: new Date(Number(raw.opened_at) * 1000),
    closedAt: closedAt > 0 ? new Date(closedAt * 1000) : null,
    proceeds: stroopToUSDC(BigInt(raw.proceeds)),
    recovered: stroopToUSDC(BigInt(raw.recovered)),
    status: raw.status,
  };
}

function parseCloseResult(raw: RawCloseResult): LeverageCloseResult {
  return {
    proceeds: stroopToUSDC(BigInt(raw.proceeds)),
    recovered: stroopToUSDC(BigInt(raw.recovered)),
    ownerPayout: stroopToUSDC(BigInt(raw.owner_payout)),
    badDebt: stroopToUSDC(BigInt(raw.bad_debt)),
    liquidatorBonus: stroopToUSDC(BigInt(raw.liquidator_bonus)),
  };
}
