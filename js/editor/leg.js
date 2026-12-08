// 大交通便签：一次编辑一段。
import { weekdayOf, yearOf } from '../store.js';
import { esc, showToast } from '../ui/utils.js';
import { blockOn } from './changes.js';
import { openSheet } from './sheet.js';

const legsOn = (raw, date) => (blockOn(raw, date, 'transport') || {}).items || [];
const asBlock = (items) => (items.length ? { type: 'transport', items } : null);
const timesIn = (text) => String(text || '').match(/\d{1,2}:\d{2}/g) || [];

// “出发～到达”拆成两个框；到达留空就不写分隔号。
function splitPair(text) {
  const [from, ...rest] = String(text || '').split('～');
  return [from, rest.join('～')];
}
const joinPair = (from, to) => (to ? `${from}～${to}` : from);

// 每段都能读出出发时刻时按时刻排序，否则保持原顺序。
function sortLegs(legs) {
  const minutes = (leg) => {
    const [time] = timesIn(splitPair(leg.time)[0]);
    if (!time) return null;
    const [hour, minute] = time.split(':').map(Number);
    return hour * 60 + minute;
  };
  return legs.every((leg) => minutes(leg) !== null) ? [...legs].sort((a, b) => minutes(a) - minutes(b)) : legs;
}

// 这些时刻在当天的哪些文字里还写着。
function mentions(day, times) {
  const textOf = (type, fields) => day.blocks.filter((block) => block.type === type)
    .flatMap((block) => block.items || []).map((item) => fields.map((field) => item[field] || '').join(' ')).join(' ');
  const places = { 摘要: day.summary, 今日安排: textOf('timeline', ['time', 'title', 'note']), 便签: textOf('note', ['text']) };
  const found = Object.entries(places).filter(([, text]) => timesIn(text).some((time) => times.includes(time)));
  const used = times.filter((time) => found.some(([, text]) => timesIn(text).includes(time)));
  return { places: found.map(([name]) => name), times: used };
}

export function openLegSheet(raw, date, index, onSave) {
  const legs = legsOn(raw, date);
  const leg = legs[index] || null;
  const [depart, arrive] = splitPair(leg && leg.time);
  const [from, to] = splitPair(leg && leg.route);
  const field = (label, name, value) => `<label>${label}<input name="${name}" value="${esc(value)}" autocomplete="off"></label>`;
  const options = raw.days.map((day) => `<option value="${esc(day.date)}" ${day.date === date ? 'selected' : ''}>${esc(day.date)} 周${weekdayOf(day.date, yearOf(raw, day.date))}</option>`).join('');

  const { form, close } = openSheet(leg ? '编辑大交通' : '添加大交通', `
    <label>日期<select name="day">${options}</select></label>
    ${field('班次或名称', 'service', leg ? leg.service : '')}
    <div class="ed-two">${field('出发时间', 'depart', depart)}${field('到达时间', 'arrive', arrive)}</div>
    <div class="ed-two">${field('出发地', 'from', from)}${field('到达地', 'to', to)}</div>
    <p class="ed-error" data-warn></p>
    <p class="ed-error" data-error role="alert"></p>
    <div class="ed-actions">
      ${leg ? '<button type="button" class="ed-danger" data-delete>删除这一段</button>' : '<span></span>'}
      <span><button type="button" class="ed-plain" data-cancel>取消</button><button type="submit" class="ed-primary">完成</button></span>
    </div>`);

  const inputs = form.elements;
  const value = (name) => inputs[name].value.trim();
  const warn = form.querySelector('[data-warn]');
  const error = form.querySelector('[data-error]');
  const original = leg ? timesIn(leg.time) : [];

  // 时间或日期改了，而当天别处还写着旧时间时提醒一下（不自动改）。
  form.addEventListener('input', () => {
    error.textContent = '';
    const kept = value('day') === date ? timesIn(`${value('depart')} ${value('arrive')}`) : [];
    const gone = original.filter((time) => !kept.includes(time));
    const { places, times } = mentions(raw.days.find((day) => day.date === date), gone);
    warn.textContent = places.length ? `${date} 的${places.join('、')}里还写着 ${times.join('、')}，记得一起改。` : '';
  });

  form.addEventListener('submit', () => {
    if (!value('service')) { error.textContent = '请填写班次或名称。'; return; }
    const next = { service: value('service'), time: joinPair(value('depart'), value('arrive')), route: joinPair(value('from'), value('to')) };
    const target = value('day');
    const edits = {};
    if (target === date) {
      const items = [...legs];
      if (leg) items[index] = next;
      else items.push(next);
      edits[date] = asBlock(sortLegs(items));
    } else {
      if (leg) edits[date] = asBlock(legs.filter((_, i) => i !== index));
      edits[target] = asBlock(sortLegs([...legsOn(raw, target), next]));
    }
    close();
    onSave(edits);
    if (target !== date) showToast(`已放到 ${target}`);
  });

  form.querySelector('[data-cancel]').addEventListener('click', close);
  const remove = form.querySelector('[data-delete]');
  if (remove) remove.addEventListener('click', () => {
    if (!remove.dataset.armed) {
      remove.dataset.armed = '1';
      remove.textContent = '确认删除';
      return;
    }
    close();
    onSave({ [date]: asBlock(legs.filter((_, i) => i !== index)) });
  });
}
