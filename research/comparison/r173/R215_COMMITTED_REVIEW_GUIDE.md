# R215｜固定 Git 提交用語審查（研究預覽）

R214 檢查工作目錄；R215 是獨立的固定提交唯讀 CLI，重用 R211 保護式審查與 R214 匿名聚合，不更改舊版。適合維護者審查已提交的 README 與 Markdown；未提交修改不在此報告範圍。需要 Node.js 22、支援 `--show-object-format` 的 Git、可信任且具有所需物件的本機 Git 儲存庫。不需要安裝額外套件。

## 操作方式（Bash，從待審查儲存庫根目錄執行）

```bash
export TLS_R215_COMMIT="$(git rev-parse HEAD)"
export TLS_R215_FILES=$'README.md\ndocs/usage.md'
export TLS_R215_STRICT=false
node /path/to/trusted/TLS/research/comparison/r173/commit_r215/commit_r215.js
```

請依實際專案選擇存在於該提交的文件。正式跨專案導入時，工具本身也應使用已驗收的完整 Commit SHA 固定版本，不要執行待審查提交內的程式。只有這三項輸入；`TLS_R215_COMMIT` 必填完整小寫物件 ID（SHA-1 40 字元或 SHA-256 64 字元，依儲存庫格式）；不接受可變動的分支名稱、標籤物件、縮寫或 HEAD 字串。`TLS_R215_FILES` 必填明列 1–20 份標準相對路徑，支援 `.md`、`.markdown`、`.txt`，不接受 glob、目錄或非標準路徑。

## 來源與安全邊界

- 從指定的 commit tree 取得一般檔案 blob，拒絕符號連結、子模組及 Git LFS 指標。不讀取工作目錄檔案、不執行來源中的程式、不 checkout、不修改 Git index。每檔 64 KiB、總量 1 MiB；預檢 blob 大小，限制 Git 命令輸出及逾時，實讀位元組長度與 blob ID 再驗證；UTF-8 嚴格解碼。
- Git replacement refs 關閉，繼承的 `GIT_*` 環境移除；禁用 Git transport，不主動抓取遺漏物件。淺層 checkout 若缺指定提交／物件就拒絕；partial clone 不在支援範圍。可信任 Git 執行檔、儲存庫設定、物件儲存及執行環境是前提，並非敵對程序隔離或跨檔案交易，也不是完整 Git repository integrity 驗證。未實測所有 Git/作業系統組合。
- 完整成功後一次輸出 metadata-only JSON 至 stdout；無自動寫檔、無 GitHub outputs、無自動上傳。需要保存時請自行選擇全新且安全的路徑；勿以 shell redirection 覆寫原稿。錯誤只輸出安全代碼至 stderr，不輸出部分報告。
- Schema `tls.r215.committed-wording-audit.v1`；保留 R214 匿名計數、序位與 partial coverage，新增 `source_mode=COMMITTED_GIT_TREE`、`working_tree_ignored=true`、`exit_code`。不包含提交 ID、檔名、原文或內容 hash；若需可追溯證據，請維護者另外私下保存提交 ID 與輸入順序，匿名報告不能單獨證明來源。
- 預設 report-only，exit 0；明確 `TLS_R215_STRICT=true` 且需要人工複核或部分涵蓋時 exit 2，並仍輸出完整報告；不合法輸入、缺物件或其他執行錯誤 exit 1，不輸出報告。0 候選不等於語言品質合格。

R215 尚未獨立真人品質／外部採用驗證，不是正式 Suite Release。不修改 R214/R213、詞庫、Registry 或既有發行資產。要審查未提交版本，使用既有 R214，兩種來源不可混稱。回滾：停止使用 R215 CLI，改用固定 SHA 的 R214，並清楚標記來源語意不同。
