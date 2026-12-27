import assert from "node:assert/strict";
import test from "node:test";
import { indexConfig } from "../src/lib/index-config.ts";

const secret = "sb_secret_" + "x".repeat(24);
const legacy = { SUPABASE_URL: "https://previous.example", SUPABASE_SERVICE_ROLE_KEY: "old" };
const mumbai = "https://wjgrcwrzolutluwdinwn.supabase.co";
test("P1 never sends a Mumbai secret to a legacy environment or uses a fallback for an invalid pin", () => {
  const env = { ...legacy, VALANTYR_SUPABASE_SECRET_KEY: secret };
  assert.deepEqual(indexConfig(env, true), { url: mumbai, key: secret });
  assert.deepEqual(indexConfig(env, false), { url: legacy.SUPABASE_URL, key: "old" });
  assert.equal(indexConfig(legacy, true), null);
  assert.equal(indexConfig({ ...env, VALANTYR_SUPABASE_SECRET_KEY: "invalid" }, true), null);
  assert.equal(indexConfig({ VALANTYR_SUPABASE_SECRET_KEY: secret }, false), null);
});
test("P1 accepts the existing hosted launcher and local databases only at valid origins", () => {
  for (const url of [mumbai, "http://127.0.0.1:54321"]) {
    assert.deepEqual(indexConfig({SUPABASE_URL: url + "/", SUPABASE_SERVICE_ROLE_KEY: secret}, true), {url, key: secret});
  }
  for (const url of ["invalid", mumbai + "/wrong", mumbai + ".other.test", "http://example.test"]) {
    assert.equal(indexConfig({SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: secret}, true), null);
  }
});
