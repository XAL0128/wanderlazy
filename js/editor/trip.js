// 足迹页的旅行弹窗：名称、起止日期、国家、城市、封面。日期和城市在这里定，行程页跟着走。
import { yearOf } from '../store.js';
import { esc } from '../ui/utils.js';
import { infoOf, same } from './changes.js';
import { bindImageField, imageFieldHtml } from './image.js';
import { openSheet } from './sheet.js';

const MAX_DAYS = 365;
const CATEGORIES = [
  { id: 'accommodation', name: '住宿', color: '#ba6e48' },
  { id: 'transport', name: '交通', color: '#375342' },
  { id: 'activities', name: '活动项目', color: '#c49538' },
  { id: 'food', name: '美食', color: '#f0cf98' },
  { id: 'shopping', name: '购物', color: '#c8bd83' }
];

const keyOf = (iso) => iso.slice(5).replace('-', '.');
const isoOf = (trip, date) => `${yearOf(trip, date)}-${date.replace('.', '-')}`;
const split = (text) => text.split(/[、，,]/).map((part) => part.trim()).filter(Boolean);

function rangeBetween(start, end) {
  const from = Date.parse(`${start}T00:00:00Z`);
  const to = Date.parse(`${end}T00:00:00Z`);
  const count = Math.round((to - from) / 86400000) + 1;
  if (!(count >= 1 && count <= MAX_DAYS) || start < '2000' || end >= '2101') return null;
  return Array.from({ length: count }, (_, i) => new Date(from + i * 86400000).toISOString().slice(0, 10));
}

const emptyDay = (date, city) => ({ date, city, title: '', summary: '', tags: [], blocks: [] });

// 花销类别和随行清单沿用最近那趟旅行的。
function newTrip(info, range, template) {
  const year = Number(range[0].slice(0, 4));
  const stamp = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
  const categories = (template && template.expenses && template.expenses.length ? template.expenses : CATEGORIES)
    .map(({ id, name, color }) => ({ id, name, color, details: [] }));
  const groups = ((template && template.companion && template.companion.groups) || []);
  return [`${year}-${stamp}`, {
    id: `trip-${year}-${stamp}`,
    title: info.title,
    startDate: keyOf(range[0]),
    endDate: keyOf(range[range.length - 1]),
    year,
    travellerCount: 1,
    route: info.route,
    photo: info.photo,
    countries: info.countries,
    cities: info.cities,
    days: range.map((iso) => emptyDay(keyOf(iso), info.cities[0] || '')),
    expenses: categories,
    companion: { groups: JSON.parse(JSON.stringify(groups)) }
  }];
}

// raw 为空表示新建。published 用来认出“删了还没发布又加回来”的天。
export function openTripSheet({ raw, published, template, removable }, actions) {
  const old = raw ? infoOf(raw) : { title: '', countries: [], cities: [], route: '', photo: '' };
  const current = new Map(((raw && raw.days) || []).map((day) => [isoOf(raw, day.date), day.city || '']));
  const online = new Map(((published && published.days) || []).map((day) => [isoOf(published, day.date), day.city || '']));
  const dates = [...current.keys()];
  const first = dates[0] || '';
  const last = dates[dates.length - 1] || '';

  const { form, close } = openSheet(raw ? '编辑旅行' : '新建旅行', `
    <label>名称<input name="heading" value="${esc(old.title)}" autocomplete="off"></label>
    <div class="ed-two">
      <label>开始日期<input type="date" name="start" value="${first}"></label>
      <label>结束日期<input type="date" name="end" value="${last}"></label>
    </div>
    <p class="ed-info" data-count></p>
    <label>国家/地区<input name="countries" value="${esc(old.countries.join('、'))}" autocomplete="off"></label>
    <label>城市<input name="cities" value="${esc(old.cities.join('、'))}" placeholder="按路线顺序，用顿号分开" autocomplete="off"></label>
    ${imageFieldHtml('封面照片')}
    <p class="ed-error" data-error role="alert"></p>
    <div class="ed-actions">
      ${raw && removable ? '<button type="button" class="ed-danger" data-delete>删除旅行</button>' : '<span></span>'}
      <span><button type="button" class="ed-plain" data-cancel>取消</button><button type="submit" class="ed-primary" data-done>完成</button></span>
    </div>`);

  const { heading, start, end, countries, cities } = form.elements;
  const count = form.querySelector('[data-count]');
  const error = form.querySelector('[data-error]');
  const done = form.querySelector('[data-done]');
  const photo = bindImageField(form, old.photo, (message) => { error.textContent = message; });
  let confirmed = false;

  const plan = () => {
    const range = start.value && end.value ? rangeBetween(start.value, end.value) : null;
    // 数据按“月.日”记天：月日还在范围里就是同一天，只是年份可能变了。
    const keys = range && range.map(keyOf);
    return { range, removed: range ? dates.filter((iso) => !keys.includes(keyOf(iso))) : [] };
  };
  const refresh = () => {
    confirmed = false;
    done.textContent = '完成';
    error.textContent = '';
    const { range, removed } = plan();
    count.textContent = range ? `共 ${range.length} 天${removed.length ? `，将删除 ${removed.length} 天` : ''}` : '';
  };
  form.addEventListener('input', refresh);
  refresh();

  form.addEventListener('submit', () => {
    const title = heading.value.trim();
    if (!title) { error.textContent = '请填写名称。'; return; }
    const { range, removed } = plan();
    if (!range) { error.textContent = start.value && end.value ? '请检查起止日期。' : '请选好起止日期。'; return; }
    if (photo.busy) { error.textContent = '图片还在处理，稍等一下。'; return; }
    if (removed.length && !confirmed) {
      error.textContent = `将删除 ${removed.length} 天，这些天的交通、住宿、安排和便签会一起删掉。再点一次确认。`;
      done.textContent = '确认删除并完成';
      confirmed = true;
      return;
    }
    // 没动过的栏目原样保留。
    const cityList = cities.value === old.cities.join('、') ? old.cities : split(cities.value);
    const info = {
      title,
      countries: countries.value === old.countries.join('、') ? old.countries : split(countries.value),
      cities: cityList,
      route: cityList === old.cities ? old.route : cityList.join(' → '),
      photo: photo.value
    };
    close();
    if (!raw) { actions.create(...newTrip(info, range, template)); return; }

    const days = {};
    removed.forEach((iso) => { days[keyOf(iso)] = null; });
    range.filter((iso) => !current.has(iso)).forEach((iso) => {
      const key = keyOf(iso);
      const sameDay = (map) => [...map.keys()].find((other) => keyOf(other) === key);
      const from = sameDay(current) ? current : online;
      const old = sameDay(from);
      days[key] = { city: old ? from.get(old) : info.cities[0] || '', on: iso };
    });
    actions.save({ info: same(info, old) ? null : info, days });
  });

  form.querySelector('[data-cancel]').addEventListener('click', close);
  const remove = form.querySelector('[data-delete]');
  if (remove) remove.addEventListener('click', () => {
    if (!remove.dataset.armed) {
      remove.dataset.armed = '1';
      remove.textContent = '确认删除旅行';
      error.textContent = '整趟旅行的行程、花销和清单都会删掉。';
      return;
    }
    close();
    actions.remove();
  });
}
