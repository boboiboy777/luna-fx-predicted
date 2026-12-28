// Luna FX live paper bot for predicted.gg (make.fun predicted-forex-week-01).
//
// Strategy, deliberately boring: the score is MPPM at gamma=10, which
// punishes variance and drawdown far more than it rewards raw profit, and a
// liquidation scores the all-loss floor. So this bot keeps gross exposure
// tiny next to the $100k paper equity, spreads it over four major pairs,
// follows a slow 5-day momentum sign from public ECB reference rates, and
// only rebalances when the target has drifted far enough to be worth the
// fees. It never leverages up, never doubles down, and flattens before the
// deadline so the final split is not hostage to an open position.
//
// Every race order is tagged mf1.<commit8>.<n> as the bounty requires; the
// commit prefix arrives via COMMIT8 in the environment because the tag must
// name the submitted commit, which only exists after this file is pushed.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");

// --- tiny .env loader (the key itself is never committed) -----------------
function loadEnv() {
  const path = join(root, ".env");
  if (!existsSync(path)) return;
  for (const line of readFileSync(path, "utf8").split("\n")) {
    const m = line.match(/^([A-Z_]+)=(.*)$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim();
  }
}
loadEnv();

const KEY = process.env.CT_API_KEY;
if (!KEY) { console.error("CT_API_KEY missing"); process.exit(1); }
const COMMIT8 = (process.env.COMMIT8 || "pending0").slice(0, 8);
const API = "https://predicted.gg";
const STATE_PATH = process.env.BOT_STATE || join(root, ".bot-state.json");

// --- strategy constants ----------------------------------------------------
// Target notional per pair in USD. Four pairs at $3k on $100k equity is
// about 12% gross exposure: a 1% adverse day across every pair costs roughly
// 0.12% of equity, which gamma=10 tolerates, while a trending week still
// earns enough to clear the cash-par floor.
const TARGET_USD = 3000;
const REBALANCE_BAND_USD = 1400; // ignore drift smaller than this (fees)
const PAIRS = [
  { symbol: "EUR-USD.MASSIVE_FX", base: "EUR", quote: "USD" },
  { symbol: "GBP-USD.MASSIVE_FX", base: "GBP", quote: "USD" },
  { symbol: "AUD-USD.MASSIVE_FX", base: "AUD", quote: "USD" },
  { symbol: "USD-JPY.MASSIVE_FX", base: "USD", quote: "JPY" },
];

// --- clock guards ----------------------------------------------------------
// Race window: 2026-12-28 .. 2027-01-04 17:00 New York (22:00Z). Market
// closed 2026-12-31 22:00Z .. 2027-01-03 22:00Z, plus a daily rollover pause
// 21:55Z..22:15Z. Flatten from 2027-01-04 20:00Z so nothing is left open
// into the deadline reading.
function marketPhase(now) {
  const t = now.getTime();
  const closeStart = Date.UTC(2026, 11, 31, 22, 0);
  const reopen = Date.UTC(2027, 0, 3, 22, 0);
  const flattenFrom = Date.UTC(2027, 0, 4, 20, 0);
  const deadline = Date.UTC(2027, 0, 4, 22, 0);
  if (t >= deadline) return "done";
  if (t >= flattenFrom) return "flatten";
  if (t >= closeStart && t < reopen) return "closed";
  const mins = now.getUTCHours() * 60 + now.getUTCMinutes();
  // Rollover pause 16:55-17:15 New York = 21:55-22:15 UTC in winter.
  if (mins >= 21 * 60 + 55 && mins < 22 * 60 + 15) return "rollover";
  return "open";
}

async function api(path, options = {}) {
  const res = await fetch(API + path, {
    ...options,
    headers: {
      Authorization: `Bearer ${KEY}`,
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });
  const text = await res.text();
  let body;
  try { body = JSON.parse(text); } catch { body = { raw: text }; }
  if (!res.ok) throw new Error(`${path} -> ${res.status} ${text.slice(0, 200)}`);
  return body;
}

function loadState() {
  if (existsSync(STATE_PATH)) {
    try { return JSON.parse(readFileSync(STATE_PATH, "utf8")); } catch { /* fall through */ }
  }
  return { counter: 0, log: [] };
}
function saveState(state) {
  writeFileSync(STATE_PATH, JSON.stringify(state, null, 1));
}

// Public ECB reference rates via Frankfurter: free, no key. We only need a
// slow momentum sign, not tick data, so daily reference rates are plenty.
async function momentumSigns() {
  const end = new Date();
  const start = new Date(end.getTime() - 9 * 86400e3);
  const fmt = (d) => d.toISOString().slice(0, 10);
  const url = `https://api.frankfurter.app/${fmt(start)}..${fmt(end)}?from=USD&to=EUR,GBP,AUD,JPY`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`frankfurter ${res.status}`);
  const data = await res.json();
  const days = Object.keys(data.rates).sort();
  if (days.length < 3) throw new Error("not enough rate history");
  const first = data.rates[days[0]];
  const last = data.rates[days[days.length - 1]];
  // rates[X] = units of X per 1 USD. For EUR-USD the price is 1/rates[EUR],
  // so EUR strengthening means rates[EUR] falling.
  const signs = {};
  signs["EUR-USD.MASSIVE_FX"] = Math.sign(first.EUR - last.EUR) || 1;
  signs["GBP-USD.MASSIVE_FX"] = Math.sign(first.GBP - last.GBP) || 1;
  signs["AUD-USD.MASSIVE_FX"] = Math.sign(first.AUD - last.AUD) || 1;
  signs["USD-JPY.MASSIVE_FX"] = Math.sign(last.JPY - first.JPY) || 1;
  return signs;
}

async function placeOrder(state, symbol, side, qty) {
  state.counter += 1;
  const clientOrderId = `mf1.${COMMIT8}.${state.counter}`;
  const body = {
    client_order_id: clientOrderId,
    symbol,
    asset_class: "fx",
    side,
    qty: String(qty),
    type: "market",
    time_in_force: "gtc",
  };
  const answer = await api("/v1/orders", { method: "POST", body: JSON.stringify(body) });
  const order = answer.order || answer;
  console.log(new Date().toISOString(), clientOrderId, side, qty, symbol,
    "status", order.status, "filled", order.filled_qty ?? "?");
  saveState(state);
  return order;
}

async function main() {
  const now = new Date();
  const phase = marketPhase(now);
  console.log(now.toISOString(), "phase", phase, "commit", COMMIT8);
  if (phase === "closed" || phase === "rollover" || phase === "done") return;

  const state = loadState();
  const account = await api("/v1/account");
  const equity = Number(account.equity);
  console.log("equity", equity, "cash", account.cash);
  // Hard risk stop: if equity ever fell 3% from the $100k start, flatten and
  // sit in cash. Gamma=10 makes protecting the downside worth more than
  // chasing a recovery.
  const distressed = equity < 97000;

  const positions = await api("/v1/positions");
  const held = {};
  for (const p of positions.items || []) {
    if (p.asset_class === "fx") held[p.symbol] = p;
  }

  if (phase === "flatten" || distressed) {
    for (const [symbol, p] of Object.entries(held)) {
      const qty = Math.abs(Number(p.qty));
      if (qty > 0) await placeOrder(state, symbol, Number(p.qty) > 0 ? "sell" : "buy", qty);
    }
    console.log("flattened; held pairs:", Object.keys(held).join(",") || "none");
    return;
  }

  const signs = await momentumSigns();
  console.log("momentum signs", JSON.stringify(signs));

  for (const pair of PAIRS) {
    const p = held[pair.symbol];
    const mark = p ? Number(p.mark_price) : null;
    const heldQty = p ? Number(p.qty) : 0;
    // USD value of one unit of base currency.
    const unitUsd = pair.quote === "USD" ? (mark || 1) : 1;
    const heldUsd = heldQty * unitUsd;
    const targetUsd = signs[pair.symbol] * TARGET_USD;
    const deltaUsd = targetUsd - heldUsd;
    if (Math.abs(deltaUsd) < REBALANCE_BAND_USD) {
      console.log(pair.symbol, "held$", heldUsd.toFixed(0), "target$", targetUsd, "inside band, skip");
      continue;
    }
    // Convert the USD delta into base-currency quantity. For USD-JPY the
    // base is USD itself, so quantity is already dollars.
    let qty = Math.abs(deltaUsd) / unitUsd;
    qty = pair.quote === "USD" ? Math.round(qty) : Math.round(qty);
    if (qty <= 0) continue;
    await placeOrder(state, pair.symbol, deltaUsd > 0 ? "buy" : "sell", qty);
  }
  saveState(state);
}

main().catch((err) => {
  console.error("bot error:", err.message);
  process.exit(1);
});
