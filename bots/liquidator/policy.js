export const POSITION_OPEN = 0;

// These states are expected during a race or normal scan and should not page
// an operator. All other errors are logged as actionable failures.
const EXPECTED_CONTRACT_ERRORS = new Set([
  12, // WrongState: another actor already closed/liquidated/settled it.
  13, // MarketNotOpen: locked, proposed, disputed, or resolved.
  17, // NotLiquidatable: executable proceeds prove the position healthy.
]);

export function isOpenPosition(position) {
  return Number(position?.status) === POSITION_OPEN;
}

export function isExpectedLiquidationError(error) {
  return EXPECTED_CONTRACT_ERRORS.has(Number(error?.code));
}
