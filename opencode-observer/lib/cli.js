/**
 * Read-only access to the opencode server through `opencode-cli.exe api get ...`.
 *
 * - The process is spawned with execFile and an argv array, never through a shell.
 * - 10 s timeout, 64 MiB stdout cap.
 * - The TCP port 127.0.0.1:28894 is probed first: when nothing listens, the CLI is not
 *   started at all, because it could otherwise spawn the background service on its own —
 *   a state change this plugin must never cause.
 * - Only GET requests and allow-listed paths pass (see assertPath).
 * - The service password is never read: the CLI handles authentication itself.
 */

import { execFile } from 'node:child_process'
import { connect } from 'node:net'
import { existsSync } from 'node:fs'
import { join } from 'node:path'

/**
 * The opencode CLI path is resolved from the usual install locations instead of being
 * hard-coded. Order: the OPENCODE_CLI environment variable, the desktop app install
 * directory under LOCALAPPDATA, then the bare name from PATH.
 */
function resolveCli() {
  const candidates = []
  if (process.env.OPENCODE_CLI) candidates.push(process.env.OPENCODE_CLI)
  if (process.env.LOCALAPPDATA) {
    candidates.push(join(process.env.LOCALAPPDATA, 'Programs', 'ai.opencode.desktop', 'resources', 'opencode-cli.exe'))
  }
  if (process.env.PROGRAMFILES) {
    candidates.push(join(process.env.PROGRAMFILES, 'opencode', 'opencode-cli.exe'))
  }
  for (const c of candidates) {
    try { if (existsSync(c)) return c } catch { /* ignore */ }
  }
  return process.env.OPENCODE_CLI || 'opencode-cli.exe'
}

export const DEFAULT_CLI = resolveCli()
export const SERVER_HOST = '127.0.0.1'
export const SERVER_PORT = Number(process.env.OPENCODE_PORT) || 28894
const TIMEOUT_MS = 10_000
const MAX_BUFFER = 64 * 1024 * 1024

/** Observer error carrying a machine-readable code for the UI and the tool. */
export class ObserverError extends Error {
  constructor(code, message) {
    super(message)
    this.name = 'ObserverError'
    this.code = code
  }
}

const ID_RE = /^ses_[A-Za-z0-9]{8,64}$/

/** Validate a session id (guards against path injection). */
export function assertSessionId(id) {
  if (typeof id !== 'string' || !ID_RE.test(id)) throw new ObserverError('bad-id', `invalid session id: ${String(id).slice(0, 80)}`)
  return id
}

/** API path allow-list: only reads, plus /api/session/active. */
function assertPath(path) {
  const pathname = path.split('?', 1)[0]
  const ok = pathname === '/api/session'
    || pathname === '/api/session/active'
    || /^\/api\/session\/ses_[A-Za-z0-9]{8,64}(\/message)?$/.test(pathname)
  if (!ok) throw new ObserverError('forbidden-path', `path not allowed: ${pathname}`)
}

/** Quick check that the opencode server is listening (no HTTP request involved). */
export function probeServer(timeoutMs = 1500) {
  return new Promise((resolve) => {
    const socket = connect({ host: SERVER_HOST, port: SERVER_PORT })
    const done = (up) => { socket.removeAllListeners(); socket.destroy(); resolve(up) }
    socket.setTimeout(timeoutMs, () => done(false))
    socket.once('connect', () => done(true))
    socket.once('error', () => done(false))
  })
}

/** Strip anything that looks like a secret from error text. */
function scrub(text) {
  return String(text)
    .replace(/(password|token|authorization|api[-_]?key|secret)(["'\s:=]+)[^\s"',}]+/gi, '$1$2<redacted>')
    .replace(/Basic\s+[A-Za-z0-9+/=]{8,}/g, 'Basic <redacted>')
    .slice(0, 600)
}

/**
 * Perform one GET against the opencode server through the CLI.
 * @param {string} path - API path with its query string.
 * @param {{cliPath?: string, cwd?: string, signal?: AbortSignal}} [opts]
 * @returns {Promise<any>} parsed JSON response.
 */
export async function apiGet(path, opts = {}) {
  assertPath(path)
  if (!(await probeServer())) {
    throw new ObserverError('server-down', `the opencode server does not answer on ${SERVER_HOST}:${SERVER_PORT} — start the OpenCode app`)
  }
  const cli = opts.cliPath || DEFAULT_CLI
  return new Promise((resolve, reject) => {
    execFile(cli, ['api', 'get', path], {
      timeout: TIMEOUT_MS,
      maxBuffer: MAX_BUFFER,
      windowsHide: true,
      shell: false,
      encoding: 'utf8',
      cwd: opts.cwd,
      signal: opts.signal,
      env: { ...process.env, NO_COLOR: '1' },
    }, (error, stdout, stderr) => {
      if (error) {
        if (error.code === 'ENOENT') return reject(new ObserverError('cli-missing', `opencode-cli not found: ${cli}`))
        if (error.killed || error.signal === 'SIGTERM') return reject(new ObserverError('timeout', 'opencode-cli did not answer within 10 s'))
        if (error.name === 'AbortError') return reject(new ObserverError('aborted', 'request aborted'))
        const body = String(stdout || '').trim()
        const status = /HTTP (\d{3})/.exec(String(stderr))?.[1]
        let message = scrub(stderr || error.message)
        try { message = scrub(JSON.parse(body).message || message) } catch { /* body is not JSON */ }
        return reject(new ObserverError(status === '404' ? 'not-found' : 'api-error', `${status ? `HTTP ${status}: ` : ''}${message}`))
      }
      try {
        resolve(JSON.parse(stdout))
      } catch {
        reject(new ObserverError('bad-json', 'the opencode-cli response is not JSON'))
      }
    })
  })
}
