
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
