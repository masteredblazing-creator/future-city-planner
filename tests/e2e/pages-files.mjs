import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';

const directory = resolve('dist/pages');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css',
  '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };

export async function pagesFile(path, base) {
  if (!path.startsWith(base)) return null;
  const local = resolve(directory, decodeURIComponent(path.slice(base.length)) || 'index.html');
  if (!local.startsWith(directory+sep) || !types[extname(local)]) return null;
  try { return {body:await readFile(local), contentType:types[extname(local)]}; }
  catch { return null; }
}

export async function mountPagesFiles(context, address, onMissing = () => {}) {
  const {origin, pathname} = new URL(address);
  await context.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === 'data:') return route.continue();
    const file = url.origin === origin ? await pagesFile(url.pathname,pathname) : null;
    if (file) return route.fulfill(file);
    onMissing(url.href);
    return route.fulfill({status:404});
  });
}
