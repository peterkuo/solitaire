# Klondike Solitaire

Live web app: **https://peterkuo.github.io/solitaire/**  
Source code: https://github.com/peterkuo/solitaire  
Directory: https://peterkuo.github.io/webApps/

A minimalist, zero-dependency **Klondike Solitaire** web app built for instant play on desktop and mobile—featuring smooth single-click smart moves, full-stack drag and drop, guaranteed winnable deals, daily challenges with QR seed racing, unlimited undo/forward, a fair Lv.1–6 hint engine, 10 classic puzzles, 18 languages, and a portable offline HTML copy.

## Highlights

- **Fluid Dual Controls**: Single-click (tap) any card for an instant smart move, double-click to send directly to its Foundation, or smoothly drag any face-up stack with mouse or touch (`touch-action: none`). When every hidden card is flipped, tap **Auto Complete** to cascade straight to victory.
- **Unlimited Free Undo & Forward**: Step backward all the way to Move 0 or forward again using `↶ Undo │ ↷ Forward`, or click **Replay Deal** to race the exact same deck.
- **Fair Lv.1–6 Hint Engine (`◎ Eval`)**: Strict zero-peeking fair mode masks face-down tableau cards and unseen stock cards. Inspect top-3 recommended moves, estimated win chance, deadlock warnings, and **Play 1 Step**. Toggle optional full-deck solver analysis when you want exact verification.
- **Rules & Variants (`☰ Mode`)**: Switch between **Draw 1** (default) / **Draw 3**, **Winning Deals** (guaranteed solvable) / **Pure Random**, **Standard (Windows)** / **Vegas (virtual points)** / **Moves & Time**, and stock redeal limits. All rules encode directly into shareable `#deal=...&r=...` URLs and records.
- **Daily Challenge, Fixed Deal Race & 10 Puzzles**: Share a deal number, daily challenge link, or pure-SVG QR code so friends play the exact same deck and compare moves and time. Includes 10 solver-verified classic endgame puzzles and tamper-evident `SOLITAIRE-RECORD v1` export/paste-import replay.
- **Responsive Design & Accessibility**: Desktop dual-pane layout (`1280×800`) and full-viewport 7-column mobile layout (`390×844`) with 3 lightweight bottom tabs (`Table / Record / Eval`). Includes 4 calming felt themes, optional 4-color suits, keyboard shortcuts (`Z`, `Y`, `H`, `Space`/`D`, `Ctrl/⌘+S`), and RTL support for Arabic.
- **Cumulative Local Statistics**: Separate win rate, best moves, and best time tracked locally for Draw 1 and Draw 3 (strictly virtual points—no real money or wagering).

## Platforms, Install & Offline Use

- **iPhone / iPad (Safari)**: Tap **Share → Add to Home Screen → Add**.
- **Android (Chrome)**: Open **⋮ → Install** or **Add to Home screen**.
- **Portable Offline HTML**: Press `Ctrl+S` / `⌘S` (or use the download link in `?`) to save a single self-contained `offline.html` with full MIT License and zero network dependencies.
- **Privacy & Analytics**: All game state and statistics live exclusively in your browser. On the public GitHub Pages URL only, a privacy-friendly page view count is sent to GoatCounter (`/solitaire/`) with URL fragments, deal numbers, and user data stripped.

## Development & Verification

```bash
node tools/prepare-preview.mjs
node tools/preview.mjs
node --test tools/verify.mjs
node tools/test-differential.mjs
node tools/test-properties.mjs
node tools/calibrate-levels.mjs
node tools/test-mutation.mjs
node tools/test-record-share.mjs
node tools/test-e2e-edge.mjs
```

## Author & License

I write under the pen name **TaiOne**, which sounds like Taiwan. If these little tools make your day a bit easier, I hope they’ll bring Taiwan a little closer to your heart.

Released under the [MIT License](LICENSE) — Copyright (c) 2026 TaiOne.
