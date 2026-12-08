// 选中的图片缩小并转成 WebP。重新绘制后不带拍摄地点等原图信息。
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
