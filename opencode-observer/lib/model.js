/**
 * Normalizes opencode API responses into compact structures for the panel and the tool.
 * Unknown message and part types are not dropped: they surface as `unknown` together with
 * the original type name, so a schema change stays visible instead of silently disappearing.
 */

import { apiGet, assertSessionId } from './cli.js'

/** Length cap for a single part in a host route response (guards against huge outputs). */
export const PART_CAP = 20_000
/** Maximum number of messages returned (the API cap is also 200). */
export const MESSAGE_LIMIT = 200

const cap = (s, n = PART_CAP) => {
  const text = typeof s === 'string' ? s : s === undefined || s === null ? '' : JSON.stringify(s)
  return text.length > n ? { text: text.slice(0, n), truncated: text.length } : { text, truncated: 0 }
}

const modelName = (m) => (m && typeof m === 'object' ? [m.providerID, m.id].filter(Boolean).join('/') + (m.variant && m.variant !== 'default' ? ` (${m.variant})` : '') : '')

/** Session status: busy when listed by /api/session/active or when time.busy > time.idle. */
export function sessionStatus(s, active) {
  const t = s.time || {}
  if (active && active[s.id]) return 'busy'
  if (typeof t.busy === 'number' && (typeof t.idle !== 'number' || t.busy > t.idle)) return 'busy'
  return s.outcome || 'idle'
}

/** Session card for the list. */
export function normalizeSession(s, active) {
  const tk = s.tokens || {}
  return {
    id: s.id,
    title: s.title || '(untitled)',
    agent: s.agent || '',
    model: modelName(s.model),
    status: sessionStatus(s, active),
    cost: typeof s.cost === 'number' ? s.cost : 0,
    tokens: { input: tk.input || 0, output: tk.output || 0, reasoning: tk.reasoning || 0, cacheRead: tk.cache?.read || 0, cacheWrite: tk.cache?.write || 0 },
    created: s.time?.created || 0,
    updated: s.time?.updated || s.time?.created || 0,
    archived: Boolean(s.time?.archived),
    parentID: s.parentID || null,
    directory: s.location?.directory || '',
  }
}

/** Tool result text taken from a Tool.Content array. */
function toolOutput(state) {
  if (!state) return ''
  if (state.status === 'error') {
    const err = state.error?.message || state.error?.name || JSON.stringify(state.error || {})
    const extra = Array.isArray(state.content) ? state.content.map(c => c.text ?? '').join('\n') : ''
    return [err, extra].filter(Boolean).join('\n')
  }
  if (!Array.isArray(state.content)) return ''
  return state.content.map(c => (typeof c?.text === 'string' ? c.text : c?.type === 'text' ? '' : `[${c?.type || 'data'}]`)).join('\n')
}

/** One part of an assistant response. */
function normalizePart(p) {
  if (p.type === 'text') return { kind: 'text', ...cap(p.text) }
  if (p.type === 'reasoning') return { kind: 'reasoning', ...cap(p.text) }
  if (p.type === 'tool') {
    const out = cap(toolOutput(p.state))
    const input = cap(p.state?.input ?? {}, 4000)
    return {
      kind: 'tool', name: p.name || '?', status: p.state?.status || 'unknown',
      input: input.text, inputTruncated: input.truncated,
      output: out.text, truncated: out.truncated,
      time: p.time?.created || 0, completed: p.time?.completed || 0,
    }
  }
  return { kind: 'unknown', type: String(p.type), ...cap(p, 2000) }
}

/** One session message in a common shape. */
export function normalizeMessage(m) {
  const base = { id: m.id, type: m.type, time: m.time?.created || 0 }
  switch (m.type) {
    case 'user':
      return { ...base, role: 'user', parts: [{ kind: 'text', ...cap(m.text) }], files: (m.files || []).length }
    case 'assistant':
      return {
        ...base, role: 'assistant', agent: m.agent || '', model: modelName(m.model),
        parts: (m.content || []).map(normalizePart), finish: m.finish || '',
        cost: m.cost || 0, tokens: m.tokens || null, completed: m.time?.completed || 0,
      }
    case 'idle':
      return { ...base, role: 'event', text: `turn finished: ${m.outcome}${m.error?.message ? ` — ${m.error.message}` : ''}`, outcome: m.outcome }
    case 'synthetic':
    case 'system':
    case 'skill':
      return { ...base, role: 'system', parts: [{ kind: 'text', ...cap(m.text ?? m.description ?? m.name ?? '') }] }
    case 'shell':
      return { ...base, role: 'shell', parts: [{ kind: 'tool', name: 'shell', status: m.status, input: m.command || '', inputTruncated: 0, ...(() => { const c = cap(m.output?.output); return { output: c.text, truncated: c.truncated } })() }] }
    case 'compaction':
      return { ...base, role: 'event', text: `context compaction: ${m.status || m.state || ''}` }
    case 'agent-switched':
      return { ...base, role: 'event', text: `agent: ${m.previous || '?'} → ${m.agent}` }
    case 'model-switched':
      return { ...base, role: 'event', text: `model: ${modelName(m.previous) || '?'} → ${modelName(m.model)}` }
    case 'location-switched':
      return { ...base, role: 'event', text: 'working directory changed' }
    default:
      return { ...base, role: 'unknown', parts: [{ kind: 'unknown', type: String(m.type), ...cap(m, 2000) }] }
  }
}

/**
 * Session list, newest first.
 * By default mirrors `opencode session list`: root sessions only, archived ones included.
 * @param {{limit?: number, directory?: string, children?: boolean}} q
 */
export async function listSessions(q = {}, opts = {}) {
  const limit = Math.max(1, Math.min(200, Number(q.limit) || 50))
  const params = new URLSearchParams({ limit: String(limit), order: 'desc' })
  if (q.directory) params.set('directory', q.directory)
  if (!q.children) params.set('parentID', 'null')
  const [list, active] = await Promise.all([
    apiGet(`/api/session?${params}`, opts),
    apiGet('/api/session/active', opts).catch(() => ({ data: {} })),
  ])
  const act = active?.data || {}
  return (list?.data || []).map(s => normalizeSession(s, act))
}

/**
 * A session and its last messages (at most 200) in chronological order.
 * @param {string} id
 */
export async function getTranscript(id, opts = {}) {
  assertSessionId(id)
  const [info, page, active] = await Promise.all([
    apiGet(`/api/session/${id}`, opts),
    apiGet(`/api/session/${id}/message?limit=${MESSAGE_LIMIT}&order=desc`, opts),
    apiGet('/api/session/active', opts).catch(() => ({ data: {} })),
  ])
  const raw = info?.data ?? info
  const list = (page?.data || []).slice().reverse()
  return {
    session: normalizeSession(raw, active?.data || {}),
    messages: list.map(normalizeMessage),
    // A "previous" cursor means older messages exist beyond this page.
    hasOlder: list.length >= MESSAGE_LIMIT,
    fetchedAt: Date.now(),
  }
}
