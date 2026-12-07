// 改动记录。一项改动 = { id, file, dates: { '09.29': { before, after } } }，before/after 是当天的住宿积木或 null。
// 任意两项改动不会涉及同一天，所以可以单独勾选发布。

export const clone = (value) => JSON.parse(JSON.stringify(value));

export const sameHotel = (a, b) => (!a && !b) || Boolean(a && b && a.name === b.name && a.address === b.address);

export function hotelOn(raw, date) {
  const day = (raw.days || []).find((item) => item.date === date);
  return (day && (day.blocks || []).find((block) => block.type === 'hotel')) || null;
}

function setHotel(raw, date, hotel) {
  const day = (raw.days || []).find((item) => item.date === date);
  if (!day) return;
  const blocks = day.blocks || (day.blocks = []);
  const at = blocks.findIndex((block) => block.type === 'hotel');
  if (at >= 0) blocks.splice(at, 1);
  if (!hotel) return;
  const afterTransport = blocks.map((block) => block.type).lastIndexOf('transport') + 1;
  blocks.splice(at >= 0 ? at : afterTransport, 0, clone(hotel));
}

export function applyChanges(raw, changes) {
  changes.forEach((change) => Object.entries(change.dates).forEach(([date, { after }]) => setHotel(raw, date, after)));
  return raw;
}

// 把一次编辑并进改动列表；碰到同一天的旧改动就合成一项。published 是已发布的原始数据。
export function addEdit(changes, file, edits, published) {
  const overlaps = (change) => change.file === file && Object.keys(change.dates).some((date) => date in edits);
  const dates = Object.assign({}, ...changes.filter(overlaps).map((change) => clone(change.dates)));
  Object.entries(edits).forEach(([date, after]) => {
    const before = dates[date] ? dates[date].before : hotelOn(published, date);
    dates[date] = { before, after };
  });
  Object.keys(dates).forEach((date) => { if (sameHotel(dates[date].before, dates[date].after)) delete dates[date]; });
  const rest = changes.filter((change) => !overlaps(change));
  if (Object.keys(dates).length) rest.push({ id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, file, dates });
  return rest;
}

// 线上内容既不是改动前、也不是改动后：说明别处改过。
export function conflictDates(raw, change) {
  return Object.keys(change.dates).filter((date) => {
    const now = hotelOn(raw, date);
    return !sameHotel(now, change.dates[date].before) && !sameHotel(now, change.dates[date].after);
  });
}

export function describe(change) {
  const dates = Object.keys(change.dates).sort();
  const values = dates.map((date) => change.dates[date]);
  const verb = values.every((v) => !v.before) ? '新增' : values.every((v) => !v.after) ? '删除' : '修改';
  const names = [...new Set(values.map((v) => (v.after || v.before).name))].join('、');
  const range = dates.length > 1 ? `${dates[0]}～${dates[dates.length - 1]}` : dates[0];
  return `${range} 住宿${verb}：${names}`;
}
