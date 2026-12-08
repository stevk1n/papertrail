import {mkdir, readFile, readdir, writeFile, copyFile} from 'node:fs/promises';
const assets = {};
for (const [route, file, type] of [
  ['/', 'index.html', 'text/html;charset=utf-8'],
  ['/app.js', 'app.js', 'text/javascript;charset=utf-8'],
  ['/style.css', 'style.css', 'text/css;charset=utf-8'],
]) assets[route] = [type, await readFile('public/' + file, 'utf8')];
for (const directory of ['dist/.openai', 'dist/server', 'dist/drizzle']) await mkdir(directory, {recursive:true});
const source = await readFile('worker/index.mjs', 'utf8');
const auth = await readFile('worker/auth.mjs', 'utf8');
await writeFile('dist/server/index.js', source + '\n' + auth + '\nconst assets = ' + JSON.stringify(assets) + ';\n');
await copyFile('.openai/hosting.json', 'dist/.openai/hosting.json');
for (const file of await readdir('drizzle')) {
  if (file.endsWith('.sql')) await copyFile('drizzle/' + file, 'dist/drizzle/' + file);
}
