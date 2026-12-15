import { readFile, writeFile } from 'node:fs/promises';

const targets = {
  main: { directory: 'dist/', input: 'index.html', output: 'prototype-a.html' },
  'visual-d2': { directory: 'dist/visual/', input: 'visual-d2.html', output: 'prototype-d2.html' },
  'visual-d3': { directory: 'dist/d3/', input: 'prototype-d3.html', output: 'prototype-d3.html' },
  'spatial-d32': { directory: 'dist/d32/', input: 'spatial-d32.html', output: 'prototype-d32.html' },
};
const target = targets[process.argv[2] ?? 'main'];
if (!target) throw new Error('Unknown standalone build target');
const directory = new URL(`../${target.directory}`, import.meta.url);
const index = await readFile(new URL(target.input, directory), 'utf8');
const scriptTag = /<script type="module" crossorigin src="\/(assets\/[^"]+\.js)"><\/script>/;
const styleTag = /<link rel="stylesheet" crossorigin href="\/(assets\/[^"]+\.css)">/;
const scriptFile = index.match(scriptTag)?.[1];
const styleFile = index.match(styleTag)?.[1];
if (!scriptFile || !styleFile) throw new Error('The standalone page requires one Vite script and stylesheet');

const [script, style] = await Promise.all([
  readFile(new URL(scriptFile, directory), 'utf8'),
  readFile(new URL(styleFile, directory), 'utf8'),
]);
const standalone = index
  .replace(scriptTag, () => `<script type="module">\n${script.replace(/<\/script/gi, '<\\/script')}\n</script>`)
  .replace(styleTag, () => `<style>\n${style}\n</style>`);
await writeFile(new URL(target.output, directory), standalone, 'utf8');
if (process.argv[2] === 'spatial-d32') {
  await writeFile(new URL('Future-City.html',directory), standalone.replace('<html','<html data-atlas'), 'utf8');
}
console.log(`Standalone build: ${target.directory}${target.output}`);
