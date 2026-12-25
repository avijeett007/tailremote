import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { systemShortcutsFor } from '../web/system-shortcuts.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const read = (rel) => fs.readFileSync(path.resolve(__dirname, rel), 'utf8');

const MOD_CODES = new Set(['ShiftLeft', 'ControlLeft', 'AltLeft', 'MetaLeft']);

test('macOS and Windows hosts get system shortcuts; others get none', () => {
  assert.ok(systemShortcutsFor('macos').length > 0);
  assert.ok(systemShortcutsFor('windows').length > 0);
  assert.deepEqual(systemShortcutsFor('linux'), []);
  assert.deepEqual(systemShortcutsFor(undefined), []);
});

test('macOS shortcuts use the default system bindings', () => {
  const byId = Object.fromEntries(systemShortcutsFor('macos').map((s) => [s.id, s]));
  assert.deepEqual([byId.missionControl.mods, byId.missionControl.key], [['ControlLeft'], 'ArrowUp']);
  assert.deepEqual([byId.appWindows.mods, byId.appWindows.key], [['ControlLeft'], 'ArrowDown']);
  assert.deepEqual([byId.switchApp.mods, byId.switchApp.key], [['MetaLeft'], 'Tab']);
  assert.deepEqual([byId.prevSpace.mods, byId.prevSpace.key], [['ControlLeft'], 'ArrowLeft']);
  assert.deepEqual([byId.nextSpace.mods, byId.nextSpace.key], [['ControlLeft'], 'ArrowRight']);
  assert.deepEqual([byId.spotlight.mods, byId.spotlight.key], [['MetaLeft'], 'Space']);
  assert.deepEqual([byId.showDesktop.mods, byId.showDesktop.key], [[], 'F11']);
});

test('every shortcut has unique id, a known English label, and valid modifier codes', () => {
  const i18n = read('../web/i18n.js');
  for (const platform of ['macos', 'windows']) {
    const list = systemShortcutsFor(platform);
    assert.equal(new Set(list.map((s) => s.id)).size, list.length, `${platform} ids unique`);
    for (const s of list) {
      assert.ok(i18n.includes(`"${s.label}":`), `${s.label} missing from EN_DICT`);
      assert.ok(typeof s.key === 'string' && s.key.length > 0);
      for (const m of s.mods) assert.ok(MOD_CODES.has(m), `${platform}/${s.id}: ${m} is not a modifier`);
    }
  }
});

test('every shortcut key is mapped by the macOS and Windows hosts', () => {
  const macTable = read('../macos/Sources/TailRemote/Platform/PlatformInput.swift');
  const winTable = read('../windows/host/rtc/Input.cpp');
  const macCodes = new Set(macTable.match(/\b(?:Key[A-Z]|F\d+|Arrow\w+|Tab|Space|MetaLeft|ControlLeft|AltLeft)\b/g));
  for (const s of systemShortcutsFor('macos')) {
    for (const code of [...s.mods, s.key]) assert.ok(macCodes.has(code), `macOS host lacks ${code}`);
  }
  for (const s of systemShortcutsFor('windows')) {
    for (const code of [...s.mods, s.key]) {
      const mapped = /^Key[A-Z]$/.test(code) || winTable.includes(`"${code}"`);
      assert.ok(mapped, `Windows host lacks ${code}`);
    }
  }
});

test('viewer hotkeys fire only on exactly Ctrl+Alt+Shift', async () => {
  const { matchViewerHotkey, VIEWER_HOTKEY_MODS } = await import('../web/system-shortcuts.js');
  assert.equal(VIEWER_HOTKEY_MODS, 7);
  assert.equal(matchViewerHotkey('macos', 'ArrowUp', 7)?.id, 'missionControl');
  assert.equal(matchViewerHotkey('macos', 'ArrowUp', 7 | 16)?.id, 'missionControl', 'CapsLock ignored');
  assert.equal(matchViewerHotkey('macos', 'ArrowUp', 2), null, 'plain Ctrl+Up stays a normal key');
  assert.equal(matchViewerHotkey('macos', 'ArrowUp', 7 | 8), null, 'adding Cmd does not match');
  assert.equal(matchViewerHotkey('macos', 'KeyQ', 7), null);
  assert.equal(matchViewerHotkey('windows', 'ArrowUp', 7)?.id, 'taskView');
  assert.equal(matchViewerHotkey('linux', 'ArrowUp', 7), null);
});

test('hotkeys are unique per platform and leave H free for the floating bar', () => {
  for (const platform of ['macos', 'windows']) {
    const keys = systemShortcutsFor(platform).map((s) => s.hotkey);
    assert.equal(new Set(keys).size, keys.length, `${platform} hotkeys unique`);
    assert.ok(!keys.includes('KeyH'));
  }
});

test('hotkey labels match the viewer OS', async () => {
  const { hotkeyLabel } = await import('../web/system-shortcuts.js');
  assert.equal(hotkeyLabel('ArrowUp', true), '⌃⌥⇧↑');
  assert.equal(hotkeyLabel('KeyD', false), 'Ctrl+Alt+Shift+D');
});

function memoryStorage(initial = {}) {
  const data = { ...initial };
  return {
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
    removeItem: (k) => { delete data[k]; },
    data,
  };
}

test('custom hotkeys: rebind, match, persist and reset', async () => {
  const m = await import('../web/system-shortcuts.js');
  const store = memoryStorage();
  // Rebind Mission Control to Ctrl+Cmd+M (2|8)
  assert.equal(m.setHotkeyOverride('macos', 'missionControl', { mods: 10, code: 'KeyM' }, store), null);
  const ov = m.getHotkeyOverrides(store);
  assert.deepEqual(ov['macos.missionControl'], { mods: 10, code: 'KeyM' });
  assert.equal(m.matchViewerHotkey('macos', 'KeyM', 10, ov)?.id, 'missionControl');
  assert.equal(m.matchViewerHotkey('macos', 'ArrowUp', 7, ov), null, 'old default no longer fires');
  assert.equal(m.matchViewerHotkey('windows', 'ArrowUp', 7, ov)?.id, 'taskView', 'other platform untouched');
  assert.ok(store.data['tailremote.shortcutHotkeys'].includes('KeyM'), 'persisted');
  // Fresh read of the same raw data from another storage object
  const reread = m.getHotkeyOverrides(memoryStorage({ ...store.data }));
  assert.deepEqual(reread['macos.missionControl'], { mods: 10, code: 'KeyM' });
  m.resetHotkeyOverride('macos', 'missionControl', store);
  assert.equal(m.matchViewerHotkey('macos', 'ArrowUp', 7, m.getHotkeyOverrides(store))?.id, 'missionControl');
  assert.equal(store.data['tailremote.shortcutHotkeys'], undefined, 'empty overrides removed');
});

test('custom hotkeys: rejects conflicts, bare keys, Shift-only and modifier-only', async () => {
  const m = await import('../web/system-shortcuts.js');
  const store = memoryStorage();
  assert.equal(m.setHotkeyOverride('macos', 'spotlight', { mods: 7, code: 'ArrowUp' }, store)?.error, 'shortcuts.errConflict');
  assert.equal(m.setHotkeyOverride('macos', 'spotlight', { mods: 7, code: 'KeyH' }, store)?.error, 'shortcuts.errConflict', 'HUD toggle is protected');
  assert.equal(m.setHotkeyOverride('macos', 'spotlight', { mods: 0, code: 'KeyS' }, store)?.error, 'shortcuts.errNeedModifier');
  assert.equal(m.setHotkeyOverride('macos', 'spotlight', { mods: 1, code: 'KeyS' }, store)?.error, 'shortcuts.errNeedModifier');
  assert.equal(m.setHotkeyOverride('macos', 'spotlight', { mods: 7, code: 'ShiftLeft' }, store)?.error, 'shortcuts.errNeedKey');
  assert.deepEqual(m.getHotkeyOverrides(store), {});
  // Moving the HUD toggle frees H for something else
  assert.equal(m.setHotkeyOverride('macos', 'hudToggle', { mods: 7, code: 'KeyB' }, store), null);
  assert.equal(m.setHotkeyOverride('macos', 'spotlight', { mods: 7, code: 'KeyH' }, store), null);
  m.resetAllHotkeys('macos', store);
  assert.deepEqual(m.getHotkeyOverrides(store), {});
});

test('custom hotkeys: corrupt or hostile storage is ignored', async () => {
  const m = await import('../web/system-shortcuts.js');
  const bad = memoryStorage({ 'tailremote.shortcutHotkeys': '{"macos.spotlight":{"mods":99,"code":"KeyS"},"macos.x":{"mods":2,"code":"ShiftLeft"},"macos.nextSpace":{"mods":6,"code":"KeyN"}}' });
  assert.deepEqual(m.getHotkeyOverrides(bad), { 'macos.nextSpace': { mods: 6, code: 'KeyN' } });
  assert.deepEqual(m.getHotkeyOverrides(memoryStorage({ 'tailremote.shortcutHotkeys': 'not json' })), {});
});

test('binding labels for custom combos', async () => {
  const { bindingLabel } = await import('../web/system-shortcuts.js');
  assert.equal(bindingLabel({ mods: 10, code: 'KeyM' }, true), '⌃⌘M');
  assert.equal(bindingLabel({ mods: 10, code: 'KeyM' }, false), 'Ctrl+Win+M');
  assert.equal(bindingLabel({ mods: 6, code: 'Digit1' }, true), '⌃⌥1');
});
