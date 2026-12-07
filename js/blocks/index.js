// 积木注册表：每天的 blocks 按数组顺序渲染。
// 新增一种积木：在本目录写一个 render 函数，在这里登记一行。
import { renderTransport } from './transport.js';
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
  const html = day.blocks.map((block) => (BLOCKS[block.type] ? BLOCKS[block.type](block, { day, editing }) : ''));
  // 编辑模式下，缺住宿的日子在大交通之后留一个添加入口。
  if (editing && !day.blocks.some((block) => block.type === 'hotel')) {
    html.splice(day.blocks.map((block) => block.type).lastIndexOf('transport') + 1, 0, renderAddHotel(day));
  }
  return html.join('');
}
