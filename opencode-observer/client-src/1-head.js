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
