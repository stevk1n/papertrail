# Papertrail — testing and bug log

[Back to README](../README.md) · [Changelog](../CHANGELOG.md) · [Report an issue](https://github.com/stevk1n/papertrail/issues/new)

## Recorded test session — 8 December 2026

Source baseline: [fab149a](https://github.com/stevk1n/papertrail/commit/fab149a5ee5905a81a3a9e578ce6e44cb680e735).

Tested 8 December 2026 in the review environment. It runs the hosted Worker code against an isolated SQLite database through a D1-compatible test adapter. The preview uses demo identities for Alex and Sam. The live board database and GitHub repository were not changed by these tests.

## Bugs and fixes

| Issue | What changed | Retest |
| --- | --- | --- |
| Reopening an account on another device still loaded the previous board after a new board was saved. | Saving to the hosted library now updates the account's most recent board in the same database transaction. Creating a named board also inserts the library entry atomically. | Reproduced against the previous build. A fresh browser reopened Alex's latest board, and the previous board remained listed. |
| The signed-in library combined its account entries with entries stored on the shared browser. | Signed-in libraries use account-specific entries. A signed-in account without a saved board starts with a separate board. Guest entries stay in the browser's guest library. | Switched from Alex to Sam in the same browser. Sam recovered his boards without seeing Alex's unshared boards in the library. |
| Switching immediately after a change could leave the previous board's edit waiting in the local cache. | Creating, importing, joining, or switching within the board library waits for pending writes before navigation. A failed save stops the switch. | Delayed the outgoing write, created another board immediately, then read back the prior board directly from the server. Its last edit was present. |

## Collaboration checks

- Alex created two named boards. Sam created a separate board.
- A malformed or external invite URL was refused.
- Sam joined Alex's shared board by pasting the edit link. Alex saw Sam's new note without reloading, and Sam saw Alex's completion change.
- Sam recovered the shared board and his own private board in another browser. Alex's first board was absent from Sam's library.
- A view-only invite loaded the board, disabled editing controls, and received HTTP 403 for an attempted write.
- The review layout fit a 390 px viewport.

## Scope

Demo accounts validate application-level identity separation, account recovery, and collaboration. This preview does not perform a real ChatGPT sign-in. Board links grant the access shown in the Share dialog. Signing out does not revoke an edit link that was already shared.

## Regression checklist — pending fresh execution

These checks are proposed for subsequent builds, not newly verified results. Record the commit, browser/OS, deployment type and outcome for each run.

| ID | Check | Expected result | Status |
| --- | --- | --- | --- |
| PT-01 | Download ZIP, extract and start Python server | Board opens at localhost:3000 | Not run |
| PT-02 | Create, resize, move and complete notes; reload | Changes persist | Not run |
| PT-03 | Search, filter, duplicate, undo and redo | Correct items and edit history | Not run |
| PT-04 | Export JSON and import into a separate board | Copy matches original | Not run |
| PT-05 | Switch boards immediately after editing | Pending edits persist or switching is blocked | Not run |
| PT-06 | Sign in as separate accounts on a shared browser | Unshared boards remain separate | Not run |
| PT-07 | Open account on another device | Most recent board is restored | Not run |
| PT-08 | Share edit link and change board from two browsers | Both editors receive changes | Not run |
| PT-09 | Open view-only link and attempt write | Editing disabled; write rejected | Not run |
| PT-10 | Try malformed or external invite URL | Invalid invitation rejected | Not run |
| PT-11 | Test real ChatGPT sign-in and optional Google OAuth separately | Correct identity and account recovery | Not run |
| PT-12 | Check mobile layout and keyboard controls | Board remains usable | Not run |
| PT-13 | Run hosted build and apply migrations to an isolated database | Build succeeds and schema initialises | Not run |

## Downloader and launcher checks — pending

| ID | Check | Expected result | Status |
| --- | --- | --- | --- |
| PT-14 | Fresh Windows installation from downloader | ZIP downloaded and extracted to local app data; launcher opens browser | Not run |
| PT-15 | Reopen downloader with existing installation | Existing app starts; database and files remain untouched | Not run |
| PT-16 | Run launcher without supported Python | Clear prerequisite message; no false success | Not run |
| PT-17 | Launch when port is already occupied | Clear error; unrelated service is not opened | Not run |
| PT-18 | Launch from extracted ZIP on Windows and macOS/Linux | Server starts and opens browser once ready | Not run |
| PT-19 | Interrupt download or use invalid archive | Clear failure; temporary files cleaned up; prior install untouched | Not run |

## Reporting a bug

Open a [GitHub issue](https://github.com/stevk1n/papertrail/issues/new) with:

- Version or commit SHA and deployment type.
- Browser, operating system and relevant screen size.
- Steps to reproduce, expected result and actual result.
- Severity and whether the issue is reproducible.
- Sanitised screenshots or logs, if useful.

Never include private board links, session tokens, account details or OAuth credentials.

For each fix, link the issue and commit, record the retest environment, and mark it passed, failed or blocked only after execution.
