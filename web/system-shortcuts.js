// One-click OS shortcuts the local machine usually swallows before the
// browser sees them (Cmd+Tab, Mission Control, Spaces, trackpad swipes).
// Codes are sent literally to the host, bypassing Ctrl/Cmd swapping.
//
// Each shortcut also has a viewer hotkey, Ctrl+Alt+Shift (⌃⌥⇧) + `hotkey` by
// default. macOS and Windows match system shortcuts on the exact modifier
// set, so this triple-modifier chord reaches the page instead of the local
// OS. Users can rebind any hotkey; overrides are stored per browser.
//
// Modifier bits (physical keys, before any Ctrl/Cmd swap):
// Shift=1, Ctrl=2, Alt=4, Meta=8.
export const VIEWER_HOTKEY_MODS = 1 | 2 | 4;
export const HUD_TOGGLE_ID = 'hudToggle';
const STORAGE_KEY = 'tailremote.shortcutHotkeys';

const MAC = [
  { id: 'missionControl', label: 'shortcuts.missionControl', mods: ['ControlLeft'], key: 'ArrowUp', hotkey: 'ArrowUp' },
  { id: 'appWindows', label: 'shortcuts.appWindows', mods: ['ControlLeft'], key: 'ArrowDown', hotkey: 'ArrowDown' },
  { id: 'switchApp', label: 'shortcuts.switchApp', mods: ['MetaLeft'], key: 'Tab', hotkey: 'Tab' },
  { id: 'showDesktop', label: 'shortcuts.showDesktop', mods: [], key: 'F11', hotkey: 'KeyD' },
  { id: 'prevSpace', label: 'shortcuts.prevSpace', mods: ['ControlLeft'], key: 'ArrowLeft', hotkey: 'ArrowLeft' },
  { id: 'nextSpace', label: 'shortcuts.nextSpace', mods: ['ControlLeft'], key: 'ArrowRight', hotkey: 'ArrowRight' },
  { id: 'spotlight', label: 'shortcuts.spotlight', mods: ['MetaLeft'], key: 'Space', hotkey: 'Space' },
];

const WINDOWS = [
  { id: 'taskView', label: 'shortcuts.taskView', mods: ['MetaLeft'], key: 'Tab', hotkey: 'ArrowUp' },
  { id: 'switchApp', label: 'shortcuts.switchApp', mods: ['AltLeft'], key: 'Tab', hotkey: 'Tab' },
  { id: 'showDesktop', label: 'shortcuts.showDesktop', mods: ['MetaLeft'], key: 'KeyD', hotkey: 'KeyD' },
  { id: 'prevDesktop', label: 'shortcuts.prevDesktop', mods: ['ControlLeft', 'MetaLeft'], key: 'ArrowLeft', hotkey: 'ArrowLeft' },
  { id: 'nextDesktop', label: 'shortcuts.nextDesktop', mods: ['ControlLeft', 'MetaLeft'], key: 'ArrowRight', hotkey: 'ArrowRight' },
  { id: 'start', label: 'shortcuts.start', mods: [], key: 'MetaLeft', hotkey: 'Space' },
];

const HUD_TOGGLE = { id: HUD_TOGGLE_ID, label: 'shortcuts.hudToggle', hotkey: 'KeyH' };

export function systemShortcutsFor(platform) {
  if (platform === 'macos') return MAC;
  if (platform === 'windows') return WINDOWS;
  return [];
}

// Shortcuts plus the floating-bar toggle: everything that owns a hotkey.
export function hotkeyActionsFor(platform) {
  const list = systemShortcutsFor(platform);
  return list.length ? [...list, HUD_TOGGLE] : [];
}

// ---- Overrides -------------------------------------------------------------

const MODIFIER_CODES = new Set([
  'ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight', 'AltLeft', 'AltRight',
  'MetaLeft', 'MetaRight', 'CapsLock', 'Fn', 'FnLock', 'OSLeft', 'OSRight',
]);

function defaultStorage() {
  try { return globalThis.localStorage || null; } catch { return null; }
}

let cache = null;
let cacheStorage = null;

function isBinding(b) {
  return b && Number.isInteger(b.mods) && b.mods > 0 && b.mods <= 15 &&
    typeof b.code === 'string' && b.code.length > 0 && b.code.length <= 32 && !MODIFIER_CODES.has(b.code);
}

// { "<platform>.<id>": { mods, code } }
export function getHotkeyOverrides(storage = defaultStorage()) {
  if (cache && cacheStorage === storage) return cache;
  let parsed = {};
  try { parsed = JSON.parse(storage?.getItem(STORAGE_KEY) || '{}') || {}; } catch {}
  const clean = {};
  for (const [k, v] of Object.entries(parsed)) {
    if (typeof k === 'string' && isBinding(v)) clean[k] = { mods: v.mods, code: v.code };
  }
  cache = clean;
  cacheStorage = storage;
  return cache;
}

function writeOverrides(next, storage) {
  cache = next;
  cacheStorage = storage;
  try {
    if (Object.keys(next).length) storage?.setItem(STORAGE_KEY, JSON.stringify(next));
    else storage?.removeItem(STORAGE_KEY);
  } catch {}
}

export function defaultBinding(action) {
  return { mods: VIEWER_HOTKEY_MODS, code: action.hotkey };
}

export function bindingFor(platform, action, overrides = getHotkeyOverrides()) {
  return overrides[platform + '.' + action.id] || defaultBinding(action);
}

// Returns null when ok, otherwise an error key with optional vars.
export function validateBinding(platform, id, binding, overrides = getHotkeyOverrides()) {
  if (!binding || MODIFIER_CODES.has(binding.code)) return { error: 'shortcuts.errNeedKey' };
  if (!Number.isInteger(binding.mods) || (binding.mods & 0x0f) === 0) return { error: 'shortcuts.errNeedModifier' };
  if ((binding.mods & 0x0f) === 1) return { error: 'shortcuts.errNeedModifier' }; // Shift alone types text
  for (const action of hotkeyActionsFor(platform)) {
    if (action.id === id) continue;
    const other = bindingFor(platform, action, overrides);
    if (other.code === binding.code && other.mods === (binding.mods & 0x0f)) {
      return { error: 'shortcuts.errConflict', label: action.label };
    }
  }
  return null;
}

export function setHotkeyOverride(platform, id, binding, storage = defaultStorage()) {
  const current = getHotkeyOverrides(storage);
  const action = hotkeyActionsFor(platform).find((a) => a.id === id);
  if (!action) return { error: 'shortcuts.errNeedKey' };
  const normalized = { mods: binding.mods & 0x0f, code: binding.code };
  const problem = validateBinding(platform, id, normalized, current);
  if (problem) return problem;
  const next = { ...current };
  const def = defaultBinding(action);
  if (def.mods === normalized.mods && def.code === normalized.code) delete next[platform + '.' + id];
  else next[platform + '.' + id] = normalized;
  writeOverrides(next, storage);
  return null;
}

export function resetHotkeyOverride(platform, id, storage = defaultStorage()) {
  const next = { ...getHotkeyOverrides(storage) };
  delete next[platform + '.' + id];
  writeOverrides(next, storage);
}

export function resetAllHotkeys(platform, storage = defaultStorage()) {
  const next = { ...getHotkeyOverrides(storage) };
  for (const k of Object.keys(next)) if (k.startsWith(platform + '.')) delete next[k];
  writeOverrides(next, storage);
}

// ---- Matching & labels -----------------------------------------------------

// Returns the action (shortcut or HUD toggle) bound to this key event, or null.
export function matchViewerHotkey(platform, code, rawMods, overrides = getHotkeyOverrides()) {
  const mods = rawMods & 0x0f;
  if (!mods) return null;
  for (const action of hotkeyActionsFor(platform)) {
    const b = bindingFor(platform, action, overrides);
    if (b.code === code && b.mods === mods) return action;
  }
  return null;
}

const KEY_GLYPHS = {
  ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Tab: '⇥', Space: '␣',
  Enter: '↩', Escape: 'Esc', Backspace: '⌫', Delete: '⌦', Backquote: '`', Minus: '-',
  Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Semicolon: ';',
  Quote: "'", Comma: ',', Period: '.', Slash: '/',
};

function keyName(code) {
  return KEY_GLYPHS[code] || code.replace(/^Key/, '').replace(/^Digit/, '').replace(/^Numpad/, 'Num ');
}

export function bindingLabel(binding, macClient) {
  const m = binding.mods;
  if (macClient) {
    return (m & 2 ? '⌃' : '') + (m & 4 ? '⌥' : '') + (m & 1 ? '⇧' : '') + (m & 8 ? '⌘' : '') + keyName(binding.code);
  }
  const parts = [];
  if (m & 2) parts.push('Ctrl');
  if (m & 4) parts.push('Alt');
  if (m & 1) parts.push('Shift');
  if (m & 8) parts.push('Win');
  parts.push(keyName(binding.code));
  return parts.join('+');
}

// Kept for callers that only know the default hotkey code.
export function hotkeyLabel(code, macClient) {
  return bindingLabel({ mods: VIEWER_HOTKEY_MODS, code }, macClient);
}

export function isModifierCode(code) {
  return MODIFIER_CODES.has(code);
}
