// 数据层：从 trips/ 读取每趟旅行，并提供所有页面共用的计算。
// 网页编辑可以新建旅行；手动新增则在 trips/ 加一个 JSON，再把文件名写进 trips/index.json。
import { state } from './state.js';

export const trips = [];
// 胶片墙的照片，和旅行无关。
export const wall = [];

async function loadJson(path) {
  const response = await fetch(path, { cache: 'no-cache' });
  if (!response.ok) throw new Error(`${path} 读取失败（${response.status}）`);
  try { return await response.json(); }
  catch (error) { throw new Error(`${path} 格式有误：${error.message}`); }
}

export async function loadTrips() {
  const index = await loadJson('trips/index.json');
  const loaded = await Promise.all(index.trips.map((name) => loadJson(`trips/${name}.json`)));
  trips.push(...loaded.map(normalizeTrip));
  wall.push(...(await loadJson('trips/wall.json')).photos);
}

// 新的在前。
export const startKey = (trip) => `${trip.year}-${trip.startDate}`;
export const sortedTrips = () => [...trips].sort((a, b) => startKey(b).localeCompare(startKey(a)));

// 补齐没填的字段，页面渲染时不必逐处判断。以后编辑器改完数据也走这里。
export function normalizeTrip(trip) {
  trip.days = trip.days || [];
  trip.expenses = trip.expenses || [];
  trip.expenses.forEach((category) => { category.details = category.details || []; });
  trip.companion = trip.companion || {};
  trip.companion.groups = trip.companion.groups || [];
  trip.companion.groups.forEach((group) => { group.items = group.items || []; });
  trip.travellerCount = Math.max(1, Number(trip.travellerCount) || 1);
  trip.duration = calculateTripDuration(trip);
  prepareDays(trip.days);
  return trip;
}

function parseDate(monthDay, year) {
  const [month, day] = monthDay.split('.').map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

// 数据里的日期只写“月.日”。比开始日期靠前的，说明跨到了下一年。
export function yearOf(trip, monthDay) {
  return Number(trip.year) + (monthDay < (trip.startDate || '') ? 1 : 0);
}

export function weekdayOf(monthDay, year) {
  return ['日', '一', '二', '三', '四', '五', '六'][parseDate(monthDay, year).getUTCDay()] || '';
}

export function nextDate(monthDay, year) {
  const date = parseDate(monthDay, year);
  date.setUTCDate(date.getUTCDate() + 1);
  return [date.getUTCMonth() + 1, date.getUTCDate()].map((n) => String(n).padStart(2, '0')).join('.');
}

export function currentTrip() {
  return trips[state.tripIndex];
}

function calculateTripDuration(trip) {
  const { startDate, endDate } = trip;
  if (!startDate || !endDate) return '';
  const dayCount = Math.round((parseDate(endDate, yearOf(trip, endDate)) - parseDate(startDate, trip.year)) / 86400000) + 1;
  return `${dayCount}天${Math.max(dayCount - 1, 0)}晚`;
}

function prepareDays(tripDays) {
  tripDays.forEach((day, index) => {
    day.index = index;
    day.date = day.date || '';
    day.tags = day.tags || [];
    day.blocks = day.blocks || [];
    day.blocks.forEach((block) => {
      if (block.type === 'hotel') { block.name = block.name || ''; block.address = block.address || ''; }
      else block.items = block.items || [];
    });
    day.dayLabel = String(index + 1).padStart(2, '0');
    day.dateCity = (day.city || '').split(' / ').pop();
  });
  return tripDays;
}

export function formatExpenseAmount(value) {
  const cents = Math.round((Number(value) + Number.EPSILON) * 100);
  const integer = Math.floor(cents / 100);
  const decimal = String(cents % 100).padStart(2, '0');
  return decimal === '00' ? String(integer) : `${integer}.${decimal}`;
}

export function buildExpenseSummary(definitions, travellers) {
  const expensesWithTotals = definitions.map((category) => {
    const details = category.details.map((detail) => {
      // “/人”的条目按同行人数计，改人数时自动跟着变。
      const quantity = detail.suffix === '/人' ? travellers : detail.quantity || 1;
      return Object.assign({}, detail, {
        amountLabel: detail.amount ? `${formatExpenseAmount(detail.amount)}${detail.suffix || ''}` : '',
        pending: !detail.amount,
        total: (detail.amount || 0) * quantity
      });
    });
    const total = details.reduce((sum, detail) => sum + detail.total, 0);
    return Object.assign({}, category, { details, total });
  });
  const total = expensesWithTotals.reduce((sum, category) => sum + category.total, 0);
  const pending = total === 0;
  return {
    total: pending ? '' : formatExpenseAmount(total),
    perPerson: pending ? '' : formatExpenseAmount(total / travellers),
    pending,
    expenses: expensesWithTotals.map((category) => Object.assign({}, category, {
      amountLabel: category.total ? formatExpenseAmount(category.total) : '',
      pending: !category.total,
      width: total ? Math.max(4, Math.round(category.total / total * 100)) : 0
    }))
  };
}

// 出发当天起算走过了。按看网页的人本机日期判断。
export function hasDeparted(trip) {
  const now = new Date();
  const two = (n) => String(n).padStart(2, '0');
  return startKey(trip) <= `${now.getFullYear()}-${two(now.getMonth() + 1)}.${two(now.getDate())}`;
}

// 足迹页统计全部由旅行数据自动算出，还没出发的旅行不计。
export function footprintStats() {
  const departed = trips.filter(hasDeparted);
  const unique = (key) => [...new Set(departed.flatMap((trip) => trip[key] || []))];
  const countries = unique('countries');
  const cities = unique('cities');
  const dayCount = departed.reduce((sum, trip) => sum + trip.days.length, 0);
  return [
    { id: 'countries', value: countries.length, label: '国家/地区', detail: countries.join('\n') },
    { id: 'cities', value: cities.length, label: '座城市', detail: departed.map((trip) => (trip.cities || []).join('、')).filter(Boolean).join('\n') },
    { id: 'trips', value: departed.length, label: '次旅行' },
    { id: 'days', value: dayCount, label: '天数' }
  ];
}

export function hotelOf(day) {
  return day.blocks.find((block) => block.type === 'hotel');
}

export function hasHotelAddress(hotel) {
  return Boolean(hotel && hotel.name && hotel.address && !/待定|待补充|旅程结束/.test(hotel.address));
}

// 汇总各天的大交通积木。
export function transportsFor(trip) {
  return trip.days.flatMap((day) => day.blocks.filter((block) => block.type === 'transport')
    .flatMap((block) => block.items).map((leg) => ({ ...leg, date: day.date.split('.').map(Number).join('.') })));
}

// 连续入住同一家酒店合并成一次。
export function staysFor(trip) {
  const stays = [];
  trip.days.forEach((day, index) => {
    const hotel = hotelOf(day);
    if (!hotel) return;
    const previous = stays[stays.length - 1];
    const checkOut = trip.days[index + 1] ? trip.days[index + 1].date : nextDate(day.date, yearOf(trip, day.date));
    if (previous && previous.hotel === hotel.name && previous.hotelAddress === hotel.address && previous.lastIndex === index - 1) {
      previous.lastDate = day.date;
      previous.lastIndex = index;
      previous.checkOut = checkOut;
    } else stays.push({ hotel: hotel.name, hotelAddress: hotel.address, date: day.date, dateCity: day.dateCity, index, pending: !hasHotelAddress(hotel), checkIn: day.date, checkOut, lastDate: day.date, lastIndex: index });
  });
  return stays;
}
