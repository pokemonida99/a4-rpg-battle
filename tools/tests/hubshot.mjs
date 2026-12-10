// 頭目連戰（12/10）：行程表各段與頭目戰的截圖。node tools/tests/rushshot.mjs
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const require = createRequire('/Users/hermes/Public/0720/_共用套件/'), puppeteer = require('puppeteer-core'); const wait = ms => new Promise(r => setTimeout(r, ms));
const MAPK = process.argv[2] || 'rush', SPEC = (process.argv[3] || '1,5,6:0,9,10:1,12').split(','); const OUT = '/Users/hermes/Public/0720/a4-rpg-battle/out/content2'; fs.mkdirSync(OUT, { recursive: true }); const errors = [];
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
async function hub(floor, name, enter) { const page = await browser.newPage(); await page.setViewport({ width: 870, height: 402, deviceScaleFactor: 2.3, isMobile: true, hasTouch: true }); page.on('pageerror', e => errors.push(name + ': ' + e.stack.split('\n').slice(0, 2).join(' | ')));
  await page.goto(`http://localhost:4630/game.html?mute&seed=5&map=${MAPK}${floor > 1 ? '&floor=' + floor + '&team=kevin,mi,heilun' : '&solo'}&fresh=${Date.now()}`); await page.waitForFunction('window.__game && window.__game.phase === "title"', { timeout: 90000 }); await wait(3500);
  await page.evaluate(() => __game.start()); await page.waitForFunction('__game.phase === "pick" && __game.menu'); await page.evaluate(() => __game.press(0)); await wait(600); await page.evaluate(() => __game.press(0)); await wait(900);
  for (let k = 0; k < 5 && await page.evaluate(() => __game.phase !== 'hub'); k++) { await page.evaluate(() => __game.press(0)); await wait(900); }
  await wait(1200); await page.screenshot({ path: path.join(OUT, name + '.jpg'), type: 'jpeg', quality: 84 }); console.log(name, await page.evaluate(() => [__game.run.floor, __game.menu.items.filter(m => m.node != null).map(m => m.label + (m.off ? '(off)' : '')).join('／')]));
  if (enter != null) { await page.evaluate(i => __game.go(i), enter); try { await page.waitForFunction('__game.phase === "command" && __game.menu', { timeout: 25000 }); } catch (e) { console.log(name, '這一格不是戰鬥，跳過'); await page.close(); return; } await wait(700); await page.screenshot({ path: path.join(OUT, name + '_fight.jpg'), type: 'jpeg', quality: 84 }); console.log(name, '開打', await page.evaluate(() => [__game.state.L && __game.state.L.name, __game.run.node.stage])); }
  await page.close(); }
for (const sp of SPEC) { const [f, e] = sp.split(':'); await hub(+f, MAPK + '_' + f, e == null ? null : +e); }
console.log('錯誤：', errors.length ? errors.slice(0, 6).join(' ／ ') : '無'); await browser.close();
