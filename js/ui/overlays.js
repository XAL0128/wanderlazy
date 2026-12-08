import { esc } from './utils.js';

// 给弹窗/灯箱这类 overlay 补上键盘可达性：Esc 关闭 + 打开时把焦点移进去。
// 返回的 close() 会同时清理这个键盘监听，调用方要用它关闭，不要直接 overlay.remove()。
export function makeOverlayCloser(overlay, focusTarget) {
  const onKeydown = (e) => {
    // 输入法选字时按 Esc 只取消候选，不关弹窗。
    if (e.key === 'Escape' && !e.isComposing) close();
  };
  function close() {
    document.removeEventListener('keydown', onKeydown);
    overlay.remove();
  }
  document.addEventListener('keydown', onKeydown);
  if (focusTarget) focusTarget.focus();
  return close;
}

export function openModal(innerHtml, onClick) {
  const overlay = document.createElement('div');
  overlay.className = 'scr-modal-overlay';
  overlay.innerHTML = `<div class="scr-modal-card" role="dialog" aria-modal="true" tabindex="-1"><div class="scr-modal-tape"></div>${innerHtml}</div>`;
  const close = makeOverlayCloser(overlay, overlay.querySelector('.scr-modal-card'));
  overlay.close = close;
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay || e.target.dataset.action === 'close-modal') { close(); return; }
    if (onClick) onClick(e, overlay);
  });
  document.body.appendChild(overlay);
  return overlay;
}

// 全站统一的图片查看器：悬浮在当前页面上，缩放/拖动只作用于图片本身。
export function openPhotoLightbox(src, alt) {
  const overlay = document.createElement('div');
  overlay.className = 'scr-lightbox-overlay';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', alt || '照片预览');
  overlay.tabIndex = -1;
  overlay.innerHTML = `<img class="scr-lightbox-img" src="${esc(src)}" alt="${esc(alt)}" draggable="false" /><button type="button" class="scr-lightbox-close" aria-label="关闭">×</button>`;
  const img = overlay.querySelector('img');
  const pointers = new Map();
  let scale = 1, x = 0, y = 0;
  let downTarget = null, moved = false, travel = 0, tapTimer = null;

  const apply = () => {
    const maxX = Math.max(0, (img.offsetWidth * scale - overlay.clientWidth) / 2);
    const maxY = Math.max(0, (img.offsetHeight * scale - overlay.clientHeight) / 2);
    x = Math.max(-maxX, Math.min(maxX, x));
    y = Math.max(-maxY, Math.min(maxY, y));
    img.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
  };
  // 以屏幕上的 (px, py) 为中心缩放。
  const zoomTo = (next, px, py) => {
    const clamped = Math.max(1, Math.min(6, next));
    const cx = px - overlay.clientWidth / 2;
    const cy = py - overlay.clientHeight / 2;
    x = cx - (cx - x) * (clamped / scale);
    y = cy - (cy - y) * (clamped / scale);
    scale = clamped;
    apply();
  };
  const pinch = () => {
    const [a, b] = [...pointers.values()];
    return { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  };

  overlay.addEventListener('pointerdown', (e) => {
    if (!pointers.size) { downTarget = e.target; moved = false; travel = 0; }
    else moved = true;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    overlay.setPointerCapture(e.pointerId);
  });
  overlay.addEventListener('pointermove', (e) => {
    const last = pointers.get(e.pointerId);
    if (!last) return;
    const before = pointers.size === 2 ? pinch() : null;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const dx = e.clientX - last.x, dy = e.clientY - last.y;
    travel += Math.abs(dx) + Math.abs(dy);
    if (travel > 8) moved = true;
    if (before) {
      const after = pinch();
      x += after.x - before.x;
      y += after.y - before.y;
      if (before.d) zoomTo(scale * (after.d / before.d), after.x, after.y);
    } else if (pointers.size === 1) { x += dx; y += dy; apply(); }
  });
  const release = (e) => pointers.delete(e.pointerId);
  overlay.addEventListener('pointerup', release);
  overlay.addEventListener('pointercancel', release);

  // 阻止浏览器把手势用在整个网页上（含 iOS Safari 与触控板捏合）。
  ['touchmove', 'gesturestart', 'gesturechange'].forEach((type) => overlay.addEventListener(type, (e) => e.preventDefault(), { passive: false }));
  overlay.addEventListener('wheel', (e) => {
    e.preventDefault();
    zoomTo(scale * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.002)), e.clientX, e.clientY);
  }, { passive: false });

  const closeOverlay = makeOverlayCloser(overlay, overlay);
  const close = () => { clearTimeout(tapTimer); closeOverlay(); };
  // 单击关闭，双击放大/还原；放大状态下单击图片不关闭。
  overlay.addEventListener('click', (e) => {
    const target = e.detail === 0 ? e.target : downTarget;
    if (target !== img) { if (!moved || e.detail === 0) close(); return; }
    if (moved) return;
    if (tapTimer) {
      clearTimeout(tapTimer);
      tapTimer = null;
      if (scale > 1) { scale = 1; apply(); }
      else zoomTo(2.5, e.clientX, e.clientY);
    } else tapTimer = setTimeout(() => { tapTimer = null; if (scale === 1) close(); }, 280);
  });
  document.body.appendChild(overlay);
}
