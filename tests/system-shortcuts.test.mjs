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
