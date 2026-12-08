# Changelog

All entries below are based on the repository's recorded commit history. No formal release version has been assigned.

## 8 December 2026

### Local application download
- Added a Windows downloader that fetches the current source ZIP and does not overwrite existing installations.
- Added a double-click Windows launcher and a cross-platform Python launcher that opens the browser after the local server starts.
- Added download-first instructions and installer regression checks. Python 3.10+ remains a prerequisite.

### Repository maintenance
- Reorganised the README, local setup instructions and direct source ZIP download.
- Preserved the existing testing record and added a pending regression checklist.
- Added this changelog.

### Account recovery and collaboration — [fab149a](https://github.com/stevk1n/papertrail/commit/fab149a5ee5905a81a3a9e578ce6e44cb680e735)
- Fixed latest-board recovery and account-specific board libraries.
- Improved collaboration and pending-write handling before board navigation.
- Added account and collaboration test documentation.

### Board management and navigation — [b9b2f0a](https://github.com/stevk1n/papertrail/commit/b9b2f0ad5a017ac111a7644290cd24fe0a44e519)
- Added board library, navigation, edit history and view-only links.

### Board editing tools — [7b4cfca](https://github.com/stevk1n/papertrail/commit/7b4cfca5758fec637a6da610ac58581a74d5869a)
- Added search, note filters, duplication and undo.

### Initial application — [30f0ab0](https://github.com/stevk1n/papertrail/commit/30f0ab0f18cca74da8ff44c431f911f72c602011)
- Added the hosted and standalone Papertrail application, database migrations and setup guide.

See [testing records](docs/bug-testing.md) for verification scope and outstanding checks.
