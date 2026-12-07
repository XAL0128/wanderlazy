import { esc } from '../ui/utils.js';

export function renderTimeline(block) {
  const rows = block.items.map((item) => `
    <div class="scr-timeline-row">
      <div class="scr-timeline-time num">${esc(item.time)}</div>
      <div class="scr-timeline-track"><div class="scr-timeline-dot"></div><div class="scr-timeline-line"></div></div>
      <div class="scr-timeline-body"><div class="scr-timeline-title">${esc(item.title)}</div><div class="scr-timeline-note">${esc(item.note).replace(/\n/g, '<br />')}</div></div>
    </div>
  `).join('');
  return `<div class="scr-timeline-card">
          <div class="scr-card-label">✦ 今日安排</div>
          ${rows}
        </div>`;
}
