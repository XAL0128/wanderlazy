// 编辑模式：进入与退出、工具栏、草稿、发布。长按（电脑上双击）顶部标志时才加载。
import { state } from '../state.js';
import { trips, wall, normalizeTrip, startKey } from '../store.js';
import { esc, showToast } from '../ui/utils.js';
import { getToken, setToken, clearToken, verifyToken, readJson, writeJson, deleteFile, uploadFile, explain } from './github.js';
import { clone, addEdit, applyChanges, conflictDates, rebase, dropDates, describe, blockOn, same, typeOf, isDated, isWholeTrip, foldEdit, fillYears, TYPE_NAMES } from './changes.js';
import { openImages, pack, unpack, sweep } from './drafts.js';
import { openSheet, choose } from './sheet.js';
import { openStaySheet } from './stay.js';
import { openLegSheet } from './leg.js';
import { openPlanSheet } from './plan.js';
import { openNoteSheet } from './note.js';
import { openOverviewSheet } from './overview.js';
import { openDaysSheet } from './days.js';
import { openTripSheet } from './trip.js';
import { openAddPhotosSheet, openPhotoSheet } from './wall.js';
import { openExpenseSheet, openTravellersSheet } from './expense.js';
import { openChecklistSheet } from './checklist.js';

// 暂存的草稿；以及防止页面意外关闭的自动备份。
const DRAFT_KEY = 'wanderlazy-draft';
const WORKING_KEY = 'wanderlazy-working';

let render = () => {};
let names = [];
let shown = []; // 和页面上的旅行一一对应的文件名
let published = {};
let changes = [];
let entering = false;
// 本次刚传上去的图片。网站部署完成前，页面继续用本机内容显示。
const uploaded = new Map();

const read = (key) => { try { return localStorage.getItem(key); } catch (_) { return null; } };
const load = (key) => unpack(read(key));
function store(key, value) {
  try {
    // 空列表也要记下来（表示“已经撤销了全部改动”），只有 null 才删除。
    if (value) localStorage.setItem(key, pack(value));
    else localStorage.removeItem(key);
  } catch (_) { showToast('本机草稿存不下了，请先发布'); }
}
const unsaved = () => pack(changes) !== (read(DRAFT_KEY) || '[]');

// 编辑时重绘后停在原处，不跳回日期轴。
function redraw() {
  const y = window.scrollY;
  render();
  window.scrollTo(0, y);
}

const wholeTrip = (file, type) => changes.find((change) => change.file === file && typeOf(change) === type);
const baseOf = (file) => published[file] || wholeTrip(file, 'newtrip').dates.trip.after;
// 套上未发布改动后的原始数据。
const rawOf = (file) => applyChanges(clone(baseOf(file)), changes.filter((change) => change.file === file));

// 页面上看得到的旅行：线上的去掉要删的，加上新建的（按日期插进去）。
function visibleFiles(withChanges) {
  const files = withChanges ? names.filter((name) => !wholeTrip(name, 'removetrip')) : [...names];
  if (!withChanges) return files;
  changes.filter((change) => typeOf(change) === 'newtrip').forEach((change) => {
    const at = files.findIndex((file) => startKey(baseOf(file)) < startKey(change.dates.trip.after));
    files.splice(at < 0 ? files.length : at, 0, change.file);
  });
  return files;
}

const local = (path) => uploaded.get(path) || path;

function show(withChanges) {
  // 旅行和日期有增删时，按编号和日期找回正在看的位置。
  const current = trips[state.tripIndex] || {};
  const viewing = (current.days || [])[state.dayIndex];
  shown = visibleFiles(withChanges);
  trips.splice(0, trips.length, ...shown.map((file) => {
    const trip = normalizeTrip(withChanges ? rawOf(file) : clone(published[file]));
    trip.photo = local(trip.photo);
    trip.days.flatMap((day) => day.blocks).filter((block) => block.type === 'note').flatMap((block) => block.items)
      .forEach((item) => { if (item.image) item.image = local(item.image); });
    return trip;
  }));
  const photos = withChanges ? rawOf('wall').photos : clone(published.wall.photos);
  wall.splice(0, wall.length, ...photos.map((photo) => ({ ...photo, src: local(photo.src) })));
  state.tripIndex = Math.max(trips.findIndex((trip) => trip.id === current.id), 0);
  const trip = trips[state.tripIndex];
  const kept = viewing && trip.id === current.id ? trip.days.findIndex((day) => day.date === viewing.date) : -1;
  state.dayIndex = kept >= 0 ? kept : Math.min(state.dayIndex, Math.max(trip.days.length - 1, 0));
  redraw();
}

async function loadPublished() {
  const index = (await readJson('trips/index.json')).data;
  const files = await Promise.all([...index.trips, 'wall'].map((name) => readJson(`trips/${name}.json`)));
  names = index.trips;
  published = Object.fromEntries([...names, 'wall'].map((name, i) => [name, files[i].data]));
}

// 去掉线上已经是目标内容的部分（例如在另一台设备发布过）。
function prune(list) {
  return list.filter((change) => {
    const raw = published[change.file];
    if (typeOf(change) === 'newtrip') return !raw;
    if (!raw) return false;
    if (typeOf(change) === 'removetrip') return true;
    if (typeOf(change) === 'days') fillYears(raw, change);
    Object.keys(change.dates).forEach((date) => { if (same(blockOn(raw, date, typeOf(change)), change.dates[date].after)) delete change.dates[date]; });
    return Object.keys(change.dates).length > 0;
  });
}

function askToken() {
  return new Promise((resolve) => {
    const { form, close } = openSheet('进入编辑模式', `
      <label>访问令牌<input name="token" type="password" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
      <p class="ed-hint">只保存在这台设备上。</p>
      <p class="ed-error" data-error role="alert"></p>
      <div class="ed-actions"><span></span><span><button type="button" class="ed-plain" data-cancel>取消</button><button type="submit" class="ed-primary">验证并进入</button></span></div>`);
    const error = form.querySelector('[data-error]');
    const submit = form.querySelector('[type="submit"]');
    form.querySelector('[data-cancel]').addEventListener('click', () => { close(); resolve(false); });
    form.addEventListener('submit', async () => {
      const token = form.elements.token.value.trim();
      if (!token) { error.textContent = '请粘贴令牌。'; return; }
      submit.disabled = true;
      submit.textContent = '验证中…';
      try {
        await verifyToken(token);
        setToken(token);
        close();
        resolve(true);
      } catch (failure) {
        error.textContent = explain(failure);
        submit.disabled = false;
        submit.textContent = '验证并进入';
      }
    });
  });
}

export async function enter(rerender) {
  if (entering || state.editor) return;
  entering = true;
  render = rerender;
  try {
    if (!getToken() && !(await askToken())) return;
    showToast('正在读取最新内容…');
    await loadPublished();
    await openImages();
    await sweep(read(DRAFT_KEY), read(WORKING_KEY));
    const draft = (await load(DRAFT_KEY)) || [];
    const working = await load(WORKING_KEY);
    changes = draft;
    if (working && read(WORKING_KEY) !== (read(DRAFT_KEY) || '[]')) {
      const answer = await choose('找回改动？', '上次离开时有没暂存的改动。', [{ label: '丢弃', value: 'drop' }, { label: '找回', value: 'restore', primary: true }]);
      if (answer === 'restore') changes = working;
      if (answer === 'drop') store(WORKING_KEY, null);
    }
    changes = prune(changes);
    state.editor = { toolbar, handle };
    show(true);
  } catch (failure) {
    if (failure.status === 401) clearToken();
    await choose('进不去编辑模式', explain(failure), [{ label: '知道了', value: 'ok', primary: true }]);
  } finally {
    entering = false;
  }
}

function leave() {
  state.editor = null;
  show(false);
}

function toolbar() {
  return `<div class="ed-bar">
    <button type="button" data-action="edit-menu">编辑中 · 未发布 ${changes.length} 处 ▾</button>
    <span>
      <button type="button" data-action="edit-exit">退出</button>
      <button type="button" data-action="edit-save">暂存${unsaved() ? ' •' : ''}</button>
      <button type="button" class="ed-bar-publish" data-action="edit-publish">发布</button>
    </span>
  </div><div class="ed-bar-space"></div>`;
}

function save() {
  store(DRAFT_KEY, changes);
  store(WORKING_KEY, null);
}

async function exit() {
  if (unsaved()) {
    const answer = await choose('退出编辑？', '还有改动没有暂存。', [{ label: '继续编辑', value: '' }, { label: '不保存退出', value: 'drop' }, { label: '暂存并退出', value: 'save', primary: true }]);
    if (!answer) return;
    if (answer === 'save') save();
    else store(WORKING_KEY, null);
  }
  leave();
}

async function menu() {
  const answer = await choose('更多', '放弃改动会清掉本机草稿；移除令牌后需要重新粘贴才能编辑。', [{ label: '放弃全部改动', value: 'discard' }, { label: '移除本机令牌', value: 'forget' }, { label: '关闭', value: '', primary: true }]);
  if (answer === 'discard') { changes = []; save(); show(true); }
  if (answer === 'forget') { clearToken(); leave(); showToast('已移除本机令牌'); }
}

// 把改动里还在本机的图片传到 assets/，返回换成路径后的副本（草稿本身不动，失败可重试）。
async function uploadImages(selected) {
  const ready = clone(selected);
  const found = [];
  const collect = (value) => {
    if (!value || typeof value !== 'object') return;
    Object.entries(value).forEach(([key, item]) => {
      if (typeof item !== 'string') collect(item);
      else if (item.startsWith('data:image/webp') || item.startsWith('idb:')) found.push({ owner: value, key });
    });
  };
  ready.forEach((change) => Object.values(change.dates).forEach(({ after }) => collect(after)));
  for (const { owner, key } of found) {
    const image = owner[key];
    if (image.startsWith('idb:')) throw new Error('有一张图片在本机找不到了，请删掉那一项重新添加。');
    const data = image.split(',')[1];
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(data));
    const name = Array.from(new Uint8Array(digest).slice(0, 8), (byte) => byte.toString(16).padStart(2, '0')).join('');
    // 便签配图放 notes/，封面和胶片墙放 photos/。
    const path = `assets/${key === 'image' ? 'notes' : 'photos'}/${name}.webp`;
    await uploadFile(path, data, '网页编辑：上传图片');
    uploaded.set(path, image);
    owner[key] = path;
  }
  return ready;
}

async function readIfExists(path) {
  try { return await readJson(path); }
  catch (error) { if (error.status === 404) return null; throw error; }
}

async function updateIndex(edit, message) {
  const latest = await readJson('trips/index.json');
  const list = edit(latest.data.trips);
  if (!same(list, latest.data.trips)) await writeJson('trips/index.json', { ...latest.data, trips: list }, latest.sha, message);
  names = list;
}

function finish(selected) {
  changes = changes.filter((change) => !selected.includes(change));
  save();
}

// 先写旅行文件，再写进目录，网站任何时候都不会指向不存在的文件。
async function publishNewTrip(change) {
  const path = `trips/${change.file}.json`;
  const message = `网页编辑：${describe(change)}`;
  const [ready] = await uploadImages([change]);
  const trip = ready.dates.trip.after;
  const existing = await readIfExists(path);
  await writeJson(path, trip, existing ? existing.sha : undefined, message);
  await updateIndex((list) => {
    const next = list.filter((name) => name !== change.file);
    const at = next.findIndex((name) => published[name] && startKey(published[name]) < startKey(trip));
    next.splice(at < 0 ? next.length : at, 0, change.file);
    return next;
  }, message);
  published[change.file] = trip;
  finish([change]);
}

// 先从目录去掉，再删文件。
async function publishRemoval(change) {
  const path = `trips/${change.file}.json`;
  const message = `网页编辑：${describe(change)}`;
  const latest = await readIfExists(path);
  if (latest && !same(latest.data, change.dates.trip.before)) {
    change.dates.trip.before = latest.data;
    published[change.file] = latest.data;
    store(WORKING_KEY, changes);
    throw new Error(`《${latest.data.title}》在别处改过。再点一次发布会照样删除；不想删就取消勾选。`);
  }
  await updateIndex((list) => {
    const next = list.filter((name) => name !== change.file);
    if (!next.length) throw new Error('网站至少要保留一趟旅行，请把“新建旅行”一起勾选。');
    return next;
  }, message);
  if (latest) await deleteFile(path, latest.sha, message);
  delete published[change.file];
  finish([change]);
}

function labelOf(change, key) {
  const type = typeOf(change);
  if (isDated(change)) return `${key} 的${TYPE_NAMES[type]}`;
  if (type === 'travellers' || type === 'info') return TYPE_NAMES[type];
  const value = change.dates[key].after || change.dates[key].before || {};
  if (type === 'photo') return `胶片墙照片（${value.date || ''} ${value.place || ''}）`;
  return type === 'expense' ? `${value.name}支出` : `清单「${value.name || ''}」`;
}

async function publishSelected(ids) {
  // 新建旅行先发，删除放在它后面。
  const picked = changes.filter((change) => ids.includes(change.id))
    .sort((a, b) => (typeOf(b) === 'newtrip') - (typeOf(a) === 'newtrip'));
  for (const file of [...new Set(picked.map((change) => change.file))]) {
    const selected = picked.filter((change) => change.file === file);
    if (isWholeTrip(selected[0])) {
      await (typeOf(selected[0]) === 'newtrip' ? publishNewTrip : publishRemoval)(selected[0]);
      continue;
    }
    const path = `trips/${file}.json`;
    const latest = await readJson(path);
    const clashes = selected.flatMap((change) => {
      const dates = conflictDates(latest.data, change);
      // 记下线上的新内容：再点一次发布，就表示确认用本机版本替换。
      dates.forEach((date) => rebase(latest.data, change, date));
      return dates.map((date) => labelOf(change, date));
    });
    published[file] = latest.data;
    if (clashes.length) {
      store(WORKING_KEY, changes);
      throw new Error(`${clashes.join('、')}在别处改过。再点一次发布会用你的版本替换；不想替换就取消勾选。`);
    }
    const planned = applyChanges(clone(latest.data), selected);
    const missing = selected.filter((change) => typeOf(change) !== 'days' && isDated(change))
      .flatMap((change) => Object.keys(change.dates).filter((date) => change.dates[date].after && !planned.days.some((day) => day.date === date)));
    if (missing.length) throw new Error(`${[...new Set(missing)].join('、')} 还没发布到时间轴上，请和“时间轴”那一项一起勾选。`);
    const next = applyChanges(clone(latest.data), await uploadImages(selected));
    await writeJson(path, next, latest.sha, `网页编辑：${selected.map(describe).join('；')}`);
    published[file] = next;
    finish(selected);
  }
}

function openPublish() {
  if (!changes.length) { showToast('还没有改动'); return; }
  const items = changes.map((change) => `<label class="ed-check"><input type="checkbox" value="${change.id}" checked><span>${esc(describe(change))}<small>${esc(fileTitle(change))}</small></span></label>`).join('');
  const { form, close } = openSheet('发布哪些改动', `${items}
    <p class="ed-hint">没勾选的留在草稿里。</p>
    <p class="ed-error" data-error role="alert"></p>
    <div class="ed-actions"><span></span><span><button type="button" class="ed-plain" data-cancel>取消</button><button type="submit" class="ed-primary">确认发布</button></span></div>`);
  const error = form.querySelector('[data-error]');
  const submit = form.querySelector('[type="submit"]');
  form.querySelector('[data-cancel]').addEventListener('click', () => { close(); show(true); });
  form.addEventListener('change', () => { error.textContent = ''; });
  form.addEventListener('submit', async () => {
    const ids = [...form.querySelectorAll('input:checked')].map((input) => input.value);
    if (!ids.length) { error.textContent = '先勾选要发布的改动。'; return; }
    submit.disabled = true;
    submit.textContent = '发布中…';
    try {
      await publishSelected(ids);
      close();
      const left = changes.length;
      leave();
      await choose('已发布', `已退出编辑模式。约 1～2 分钟后刷新页面即可验证。${left ? `还有 ${left} 处没发布，留在草稿里。` : ''}`, [{ label: '好', value: 'ok', primary: true }]);
    } catch (failure) {
      error.textContent = failure.status === undefined ? failure.message : `${explain(failure)}草稿还在。`;
      submit.disabled = false;
      submit.textContent = '确认发布';
    }
  });
}

const fileTitle = (change) => {
  if (change.file === 'wall') return '';
  return (published[change.file] || change.dates.trip.after).title;
};

// 记下一次编辑。
function commit(file, type, edits) {
  const added = wholeTrip(file, 'newtrip');
  if (added) added.dates.trip.after = foldEdit(added.dates.trip.after, type, edits);
  else changes = addEdit(changes, file, type, edits, published[file]);
  // 删掉的日子，没发布的其他改动一起丢掉。
  if (type === 'days') changes = dropDates(changes, file, Object.keys(edits).filter((date) => !edits[date]));
  store(WORKING_KEY, changes);
  show(true);
}

const record = (file, type, before, after) => ({ id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, file, type, dates: { trip: { before, after } } });

// 足迹页：新建 / 编辑旅行、胶片墙。
function handleFootprints(action, target) {
  if (action === 'edit-addphotos') openAddPhotosSheet((edits) => commit('wall', 'photo', edits));
  else if (action === 'edit-photo') openPhotoSheet(rawOf('wall'), target.dataset.id, (edits) => commit('wall', 'photo', edits));
  else if (action === 'edit-newtrip') {
    const newest = [...shown].map(rawOf).sort((a, b) => startKey(b).localeCompare(startKey(a)))[0];
    openTripSheet({ template: newest }, {
      create: (file, trip) => {
        changes = [...changes, record(file, 'newtrip', null, trip)];
        store(WORKING_KEY, changes);
        show(true);
      }
    });
  } else {
    const file = shown[trips.findIndex((trip) => trip.id === target.dataset.tripId)];
    openTripSheet({ raw: rawOf(file), published: baseOf(file), removable: shown.length > 1 }, {
      save: ({ info, days }) => {
        if (Object.keys(days).length) commit(file, 'days', days);
        if (info) commit(file, 'info', { info });
      },
      remove: () => {
        const rest = changes.filter((change) => change.file !== file);
        changes = published[file] ? [...rest, record(file, 'removetrip', clone(published[file]), null)] : rest;
        store(WORKING_KEY, changes);
        show(true);
      }
    });
  }
}

const SHEETS = { 'edit-leg': [openLegSheet, 'transport'], 'edit-plan': [openPlanSheet, 'timeline'], 'edit-note': [openNoteSheet, 'note'] };

function handle(action, target) {
  if (action === 'edit-save') { save(); redraw(); showToast('已暂存到本机'); return; }
  if (action === 'edit-exit') { exit(); return; }
  if (action === 'edit-publish') { openPublish(); return; }
  if (action === 'edit-menu') { menu(); return; }
  if (['edit-newtrip', 'edit-trip', 'edit-addphotos', 'edit-photo'].includes(action)) { handleFootprints(action, target); return; }

  const file = shown[state.tripIndex];
  const raw = rawOf(file);
  const into = (type) => (edits) => commit(file, type, edits);
  const { id, date, index } = target.dataset;
  const at = index === undefined ? -1 : Number(index);
  if (action === 'edit-days') openDaysSheet(raw, into('days'));
  else if (action === 'edit-travellers') openTravellersSheet(raw, into('travellers'));
  else if (action === 'edit-checklist') openChecklistSheet(raw, id, into('checklist'));
  else if (action === 'edit-expense') openExpenseSheet(raw, id, at, into('expense'));
  else if (action === 'edit-stay') openStaySheet(raw, date, into('hotel'));
  else if (action === 'edit-overview') openOverviewSheet(raw, date, into('overview'));
  else if (SHEETS[action]) {
    const [open, type] = SHEETS[action];
    open(raw, date, at, into(type));
  }
}
