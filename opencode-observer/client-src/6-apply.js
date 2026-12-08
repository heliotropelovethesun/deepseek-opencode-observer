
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
