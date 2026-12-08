<img width="274" height="352" alt="d-h" src="https://github.com/user-attachments/assets/e34faefa-0866-4a61-be0b-d9cf89e19093" />


# deepseek-opencode-observer
A read-only plugin for (DSH) that brings agent sessions into the DSH web UI: a sidebar tab with the session list and full transcripts, plus a model tool for the same data.
If you run DSH and opencode side by side — DSH does the analysis, an opencode agent writes the
long-form text — you currently switch between two windows. This plugin collapses that into one
place, without ever writing to opencode.

## Features

**"Opencode" tab (GUI).**

- session list for the current project, with an "All projects" switch;
- status per session: `running`, `succeeded`, `failed`, `aborted`, `idle`;
- transcript: last 200 messages in order — role, time, text, tool calls (name, status, input and
  result; long text is collapsed and expands on click);
- token totals (input, output, reasoning, cache) and cost per session;
- polling: every 2 s while the selected session is running, every 10 s otherwise; no requests at
  all while the browser tab is hidden;
- on error the last successful snapshot stays on screen with a timestamp.

**`opencode_observer` tool (for the model).**

| Argument | Effect |
|---|---|
| none | 10 most recent sessions of the current project |
| `limit` | how many sessions (1–50) or messages (1–200) to show |
| `all_projects: true` | sessions from every opencode project |
| `session_id` | that session's transcript with token totals and cost |

Failures — opencode not running, 404 for an unknown id — come back as plain text with
`ok: false`, so they never break the conversation.

## How it works

```text
                       ┌────────────────────── DeepSeek Harness (Host) ──────────────────────┐
  browser (DSH UI)     │                                                                    │
  ┌───────────────┐    │   client.js (React, sidebar tab)                                    │
  │ Opencode tab  │────┼──► fetch  /opencode-observer/sessions        (same-origin)          │
  │               │    │          /opencode-observer/session/<id>                            │
  └───────────────┘    │                    │                                               │
                       │                    ▼                                               │
  DSH agent            │   index.js: HTTP routes + the opencode_observer tool                │
  ┌───────────────┐    │                    │                                               │
  │ tool call     │────┼────────────────────┘                                               │
  └───────────────┘    │                    ▼                                               │
                       │   lib/cli.js: execFile(opencode-cli, ['api','get',path])            │
                       └────────────────────┬───────────────────────────────────────────────┘
                                            │ argv array, no shell, 10 s timeout
                                            ▼
                            opencode-cli.exe  api get /api/session…
                                            │
                                            ▼
                            local opencode server  127.0.0.1:28894 (dynamic)
```

Five design decisions worth knowing:

1. **The CLI handles authentication.** The plugin never reads the service password or stores any
   key: `opencode-cli api get <path>` already knows how to authenticate against the local server.
2. **Allow-listed paths.** Only reads are permitted — `/api/session`, `/api/session/active`,
   `/api/session/<id>`, `/api/session/<id>/message`. Anything else is rejected before a process
   is spawned.
3. **Server liveness probe.** A TCP check of `127.0.0.1:28894` runs first; if nothing listens,
   the CLI is not started at all (otherwise it could spawn the background service itself, which
   would be a state change).
4. **Read-only by construction.** There is no file writing, no deletion, no prompt submission,
   no `--auto`.
5. **Routes are gated by session trust.** `connection.requestRejection` — the same check the
   built-in DSH routes use (Host/Origin plus the login cookie); only `GET` is accepted.

Details: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Requirements

| Item | Requirement |
|---|---|
| OS | Windows 10/11 (paths and process launch are Windows-specific) |
| DSH | a release with bundle and client-slot support (0.2.x) |
| opencode | the desktop app (`ai.opencode.desktop`), which ships `opencode-cli.exe` and the local server |
| Node.js | not needed at runtime; only to rebuild the client from `client-src/` (the Node bundled with DSH works) |
| Dependencies | none — no `npm install`, no install scripts |
| Privileges | a normal user account, no administrator rights |

If opencode lives somewhere unusual, point the plugin at its CLI with the `OPENCODE_CLI`
environment variable or the `cliPath` config field.

## Installation

**Option 1 — through a DSH agent.** Ask it to install the bundle by absolute path:
`plugin_manager` → `install_bundle`, with `target` set to this directory.

**Option 2 — through the GUI.** **Plugins** → **Add plugin** → pick the local directory, then
refresh the DSH page.

After installation:

1. an **Opencode** tab appears in the sidebar;
2. **Plugins** shows an `@local/opencode-observer` entry with its icon and description;
3. the `opencode_observer` tool is available to the model in newly created sessions.

If the client half does not show up, restart DSH — client modules are cached at startup.

## Configuration

Optional fields on the plugin's config row:

```yaml
- id: opencode-observer
  name: '@local/opencode-observer'
  config:
    cliPath: 'D:\tools\opencode\opencode-cli.exe'   # path to the CLI
    project: 'C:\work\my-project'                   # default opencode project
```

Environment variables: `OPENCODE_CLI` (CLI path), `OPENCODE_PORT` (server port, default 28894).

## Limitations

- Only the last 200 messages of a session are loaded; there is no cursor-based paging.
- SSE (`/api/event`) is not used — polling only; each poll spawns a CLI process (~170 ms).
- Child sessions of subagents are hidden in the list (same as `opencode session list`); open one
  by `session_id` with the tool if you need it.
- The DSH web port changes on every restart, so browser bookmarks do not survive restarts.

## Troubleshooting

| Symptom | Cause and fix |
|---|---|
| No tab | the client module did not load: restart DSH and check the **Plugins** entry |
| "opencode is not running" | nothing listens on `127.0.0.1:28894`: start the opencode app |
| `HTTP 401` on `http://127.0.0.1:<port>/` | that is DSH's own auth, not the plugin: open the GUI through the tokenized URL printed by `dsh web` |
| Empty list | no sessions in this project, or the project filter is on — switch to "All projects" |
| The model cannot see the tool | tools appear in sessions created after installation |

## Development

The client is assembled from parts without a bundler:

```powershell
node build-client.mjs      # concatenates client-src/*.js into client.js and checks syntax
node --check index.js lib\cli.js lib\model.js lib\render.js
```

Layout: `index.js` is the host half (tool and routes), `lib/` holds CLI access, data
normalization and the plain-text renderer, `client-src/` holds the tab's parts and `client.js`
is the assembled bundle.
