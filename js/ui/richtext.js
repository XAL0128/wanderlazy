// 备注的简单格式。存成纯文字加记号：**加粗**、*斜体*、“• ”无序项、“1. ”有序项，
// 记号本身要当普通字符时写成 \* 和 \\。显示和编辑框共用 richHtml，编辑框内容用 readRich 读回。
import { esc } from './utils.js';

const BULLET = /^\s*(?:•\s*|-\s+)/;
const NUMBER = /^\s*(\d{1,3})\.\s+/;

// 相邻且样式相同的文字并成一段。
function addRun(runs, text, bold, italic) {
  const last = runs[runs.length - 1];
  if (last && last.bold === bold && last.italic === italic) last.text += text;
  else runs.push({ text, bold, italic });
}

function inlineHtml(text) {
  const tokens = text.split(/(\\[\\*]|\*\*|\*)/).filter(Boolean);
  // 落单的记号按普通字符显示。
  const paired = (mark) => { const count = tokens.filter((token) => token === mark).length; return count - (count % 2); };
  const left = { '**': paired('**'), '*': paired('*') };
  const runs = [];
  let bold = false;
  let italic = false;
  tokens.forEach((token) => {
    if (left[token] > 0) {
      left[token] -= 1;
      if (token === '**') bold = !bold;
      else italic = !italic;
    } else addRun(runs, /^\\[\\*]$/.test(token) ? token[1] : token, bold, italic);
  });
  return runs.map((run) => {
    const body = run.italic ? `<i>${esc(run.text)}</i>` : esc(run.text);
    return run.bold ? `<b>${body}</b>` : body;
  }).join('');
}

export function richHtml(text) {
  if (!text) return '';
  let html = '';
  let list = '';
  const closeList = () => { if (list) html += `</${list}>`; list = ''; };
  String(text).split('\n').forEach((line) => {
    const number = line.match(NUMBER);
    const type = BULLET.test(line) ? 'ul' : number ? 'ol' : '';
    if (type !== list) {
      closeList();
      if (type) html += type === 'ol' ? `<ol start="${Number(number[1])}">` : '<ul>';
      list = type;
    }
    if (type) html += `<li>${inlineHtml(line.replace(type === 'ul' ? BULLET : NUMBER, ''))}</li>`;
    else html += `<div>${inlineHtml(line) || '<br>'}</div>`;
  });
  closeList();
  return html;
}

function styleOf(element, { bold, italic }) {
  const { fontWeight, fontStyle } = element.style;
  if (/^(B|STRONG)$/.test(element.tagName)) bold = true;
  if (/^(I|EM)$/.test(element.tagName)) italic = true;
  if (fontWeight) bold = fontWeight === 'bold' || Number(fontWeight) >= 600;
  if (fontStyle) italic = fontStyle === 'italic';
  return { bold, italic };
}

function markerOf(item) {
  const list = item.parentElement;
  return list.tagName === 'OL' ? `${list.start + [...list.children].indexOf(item)}. ` : '• ';
}

function toMarkup(runs) {
  let bold = false;
  let italic = false;
  let out = '';
  [...runs, { text: '', bold: false, italic: false }].forEach((run) => {
    if (run.bold !== bold) out += '**';
    if (run.italic !== italic) out += '*';
    ({ bold, italic } = run);
    out += run.text.replace(/[\\*]/g, '\\$&');
  });
  return out;
}

export function readRich(root) {
  const lines = [];
  let line = null;
  const open = (marker) => { if (!line) { line = { marker, runs: [] }; lines.push(line); } };
  const walk = (node, style, marker) => node.childNodes.forEach((child) => {
    if (child.nodeType === Node.TEXT_NODE) {
      child.data.replace(/ /g, ' ').split(/\r?\n/).forEach((part, i) => {
        if (i) { open(marker); line = null; }
        if (!part) return;
        open(marker);
        addRun(line.runs, part, style.bold, style.italic);
      });
    } else if (child.nodeType === Node.ELEMENT_NODE) {
      if (child.tagName === 'BR') { open(marker); line = null; return; }
      const block = /^(DIV|P|LI|UL|OL|H[1-6]|BLOCKQUOTE|PRE)$/.test(child.tagName);
      if (block) line = null;
      walk(child, styleOf(child, style), child.tagName === 'LI' ? markerOf(child) : marker);
      if (block) line = null;
    }
  });
  walk(root, { bold: false, italic: false }, '');
  return lines
    .filter((item) => !item.marker || item.runs.length)
    .map((item) => (item.marker + toMarkup(item.runs)).trimEnd())
    .join('\n').replace(/^\n+|\n+$/g, '');
}
