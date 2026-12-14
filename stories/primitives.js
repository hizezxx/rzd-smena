import { icon } from '../web/icons.js';
import { escapeHTML as esc } from '../web/domain.mjs';

export { icon, esc };

export function html(markup) {
  const template = document.createElement('template');
  template.innerHTML = markup.trim();
  return template.content.firstElementChild;
}

export function catalog(title, description, body, className = '') {
  return html(`<main class="sb-catalog ${className}">
    <h1>${title}</h1>
    <p>${description}</p>${body}
  </main>`);
}

export function mountMotion(root, callback) {
  // Модулю интерфейса нужен постоянный переключатель: Storybook заменяет холст между историями.
  if (!document.getElementById('movement')) {
    document.body.append(html('<button id="movement" style="display:none" hidden aria-hidden="true" tabindex="-1"></button>'));
  }
  import('../web/motion.js').then(motion => {
    requestAnimationFrame(() => { if (root.isConnected) callback(motion); });
  });
}

export function enter(root, section) {
  mountMotion(root, motion => {
    root.querySelector('.silk')?.remove();
    motion.enterSection(section, 1);
  });
}

export function reasonDialog(initial, onSave) {
  const dialog = html(`<dialog aria-labelledby="modal-title">
    <form novalidate>
      <div class="dialog-heading"><h2 id="modal-title">Причина отсутствия</h2>
      <button type="button" class="plain square" aria-label="Закрыть">${icon('x')}</button></div>
      <p>Причина останется видна в строке сотрудника.</p>
      <label for="reason">Причина</label>
      <textarea id="reason" autofocus required maxlength="120" rows="3" placeholder="Выезд в филиал" aria-describedby="reason-error">${esc(initial)}</textarea>
      <div class="reason-help"><span id="reason-error" role="alert"></span><span id="counter"></span></div>
      <div class="modal-actions"><button type="button" class="plain">Отмена</button>
        <button type="submit" class="primary">Применить</button></div>
    </form>
  </dialog>`);
  const field = dialog.querySelector('textarea');
  const error = dialog.querySelector('#reason-error');
  field.oninput = () => {
    dialog.querySelector('#counter').textContent = `${field.value.length} / 120`;
    field.removeAttribute('aria-invalid');
    error.textContent = '';
  };
  field.oninput();
  dialog.querySelectorAll('button[type="button"]').forEach(button => {
    button.onclick = () => dialog.close();
  });
  dialog.querySelector('form').onsubmit = event => {
    event.preventDefault();
    const reason = field.value.trim();
    if (!reason) {
      field.setAttribute('aria-invalid', 'true');
      error.textContent = 'Укажите причину от 1 до 120 символов.';
      field.focus();
      return;
    }
    dialog.close();
    onSave(reason);
  };
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  return dialog;
}

export function showReason(root, initial, onSave) {
  const dialog = reasonDialog(initial, onSave);
  root.append(dialog);
  dialog.showModal();
  mountMotion(root, motion => motion.openDialog(dialog));
}

