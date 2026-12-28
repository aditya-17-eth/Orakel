import * as StellarSdk from "@stellar/stellar-sdk";

type SigningAccount = Pick<StellarSdk.Horizon.AccountResponse, "thresholds" | "signers">;

export function trustlineSigningRequirements(account: SigningAccount, address: string) {
  return {
    requiredWeight: Math.max(account.thresholds.low_threshold, account.thresholds.med_threshold),
    walletWeight: account.signers.find(signer => signer.key === address && signer.type === "ed25519_public_key")?.weight ?? 0,
  };
}

// changeTrust requires the medium threshold, and the transaction also
// requires the source account's low threshold. Count unique valid signers.
export function trustlineSigningError(account: SigningAccount, tx: StellarSdk.Transaction): string | null {
  // Let Stellar evaluate accounts with other signer types.
  if (account.signers.some(signer => signer.type !== "ed25519_public_key")) return null;

  const { requiredWeight: required } = trustlineSigningRequirements(account, tx.source);
  const hash = tx.hash();
  const weight = account.signers.reduce((total, signer) => {
    const key = StellarSdk.Keypair.fromPublicKey(signer.key);
    const signed = tx.signatures.some(signature => {
      try {
        return signature.hint().equals(key.signatureHint()) && key.verify(hash, signature.signature());
      } catch {
        return false;
      }
    });
    return total + (signed ? signer.weight : 0);
  }, 0);

  if (weight >= required) return null;
  return `This account requires signing weight ${required} to add a trustline. Your wallet supplied weight ${weight}. Use a wallet that can collect the required signatures, or switch to a standard testnet account.`;
}

export function trustlineSubmissionError(error: unknown): string | null {
  const response = (error as { response?: { data?: { extras?: {
    result_codes?: { transaction?: string; operations?: string[] };
  } } } } | null)?.response;
  const codes = response?.data?.extras?.result_codes;
  if (!codes) return null;

  const failed = new Set([codes.transaction, ...(codes.operations ?? [])]);
  if (failed.has("tx_bad_auth_extra")) return "Stellar rejected extra signatures. Rebuild the trustline transaction and sign only with the required accounts.";
  if (failed.has("tx_bad_auth") || failed.has("op_bad_auth")) {
    return "Stellar rejected the signatures. If the account uses multisig, complete the required signatures or use a standard testnet wallet.";
  }
  if (failed.has("op_low_reserve") || failed.has("tx_insufficient_balance")) {
    return "The account needs more available test XLM for the trustline reserve and transaction fee.";
  }
  if (failed.has("tx_bad_seq")) return "The account sequence changed. Refresh the page and retry the trustline.";
  if (failed.has("tx_insufficient_fee")) return "The network fee was insufficient. Retry when fees are lower.";
  if (failed.has("tx_too_late") || failed.has("tx_too_early")) return "The trustline transaction expired or is outside its valid time window. Please retry.";
  if (failed.has("op_no_issuer")) return "The VUSD issuer is unavailable on this network. Check that the wallet is on Stellar Testnet.";
  const code = [codes.transaction, ...(codes.operations ?? [])].find(value => typeof value === "string" && /^(tx|op)_[a-z_]+$/.test(value) && value !== "tx_failed" && value !== "op_success");
  return code ? `Stellar rejected the trustline (${code}). Refresh and check your wallet before retrying.` :
    "Stellar rejected the trustline. Refresh and check your wallet before retrying.";
}
