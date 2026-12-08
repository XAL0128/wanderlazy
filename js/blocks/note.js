import { esc } from '../ui/utils.js';
import { richHtml } from '../ui/richtext.js';
import { PENCIL } from '../ui/pencil.js';

// 一张便签多条提醒，每条以小太阳开头，可带一张图。
function renderImage(item) {
  if (!item.image) return '';
  const alt = esc(item.imageAlt || '便签图片');
  return `<button type="button" class="scr-note-map" data-action="open-photo" data-src="${esc(item.image)}" data-alt="${alt}" aria-label="放大查看图片"><img src="${esc(item.image)}" alt="${alt}" loading="lazy" decoding="async" /></button>`;
}

export function renderNote(block, { day, editing } = {}) {
  if (!block.items.length) return editing ? renderAddNote(day) : '';
  const items = block.items.map((item, index) => {
    const pencil = editing ? `<button type="button" class="ed-pencil" data-action="edit-note" data-date="${esc(day.date)}" data-index="${index}" aria-label="编辑便签第${index + 1}条">${PENCIL}</button>` : '';
    return `<li><span aria-hidden="true">☀</span><div class="scr-note-text">${richHtml(item.text)}${renderImage(item)}</div>${pencil}</li>`;
  }).join('');
  const add = editing ? `<button type="button" class="ed-add ed-add-note" data-action="edit-note" data-date="${esc(day.date)}">＋ 添加一条</button>` : '';
  return `<div class="scr-sticky${editing ? ' ed-sticky' : ''}"><ul>${items}</ul>${add}</div>`;
}

export function renderAddNote(day) {
  return `<button type="button" class="ed-add" data-action="edit-note" data-date="${esc(day.date)}">＋ 添加便签</button>`;
}
