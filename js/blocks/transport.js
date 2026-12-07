import { esc } from '../ui/utils.js';
import { PENCIL } from '../ui/pencil.js';

// 一天一张大交通卡，items 里每段一行；随行页的汇总直接取自这里。
export function renderTransport(block, { day, editing } = {}) {
  if (!block.items.length && !editing) return '';
  const legs = block.items.map((leg, index) => {
    const text = `<b>${esc(leg.service)}</b><span class="num">${[leg.time, leg.route].filter(Boolean).map(esc).join(' · ')}</span>`;
    if (!editing) return `<li>${text}</li>`;
    return `<li class="ed-row"><div>${text}</div><button type="button" class="ed-pencil" data-action="edit-leg" data-date="${esc(day.date)}" data-index="${index}" aria-label="编辑${esc(leg.service)}">${PENCIL}</button></li>`;
  }).join('');
  const add = editing ? `<button type="button" class="ed-add ed-add-leg" data-action="edit-leg" data-date="${esc(day.date)}">＋ 添加一段</button>` : '';
  return `<div class="scr-hotel scr-transport"><div class="scr-card-label">✦ 大交通</div><ul>${legs}</ul>${add}</div>`;
}

export function renderAddTransport(day) {
  return `<button type="button" class="ed-add" data-action="edit-leg" data-date="${esc(day.date)}">＋ 添加大交通</button>`;
}
