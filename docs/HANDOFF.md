# 經典接龍 (`solitaire`) 專案交接

## 目標與使用情境
- 撲克牌類家族第 5 款作品，提供極致流暢的 Klondike Solitaire 單人紙牌：單擊智慧移動、雙擊收上收牌堆、Pointer 拖曳整疊明牌、一鍵自動收牌、無限悔步前進、公平視野 Lv.1–6 智慧提示與可選求解器分析、變體規則全鏈路同步、每日挑戰＋固定編號局 QR 分享競速、10 題求解器驗證經典殘局題庫、牌譜匯出／貼上還原、18 語系與純離線 `offline.html`。

## 使用者已確認的偏好、專案例外及原因
- **單人紙牌專案例外（撲克總控窗口核准）**：免除「多人 AI 補位、同機傳玩防偷窺、線上 P2P 與 Mental Poker 加密」；改以「固定種子編號局＋每日挑戰連結與 QR 分享競速（同副牌比步數與時間）」落實社交互動與分享核心。
- 授權範圍：使用者已授權全自動完成十款撲克家族並直接發布至 `peterkuo/solitaire` 與 GitHub Pages，同步更新公開清單 `webApps`。

## 檔案分工、資料保存、版本與快取機制
- 共用沿用母版 `big-two`：`poker-cards.js`（標準牌 ID、純 SVG 大角標與四色花色）、`qr.js`（`QrEncode`）。
- 遊戲核心與 UI：`solitaire-core.js`、`solitaire-ai.js`、`app.js`、`locales.js`、`style.css`、`index.html`。
- 基礎設施：`version.js`（`v002`）、`sw.js`（瀏覽器／主畫面雙快取＋R037 `from=webApps`）、`site.js`（GoatCounter `/solitaire/`）、`download.js`（`Ctrl+S`/`⌘S`）、`versions.js`（按需載入歷史版本）、`offline.html`。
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
- 本機提交狀態：`main` 分支，HEAD `704a154`（`v001` 首版，工作區乾淨，全部 16 項靜態檢查與 6 道品質驗收 PASS，詳見 `AUDIT_REPORT.md`）。
- 預計儲存庫：`https://github.com/peterkuo/solitaire`（`main` 分支，Pages 根目錄）
- 預計正式網址：`https://peterkuo.github.io/solitaire/`
- **目前阻礙（待冷卻後補跑 GH 發布）**：
  1. GitHub 帳號短時間連續建倉觸發 secondary rate limit（GraphQL `createRepository` 與 REST `POST user/repos` 回 HTTP 403，Request ID `3286:B331F:1392DE:1F85C2:6B2DEFAD`，2026-12-25 04:23:09 UTC），暫時無法建立 `peterkuo/solitaire` 儲存庫、推送 `main`、啟用 Pages 與同步公開清單 `webApps`。
  2. `@catalog` 鎖目前由 `node 39668` 持有且本機 4417 清單服務無法連線，故本機 `catalog.local` 尚待補登與刷新。

## 冷卻後一鍵補發布指令
```powershell
cd C:\projects\webApp\solitaire
gh repo create peterkuo/solitaire --public --description "Klondike Solitaire — minimalist classic solitaire with winning deals, daily QR seed race, fair Lv.1–6 hint engine, 10 puzzles, 18 languages, and offline HTML (desktop & mobile)." --homepage "https://peterkuo.github.io/solitaire/" --source=. --remote=origin --push
gh api -X POST repos/peterkuo/solitaire/pages -f "source[branch]=main" -f "source[path]=/"
# 待 Pages 上線確認後，同時取得 solitaire,webApps 鎖執行：
# node tools/publish.mjs
cd C:\projects\webApp\webapp-kit
node tools/catalog.mjs --add solitaire "經典接龍"
node tools/catalog.mjs --refresh
```

## 已知限制與下一步
- 待 GitHub 建倉速率限制解除後完成建倉、推送、Pages 啟用與 `webApps` / Local 清單同步。
- 待實機人工驗證：iPhone / Android 實體機 Safari／Chrome 加入主畫面、頂端安全區、雙指／單指長時間拖曳手感。
- 下一步：發布驗收完成後，同步回報給撲克總控窗口，繼續家族第 6 款作品。

## 七點式靜態 QA 審查與 1,000 局壓測驗收（2026-12-26）
- 新增 `tools/state-test.mjs`（引用 `../../webapp-kit/tools/shared-invariants.mjs`）：以固定 Seed 執行 1,000 局壓測（涵蓋 6 種規則變體、10 題經典殘局、10% 重複 `reqId` 冪等、10% 舊 `seq` 丟棄、5% 重連 `controllerEpoch` 切換、每 5 步 JSON 序列化往返與 `getVisibleState` 資訊隔離、52 張牌張守恆、牌譜往返與每 100 局記憶體穩定）。
- 最小局部 Diff 修復（共 7 項）：
  1. `solitaire-core.js`：`getVisibleState` 遮蔽 `seed: 0` 與非殘局 `dealNumber: 0`（防側通道種子洩漏）。
  2. `solitaire-ai.js`：`analyzePosition` 移除將真實 `state.seed` 傳給 `rankMoves` 的側通道參數。
  3. `solitaire-core.js`：`isLegalMove`（`w2f`/`t2f`）與 `verifyConservation` 補齊 `Number.isInteger` 整數防線。
  4. `solitaire-core.js`：`exportRecord` / `importRecord` 對 `elapsed` 補齊 `Number.isFinite` 防護（攔截 `1e999` / `Infinity`）。
  5. `app.js`：`replayCurrentDeal` 同步重置 `countedStartedKey = null`；`boot()` 還原與 `ioImportBtn` 匯入同步對齊 `countedStartedKey` / `countedWonKey`（防重玩勝率 > 100%）。
  6. `app.js`：新增集中式 `clearDrag()` / `cleanup()`（於開新局、重玩、悔棋、前進、跳步、匯入、`blur`、`pagehide` 清理拖曳幽靈與計時器），`jumpToStep` 終局補呼叫 `stopTimer()`，`startAutoComplete` 補檢 `commitMove` 回傳值防無限空轉。
  7. `app.js`：`lastClickInfo.key` 納入首張 `cardId`，防止同格換牌誤判雙擊。
- 驗收結果（全部 0 error）：
  - `node tools/state-test.mjs`：`PASS: [solitaire] 1000 games, 0 errors`
  - `node tools/offline.mjs`：已重建 `offline.html`
  - `node --test tools/verify.mjs`：16/16 pass
  - `node C:\projects\webApp\webapp-kit\tools\stability-lint.mjs C:\projects\webApp\solitaire`：`0 error(s), 0 warn(s)`
  - `node tools/test-properties.mjs`：PASS（210 zero-peek isolation checks OK）
  - `node tools/test-mutation.mjs`：12/12 KILLED (100%)
  - `node tools/test-record-share.mjs`：PASS
  - `node tools/calibrate-levels.mjs`：PASS
  - `node tools/test-differential.mjs`：200 deals × 5 rule sets, 155554 checks, 0 mismatches
  - `node tools/test-e2e-edge.mjs`：PASS（desktop/mobile 0px overflow, auto-complete 52/52, offline file:// OK, errors=0）
- `[KNOWN_BUGS_CANDIDATE]` [重玩統計與自動步進空轉] 重玩／匯入牌局只清終局計數鎖（`countedWonKey`）未同步重設開局計數鎖（`countedStartedKey`）會讓勝率超過 100%，且自動收牌／代打 `setTimeout` 迴圈未檢查動作回傳值會在失敗時無限空轉 -> 開局／終局計數旗標必於狀態重置／匯入時成對同步，所有自動步進計時器必於 commit 失敗時立即中止。

## `v002` 產品評審修繕（2026-12-26，依 `docs/REVIEW.md` Top 3 與關鍵 Bug）
- **UI 減法與手機單列頂欄**：
  - 將 `#levelSelect` 移入 `.panel-eval`（◎ 評估面板內），將 `#language` 移入 `#helpDialog` 頂端偏好區，並移除 `#modeDialog` 重複的外觀設定（`#feltSelect`、`#fourColorToggle`），統一由 `？` 管理語言與外觀。
  - 手機 `<= 959px` 頂欄維持單列不換行（高度 ≤ 58px、圖示熱區 44×44px），桌機隱藏重複的 `.table-bottom-bar` 按鈕（僅於 `Auto Complete` 出現時顯示），手機 `.table-bottom-bar` 補齊 `#tableRedoBtn`（`↷ 前進`）且 44px 觸控高度；移除 `#autoCompleteBtn` 靜態與 18 語系 `✨` 前綴。
  - `#evalBody` 未啟用時顯示一鍵「啟用 ◎ 評估」按鈕，手機切進 `#tabEval` 時自動啟用評估。
- **防呆與邏輯修補**：
  - 開新局防誤觸還原（R099）：進行中牌局（`moves > 0 && !won`）按新局或切換規則套用時，於 Top-Layer Toast（R098）提供 5.5 秒「還原上一局」按鈕，可無損救回整局步數與計時。
  - 補齊 `markGameWonIfNeeded()` 保底呼叫 `markGameStartedIfNeeded()` 與 `renderStats()` 勝率上限 100% 防護；`undoMove()`、`forwardMove()`、`jumpToStep()` 補齊計時器恢復與即時存檔。
  - 移除 `bindCardPointer` 雙擊競態並加入 180ms 連點保護，避免快速連點誤觸剛翻開的新牌。
  - `canAutoComplete()` 與 `getNextAutoCompleteMove()` 擴充支援 Draw 3 全明牌安全循環收牌（含狀態集合防無窮迴圈）。
- **傳播與耐玩度**：
  - `WINNING_SEEDS_D1` 擴充至 300 副、`WINNING_SEEDS_D3` 擴充至 200 副（皆經 AI 求解實測可解）。
  - `buildShareHash` / `parseShareHash` 支援挑戰目標參數（`&bm=<步數>&bt=<秒數>`），開局顯示 `#challengeBadge` 目標徽章，破關比較是否超越目標；`#shareDialog` 新增 `#shareCopyChallengeBtn`（一鍵複製戰報文字）。
  - 補齊 18 語系新鍵值並重建離線單檔 `offline.html`。
- **測試與驗收（全部 PASS）**：
  - `node --test tools/verify.mjs`：16/16 pass
  - `node tools/test-record-share.mjs`：PASS（含 `bm/bt` 挑戰基準、300/200 種子池與 Draw 3 自動收牌）
  - `node tools/test-properties.mjs`：PASS（210 zero-peek isolation checks OK）
  - `node tools/state-test.mjs`：PASS（1000 games, 0 errors）
  - `node tools/test-e2e-edge.mjs`：PASS（desktop/mobile 0px overflow、單列頂欄、新局 Toast 還原、自動收牌 52/52、offline file:// OK、errors=0）
  - `node C:\projects\webApp\webapp-kit\tools\stability-lint.mjs solitaire`：0 error(s), 0 warn(s)
  - `node C:\projects\webApp\webapp-kit\tools\stability-smoke.mjs solitaire`：5/5 gates PASS

## UI / 版面新規範對齊（2026-12-27，對齊最新 `POKER-GAME-SPEC.md`）
- **桌機 `>= 960px` 左側 100% 全滿屏大牌桌**（`style.css`）：採 CSS Grid ＋ `.workspace { display: contents }`，將 `.topbar`（標題、模式徽章、版號署名、分享、`?`）收進右側欄（`308px–344px`）最上方，左側牌桌從頂到底 100% 滿屏（`1280×800` 下占寬 `71.3%`），並移除 `.pile-slot` 過緊高度上限（桌機放寬至 `clamp(128px, 23dvh, 210px)`、欄寬 `120px` 與下方 tableau 欄對齊），桌機／手機 `0px` 水平溢出。
- **座位方位標示**：本專案為單人經典接龍，依規範略過多人家別／方位標示。
- **疊牌與空槽零遮擋（Pointer-Events Isolation）＋ 座標 Hit-Test**（`style.css`、`tools/test-e2e-edge.mjs`）：`.waste-slot`、`.waste-fan`、`.foundation-slot`、`.tableau-col` 外層與空槽均設 `pointer-events: none`（空槽同步 `z-index: 0`），僅實際存在之可見牌按鈕（`.stock-slot`、`.waste-card.top-card`、`.foundation-slot .kcard-btn`、`.tcard.face-up`）設 `pointer-events: auto`；E2E 以 `document.elementFromPoint` 驗證各欄上層明牌與 waste 頂牌上下半部皆正確命中。
- **消滅偽按鈕 ＋ 結算彈窗 `×` 關閉鍵**（`index.html`、`style.css`、`app.js`）：
  - `#evalStatusTag` 由 `<span>` 改為真正可點擊切換的 `<button type="button" aria-pressed="...">`，點擊同步切換評估開關並更新文字與 UI。
  - `#roundResult` 結算覆蓋彈窗新增低調 `#resultCloseBtn`（`×` 關閉鍵，隨 18 語系 `close` 更新 `aria-label`/`title`，並以 `resultDismissed` 防止重繪彈回），方便先檢視最終牌面再決定重玩；提高遮罩 `z-index: 30`。
- **順手修復既有 Bug**（`app.js`）：移除 `replayCurrentDeal()` 內未定義 `o.benchmark` 導致的 `ReferenceError`，並刪除重複宣告的 `restoreAbandonedGame()` / `startNewGameWithUndo()`。
- **驗證結果（全 PASS）**：
  - `node tools/offline.mjs`：已重建 `offline.html`
  - `node --test tools/verify.mjs`：16/16 pass
  - `node C:\projects\webApp\webapp-kit\tools\stability-lint.mjs C:\projects\webApp\solitaire`：0 error(s), 0 warn(s)
  - `node tools/test-e2e-edge.mjs`：`PASS e2e-edge: desktop(1280x800)=0px (fullH=true, wRatio=0.713, card=120px), hitTest=OK, evalPill=BUTTON, resultClose=OK, mobile(390x844)=0px (7cols=50px, 3tabs), auto-complete=52/52, qr-svg=184x184, undo/fwd/io/deeplink=OK, offline-file=OK, errors=0`
