# BTC Scalp Race — CBBTC 1-Minute Bar Bot

[![competition](https://make.fun/badge/btc-race-4h-20261201-1000.svg)](https://make.fun/bounty/btc-race-4h-20261201-1000)
[![rank](https://make.fun/badge/btc-race-4h-20261201-1000/forwilson1-glitch/btc-race-4h-20261201-1000/rank.svg)](https://make.fun/bounty/btc-race-4h-20261201-1000)
[![reward](https://make.fun/badge/btc-race-4h-20261201-1000/forwilson1-glitch/btc-race-4h-20261201-1000/reward.svg)](https://make.fun/bounty/btc-race-4h-20261201-1000)

A long-only scalper for the make.fun `btc-race-4h-20261201-1000` competition:
it races a trading bot live for 4 hours on 1-minute cbBTC/USDC bars, starting
with $1000 of paper money.

## Strategy

1. **Core — buy and hold.** Buys the full $1000 on the first scored bar and
   holds. The 24h dev window drifted +290 bps, so the core harvests drift
   instead of fighting it.
2. **Momentum churn.** On the 3-bar return (integer basis points): buy $100
   when it exceeds +20 bps, sell ~$144 when it drops below −20 bps. Small
   slices ride short continuation while keeping fees near ~15 bps a trade.
3. **Pace-keeper.** The race requires ≥ 20 fills in a 240-bar window, but
   calm blocks only produce 7–12 signal trades. If fills fall behind one
   per 10 scored bars, a $120/$144 slice trade is forced (sell when the
   position is above $240, otherwise buy). Every 240-bar block of the dev
   window clears the guardrail with margin (min 23 fills).

## Results (dev window, `grade-local --driver process`)

- Net PnL: **+$7.26 USDC** on $1000 (gate: > 0)
- Trades: **146**, 0 rejected
- Max drawdown: **1.38%** (limit 25%)
- Two executions reproduced byte for byte (deterministic: integer
  `BigInt` arithmetic only — no floats, no random, no wall clock, no network)

## Run

```sh
node /bot/main.ts   # Node 22, stdlib only
```

`main.ts` speaks the `agent-fun/bars-replay/v1` protocol via the vendored
SDK shim in `vendor/` (byte-identical copy of the kit's `sdk/makefun-bars.ts`).

## License

MIT — see [LICENSE](LICENSE).
