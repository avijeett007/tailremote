import { t } from './i18n.js';
import {
  bindingFor,
  bindingLabel,
  defaultBinding,
  hotkeyActionsFor,
  isModifierCode,
  resetAllHotkeys,
  resetHotkeyOverride,
  setHotkeyOverride,
} from './system-shortcuts.js';

function el(tag, text, css) {
  const n = document.createElement(tag);
  if (text) n.textContent = text;
  if (css) n.className = css;
  return n;
}

function eventMods(e) {
  return (e.shiftKey ? 1 : 0) | (e.ctrlKey ? 2 : 0) | (e.altKey ? 4 : 0) | (e.metaKey ? 8 : 0);
}

// "Customize keys" editor: click a key button, press a new combination.
// Esc cancels. Saved per browser via system-shortcuts.js overrides.
export function renderHotkeyEditor(parent, { platform, macClient, onChange }) {
  const actions = hotkeyActionsFor(platform);
  if (!actions.length) return () => {};
  const details = el('details', null, 'hotkeyEditor');
  details.append(el('summary', t('shortcuts.customize')));
  details.append(el('p', t('shortcuts.customizeHint'), 'sub'));
  const list = el('div', null, 'hotkeyList');
  const status = el('p', null, 'sub hotkeyStatus');
  status.setAttribute('role', 'status');
  const resetAll = el('button', t('shortcuts.resetAll'), 'panelActionBtn');
  resetAll.type = 'button';
  details.append(list, status, resetAll);
  parent.append(details);

  let recording = null; // { action, button, onKey, onBlur }

  function stopRecording() {
    if (!recording) return;
    window.removeEventListener('keydown', recording.onKey, true);
    window.removeEventListener('keyup', recording.onKeyUp, true);
    window.removeEventListener('blur', recording.onBlur);
    recording = null;
    render();
  }

  function startRecording(action, button) {
    stopRecording();
    status.textContent = '';
    button.textContent = t('shortcuts.pressKeys');
    button.setAttribute('aria-pressed', 'true');
    const swallow = (e) => {
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    const onKey = (e) => {
      swallow(e);
      const mods = eventMods(e);
      if (e.code === 'Escape' && !mods) {
        stopRecording();
        return;
      }
      if (isModifierCode(e.code) || !e.code) {
        button.textContent = (mods ? bindingLabel({ mods, code: '' }, macClient) : '') + '…';
        return;
      }
      const problem = setHotkeyOverride(platform, action.id, { mods, code: e.code });
      if (problem) {
        status.textContent = t(problem.error, { action: problem.label ? t(problem.label) : '' });
        button.textContent = t('shortcuts.pressKeys');
        return;
      }
      status.textContent = t('shortcuts.saved', {
        action: t(action.label),
        keys: bindingLabel({ mods, code: e.code }, macClient),
      });
      stopRecording();
      onChange?.();
    };
    const onKeyUp = (e) => swallow(e);
    const onBlur = () => stopRecording();
    recording = { action, button, onKey, onKeyUp, onBlur };
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('keyup', onKeyUp, true);
    window.addEventListener('blur', onBlur);
  }

  function render() {
    list.replaceChildren();
    for (const action of actions) {
      const row = el('div', null, 'hotkeyRow');
      row.append(el('span', t(action.label), 'hotkeyName'));
      const binding = bindingFor(platform, action);
      const keyBtn = el('button', bindingLabel(binding, macClient), 'hotkeyKey');
      keyBtn.type = 'button';
      keyBtn.dataset.hotkey = action.id;
      keyBtn.setAttribute('aria-pressed', 'false');
      keyBtn.title = t('shortcuts.clickToChange');
      keyBtn.onclick = () => (recording?.action === action ? stopRecording() : startRecording(action, keyBtn));
      row.append(keyBtn);
      const def = defaultBinding(action);
      if (binding.code !== def.code || binding.mods !== def.mods) {
        const reset = el('button', '↺', 'hotkeyReset');
        reset.type = 'button';
        reset.title = t('shortcuts.reset');
        reset.setAttribute('aria-label', t('shortcuts.reset') + ': ' + t(action.label));
        reset.onclick = () => {
          resetHotkeyOverride(platform, action.id);
          status.textContent = '';
          render();
          onChange?.();
        };
        row.append(reset);
      }
      list.append(row);
    }
  }

  resetAll.onclick = () => {
    stopRecording();
    resetAllHotkeys(platform);
    status.textContent = t('shortcuts.resetDone');
    render();
    onChange?.();
  };
  details.addEventListener('toggle', () => {
    if (!details.open) stopRecording();
  });

  render();
  return stopRecording;
}
