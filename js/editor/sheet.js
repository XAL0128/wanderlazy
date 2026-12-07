// 从底部弹出的便签。
import { makeOverlayCloser } from '../ui/overlays.js';

export function openSheet(title, html) {
  const overlay = document.createElement('div');
  overlay.className = 'ed-overlay';
  overlay.innerHTML = `<form class="ed-sheet" role="dialog" aria-modal="true" tabindex="-1" novalidate><div class="ed-tape"></div><h2>${title}</h2>${html}</form>`;
  const form = overlay.querySelector('form');
  const close = makeOverlayCloser(overlay, form);
  form.addEventListener('submit', (e) => e.preventDefault());
  document.body.appendChild(overlay);
  return { form, close };
}

// 一组按钮里选一个。返回所选的 value；按 Esc 视为不选。
export function choose(title, message, options) {
  return new Promise((resolve) => {
    const buttons = options.map((option) => `<button type="button" class="${option.primary ? 'ed-primary' : 'ed-plain'}" data-value="${option.value}">${option.label}</button>`).join('');
    const { form, close } = openSheet(title, `<p class="ed-hint">${message}</p><div class="ed-choices">${buttons}</div>`);
    const onEscape = (e) => { if (e.key === 'Escape') finish(''); };
    function finish(value) { document.removeEventListener('keydown', onEscape); close(); resolve(value); }
    document.addEventListener('keydown', onEscape);
    form.addEventListener('click', (e) => {
      const button = e.target.closest('[data-value]');
      if (button) finish(button.dataset.value);
    });
  });
}
