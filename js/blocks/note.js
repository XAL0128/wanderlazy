import { esc } from '../ui/utils.js';

// 一张便签多条提醒，每条以小太阳开头，可带一张图。
function renderImage(item) {
  if (!item.image) return '';
  const alt = esc(item.imageAlt || '今日路线地图');
  return `<button type="button" class="scr-note-map" data-action="open-photo" data-src="${esc(item.image)}" data-alt="${alt}" aria-label="放大查看图片"><img src="${esc(item.image)}" alt="${alt}" loading="lazy" decoding="async" /></button>`;
}

export function renderNote(block) {
  const items = block.items.map((item) => `<li><span aria-hidden="true">☀</span><div>${esc(item.text).replace(/\n/g, '<br />')}${renderImage(item)}</div></li>`).join('');
  return items ? `<div class="scr-sticky"><ul>${items}</ul></div>` : '';
}
