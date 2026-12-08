# Papertrail

A collaborative digital Post-it board for organising ideas, planning projects and tracking tasks. Create a board, arrange notes and sections, connect related ideas and share it with teammates.

[**Download Papertrail (ZIP)**](https://github.com/stevk1n/papertrail/archive/refs/heads/main.zip) · [Bug testing](docs/bug-testing.md) · [Changelog](CHANGELOG.md) · [Report a bug](https://github.com/stevk1n/papertrail/issues/new)

## Quick start

### Download and run locally

1. Install [Python 3.10 or newer](https://www.python.org/downloads/).
2. [Download the latest source ZIP](https://github.com/stevk1n/papertrail/archive/refs/heads/main.zip) and extract it.
3. Open a terminal in the extracted `papertrail-main` folder.
4. Run:

   ```sh
   python standalone/server.py
   ```

   On Windows, use `py -3 standalone/server.py` if `python` is unavailable; on macOS/Linux, use `python3 standalone/server.py`.

5. Open [http://localhost:3000](http://localhost:3000) in your browser. Keep the terminal running while using Papertrail. Press Ctrl+C to stop the server.

No third-party Python packages are required. The server creates a local SQLite database (`papertrail-data.sqlite3`) on first run. Downloading the source does not include anyone's saved boards or account data. Export boards as JSON before moving to a new installation.

The local server listens on all network interfaces by default; use it on a trusted network. The default localhost URL is only reachable on your own device. Teammates need access to the server and an appropriate reachable origin configured for sharing. Do not expose the development server directly to the public internet.

### Clone instead

```sh
git clone https://github.com/stevk1n/papertrail.git
cd papertrail
python standalone/server.py
```

## Features

- Create, move, resize, colour and duplicate sticky notes.
- Group ideas in sections, connect related notes and mark tasks complete.
- Search notes and sections; filter open or completed notes.
- Navigate large boards with the minimap and pan controls.
- Undo and redo edits within the current tab.
- Create, name, switch and import boards in **My Boards**.
- Export a board as JSON and import it as a separate copy.
- Share edit or view-only links; see collaborators' updates and recent pointers.
- Recover account-specific boards on supported signed-in installations.

## Board controls

| Action | Control |
| --- | --- |
| Find a note or section | Press `/` or select **Find**; Enter opens the first match |
| Filter notes | **Show** → all, open or completed |
| Duplicate a note | Select its copy icon |
| Pan | Hold Space and drag, or toggle **Pan** for touch |
| Navigate | Click the minimap or use its arrow keys |
| Undo / redo | Toolbar buttons or Ctrl/Cmd+Z / Ctrl/Cmd+Shift+Z outside text fields |
| Restore a deletion | **Undo**; restores the latest deletion from this tab, including surviving links |

## Accounts and collaboration

On ChatGPT Sites, select **Sign in with ChatGPT**. The hosted app uses the account identity supplied by Sites; no separate OAuth client is required. **My Boards** shows account-specific named boards and restores the most recently opened board on another device.

Open **Collaborate** or **Share**, choose **Can edit** or **Can view**, and copy the link. A teammate can open it directly or paste it into **My Boards → Join board**. View-only links receive updates but cannot edit. Treat edit links as credentials; signing out does not revoke previously shared links.

The standalone Python server can optionally use Google OAuth. Set the following environment variables before starting it:

| Variable | Purpose |
| --- | --- |
| `GOOGLE_CLIENT_ID` | Google OAuth web client ID |
| `GOOGLE_CLIENT_SECRET` | OAuth client secret (never commit this) |
| `PAPERTRAIL_ORIGIN` | App origin, defaults to `http://localhost:3000` |
| `PAPERTRAIL_DB` | Optional SQLite database path |
| `PORT` | Optional port, defaults to 3000 |

Register the configured app origin followed by `/auth/google/callback` as an authorised redirect URI in Google Cloud.

## Repository structure

```text
papertrail/
├── public/          # Hosted frontend (HTML, CSS, JavaScript)
├── worker/          # Hosted Worker and authentication
├── standalone/      # Local Python server and frontend
├── drizzle/         # SQL database migrations
├── .openai/         # ChatGPT Sites hosting configuration
├── docs/
│   └── bug-testing.md
├── build.mjs        # Hosted build script
├── CHANGELOG.md
└── README.md
```

The hosted and standalone versions have separate frontend copies. When changing shared UI behaviour, review both.

## Build the hosted version

Requires Node.js 20 or newer.

```sh
node build.mjs
```

The build generates `dist/server/index.js` and copies hosting configuration and migrations into `dist/`. Bind a Cloudflare D1 database as `DB` and apply the SQL migrations in `drizzle/` in order. For a new ChatGPT Sites deployment, set its `project_id` in `.openai/hosting.json` before building. The build itself does not deploy the site. A fresh installation starts with a fresh database.

## Testing and development

- [Bug-testing log and regression checklist](docs/bug-testing.md): recorded results, test scope and checks to repeat.
- [Changelog](CHANGELOG.md): source changes by commit.
- [GitHub issues](https://github.com/stevk1n/papertrail/issues): report reproducible problems.

Keep local databases, OAuth secrets, generated build output and personal board exports out of Git. Report bugs with the affected version, environment, reproduction steps, expected behaviour and actual behaviour. Remove board links and personal information from reports.
