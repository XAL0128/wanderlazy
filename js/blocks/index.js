// 积木注册表：每天的 blocks 按数组顺序渲染。
// 新增一种积木：在本目录写一个 render 函数，在这里登记一行。
import { renderTransport, renderAddTransport } from './transport.js';
import { renderHotel, renderAddHotel } from './hotel.js';
import { renderTimeline } from './timeline.js';
import { renderNote } from './note.js';

const BLOCKS = {
  transport: renderTransport,
  hotel: renderHotel,
  timeline: renderTimeline,
  note: renderNote
};

export function renderBlocks(day, editing) {
  const types = day.blocks.map((block) => block.type);
  const html = day.blocks.map((block) => (BLOCKS[block.type] ? BLOCKS[block.type](block, { day, editing }) : ''));
  // 编辑模式下，缺的大交通和住宿在各自应在的位置留一个添加入口。
  if (editing && !types.includes('hotel')) html.splice(types.lastIndexOf('transport') + 1, 0, renderAddHotel(day));
  if (editing && !types.includes('transport')) html.unshift(renderAddTransport(day));
  return html.join('');
}
