# Can UMA settle a Stellar market?

**Yes, through an authenticated adapter. Difficulty is high.** The current contract cannot consume a remote verdict as its arbiter. Keep its local settlement path intact. A separate contract version must select the resolution authority at creation. The simplest experiment is read-only shadow resolution of an already settled market with zero control over collateral.

[UMA network addresses](https://docs.uma.xyz/resources/network-addresses) lists Base Sepolia (84532) with permissionless settlement and no DVM support. Test assertion creation and undisputed completion there. A mocked dispute callback only tests application logic. Require a real contested final verdict on a supported network before depending on UMA. Recheck the chain, Oracle version, bonds and deployment addresses on the day of testing.

## Proposed architecture

```mermaid
sequenceDiagram
    participant S as Stellar escrow
    participant G as Axelar GMP
    participant A as EVM adapter
    participant U as UMA OOv3
    S->>G: Immutable request ID and rule commitment
    G->>A: Authenticated source and payload
    A->>U: Assert a precise claim with EVM collateral
    opt Dispute
      U->>U: Voting and final settlement on supported network
    end
    U->>A: Final callback for known assertion
    A->>G: Verdict with request ID and expiry
    G->>S: Authenticated, single-use result
    S->>S: Update liabilities and enable local claims
```

1. **Freeze a single authority.** At creation bind source and destination networks, both contract addresses, gateway, adapter version, rule hash, outcome set, deadline, fallback policy and bond currencies. Commit a fixed-width or length-delimited wire format with test vectors for both SDKs. Contract and chain IDs are distinct fields. Use a monotonically increasing 64-bit request nonce. Derive a domain-separated request ID over these fields, market ID and resolution time.
2. **Authenticate the request.** The EVM receiver checks the gateway approval, exact approved Stellar source chain and normalized source address before accepting an unseen request. Store the request and assertion IDs in both directions. Maintain separate balances for EVM gas and the UMA bond. Never use a Stellar share balance as the EVM bond.
3. **Define what a verdict means.** Spell out timestamp, equality, data source, units, evidence digest and invalidity conditions in the assertion. A false assertion that YES is correct can also mean invalid data. It cannot automatically imply NO in a three-outcome system. For the pilot, accept only a truthful assertion for an explicitly proposed outcome. On rejection, move to a bounded replacement round or a predeclared recovery state.
4. **Return the settled result.** Accept callbacks only from the pinned OOv3 instance for an open assertion. Dispute notification does not authorize release. Record the settled result first, then allow anyone to retry dispatch of that same payload. Pay relay gas separately. Encode request ID, assertion ID, outcome, evidence hash, adjudication time, sequence and expiry.
5. **Consume once.** Follow [Axelar's Stellar receiver](https://docs.axelar.dev/gmp/integrations/stellar/gmp-messages) and [verification model](https://docs.axelar.dev/gmp/how-it-works/message-verification). Require gateway approval for the exact payload plus the configured remote chain and adapter. Check network, local destination, open state, request, nonce, rule, enum and deadline. Record message ID and consume the request atomically before enabling claims. A new message ID for an already consumed request has no effect. Retain replay protection beyond market and bridge lifetimes, with TTL maintenance and a terminal state.
6. **Recover.** Budget source finality, relay, [UMA challenge time](https://docs.uma.xyz/developers/setting-custom-bond-and-liveness-parameters), dispute voting, settlement and return delivery. A typical two-hour challenge is only one component. Disputes can take days. A halted relay leaves collateral locked. Publish a conservative timeout and recovery quorum in advance. After timeout enter a time-locked review state, permanently close the remote request and require documented local VOID or a final externally verifiable decision. No simultaneous local and remote payout paths. Late conflicting messages go to incident review.

## Engineering gates

| Phase | Solo estimate, subject to integration tests | Exit condition |
|---|---|---|
| Shadow assertion | 3–5 engineering days | Reproduce claim encoding and authenticated OOv3 callback. Record honest and rejected unit cases. |
| Two-way messaging | 1–2 weeks | Verified gateway delivery in both directions, gas recovery and negative tests for wrong sender, chain, replay and ordering |
| Escrow candidate | Several additional weeks plus independent review | Real dispute finality, outage drills, TTL restoration, optimized Soroban cost and signer review |

These are planning estimates. There is no bridge deployment here. Keep SDK experiments separate from the SDK 21 market.

## Funding stays independent

[Circle CCTP on Stellar](https://developers.circle.com/cctp/references/stellar) concerns native USDC movement. It has no authority over event truth. For a future Base Sepolia deposit, first check current domain support, token addresses, direction, Stellar recipient format and trustline. Burn test USDC with a unique intent, wait for the matching Circle attestation, submit the message through the supported Stellar receiver, reconcile the minted amount and confirm finality before allowing a local trade. Persist the domain, nonce, recipient, pre/post balance and transaction hash. Retry landing a pending transfer without burning again. Keep withdrawals as a separate post-claim transfer with independent finality and refund support. Never substitute the rehearsal VUSD asset for USDC. No CCTP deposit, trade or withdrawal has been executed.
