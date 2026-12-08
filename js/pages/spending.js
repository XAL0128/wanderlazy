import { state } from '../state.js';
import { currentTrip, buildExpenseSummary } from '../store.js';
import { esc } from '../ui/utils.js';
import { PENCIL } from '../ui/pencil.js';

const BUDGET_COLORS = {
  accommodation: '#b23a2e',
  transport: '#3e7a6b',
  activities: '#d9a441',
  food: '#c9ab6f',
  shopping: '#9a8a6a'
};
const CARD_ROTATIONS = [-1.2, 1, -0.8, 1.3, -1, 0.9];

export function renderSpending() {
  const trip = currentTrip();
  const summary = buildExpenseSummary(trip.expenses, trip.travellerCount);
  const editing = Boolean(state.editor);

  const cardsHtml = summary.expenses.map((category, i) => {
    const isOpen = state.activeExpenseId === category.id;
    const detailHtml = isOpen ? `
      <div class="spend-detail">
        ${category.details.map((detail, index) => `
          <div class="spend-detail-row">
            <div><div class="spend-detail-title">${esc(detail.title)}</div>${detail.note ? `<div class="spend-detail-note">${esc(detail.note)}</div>` : ''}</div>
            ${detail.amountLabel ? `<div class="spend-detail-amount num">¥${detail.amountLabel}</div>` : ''}
            ${editing ? `<button type="button" class="ed-pencil" data-action="edit-expense" data-id="${esc(category.id)}" data-index="${index}" aria-label="编辑${esc(detail.title)}">${PENCIL}</button>` : ''}
          </div>
        `).join('')}
        ${editing ? `<button type="button" class="ed-add ed-add-expense" data-action="edit-expense" data-id="${esc(category.id)}">＋ 记一笔</button>` : ''}
      </div>
    ` : '';
    return `
      <div class="spend-card${isOpen ? ' open' : ''}" style="--r:${CARD_ROTATIONS[i % CARD_ROTATIONS.length]}deg">
        <div class="spend-tab" style="background:${BUDGET_COLORS[category.id] || category.color || '#9a8a6a'}"></div>
        <div class="spend-hole"></div>
        <div class="spend-row"><b>${esc(category.name)}</b><span class="spend-amt num">${category.pending ? '待补充' : `¥${category.amountLabel}`}</span></div>
        <div class="spend-sub num">${category.pending ? '暂无记录' : `占比 ${category.width}% · ${category.details.length} 笔`}<button type="button" class="spend-toggle" data-action="toggle-expense" data-id="${category.id}" aria-expanded="${isOpen}" aria-label="${isOpen ? '收起' : '展开'}${esc(category.name)}明细"><span class="spend-chevron ${isOpen ? 'open' : ''}">›</span></button></div>
        ${detailHtml}
      </div>
    `;
  }).join('');

  return `
    <div class="scr-page">
      <div class="scr-itin-head">
        <button type="button" class="scr-trip-picker" data-action="open-trip-picker">${esc(trip.title)} <span>▾</span></button>
      </div>
      <div class="spend-master">
        ${editing ? `<button type="button" class="ed-pencil ed-master-pencil" data-action="edit-travellers" aria-label="编辑同行人数">${PENCIL}</button>` : ''}
        <div class="spend-master-label">TRIP LEDGER · ${esc(trip.title)}</div>
        <div class="spend-master-amt num">${summary.pending ? '待补充' : `¥${summary.total}`}</div>
        <div class="spend-master-sub num">${summary.pending ? '金额待填写' : `人均 ¥${summary.perPerson} · ${trip.travellerCount}人同行`}</div>
      </div>
      <div class="spend-stack">${cardsHtml}</div>
    </div>
  `;
}
