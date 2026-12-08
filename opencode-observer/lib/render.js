/** Plain-text rendering of opencode sessions for the model (the opencode_observer tool). */

const STATUS = { busy: 'running', idle: 'idle', succeeded: 'succeeded', failed: 'failed', interrupted: 'aborted' }

const pad = (n) => String(n).padStart(2, '0')
/** Local time as YYYY-MM-DD HH:MM:SS. */
export function fmtTime(ms) {
  if (!ms) return '—'
  const d = new Date(ms)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}
const fmtCost = (c) => `$${(c || 0).toFixed(4)}`
const short = (s, n) => {
  const t = String(s ?? '').replace(/\s+/g, ' ').trim()
  return t.length > n ? `${t.slice(0, n)}… [+${t.length - n} chars]` : t
}

export function renderSessionList(list, scope) {
  if (list.length === 0) return `No opencode sessions found (${scope}).`
  const rows = list.map(s => `- ${s.id} | ${fmtTime(s.updated)} | ${STATUS[s.status] || s.status} | ${s.agent || '—'} | ${s.model || '—'} | ${fmtCost(s.cost)} | ${short(s.title, 80)}`)
  return [`opencode sessions (${scope}), newest first — id | updated | status | agent | model | cost | title:`, ...rows].join('\n')
}

export function renderTranscript(t, lastN) {
  const s = t.session
  const msgs = t.messages.slice(-lastN)
  const omitted = t.messages.length - msgs.length
  const out = [
    `Session ${s.id}: "${s.title}"`,
    `Agent: ${s.agent || '—'}; model: ${s.model || '—'}; status: ${STATUS[s.status] || s.status}; directory: ${s.directory || '—'}`,
    `Created ${fmtTime(s.created)}, updated ${fmtTime(s.updated)}.`,
  ]
  if (omitted > 0 || t.hasOlder) out.push(`(showing the last ${msgs.length} messages${t.hasOlder ? '; older ones exist in this session and were not loaded' : `; ${omitted} skipped`})`)
  out.push('')
  for (const m of msgs) {
    const head = `[${fmtTime(m.time)}] ${m.role}${m.agent ? ` (${m.agent})` : ''}`
    if (m.text !== undefined && !m.parts) { out.push(`${head}: ${m.text}`); continue }
    const lines = []
    for (const p of m.parts || []) {
      if (p.kind === 'text') lines.push(short(p.text, 1500))
      else if (p.kind === 'reasoning') lines.push(`(reasoning) ${short(p.text, 300)}`)
      else if (p.kind === 'tool') lines.push(`→ ${p.name} [${p.status}] input: ${short(p.input, 200)}\n  ← ${short(p.output, 200) || '(empty)'}`)
      else lines.push(`(${p.type}) ${short(p.text, 200)}`)
    }
    out.push(`${head}:\n${lines.join('\n')}`)
  }
  const tk = s.tokens
  out.push('', `Totals: input ${tk.input}, output ${tk.output}, reasoning ${tk.reasoning}, cache read ${tk.cacheRead}/write ${tk.cacheWrite}; cost ${fmtCost(s.cost)}.`)
  return out.join('\n')
}
