// 编辑模式：进入与退出、工具栏、草稿、发布。长按（电脑上双击）顶部标志时才加载。
import { state } from '../state.js';
import { trips, normalizeTrip } from '../store.js';
import { esc, showToast } from '../ui/utils.js';
import { getToken, setToken, clearToken, verifyToken, readJson, writeJson, uploadFile, explain } from './github.js';
import { clone, addEdit, applyChanges, conflictDates, rebase, dropDates, describe, blockOn, same, typeOf, isDated, TYPE_NAMES } from './changes.js';
import { openSheet, choose } from './sheet.js';
import { openStaySheet } from './stay.js';
import { openLegSheet } from './leg.js';
import { openPlanSheet } from './plan.js';
import { openNoteSheet } from './note.js';
import { openOverviewSheet } from './overview.js';
import { openDaysSheet } from './days.js';
import { openExpenseSheet, openTravellersSheet } from './expense.js';
import { openChecklistSheet } from './checklist.js';

// 暂存的草稿；以及防止页面意外关闭的自动备份。
const DRAFT_KEY = 'wanderlazy-draft';
const WORKING_KEY = 'wanderlazy-working';

let render = () => {};
let names = [];
let published = {};
let changes = [];
let entering = false;
// 本次刚传上去的图片。网站部署完成前，页面继续用本机内容显示。
const uploaded = new Map();

function load(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch (_) { return null; }
}
function store(key, value) {
  try {
    // 空列表也要记下来（表示“已经撤销了全部改动”），只有 null 才删除。
    if (value) localStorage.setItem(key, JSON.stringify(value));
    else localStorage.removeItem(key);
  } catch (_) { showToast('本机草稿存不下了，请先发布'); }
}
const unsaved = () => JSON.stringify(changes) !== JSON.stringify(load(DRAFT_KEY) || []);

// 编辑时重绘后停在原处，不跳回日期轴。
function redraw() {
  const y = window.scrollY;
  render();
  window.scrollTo(0, y);
}

function show(withChanges) {
  // 日期有增删时按日期找回正在看的那一天。
  const viewing = ((trips[state.tripIndex] || {}).days || [])[state.dayIndex];
  trips.splice(0, trips.length, ...names.map((name) => {
    const raw = clone(published[name]);
    const trip = normalizeTrip(withChanges ? applyChanges(raw, changes.filter((change) => change.file === name)) : raw);
    trip.days.flatMap((day) => day.blocks).filter((block) => block.type === 'note').flatMap((block) => block.items)
      .forEach((item) => { if (uploaded.has(item.image)) item.image = uploaded.get(item.image); });
    return trip;
  }));
  const trip = trips[state.tripIndex] || trips[(state.tripIndex = 0)];
  const kept = viewing ? trip.days.findIndex((day) => day.date === viewing.date) : -1;
  state.dayIndex = kept >= 0 ? kept : Math.min(state.dayIndex, Math.max(trip.days.length - 1, 0));
  redraw();
}

async function loadPublished() {
  const index = (await readJson('trips/index.json')).data;
  const files = await Promise.all(index.trips.map((name) => readJson(`trips/${name}.json`)));
  names = index.trips;
  published = Object.fromEntries(names.map((name, i) => [name, files[i].data]));
}

// 去掉线上已经是目标内容的部分（例如在另一台设备发布过）。
function prune(list) {
  return list.filter((change) => {
    const raw = published[change.file];
    if (!raw) return false;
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
    const draft = load(DRAFT_KEY) || [];
    const working = load(WORKING_KEY);
    changes = draft;
    if (working && JSON.stringify(working) !== JSON.stringify(draft)) {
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

// 把改动里还在本机的图片传到 assets/notes/，返回换成路径后的副本（草稿本身不动，失败可重试）。
async function uploadImages(selected) {
  const ready = clone(selected);
  const items = ready.filter((change) => typeOf(change) === 'note')
    .flatMap((change) => Object.values(change.dates)).flatMap(({ after }) => (after ? after.items : []));
  for (const item of items) {
    if (!String(item.image || '').startsWith('data:')) continue;
    const data = item.image.split(',')[1];
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(data));
    const name = Array.from(new Uint8Array(hash).slice(0, 8), (byte) => byte.toString(16).padStart(2, '0')).join('');
    const path = `assets/notes/${name}.webp`;
    await uploadFile(path, data, '网页编辑：上传便签图片');
    uploaded.set(path, item.image);
    item.image = path;
  }
  return ready;
}

async function publishSelected(ids) {
  const files = [...new Set(changes.filter((change) => ids.includes(change.id)).map((change) => change.file))];
  for (const file of files) {
    const path = `trips/${file}.json`;
    const selected = changes.filter((change) => change.file === file && ids.includes(change.id));
    const latest = await readJson(path);
    const clashes = selected.flatMap((change) => {
      const dates = conflictDates(latest.data, change);
      // 记下线上的新内容：再点一次发布，就表示确认用本机版本替换。
      dates.forEach((date) => rebase(latest.data, change, date));
      return dates.map((date) => {
        if (isDated(change)) return `${date} 的${TYPE_NAMES[typeOf(change)]}`;
        if (typeOf(change) === 'travellers') return TYPE_NAMES.travellers;
        const { name } = change.dates[date].after || change.dates[date].before || { name: '清单' };
        return typeOf(change) === 'expense' ? `${name}支出` : `清单「${name}」`;
      });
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
    changes = changes.filter((change) => !selected.includes(change));
    save();
  }
}

function openPublish() {
  if (!changes.length) { showToast('还没有改动'); return; }
  const items = changes.map((change) => `<label class="ed-check"><input type="checkbox" value="${change.id}" checked><span>${esc(describe(change))}<small>${esc(published[change.file].title)}</small></span></label>`).join('');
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

function handle(action, target) {
  if (action === 'edit-expense' || action === 'edit-travellers' || action === 'edit-checklist') {
    const file = names[state.tripIndex];
    const raw = applyChanges(clone(published[file]), changes.filter((change) => change.file === file));
    const commit = (type) => (edits) => {
      changes = addEdit(changes, file, type, edits, published[file]);
      store(WORKING_KEY, changes);
      show(true);
    };
    const { id, index } = target.dataset;
    if (action === 'edit-travellers') openTravellersSheet(raw, commit('travellers'));
    else if (action === 'edit-checklist') openChecklistSheet(raw, id, commit('checklist'));
    else openExpenseSheet(raw, id, index === undefined ? -1 : Number(index), commit('expense'));
    return;
  }
  if (action === 'edit-days') {
    const file = names[state.tripIndex];
    const raw = applyChanges(clone(published[file]), changes.filter((change) => change.file === file));
    openDaysSheet(raw, published[file], (edits) => {
      changes = addEdit(changes, file, 'days', edits, published[file]);
      changes = dropDates(changes, file, Object.keys(edits).filter((date) => !edits[date]));
      store(WORKING_KEY, changes);
      show(true);
    });
    return;
  }
  const sheets = { 'edit-leg': [openLegSheet, 'transport'], 'edit-plan': [openPlanSheet, 'timeline'], 'edit-note': [openNoteSheet, 'note'] };
  if (action === 'edit-stay' || action === 'edit-overview' || sheets[action]) {
    const file = names[state.tripIndex];
    const raw = applyChanges(clone(published[file]), changes.filter((change) => change.file === file));
    const commit = (type) => (edits) => {
      changes = addEdit(changes, file, type, edits, published[file]);
      store(WORKING_KEY, changes);
      show(true);
    };
    const { date, index } = target.dataset;
    if (action === 'edit-stay') openStaySheet(raw, date, commit('hotel'));
    else if (action === 'edit-overview') openOverviewSheet(raw, date, commit('overview'));
    else {
      const [open, type] = sheets[action];
      open(raw, date, index === undefined ? -1 : Number(index), commit(type));
    }
  } else if (action === 'edit-save') { save(); redraw(); showToast('已暂存到本机'); }
  else if (action === 'edit-exit') exit();
  else if (action === 'edit-publish') openPublish();
  else if (action === 'edit-menu') menu();
}
