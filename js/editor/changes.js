// 改动记录。一项改动 = { id, file, type, dates: { '09.29': { before, after } } }，
// type 是积木类型（'hotel' / 'transport' / 'timeline' / 'note'），before/after 是当天的该积木或 null；
// 'overview' 指当天总览，before/after 是 { title, summary, tags }。
// 同一类型的任意两项改动不会涉及同一天，所以可以单独勾选发布。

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
export const TYPE_NAMES = { hotel: '住宿', transport: '大交通', timeline: '今日安排', note: '便签', overview: '当天总览' };

// 新增积木时按这个顺序插入。
const ORDER = ['transport', 'hotel', 'timeline', 'note'];

export function blockOn(raw, date, type) {
  const day = (raw.days || []).find((item) => item.date === date);
  if (!day) return null;
  if (type === 'overview') return { title: day.title || '', summary: day.summary || '', tags: day.tags || [] };
  return (day.blocks || []).find((block) => block.type === type) || null;
}

function setBlock(raw, date, type, value) {
  const day = (raw.days || []).find((item) => item.date === date);
  if (!day) return;
  if (type === 'overview') { Object.assign(day, clone(value)); return; }
  const blocks = day.blocks || (day.blocks = []);
  const at = blocks.findIndex((block) => block.type === type);
  if (at >= 0) blocks.splice(at, 1);
  if (!value) return;
  const later = blocks.findIndex((block) => ORDER.indexOf(block.type) > ORDER.indexOf(type));
  blocks.splice(at >= 0 ? at : later >= 0 ? later : blocks.length, 0, clone(value));
}

export function applyChanges(raw, changes) {
  changes.forEach((change) => Object.entries(change.dates).forEach(([date, { after }]) => setBlock(raw, date, typeOf(change), after)));
  return raw;
}

// 把一次编辑并进改动列表；碰到同类型、同一天的旧改动就合成一项。published 是已发布的原始数据。
export function addEdit(changes, file, type, edits, published) {
  const overlaps = (change) => change.file === file && typeOf(change) === type && Object.keys(change.dates).some((date) => date in edits);
  const dates = Object.assign({}, ...changes.filter(overlaps).map((change) => clone(change.dates)));
  Object.entries(edits).forEach(([date, after]) => {
    const before = dates[date] ? dates[date].before : blockOn(published, date, type);
    dates[date] = { before, after };
  });
  Object.keys(dates).forEach((date) => { if (same(dates[date].before, dates[date].after)) delete dates[date]; });
  const rest = changes.filter((change) => !overlaps(change));
  if (Object.keys(dates).length) rest.push({ id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, file, type, dates });
  return rest;
}

// 线上内容既不是改动前、也不是改动后：说明别处改过。
export function conflictDates(raw, change) {
  return Object.keys(change.dates).filter((date) => {
    const now = blockOn(raw, date, typeOf(change));
    return !same(now, change.dates[date].before) && !same(now, change.dates[date].after);
  });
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
  const changed = Object.keys(fields).filter((key) => dates.some((date) => !same(change.dates[date].before[key], change.dates[date].after[key])));
  return `${dates.join('、')} 当天总览修改：${changed.map((key) => fields[key]).join('、')}`;
}

export function describe(change) {
  const dates = Object.keys(change.dates).sort();
  const type = typeOf(change);
  if (type === 'overview') return describeOverview(dates, change);
  return type === 'hotel' ? describeHotel(dates, change) : describeItems(dates, change);
}
