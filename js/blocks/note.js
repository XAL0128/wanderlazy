import { esc } from '../ui/utils.js';

export function renderNote(block) {
  return `<div class="scr-sticky">
          <div>☀ ${esc(block.text).replace(/\n/g, '<br />')}
          ${block.image ? `<button type="button" class="scr-note-map" data-action="open-photo" data-src="${esc(block.image)}" data-alt="${esc(block.imageAlt || '今日路线地图')}" aria-label="放大查看今日路线地图"><img src="${esc(block.image)}" alt="${esc(block.imageAlt || '今日路线地图')}" width="2620" height="1940" loading="lazy" decoding="async" /></button>` : ''}
          </div>
        </div>`;
}
