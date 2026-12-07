// 所有复制入口共用一条反馈，重复点击只延长显示时间。
let toast;
let toastTimer;
let toastClearTimer;
export function showToast(message) {
  if (!toast) {
    toast = document.createElement('div');
    toast.className = 'scr-copy-toast';
    toast.setAttribute('role', 'status');
    toast.setAttribute('aria-live', 'polite');
    toast.setAttribute('aria-atomic', 'true');
    document.body.appendChild(toast);
  }
  clearTimeout(toastTimer);
  clearTimeout(toastClearTimer);
  toast.textContent = message;
  toast.classList.add('is-visible');
  toastTimer = setTimeout(() => {
    toast.classList.remove('is-visible');
    toastClearTimer = setTimeout(() => { toast.textContent = ''; }, 500);
  }, 1500);
}

function copyWithSelection(address) {
  const active = document.activeElement;
  const field = document.createElement('textarea');
  field.value = address;
  field.readOnly = true;
  field.className = 'scr-copy-field';
  document.body.appendChild(field);
  field.select();
  field.setSelectionRange(0, address.length);
  let copied = false;
  try { copied = document.execCommand('copy'); }
  catch (_) { copied = false; }
  finally {
    field.remove();
    if (active && active.isConnected) active.focus({ preventScroll: true });
  }
  return copied;
}

export async function copyText(text, label) {
  let copied = false;
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      copied = true;
    }
  } catch (_) { /* 在不支持 Clipboard API 的浏览器中尝试选区复制。 */ }
  if (!copied) copied = copyWithSelection(text);
  showToast(copied ? `✓ ${label}已复制` : '未能复制，请长按文字手动复制');
}

// 酒店名称和地址各自是独立的点击复制单位。
export function copyable(text, label) {
  return `<button type="button" class="copy-text" data-action="copy-text" data-copy="${esc(text)}" data-label="${label}" title="点击复制${label}" aria-label="复制${label}：${esc(text)}">${esc(text)}</button>`;
}

export function esc(str) {
  return String(str == null ? '' : str).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

export const PIN_ICON = "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%236a5432' stroke-width='2'><path d='M12 21s-7-7.2-7-12a7 7 0 0 1 14 0c0 4.8-7 12-7 12z'/><circle cx='12' cy='9' r='2.5'/></svg>";
