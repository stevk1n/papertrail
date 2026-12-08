# Papertrail

Organise ideas on a collaborative Post-it board. Move and resize notes, group them into sections, connect related ideas, tick off tasks, and export a JSON backup.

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

## Google sign-in

Create a Google OAuth web client and register your own app origin followed by `/auth/google/callback` as its redirect URI. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` as runtime secrets. For the standalone Python server, set `PAPERTRAIL_ORIGIN` to the same app origin.

A new installation starts with a fresh database.
