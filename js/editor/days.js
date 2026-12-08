// 时间轴弹窗：起止日期决定有哪些天，列表里逐天改城市。
import { yearOf, weekdayOf } from '../store.js';
import { esc } from '../ui/utils.js';
import { openSheet } from './sheet.js';

const MAX_DAYS = 365;
const keyOf = (iso) => iso.slice(5).replace('-', '.');
const isoOf = (trip, date) => `${yearOf(trip, date)}-${date.replace('.', '-')}`;
// 数据里可能写成“出发 / 墨尔本”，日期卡只显示最后一段。
const shown = (city) => String(city || '').split(' / ').pop();

function rangeBetween(start, end) {
  const from = Date.parse(`${start}T00:00:00Z`);
  const to = Date.parse(`${end}T00:00:00Z`);
  const count = Math.round((to - from) / 86400000) + 1;
  if (!(count >= 1 && count <= MAX_DAYS) || start < '2000' || end >= '2101') return null;
  return Array.from({ length: count }, (_, i) => new Date(from + i * 86400000).toISOString().slice(0, 10));
}

export function openDaysSheet(raw, published, onSave) {
  // 现有的天：完整日期 → 城市。published 用来认出“删了还没发布又加回来”的天。
  const current = new Map((raw.days || []).map((day) => [isoOf(raw, day.date), day.city || '']));
  const online = new Map((published.days || []).map((day) => [isoOf(published, day.date), day.city || '']));
  const dates = [...current.keys()];
  const empty = !dates.length;
  const typed = new Map();

  const { form, close } = openSheet('编辑时间轴', `
    <div class="ed-two">
      <label>开始日期<input type="date" name="start" value="${dates[0] || ''}"></label>
      <label>结束日期<input type="date" name="end" value="${dates[dates.length - 1] || ''}"></label>
    </div>
    ${empty ? '<label>默认城市<input name="fallback" autocomplete="off"></label>' : ''}
    <div class="ed-days-list" data-list></div>
    <p class="ed-error" data-error role="alert"></p>
    <div class="ed-actions">
      <span class="ed-count" data-count></span>
      <span><button type="button" class="ed-plain" data-cancel>取消</button><button type="submit" class="ed-primary" data-done>完成</button></span>
    </div>`);
  form.classList.add('ed-days');

  const { start, end, fallback } = form.elements;
  const list = form.querySelector('[data-list]');
  const count = form.querySelector('[data-count]');
  const error = form.querySelector('[data-error]');
  const done = form.querySelector('[data-done]');
  let confirmed = false;

  const original = (iso) => (current.has(iso) ? current.get(iso) : online.has(iso) ? online.get(iso) : null);
  // 新增的天先沿用相邻那天的城市。
  const cityOf = (iso) => {
    if (typed.has(iso)) return typed.get(iso);
    if (original(iso) !== null) return shown(original(iso));
    if (empty) return fallback.value;
    return shown(current.get(iso < dates[0] ? dates[0] : dates[dates.length - 1]));
  };
  const plan = () => {
    const range = start.value && end.value ? rangeBetween(start.value, end.value) : null;
    return { range, removed: range ? dates.filter((iso) => !range.includes(iso)) : [] };
  };

  const reset = () => { confirmed = false; done.textContent = '完成'; error.textContent = ''; };

  const draw = (scrollTo) => {
    reset();
    const { range, removed } = plan();
    const at = list.scrollTop;
    count.textContent = '';
    count.classList.remove('warn');
    if (!range) {
      list.innerHTML = '';
      if (start.value && end.value) error.textContent = '请检查起止日期。';
      return;
    }
    let number = 0;
    list.innerHTML = [...new Set([...range, ...removed])].sort().map((iso) => {
      const gone = removed.includes(iso);
      const tag = gone ? '将删除' : !empty && !current.has(iso) ? '新增' : '';
      if (!gone) number += 1;
      return `<div class="ed-day${gone ? ' gone' : ''}">
        <b>${gone ? '' : String(number).padStart(2, '0')}</b>
        <span>${keyOf(iso)} 周${weekdayOf(keyOf(iso), Number(iso.slice(0, 4)))}</span>
        <input data-day="${iso}" value="${esc(cityOf(iso))}" ${gone ? 'disabled' : ''} aria-label="${keyOf(iso)} 城市" autocomplete="off">
        <em>${tag}</em>
      </div>`;
    }).join('');
    count.textContent = `共 ${range.length} 天${removed.length ? `，将删除 ${removed.length} 天` : ''}`;
    count.classList.toggle('warn', removed.length > 0);
    list.scrollTop = scrollTo === 'end' ? list.scrollHeight : scrollTo === 'start' ? 0 : at;
  };

  start.addEventListener('input', () => draw('start'));
  end.addEventListener('input', () => draw('end'));
  if (fallback) fallback.addEventListener('input', () => draw());
  list.addEventListener('input', (e) => {
    typed.set(e.target.dataset.day, e.target.value);
    reset();
  });
  draw('start');

  form.addEventListener('submit', () => {
    const { range, removed } = plan();
    if (!range) { error.textContent = '请选好起止日期。'; return; }
    // 数据按“月.日”记天，同一个月日换了年份会和原来的内容对不上。
    const goneKeys = removed.map(keyOf);
    if (range.some((iso) => !current.has(iso) && goneKeys.includes(keyOf(iso)))) { error.textContent = '年份和原来不一致，请检查起止日期。'; return; }
    if (removed.length && !confirmed) {
      error.textContent = `将删除 ${removed.length} 天，这些天的交通、住宿、安排和便签会一起删掉。再点一次确认。`;
      done.textContent = '确认删除并完成';
      confirmed = true;
      return;
    }
    const edits = {};
    removed.forEach((iso) => { edits[keyOf(iso)] = null; });
    range.forEach((iso) => {
      const before = original(iso);
      const text = cityOf(iso).trim();
      const city = before !== null && text === shown(before) ? before : text;
      if (!current.has(iso) || city !== current.get(iso)) edits[keyOf(iso)] = { city, on: iso };
    });
    close();
    if (Object.keys(edits).length) onSave(edits);
  });
  form.querySelector('[data-cancel]').addEventListener('click', close);
}
