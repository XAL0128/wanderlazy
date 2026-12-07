import { esc } from '../ui/utils.js';

// 一天一张大交通卡，items 里每段一行；随行页的汇总直接取自这里。
export function renderTransport(block) {
  const legs = block.items.map((leg) => `<li><b>${esc(leg.service)}</b><span class="num">${esc(leg.time)} · ${esc(leg.route)}</span></li>`).join('');
  return `<div class="scr-hotel scr-transport"><div class="scr-card-label">✦ 大交通</div><ul>${legs}</ul></div>`;
}
