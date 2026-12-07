import { state, root } from '../state.js';
import { currentTrip, staysFor, hotelOf, hasHotelAddress } from '../store.js';
import { esc, copyable, showToast, PIN_ICON } from '../ui/utils.js';

const companionChecks = new Map();

function checksFor(tripId) {
  if (!companionChecks.has(tripId)) {
    let saved = [];
    try {
      const value = JSON.parse(localStorage.getItem(`wanderlazy-companion:${tripId}`) || '[]');
      if (Array.isArray(value)) saved = value.filter((id) => typeof id === 'string');
    } catch (_) { /* 浏览器禁用存储时，清单仍可在本次访问中使用。 */ }
    companionChecks.set(tripId, new Set(saved));
  }
  return companionChecks.get(tripId);
}

function tasksOf(trip) {
  return trip.companion.groups.filter((group) => group.type === 'checklist').flatMap((group) => group.items);
}

export function renderGuide() {
  const trip = currentTrip();
  const { groups } = trip.companion;
  const checked = checksFor(trip.id);
  const tasks = tasksOf(trip);
  const completed = tasks.filter((task) => checked.has(task.id)).length;
  const openFolders = state.openFolders[trip.id] || (state.openFolders[trip.id] = new Set([groups[0].id]));
  const cardsHtml = groups.map((group, index) => {
    const isInfo = group.type !== 'checklist';
    const items = group.items || [];
    const count = items.filter((task) => checked.has(task.id)).length;
    const infoCount = group.type === 'major-transport' ? `${items.length} 段行程`
      : group.type === 'stays' ? `${staysFor(trip).length} 次入住` : '信息页';
    return `<details class="comp-folder comp-${group.id}" data-folder="${group.id}" data-trip="${trip.id}" ${openFolders.has(group.id) ? 'open' : ''}>
      <summary>
        <span class="comp-folder-number num-hand">${String(index + 1).padStart(2, '0')}</span>
        <span class="comp-folder-title"><strong>${group.name}</strong><small>${group.en}</small></span>
        <span class="comp-folder-note">${group.note}</span>
        <span class="comp-folder-count${isInfo ? ' comp-folder-info-label' : ''}"${isInfo ? '' : ` data-group-count="${group.id}"`}>${isInfo ? infoCount : `${count} / ${items.length} 已核对`}</span>
        <span class="comp-folder-toggle" aria-hidden="true"></span>
      </summary>
      ${isInfo ? `<div class="comp-folder-body comp-info-body">${renderCompanionInfo(group)}</div>` : !group.reference ? `<div class="comp-folder-body comp-list-body">
        ${items.map((task) => `<label class="comp-check"><input type="checkbox" data-comp-check="${task.id}" ${checked.has(task.id) ? 'checked' : ''}><span><b>${esc(task.title)}</b></span></label>`).join('')}
      </div>` : `        <div class="comp-folder-body">
        <section class="comp-checks"><h2><span>出发前</span> 核对一下</h2>
          ${items.map((task) => `<label class="comp-check"><input type="checkbox" data-comp-check="${task.id}" ${checked.has(task.id) ? 'checked' : ''}><span><b>${esc(task.title)}</b><small>${esc(task.note)}</small></span></label>`).join('')}
        </section>
        <section class="comp-reference"><h2><span>在路上</span> 随手翻看</h2>${renderCompanionReference(group.reference)}</section>
      </div>`}
    </details>`;
  }).join('');
  return `
    <div class="scr-page comp-page">
      <div class="scr-itin-head">
        <button type="button" class="scr-trip-picker" data-action="open-trip-picker">${esc(trip.title)} <span>▾</span></button>
        <div class="scr-itin-duration num">${trip.startDate} — ${trip.endDate} · ${trip.duration}</div>
      </div>
      <div class="comp-intro">
        <div><span class="comp-eyebrow">A LITTLE READY, A LITTLE FREE</span><h1>出发前收好，一路上随行。</h1><p>把准备勾在这里，把常用的留在手边。</p></div>
        <div class="comp-progress"><span><b class="num-hand" data-comp-total>${completed}</b><span> / ${tasks.length} 已核对</span></span><div role="progressbar" aria-label="行前核对进度" aria-valuemin="0" aria-valuemax="${tasks.length}" aria-valuenow="${completed}"><i style="width:${tasks.length ? completed / tasks.length * 100 : 0}%"></i></div></div>
      </div>
      <div class="comp-folders">${cardsHtml}</div>
      <p class="comp-footnote">核对过的资料，也会一直留在这里。<span>进度保存在当前浏览器</span></p>
    </div>
  `;
}

function renderCompanionInfo(group) {
  const trip = currentTrip();
  if (group.type === 'major-transport') return `<ul class="comp-info-list comp-major-transport">
    ${(group.items || []).map((item) => `<li><span class="comp-info-dot" aria-hidden="true">•</span><div><span class="comp-info-meta num">${esc(item.date)} · ${esc(item.time)}</span><p><b>${esc(item.service)}</b>，${esc(item.route)}</p></div></li>`).join('')}
  </ul>`;
  if (group.type === 'stays') return `<ul class="comp-info-list comp-stay-list">
    ${staysFor(trip).map((stay) => `<li><span class="comp-info-dot" aria-hidden="true">•</span><div class="comp-info-hotel"><span class="comp-info-meta num">${esc(stay.checkIn)}～${esc(stay.checkOut)} · ${stay.lastIndex - stay.index + 1}晚</span><b>${copyable(stay.hotel, '酒店名称')}</b><p>${copyable(stay.hotelAddress, '地址')}</p></div></li>`).join('')}
  </ul>`;
  return '';
}

function renderStayCard() {
  const trip = currentTrip();
  const stays = staysFor(trip);
  const selected = state.selectedStay[trip.id] || 0;
  const stay = stays[selected] || stays[0];
  if (!stay) return '<p class="comp-note">酒店地址待补充。</p>';
  return `<div class="comp-hotel-card">
    <span class="comp-hotel-date num">${stay.date}${stay.lastDate !== stay.date ? ` — ${stay.lastDate}` : ''} · 入住</span>
    <b>${copyable(stay.hotel, '酒店名称')}</b><span class="comp-hotel-address"><img src="${PIN_ICON}" class="scr-pin-icon" alt="">${copyable(stay.hotelAddress, '地址')}</span>
  </div>`;
}

function renderCompanionReference(reference) {
  const trip = currentTrip();
  if (reference.type === 'stays') {
    const stays = staysFor(trip);
    const pending = trip.days.map((day) => ({ date: day.date, hotel: hotelOf(day) })).filter(({ hotel }) => hotel && !hasHotelAddress(hotel));
    return `<div class="comp-city-tabs" role="group" aria-label="选择住宿">${stays.map((stay, index) => `<button type="button" data-action="select-stay" data-index="${index}" aria-pressed="${index === (state.selectedStay[trip.id] || 0)}">${esc(stay.dateCity)}${stays.filter((item) => item.dateCity === stay.dateCity).length > 1 ? ` · ${stay.date}` : ''}</button>`).join('')}</div>
      <div id="comp-stay-card">${renderStayCard()}</div>
      <p class="comp-copy-hint">点击酒店名称或地址，即可分别复制。</p>
      ${pending.length ? `<p class="comp-pending"><b>待落实</b>${pending.map(({ date, hotel }) => `${date} ${esc(hotel.address.replace(/^待定\s*·\s*/, ''))}`).join(' / ')}</p>` : ''}`;
  }
  if (reference.type === 'travel-days') return `<div class="comp-travel-days">${reference.days.map((index) => {
    const day = trip.days[index];
    return `<button type="button" class="comp-travel-day" data-action="open-day" data-index="${index}"><span class="num">${day.date}</span><span><b>${esc(day.title)}</b><small>${esc(day.summary)}</small></span><span aria-hidden="true">↗</span></button>`;
  }).join('')}</div><p class="comp-note">${esc(reference.tip)}</p>`;
  return `<div class="comp-notes">${reference.items.map((item) => `<div><b>${esc(item.title)}</b><p>${esc(item.note)}</p></div>`).join('')}</div>`;
}

function updateCompanionProgress() {
  const trip = currentTrip();
  const checked = checksFor(trip.id);
  const tasks = tasksOf(trip);
  const completed = tasks.filter((task) => checked.has(task.id)).length;
  root.querySelector('[data-comp-total]').textContent = completed;
  const progress = root.querySelector('.comp-progress [role="progressbar"]');
  progress.setAttribute('aria-valuenow', completed);
  progress.querySelector('i').style.width = `${completed / tasks.length * 100}%`;
  trip.companion.groups.filter((group) => group.type === 'checklist').forEach((group) => {
    root.querySelector(`[data-group-count="${group.id}"]`).textContent = `${group.items.filter((task) => checked.has(task.id)).length} / ${group.items.length} 已核对`;
  });
}

export function selectStay(button) {
  state.selectedStay[currentTrip().id] = Number(button.dataset.index);
  root.querySelectorAll('[data-action="select-stay"]').forEach((item) => item.setAttribute('aria-pressed', item === button));
  root.querySelector('#comp-stay-card').innerHTML = renderStayCard();
}

export function toggleCheck(input) {
  const tripId = currentTrip().id;
  const checked = checksFor(tripId);
  if (input.checked) checked.add(input.dataset.compCheck);
  else checked.delete(input.dataset.compCheck);
  updateCompanionProgress();
  try { localStorage.setItem(`wanderlazy-companion:${tripId}`, JSON.stringify([...checked])); }
  catch (_) { showToast('已更新，本次浏览无法保存进度'); }
}
