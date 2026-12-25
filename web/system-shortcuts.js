// One-click OS shortcuts the local machine usually swallows before the
// browser sees them (Cmd+Tab, Mission Control, Spaces, trackpad swipes).
// Codes are sent literally to the host, bypassing Ctrl/Cmd swapping.
//
// Each shortcut also has a viewer hotkey: Ctrl+Alt+Shift (⌃⌥⇧) + `hotkey`.
// macOS and Windows match system shortcuts on the exact modifier set, so
// this triple-modifier chord reaches the page instead of the local OS.
export const VIEWER_HOTKEY_MODS = 1 | 2 | 4; // Shift | Ctrl | Alt, no Meta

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

export function systemShortcutsFor(platform) {
  if (platform === 'macos') return MAC;
  if (platform === 'windows') return WINDOWS;
  return [];
}

// rawMods: Shift=1, Ctrl=2, Alt=4, Meta=8 (physical keys, before any swap).
export function matchViewerHotkey(platform, code, rawMods) {
  if ((rawMods & 0x0f) !== VIEWER_HOTKEY_MODS) return null;
  return systemShortcutsFor(platform).find((s) => s.hotkey === code) || null;
}

const HOTKEY_GLYPHS = { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Tab: '⇥', Space: '␣' };

export function hotkeyLabel(code, macClient) {
  const key = HOTKEY_GLYPHS[code] || code.replace(/^Key/, '');
  return (macClient ? '⌃⌥⇧' : 'Ctrl+Alt+Shift+') + key;
}
