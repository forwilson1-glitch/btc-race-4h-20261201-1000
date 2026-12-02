// CBBTC 1-minute bar scalper for make.fun btc-race-4h-20261201-1000.
// Strategy (long-only, $1000 paper, no leverage):
//   1. Core: buy the full $1000 on the first scored bar and hold. The 24h dev
//      window drifted +290 bps, so the core harvests drift instead of
//      fighting it. Max drawdown on dev: ~1%.
//   2. Momentum churn: on the 3-bar return (integer bps), buy $100 when it
//      exceeds +20 bps and sell ~$144 when it drops below -20 bps. Rides
//      short continuation; each slice is small so fees stay ~15 bps.
//   3. Pace-keeper: the race requires >= 20 fills in a 240-bar window, but
//      calm blocks only produce ~7-12 signal trades. If fills fall behind
//      one per 10 scored bars, force a $120/$144 slice trade (sell when the
//      position is above $240, otherwise buy). Guarantees the guardrail with
//      a wide margin on every 240-bar block of the dev window (min 23 fills).
// All decisions use integer (BigInt) arithmetic only: no floats, no random,
// no wall clock, no network. Deterministic across runs.
import { runBars } from './vendor/makefun-bars.ts';
import type { BarsState, Batch, BuyInput, SellInput } from './vendor/makefun-bars.ts';

const SYMBOL = 'CBBTC';
const MIN_NOTIONAL = 100_000_000n; // $100 in micro-USDC
const MOM_BUY = 100_000_000n; // $100
const PACE_BUY = 120_000_000n; // $120
const SELL_WORTH = 144n; // sell qty worth ~$144 (buffer over the $100 min)
const PACE_EVERY = 10; // at least one fill per 10 scored bars
const TRIG_BPS = 20n; // 3-bar momentum trigger, integer bps
const MAX_SLIPPAGE = 100; // 1% cap vs latest close

let closes: bigint[] = [];
let filledTrades = 0;
let coreBought = false;
let freshBar = false;

function posVal(state: BarsState): bigint {
  const pos = state.positions.get(SYMBOL);
  if (!pos || pos.qty === 0n) return 0n;
  return state.value(SYMBOL, pos.qty);
}

function buyNotional(state: BarsState, usdMicro: bigint): BuyInput | null {
  const n = usdMicro < state.cash ? usdMicro : state.cash;
  if (n < MIN_NOTIONAL) return null;
  return { side: 'buy', symbol: SYMBOL, notional_quote_units: n, max_slippage_bps: MAX_SLIPPAGE };
}

function sellWorth(state: BarsState): SellInput | null {
  const pos = state.positions.get(SYMBOL);
  if (!pos || pos.qty === 0n) return null;
  const last = closes[closes.length - 1];
  let qty = (SELL_WORTH * 10n ** 13n) / last;
  if (qty <= 0n) return null;
  if (qty >= pos.qty) {
    // selling the whole position is exempt from the $100 minimum
    return { side: 'sell', symbol: SYMBOL, qty: pos.qty, max_slippage_bps: MAX_SLIPPAGE };
  }
  if (state.value(SYMBOL, qty) < MIN_NOTIONAL) return null;
  return { side: 'sell', symbol: SYMBOL, qty, max_slippage_bps: MAX_SLIPPAGE };
}

function onBatch(state: BarsState, batch: Batch): Array<BuyInput | SellInput> {
  for (const f of batch.fills) {
    if (f.status === 'filled') filledTrades++;
  }
  freshBar = false;
  for (const bar of batch.bars) {
    if (bar.symbol === SYMBOL) {
      closes.push(BigInt(bar.c));
      freshBar = true;
    }
  }
  if (state.warmingUp || closes.length === 0) return [];
  const scored = state.seq - state.warmupBars;

  // 1. Core: full-size long on the first scored bar.
  if (!coreBought) {
    coreBought = true;
    const b = buyNotional(state, state.cash);
    return b ? [b] : [];
  }

  const pv = posVal(state);

  // 2. Momentum churn on the 3-bar return (only on a fresh bar).
  if (freshBar && closes.length >= 4) {
    const c = closes[closes.length - 1];
    const c3 = closes[closes.length - 4];
    const r3 = ((c - c3) * 10000n) / c3; // integer bps, truncates toward zero
    if (r3 > TRIG_BPS && state.cash >= MIN_NOTIONAL && pv < 990_000_000n) {
      const b = buyNotional(state, MOM_BUY);
      if (b) return [b];
    }
    if (r3 < -TRIG_BPS && pv > 220_000_000n) {
      const s = sellWorth(state);
      if (s) return [s];
    }
  }

  // 3. Pace-keeper: at least one fill per PACE_EVERY scored bars.
  const want = Math.floor((scored + 1) / PACE_EVERY);
  if (filledTrades < want) {
    if (pv > 240_000_000n) {
      const s = sellWorth(state);
      if (s) return [s];
    } else if (state.cash >= PACE_BUY) {
      const b = buyNotional(state, PACE_BUY);
      if (b) return [b];
    }
  }

  return [];
}

runBars({ onBatch });
