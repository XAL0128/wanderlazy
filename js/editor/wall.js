// 胶片墙弹窗：添加照片（可多选），以及改一张照片的时间和地点。
import { esc } from '../ui/utils.js';
import { blockOn } from './changes.js';
import { canMakeWebp, toWebp, takenOn, NO_WEBP } from './image.js';
import { openSheet } from './sheet.js';

const newId = () => `p-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

const fields = (date, place) => `
  <label>拍摄时间<input type="date" data-date value="${esc(date)}"></label>
  <label>拍摄地点<input data-place value="${esc(place)}" autocomplete="off"></label>`;

export function openAddPhotosSheet(onSave) {
  const available = canMakeWebp();
  const { form, close } = openSheet('添加照片', `
    <div data-list></div>
    ${available ? '<input type="file" accept="image/*" multiple data-file hidden><button type="button" class="ed-add ed-add-image" data-pick>＋ 选择照片</button>' : `<p class="ed-hint">${NO_WEBP}</p>`}
    <p class="ed-error" data-error role="alert"></p>
    <div class="ed-actions"><span></span><span><button type="button" class="ed-plain" data-cancel>取消</button><button type="submit" class="ed-primary">完成</button></span></div>`);
  const list = form.querySelector('[data-list]');
  const error = form.querySelector('[data-error]');
  const file = form.querySelector('[data-file]');
  const pick = form.querySelector('[data-pick]');
  let busy = false;

  const add = (src, date) => {
    const row = document.createElement('div');
    row.className = 'ed-photo';
    row.innerHTML = `<div><img src="${src}" alt=""><button type="button" class="ed-danger" data-remove>移除</button></div><div>${fields(date, '')}</div>`;
    list.appendChild(row);
  };

  if (pick) {
    pick.addEventListener('click', () => file.click());
    file.addEventListener('change', async () => {
      const chosen = [...file.files];
      file.value = '';
      if (!chosen.length) return;
      busy = true;
      pick.disabled = true;
      error.textContent = '';
      let failed = 0;
      for (const [i, item] of chosen.entries()) {
        pick.textContent = `处理中 ${i + 1} / ${chosen.length}…`;
        try { add(await toWebp(item), await takenOn(item)); }
        catch (_) { failed += 1; }
      }
      if (failed) error.textContent = `有 ${failed} 张读不了，请换成 JPG 或 PNG。`;
      busy = false;
      pick.disabled = false;
      pick.textContent = list.children.length ? '＋ 再选几张' : '＋ 选择照片';
    });
  }
  list.addEventListener('click', (e) => { if (e.target.closest('[data-remove]')) e.target.closest('.ed-photo').remove(); });
  form.addEventListener('input', () => { error.textContent = ''; });

  form.addEventListener('submit', () => {
    if (busy) { error.textContent = '照片还在处理，稍等一下。'; return; }
    const rows = [...list.children];
    if (!rows.length) { error.textContent = '先选照片。'; return; }
    const missing = rows.find((row) => !row.querySelector('[data-date]').value);
    if (missing) {
      error.textContent = '每张照片都要填拍摄时间。';
      missing.querySelector('[data-date]').focus();
      return;
    }
    const edits = {};
    rows.forEach((row) => {
      edits[newId()] = { src: row.querySelector('img').src, date: row.querySelector('[data-date]').value, place: row.querySelector('[data-place]').value.trim() };
    });
    close();
    onSave(edits);
  });
  form.querySelector('[data-cancel]').addEventListener('click', close);
}

export function openPhotoSheet(raw, id, onSave) {
  const photo = blockOn(raw, id, 'photo');
  if (!photo) return;
  const { form, close } = openSheet('编辑照片', `
    <div class="ed-photo-one"><img src="${esc(photo.src)}" alt=""></div>
    ${fields(photo.date, photo.place)}
    <p class="ed-error" data-error role="alert"></p>
    <div class="ed-actions"><button type="button" class="ed-danger" data-delete>删除照片</button><span><button type="button" class="ed-plain" data-cancel>取消</button><button type="submit" class="ed-primary">完成</button></span></div>`);
  const error = form.querySelector('[data-error]');
  form.addEventListener('input', () => { error.textContent = ''; });
  form.addEventListener('submit', () => {
    const date = form.querySelector('[data-date]').value;
    if (!date) { error.textContent = '请填拍摄时间。'; return; }
    close();
    onSave({ [id]: { src: photo.src, date, place: form.querySelector('[data-place]').value.trim() } });
  });
  form.querySelector('[data-cancel]').addEventListener('click', close);
  const remove = form.querySelector('[data-delete]');
  remove.addEventListener('click', () => {
    if (!remove.dataset.armed) {
      remove.dataset.armed = '1';
      remove.textContent = '确认删除';
      return;
    }
    close();
    onSave({ [id]: null });
  });
}
