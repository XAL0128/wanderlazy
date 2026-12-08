// 今日安排便签：一次编辑一条，保存后按时间排序。
import { esc } from '../ui/utils.js';
import { richHtml, readRich } from '../ui/richtext.js';
import { blockOn } from './changes.js';
import { openSheet } from './sheet.js';

const PERIODS = { 凌晨: 120, 清晨: 360, 早晨: 420, 早上: 420, 上午: 540, 白天: 600, 中午: 720, 午后: 810, 下午: 840, 傍晚: 1080, 晚上: 1200, 夜间: 1260, 深夜: 1410 };

// 钟点按先后，“上午”这类按大致时段，认不出的排最后。
function sortKey(time) {
  const text = String(time || '');
  const clock = text.match(/(\d{1,2})(?:[:：](\d{2})|点(\d{1,2})?)/);
  if (clock) {
    let hour = Number(clock[1]);
    if (hour < 12 && /午后|下午|傍晚|晚上/.test(text)) hour += 12;
    return hour * 60 + Number(clock[2] || clock[3] || 0);
  }
  const period = Object.keys(PERIODS).find((word) => text.includes(word));
  return period ? PERIODS[period] : Infinity;
}

const sortItems = (items) => [...items].sort((a, b) => {
  const [first, second] = [sortKey(a.time), sortKey(b.time)];
  return first === second ? 0 : first < second ? -1 : 1;
});

const asBlock = (items) => (items.length ? { type: 'timeline', items } : null);

const icon = (paths) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">${paths}</svg>`;
const TOOLS = [
  ['bold', '加粗', '<b>B</b>'],
  ['italic', '斜体', '<i>I</i>'],
  ['insertUnorderedList', '无序列表', icon('<path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/>')],
  ['insertOrderedList', '有序列表', icon('<path d="M10 6h10M10 12h10M10 18h10M4 4.5l1.5-.5v5M3.5 15.5c.5-1.5 3-1.5 3 .2 0 1-2 2.3-3 3.8h3.2"/>')]
];

// 备注输入框和上面的四个格式按钮。
function bindTools(form) {
  const editor = form.querySelector('.ed-rich');
  const buttons = [...form.querySelectorAll('[data-cmd]')];
  const sync = () => buttons.forEach((button) => {
    const on = editor.contains(document.getSelection().anchorNode) && document.queryCommandState(button.dataset.cmd);
    button.classList.toggle('on', on);
    button.setAttribute('aria-pressed', String(on));
  });
  editor.addEventListener('focus', () => {
    document.execCommand('styleWithCSS', false, false);
    document.execCommand('defaultParagraphSeparator', false, 'div');
  });
  ['keyup', 'pointerup', 'input'].forEach((type) => editor.addEventListener(type, sync));
  // 粘贴只留文字，避免把别处网页的样式带进来。
  editor.addEventListener('paste', (e) => {
    e.preventDefault();
    document.execCommand('insertText', false, e.clipboardData.getData('text/plain'));
  });
  buttons.forEach((button) => {
    // 按按钮时不让输入框丢掉光标。
    button.addEventListener('mousedown', (e) => e.preventDefault());
    button.addEventListener('click', () => {
      if (!editor.contains(document.getSelection().anchorNode)) {
        editor.focus();
        document.getSelection().selectAllChildren(editor);
        document.getSelection().collapseToEnd();
      }
      document.execCommand(button.dataset.cmd);
      sync();
    });
  });
  return editor;
}

export function openPlanSheet(raw, date, index, onSave) {
  const items = (blockOn(raw, date, 'timeline') || {}).items || [];
  const item = items[index] || null;
  const field = (label, name, value) => `<label>${label}<input name="${name}" value="${esc(value)}" autocomplete="off"></label>`;
  const tools = TOOLS.map(([command, name, face]) => `<button type="button" data-cmd="${command}" aria-label="${name}" title="${name}">${face}</button>`).join('');

  const { form, close } = openSheet(item ? '编辑安排' : '添加安排', `
    ${field('时间', 'time', item ? item.time : '')}
    ${field('标题', 'title', item ? item.title : '')}
    <div class="ed-field"><span>备注</span>
      <div class="ed-tools">${tools}</div>
      <div class="ed-rich" contenteditable="true" role="textbox" aria-multiline="true" aria-label="备注">${richHtml(item && item.note)}</div>
    </div>
    <p class="ed-error" data-error role="alert"></p>
    <div class="ed-actions">
      ${item ? '<button type="button" class="ed-danger" data-delete>删除这一条</button>' : '<span></span>'}
      <span><button type="button" class="ed-plain" data-cancel>取消</button><button type="submit" class="ed-primary">完成</button></span>
    </div>`);

  const editor = bindTools(form);
  const opened = readRich(editor);
  const error = form.querySelector('[data-error]');
  form.addEventListener('input', () => { error.textContent = ''; });

  form.addEventListener('submit', () => {
    // elements.title 可能和表单自带属性混淆，用 namedItem 取。
    const value = (name) => form.elements.namedItem(name).value.trim();
    if (!value('title')) { error.textContent = '请填写标题。'; return; }
    const note = readRich(editor);
    const next = {
      time: value('time').replace(/(\d)：(\d)/g, '$1:$2'),
      title: value('title'),
      // 备注没动过就原样保留。
      note: item && note === opened ? item.note || '' : note
    };
    let list = [...items];
    if (item) list[index] = next;
    else list.push(next);
    // 只改文字时保持原位置。
    if (!item || item.time !== next.time) list = sortItems(list);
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
