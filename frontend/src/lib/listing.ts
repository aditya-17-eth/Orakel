export interface ListingFields {
  question: string;
  category: string;
  criteriaRef: string;
  lock: number;
  observation: number;
  seconds: number;
  stake: bigint | null;
  deposit: bigint | null;
  cap: bigint | null;
}

// Publication and full byte-for-byte rule verification are separate operator steps.
export function listingProblem(fields: ListingFields, p1: boolean) {
  const { question, category, criteriaRef, lock, observation, seconds, stake, deposit, cap } = fields;
  if (!question.trim() || !Number.isSafeInteger(lock) || !Number.isSafeInteger(observation)) {
    return "Enter a question, lock time and observation time.";
  }
  if (lock > observation) return "Trading must close by the observation time.";
  if (!Number.isSafeInteger(seconds) || seconds <= 0) return "Use a positive whole number of seconds.";
  if (!deposit || !stake || cap == null) {
    return "Enter a positive deposit and bond. Use up to seven decimals. A zero cap means unlimited.";
  }
  if (!p1) return "";
  if (seconds < 900) return "Use a dispute window of at least 900 seconds.";
  const stock = category === "tokenized_stock";
  if (stock && (observation % 3600 || lock > observation - 3600)) {
    return "Use a whole-hour UTC candle close and lock trading before or at the start of that hour.";
  }
  if (!stock && observation % 300) return "Choose a five-minute UTC boundary for Reflector.";
  const utc = new Date(observation * 1000).toISOString().slice(0, 19).replace("T", " ");
  const suffix = " at " + utc + " UTC?";
  const price = stock ? /^Will NVDAX\/USD be (at or above|at or below|above|below) \$\d+(?:\.\d{1,2})?$/
    : /^Will [A-Z0-9]{2,10}\/USD be (at or above|at or below|above|below) \$\d+(?:\.\d{1,14})?$/;
  if (!["crypto_price", "forex", "tokenized_stock"].includes(category) || !question.endsWith(suffix) ||
      !price.test(question.slice(0, -suffix.length))) {
    return "Use the keeper’s USD question format and the exact observation time shown.";
  }
  if (!/^sha256:[a-f0-9]{64}$/.test(criteriaRef)) return "Paste the SHA-256 reference of the published P1 criteria file.";
  return "";
}
