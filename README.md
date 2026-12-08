# Papertrail

Organise ideas on a collaborative Post-it board. Move and resize notes, group them into sections, connect related ideas, tick off tasks, and export a JSON backup.

## Board shortcuts

- Press `/` or select **Find** to jump to a note or section. Press Enter to open the first match.
- Use **Show** to switch between all notes, open notes, and completed notes.
- Use the copy icon on a note to duplicate its text, colour, and size into a new open note.
- Select **Undo** after deleting a note or section. Undo restores the latest deletion from this tab, including a note’s links to items still on the board.

## Run locally

Requires Python 3.10 or newer. From the project directory:

```sh
python standalone/server.py
```

Open http://localhost:3000. The app saves boards to a local SQLite database. Use the Share control to copy an edit link. Everyone with the link and access to the server can edit the board.

## Build the hosted version

Requires Node.js 20 or newer.

```sh
node build.mjs
```

The build writes the Worker to `dist/server/index.js`. Bind a Cloudflare D1 database as `DB` and apply the SQL migrations in `drizzle/` in order. For ChatGPT Sites, set the new Site's `project_id` in `.openai/hosting.json` before building.

A new installation starts with a fresh database.

## Backups, navigation, and sharing

- **My Boards** opens your board list. Create a board, name it, or import a Papertrail JSON export as a separate copy.
- Hold **Space** and drag the canvas to pan, or toggle **Pan** for touch. Click the minimap to jump. The minimap also accepts arrow keys.
- Use the **Undo** and **Redo** buttons for board edits. Outside text fields, use **Ctrl/Cmd+Z** and **Ctrl/Cmd+Shift+Z**. History stays in the current tab.
- In **Share**, pick **Can edit** or **Can view**. View-only links update as editors make changes. Editors can see teammates' recent pointers.

## Sign in and share boards

On ChatGPT Sites, choose **Sign in with ChatGPT**. Papertrail uses the account identity supplied by Sites and does not need a separate OAuth client. **My Boards** shows your account's named boards. The most recently opened board is restored when you sign in on a different device.

To work together, open **Collaborate**, choose **Can edit**, and copy the link. Your teammate can open the link directly or paste it into **My Boards → Join board**. Choose **Can view** to let someone follow updates without editing. Treat edit links as credentials for a board.

The standalone Python server can optionally use Google OAuth. Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `PAPERTRAIL_ORIGIN` in the server environment. Register the same app origin followed by `/auth/google/callback` in the Google Cloud web client. Never commit the client secret.

See the [account and collaboration bug-testing log](docs/bug-testing.md).
