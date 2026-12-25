# 經典接龍 (`solitaire`) v001 品質驗收報告（AUDIT_REPORT）

- 驗收日期：2026-12-25
- 版本：`v001`
- 單人紙牌專案例外（已核准）：免除多人 AI 補位、同機傳玩防偷窺遮罩、線上 P2P 與 Mental Poker 加密；改以「固定種子編號局＋每日挑戰連結與 QR 分享競速」作為第 5 道驗收。

## 6 道品質驗收結果

| 關卡 | 腳本 | 結果 | 關鍵數據 |
| --- | --- | --- | --- |
| 靜態與離線驗收 | `node --test tools/verify.mjs` | **PASS** | 16/16 通過；18 語系完整、無重複 ID、零 `location.reload`、零「重做／讓子」、零外部 CDN、`offline.html` 白名單與 MIT License 全文通過 |
| 1. 獨立差分測試 | `node tools/test-differential.mjs` | **PASS** | 200 副牌 × 5 組規則變體（Draw 1/3、Standard/Vegas/Moves、重翻上限），**155,554 項檢查 0 差異** |
| 2. 不變量與視野隔離 | `node tools/test-properties.mjs` | **PASS** | 10/10 經典殘局全數 52 張守恆且 solver 實證可解、25 組保證可解種子驗證、Undo/Forward 對稱、終局鎖定、**210 項 AI/評估公平零偷窺隔離驗證 0 外洩** |
| 3. L1–L6 求解器校準 | `node tools/calibrate-levels.mjs` | **PASS** | Draw 1 (n=60) 勝率單調遞增：L1 45.0% (avgF 31.75) → L2 65.0% → L3 81.7% → L4 86.7% → L5 91.7% → L6 91.7% (avgF 48.70)；Draw 3 (n=40)：L1 2.5% → L5 35.0% / L6 32.5%；**0 非法移動、P95 ≤ 0.43ms** |
| 4. 定向 Mutation 測試 | `node tools/test-mutation.mjs` | **PASS** | 12 個 P0/P1 突變體（花色/點數/空欄K/Foundation/重翻順序/限次/自動翻暗牌/最低分/校驗碼/51張防誤判/暗牌遮罩）：**12/12 KILLED (100%)** |
| 5. 編號局／重放／防竄改 | `node tools/test-record-share.mjs` | **PASS** | 固定種子重現、每日挑戰確定性、`#deal` / `#daily` / `#puzzle` / `#r` 全鏈路同步、惡意參數安全回退、`SOLITAIRE-RECORD v1` 匯出匯入與 FNV-1a 校驗碼竄改／非法步數拒絕全數通過 |
| 6. 無頭 Edge 雙視窗 E2E | `node tools/test-e2e-edge.mjs` | **PASS** | 桌機 `1280×800`（雙欄、0px 溢出）、手機 `390×844`（7 列每列 50px、3 輕分頁切換保留狀態、0px 溢出）、一鍵自動收牌 52/52 通關、QR `<svg>` 184×184 可見、`#ioDialog` 匯入匯出、深連結、`offline.html` (`file://`) 正常渲染、**0 Console Error / Page Error** |

## 待實機人工驗證項目
- iPhone / iPad Safari 與 Android Chrome 加入主畫面、頂端安全區、實際觸控長拖曳整疊明牌手感與系統分享面板。
