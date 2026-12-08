import { esc } from '../ui/utils.js';
import { richHtml } from '../ui/richtext.js';
import { PENCIL } from '../ui/pencil.js';

export function renderTimeline(block, { day, editing } = {}) {
  if (!block.items.length && !editing) return '';
  const rows = block.items.map((item, index) => `
    <div class="scr-timeline-row">
      <div class="scr-timeline-time num">${esc(item.time)}</div>
      <div class="scr-timeline-track"><div class="scr-timeline-dot"></div><div class="scr-timeline-line"></div></div>
      <div class="scr-timeline-body"><div class="scr-timeline-title">${esc(item.title)}</div><div class="scr-timeline-note">${richHtml(item.note)}</div></div>
      ${editing ? `<button type="button" class="ed-pencil" data-action="edit-plan" data-date="${esc(day.date)}" data-index="${index}" aria-label="编辑${esc(item.title)}">${PENCIL}</button>` : ''}
    </div>
  `).join('');
  const add = editing ? `<button type="button" class="ed-add ed-add-plan" data-action="edit-plan" data-date="${esc(day.date)}">＋ 添加一条</button>` : '';
  return `<div class="scr-timeline-card">
          <div class="scr-card-label">✦ 今日安排</div>
          ${rows}${add}
        </div>`;
}

export function renderAddTimeline(day) {
  return `<button type="button" class="ed-add" data-action="edit-plan" data-date="${esc(day.date)}">＋ 添加今日安排</button>`;
}
