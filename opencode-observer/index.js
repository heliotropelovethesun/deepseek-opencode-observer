/**
 * Host half of the opencode-observer bundle.
 *
 * 1. M1 — the `opencode_observer` model tool (through the `tools` service).
 * 2. M2 — two GET routes on the DSH webServer for the client tab:
 *      /opencode-observer/sessions?all=0|1&limit=N
 *      /opencode-observer/session/<ses_id>
 *    Each route verifies trust through the `connection` service
 *    (Host/Origin plus the login cookie), exactly like dsh-host-open-in-app does.
 *
 * Read-only: every opencode call goes through lib/cli.js (GET against an allow-list).
 */

import { listSessions, getTranscript } from './lib/model.js'
import { ObserverError, DEFAULT_CLI } from './lib/cli.js'
import { renderSessionList, renderTranscript } from './lib/render.js'

export const name = 'opencode-observer'
/** No hard service requirements: tools and webServer are injected separately. */
export const inject = []

export const SESSIONS_PATH = '/opencode-observer/sessions'
export const SESSION_PREFIX = '/opencode-observer/session'
/** Default opencode project: the current working directory of the DSH process. */
const DEFAULT_PROJECT = process.cwd()

/** Row config: CLI path and default project directory (both optional). */
function settings(config) {
  const c = config && typeof config === 'object' ? config : {}
  return {
    cliPath: typeof c.cliPath === 'string' && c.cliPath ? c.cliPath : DEFAULT_CLI,
    project: typeof c.project === 'string' && c.project ? c.project : DEFAULT_PROJECT,
  }
}

function sendJson(res, status, payload) {
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.end(JSON.stringify(payload))
}

function errorPayload(e) {
  const code = e instanceof ObserverError ? e.code : 'internal'
  const message = e instanceof ObserverError ? e.message : 'internal observer error'
  return { error: { code, message } }
}

export function apply(ctx, config) {
  const cfg = settings(config)
  const opts = { cliPath: cfg.cliPath }

  // ── M1: the model tool ───────────────────────────────────────────────────
  ctx.inject(['tools'], (tctx) => {
    tctx.effect(() => tctx.tools.register({
      name: 'opencode_observer',
      description: 'Read-only view of opencode agent sessions on this machine. Without session_id: list the newest sessions (id, title, agent, model, status, cost). With session_id: that session\'s transcript (roles, time, text, tool calls with short results, token and cost totals).',
      parameters: {
        type: 'object',
        properties: {
          session_id: { type: 'string', description: 'Session id (ses_...) to read. Omit to list sessions.' },
          limit: { type: 'integer', description: 'Sessions to list (1-50, default 10) or last messages to show (1-200, default 60).' },
          all_projects: { type: 'boolean', description: 'List sessions of all opencode projects, not only the current one. Default false.' },
        },
      },
      timeoutMs: 30_000,
      isConcurrencySafe: () => true,
      output: {
        schema: { type: 'object', properties: { text: { type: 'string' }, ok: { type: 'boolean' } }, required: ['text', 'ok'], additionalProperties: false },
        render: (_args, value) => [{ type: 'text', text: value.text }],
      },
      async execute(args, exec) {
        const a = args && typeof args === 'object' ? args : {}
        const run = { ...opts, signal: exec?.signal }
        try {
          if (typeof a.session_id === 'string' && a.session_id) {
            const t = await getTranscript(a.session_id.trim(), run)
            const n = Math.max(1, Math.min(200, Number(a.limit) || 60))
            return { ok: true, text: renderTranscript(t, n) }
          }
          const n = Math.max(1, Math.min(50, Number(a.limit) || 10))
          const list = await listSessions({ limit: n, directory: a.all_projects ? undefined : cfg.project }, run)
          return { ok: true, text: renderSessionList(list, a.all_projects ? 'all projects' : cfg.project) }
        } catch (e) {
          // A failure is a normal result for the model, not a tool crash.
          return { ok: false, text: `opencode_observer: ${errorPayload(e).error.message}` }
        }
      },
    }), 'opencode-observer: tool')
  })

  // ── M2: HTTP routes for the client tab ───────────────────────────────────
  ctx.inject(['webServer', 'connection'], (wctx) => {
    const rejected = (req, res) => {
      const r = wctx.connection.requestRejection(req)
      if (r === undefined) return false
      res.statusCode = r
      res.end()
      return true
    }
    const onlyGet = (req, res) => {
      if (req.method === 'GET') return true
      res.statusCode = 405
      res.setHeader('allow', 'GET')
      res.end()
      return false
    }

    wctx.effect(() => wctx.webServer.register({
      kind: 'exact',
      path: SESSIONS_PATH,
      handler: async (req, res) => {
        if (rejected(req, res) || !onlyGet(req, res)) return
        const url = new URL(String(req.url), 'http://localhost')
        const all = url.searchParams.get('all') === '1'
        const limit = Number(url.searchParams.get('limit')) || 100
        try {
          const sessions = await listSessions({ limit, directory: all ? undefined : cfg.project }, opts)
          sendJson(res, 200, { sessions, project: cfg.project, all, fetchedAt: Date.now() })
        } catch (e) {
          sendJson(res, e?.code === 'server-down' ? 503 : 502, errorPayload(e))
        }
      },
    }), `opencode-observer: GET ${SESSIONS_PATH}`)

    wctx.effect(() => wctx.webServer.register({
      kind: 'prefix',
      path: SESSION_PREFIX,
      handler: async (req, res) => {
        if (rejected(req, res) || !onlyGet(req, res)) return
        const pathname = new URL(String(req.url), 'http://localhost').pathname
        const id = pathname.slice(SESSION_PREFIX.length).replace(/^\//, '')
        try {
          sendJson(res, 200, await getTranscript(id, opts))
        } catch (e) {
          const code = e?.code
          sendJson(res, code === 'bad-id' ? 400 : code === 'not-found' ? 404 : code === 'server-down' ? 503 : 502, errorPayload(e))
        }
      },
    }), `opencode-observer: GET ${SESSION_PREFIX}/<id>`)
  })
}
