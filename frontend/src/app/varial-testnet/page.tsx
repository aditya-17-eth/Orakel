import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { IS_P1 } from "@/lib/networks";
import { VarialReadiness } from "./VarialReadiness";

// Local development only. No admin credentials or funding endpoint.
export default async function TestnetSetupPage() {
  if (process.env.NODE_ENV !== "development" || !IS_P1 ||
      (await headers()).get("host") !== "127.0.0.1:3676") notFound();
  return <VarialReadiness />;
}
