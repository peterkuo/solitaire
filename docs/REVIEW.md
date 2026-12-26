# 產品評審團審查意見：`solitaire`

> 修繕進度：已於 v002 完成 Top 3 與關鍵 Bug 修繕
> 審閱日期：2026-12-26｜審閱模式：多觀點產品評審團（唯讀審閱，未修改任何程式碼）
> 綜合評分：**77 / 100**（🟡 75-89 堪用待打磨）｜美學 82 · 介面合理性 76 · 極簡 70 · 傳播 73 · 護城河 81
> 一句總評：核心引擎與離線工程是 90 分級精品，但頂欄塞滿低頻下拉選單、按鈕跨區重複加上重玩勝率破百與雙擊誤觸小坑，讓主頁體感掉回 70 幾分。

---

## 1. 一句總評與五維短評

**一句總評**：核心引擎與離線工程是 90 分級的硬底子精品，但介面塞進了太多重複控件與工程師選項（45 顆按鈕、8 個下拉選單），讓原本該「打開就靜心打牌」的經典接龍在手機與桌機都顯得躁動且偶有手感暗坑。

| 維度 | 分數 | 一句短評 |
| --- | :---: | --- |
| 🎨 美學與視覺氣質 | 82 | 暖米白＋松綠絨布與純 SVG 幾何牌面極具無印日用品質感，但手機頂欄兩行擠壓與 `#autoCompleteBtn` 靜態預設 `✨` 拖累了純淨度。 |
| 🖐️ 互動／介面合理性 | 76 | 拖曳與自適應欄高很滑順，但開新局零防呆、雙擊會誤觸翻開的新牌、手機缺前進鍵，且重玩同一副牌會把勝率灌破 100%。 |
| ✂️ 80/20 極簡克制 | 70 | 首屏 1 秒開玩很好，卻把 AI 等級與語系永遠釘在頂欄，外觀選單跨彈窗重複出現、Undo／New 左右各擺一組。 |
| 🚀 病毒傳播與分享 | 73 | QR 與 `#deal=` 深連結很穩，但分享連結沒帶上「挑戰者的步數與時間」基準靶，也沒有一鍵複製成績戰報，競速動力少了一半。 |
| 🛡️ 差異化護城河 | 81 | 零偷窺公平 AI、10 題守恆殘局與防竄改牌譜規格極強，可惜「保證可解池」僅 D1 60 副／D3 40 副，且好料全被埋在次要分頁的小按鈕裡。 |

---

## 2. 七問直擊

### Q1. 賣點是什麼？（誰在什麼情境下最受益？）
- **核心定位**：零廣告、零追蹤、純離線可帶走的「硬核公平版」經典接龍——特別適合**想在通勤或摸魚時打一局「保證真洗牌且確定有解」的接龍、偶爾用「絕不偷窺暗牌的提示引擎」學走法，或掃 QR 與親友同副牌比步數與秒數**的玩家。
- **現況盲點**：首次打開主畫面只看到 `Klondike Solitaire`、`Deal #1008` 與右上角 `Lv.6` 下拉選單，外觀與一般免費接龍無異；最能體現差異化的**「每日挑戰 (`#dailyBtn`)」與「10 題經典殘局 (`#puzzleBtn`)」反而縮在右側／第二分頁「紀錄」面板裡兩顆 `28px` 的 `.mini-btn` 上**，導致新玩家第一眼感受不到它比別人強在哪。

### Q2. 功能有達到宣稱嗎？（功能核實）
逐條比對 `README.md`、`docs/HANDOFF.md` 與實際 JS（`app.js` / `solitaire-core.js` / `solitaire-ai.js`），核心功能幾乎皆為真材實料，但抓出 **5 個具體落差與邏輯漏洞**：

1. **Draw 3 模式下「一鍵自動收牌 (`Auto Complete`)」幾乎失效**：
   - `README.md` 宣稱「當所有暗牌翻開後，點 Auto Complete 即可一路收牌過關」。
   - 實測 `solitaire-core.js` 的 `canAutoComplete()` 與 `getNextAutoCompleteMove()` 都寫死 `sim.rules.drawCount === 1 && isLegalMove(sim, { type: 'draw' })`：只要是 **Draw 3 模式且牌庫 (`stock`) 還有牌**，即使全場已全明牌且可輕鬆輪抽收完，按鈕依然維持隱藏（`hidden = true`），不會觸發。
2. **「重玩本局 (`replayCurrentDeal`)」導致累計勝率可突破 100%**：
   - `app.js` 的 `markGameStartedIfNeeded()` 靠比對 `countedStartedKey` 決定何時將 `stats[bucket].played += 1`；但 `replayCurrentDeal()` 只重置了 `countedWonKey = null`，**忘了重置 `countedStartedKey = null`**。若玩家贏下一局（`wins=1, played=1`），按下勝利畫面或紀錄區的 `Replay Deal` 再贏一次，會只加 `wins` 不加 `played`（`wins=2, played=1`，畫面直接顯示勝率 `200%`）。
3. **「單擊智慧移動＋雙擊收 Foundation」的點擊衝突**：
   - `app.js` 的 `bindCardPointer` 在第一次 `pointerup` 就會**同步呼叫 `commitMove` 並重建 DOM (`replaceChildren`)**，且 `Core.getBestSmartMove()` 本身就永遠優先送牌進 Foundation (`w2f` / `t2f`)。結果就是：雙擊功能實務上極難被觸發；更嚴重的是，如果玩家依習慣在 380ms 內快速雙擊一張「原本下面壓著另一張可移動明牌／剛翻開的牌」的牌，第一下把牌移走重繪後，**第二下會誤點到剛露出來的新牌並觸發第二次非預期移動**。
4. **勝利後按 `↶ 悔棋` 或點紀錄跳步，計時器會永久停錶**：
   - 勝利時 `markGameWonIfNeeded()` 會呼叫 `stopTimer()`；但 `undoMove()` 與 `jumpToStep()` 並沒有重新呼叫 `ensureTimerStarted()`（且 `jumpToStep()` 也沒呼叫 `savePreferencesAndSession()`），從勝利畫面悔棋退回繼續打時，計時器會停住直到下次走新步才恢復；跳步後重整頁面則會回到跳步前的進度。
5. **「保證可解牌局池」規模偏小**：
   - `solitaire-core.js` 的 `WINNING_SEEDS_D1` 僅收錄 **60 副**、`WINNING_SEEDS_D3` 僅收錄 **40 副**（連 `getDailySeed()` 也是從這 60／40 副取餘數）。雖確實每副皆自然洗牌且求解器證實可解，但常玩的用戶不到一兩週就會重複抽到同一副牌（Draw 3 尤其明顯），且沒有任何「已破關」標記區分。

### Q3. 操作方式、任務流程與介面配置合理且最佳化了嗎？
- **端到端主流程（「打開 → 拖／點玩牌 → 悔棋／提示 → 通關 → 分享／下一局」）體檢**：
  1. **打開即玩（優）**：1 秒直入 `Deal #1008`，且 `localStorage` 自動接續未完牌局，`Ctrl+S / ⌘S` 也可直接存 `offline.html`。
  2. **玩牌與悔棋（中）**：Pointer Capture 拖曳整疊明牌很跟手；但**開新局 (`#tableNewBtn` / `#newRoundBtn`) 零確認且無法 Undo**——一按下去 `history` 直接被覆寫，打了 80 步的殘局瞬間無法挽回。
  3. **手機端單手與切換斷鏈（扣分）**：
     - 手機「牌桌」頁籤底部的 `.table-bottom-bar` 只有 `↶ 悔棋 / 提示 / ↺ 開新局`，**缺少 `↷ 前進`**：手滑點了悔棋想看回來，得切換去底部第二個「紀錄」分頁才按得到 `#redoBtn`。
     - 手機切換到第三個「評估 (`#tabEval`)」分頁時，因 `evalEnabled` 預設為 `false`，`#evalBody` 只顯示靜態提示「請啟用 ◎ 評估」，**面板內卻沒有一鍵開啟按鈕**，用戶得抬頭去上方的 `.side-toolbar` 找 `#evalToggleBtn`。
     - 手機 `.topbar` 因塞入 `#levelSelect` 與 `#language` 被迫折成兩列（`flex-wrap: wrap`），直接吃掉頂部垂直空間，讓 7 列紙牌與最常點擊的左上角 `#stockPile`（單手右手拇指最遠角）上方壓縮感更重。
  4. **桌機版控件重複且互相打架（扣分）**：
     - 桌機同時顯示左側 `.table-bottom-bar`（`#tableUndoBtn`、`#tableHintBtn`、`#tableNewBtn`）與右側 `.side-toolbar`（`#undoBtn`、`#redoBtn`、`#evalToggleBtn`、`#newRoundBtn`、`#modeBtn`），**左右兩邊同時各擺一顆 Undo 和一顆 New**，視覺焦點分散，缺乏單一明確主按鈕。

### Q4. KISS 了嗎？最簡了嗎？（5 秒直覺度與 80/20 克制）
尚未完全達標，主因是**「低頻設定外洩」與「跨區複製貼上式控件」**：
- **應收進「？」（或「☰ 模式」）的低頻控件**：
  1. `#levelSelect`（AI 提示等級 Lv.1–6）：單人接龍玩家 99% 的時間只需要最強最準的預設（Lv.6），把「提示引擎等級」常駐在全站最高優先級的 `.topbar` 屬於典型工程師思維外洩，應移入「◎ 評估」面板內或「？」設定。
  2. `#language`（18 語系下拉選單）：預設已是自動偵測，調一次就不會再動，卻在手機佔據整個第二列頂欄；應收進「？」彈窗頂端（或桌機留精簡圖示、手機收進「？」）。
- **重複冗余的 DOM（45 按鈕＋8 下拉選單的真相）**：
  - 外觀設定（`#feltSelect` 四色絨布 + `#fourColorToggle` 四色花色）在 `#modeDialog` 和 `#helpDialog` **完整重複出現兩次**。
  - `Hint` 出現在 3 處（`#tableHintBtn`、`#puzzleHintBtn`、`#evalBody` 內按鈕）；`Undo` 與 `New` 在桌機同時出現 2 處；`Daily` 在 `#dailyBtn` 和 `#modeDailyBtn` 出現 2 處。
- **工程師腔與小瑕疵**：
  - `index.html` 的 `#autoCompleteBtn` 靜態預設文字仍有 `✨ Auto Complete`（雖載入後會被語系替換，仍建議移除靜態 emoji）。
  - `#modeDialog` 中的「模式 / 規則 / 跳轉局號 / 外觀」混在一起，其實「跳轉局號」與「每日挑戰」更接近「選局」，而外觀完全屬於「？」偏好設定。

### Q5. 有更好的做法嗎？（跳脫現狀的結構升級）
1. **頂欄瘦身為真・單列＋釋放手機牌桌高度**：
   - 把 `#levelSelect` 移入 `◎ 評估` 面板（或簡化為預設最強、僅評估內可調），把 `#language` 與外觀設定統一收進 `？`（從 `#modeDialog` 移除重複的 `#feltSelect`／`#fourColorToggle`），讓手機 `.topbar` 回到單列（標題＋局號＋分享＋`？`），立刻幫 7 列牌桌多爭取 **~42px 縱向呼吸空間**。
2. **「撤銷開新局」取代阻斷式確認框（無痛防手殘）**：
   - 不必彈 `confirm()` 煩人，只要在按下 `↺ 開新局` 且當前 `moves > 0 && !won` 時，把舊局暫存為 `lastAbandonedGame`，並在底部 Toast 顯示 `已開啟新局｜還原上一局`（4 秒可點回），零摩擦又 100% 防止誤觸毀局。
3. **「挑戰目標靶」式病毒分享（讓同副牌競速真正成立）**：
   - 修改 `buildShareHash()` 在已破關或分享戰績時帶入基準成績（例如 `#deal=1008&r=d1.w.s.u&bm=92&bt=108`），朋友點開連結後，`.table-meta-bar` 上方或標題徽章旁顯示「目標：92 步 · 1:48」，通關時立刻比較快了幾步／幾秒；並在 `#shareDialog` 補上一鍵「複製戰報貼文」按鈕，才是完整的社群閉環。

---

## 3. 六大評審犀利點評

- **🎨 美學與視覺總監**：牌面 SVG 大角標與松綠／亞麻絨布搭配非常耐看，數字也嚴格等寬不跳動；但手機 `.topbar` 折成兩行塞下拉選單毀掉了原本的無印留白感，請把靜態 HTML 裡的 `✨` 也拿掉。
- **🖐️ 互動／流程與介面合理性審查員**：我給操作打高分直到發現「重玩本局 (`replayCurrentDeal`) 勝率會變 200%」以及「快速連點兩下牌會誤觸剛翻出來的下一張牌」——這兩顆都是真實手感和邏輯地雷，另外手機牌桌底部一定要補回 `↷ 前進`。
- **✂️ 80/20 減法極簡師**：45 顆按鈕、8 個 `<select>`、兩套重複的外觀選單、兩組同時出現的 Undo／New……這根本是把開發測試面板直接端上主桌。把 `#levelSelect` 和 `#language` 拔離頂欄、桌機隱藏重複的 `.table-bottom-bar`（只留會自動出現的 Auto Complete），畫面會立刻高級三個檔次。
- **🚀 病毒傳播與分享顧問**：你們明明在 `README.md` 寫著「share QR code to compare moves and time」，結果點開分享連結裡面**完全沒有分享者的步數與時間**，叫朋友用通靈比嗎？把「目標步數／秒數」寫進 URL hash、把每日挑戰和經典殘局拉到更顯眼的位置，傳播力才會從工具變成話題。
- **😈 魔鬼代言人**：號稱「Winning Deals 保證可解發牌」，結果抽來抽去只有 Draw 1 60 副、Draw 3 40 副，每日挑戰兩個月就輪迴一次，老手很快會背出牌序；而且 Draw 3 模式只要牌庫還有牌就拒絕一鍵自動收牌，這會讓用戶懷疑「自動收牌壞掉了」。
- **🎯 領域／目標族群專家**：單人紙牌核心客群很吃「心流不被打斷」與「戰績真實感」。零偷窺的公平評估與 10 題經典殘局對進階玩家非常有誠意（`pz5` 退回 Foundation 搭橋這類題很內行），但把 `New` 放得這麼近卻零還原保護，對習慣單手滑手機的長輩或通勤族非常危險。

> **評審團觀點衝突提醒**：**✂️ 極簡師**主張把 `#levelSelect` 與次要入口全部收進「？」；但 **🚀 傳播顧問** 與 **🎯 領域專家** 反對把「每日挑戰」和「10 題殘局」收太深——共識折衷方案是：**頂欄拔掉工程與系統級下拉選單（AI 等級、語系），同時把「每日挑戰／殘局」作為顯性入口留在右側欄最上方或模式選單第一排，做到「系統設定極簡、特色玩法顯眼」**。

---

## 4. 🏆 Top 3 最該改的高槓桿升級建議

1. **【P0 減法＋結構】頂欄大瘦身＆移除桌機重複按鈕（投入極小 × 視覺／手機高度爽度極高）**
   - **改哪裡**：`index.html` 的 `.topbar`（`.top-controls`）與 `.table-bottom-bar`、`#helpDialog`。
   - **怎麼改**：
     - 將 `#levelSelect` 移入 `.panel-eval`（「◎ 評估」卡片內），將 `#language` 移入 `#helpDialog` 頂端（或桌機精簡保留、手機固定收進 `？`），使手機 `.topbar` 維持單列不換行，為 7 列牌桌騰出 ~42px 高度。
     - 桌機寬螢幕下隱藏重複的 `#tableUndoBtn`、`#tableHintBtn`、`#tableNewBtn`（`.table-bottom-bar` 僅在 `#autoCompleteBtn` 亮起時顯示，或僅於 `<= 959px` 顯示），並在手機 `.table-bottom-bar` 補上 `↷ 前進` 按鈕。
     - 刪除 `#modeDialog` 內重複的外觀區塊（`#feltSelect`、`#fourColorToggle`），統一由 `？` 管理外觀。

2. **【P0 止血修 Bug】開新局防手殘還原、修正重玩勝率破百與雙擊誤觸（投入小 × 體驗救命級）**
   - **改哪裡**：`app.js`（`startNewGame`、`replayCurrentDeal`、`undoMove`、`jumpToStep`、`bindCardPointer`）。
   - **怎麼改**：
     - 按 `#newRoundBtn` / `#tableNewBtn` 且 `moves > 0 && !won` 時，暫存前一局快照並在 Toast 提供「還原上一局」按鈕（或彈出輕量確認），不再一鍵永久蒸發進度。
     - 在 `replayCurrentDeal()` 補上重置 `countedStartedKey = null`（或同 `seed` 每天／每局只計一次規則），徹底根治勝率超過 `100%` 的計算錯誤；在 `undoMove()` / `jumpToStep()` 離開勝利態時重新啟動計時器與存檔。
     - 修正 `bindCardPointer` 點擊判定：既然單擊已優先送 Foundation，應移除多餘的 380ms 雙擊分支，或在移動後設定 `180ms` 短暫鎖定防止快速連點誤觸剛翻開的新牌。

3. **【P1 傳播與護城河】分享連結帶入「挑戰成績基準」＋擴充可解牌池／Draw 3 收牌（投入中 × 留存與擴散大增）**
   - **改哪裡**：`solitaire-core.js`（`buildShareHash`、`parseShareHash`、`canAutoComplete`、`WINNING_SEEDS_*`）與 `#shareDialog` / `.table-meta-bar`。
   - **怎麼改**：
     - `#shareDialog` 與破關分享時，URL hash 附加 `&bm=<步數>&bt=<秒數>`，受邀者開局後在 `.rule-tag` 旁顯示「挑戰目標：92 步 · 1:48」，並提供一鍵複製「戰績挑戰文字」按鈕。
     - 離線腳本多預篩並補入至至少 300+ 組 Draw 1 / Draw 3 保證可解種子；同時讓 `canAutoComplete()` 在 Draw 3 全明牌且僅靠輪抽即可安全收完時也能啟動一鍵收牌。

---

## 5. 💎 最值得保留、千萬別改壞的原亮點

1. **純 SVG 幾何牌面與手機 7 列自適應壓縮演算法（`poker-cards.js` + `app.js` `renderBoard`）**：大尺寸左上角標與 `10` 的負字距微調在 390px 手機 50px 窄欄下依然極度清晰，依容器高度動態計算 `downStep`/`upStep` 確保 18 張長龍也不會產生頁面捲軸或水平溢出，是整個牌桌手感的靈魂。
2. **真公平零偷窺 Lv.1–6 提示與 `SOLITAIRE-RECORD v1` 牌譜生態（`solitaire-core.js` + `solitaire-ai.js`）**：嚴格透過 `Core.getVisibleState` 遮罩暗牌與未看過的牌庫、L6 僅在全明牌且全牌庫已看過時才啟動公平 DFS 求解，加上 FNV-1a 防竄改牌譜與 10 題守恆殘局，是同類網頁接龍罕見的硬實力。
3. **極致的離線與零依賴設計（`download.js` + `offline.html` + `fatalOverlay`）**：無外部 CDN、`Ctrl+S / ⌘S` 一鍵下載含完整 MIT License 的單檔 HTML、異常時提供安全 `Reset & Reload` 逃生門且無條件保護進行中牌局不隨意刷新，整體工程素養非常扎實。

---

## 6. 📋 給開發窗口的討論起手式（精準改版指令）

> 請針對 `solitaire` 進行一輪 **v002「主頁減法＋手感與分享閉環」** 打磨，優先處理以下項目並補齊對應測試：
> 1. **UI 減法與手機單列頂欄**：把 `#levelSelect` 移入 `◎ 評估` 面板、把 `#language` 與外觀設定（`feltTheme`、`fourColor`）統一收進 `#helpDialog`（移除 `#modeDialog` 重複的外觀區塊），讓手機 `<= 959px` 的 `.topbar` 維持單列不換行；桌機隱藏 `.table-bottom-bar` 重複的 Undo／Hint／New（僅保留 `#autoCompleteBtn`），手機 `.table-bottom-bar` 補上 `↷ 前進`，手機切進 `#tabEval` 時直接顯示一鍵「啟用評估」或自動啟用。
> 2. **防呆與邏輯修補**：(a) 按 `#newRoundBtn` / `#tableNewBtn` 且 `moves > 0 && !won` 時提供「Toast 一鍵還原上一局」或確認保護；(b) `replayCurrentDeal()` 修正統計重置邏輯避免勝率突破 `100%`；(c) `undoMove()` / `jumpToStep()` 補回計時器恢復與即時存檔；(d) 移除 `bindCardPointer` 造成誤觸新牌的雙擊競態並加短防連點鎖；(e) 擴充 `canAutoComplete` 支援 Draw 3 全明牌安全自動收牌。
> 3. **傳播與耐玩度**：擴充 `WINNING_SEEDS_D1` / `WINNING_SEEDS_D3` 種子池，並在 `buildShareHash` 與 `#shareDialog` 支援帶入挑戰者步數與時間（`bm`/`bt`）及一鍵複製社群戰報文字。完成後重跑 6 道驗收腳本確認全部 PASS。
