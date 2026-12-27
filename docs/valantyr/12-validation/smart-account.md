# Smart Account Kit and P27 delegated authorization

The Valantyr pilot deployed an OpenZeppelin smart account on Stellar testnet through Smart Account Kit 0.11.1. A software P-256 authenticator exercised the kit's WebAuthn registration and signing paths. The pilot ran separately from live market trading and used a disposable test account.

The wallet owner installed a rule authorizing a specific Stellar account to call the VUSD contract. The rule ran through the OpenZeppelin spending policy with an allowance of 0.01 test VUSD per rolling 720 ledgers and expired at ledger 6,470,938. The delegated signer authorized a transfer separately from the account that paid the network fee. The confirmed envelope contains an address-bound `transfer` authorization and a separate delegated `__check_auth` authorization. The rule scopes the asset and spend; the pilot fixed the recipient to the VUSD distribution account.

| Check | Result |
| --- | --- |
| Wallet deployment | [Ledger 6,470,159](https://stellar.expert/explorer/testnet/tx/991fb68f83ee623af7f0d3b8fda12ef57e4a1a5176ce95b866de7f04597555da) |
| Rule installation, signed by the wallet owner | [Ledger 6,470,221](https://stellar.expert/explorer/testnet/tx/251f1826d736caccb46aa01b3416e5677baa7a8cd17799227994f05ae85dc88b) |
| Wallet funded with 0.03 test VUSD | [Ledger 6,470,226](https://stellar.expert/explorer/testnet/tx/9795f2a8042029226f6c1808a418b1ef00a8d6712bf77cd83a33f307723c52ba) |
| Delegated transfer for 0.02 test VUSD | RPC simulation rejected authorization before broadcast |
| Delegated transfer for 0.01 test VUSD | [Ledger 6,470,229](https://stellar.expert/explorer/testnet/tx/350be6cb5761ffe108c5d6316a9c6f2c163c9914f7fb25a71488019e62706527) |
| Second delegated transfer for 0.01 test VUSD | RPC simulation rejected authorization after the first transfer consumed the allowance |
| Owner returned the wallet's remaining 0.02 VUSD using WebAuthn | [Ledger 6,470,232](https://stellar.expert/explorer/testnet/tx/45e6bccb04980ee2b2318542efebd8cc2b7d8e1df29d04303e23e4a5f2f0910b) |
| Remaining 24.97 faucet VUSD returned | [Ledger 6,470,234](https://stellar.expert/explorer/testnet/tx/59ec59422ea130c8956c40d19f9fda9d87760f842c40929940af202b63ccf38e) |

Both pilot balances finished at zero. Browser or hardware passkey enrollment remains untested, and the public app continues to use native wallet connections. The x402 trial used a separate classic test account. Using a smart account to pay the x402 endpoint is a separate integration.

[Pilot source](../../../integrations/smart-account/pilot.mjs) · [Smart Account Kit](https://github.com/stellar/smart-account-kit) · [Stellar Protocol 27](https://stellar.org/blog/foundation-news/stellar-zipper-protocol-27-upgrade-guide)

Run on Windows with PowerShell 7 and Node 22.14 or later from the repository root. The first execution creates testnet transactions and uses the public Valantyr faucet. Running the same pilot again reads its local receipts, reconnects with a fresh assertion, and rechecks the on-chain wallet rules.

```powershell
npm --prefix frontend ci
npm --prefix integrations/smart-account ci --legacy-peer-deps
pwsh -NoProfile -File scripts/valantyr-smart-account-test.ps1 -SubmitTestnet
```
