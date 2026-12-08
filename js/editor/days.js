// 行程页的时间轴弹窗：只改每天的城市。有哪些天由足迹页的起止日期决定。
import { yearOf, weekdayOf } from '../store.js';
import { esc } from '../ui/utils.js';
import { openSheet } from './sheet.js';

// 数据里可能写成“出发 / 墨尔本”，日期卡只显示最后一段。
const shown = (city) => String(city || '').split(' / ').pop();

export function openDaysSheet(raw, onSave) {
  const days = raw.days || [];
  const cities = raw.cities || [];
  const isoOf = (date) => `${yearOf(raw, date)}-${date.replace('.', '-')}`;

  const { form, close } = openSheet('编辑每日城市', `
    <div class="ed-days-list" data-list>${days.map((day, i) => `
      <div class="ed-day">
        <b>${String(i + 1).padStart(2, '0')}</b>
        <span>${day.date} 周${weekdayOf(day.date, yearOf(raw, day.date))}</span>
        <input data-day="${day.date}" value="${esc(shown(day.city))}" aria-label="${day.date} 城市" autocomplete="off">
      </div>`).join('')}
    </div>
    <div class="ed-actions">
      <span class="ed-count">共 ${days.length} 天</span>
      <span><button type="button" class="ed-plain" data-cancel>取消</button><button type="submit" class="ed-primary">完成</button></span>
    </div>`);
  form.classList.add('ed-days');
  const list = form.querySelector('[data-list]');

  // 点到哪一天，就在那一行下面列出足迹页填的城市。
  const chips = document.createElement('div');
  chips.className = 'ed-chips';
  chips.innerHTML = cities.map((city) => `<button type="button" data-city="${esc(city)}">${esc(city)}</button>`).join('');
  list.addEventListener('focusin', (e) => {
    if (!cities.length || !e.target.matches('input')) return;
    const row = e.target.closest('.ed-day');
    if (chips.previousElementSibling === row) return;
    // 上面一行的标签收起时，别让正在点的这一行跳走。
    const top = row.offsetTop;
    row.after(chips);
    list.scrollTop += row.offsetTop - top;
    if (chips.offsetTop + chips.offsetHeight > list.scrollTop + list.clientHeight) chips.scrollIntoView({ block: 'nearest' });
  });
  // 点标签时不让输入框失去焦点，手机键盘不会收起又弹出。
  chips.addEventListener('mousedown', (e) => e.preventDefault());
  chips.addEventListener('click', (e) => {
    const chip = e.target.closest('[data-city]');
    if (chip) chips.previousElementSibling.querySelector('input').value = chip.dataset.city;
  });

  form.addEventListener('submit', () => {
    const edits = {};
    list.querySelectorAll('input').forEach((input) => {
      const date = input.dataset.day;
      const before = days.find((day) => day.date === date).city || '';
      const text = input.value.trim();
      if (text !== shown(before)) edits[date] = { city: text, on: isoOf(date) };
    });
    close();
    if (Object.keys(edits).length) onSave(edits);
  });
  form.querySelector('[data-cancel]').addEventListener('click', close);
}
