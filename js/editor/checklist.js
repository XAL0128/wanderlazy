// 随行清单弹窗：整份清单一起改，一行一项。
import { esc } from '../ui/utils.js';
import { blockOn } from './changes.js';
import { openSheet } from './sheet.js';

const stamp = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

// 名字没变的条目沿用原来的 id，各人浏览器里的勾选才保得住。
function itemsFrom(text, old, listId) {
  const unused = [...old];
  const added = stamp();
  return text.split('\n').map((line) => line.trim()).filter(Boolean).map((title, i) => {
    const at = unused.findIndex((item) => item.title === title);
    return at >= 0 ? unused.splice(at, 1)[0] : { id: `${listId}-${added}-${i}`, title };
  });
}

export function openChecklistSheet(raw, id, onSave) {
  const list = id ? blockOn(raw, id, 'checklist') : null;
  const listId = id || `list-${stamp()}`;
  const text = list ? list.items.map((item) => item.title).join('\n') : '';

  const { form, close } = openSheet(list ? '编辑清单' : '添加清单', `
    <label>名称<input name="heading" value="${esc(list ? list.name : '')}" autocomplete="off"></label>
    <label>说明<input name="note" value="${esc(list ? list.note : '')}" autocomplete="off"></label>
    <label>清单<textarea name="items" rows="8" placeholder="一行一项">${esc(text)}</textarea></label>
    <p class="ed-error" data-error role="alert"></p>
    <div class="ed-actions">
      ${list ? '<button type="button" class="ed-danger" data-delete>删除清单</button>' : '<span></span>'}
      <span><button type="button" class="ed-plain" data-cancel>取消</button><button type="submit" class="ed-primary">完成</button></span>
    </div>`);

  const { heading, note, items } = form.elements;
  const error = form.querySelector('[data-error]');
  form.addEventListener('input', () => { error.textContent = ''; });

  const save = (value) => {
    close();
    onSave({ [listId]: value });
  };
  form.addEventListener('submit', () => {
    const name = heading.value.trim();
    if (!name) { error.textContent = '请填写名称。'; return; }
    save({ name, note: note.value.trim(), items: itemsFrom(items.value, list ? list.items : [], listId) });
  });

  form.querySelector('[data-cancel]').addEventListener('click', close);
  const remove = form.querySelector('[data-delete]');
  if (remove) remove.addEventListener('click', () => {
    if (!remove.dataset.armed) {
      remove.dataset.armed = '1';
      remove.textContent = `确认删除（${list.items.length} 项）`;
      return;
    }
    save(null);
  });
}
