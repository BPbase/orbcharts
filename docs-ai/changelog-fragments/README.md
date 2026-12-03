# CHANGELOG 片段

並行任務不直接修改根目錄的 `CHANGELOG.md`，改在這裡新增 `<任務 ID>.md`（例如 `T-GRID-1.md`），由整合者在合併時移入 `CHANGELOG.md` 的 `[Unreleased]`，再刪除片段。

格式與 `CHANGELOG.md` 相同，只寫有內容的分類：

```markdown
### Added
- GridPlot 新增 `StackedLineArea` Layer：...

### Changed
- ...（改變預設行為時寫明對既有使用者的影響）

### Fixed
- ...
```
