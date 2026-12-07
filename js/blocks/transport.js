import { esc } from '../ui/utils.js';

// 一段大交通一块；随行页的汇总直接取自这里。样式沿用住宿卡。
export function renderTransport(block) {
  return `<div class="scr-hotel"><b>大交通 · ${esc(block.service)}</b><span class="num">${esc(block.time)} · ${esc(block.route)}</span></div>`;
}
