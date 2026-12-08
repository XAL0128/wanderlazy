import { state, root } from '../state.js';
import { currentTrip, staysFor, transportsFor } from '../store.js';
import { esc, copyable, showToast } from '../ui/utils.js';
import { PENCIL } from '../ui/pencil.js';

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

// 大交通和酒店由行程自动汇总，没有内容就不显示；其余文件夹是手写清单。
function groupsOf(trip) {
  return [
    { id: 'transport', name: '大交通', en: 'TRANSPORT', note: '高铁 · 航班 · 往返', type: 'transport', unit: '段行程', items: transportsFor(trip) },
    { id: 'stay', name: '酒店', en: 'HOTELS', note: '入住时间 · 酒店地址', type: 'stay', unit: '次入住', items: staysFor(trip) }
  ].filter((group) => group.items.length).concat(trip.companion.groups);
}

function tasksOf(trip) {
  return trip.companion.groups.flatMap((group) => group.items);
}

export function renderGuide() {
  const trip = currentTrip();
  const groups = groupsOf(trip);
  const checked = checksFor(trip.id);
  const tasks = tasksOf(trip);
  const completed = tasks.filter((task) => checked.has(task.id)).length;
  const openFolders = state.openFolders[trip.id] || (state.openFolders[trip.id] = new Set());
  const editing = Boolean(state.editor);
  const cardsHtml = groups.map((group, index) => {
    const isInfo = Boolean(group.type);
    const { items } = group;
    const count = items.filter((task) => checked.has(task.id)).length;
    return `<details class="comp-folder comp-${group.id}" data-folder="${group.id}" data-trip="${trip.id}" ${openFolders.has(group.id) ? 'open' : ''}>
      <summary>
        <span class="comp-folder-number num-hand">${String(index + 1).padStart(2, '0')}</span>
        <span class="comp-folder-title"><strong>${esc(group.name)}</strong><small>${esc(group.en)}</small></span>
        <span class="comp-folder-note">${esc(group.note)}</span>
        <span class="comp-folder-count${isInfo ? ' comp-folder-info-label' : ''}"${isInfo ? '' : ` data-group-count="${group.id}"`}>${isInfo ? (editing ? '来自行程' : `${items.length} ${group.unit}`) : `${count} / ${items.length} 已核对`}</span>
        ${!editing ? '' : isInfo ? '<span></span>' : `<button type="button" class="ed-pencil" data-action="edit-checklist" data-id="${esc(group.id)}" aria-label="编辑${esc(group.name)}清单">${PENCIL}</button>`}
        <span class="comp-folder-toggle" aria-hidden="true"></span>
      </summary>
      ${isInfo ? `<div class="comp-folder-body comp-info-body">${renderCompanionInfo(group)}</div>` : `<div class="comp-folder-body comp-list-body">
        ${items.map((task) => `<label class="comp-check"><input type="checkbox" data-comp-check="${task.id}" ${checked.has(task.id) ? 'checked' : ''}><span><b>${esc(task.title)}</b></span></label>`).join('')}
      </div>`}
    </details>`;
  }).join('');
  return `
    <div class="scr-page comp-page">
      <div class="scr-itin-head">
        <button type="button" class="scr-trip-picker" data-action="open-trip-picker">${esc(trip.title)} <span>▾</span></button>
        <div class="scr-itin-duration num">${esc(trip.startDate)} — ${esc(trip.endDate)} · ${trip.duration}</div>
      </div>
      <div class="comp-intro">
        <div><span class="comp-eyebrow">A LITTLE READY, A LITTLE FREE</span><h1>出发前收好，一路上随行。</h1><p>把准备勾在这里，把常用的留在手边。</p></div>
        <div class="comp-progress"><span><b class="num-hand" data-comp-total>${completed}</b><span> / ${tasks.length} 已核对</span></span><div role="progressbar" aria-label="行前核对进度" aria-valuemin="0" aria-valuemax="${tasks.length}" aria-valuenow="${completed}"><i style="width:${tasks.length ? completed / tasks.length * 100 : 0}%"></i></div></div>
      </div>
      <div class="comp-folders${editing ? ' ed-editing' : ''}">${cardsHtml}${editing ? '<button type="button" class="ed-add" data-action="edit-checklist">＋ 添加清单</button>' : ''}</div>
      <p class="comp-footnote">核对过的资料，也会一直留在这里。<span>进度保存在当前浏览器</span></p>
    </div>
  `;
}

function renderCompanionInfo(group) {
  if (group.type === 'transport') return `<ul class="comp-info-list comp-major-transport">
    ${group.items.map((item) => `<li><span class="comp-info-dot" aria-hidden="true">•</span><div><span class="comp-info-meta num">${[item.date, item.time].filter(Boolean).map(esc).join(' · ')}</span><p><b>${esc(item.service)}</b>${item.route ? `，${esc(item.route)}` : ''}</p></div></li>`).join('')}
  </ul>`;
  return `<ul class="comp-info-list comp-stay-list">
    ${group.items.map((stay) => `<li><span class="comp-info-dot" aria-hidden="true">•</span><div class="comp-info-hotel"><span class="comp-info-meta num">${esc(stay.checkIn)}～${esc(stay.checkOut)} · ${stay.lastIndex - stay.index + 1}晚${stay.pending ? ' · <em class="comp-stay-pending">待定</em>' : ''}</span><b>${stay.pending ? esc(stay.hotel) : copyable(stay.hotel, '酒店名称')}</b><p>${stay.pending ? esc(stay.hotelAddress.replace(/^待定\s*·\s*/, '') || '地址待定') : copyable(stay.hotelAddress, '地址')}</p></div></li>`).join('')}
  </ul>`;
}

function updateCompanionProgress() {
  const trip = currentTrip();
  const checked = checksFor(trip.id);
  const tasks = tasksOf(trip);
  const completed = tasks.filter((task) => checked.has(task.id)).length;
  root.querySelector('[data-comp-total]').textContent = completed;
  const progress = root.querySelector('.comp-progress [role="progressbar"]');
  progress.setAttribute('aria-valuenow', completed);
  progress.querySelector('i').style.width = `${tasks.length ? completed / tasks.length * 100 : 0}%`;
  trip.companion.groups.forEach((group) => {
    root.querySelector(`[data-group-count="${group.id}"]`).textContent = `${group.items.filter((task) => checked.has(task.id)).length} / ${group.items.length} 已核对`;
  });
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
