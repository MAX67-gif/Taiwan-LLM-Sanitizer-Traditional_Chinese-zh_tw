# R217｜固定提交唯一文字行錨點對照（研究預覽）

R216 只比較待審計數，同量不同詞可能互相抵消。R217 以兩個固定 Git 提交及相同明確檔案清單，使用既有 R211 審查引擎對照唯一且完全相同的文字行與 UTF-16 欄位／長度。只在本機記憶體內建立配對鍵；不輸出原文、位置、雜湊、候選 ID 或檔名。不套用任何修改，也不代表語意或候選身分已獲驗證。

## 使用方式（Bash）

從待審查的本機 Git 儲存庫根目錄執行已固定可信版本的 TLS 程式。需要 Node.js 22、支援 Git `--show-object-format` 的版本，以及兩個提交所需的本機物件。

```bash
export TLS_R217_BASE="$(git rev-parse HEAD~1)"
export TLS_R217_HEAD="$(git rev-parse HEAD)"
export TLS_R217_FILES=$'README.md\ndocs/usage.md'
export TLS_R217_STRICT=false
node /path/to/trusted/TLS/research/comparison/r173/anchor_r217/anchor_r217.js
```

明列 1–20 個兩版均存在的 Markdown/TXT 路徑；每檔最多 64 KiB、每版本共 1 MiB。讀取器沿用 R215 的固定完整 Git 物件 ID、blob 雜湊、一般檔案、嚴格 UTF-8、拒絕 LFS 指標、禁止主動 fetch、replacement refs 停用的契約，獨立實作以保留舊版本；可信任本機 Git 執行檔、設定與物件庫仍是前提。不存在的檔案、改名、非法輸入或讀取失敗：拒絕，不能當零風險。不是敵對環境隔離或完整 Git 完整性驗證。

## 報告與限制

- `matched_exact_anchors`：兩版各有一次的完全相同文字行，且待審欄位／長度一致。可忽略行號漂移及換行格式差異，但不能證明語意、候選身分或原有人工決定仍有效。`matched_risk_changed` 是其中風險級別或原因變動的子集。
- `unmatched_base`／`unmatched_head`：沒有唯一相同錨點的兩側待審項目。不是已確認的刪除／新增；同一行只改一個字也可能造成雙側不匹配。
- `ambiguous_base`／`ambiguous_head`：任一版本出現重複原文行（即使重複行在受保護區），或同錨點多個候選，不強行配對。
- `unanchorable_base`／`unanchorable_head`：跨行而無法安全建立單行錨點的候選。僅比較 reviewable 候選，不為原生鎖定項目建立配對。
- `INCOMPARABLE_PARTIAL_COVERAGE`：任一版本有省略候選，該檔配對計數及整體 `aggregate` 均為 null；其他完整檔案仍有個別結果。兩側已掃描計數仍顯示，但不得當成完整覆蓋。
- 預設合法報告 exit 0；明確 `strict=true` 且有不匹配、重複、跨行、配對風險變化或涵蓋不完整，exit 2。無效輸入 exit 1，stdout 無報告。舊待審項目即使全部錨點相符仍可能需要人工複核，請保留 R215 的 `head_review_required`／strict 語意。

Schema `tls.r217.committed-exact-anchor-review.v1`。整體狀態為 `ANCHOR_REVIEW_REQUIRED`、`EXACT_ANCHORS_MATCHED_NOT_CERTIFIED`、`NO_REVIEWABLE_ANCHORS_NOT_CERTIFIED` 或 `INCOMPARABLE_PARTIAL_COVERAGE`。僅輸出匿名檔案序位、狀態與計數；不自動寫檔或上傳。若要追溯來源，維護者須自行私下保存提交 ID 與檔案順序。匿名統計仍可能透露工作量。此工具不做模糊比對、改名偵測、候選語意追蹤或人工決定遷移。沒有真人品質或外部採用證據，不是正式 Suite Release。回滾：停用 R217 並使用固定版本 R216/R215，各自保留原有判讀契約。
