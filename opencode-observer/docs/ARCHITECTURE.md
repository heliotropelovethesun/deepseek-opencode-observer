# Architecture and integration scheme

This document covers how the plugin obtains data, where the security boundary runs, and how the
two halves — host and client — fit together.

## 1. The big picture

```text
DSH Host (DeepSeek Harness process)
├── opencode_observer tool ───────────────────┐
│                                            │
└── HTTP routes (webServer)                  │
    GET /opencode-observer/sessions          │
    GET /opencode-observer/session/<id>      │
            │                                │
            ▼                                ▼
        lib/model.js  (normalization)   lib/cli.js (the only exit point)
                                             │
                                  execFile(opencode-cli.exe, ['api','get',path])
                                             │  argv array, shell: false, 10 s timeout
                                             ▼
                            local opencode server 127.0.0.1:28894
```

The client half (`client.js`) runs in the browser and only ever talks to its own origin — that is,
to the Host routes above. The browser makes no direct requests to opencode.

## 2. Data flow

1. The client calls `GET /opencode-observer/sessions?all=0&limit=100`.
2. The host route checks session trust (`connection.requestRejection`) and the method (`GET`).
3. `lib/model.js` → `lib/cli.js`:
   - the path is validated against the allow-list;
   - a TCP probe of `127.0.0.1:28894` runs (if nothing listens the result is `server-down` and the
     CLI is not spawned);
   - `execFile(cli, ['api','get',path])`.
4. The CLI response is parsed as JSON, normalized, and returned to the client.
5. The client polls: every 2 s for a running session, every 10 s otherwise, and not at all while
   the tab is hidden.

## 3. Data model

A session (as returned by `GET /api/session`):

| Field | Meaning |
|---|---|
| `id` | identifier of the form `ses_…` |
| `title`, `agent`, `model{providerID,id,variant}` | label, agent, model |
| `outcome` | `succeeded` / `failed` / … |
| `cost`, `tokens{input,output,reasoning,cache{read,write}}` | cost and usage |
| `time{created,updated,busy,idle,archived}` | timestamps; `busy > idle` means "running" |
| `location.directory` | project directory |
| `parentID` | present on subagent child sessions (hidden in the list) |

A message (as returned by `GET /api/session/<id>/message`):

| Field | Meaning |
|---|---|
| `id`, `type` | `user` / `assistant` / `idle` |
| `agent`, `model`, `time.created` | who and when |
| parts | text, tool calls (name, status, input, result) |

Normalization (`lib/model.js`) maps this onto one shape: `messages[]` with `role`, `time` and
`parts[]`, where a part is `{kind: 'text' | 'tool', …}`, plus `totals` with tokens and cost.
Unknown part types are shown as-is rather than silently dropped — that keeps the plugin working
when opencode changes its schema in a future release.

## 4. Security boundaries

| Threat | Mitigation |
|---|---|
| Command injection | `execFile` with an argv array, `shell: false`; paths and ids are never concatenated into a string |
| Path injection into the API | allow-list enforced by regex: three reads only, and ids must match `ses_…` with `[A-Za-z0-9]{8,64}` |
| Secret leakage | the service password and provider keys are never read; error text is scrubbed of `password/token/api-key/Basic` |
| Mutating opencode state | `GET` only; the port probe stops the CLI from spawning the service itself; no prompt submission and no `--auto` |
| Third-party browser access | routes require session trust: Host/Origin plus the login cookie, the same as built-in DSH routes |
| Writing to disk | there are no file-write or delete operations in the code |

## 5. Why the CLI instead of plain HTTP

The local opencode server requires authentication (the service password lives in
`~/.config/opencode/service.json`). Reimplementing that signing and storing the password inside
the plugin would add an unnecessary attack surface. The CLI already authenticates, so the plugin
stays a thin wrapper around `opencode-cli api get <path>`.

As a side benefit, if the authentication scheme changes, updating the opencode app is enough —
the plugin does not change.

## 6. Known limitations

1. Each poll spawns a separate CLI process (~170 ms); a running session means up to three
   processes every 2 seconds.
2. Only the last 200 messages: the API caps the selection and there is no page-by-page loading.
3. Root sessions only, matching `opencode session list`: subagent child sessions are hidden.
4. The DSH web port is dynamic, so external bookmarks do not survive a restart.
