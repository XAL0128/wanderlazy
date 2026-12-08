// 便签弹窗：一次编辑一条，内容加最多一张图。
import { esc } from '../ui/utils.js';
import { readRich } from '../ui/richtext.js';
import { blockOn } from './changes.js';
import { openSheet } from './sheet.js';
import { richBox, bindRichBox } from './richbox.js';
import { bindImageField, imageFieldHtml } from './image.js';

const asBlock = (items) => (items.length ? { type: 'note', items } : null);

export function openNoteSheet(raw, date, index, onSave) {
  const items = (blockOn(raw, date, 'note') || {}).items || [];
  const item = items[index] || null;

  const { form, close } = openSheet(item ? '编辑便签' : '添加便签', `
    ${richBox('内容', item && item.text)}
    ${imageFieldHtml('图片')}
    <p class="ed-error" data-error role="alert"></p>
    <div class="ed-actions">
      ${item ? '<button type="button" class="ed-danger" data-delete>删除这一条</button>' : '<span></span>'}
      <span><button type="button" class="ed-plain" data-cancel>取消</button><button type="submit" class="ed-primary">完成</button></span>
    </div>`);

  const editor = bindRichBox(form);
  const opened = readRich(editor);
  const error = form.querySelector('[data-error]');
  const picture = bindImageField(form, item && item.image, (message) => { error.textContent = message; });
  editor.addEventListener('input', () => { error.textContent = ''; });

  form.addEventListener('submit', () => {
    if (picture.busy) { error.textContent = '图片还在处理，稍等一下。'; return; }
    const image = picture.value;
    const read = readRich(editor);
    // 内容没动过就原样保留。
    const text = item && read === opened ? item.text || '' : read;
    if (!text && !image) { error.textContent = '写点内容或添加一张图片。'; return; }
    const next = { text };
    if (image) {
      next.image = image;
      if (item && image === item.image && item.imageAlt) next.imageAlt = item.imageAlt;
    }
    const list = [...items];
    if (item) list[index] = next;
    else list.push(next);
    close();
    onSave({ [date]: asBlock(list) });
  });

  form.querySelector('[data-cancel]').addEventListener('click', close);
  const remove = form.querySelector('[data-delete]');
  if (remove) remove.addEventListener('click', () => {
    if (!remove.dataset.armed) {
      remove.dataset.armed = '1';
      remove.textContent = '确认删除';
      return;
    }
    close();
    onSave({ [date]: asBlock(items.filter((_, i) => i !== index)) });
  });
}
