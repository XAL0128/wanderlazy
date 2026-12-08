// 草稿的存取。改动记录放 localStorage；里面的图片太大，另存到 IndexedDB，记录里只留 "idb:编号"。
const STORE = 'images';
const refs = new Map(); // 图片内容 → 编号
const stored = new Set(); // 确认在库里的编号
let db = null;

const done = (request) => new Promise((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});
const store = (mode) => db.transaction(STORE, mode).objectStore(STORE);

// 打不开时（例如隐私模式）图片就直接留在记录里。
export async function openImages() {
  if (db) return;
  try {
    const request = indexedDB.open('wanderlazy', 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    db = await done(request);
  } catch (_) { db = null; }
}

function refOf(data) {
  let ref = refs.get(data);
  if (ref) return ref;
  let hash = 0x811c9dc5;
  for (let i = 0; i < data.length; i += 1) hash = Math.imul(hash ^ data.charCodeAt(i), 0x01000193);
  ref = `idb:${data.length}-${(hash >>> 0).toString(16)}`;
  refs.set(data, ref);
  return ref;
}

export function pack(value) {
  return JSON.stringify(value, (_, item) => {
    if (!db || typeof item !== 'string' || !item.startsWith('data:image/')) return item;
    const ref = refOf(item);
    if (!stored.has(ref)) {
      stored.add(ref);
      store('readwrite').put(item, ref).onerror = () => stored.delete(ref);
    }
    return ref;
  });
}

export async function unpack(text) {
  const wanted = new Set(String(text || '').match(/idb:\d+-[0-9a-f]+/g) || []);
  const found = new Map();
  for (const ref of wanted) {
    const data = db ? await done(store('readonly').get(ref)) : null;
    if (data) { found.set(ref, data); refs.set(data, ref); stored.add(ref); }
  }
  try { return JSON.parse(text, (_, item) => (found.has(item) ? found.get(item) : item)); }
  catch (_) { return null; }
}

// 清掉两份记录都不再用到的图片。
export async function sweep(...texts) {
  if (!db) return;
  const used = texts.join('');
  const keys = await done(store('readonly').getAllKeys());
  keys.filter((key) => !used.includes(key)).forEach((key) => {
    stored.delete(key);
    store('readwrite').delete(key);
  });
}
