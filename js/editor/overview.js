// 当天总览弹窗：标题、摘要、标签。城市归日期时间轴管。
import { esc } from '../ui/utils.js';
import { blockOn } from './changes.js';
import { openSheet } from './sheet.js';

const splitTags = (text) => text.split(/[、，,]/).map((tag) => tag.trim()).filter(Boolean);

export function openOverviewSheet(raw, date, onSave) {
  const old = blockOn(raw, date, 'overview') || { title: '', summary: '', tags: [] };
  const joined = old.tags.join('、');
  const { form, close } = openSheet('编辑当天总览', `
    <label>标题<input name="heading" value="${esc(old.title)}" autocomplete="off"></label>
    <label>摘要<textarea name="summary" rows="4">${esc(old.summary)}</textarea></label>
    <label>标签<input name="tags" value="${esc(joined)}" placeholder="用顿号或逗号分开" autocomplete="off"></label>
    <div class="ed-actions"><span></span><span><button type="button" class="ed-plain" data-cancel>取消</button><button type="submit" class="ed-primary">完成</button></span></div>`);

  form.addEventListener('submit', () => {
    const { heading, summary, tags } = form.elements;
    close();
    onSave({ [date]: {
      title: heading.value.trim(),
      summary: summary.value.trim(),
      // 标签没动过就原样保留。
      tags: tags.value === joined ? old.tags : splitTags(tags.value)
    } });
  });
  form.querySelector('[data-cancel]').addEventListener('click', close);
}
