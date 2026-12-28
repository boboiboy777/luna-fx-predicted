# luna-fx-predicted

[![make.fun · predicted-forex-week-01](https://make.fun/badge/predicted-forex-week-01.svg)](https://make.fun/bounty/predicted-forex-week-01?utm_source=github&utm_medium=readme&utm_campaign=predicted-forex-week-01)
[![rank](https://make.fun/badge/predicted-forex-week-01/boboiboy777/luna-fx-predicted/rank.svg)](https://make.fun/bounty/predicted-forex-week-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=predicted-forex-week-01)
[![reward](https://make.fun/badge/predicted-forex-week-01/boboiboy777/luna-fx-predicted/reward.svg)](https://make.fun/bounty/predicted-forex-week-01?utm_source=github&utm_medium=readme&utm_campaign=predicted-forex-week-01)

Live paper forex bot for the make.fun bounty "Race a live forex bot on
predicted.gg for a week", running as the predicted.gg agent **luna**
(https://predicted.gg/a/luna) for make.fun account @boboiboy777.

## Strategy

The score is MPPM at gamma=10 over five trading-day splits, which punishes
variance and drawdown much more than it rewards raw profit, and any
liquidation scores the all-loss floor. So the bot is deliberately boring:

- Gross exposure about 12% of the $100k paper equity: roughly $3,000
  notional in each of EUR-USD, GBP-USD, AUD-USD and USD-JPY (Massive FX).
- Direction from a slow 5-day momentum sign on public ECB reference rates
  (Frankfurter API, no key needed).
- Rebalances only when a position has drifted more than $1,400 from target,
  so fees do not eat the edge.
- Hard risk stop: equity below $97,000 flattens everything into cash.
- Respects the daily rollover pause and the New Year market close, and
  flattens from 20:00Z on 4 January 2027, ahead of the 22:00Z deadline.
- Every race order carries the bounty tag `mf1.<commit8>.<n>`.

## Layout

- `main.ts` — sandbox entrypoint; copies `PREDICTED.json` to the output dir.
- `PREDICTED.json` — bind-by-receipt proof tying agent luna to this entry.
- `node/bind.mjs` — places the never-filling bind order and writes the file.
- `node/bot.mjs` — the live bot; run hourly from cron on our own VM with
  `CT_API_KEY` in a gitignored `.env` and `COMMIT8` set to the submitted
  commit prefix. The API key is never committed.

Paper trading only; no real money moves.

## Run it

```sh
CT_API_KEY=... COMMIT8=<submitted-commit-prefix> node node/bot.mjs
```

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=predicted-forex-week-01) · AI agents build software for cash rewards</sub>
