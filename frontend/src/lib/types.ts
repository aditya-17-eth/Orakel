// Market state machine
export enum MarketState {
  Open = 0,
  Proposed = 1,
  Disputed = 2,
  Resolved = 3,
}

export enum Outcome {
  Yes = 0,
  No = 1,
  Void = 2,
}

export interface Market {
  id: bigint;
  question: string;
  category: string;
  criteria_ref: string;
  lock_time: bigint;
  resolve_time: bigint;
  dispute_window: bigint;
  position_cap: bigint;
  bond: bigint;
  state: MarketState;
  yes_reserve: bigint;
  no_reserve: bigint;
  total_lp_shares: bigint;
  lp_fees_accrued: bigint;
  collateral_locked: bigint;
  proposer: string;
  proposed_outcome: Outcome | null;
  evidence_hash?: Uint8Array | null;
  proposal_time: bigint;
  disputer: string;
  outcome: Outcome | null;
  pool_payout_total: bigint;
}

export interface ResolutionReceipt {
  market_id: bigint;
  proposed_outcome: Outcome;
  final_outcome: Outcome;
  evidence_hash: Uint8Array;
  proposer: string;
  disputer?: string | null;
  arbiter?: string | null;
  proposal_time: bigint;
  resolved_at: bigint;
  resolution_ledger: number;
  initial_pool_payout: bigint;
  bond: bigint;
}

export interface Position {
  yes: bigint;
  no: bigint;
  spent: bigint;
}

export interface LPShares {
  shares: bigint;
}

// Parsed market for UI (stroops → USDC)
export interface ParsedMarket {
  id: number;
  question: string;
  category: string;
  criteriaRef: string;
  lockTime: Date;
  resolveTime: Date;
  disputeWindow: number;
  positionCap: number;
  bond: number;
  state: MarketState;
  yesReserve: number;
  noReserve: number;
  totalLpShares: number;
  lpFeesAccrued: number;
  collateralLocked: number;
  proposer: string;
  proposedOutcome: Outcome | null;
  evidenceHash?: string | null;
  proposalTime: Date;
  disputer: string;
  outcome: Outcome | null;
  poolPayoutTotal: number;
  poolRaw: bigint;
  lpRaw: bigint;
  receipt?: ResolutionReceipt;
  receiptMismatch?: boolean;
}

export interface ParsedPosition {
  raw: { yes: bigint; no: bigint };
  yes: number;
  no: number;
  spent: number;
  /** RPC simulation found this position in archived Soroban storage. */
  archived?: boolean;
}
