// One-click OS shortcuts the local machine usually swallows before the
// browser sees them (Cmd+Tab, Mission Control, Spaces, trackpad swipes).
// Codes are sent literally to the host, bypassing Ctrl/Cmd swapping.
const MAC = [
  { id: 'missionControl', label: 'shortcuts.missionControl', mods: ['ControlLeft'], key: 'ArrowUp' },
  { id: 'appWindows', label: 'shortcuts.appWindows', mods: ['ControlLeft'], key: 'ArrowDown' },
  { id: 'switchApp', label: 'shortcuts.switchApp', mods: ['MetaLeft'], key: 'Tab' },
  { id: 'showDesktop', label: 'shortcuts.showDesktop', mods: [], key: 'F11' },
  { id: 'prevSpace', label: 'shortcuts.prevSpace', mods: ['ControlLeft'], key: 'ArrowLeft' },
  { id: 'nextSpace', label: 'shortcuts.nextSpace', mods: ['ControlLeft'], key: 'ArrowRight' },
  { id: 'spotlight', label: 'shortcuts.spotlight', mods: ['MetaLeft'], key: 'Space' },
];

const WINDOWS = [
  { id: 'taskView', label: 'shortcuts.taskView', mods: ['MetaLeft'], key: 'Tab' },
  { id: 'switchApp', label: 'shortcuts.switchApp', mods: ['AltLeft'], key: 'Tab' },
  { id: 'showDesktop', label: 'shortcuts.showDesktop', mods: ['MetaLeft'], key: 'KeyD' },
  { id: 'prevDesktop', label: 'shortcuts.prevDesktop', mods: ['ControlLeft', 'MetaLeft'], key: 'ArrowLeft' },
  { id: 'nextDesktop', label: 'shortcuts.nextDesktop', mods: ['ControlLeft', 'MetaLeft'], key: 'ArrowRight' },
  { id: 'start', label: 'shortcuts.start', mods: [], key: 'MetaLeft' },
];

export function systemShortcutsFor(platform) {
  if (platform === 'macos') return MAC;
  if (platform === 'windows') return WINDOWS;
  return [];
}
