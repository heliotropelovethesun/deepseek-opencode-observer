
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
