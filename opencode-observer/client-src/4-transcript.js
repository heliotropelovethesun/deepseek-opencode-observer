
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
