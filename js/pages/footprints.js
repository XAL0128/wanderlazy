import { trips, footprintStats } from '../store.js';
import { esc } from '../ui/utils.js';
import { openModal } from '../ui/overlays.js';

const CAMERA_ICON = "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%232b1b0e' stroke-width='2'><rect x='3' y='5' width='18' height='14' rx='2'/><circle cx='12' cy='12' r='4'/></svg>";

export function renderFootprints() {
  const rotations = { countries: '-3deg', cities: '2deg', trips: '-1.5deg', days: '2.5deg' };
  const statsHtml = footprintStats().map((item) => `
    <button type="button" class="stamp stamp-interactive" style="--r:${rotations[item.id] || '-2deg'}" data-action="show-stat" data-stat-id="${item.id}">
      <b class="num-hand">${item.value}</b><span>${item.label}</span>
    </button>
  `).join('');

  // 足迹页顶部的挂绳胶片墙：每张照片对应 trips/*.json 里的 photo（大图）
  // 和 title（NO.xx 下面那行小标题）。想换图/加图/改标题，去 JSON 里改这两个
  // 字段就行，这里的渲染逻辑不用动——顺序就是 trips/index.json 的顺序。
  const filmStripHtml = trips.map((item, index) => `
    <div class="fw-frame" style="--r:${index % 2 === 0 ? '-2deg' : '2deg'}">
      <div class="fw-clip"></div><div class="fw-string"></div>
      <button type="button" class="fw-frame-photo-btn" data-action="open-photo" data-src="${esc(item.photo)}" data-alt="${esc(item.title)}">
        <img class="fw-frame-photo" src="${esc(item.photo)}" alt="${esc(item.title)}" width="400" height="280" />
        <div class="fw-tag">NO.${String(index + 1).padStart(2, '0')}</div>
      </button>
      <div class="fw-cap">${esc(item.title)}</div>
    </div>
  `).join('');

  const yearGroups = [];
  trips.forEach((item) => {
    let group = yearGroups.find((g) => g.year === item.year);
    if (!group) { group = { year: item.year, items: [] }; yearGroups.push(group); }
    group.items.push(item);
  });
  const timelineHtml = yearGroups.map((group) => `
    <div class="tl-year"><div class="tl-year-node"><img src="${CAMERA_ICON}" alt="" /></div><div class="tl-year-label num-hand">${group.year}</div></div>
    ${group.items.map((item) => `
      <button type="button" class="tl-film-card" data-action="open-trip" data-trip-id="${item.id}">
        <div class="tl-film-photo"><img src="${esc(item.photo)}" alt="${esc(item.title)}" width="300" height="200" loading="lazy" /></div>
        <div class="tl-film-body">
          <div class="tl-film-title">${esc(item.title)}</div>
          <div class="tl-film-route">${esc(item.route)}</div>
          <div class="tl-film-date num">${esc(item.startDate)} — ${esc(item.endDate)} · ${item.duration}</div>
        </div>
      </button>
    `).join('')}
  `).join('');

  return `
    <div class="scr-page">
      <div class="scr-section-title">✦ 我们一起走过的回忆</div>
      <div class="fw-strip">${filmStripHtml}</div>
      <div class="scr-stats">${statsHtml}</div>
      <div class="scr-section-title" style="margin-top:30px;">✦ 我的旅程</div>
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
    body = trips.map((t) => esc(t.title)).join('<br />');
  } else if (statId === 'days') {
    body = trips.map((t) => `${esc(t.title)}<br /><span class="num">${t.year}.${t.startDate} ～ ${t.endDate}</span>`).join('<br /><br />');
  } else {
    return;
  }
  openModal(`
    <div class="scr-modal-title">足迹 ✦</div>
    <div class="scr-modal-body">${body}</div>
  `);
}
