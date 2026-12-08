import { state } from '../state.js';
import { wall, sortedTrips, hasDeparted, footprintStats } from '../store.js';
import { esc } from '../ui/utils.js';
import { PENCIL } from '../ui/pencil.js';
import { openModal } from '../ui/overlays.js';

const CAMERA_ICON = "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%232b1b0e' stroke-width='2'><rect x='3' y='5' width='18' height='14' rx='2'/><circle cx='12' cy='12' r='4'/></svg>";

export function renderFootprints() {
  const rotations = { countries: '-3deg', cities: '2deg', trips: '-1.5deg', days: '2.5deg' };
  const statsHtml = footprintStats().map((item) => `
    <button type="button" class="stamp stamp-interactive" style="--r:${rotations[item.id] || '-2deg'}" data-action="show-stat" data-stat-id="${item.id}">
      <b class="num-hand">${item.value}</b><span>${item.label}</span>
    </button>
  `).join('');

  const editing = Boolean(state.editor);
  // 胶片墙：照片单独上传，和下面的旅程无关；按拍摄时间倒序，最新的是 NO.01。
  const photos = [...wall].sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const framesHtml = photos.map((item, index) => {
    const caption = [item.place, String(item.date).replace(/-/g, '.')].filter(Boolean).join(' · ');
    return `
    <div class="fw-frame" style="--r:${index % 2 === 0 ? '-2deg' : '2deg'}">
      <div class="fw-clip"></div><div class="fw-string"></div>
      <button type="button" class="fw-frame-photo-btn" data-action="open-photo" data-src="${esc(item.src)}" data-alt="${esc(caption)}">
        <img class="fw-frame-photo" src="${esc(item.src)}" alt="${esc(caption)}" width="400" height="280" loading="lazy" />
        <div class="fw-tag">NO.${String(index + 1).padStart(2, '0')}</div>
      </button>
      <div class="fw-cap">${esc(caption)}${editing ? `<button type="button" class="ed-pencil" data-action="edit-photo" data-id="${esc(item.id)}" aria-label="编辑照片 ${esc(caption)}">${PENCIL}</button>` : ''}</div>
    </div>
  `;
  }).join('');
  const addPhotoHtml = editing ? '<button type="button" class="ed-add ed-add-frame" data-action="edit-addphotos">＋ 添加照片</button>' : '';

  const yearGroups = [];
  sortedTrips().forEach((item) => {
    let group = yearGroups.find((g) => g.year === item.year);
    if (!group) { group = { year: item.year, items: [] }; yearGroups.push(group); }
    group.items.push(item);
  });
  const timelineHtml = yearGroups.map((group) => `
    <div class="tl-year"><div class="tl-year-node"><img src="${CAMERA_ICON}" alt="" /></div><div class="tl-year-label num-hand">${group.year}</div></div>
    ${group.items.map((item) => `
      <div class="tl-item${editing ? ' ed-editing' : ''}">
        <button type="button" class="tl-film-card" data-action="open-trip" data-trip-id="${esc(item.id)}">
          <div class="tl-film-photo">${item.photo ? `<img src="${esc(item.photo)}" alt="${esc(item.title)}" width="300" height="200" loading="lazy" />` : ''}</div>
          <div class="tl-film-body">
            <div class="tl-film-title">${esc(item.title)}</div>
            <div class="tl-film-route">${esc(item.route)}</div>
            <div class="tl-film-date num">${esc(item.startDate)} — ${esc(item.endDate)} · ${item.duration}</div>
          </div>
        </button>
        ${editing ? `<button type="button" class="ed-pencil" data-action="edit-trip" data-trip-id="${esc(item.id)}" aria-label="编辑${esc(item.title)}">${PENCIL}</button>` : ''}
      </div>
    `).join('')}
  `).join('');

  return `
    <div class="scr-page">
      <div class="scr-section-title">✦ 我们一起走过的回忆</div>
      ${framesHtml || addPhotoHtml ? `<div class="fw-strip">${addPhotoHtml}${framesHtml}</div>` : ''}
      <div class="scr-stats">${statsHtml}</div>
      <div class="scr-section-title" style="margin-top:30px;">✦ 我的旅程</div>
      ${editing ? '<button type="button" class="ed-add" data-action="edit-newtrip">＋ 新建旅行</button>' : ''}
      <div class="tl-wrap">
        <div class="tl-line"></div>
        ${timelineHtml}
      </div>
    </div>
  `;
}

export function showStatModal(statId) {
  let body = '';
  if (statId === 'countries' || statId === 'cities') {
    const item = footprintStats().find((stat) => stat.id === statId);
    if (!item || !item.detail) return;
    body = esc(item.detail).replace(/\n/g, '<br />');
  } else if (statId === 'trips') {
    body = sortedTrips().filter(hasDeparted).map((t) => esc(t.title)).join('<br />');
  } else if (statId === 'days') {
    body = sortedTrips().filter(hasDeparted).map((t) => `${esc(t.title)}<br /><span class="num">${t.year}.${t.startDate} ～ ${t.endDate}</span>`).join('<br /><br />');
  } else {
    return;
  }
  openModal(`
    <div class="scr-modal-title">足迹 ✦</div>
    <div class="scr-modal-body">${body}</div>
  `);
}
