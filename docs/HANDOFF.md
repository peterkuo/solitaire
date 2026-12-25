# 經典接龍 (`solitaire`) 專案交接

## 目標與使用情境
- 撲克牌類家族第 5 款作品，提供極致流暢的 Klondike Solitaire 單人紙牌：單擊智慧移動、雙擊收上收牌堆、Pointer 拖曳整疊明牌、一鍵自動收牌、無限悔步前進、公平視野 Lv.1–6 智慧提示與可選求解器分析、變體規則全鏈路同步、每日挑戰＋固定編號局 QR 分享競速、10 題求解器驗證經典殘局題庫、牌譜匯出／貼上還原、18 語系與純離線 `offline.html`。

## 使用者已確認的偏好、專案例外及原因
- **單人紙牌專案例外（撲克總控窗口核准）**：免除「多人 AI 補位、同機傳玩防偷窺、線上 P2P 與 Mental Poker 加密」；改以「固定種子編號局＋每日挑戰連結與 QR 分享競速（同副牌比步數與時間）」落實社交互動與分享核心。
- 授權範圍：使用者已授權全自動完成十款撲克家族並直接發布至 `peterkuo/solitaire` 與 GitHub Pages，同步更新公開清單 `webApps`。

## 檔案分工、資料保存、版本與快取機制
- 共用沿用母版 `big-two`：`poker-cards.js`（標準牌 ID、純 SVG 大角標與四色花色）、`qr.js`（`QrEncode`）。
- 遊戲核心與 UI：`solitaire-core.js`、`solitaire-ai.js`、`app.js`、`locales.js`、`style.css`、`index.html`。
- 基礎設施：`version.js`（`v001`）、`sw.js`（瀏覽器／主畫面雙快取＋R037 `from=webApps`）、`site.js`（GoatCounter `/solitaire/`）、`download.js`（`Ctrl+S`/`⌘S`）、`versions.js`（按需載入歷史版本）、`offline.html`。
- 資料保存：`localStorage` key `solitaire:state:v1`（`schemaVersion: 1`，`try/catch` 安全包裝，Draw 1 / Draw 3 累計戰績分離保存，支援中斷恢復）。

## 單檔離線版產生與驗收、授權和素材來源
- `node tools/offline.mjs` 產生純離線單檔 `offline.html`，內含完整 MIT License 全文、18 語系與純 SVG 牌面，零外部資源依賴。
- 所有圖示（`tools/gen-icons.mjs`）、SVG 牌面、QR 編碼器、求解器與 AI 均為自製 MIT License（Copyright (c) 2026 TaiOne）。

## 本機預覽、測試、建置及發布指令
```powershell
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

## GitHub 儲存庫、分支、Pages 來源、正式網址
- 儲存庫：`https://github.com/peterkuo/solitaire`（`main` 分支，Pages 根目錄）
- 正式網址：`https://peterkuo.github.io/solitaire/`

## 已知限制與下一步
- 待實機人工驗證：iPhone / Android 實體機 Safari／Chrome 加入主畫面、頂端安全區、雙指／單指長時間拖曳手感。
- 下一步：發布驗收完成後，同步回報給撲克總控窗口，繼續家族第 6 款作品。
