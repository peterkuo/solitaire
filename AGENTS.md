# Klondike Solitaire (`solitaire`) 專案規範

- 本專案為撲克牌類家族第 5 款作品（單人經典接龍），遵守 [webApp 工作區規範](../AGENTS.md)、[webapp-kit 共用規範](../webapp-kit/AGENTS.md)、[撲克牌類遊戲共通規範](../webapp-kit/docs/POKER-GAME-SPEC.md) 與 [撲克牌類共享知識庫](../webapp-kit/docs/KNOWLEDGE-POKER.md)。
- **已核准之單人紙牌專案例外**：
  - 本質為單人紙牌，免除「多人 AI 補位、同機傳玩防偷窺遮罩、線上 P2P 與 Mental Poker 加密」。
  - 改以「固定種子編號局＋每日挑戰連結與 QR 分享競速（同副牌比步數與時間）」落實分享與社交互動。
- 靜態檢查與憲法底線：
  - 禁用 `location.reload`（連註解內亦禁用），逃生出口改用 `location.replace(location.href)`。
  - 統一使用 `↶ 悔棋 │ ↷ 前進`（禁用「重做」）、禁用「讓子」。
  - 動態屬性設定使用 `setAttribute('href', ...)`，變數名避開 `src` / `href`。
  - 嚴禁外部 CDN、圖片、字體；`offline.html` 僅保留 R042 `moreAppsLink` 單一白名單外連（僅點擊開啟）。
  - AI 公平模式絕不偷窺未翻開暗牌或未看過牌庫（僅透過 `Core.getVisibleState`）。
- 開發與發布指令：
  - `node tools/offline.mjs`、`node --test tools/verify.mjs`、`node tools/test-differential.mjs`、`node tools/test-properties.mjs`、`node tools/calibrate-levels.mjs`、`node tools/test-mutation.mjs`、`node tools/test-record-share.mjs`、`node tools/test-e2e-edge.mjs`。
