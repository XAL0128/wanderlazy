import { hasHotelAddress } from '../store.js';
import { esc, copyable, PIN_ICON } from '../ui/utils.js';

export function renderHotel(hotel) {
  const copy = hasHotelAddress(hotel);
  return `<div class="scr-hotel"><div class="scr-card-label">✦ 住宿</div><b>${copy ? copyable(hotel.name, '酒店名称') : esc(hotel.name)}</b><span><img class="scr-pin-icon" src="${PIN_ICON}" alt="" />${copy ? copyable(hotel.address, '地址') : esc(hotel.address)}</span></div>`;
}
