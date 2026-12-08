// 入口：组装页面、分发点击事件。
import { state, root } from './state.js';
import { trips, sortedTrips, loadTrips, currentTrip } from './store.js';
import { esc, copyText } from './ui/utils.js';
import { openModal, openPhotoLightbox } from './ui/overlays.js';
import { renderFootprints, showStatModal } from './pages/footprints.js';
import { renderItinerary, preserveItineraryEdges } from './pages/itinerary.js';
import { renderSpending } from './pages/spending.js';
import { renderGuide, toggleCheck } from './pages/companion.js';

let dayStep = null;

function renderNav() {
  const tabs = [
    { id: 'footprints', label: '足迹' },
    { id: 'itinerary', label: '行程' },
    { id: 'spending', label: '花销' },
    { id: 'guide', label: '随行' }
  ];
  return `
    <div class="scr-nav">
      <div class="scr-wordmark">wanderlazy</div>
      <div class="scr-links">
        ${tabs.map((tab) => `<button type="button" class="${state.activeTab === tab.id ? 'active' : ''}" data-action="switch-tab" data-tab="${tab.id}">${tab.label}</button>`).join('')}
      </div>
    </div>
  `;
}

function render() {
  // render() 每次都会把 #app 整个 innerHTML 重建，日期轴也会跟着被销毁重建，
  // 新元素的 scrollLeft 永远是 0。不在重建前后保留滚动位置的话，每次点击都会
  // 变成「瞬间跳回最左边，再从头平滑滚动到目标日期」，越靠右的日期跳动感越明显。
  const prevRail = document.getElementById('scr-dayrail');
  const prevScrollLeft = prevRail ? prevRail.scrollLeft : null;
  const prevStrip = root.querySelector('.fw-strip');
  const stripLeft = prevStrip ? prevStrip.scrollLeft : 0;

  let bodyHtml;
  if (state.activeTab === 'footprints') bodyHtml = renderFootprints();
  else if (state.activeTab === 'itinerary') bodyHtml = renderItinerary();
  else if (state.activeTab === 'spending') bodyHtml = renderSpending();
  else bodyHtml = renderGuide();

  root.innerHTML = (state.editor ? state.editor.toolbar() : '') + renderNav() + bodyHtml;
  preserveItineraryEdges();
  const strip = root.querySelector('.fw-strip');
  if (strip) strip.scrollLeft = stripLeft;

  if (state.activeTab === 'itinerary') {
    const rail = document.getElementById('scr-dayrail');
    if (rail && prevScrollLeft !== null) rail.scrollLeft = prevScrollLeft;
    const activeStub = rail && rail.querySelector('.scr-daystub.active');
    if (activeStub) activeStub.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
    if (rail && rail.children.length > 1) dayStep = rail.children[1].offsetLeft - rail.children[0].offsetLeft;
  }
}

function applyTrip(tripId) {
  const index = trips.findIndex((item) => item.id === tripId);
  if (index === -1) return;
  state.tripIndex = index;
  state.dayIndex = 0;
  state.activeExpenseId = '';
}

function moveDay(direction) {
  const days = currentTrip().days;
  const next = Math.max(0, Math.min(state.dayIndex + direction, days.length - 1));
  if (next === state.dayIndex) return;
  state.dayIndex = next;
  render();
}

function openTripPicker() {
  openModal(`
    <div class="scr-modal-title">切换旅程 ✦</div>
    ${sortedTrips().map((item) => `<button type="button" class="scr-modal-option" data-trip-id="${esc(item.id)}">${esc(item.title)}</button>`).join('')}
    <button type="button" class="scr-modal-confirm" data-action="close-modal">取消</button>
  `, (e, overlay) => {
    const option = e.target.closest('.scr-modal-option');
    if (option) { applyTrip(option.dataset.tripId); overlay.close(); render(); }
  });
}

root.addEventListener('click', (e) => {
  const target = e.target.closest('[data-action]');
  if (!target) return;
  const action = target.dataset.action;
  if (action === 'switch-tab') { state.activeTab = target.dataset.tab; render(); }
  else if (action === 'open-trip') { applyTrip(target.dataset.tripId); state.activeTab = 'itinerary'; render(); }
  else if (action === 'select-day') { state.dayIndex = Number(target.dataset.index); render(); }
  else if (action === 'date-prev') moveDay(-1);
  else if (action === 'date-next') moveDay(1);
  else if (action === 'toggle-expense') { const id = target.dataset.id; state.activeExpenseId = state.activeExpenseId === id ? '' : id; render(); }
  else if (action === 'copy-text') copyText(target.dataset.copy, target.dataset.label);
  else if (action === 'show-stat') showStatModal(target.dataset.statId);
  else if (action === 'open-trip-picker') openTripPicker();
  else if (action === 'open-photo') openPhotoLightbox(target.dataset.src, target.dataset.alt);
  else if (action.startsWith('edit-') && state.editor) {
    e.preventDefault(); // 铅笔放在文件夹标题里时，不要顺带展开收起
    state.editor.handle(action, target);
  }
});

root.addEventListener('change', (e) => {
  const input = e.target.closest('[data-comp-check]');
  if (input) toggleCheck(input);
});

root.addEventListener('toggle', (e) => {
  const folder = e.target;
  if (!folder.matches('.comp-folder') || !root.contains(folder)) return;
  const open = state.openFolders[folder.dataset.trip];
  if (folder.open) open.add(folder.dataset.folder);
  else open.delete(folder.dataset.folder);
}, true);

// 编辑入口：长按顶部标志（电脑上也可双击）。编辑代码此时才加载。
function enterEditor() {
  import('./editor/index.js').then((editor) => editor.enter(render)).catch((error) => console.error(error));
}
let press = null;
const cancelPress = () => { if (press) clearTimeout(press.timer); press = null; };
root.addEventListener('pointerdown', (e) => {
  cancelPress();
  if (!e.target.closest('.scr-wordmark')) return;
  press = { x: e.clientX, y: e.clientY, timer: setTimeout(enterEditor, 600) };
});
root.addEventListener('pointermove', (e) => { if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 10) cancelPress(); });
['pointerup', 'pointercancel'].forEach((type) => root.addEventListener(type, cancelPress));
root.addEventListener('dblclick', (e) => { if (e.target.closest('.scr-wordmark')) enterEditor(); });
root.addEventListener('contextmenu', (e) => { if (e.target.closest('.scr-wordmark')) e.preventDefault(); });

loadTrips().then(render).catch((error) => {
  console.error(error);
  root.innerHTML = `<p style="padding:40px;text-align:center">旅行数据没有读到：${esc(error.message)}</p>`;
});
