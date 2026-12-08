// 带格式按钮的输入框，今日安排的备注和便签内容共用。
import { richHtml } from '../ui/richtext.js';

const icon = (paths) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">${paths}</svg>`;
const TOOLS = [
  ['bold', '加粗', '<b>B</b>'],
  ['italic', '斜体', '<i>I</i>'],
  ['insertUnorderedList', '无序列表', icon('<path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/>')],
  ['insertOrderedList', '有序列表', icon('<path d="M10 6h10M10 12h10M10 18h10M4 4.5l1.5-.5v5M3.5 15.5c.5-1.5 3-1.5 3 .2 0 1-2 2.3-3 3.8h3.2"/>')]
];

export function richBox(label, text) {
  const tools = TOOLS.map(([command, name, face]) => `<button type="button" data-cmd="${command}" aria-label="${name}" title="${name}">${face}</button>`).join('');
  return `<div class="ed-field"><span>${label}</span>
    <div class="ed-tools">${tools}</div>
    <div class="ed-rich" contenteditable="true" role="textbox" aria-multiline="true" aria-label="${label}">${richHtml(text)}</div>
  </div>`;
}

// 绑定按钮，返回输入框元素（用 readRich 读内容）。
export function bindRichBox(form) {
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
