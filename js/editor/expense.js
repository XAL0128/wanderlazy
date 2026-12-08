// 花销弹窗：记一笔、改一笔，以及同行人数。
import { formatExpenseAmount } from '../store.js';
import { esc } from '../ui/utils.js';
import { blockOn } from './changes.js';
import { openSheet } from './sheet.js';

// 金额框里允许写 ¥、逗号和空格。留空表示金额待补。
const parseAmount = (text) => {
  const cleaned = text.replace(/[¥￥,，\s]/g, '');
  return cleaned === '' ? null : Number(cleaned);
};

const buttons = (danger) => `<div class="ed-actions">${danger}<span><button type="button" class="ed-plain" data-cancel>取消</button><button type="submit" class="ed-primary">完成</button></span></div>`;

export function openExpenseSheet(raw, id, index, onSave) {
  const category = blockOn(raw, id, 'expense');
  if (!category) return;
  const item = category.items[index] || null;
  const travellers = Math.max(1, Number(raw.travellerCount) || 1);
  const was = {
    title: (item && item.title) || '',
    note: (item && item.note) || '',
    amount: item && item.amount ? String(item.amount) : '',
    each: Boolean(item && item.suffix === '/人')
  };
  const field = (label, name, value, extra = '') => `<label>${label}<input name="${name}" value="${esc(value)}" autocomplete="off" ${extra}></label>`;

  const { form, close } = openSheet(`${item ? '编辑' : '记一笔'}${esc(category.name)}支出`, `
    ${field('名称', 'heading', was.title)}
    ${field('备注', 'note', was.note)}
    ${field('金额', 'amount', was.amount, 'inputmode="decimal"')}
    <label class="ed-check"><input type="checkbox" name="each" ${was.each ? 'checked' : ''}><span>这是每人的金额</span></label>
    <p class="ed-info" data-info></p>
    <p class="ed-error" data-error role="alert"></p>
    ${buttons(item ? '<button type="button" class="ed-danger" data-delete>删除这一笔</button>' : '<span></span>')}`);

  const { heading, note, amount, each } = form.elements;
  const info = form.querySelector('[data-info]');
  const error = form.querySelector('[data-error]');
  const refresh = () => {
    const value = parseAmount(amount.value);
    info.textContent = each.checked && value ? `${travellers} 人合计 ¥${formatExpenseAmount(value * travellers)}` : '';
    error.textContent = '';
  };
  form.addEventListener('input', refresh);
  refresh();

  const save = (items) => {
    close();
    onSave({ [id]: { name: category.name, items } });
  };

  form.addEventListener('submit', () => {
    const now = { title: heading.value.trim(), note: note.value.trim(), amount: amount.value.trim(), each: each.checked };
    if (!now.title) { error.textContent = '请填写名称。'; return; }
    const value = parseAmount(now.amount);
    if (Number.isNaN(value)) { error.textContent = '金额请填数字。'; return; }
    // 什么都没动就不记改动。
    if (item && Object.keys(was).every((key) => was[key] === now[key])) { close(); return; }
    const next = { ...(item || {}), title: now.title, note: now.note, amount: value, suffix: now.each ? '/人' : '' };
    // “每人”的合计按同行人数算，不再单独记份数。
    if (now.each || was.each) delete next.quantity;
    if (!next.note) delete next.note;
    if (!next.amount) delete next.amount;
    if (!next.suffix) delete next.suffix;
    const items = [...category.items];
    if (item) items[index] = next;
    else items.push(next);
    save(items);
  });

  form.querySelector('[data-cancel]').addEventListener('click', close);
  const remove = form.querySelector('[data-delete]');
  if (remove) remove.addEventListener('click', () => {
    if (!remove.dataset.armed) {
      remove.dataset.armed = '1';
      remove.textContent = '确认删除';
      return;
    }
    save(category.items.filter((_, i) => i !== index));
  });
}

export function openTravellersSheet(raw, onSave) {
  const { count } = blockOn(raw, 'travellers', 'travellers');
  const { form, close } = openSheet('编辑总账', `
    <label>同行人数<input name="count" value="${count}" inputmode="numeric" autocomplete="off"></label>
    <p class="ed-error" data-error role="alert"></p>
    ${buttons('<span></span>')}`);
  const error = form.querySelector('[data-error]');
  form.addEventListener('input', () => { error.textContent = ''; });
  form.addEventListener('submit', () => {
    const next = Number(form.elements.namedItem('count').value.trim());
    if (!Number.isInteger(next) || next < 1 || next > 99) { error.textContent = '请填 1～99 的整数。'; return; }
    close();
    if (next !== count) onSave({ travellers: { count: next } });
  });
  form.querySelector('[data-cancel]').addEventListener('click', close);
}
