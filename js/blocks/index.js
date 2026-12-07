// 积木注册表：每天的 blocks 按数组顺序渲染。
// 新增一种积木：在本目录写一个 render 函数，在这里登记一行。
import { renderHotel } from './hotel.js';
import { renderTimeline } from './timeline.js';
import { renderNote } from './note.js';

const BLOCKS = {
  hotel: renderHotel,
  timeline: renderTimeline,
  note: renderNote
};

export function renderBlocks(blocks) {
  return blocks.map((block) => (BLOCKS[block.type] ? BLOCKS[block.type](block) : '')).join('');
}
