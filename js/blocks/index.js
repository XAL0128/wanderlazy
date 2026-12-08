// 积木注册表：每天的 blocks 按数组顺序渲染。
// 新增一种积木：在本目录写一个 render 函数，在这里登记一行。
import { renderTransport, renderAddTransport } from './transport.js';
import { renderHotel, renderAddHotel } from './hotel.js';
import { renderTimeline, renderAddTimeline } from './timeline.js';
import { renderNote, renderAddNote } from './note.js';

const BLOCKS = {
  transport: renderTransport,
  hotel: renderHotel,
  timeline: renderTimeline,
  note: renderNote
};

export function renderBlocks(day, editing) {
  const types = day.blocks.map((block) => block.type);
  const html = day.blocks.map((block) => (BLOCKS[block.type] ? BLOCKS[block.type](block, { day, editing }) : ''));
  // 编辑模式下，缺的积木在各自应在的位置留一个添加入口。
  // 先插靠后的今日安排，前面两个的位置才不受影响。
  if (editing && !types.includes('timeline')) {
    const note = types.indexOf('note');
    html.splice(note < 0 ? html.length : note, 0, renderAddTimeline(day));
  }
  if (editing && !types.includes('note')) html.push(renderAddNote(day));
  if (editing && !types.includes('hotel')) html.splice(types.lastIndexOf('transport') + 1, 0, renderAddHotel(day));
  if (editing && !types.includes('transport')) html.unshift(renderAddTransport(day));
  return html.join('');
}
