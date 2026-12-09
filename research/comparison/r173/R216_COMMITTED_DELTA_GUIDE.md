# R216｜固定提交風險計數差異（研究預覽）

R215 單次審查不能回答兩版之間的審稿負擔變化。R216 在同一個可信任的本機 Git 儲存庫、同一套 R215 引擎與同一份明確檔案清單上，比較兩個完整提交 ID；不改稿、不 checkout、不主動下載 Git 物件、不執行被審查文件的內容。

## 使用方式

從待審查儲存庫根目錄執行可信任、已固定版本的 TLS 程式。需要 Node.js 22 與 R215 支援的 Git 版本；兩個提交及所需物件必須已存在本機。

```bash
export TLS_R216_BASE="$(git rev-parse HEAD~1)"
export TLS_R216_HEAD="$(git rev-parse HEAD)"
export TLS_R216_FILES=$'README.md\ndocs/usage.md'
export TLS_R216_STRICT=false
node /path/to/trusted/TLS/research/comparison/r173/delta_r216/delta_r216.js
```

明列 1–20 份兩個提交皆存在的 Markdown/TXT 文件。沿用 R215 每檔 64 KiB、每版本總量 1 MiB、完整物件 ID、regular blob、嚴格 UTF-8、拒絕符號連結與 LFS 指標的限制。檔案新增、刪除、改名、空檔、缺物件均拒絕；不把缺檔當成零風險。這不是 changed-lines、rename detection、全庫掃描或 Git 完整性驗證。可信任 Git 執行環境與物件儲存為前提。

## 判讀與限制

- `COUNTS_INCREASED`／`COUNTS_DECREASED`：至少一項審稿數量、高風險或中風險計數朝同方向變化，其他項不反向。
- `MIXED_COUNTS_CHANGE`：不同檔案或指標有增有減；即使總差為零也不掩蓋局部增加。
- `COUNTS_UNCHANGED_NOT_CERTIFIED`：計數不變，不能證明內容、候選身分或語言品質相同。
- `INCOMPARABLE_PARTIAL_COVERAGE`：任一版本任何檔案存在未涵蓋候選，整批 `net_delta=null`；完整配對的個別檔案仍可參考，受限檔案 `delta=null`。
- 預設 exit 0（合法完整報告）；`strict=true` 時，任何比較指標局部增加或部分涵蓋 → exit 2；無效輸入或來源讀取失敗 → exit 1 且無 stdout 報告。既有未改善風險可仍有 `head_review_required=true`，R216 strict 不取代 R215 strict。

JSON `tls.r216.committed-wording-count-delta.v1` 只含固定狀態、匿名 ordinal、計數、差值、限制旗標；不含提交 ID、檔名、原文、候選詞或內容 hash。呼叫者需私下保留兩個提交 ID 與檔案順序，匿名 JSON 無法單獨證明來源。stdout 不自動寫檔或上傳；勿以 shell redirect 覆寫原稿。計數仍可能透露工作量。沒有真人語言品質、外部採用或新增／移除個別 finding 身分驗證；不是正式 Suite Release。回滾：停用 R216，回到固定 SHA 的 R215 單次審查。
