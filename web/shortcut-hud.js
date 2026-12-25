import { t } from './i18n.js';
import { bindingFor, bindingLabel, systemShortcutsFor } from './system-shortcuts.js';

const VISIBLE_KEY = 'tailremote.shortcutHud';
const POS_KEY = 'tailremote.shortcutHudPos';

function readStorage(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}
function writeStorage(key, value) {
  try { localStorage.setItem(key, value); } catch {}
}

// Optional translucent floating bar of system shortcuts over the stream.
// Toggled from the Stream panel or with Ctrl+Alt+Shift+H. Buttons never take
// focus, so typing keeps going to the remote desktop.
export function installShortcutHud({ input, getHost, macClient }) {
  let visible = readStorage(VISIBLE_KEY) === '1';
  let platform = null;
  const listeners = new Set();

  const root = document.createElement('div');
  root.id = 'shortcutHud';
  root.setAttribute('role', 'toolbar');
  root.setAttribute('aria-label', t('shortcuts.section'));
  root.hidden = true;

  const keepFocus = (node) => {
    node.addEventListener('pointerdown', (e) => e.preventDefault());
    node.addEventListener('mousedown', (e) => e.preventDefault());
  };

  const grip = document.createElement('div');
  grip.className = 'shortcutHudGrip';
  grip.title = t('shortcuts.hudMove');
  grip.textContent = '⋮⋮';
  const buttons = document.createElement('div');
  buttons.className = 'shortcutHudButtons';
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'shortcutHudClose';
  close.textContent = '×';
  close.title = t('shortcuts.hudHide');
  close.setAttribute('aria-label', t('shortcuts.hudHide'));
  keepFocus(close);
  close.onclick = () => setVisible(false);
  root.append(grip, buttons, close);
  document.body.append(root);

  function applyPosition(pos) {
    if (!pos) {
      root.style.left = '50%';
      root.style.top = '';
      root.style.bottom = '24px';
      root.style.transform = 'translateX(-50%)';
      return;
    }
    const maxX = Math.max(0, window.innerWidth - root.offsetWidth);
    const maxY = Math.max(0, window.innerHeight - root.offsetHeight);
    root.style.left = Math.min(maxX, Math.max(0, pos.x)) + 'px';
    root.style.top = Math.min(maxY, Math.max(0, pos.y)) + 'px';
    root.style.bottom = '';
    root.style.transform = 'none';
  }
  function savedPosition() {
    try {
      const pos = JSON.parse(readStorage(POS_KEY) || 'null');
      return pos && Number.isFinite(pos.x) && Number.isFinite(pos.y) ? pos : null;
    } catch { return null; }
  }

  grip.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    const rect = root.getBoundingClientRect();
    const dx = e.clientX - rect.left;
    const dy = e.clientY - rect.top;
    grip.setPointerCapture?.(e.pointerId);
    const move = (ev) => applyPosition({ x: ev.clientX - dx, y: ev.clientY - dy });
    const up = () => {
      grip.removeEventListener('pointermove', move);
      grip.removeEventListener('pointerup', up);
      grip.removeEventListener('pointercancel', up);
      const r = root.getBoundingClientRect();
      writeStorage(POS_KEY, JSON.stringify({ x: Math.round(r.left), y: Math.round(r.top) }));
    };
    grip.addEventListener('pointermove', move);
    grip.addEventListener('pointerup', up);
    grip.addEventListener('pointercancel', up);
  });
  grip.addEventListener('dblclick', () => {
    writeStorage(POS_KEY, '');
    applyPosition(null);
  });
  window.addEventListener('resize', () => {
    if (!root.hidden) applyPosition(savedPosition());
  });

  function render() {
    const shortcuts = systemShortcutsFor(platform);
    buttons.replaceChildren();
    for (const s of shortcuts) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = t(s.label);
      b.title = bindingLabel(bindingFor(platform, s), macClient);
      b.dataset.shortcut = s.id;
      keepFocus(b);
      b.onclick = () => input.keyChord(s.mods, s.key);
      buttons.append(b);
    }
    root.hidden = !(visible && shortcuts.length);
    if (!root.hidden) applyPosition(savedPosition());
  }

  function setVisible(next) {
    visible = Boolean(next);
    writeStorage(VISIBLE_KEY, visible ? '1' : '0');
    render();
    for (const fn of listeners) fn(visible);
  }

  return {
    refresh() {
      platform = getHost()?.platform || null;
      render();
    },
    isVisible: () => visible,
    setVisible,
    toggle: () => setVisible(!visible),
    onChange(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}
