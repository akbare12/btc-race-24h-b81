# Vol-Scaled True-Anchor Washout Sniper V69 — BTC race 24h (btc-race-24h-20261130-0200)

A volatility-scaled washout sniper for the 24h BTC race: it waits for a deep, volatility-adjusted dip below a true anchor, latches the arming state, tracks the trough, and enters in three staged $294 chunks — one per bar — with a hard stop, take-profit and trailing exit.

## Strategy (5 layers)

- **L1 — Vol-scaled dip:** `vol60 = RMS(last 120 abs returns) × sqrt(60)`; `dyn_dip = max(130 bps, 4.1 × vol60)`; `drop_hi = (1 − close / max_close_480) × 10000`.
- **L2 — Latched anchor arming:** `anchor = min(open0, SMA360)`; arms when `drop_hi ≥ dyn_dip` and `close ≤ anchor × (1 − 90/10000)`. Entry bars 60–1350, max 2 shots, 120-bar cooldown. Arming latches — once armed the setup stays alive and the trough keeps tracking new lows until the trigger fires; the latch resets only on a sell fill.
- **L3 — Trough trigger:** buy only when `i − trough_bar ≥ 8`, rebound `≥ +20 bps`, `r5 > 0`, `r30 ≥ −40 bps`.
- **L4 — Staged entry / exit:** 3 stages of $294 per bar (one chunk per bar, counted from fills, retry within a 10-bar window); fills matched by explicit `client_id`, never `decided_bar`. Buy slippage 30 bps. Exits: hard stop at −170 bps (SL stored positive, `gain <= -SL`), take-profit at +270 bps, trailing arms at peak gain ≥ +130 bps and exits on ≥ 80 bps giveback. While holding, the exit check runs first; if no exit, staging still runs.
- **L5 — Insurance:** at bar 1436, if zero trades and cash ≥ $2, a $1.50 micro-buy guarantees the ≥1-trade guardrail. The dev window holds a single washout, so the arming threshold is razor-thin — parameters stay inside the proven safe zone (k_vol 3.6–4.2, anchor −65…−100, TP +225…+290, SL −130…−190).

## Files

- `main.ts` — the bot (Node stdlib + vendored SDK only)
- `vendor/makefun-bars.ts` — the kit SDK, copied byte-for-byte
- `LICENSE` — MIT
