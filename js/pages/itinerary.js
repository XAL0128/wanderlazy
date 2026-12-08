import { state, root } from '../state.js';
import { currentTrip, weekdayOf, yearOf } from '../store.js';
import { PENCIL } from '../ui/pencil.js';
import { esc } from '../ui/utils.js';
import { renderBlocks } from '../blocks/index.js';

let itineraryEdgeObserver = null;

// 沿用原 SVG 的全部曲线控制点，只限制长卡片的纵向撕边深度。
// 280px 是紧凑行程卡的参考高度；正文、间距和卡片尺寸均不参与修改。
export function preserveItineraryEdges() {
  if (itineraryEdgeObserver) itineraryEdgeObserver.disconnect();
  const source = document.querySelector('#wave-clip path').getAttribute('d');
  const update = (card) => {
    const { width, height } = card.getBoundingClientRect();
    if (!width || !height) return;
    const edgeHeight = Math.min(height, 280);
    let coordinate = 0;
    const path = source.replace(/\d*\.?\d+/g, (value) => {
      const n = Number(value);
      const result = coordinate++ % 2 === 0
        ? n * width
        : n < 0.5 ? n * edgeHeight : height - (1 - n) * edgeHeight;
      return String(Math.round(result * 1000) / 1000);
    });
    card.style.clipPath = `path('${path.replace(/\s+/g, ' ')}')`;
  };
  // 适用于任意一天的行程卡和便签；矮于 280px 的卡片形状不变。
  if (state.activeTab !== 'itinerary') return;
  const cards = root.querySelectorAll('.scr-transport, .scr-timeline-card, .scr-sticky');
  itineraryEdgeObserver = new ResizeObserver((entries) => entries.forEach(({ target }) => update(target)));
  cards.forEach((card) => { update(card); itineraryEdgeObserver.observe(card); });
}


function renderDayRail() {
  const trip = currentTrip();
  const days = trip.days;
  const rotations = ['-2deg', '1.5deg', '-1deg', '2deg', '-1.5deg'];
  return `
    <div class="scr-dayrail-wrap">
      <button type="button" class="scr-rail-arrow" data-action="date-prev" aria-label="前一天">&lsaquo;</button>
      <div class="scr-dayrail" id="scr-dayrail">
        ${days.map((day) => `
          <button type="button" class="scr-daystub ${day.index === state.dayIndex ? 'active' : ''}" style="--r:${rotations[day.index % rotations.length]}" data-action="select-day" data-index="${day.index}">
            <b class="num">${esc(day.dayLabel)}</b><span class="num">${esc(day.date)} ${esc(day.dateCity)}</span>
          </button>
        `).join('')}
      </div>
      <button type="button" class="scr-rail-arrow" data-action="date-next" aria-label="后一天">&rsaquo;</button>
      ${state.editor ? '<button type="button" class="ed-rail-add" data-action="edit-days" aria-label="编辑时间轴">＋</button>' : ''}
    </div>
  `;
}

export function renderItinerary() {
  const trip = currentTrip();
  const day = trip.days[state.dayIndex];
  if (!day) return `<div class="scr-page"><div class="scr-itin-head"><button type="button" class="scr-trip-picker" data-action="open-trip-picker">${esc(trip.title)} <span>▾</span></button><div class="scr-itin-duration">还没有行程</div></div>${state.editor ? '<button type="button" class="ed-add" data-action="edit-days">＋ 添加日期</button>' : ''}</div>`;
  const tagsHtml = day.tags.map((tag) => `<span>${esc(tag)}</span>`).join('');

  return `
    <div class="scr-page">
      <div class="scr-itin-head">
        <button type="button" class="scr-trip-picker" data-action="open-trip-picker">${esc(trip.title)} <span>▾</span></button>
        <div class="scr-itin-duration num">${trip.duration}</div>
      </div>
      ${renderDayRail()}
      <div class="scr-journal">
        <div class="scr-journal-tape"></div>
        <div class="scr-journal-surface">
          ${state.editor ? `<button type="button" class="ed-pencil" data-action="edit-overview" data-date="${esc(day.date)}" aria-label="编辑当天总览">${PENCIL}</button>` : ''}
          <div class="scr-card-label">✦ DAY <span class="num">${day.dayLabel}</span> · <span class="num">${esc(day.date)}</span> · 周${weekdayOf(day.date, yearOf(trip, day.date))}</div>
          <div class="scr-journal-title">${esc(day.title)}</div>
          <div class="scr-journal-summary">${esc(day.summary)}</div>
          <div class="scr-tags">${tagsHtml}</div>
        </div>
      </div>
      ${renderBlocks(day, Boolean(state.editor))}
    </div>
  `;
}
