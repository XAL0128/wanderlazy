import { hasHotelAddress } from '../store.js';
import { esc, copyable, PIN_ICON } from '../ui/utils.js';

const PENCIL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M4 20l4-1L19 8a2.1 2.1 0 0 0-3-3L5 16z"/><path d="M14 7l3 3"/></svg>';

export function renderHotel(hotel, { day, editing } = {}) {
  const copy = hasHotelAddress(hotel);
  const pencil = editing ? `<button type="button" class="ed-pencil" data-action="edit-stay" data-date="${esc(day.date)}" aria-label="编辑住宿">${PENCIL}</button>` : '';
  return `<div class="scr-hotel">${pencil}<div class="scr-card-label">✦ 住宿</div><b>${copy ? copyable(hotel.name, '酒店名称') : esc(hotel.name)}</b><span><img class="scr-pin-icon" src="${PIN_ICON}" alt="" />${copy ? copyable(hotel.address, '地址') : esc(hotel.address || '地址待定')}</span></div>`;
}

export function renderAddHotel(day) {
  return `<button type="button" class="ed-add" data-action="edit-stay" data-date="${esc(day.date)}">＋ 添加住宿</button>`;
}
