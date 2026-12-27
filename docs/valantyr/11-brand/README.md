# Valantyr

![Valantyr wordmark](wordmark.svg)

**Every outcome has a record.** Two paths meet at a single result. The blue entry on the right marks the observation that can be inspected. Use the [standalone mark](valantyr.svg) in a compact header or icon and the [wordmark](wordmark.svg) for a first encounter.

## Visual system

| Token | Value | Job |
|---|---|---|
| Deep Atlantic | `#102D38` | Principal text, wordmark, strong dividers |
| Porcelain | `#F3F7F6` | Reading surface |
| Signal Teal | `#00796F` | Verified result, active path, progress |
| Settlement Blue | `#2265D8` | Links, focus, actions |
| Amber | `#B65A08` | Challenge indicator. Pair with a text label. Use `#874106` for small text on pale amber. |

Use IBM Plex Sans 400 and 600 for writing, IBM Plex Mono 400 and 500 for aligned prices, balances, hashes and UTC times. The SVG wordmark uses live text. Supply the font in the host or export outlines for print. For offline viewing the concept uses installed fonts and system fallbacks. The Next.js app self-hosts [IBM Plex](https://github.com/IBM/plex) through its build-time font loader.

Keep at least a quarter of the symbol width clear on all sides. Minimum 24 px symbol, 144 px wordmark. Use a light background or solid white holding shape. Keep geometry and path order intact. Use one-color Atlantic where printing demands it. Never use color alone for direction or dispute state. Test keyboard focus, 200% zoom, mobile reflow and text contrast before shipping. [Design tokens](tokens.json).

## Product language and future screens

- **Trade ticket.** Put exact output, minimum and simulation time together. Require reconfirmation when the minimum changes. Explain the lock separately from resolution.
- **Settlement record.** Show the original proposal alongside the independently recomputed result and final verdict. Keep the wrong answer legible. Link every action to a receipt. In [the interactive concept](concept.html), switch sides of the review to inspect the raw observation and balances.
- **Operator queue.** Sort by seconds remaining. Separate missing proof, mismatched outcome and delayed feeds. Keep public identities distinct from private contacts.

Write “Proposed NO”, “Price implies YES” and “Arbiter settled YES”. Reserve “file verified” for byte integrity. Distinguish test assets and simulations everywhere. The existing web client now uses Valantyr navigation, the V mark, Porcelain and IBM Plex. In the decision diagram a dashed amber path flags a rejected proposal and a solid teal path shows the price rule. This diagram depicts the decision process. It does not interpolate price history. The Orakel walkthrough and historical whitepaper retain their attribution. Name, trademark and domain clearance remain open.
