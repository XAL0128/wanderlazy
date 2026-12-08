// 住宿便签：名称、地址、入住和离店日期。
import { nextDate, weekdayOf, yearOf } from '../store.js';
import { esc } from '../ui/utils.js';
import { blockOn, same } from './changes.js';
import { openSheet } from './sheet.js';

const hotelOn = (raw, date) => blockOn(raw, date, 'hotel');

// 返回包含这一天的整段连住 { first, last, hotel }（下标）。
function stayAt(raw, date) {
  const hotel = hotelOn(raw, date);
  if (!hotel) return null;
  let first = raw.days.findIndex((day) => day.date === date);
  let last = first;
  while (first > 0 && same(hotelOn(raw, raw.days[first - 1].date), hotel)) first -= 1;
  while (last < raw.days.length - 1 && same(hotelOn(raw, raw.days[last + 1].date), hotel)) last += 1;
  return { first, last, hotel };
}

export function openStaySheet(raw, date, onSave) {
  const nights = raw.days.map((day) => day.date);
  const dates = [...nights, nextDate(nights[nights.length - 1], yearOf(raw, nights[nights.length - 1]))];
  const stay = stayAt(raw, date);
  const start = stay ? stay.first : nights.indexOf(date);
  const end = stay ? stay.last + 1 : start + 1;
  const option = (index, selected) => `<option value="${index}" ${index === selected ? 'selected' : ''}>${esc(dates[index])} 周${weekdayOf(dates[index], yearOf(raw, dates[index]))}</option>`;
  const checkOutOptions = (from, selected) => dates.map((_, i) => (i > from ? option(i, selected) : '')).join('');

  const { form, close } = openSheet(stay ? '编辑住宿' : '添加住宿', `
    <label>名称<input name="name" value="${esc(stay ? stay.hotel.name : '')}" autocomplete="off"></label>
    <label>地址<input name="address" value="${esc(stay ? stay.hotel.address : '')}" placeholder="留空显示“待定”" autocomplete="off"></label>
    <label>入住<select name="checkIn">${nights.map((_, i) => option(i, start)).join('')}</select></label>
    <label>离店<select name="checkOut">${checkOutOptions(start, end)}</select></label>
    <p class="ed-info" data-info></p>
    <p class="ed-error" data-error role="alert"></p>
    <div class="ed-actions">
      ${stay ? '<button type="button" class="ed-danger" data-delete>删除</button>' : '<span></span>'}
      <span><button type="button" class="ed-plain" data-cancel>取消</button><button type="submit" class="ed-primary" data-done>完成</button></span>
    </div>`);

  const { name, address, checkIn, checkOut } = form.elements;
  const info = form.querySelector('[data-info]');
  const error = form.querySelector('[data-error]');
  const done = form.querySelector('[data-done]');
  const remove = form.querySelector('[data-delete]');
  let confirmed = false;

  const refresh = () => {
    const from = Number(checkIn.value);
    const to = Number(checkOut.value);
    info.textContent = `共 ${to - from} 晚，显示在 ${dates[from]}${to - from > 1 ? `～${dates[to - 1]}` : ''}`;
    error.textContent = '';
    done.textContent = '完成';
    confirmed = false;
  };
  checkIn.addEventListener('change', () => {
    const from = Number(checkIn.value);
    const to = Math.max(Number(checkOut.value), from + 1);
    checkOut.innerHTML = checkOutOptions(from, to);
    refresh();
  });
  checkOut.addEventListener('change', refresh);
  name.addEventListener('input', refresh);
  refresh();

  const original = stay ? nights.slice(stay.first, stay.last + 1) : [];

  form.addEventListener('submit', () => {
    const hotel = { type: 'hotel', name: name.value.trim(), address: address.value.trim() };
    if (!hotel.name) { error.textContent = '请填写名称。'; return; }
    const target = nights.slice(Number(checkIn.value), Number(checkOut.value));
    const taken = target.filter((night) => !original.includes(night) && hotelOn(raw, night) && !same(hotelOn(raw, night), hotel));
    if (taken.length && !confirmed) {
      error.textContent = taken.map((night) => `${night} 已有「${hotelOn(raw, night).name}」`).join('；') + '。再点一次将替换。';
      done.textContent = '替换并完成';
      confirmed = true;
      return;
    }
    const edits = {};
    original.forEach((night) => { edits[night] = null; });
    target.forEach((night) => { edits[night] = hotel; });
    close();
    onSave(edits);
  });

  form.querySelector('[data-cancel]').addEventListener('click', close);
  if (remove) remove.addEventListener('click', () => {
    if (remove.dataset.armed) {
      close();
      onSave(Object.fromEntries(original.map((night) => [night, null])));
    } else {
      remove.dataset.armed = '1';
      remove.textContent = `确认删除（共 ${original.length} 晚）`;
    }
  });
}
