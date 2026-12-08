// 选中的图片缩小并转成 WebP。重新绘制后不带拍摄地点等原图信息。
import { esc } from '../ui/utils.js';

const MAX_EDGE = 2000;

// 苹果的浏览器导不出 WebP（会悄悄给 PNG），那里不提供添加图片。
export const canMakeWebp = () => document.createElement('canvas').toDataURL('image/webp').startsWith('data:image/webp');

export async function toWebp(file) {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(1, MAX_EDGE / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(image.naturalWidth * scale);
    canvas.height = Math.round(image.naturalHeight * scale);
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    const result = canvas.toDataURL('image/webp', 0.82);
    if (!result.startsWith('data:image/webp')) throw new Error('not webp');
    return result;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export const NO_WEBP = '这个浏览器不能添加图片，请用电脑上的 Chrome 或 Edge。';

// 弹窗里的单张图片栏：添加、更换、移除。返回对象的 value 是当前图片。
export const imageFieldHtml = (label) => `<div class="ed-field"><span>${label}</span><div data-image></div><input type="file" accept="image/*" data-file hidden></div>`;

export function bindImageField(form, initial, report) {
  const area = form.querySelector('[data-image]');
  const file = form.querySelector('[data-file]');
  const available = canMakeWebp();
  const field = { value: initial || '', busy: false };
  const draw = () => {
    if (field.busy) area.innerHTML = '<p class="ed-hint">处理中…</p>';
    else if (field.value) area.innerHTML = `<div class="ed-image"><img src="${esc(field.value)}" alt="">${available ? '<button type="button" data-pick>更换</button>' : ''}<button type="button" class="ed-danger" data-remove>移除</button></div>`;
    else area.innerHTML = available ? '<button type="button" class="ed-add ed-add-image" data-pick>＋ 添加图片</button>' : `<p class="ed-hint">${NO_WEBP}</p>`;
  };
  draw();
  area.addEventListener('click', (e) => {
    if (e.target.closest('[data-pick]')) file.click();
    if (e.target.closest('[data-remove]')) { field.value = ''; draw(); }
  });
  file.addEventListener('change', async () => {
    const [chosen] = file.files;
    file.value = '';
    if (!chosen) return;
    field.busy = true;
    report('');
    draw();
    try { field.value = await toWebp(chosen); }
    catch (_) { report('读不了这张图片，请换一张 JPG 或 PNG。'); }
    field.busy = false;
    draw();
  });
  return field;
}

// 从 JPG 里读拍摄日期（EXIF DateTimeOriginal），读不到返回空。
export async function takenOn(file) {
  try {
    const view = new DataView(await file.slice(0, 256 * 1024).arrayBuffer());
    if (view.getUint16(0) !== 0xffd8) return '';
    let at = 2;
    while (view.getUint16(at) !== 0xffe1 || view.getUint32(at + 4) !== 0x45786966) {
      if (view.getUint16(at) === 0xffda) return '';
      at += 2 + view.getUint16(at + 2);
    }
    const tiff = at + 10;
    const little = view.getUint16(tiff) === 0x4949;
    const short = (offset) => view.getUint16(tiff + offset, little);
    const long = (offset) => view.getUint32(tiff + offset, little);
    // 在一个目录里找某个标签，返回它的值所在位置。
    const find = (directory, tag) => {
      for (let i = 0; i < short(directory); i += 1) {
        const entry = directory + 2 + i * 12;
        if (short(entry) === tag) return long(entry + 8);
      }
      return 0;
    };
    const exif = find(long(4), 0x8769);
    const taken = exif && find(exif, 0x9003);
    if (!taken) return '';
    const text = Array.from({ length: 10 }, (_, i) => String.fromCharCode(view.getUint8(tiff + taken + i))).join('');
    const match = text.match(/^(\d{4}):(\d{2}):(\d{2})$/);
    return match && match[1] >= '1990' ? `${match[1]}-${match[2]}-${match[3]}` : '';
  } catch (_) {
    return '';
  }
}
