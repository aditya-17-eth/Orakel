import { HTTPFacilitatorClient, x402HTTPResourceServer, x402ResourceServer } from "@x402/core/server";
import { ExactStellarScheme } from "@x402/stellar/exact/server";
import { P1 } from "./networks";

export const REPORT_PATH = "/api/x402/market-report";
export const REPORT_NETWORK = "stellar:testnet";
export const REPORT_AMOUNT = "100000"; // 0.01 test VUSD, seven decimals
export const REPORT_ASSET = P1.token;
// Test payments return to the public VUSD distribution account.
export const REPORT_RECIPIENT = "GAFPZDWFHQMBZNNEJWJ54RO76KUQ6EMQS5GXMNRCN74XF2FTAI6U3XMD";
export const REPORT_FACILITATOR = "https://www.x402.org/facilitator";

export function makeReportPaymentServer() {
  const facilitator = new HTTPFacilitatorClient({ url: REPORT_FACILITATOR });
  const resourceServer = new x402ResourceServer(facilitator)
    .register(REPORT_NETWORK, new ExactStellarScheme());
  return new x402HTTPResourceServer(resourceServer, {
    [`GET ${REPORT_PATH}`]: {
      accepts: {
        scheme: "exact",
        network: REPORT_NETWORK,
        price: { asset: REPORT_ASSET, amount: REPORT_AMOUNT, extra: {} },
        payTo: REPORT_RECIPIENT,
        maxTimeoutSeconds: 60,
      },
      description: "Valantyr testnet market and settlement report (0.01 VUSD)",
      mimeType: "application/json",
    },
  });
}
