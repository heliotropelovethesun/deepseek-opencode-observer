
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
