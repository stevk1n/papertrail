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

## Set up Google sign-in

1. Open the Google Cloud console and select or create a project.
2. In **Google Auth Platform**, configure **Branding** with your app name, support email, and developer contact. Under **Audience**, select **External** if people outside your organisation need access. While publishing status is **Testing**, add the Google accounts that will use the app as test users.
3. Under **Clients**, choose **Create client → Web application**. Add the exact Papertrail callback under **Authorized redirect URIs**. For Papertrail Team, use `https://papertrail-team-board.scholarlymochi1.chatgpt.site/auth/google/callback`. For local development, use `http://localhost:3000/auth/google/callback`.
4. Save the client ID and client secret as the server's `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` settings. For Sites use runtime secrets. For the local Python server, set those environment variables and set `PAPERTRAIL_ORIGIN` to your app's origin. Keep the secret out of GitHub and chat.
5. Apply the database migrations on hosted deployments, then redeploy with those runtime secrets, or restart the local Python server.
6. Open the board you want to keep and choose **Google sign-in → Continue with Google**. Use a permitted Google account. In another browser, visit Papertrail and sign in with the same account, then open **My Boards** to verify recovery.
