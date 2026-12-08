// 改动记录。一项改动 = { id, file, type, dates: { '09.29': { before, after } } }，
// type 是积木类型（'hotel' / 'transport' / 'timeline' / 'note'），before/after 是当天的该积木或 null；
// 'overview' 指当天总览，before/after 是 { title, summary, tags }（全空记作 null）。
// 'days' 指时间轴：{ city, year } 表示这一天存在，null 表示没有；删除时 before 另存整天内容 day，
// 新增或改动时另记完整日期 on（YYYY-MM-DD）。一趟旅行的时间轴改动合成一项。
// 花销不按天记：'expense' 的键是类别 id，值是 { name, items }；'travellers' 的键固定为 travellers，值是 { count }。
// 'checklist' 的键是随行清单 id，值是 { name, note, items }，null 表示没有这个清单。
// 足迹页：'info' 的键固定为 info，值是旅行的 { title, countries, cities, route, photo }；
// 'photo' 指胶片墙（file 固定为 wall），键是照片 id，值是 { src, date, place }。
// 'newtrip' / 'removetrip' 的键固定为 trip，值是整趟旅行。没发布的新旅行，后续编辑直接并进它的 after（foldEdit）。
// 同一类型的任意两项改动不会涉及同一天，所以可以单独勾选发布。

import { yearOf } from '../store.js';

export const clone = (value) => JSON.parse(JSON.stringify(value));

// 比较内容时忽略字段顺序和空字段。
function canon(value) {
  if (Array.isArray(value)) return `[${value.map(canon).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value).sort().filter((key) => value[key] !== '' && value[key] !== undefined).map((key) => `${key}:${canon(value[key])}`).join(',')}}`;
  }
  return JSON.stringify(value === undefined ? null : value);
}
export const same = (a, b) => canon(a || null) === canon(b || null);

// 早期草稿里只有住宿，没有 type 字段。
export const typeOf = (change) => change.type || 'hotel';
export const TYPE_NAMES = { hotel: '住宿', transport: '大交通', timeline: '今日安排', note: '便签', overview: '当天总览', days: '时间轴', expense: '花销', travellers: '同行人数', checklist: '清单', info: '旅行信息', photo: '胶片墙', newtrip: '新建旅行', removetrip: '删除旅行' };
// 这几类的键不是日期。
export const isDated = (change) => !['expense', 'travellers', 'checklist', 'info', 'photo', 'newtrip', 'removetrip'].includes(typeOf(change));
// 整趟旅行的增删，不走逐项套用。
export const isWholeTrip = (change) => ['newtrip', 'removetrip'].includes(typeOf(change));

// 新增积木时按这个顺序插入。
const ORDER = ['transport', 'hotel', 'timeline', 'note'];

const dayOn = (raw, date) => (raw.days || []).find((item) => item.date === date) || null;
const EMPTY_OVERVIEW = { title: '', summary: '', tags: [] };

const categoryOn = (raw, id) => (raw.expenses || []).find((category) => category.id === id) || null;

const groupsIn = (raw) => (raw.companion && raw.companion.groups) || [];

const INFO_FIELDS = { title: '名称', countries: '国家/地区', cities: '城市', photo: '封面照片' };
export const infoOf = (raw) => ({ title: raw.title || '', countries: raw.countries || [], cities: raw.cities || [], route: raw.route || '', photo: raw.photo || '' });

export function blockOn(raw, date, type) {
  if (type === 'newtrip' || type === 'removetrip') return raw;
  if (type === 'info') return infoOf(raw);
  if (type === 'photo') {
    const photo = (raw.photos || []).find((item) => item.id === date);
    return photo ? { src: photo.src, date: photo.date, place: photo.place || '' } : null;
  }
  if (type === 'checklist') {
    const group = groupsIn(raw).find((item) => item.id === date);
    return group ? { name: group.name, note: group.note || '', items: group.items || [] } : null;
  }
  if (type === 'travellers') return { count: Math.max(1, Number(raw.travellerCount) || 1) };
  if (type === 'expense') {
    const category = categoryOn(raw, date);
    return category ? { name: category.name, items: category.details || [] } : null;
  }
  const day = dayOn(raw, date);
  if (!day) return null;
  if (type === 'days') return { city: day.city || '', year: yearOf(raw, day.date) };
  if (type === 'overview') {
    const { title = '', summary = '', tags = [] } = day;
    return title || summary || tags.length ? { title, summary, tags } : null;
  }
  return (day.blocks || []).find((block) => block.type === type) || null;
}

function setBlock(raw, date, type, value) {
  if (type === 'info') { Object.assign(raw, clone(value)); return; }
  if (type === 'photo') {
    const photos = raw.photos || (raw.photos = []);
    const at = photos.findIndex((item) => item.id === date);
    if (!value) { if (at >= 0) photos.splice(at, 1); }
    else if (at >= 0) Object.assign(photos[at], value);
    else photos.push({ id: date, ...value });
    return;
  }
  if (type === 'checklist') {
    const companion = raw.companion || (raw.companion = {});
    const groups = companion.groups || (companion.groups = []);
    const at = groups.findIndex((item) => item.id === date);
    if (!value) { if (at >= 0) groups.splice(at, 1); }
    else if (at >= 0) Object.assign(groups[at], clone(value));
    else groups.push({ id: date, en: '', ...clone(value) });
    return;
  }
  if (type === 'travellers') { raw.travellerCount = value.count; return; }
  if (type === 'expense') {
    let category = categoryOn(raw, date);
    if (!category) (raw.expenses || (raw.expenses = [])).push(category = { id: date, name: value.name });
    category.details = clone(value.items);
    return;
  }
  const day = dayOn(raw, date);
  if (!day) return;
  if (type === 'overview') { Object.assign(day, clone(value || EMPTY_OVERVIEW)); return; }
  const blocks = day.blocks || (day.blocks = []);
  const at = blocks.findIndex((block) => block.type === type);
  if (at >= 0) blocks.splice(at, 1);
  if (!value) return;
  const later = blocks.findIndex((block) => ORDER.indexOf(block.type) > ORDER.indexOf(type));
  blocks.splice(at >= 0 ? at : later >= 0 ? later : blocks.length, 0, clone(value));
}

// 增删日期、改城市，再按日期排好并更新旅行的起止日期。
function applyDays(raw, changes) {
  const entries = (raw.days || []).map((day) => ({ on: `${yearOf(raw, day.date)}-${day.date.replace('.', '-')}`, day }));
  changes.forEach((change) => Object.entries(change.dates).forEach(([date, { after, on }]) => {
    const at = entries.findIndex((entry) => entry.day.date === date);
    if (!after) { if (at >= 0) entries.splice(at, 1); }
    else if (at >= 0) {
      entries[at].day.city = after.city;
      if (on) entries[at].on = on;
    }
    else entries.push({ on, day: { date, city: after.city, title: '', summary: '', tags: [], blocks: [] } });
  }));
  entries.sort((a, b) => a.on.localeCompare(b.on));
  raw.days = entries.map((entry) => entry.day);
  if (!entries.length) return;
  raw.year = Number(entries[0].on.slice(0, 4));
  raw.startDate = raw.days[0].date;
  raw.endDate = raw.days[raw.days.length - 1].date;
}

export function applyChanges(raw, changes) {
  // 先处理时间轴，新增的日子才能接着写内容。
  const days = changes.filter((change) => typeOf(change) === 'days');
  if (days.length) applyDays(raw, days);
  changes.filter((change) => typeOf(change) !== 'days' && !isWholeTrip(change))
    .forEach((change) => Object.entries(change.dates).forEach(([date, { after }]) => setBlock(raw, date, typeOf(change), after)));
  return raw;
}

// 编辑还没发布的新旅行：直接改它本身。
export function foldEdit(trip, type, edits) {
  const dates = Object.fromEntries(Object.entries(edits).map(([date, value]) => (type === 'days'
    ? [date, { after: value && { city: value.city }, on: value && value.on }]
    : [date, { after: value }])));
  return applyChanges(clone(trip), [{ type, dates }]);
}

// 把一次编辑并进改动列表；碰到同类型、同一天的旧改动就合成一项。published 是已发布的原始数据。
export function addEdit(changes, file, type, edits, published) {
  const overlaps = (change) => change.file === file && typeOf(change) === type && (type === 'days' || Object.keys(change.dates).some((date) => date in edits));
  const dates = Object.assign({}, ...changes.filter(overlaps).map((change) => clone(change.dates)));
  Object.entries(edits).forEach(([date, value]) => {
    let before = dates[date] ? dates[date].before : blockOn(published, date, type);
    let after = value;
    const extra = {};
    if (type === 'days') {
      if (value) { after = { city: value.city, year: Number(value.on.slice(0, 4)) }; extra.on = value.on; }
      if (before) before = value ? { city: before.city, year: before.year } : { city: before.city, year: before.year, day: before.day || clone(dayOn(published, date)) };
    }
    dates[date] = { before, after, ...extra };
  });
  Object.keys(dates).forEach((date) => { if (same(dates[date].before, dates[date].after)) delete dates[date]; });
  const rest = changes.filter((change) => !overlaps(change));
  if (Object.keys(dates).length) rest.push({ id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, file, type, dates });
  return rest;
}

// 早先暂存的时间轴改动没记年份，按线上数据补齐。
export function fillYears(raw, change) {
  Object.entries(change.dates).forEach(([date, { before, after, on }]) => {
    const year = on ? Number(on.slice(0, 4)) : yearOf(raw, date);
    [before, after].forEach((side) => { if (side && side.year === undefined) side.year = year; });
  });
}

// 线上内容既不是改动前、也不是改动后：说明别处改过。
export function conflictDates(raw, change) {
  const type = typeOf(change);
  return Object.keys(change.dates).filter((date) => {
    const { before, after } = change.dates[date];
    // 删掉一天：别处若在这天写了新内容，不能悄悄删掉。
    if (type === 'days' && !after) {
      const day = dayOn(raw, date);
      return Boolean(day && !(before && same(day, before.day)));
    }
    const now = blockOn(raw, date, type);
    const old = type === 'days' && before ? { city: before.city, year: before.year } : before;
    return !same(now, old) && !same(now, after);
  });
}

// 发现冲突后记下线上现状：再点一次发布就以本机版本为准。
export function rebase(raw, change, date) {
  const type = typeOf(change);
  const now = blockOn(raw, date, type);
  change.dates[date].before = type === 'days' && now && !change.dates[date].after ? { ...now, day: clone(dayOn(raw, date)) } : now;
}

// 时间轴删掉一天后，这天还没发布的其他改动一起丢掉。
export function dropDates(changes, file, dates) {
  changes.filter((change) => change.file === file && typeOf(change) !== 'days')
    .forEach((change) => dates.forEach((date) => { delete change.dates[date]; }));
  return changes.filter((change) => Object.keys(change.dates).length);
}

function describeHotel(dates, change) {
  const values = dates.map((date) => change.dates[date]);
  const verb = values.every((v) => !v.before) ? '新增' : values.every((v) => !v.after) ? '删除' : '修改';
  const names = [...new Set(values.map((v) => (v.after || v.before).name))].join('、');
  const range = dates.length > 1 ? `${dates[0]}～${dates[dates.length - 1]}` : dates[0];
  return `${range} 住宿${verb}：${names}`;
}

// 大交通、今日安排和便签都是一天里的若干条，按条目比较出新增、删除还是修改。
function describeItems(dates, change) {
  const type = typeOf(change);
  const nameOf = (item) => {
    if (type !== 'note') return type === 'transport' ? item.service : item.title;
    const text = String(item.text || '').split('\n')[0].replace(/^(•|\d+\.)\s*|\*/g, '');
    return !text ? '图片' : text.length > 12 ? `${text.slice(0, 12)}…` : text;
  };
  const entries = (side) => dates.flatMap((date) => ((change.dates[date][side] || {}).items || []).map((item) => ({ key: date + canon(item), name: nameOf(item) })));
  const before = entries('before');
  const after = entries('after');
  const removed = before.filter((old) => !after.some((item) => item.key === old.key));
  const added = after.filter((item) => !before.some((old) => old.key === item.key));
  const verb = !removed.length ? '新增' : !added.length ? '删除' : '修改';
  const names = [...new Set((added.length ? added : removed).map((item) => item.name))].join('、');
  return `${dates.join('、')} ${TYPE_NAMES[type]}${verb}：${names}`;
}

function describeOverview(dates, change) {
  const fields = { title: '标题', summary: '摘要', tags: '标签' };
  const changed = Object.keys(fields).filter((key) => dates.some((date) => !same((change.dates[date].before || EMPTY_OVERVIEW)[key], (change.dates[date].after || EMPTY_OVERVIEW)[key])));
  return `${dates.join('、')} 当天总览修改：${changed.map((key) => fields[key]).join('、')}`;
}

function describeDays(dates, change) {
  const count = (test) => dates.filter((date) => test(change.dates[date])).length;
  const parts = [
    [count((v) => !v.before && v.after), (n) => `新增 ${n} 天`],
    [count((v) => v.before && !v.after), (n) => `删除 ${n} 天`],
    [count((v) => v.before && v.after && v.before.city !== v.after.city), (n) => `改 ${n} 天城市`],
    [count((v) => v.before && v.after && v.before.year !== v.after.year), (n) => `改 ${n} 天年份`]
  ];
  return `时间轴修改：${parts.filter(([n]) => n).map(([n, text]) => text(n)).join('、')}`;
}

// 花销删错了不容易发现，新增、修改、删除分开列。
function describeExpense(keys, change) {
  const entries = (side) => keys.flatMap((id) => ((change.dates[id][side] || {}).items || []).map((item) => ({ key: id + canon(item), name: item.title })));
  const before = entries('before');
  const after = entries('after');
  const gone = before.filter((old) => !after.some((item) => item.key === old.key)).map((item) => item.name);
  const fresh = after.filter((item) => !before.some((old) => old.key === item.key)).map((item) => item.name);
  const parts = [
    ['新增', fresh.filter((name) => !gone.includes(name))],
    ['修改', fresh.filter((name) => gone.includes(name))],
    ['删除', gone.filter((name) => !fresh.includes(name))]
  ];
  const categories = keys.map((id) => (change.dates[id].after || change.dates[id].before).name).join('、');
  return `${categories}支出${parts.filter(([, list]) => list.length).map(([verb, list]) => `${verb}：${[...new Set(list)].join('、')}`).join('；')}`;
}

function describePhotos(ids, change) {
  const count = (test) => ids.filter((id) => test(change.dates[id])).length;
  const parts = [
    [count((v) => !v.before && v.after), '新增'],
    [count((v) => v.before && v.after), '修改'],
    [count((v) => v.before && !v.after), '删除']
  ];
  return `胶片墙${parts.filter(([n]) => n).map(([n, verb]) => `${verb} ${n} 张`).join('、')}`;
}

export function describe(change) {
  const dates = Object.keys(change.dates).sort();
  const type = typeOf(change);
  if (type === 'photo') return describePhotos(dates, change);
  if (type === 'newtrip') return `新建旅行：${change.dates.trip.after.title}`;
  if (type === 'removetrip') return `删除旅行：${change.dates.trip.before.title}`;
  if (type === 'info') {
    const { before, after } = change.dates.info;
    const changed = Object.keys(INFO_FIELDS).filter((key) => !same(before[key], after[key]));
    return `旅行信息修改：${changed.map((key) => INFO_FIELDS[key]).join('、')}`;
  }
  if (type === 'days') return describeDays(dates, change);
  if (type === 'expense') return describeExpense(dates, change);
  if (type === 'checklist') {
    const { before, after } = change.dates[dates[0]];
    return `清单${!before ? '新增' : !after ? '删除' : '修改'}：${(after || before).name}`;
  }
  if (type === 'travellers') return `同行人数改为 ${change.dates.travellers.after.count} 人`;
  if (type === 'overview') return describeOverview(dates, change);
  return type === 'hotel' ? describeHotel(dates, change) : describeItems(dates, change);
}
