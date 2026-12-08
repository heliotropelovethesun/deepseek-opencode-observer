/**
 * Client half of opencode-observer: a global "Opencode" tab in the main column.
 * Assembled from client-src/*.js into client.js by build-client.mjs.
 * Data comes only from the host routes /opencode-observer/* (GET only).
 */
window.__ModuleLoader__.load({
  id: '@local/opencode-observer',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useState, useEffect, useRef, useCallback, useSyncExternalStore } = React;

    const NS = 'opencodeObserver';
    const PANEL_ID = 'opencode';
    const SESSIONS_ROUTE = 'opencode-observer/sessions';
    const SESSION_ROUTE = 'opencode-observer/session/';
    const ACTIVE_MS = 2000;
    const IDLE_MS = 10000;
    const CUT = 200;

    const ru = {
      panel: 'Opencode', title: 'Сессии opencode', readonly: 'только чтение',
      allProjects: 'Все проекты', refresh: 'Обновить', loading: 'Загрузка…',
      empty: 'Сессий нет', pick: 'Выберите сессию слева',
      serverDown: 'opencode не запущен: сервер 127.0.0.1:28894 не отвечает. Запустите приложение OpenCode — опрос продолжится.',
      error: 'Ошибка: {message}', stale: 'Показана выборка от {time}',
      updated: 'Обновлено {time}', busy: 'Идёт работа', idle: 'простаивает',
      succeeded: 'успешно', failed: 'ошибка', interrupted: 'прервано',
      user: 'Пользователь', assistant: 'Ассистент', system: 'Система', shell: 'Shell', event: 'Событие', unknown: 'Неизвестно',
      reasoning: 'Рассуждение', input: 'Вход', output: 'Результат', more: 'Показать полностью', less: 'Свернуть',
      truncatedServer: '(обрезано, всего {n} симв.)', olderHidden: 'Показаны последние 200 сообщений',
      totals: 'Итого', tokIn: 'вход', tokOut: 'выход', tokReason: 'рассуждения', tokCache: 'кэш',
      cost: 'стоимость', messages: 'сообщений', agent: 'агент', model: 'модель',
    };
    const en = {
      panel: 'Opencode', title: 'Opencode sessions', readonly: 'read-only',
      allProjects: 'All projects', refresh: 'Refresh', loading: 'Loading…',
      empty: 'No sessions', pick: 'Select a session on the left',
      serverDown: 'opencode is not running: 127.0.0.1:28894 does not answer. Start the OpenCode app; polling continues.',
      error: 'Error: {message}', stale: 'Showing data from {time}',
      updated: 'Updated {time}', busy: 'Working', idle: 'idle',
      succeeded: 'succeeded', failed: 'failed', interrupted: 'interrupted',
      user: 'User', assistant: 'Assistant', system: 'System', shell: 'Shell', event: 'Event', unknown: 'Unknown',
      reasoning: 'Reasoning', input: 'Input', output: 'Result', more: 'Show all', less: 'Collapse',
      truncatedServer: '(truncated, {n} chars total)', olderHidden: 'Showing the last 200 messages',
      totals: 'Totals', tokIn: 'input', tokOut: 'output', tokReason: 'reasoning', tokCache: 'cache',
      cost: 'cost', messages: 'messages', agent: 'agent', model: 'model',
    };

    const pad = (n) => String(n).padStart(2, '0');
    const fmtTime = (ms) => {
      if (!ms) return '—';
      const d = new Date(ms);
      return `${pad(d.getDate())}.${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
    };
    const fmtCost = (c) => `$${(c || 0).toFixed(4)}`;
    const fmtNum = (n) => (n || 0).toLocaleString();

    async function getJson(url, signal) {
      const res = await fetch(url, { method: 'GET', credentials: 'same-origin', cache: 'no-store', signal });
      let body = null;
      try { body = await res.json(); } catch { body = null; }
      if (!res.ok) {
        const err = new Error(body?.error?.message || `HTTP ${res.status}`);
        err.code = body?.error?.code || `http-${res.status}`;
        throw err;
      }
      return body;
    }

    /**
     * Polling as a setTimeout chain: the next request starts only after the previous one
     * finished, so requests never pile up.
     * On error the data is kept: the last successful snapshot stays on screen.
     * @param {string|null} url - address; null disables polling.
     * @param {(data:any)=>number} intervalOf - interval derived from the latest data.
     */
    function usePoll(url, intervalOf) {
      const [state, setState] = useState({ data: null, error: null, fetchedAt: 0, loading: Boolean(url) });
      const intervalRef = useRef(intervalOf);
      intervalRef.current = intervalOf;
      const kick = useRef(() => {});

      useEffect(() => {
        setState({ data: null, error: null, fetchedAt: 0, loading: Boolean(url) });
        if (!url) return undefined;
        let alive = true;
        let timer = 0;
        let ctrl = null;
        let last = null;
        const schedule = (ms) => { clearTimeout(timer); if (alive) timer = setTimeout(tick, ms); };
        async function tick() {
          if (!alive) return;
          // Hidden browser tab: do not touch the CLI, retry later.
          if (document.visibilityState === 'hidden') return schedule(IDLE_MS);
          ctrl = new AbortController();
          try {
            const data = await getJson(url, ctrl.signal);
            if (!alive) return;
            last = data;
            setState({ data, error: null, fetchedAt: Date.now(), loading: false });
          } catch (e) {
            if (!alive || e?.name === 'AbortError') return;
            setState((s) => ({ ...s, error: { code: e.code || 'network', message: e.message }, loading: false }));
          }
          schedule(intervalRef.current(last));
        }
        kick.current = () => { if (ctrl) ctrl.abort(); schedule(0); };
        tick();
        return () => { alive = false; clearTimeout(timer); if (ctrl) ctrl.abort(); kick.current = () => {}; };
      }, [url]);

      const refresh = useCallback(() => kick.current(), []);
      return [state, refresh];
    }

    /** Subscription to the active locale so labels switch without a reload. */
    function useT(ctx) {
      useSyncExternalStore(
        (fn) => ctx.locale.subscribe(fn),
        () => ctx.locale.getSnapshot(),
      );
      return ctx.locale.bind(NS);
    }

    /** Status line: error, server down, stale data. */
    function StatusLine({ t, state }) {
      const { error, fetchedAt, loading, data } = state;
      if (loading && !data) return h('div', { className: 'oco-status' }, t('loading'));
      if (error) {
        const msg = error.code === 'server-down' ? t('serverDown') : t('error', { message: error.message });
        return h('div', { className: 'oco-status oco-status-err', role: 'status' },
          msg, fetchedAt ? h('span', { className: 'oco-muted' }, ' · ', t('stale', { time: fmtTime(fetchedAt) })) : null);
      }
      return fetchedAt ? h('div', { className: 'oco-status oco-muted' }, t('updated', { time: fmtTime(fetchedAt) })) : null;
    }

    /** Session status marker; busy gets an animated dot. */
    function StatusBadge({ t, status }) {
      const cls = status === 'busy' ? 'oco-badge oco-busy' : status === 'failed' ? 'oco-badge oco-failed' : status === 'succeeded' ? 'oco-badge oco-ok' : 'oco-badge';
      return h('span', { className: cls }, status === 'busy' ? h('span', { className: 'oco-dot', 'aria-hidden': true }) : null, t(status) || status);
    }

    /** Left column: session list, newest first. */
    function SessionList({ t, sessions, selected, onSelect }) {
      if (!sessions) return null;
      if (sessions.length === 0) return h('div', { className: 'oco-empty' }, t('empty'));
      return h('ul', { className: 'oco-list', role: 'listbox', 'aria-label': t('title') },
        sessions.map((s) => h('li', {
          key: s.id,
          role: 'option',
          tabIndex: 0,
          'aria-selected': s.id === selected,
          className: 'oco-item' + (s.id === selected ? ' oco-item-sel' : ''),
          onClick: () => onSelect(s.id),
          onKeyDown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(s.id); } },
          title: s.id,
        },
        h('div', { className: 'oco-item-title' }, s.title),
        h('div', { className: 'oco-item-meta' },
          h(StatusBadge, { t, status: s.status }),
          h('span', null, s.agent || '—'),
          h('span', { className: 'oco-muted' }, fmtTime(s.updated))),
        h('div', { className: 'oco-item-meta oco-muted' },
          h('span', null, s.model || '—'),
          h('span', null, fmtCost(s.cost))))));
    }

    /** Collapsed long text: first ~200 characters, expands on click. */
    function Clip({ t, text, truncated, mono }) {
      const [open, setOpen] = useState(false);
      const value = text || '';
      const long = value.length > CUT;
      const shown = open || !long ? value : value.slice(0, CUT) + '…';
      return h('div', { className: mono ? 'oco-pre' : 'oco-text' },
        shown,
        long ? h('button', { type: 'button', className: 'oco-link', onClick: () => setOpen(!open) }, open ? t('less') : t('more')) : null,
        open && truncated ? h('div', { className: 'oco-muted' }, t('truncatedServer', { n: fmtNum(truncated) })) : null);
    }

    function ToolPart({ t, p }) {
      const cls = p.status === 'error' ? 'oco-tool oco-tool-err' : 'oco-tool';
      return h('div', { className: cls },
        h('div', { className: 'oco-tool-head' },
          h('span', { className: 'oco-tool-name' }, p.name),
          h('span', { className: 'oco-muted' }, p.status)),
        h('div', { className: 'oco-tool-label oco-muted' }, t('input')),
        h(Clip, { t, text: p.input, truncated: p.inputTruncated, mono: true }),
        h('div', { className: 'oco-tool-label oco-muted' }, t('output')),
        h(Clip, { t, text: p.output, truncated: p.truncated, mono: true }));
    }

    function Part({ t, p }) {
      if (p.kind === 'text') return h(Clip, { t, text: p.text, truncated: p.truncated });
      if (p.kind === 'reasoning') return h('div', { className: 'oco-reason' }, h('span', { className: 'oco-muted' }, t('reasoning'), ': '), h(Clip, { t, text: p.text, truncated: p.truncated }));
      if (p.kind === 'tool') return h(ToolPart, { t, p });
      return h('div', { className: 'oco-unknown' }, h('span', { className: 'oco-muted' }, `[${p.type}] `), h(Clip, { t, text: p.text, truncated: p.truncated, mono: true }));
    }

    function Message({ t, m }) {
      if (m.role === 'event') {
        return h('div', { className: 'oco-event' }, h('span', { className: 'oco-muted' }, fmtTime(m.time)), ' ', m.text);
      }
      return h('div', { className: `oco-msg oco-msg-${m.role}` },
        h('div', { className: 'oco-msg-head' },
          h('span', { className: 'oco-role' }, t(m.role) || m.role),
          m.agent ? h('span', { className: 'oco-muted' }, m.agent) : null,
          h('span', { className: 'oco-muted' }, fmtTime(m.time)),
          m.role === 'assistant' && m.tokens ? h('span', { className: 'oco-muted' }, `${fmtNum(m.tokens.input)}→${fmtNum(m.tokens.output)} · ${fmtCost(m.cost)}`) : null),
        (m.parts || []).map((p, i) => h(Part, { key: i, t, p })));
    }

    function Totals({ t, s, count }) {
      const tk = s.tokens;
      return h('div', { className: 'oco-totals' },
        h('b', null, t('totals'), ': '),
        `${t('tokIn')} ${fmtNum(tk.input)} · ${t('tokOut')} ${fmtNum(tk.output)} · ${t('tokReason')} ${fmtNum(tk.reasoning)} · ${t('tokCache')} ${fmtNum(tk.cacheRead)}/${fmtNum(tk.cacheWrite)} · ${t('cost')} ${fmtCost(s.cost)} · ${t('messages')} ${count}`);
    }

    /** Right column: the selected session's transcript with 2/10 s auto-polling. */
    function Transcript({ t, id }) {
      const url = id ? SESSION_ROUTE + encodeURIComponent(id) : null;
      const [state, refresh] = usePoll(url, (d) => (d?.session?.status === 'busy' ? ACTIVE_MS : IDLE_MS));
      const scroller = useRef(null);
      const stick = useRef(true);
      const data = state.data;
      const lastId = data?.messages?.length ? data.messages[data.messages.length - 1].id : '';

      // Auto-scroll to the bottom only if the user was already at the bottom edge.
      useEffect(() => {
        const el = scroller.current;
        if (el && stick.current) el.scrollTop = el.scrollHeight;
      }, [lastId, id]);
      useEffect(() => { stick.current = true; }, [id]);

      if (!id) return h('div', { className: 'oco-empty' }, t('pick'));
      const s = data?.session;
      return h('div', { className: 'oco-tr' },
        h('div', { className: 'oco-tr-head' },
          h('div', { className: 'oco-tr-title' }, s ? s.title : id),
          s ? h('div', { className: 'oco-item-meta' },
            h(StatusBadge, { t, status: s.status }),
            s.status === 'busy' ? h('span', { className: 'oco-working' }, t('busy')) : null,
            h('span', null, `${t('agent')}: ${s.agent || '—'}`),
            h('span', null, `${t('model')}: ${s.model || '—'}`),
            h('span', { className: 'oco-muted', title: s.directory }, s.id)) : null,
          h('div', { className: 'oco-row' },
            h(StatusLine, { t, state }),
            h('button', { type: 'button', className: 'oco-btn', onClick: refresh }, t('refresh')))),
        h('div', {
          className: 'oco-tr-body',
          ref: scroller,
          onScroll: (e) => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40; },
        },
        data?.hasOlder ? h('div', { className: 'oco-muted oco-center' }, t('olderHidden')) : null,
        (data?.messages || []).map((m) => h(Message, { key: m.id, t, m }))),
        s ? h(Totals, { t, s, count: data.messages.length }) : null);
    }

    const CSS = `
.oco-page{display:flex;flex-direction:column;height:100%;min-height:0;color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-base);font-size:13px}
.oco-top{display:flex;align-items:center;gap:12px;padding:12px 16px;border-bottom:1px solid var(--dsw-alias-border-l2)}
.oco-top h1{font-size:16px;font-weight:600;margin:0}
.oco-cols{display:flex;flex:1;min-height:0}
.oco-left{width:320px;min-width:240px;border-right:1px solid var(--dsw-alias-border-l2);display:flex;flex-direction:column;min-height:0}
.oco-left .oco-status{padding:6px 12px}
.oco-list{list-style:none;margin:0;padding:4px;overflow:auto;flex:1}
.oco-item{padding:8px 10px;border-radius:8px;cursor:pointer;display:flex;flex-direction:column;gap:3px;outline:none}
.oco-item:hover,.oco-item:focus-visible{background:var(--dsw-alias-interactive-bg-hover)}
.oco-item-sel{background:var(--dsw-alias-interactive-bg-active)}
.oco-item-title{font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.oco-item-meta{display:flex;flex-wrap:wrap;gap:8px;align-items:center;font-size:12px;color:var(--dsw-alias-label-secondary)}
.oco-muted{color:var(--dsw-alias-label-tertiary)}
.oco-badge{display:inline-flex;align-items:center;gap:4px;padding:0 6px;border-radius:6px;border:1px solid var(--dsw-alias-border-l3);font-size:11px;line-height:18px}
.oco-ok{color:var(--dsw-alias-state-success-primary)}
.oco-failed{color:var(--dsw-alias-state-error-primary)}
.oco-busy{color:var(--dsw-alias-state-business-primary)}
.oco-dot{width:6px;height:6px;border-radius:50%;background:currentColor;animation:oco-pulse 1.2s ease-in-out infinite}
.oco-working{color:var(--dsw-alias-state-business-primary);font-weight:500}
@keyframes oco-pulse{0%,100%{opacity:1}50%{opacity:.25}}
@media (prefers-reduced-motion:reduce){.oco-dot{animation:none}}
.oco-right{flex:1;min-width:0;display:flex;flex-direction:column;min-height:0}
.oco-tr{display:flex;flex-direction:column;height:100%;min-height:0}
.oco-tr-head{padding:10px 16px;border-bottom:1px solid var(--dsw-alias-border-l2);display:flex;flex-direction:column;gap:4px}
.oco-tr-title{font-size:14px;font-weight:600}
.oco-row{display:flex;align-items:center;gap:12px;justify-content:space-between}
.oco-tr-body{flex:1;overflow:auto;padding:12px 16px;display:flex;flex-direction:column;gap:10px}
.oco-msg{border:1px solid var(--dsw-alias-border-l3);border-radius:10px;padding:8px 12px;display:flex;flex-direction:column;gap:6px;background:var(--dsw-alias-bg-layer-1)}
.oco-msg-user{border-color:var(--dsw-alias-state-business-primary)}
.oco-msg-head{display:flex;gap:10px;align-items:baseline;font-size:12px}
.oco-role{font-weight:600}
.oco-text{white-space:pre-wrap;word-break:break-word;line-height:1.5}
.oco-pre{white-space:pre-wrap;word-break:break-all;font-family:ui-monospace,Consolas,monospace;font-size:12px;background:var(--dsw-alias-bg-layer-2);border-radius:6px;padding:4px 8px}
.oco-reason{color:var(--dsw-alias-label-secondary);font-style:italic}
.oco-tool{border-left:3px solid var(--dsw-alias-border-l4);padding-left:8px;display:flex;flex-direction:column;gap:2px}
.oco-tool-err{border-left-color:var(--dsw-alias-state-error-primary)}
.oco-tool-head{display:flex;gap:8px;align-items:baseline}
.oco-tool-name{font-family:ui-monospace,Consolas,monospace;font-weight:600}
.oco-tool-label{font-size:11px}
.oco-event{font-size:12px;color:var(--dsw-alias-label-secondary);text-align:center}
.oco-totals{padding:8px 16px;border-top:1px solid var(--dsw-alias-border-l2);font-size:12px;color:var(--dsw-alias-label-secondary)}
.oco-status{font-size:12px}
.oco-status-err{color:var(--dsw-alias-state-error-primary)}
.oco-empty,.oco-center{padding:24px;text-align:center;color:var(--dsw-alias-label-tertiary)}
.oco-link{background:none;border:0;padding:0 0 0 6px;color:var(--dsw-alias-brand-primary);cursor:pointer;font:inherit;font-size:12px}
.oco-btn{background:none;border:1px solid var(--dsw-alias-border-l3);border-radius:6px;padding:2px 10px;color:var(--dsw-alias-label-primary);cursor:pointer;font:inherit;font-size:12px}
.oco-btn:hover{background:var(--dsw-alias-interactive-bg-hover)}
.oco-switch{display:inline-flex;align-items:center;gap:6px;font-size:12px;cursor:pointer;color:var(--dsw-alias-label-secondary)}
.oco-tag{font-size:11px;color:var(--dsw-alias-label-tertiary);border:1px solid var(--dsw-alias-border-l3);border-radius:6px;padding:0 6px}
.oco-spacer{flex:1}
`;

    /** Sidebar tab icon: a terminal window with an eye. */
    function PanelIcon({ size }) {
      const s = size || 16;
      return h('svg', { width: s, height: s, viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', strokeWidth: 1.3, 'aria-hidden': true },
        h('rect', { x: 1.5, y: 2.5, width: 13, height: 11, rx: 2 }),
        h('path', { d: 'M4 6l2 1.5L4 9', strokeLinecap: 'round', strokeLinejoin: 'round' }),
        h('path', { d: 'M8 10h4', strokeLinecap: 'round' }));
    }

    /** The tab page. Session selection and the project switch live in the apply closure and survive navigation. */
    function makePage(ctx, memory) {
      return function OpencodePage() {
        const t = useT(ctx);
        const [all, setAll] = useState(memory.all);
        const [selected, setSelected] = useState(memory.selected);
        useEffect(() => { memory.all = all; memory.selected = selected; }, [all, selected]);
        const url = `${SESSIONS_ROUTE}?limit=100&all=${all ? 1 : 0}`;
        const [state, refresh] = usePoll(url, (d) => (d?.sessions?.some((s) => s.status === 'busy') ? ACTIVE_MS : IDLE_MS));
        return h('div', { className: 'oco-page' },
          h('style', null, CSS),
          h('div', { className: 'oco-top' },
            h('h1', null, t('title')),
            h('span', { className: 'oco-tag' }, t('readonly')),
            h('span', { className: 'oco-spacer' }),
            h('label', { className: 'oco-switch' },
              h('input', { type: 'checkbox', role: 'switch', 'aria-checked': all, checked: all, onChange: (e) => setAll(e.target.checked) }),
              t('allProjects')),
            h('button', { type: 'button', className: 'oco-btn', onClick: refresh }, t('refresh'))),
          h('div', { className: 'oco-cols' },
            h('div', { className: 'oco-left' },
              h(StatusLine, { t, state }),
              h(SessionList, { t, sessions: state.data?.sessions, selected, onSelect: setSelected })),
            h('div', { className: 'oco-right' }, h(Transcript, { key: selected || 'none', t, id: selected }))));
      };
    }

    return {
      inject: ['slots', 'locale', 'layout'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { ru, en }), 'opencode-observer: dictionaries');
        const t = ctx.locale.bind(NS);
        const memory = { all: false, selected: null };
        const Page = makePage(ctx, memory);
        ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: PANEL_ID, locale: NS }, Page));
        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist', id: PANEL_ID, order: 50, label: () => t('panel'), locale: NS,
        }, PanelIcon));
      },
    };
  },
});
