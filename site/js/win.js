// Windows app: no title bar. Three small buttons in the corner; drag the window by any empty place at the top.
import { T } from './i18n.js';
(async () => {
  const K = window.__TAURI_INTERNALS__; if (!K || !K.invoke) return; const call = c => K.invoke('plugin:window|' + c, { label: 'main' });
  // the first message channel hides the page address and is refused, so let that try fail and use the second one
  const f = window.fetch; let bare; window.fetch = function (u, ...a) { return String(u && u.url || u).includes('ipc.localhost') ? Promise.reject(new Error('use messages')) : f.call(this, u, ...a); };
  try { bare = await call('is_decorated') === false; } catch (e) { bare = false; } window.fetch = f; if (!bare) return;
  const b = document.createElement('div'); b.className = 'winbar'; b.innerHTML = [['minimize', 'Minimise', 'M1 5.5h9'], ['toggle_maximize', 'Maximise', 'M1.5 1.5h8v8h-8z'], ['close', 'Close', 'M1 1l9 9M10 1l-9 9']].map(([c, l, d]) => `<button data-w="${c}" tabindex="-1" title="${T(l)}" aria-label="${T(l)}"><svg viewBox="0 0 11 11"><path d="${d}"/></svg></button>`).join('');
  document.body.append(b); document.documentElement.classList.add('frameless'); b.addEventListener('click', e => { const w = e.target.closest('button'); if (w) call(w.dataset.w).catch(() => {}); });
  document.addEventListener('mousedown', e => { if (e.button || e.clientY > 90 || !e.target.matches('.winbar,.top,.brand,.brand *,.clocks,.clocks *,#nav,main,html,body')) return; e.preventDefault(); call(e.detail === 2 ? 'toggle_maximize' : 'start_dragging').catch(() => {}); });
  dispatchEvent(new Event('resize'));
})();
