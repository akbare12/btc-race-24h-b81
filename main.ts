import { runBars } from './vendor/makefun-bars.ts';
// Vol-Scaled True-Anchor Washout Sniper V69 — btc-race-24h-20261130-0200 (trial b81).
// L1 vol-scaled dip, L2 latched anchor arming, L3 trough+rebound trigger, L4 one-chunk-per-bar staged entry/exit, L5 micro-buy insurance.
const KV = 4.1, OFF = 90, TP = 270, SL = 170, CHUNK = 294n * 1000000n, MICRO = 1500000n, SLIP_BUY = 30, SLIP_SELL = 100;
let SYM = '', PS = 5, warm = 0, open0 = 0, seen0 = false;
let hist: number[] = [], rets: number[] = [];
let armed = false, trough = 0, troughBar = -1, shots = 0, coolUntil = 0, trades = 0, peakGain = -1e9;
let pendId = '', pendStage = 0, pendBar = -1, pendAtt = 0, stageFilled = 0;
const sma = (n: number) => { const a = hist.slice(-n); return a.reduce((s, v) => s + v, 0) / a.length; };
const mx = (n: number) => Math.max(...hist.slice(-n));
const vol60 = () => { const a = rets.slice(-120); if (!a.length) return 0; return Math.sqrt(a.reduce((s, v) => s + v * v, 0) / a.length) * Math.sqrt(60); };
function stage(i: number, st: number, att: number) { const id = `c${i}s${st}a${att}`; pendId = id; pendStage = st; pendBar = i; pendAtt = att; return [{ side: 'buy' as const, symbol: SYM, notional_quote_units: CHUNK, max_slippage_bps: SLIP_BUY, client_id: id }]; }
await runBars({
  onHello(s) { SYM = s.hello.symbols[0].symbol; PS = s.symbols.get(SYM)!.price_scale; warm = s.warmupBars; },
  onBatch(s, b) {
    const i = s.seq - warm;
    const bar = b.bars.find((x) => x.symbol === SYM); if (!bar) return [];
    const c = Number(bar.c) / 10 ** PS;
    if (!seen0) { open0 = Number(bar.o) / 10 ** PS; seen0 = true; }
    if (hist.length) { const p = hist[hist.length - 1]; rets.push(Math.abs(c - p) / p * 10000); }
    hist.push(c);
    if (s.warmingUp) return [];
    for (const f of b.fills) {
      if (f.status !== 'filled') continue; trades++;
      if (f.side === 'sell') { armed = false; stageFilled = 0; pendId = ''; coolUntil = i + 120; peakGain = -1e9; }
      else if (f.client_id === pendId) { if (pendStage === 1) { shots++; peakGain = -1e9; } stageFilled = pendStage; pendId = ''; }
    }
    if (i === 1436 && trades === 0 && s.cash >= 2000000n) return [{ side: 'buy' as const, symbol: SYM, notional_quote_units: MICRO, max_slippage_bps: SLIP_BUY, client_id: 'micro1436' }];
    const held = s.positions.get(SYM); const qty = held?.qty ?? 0n;
    if (qty > 0n) {
      const val = s.value(SYM, qty); const gain = Number((val - held!.cost) * 10000n / held!.cost);
      if (gain > peakGain) peakGain = gain;
      if (gain <= -SL || gain >= TP || (peakGain >= 130 && gain <= peakGain - 80)) return [{ side: 'sell' as const, symbol: SYM, qty, max_slippage_bps: SLIP_SELL, client_id: `x${i}` }];
    }
    const anchor = Math.min(open0, sma(360)); const drop = (1 - c / mx(480)) * 10000; const dyn = Math.max(130, KV * vol60());
    if (!armed && i >= 60 && i <= 1350 && shots < 2 && i >= coolUntil && drop >= dyn && c <= anchor * (1 - OFF / 10000)) { armed = true; trough = c; troughBar = i; }
    if (armed && c < trough) { trough = c; troughBar = i; }
    if (armed && shots < 2 && i >= 60 && i <= 1350 && i >= coolUntil) {
      // Trigger needs 8+ bars since trough, +20 bps rebound, r5 > 0 and r30 >= -40 bps; staged entry sends exactly one chunk per bar.
      const reb = (c - trough) / trough * 10000;
      const r5 = hist.length > 5 ? (c - hist[hist.length - 6]) / hist[hist.length - 6] * 10000 : 0;
      const r30 = hist.length > 30 ? (c - hist[hist.length - 31]) / hist[hist.length - 31] * 10000 : 0;
      if (i - troughBar >= 8 && reb >= 20 && r5 > 0 && r30 >= -40 && stageFilled < 3 && s.cash >= CHUNK && pendId === '') return stage(i, stageFilled + 1, 0);
    }
    if (pendId !== '' && i - pendBar >= 1 && i - pendBar <= 10) { const st = pendStage; pendId = ''; return stage(i, st, pendAtt + 1); }
    return [];
  },
});
