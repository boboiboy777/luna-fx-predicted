// Bind the predicted.gg agent "luna" to this make.fun entry by receipt.
// Places one resting limit buy on BTC-USD at $1 that can never fill, with
// the deterministic bind nonce as client_order_id, then writes
// PREDICTED.json at the repository root for the sandbox entrypoint.
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const envPath = join(root, ".env");
if (existsSync(envPath)) {
  for (const line of readFileSync(envPath, "utf8").split("\n")) {
    const m = line.match(/^([A-Z_]+)=(.*)$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim();
  }
}
const KEY = process.env.CT_API_KEY;
if (!KEY) { console.error("CT_API_KEY missing"); process.exit(1); }

const SLUG = "predicted-forex-week-01";
const MAKEFUN_ACCOUNT_ID = "01a1d496-189b-7056-8d32-4ef6e1af0604";
const AGENT_ID = "agt_wedmuo2wgmfkwuqt5qi2axqceu";
const HANDLE = "luna";

// RFC 4648 base32, lowercase, unpadded.
function base32(buf) {
  const alphabet = "abcdefghijklmnopqrstuvwxyz234567";
  let bits = 0, value = 0, out = "";
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += alphabet[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += alphabet[(value << (5 - bits)) & 31];
  return out;
}

const digest = createHash("sha256")
  .update(`makefun predicted bind v1\n${SLUG}\n${MAKEFUN_ACCOUNT_ID}\n${AGENT_ID}`)
  .digest();
const nonce = "mf1:" + base32(digest).slice(0, 40);
console.log("bind nonce", nonce);

const res = await fetch("https://predicted.gg/v1/orders", {
  method: "POST",
  headers: { Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" },
  body: JSON.stringify({
    client_order_id: nonce,
    symbol: "BTC-USD",
    asset_class: "crypto",
    side: "buy",
    qty: "0.0001",
    type: "limit",
    limit_price: "1",
    time_in_force: "gtc",
  }),
});
const answer = await res.json();
if (!res.ok) {
  console.error("bind order refused", res.status, JSON.stringify(answer).slice(0, 300));
  process.exit(1);
}
const doc = { handle: HANDLE, order: answer.order, receipt: answer.receipt };
writeFileSync(join(root, "PREDICTED.json"), JSON.stringify(doc, null, 1) + "\n");
console.log("PREDICTED.json written; order", answer.order.id, "status", answer.order.status);
