/** Stellar's seven decimal places, converted without a floating-point round trip. */
export function parseUnits(text: string): bigint | null {
  if (!/^(?:\d{1,32}(?:\.\d{0,7})?|\.\d{1,7})$/.test(text)) return null;
  const [units, fraction = ""] = text.split(".");
  const value = BigInt(units || "0") * 10000000n + BigInt(fraction.padEnd(7, "0"));
  return value > 0n && value < (1n << 127n) ? value : null;
}

export function formatUnits(value: bigint): string {
  const units = value / 10000000n;
  const fraction = (value % 10000000n).toString().padStart(7, "0").replace(/0+$/, "");
  return fraction ? units + "." + fraction : units.toString();
}

export function minimumOutput(quoted: bigint, bps: number): bigint {
  if (quoted <= 0n || !Number.isInteger(bps) || bps < 0 || bps >= 10000) {
    throw new RangeError("Invalid quote or slippage tolerance");
  }
  const minimum = quoted * BigInt(10000 - bps) / 10000n;
  return minimum > 0n ? minimum : 1n;
}

export function positionPayout(yes: bigint, no: bigint, outcome: number) {
  if (outcome === 0) return yes;
  if (outcome === 1) return no;
  if (outcome === 2) return (yes + no) / 2n;
  throw new Error("Invalid outcome");
}

export function poolShare(pool: bigint, shares: bigint, total: bigint) {
  if (pool < 0n || total <= 0n || shares < 0n || shares > total) return null;
  return pool * shares / total;
}
