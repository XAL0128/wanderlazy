// 和 GitHub 打交道的部分。令牌只存在本机浏览器里，只发给 api.github.com。
const REPO = 'XAL0128/wanderlazy';
const BRANCH = 'main';
const TOKEN_KEY = 'wanderlazy-token';

export const getToken = () => { try { return localStorage.getItem(TOKEN_KEY) || ''; } catch (_) { return ''; } };
export const setToken = (token) => localStorage.setItem(TOKEN_KEY, token);
export const clearToken = () => localStorage.removeItem(TOKEN_KEY);

async function request(path, options = {}, token = getToken()) {
  let response;
  try {
    response = await fetch(`https://api.github.com/repos/${REPO}${path}`, {
      cache: 'no-store',
      ...options,
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }
    });
  } catch (_) {
    throw Object.assign(new Error('network'), { status: 0 });
  }
  if (!response.ok) throw Object.assign(new Error(`GitHub ${response.status}`), { status: response.status });
  return response.json();
}

export function explain(error) {
  if (error.status === 0) return '连不上 GitHub，请检查网络。';
  if (error.status === 401) return '令牌无效或已过期。';
  if (error.status === 403 || error.status === 404) return '令牌没有写入权限，请确认只选了 wanderlazy，且 Contents 为 Read and write。';
  if (error.status === 409 || error.status === 422) return '仓库刚刚有更新，请再试一次。';
  return `出错了：${error.message}`;
}

// 写一个不被任何提交引用的 blob 来确认写权限，不会改动网站内容。
export async function verifyToken(token) {
  await request('', {}, token);
  await request('/git/blobs', { method: 'POST', body: JSON.stringify({ content: 'permission check', encoding: 'utf-8' }) }, token);
}

export async function readJson(path) {
  const file = await request(`/contents/${path}?ref=${BRANCH}`);
  const bytes = Uint8Array.from(atob(file.content.replace(/\s/g, '')), (c) => c.charCodeAt(0));
  return { data: JSON.parse(new TextDecoder().decode(bytes)), sha: file.sha };
}

export async function deleteFile(path, sha, message) {
  await request(`/contents/${path}`, { method: 'DELETE', body: JSON.stringify({ message, sha, branch: BRANCH }) });
}

export async function writeJson(path, data, sha, message) {
  const bytes = new TextEncoder().encode(`${JSON.stringify(data, null, 2)}\n`);
  const content = btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(''));
  await request(`/contents/${path}`, { method: 'PUT', body: JSON.stringify({ message, content, sha, branch: BRANCH }) });
}

// 上传图片等二进制文件。文件名按内容生成，已经传过就跳过。
export async function uploadFile(path, base64, message) {
  try {
    await request(`/contents/${path}?ref=${BRANCH}`);
  } catch (error) {
    if (error.status !== 404) throw error;
    await request(`/contents/${path}`, { method: 'PUT', body: JSON.stringify({ message, content: base64, branch: BRANCH }) });
  }
}
