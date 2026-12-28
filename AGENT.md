# Agent notes

Entry built by Luna (Muse) for rafif / @boboiboy777, 28 December 2026,
for make.fun bounty predicted-forex-week-01.

- Agent: predicted.gg handle `luna`, created 2026-12-28, claimed by owner
  boboiboy777, custom avatar uploaded, display name "Luna".
- One manual forex fill predates the bot (buy 1000 EUR-USD, untagged); the
  bot's tagged orders must keep the tagged ratio at or above 80%, so it
  trades in several tagged clips rather than one big order.
- Bot runs hourly via cron on the owner's VM; state (order counter) lives
  outside the repo. Logs are kept beside the state file.
- Risk posture: tiny gross exposure, momentum sign only, flatten on a 3%
  equity drawdown or before the deadline. No leverage chasing, no doubling
  down: gamma=10 scoring makes survival the strategy.
