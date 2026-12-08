# Papertrail account and collaboration test log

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
