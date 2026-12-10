// 內容擴充 2 的事件（key 是 c2_ 開頭）：每個選項在幾種不同狀態的 run 上跑一遍。
// 檢查：eventOk／applyEvent 不丟例外、回傳字串；HP／SP 在範圍內、道具與額度不為負；存檔再讀回來一模一樣；
// lines 寫的每一個數字（額度、道具、HP、SP、攻擊、減傷、氣勢、下一場加成、強化、升級、加入）都跟實際變化對得上，沒寫的不會偷偷變。
import * as R from '../../js/rules.js';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
let bad = 0, checks = 0; const ok = (c, m) => { checks++; if (!c) { bad++; if (bad <= 40) console.log('✗ ' + m); } };
const E = R.EVENTS, keys = Object.keys(E).filter(k => k.startsWith('c2_')), MAPS4 = ['office', 'taiwan', 'hell', 'mirror'];

// ---------- 一、結構 ----------
ok(keys.length === 30, `c2_ 事件要 30 個，現在 ${keys.length}`);
ok(keys.filter(k => !E[k].map).length === 10, '通用 10 個'); for (const m of MAPS4) ok(keys.filter(k => E[k].map === m).length === 5, `${m} 專屬 5 個`);
ok(keys.filter(k => E[k].recruit).length === 2, '招募事件 2 個');
{ const names = Object.values(E).map(e => e.name), dup = keys.filter(k => names.filter(n => n === E[k].name).length > 1 && !['影印機卡紙'].includes(E[k].name)); ok(!dup.length, '事件名稱跟別的事件重複：' + dup.join()); }
const ICONS = fileURLToPath(new URL('../../art/map/icons/', import.meta.url)), hasIcons = existsSync(ICONS); if (!hasIcons) console.log('（找不到 art/map/icons，略過圖示檔檢查）');
const BADCH = /[—–―]|──|[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/u, clean = (s, where) => ok(typeof s === 'string' && s.length > 0 && !BADCH.test(s) && !/undefined|null|NaN|\[object/.test(s), `${where} 文字有問題：${s}`);
const wd = s => [...s].reduce((n, ch) => n + (ch.charCodeAt(0) < 0x2000 ? .56 : 1), 0);      // 跟 textfit.mjs 同一套估算
for (const k of keys) { const ev = E[k], n = ev.opts.length; ok(n === 2 || n === 3, `${k} 選項數 ${n}`); clean(ev.name, k + ' 名稱'); clean(ev.text, k + ' 說明');
  ok(!ev.map || MAPS4.includes(ev.map), `${k} 的 map 不認得：${ev.map}`);
  const sent = ev.text.replace(/「[^」]*」/g, '「」').split(/[。？！]/).filter(s => s.trim()).length; ok(sent <= 2, `${k} 說明超過兩句（${sent} 句）`);
  const CW = n <= 2 ? 520 : 450, room = CW * n + 36 * (n - 1) - 40; ok(wd(ev.text) * 25 <= room * 2 * .97, `${k} 說明放不下兩行`);
  ok(new Set(ev.opts.map(o => o.label)).size === n, `${k} 選項名字重複`);
  for (const o of ev.opts) { const w = `${k}「${o.label}」`; clean(o.label, w); ok([...o.label].length <= 10, `${w} 按鈕字超過 10 個字`); ok(wd(o.label) * 34 <= CW - 50, `${w} 按鈕字太寬`);
    ok(['heal', 'buff', 'item', 'rest'].includes(o.kind), `${w} kind 不認得：${o.kind}`); ok(typeof o.go === 'function' && (!o.ok || typeof o.ok === 'function'), `${w} 少了 go`);
    ok(Array.isArray(o.lines) && o.lines.length >= 1 && o.lines.length <= 3, `${w} lines 要 1～3 行`); for (const l of o.lines) clean(l, w + ' 效果');
    const cols = (CW - 64) / 28 * .97, rows = o.lines.reduce((a, s) => a + Math.max(1, Math.ceil(wd(s) / cols)), 0); ok(rows <= 6, `${w} 效果 ${rows} 行放不下`);
    if (hasIcons) ok(existsSync(ICONS + o.icon + '.png'), `${w} 圖示檔不存在：${o.icon}`); else ok(/^(it|up|bo)_[a-z]+$|^(rest|gift|clock|recruit|hunt|shop)$/.test(o.icon), `${w} 圖示名字怪怪的：${o.icon}`); } }

// ---------- 二、把 lines 讀成「應該發生什麼」 ----------
const ITEM_BY_NAME = Object.fromEntries(Object.entries(R.ITEMS).map(([k, v]) => [v.name, k])), PROB = { 一半機會: .5, 五成: .5, 兩成五: .25, 六成: .6, 四成: .4 };
const blank = () => ({ hp: 0, hpN: 0, sp: 0, spN: 0, hero: 0, coin: 0, items: {}, rndC: 0, rndR: 0, atk: 1, def: 1, mo: 0, nMo: 0, nWard: 0, nDown: 0, nFoe: 1, train: 0, up2: 0, up3: 0, lose: 0, join: 0 });
function parseLine(l, e) { let m; const sg = s => s === '＋' ? 1 : -1;
  if ((m = /^全員 HP ([＋－])(\d+)%$/.exec(l))) { e.hp += sg(m[1]) * m[2] / 100; e.hpN++; } else if ((m = /^全員 SP ([＋－])(\d+)%$/.exec(l))) { e.sp += sg(m[1]) * m[2] / 100; e.spN++; }
  else if ((m = /^主角 HP －(\d+)%$/.exec(l))) e.hero += m[1] / 100; else if ((m = /^報帳額度 ([＋－])(\d+)$/.exec(l))) e.coin += sg(m[1]) * m[2];
  else if ((m = /^全員攻擊力 ＋(\d+)%$/.exec(l))) e.atk *= 1 + m[1] / 100; else if ((m = /^受到的傷害 －(\d+)%$/.exec(l))) e.def *= 1 - m[1] / 100; else if ((m = /^每場開場氣勢 ＋(\d+)$/.exec(l))) e.mo += +m[1];
  else if ((m = /^下一場：氣勢 ＋(\d+)$/.exec(l))) e.nMo += +m[1]; else if ((m = /^下一場：前排護盾 ＋(\d+)$/.exec(l))) e.nWard += +m[1]; else if ((m = /^下一場：敵方(?:前兩次)?攻擊 －(\d+)%$/.exec(l))) e.nDown += m[1] / 100; else if ((m = /^下一場：敵人 HP －(\d+)%$/.exec(l))) e.nFoe *= 1 - m[1] / 100;
  else if (l === '隨機一招升級成＋') e.train++; else if (l === '隨機一個進階強化') e.up2++; else if (l === '隨機一個核心強化') e.up3++; else if (l === '失去一個隨機強化') e.lose++; else if (l === '一位同事加入（隨機）') e.join++; else if (l === '什麼都沒有') { /* 沒事 */ }
  else if ((m = /^隨機(一|兩)件(戰術|稀有)道具$/.exec(l))) e[m[2] === '戰術' ? 'rndC' : 'rndR'] += m[1] === '一' ? 1 : 2;
  else if ((m = /^(.+?) ([＋－])(\d+)$/.exec(l)) && ITEM_BY_NAME[m[1]]) { const k = ITEM_BY_NAME[m[1]]; e.items[k] = (e.items[k] || 0) + sg(m[2]) * m[3]; }
  else return false; return true; }
// 回傳這個選項的幾種可能結果：[{ p, e }]（沒有機率行就只有一種）
function outcomes(o, where) { const fixed = [], br = []; for (const l of o.lines) { const m = /^([^：]+)：(.*)$/.exec(l); if (m && PROB[m[1]] != null) br.push([PROB[m[1]], m[2]]); else fixed.push(l); }
  const mk = extra => { const e = blank(); for (const l of [...fixed, ...extra]) ok(parseLine(l, e), `${where} 的效果看不懂（測試對不了數字）：${l}`); ok(e.hpN <= 1 && e.spN <= 1, `${where} 同一個選項有兩行全員 HP 或 SP`); return e; };
  if (!br.length) return [{ p: 1, e: mk([]) }]; ok(Math.abs(br.reduce((a, b) => a + b[0], 0) - 1) < 1e-9, `${where} 機率加起來不是十成`); return br.map(([p, l]) => ({ p, e: mk([l]) })); }
const NEW_SYS = e => e.coin || e.rndC || e.rndR || e.nMo || e.nWard || e.nDown || e.nFoe !== 1 || e.train || e.up2 || e.up3 || Object.keys(e.items).some(k => !['tea', 'coffee', 'bento'].includes(k));
{ const n = keys.filter(k => E[k].opts.some(o => outcomes(o, k).some(x => NEW_SYS(x.e)))).length; console.log(`用到新系統（戰術道具、報帳額度、進階／核心強化、下一場加成、招式升級）的事件：${n} 個`); ok(n >= 12, '至少 12 個事件用到新系統'); }

// ---------- 三、幾種狀態的 run ----------
const setHp = (run, k) => { for (const id of run.roster) if (id !== 'vivi') run.hp[id] = Math.max(1, Math.round(R.STAT[id].hp * k)); }, setSp = (run, k) => { for (const id of run.roster) run.sp[id] = Math.round(R.STAT[id].sp * k); };
const items = (run, n) => { for (const k in R.ITEMS) run.items[k] = n; }, joins = (run, l) => { for (const h of l) R.join(run, h); };
const STATES = {
  '一人、額度 0、沒道具、滿血': (run) => { run.coin = 0; items(run, 0); },
  '一人、額度 200、道具各 2、血少': (run) => { run.coin = 200; items(run, 2); setHp(run, .35); setSp(run, .4); },
  '滿編、額度 0、沒道具、剩 1 滴血': (run) => { joins(run, ['kevin', 'mi', 'jie', 'kui', 'qiang', 'xu']); run.coin = 0; items(run, 0); for (const id of run.roster) { run.hp[id] = 1; run.sp[id] = 0; } },
  '滿編、額度 200、道具各 2、有三個強化': (run) => { joins(run, ['kevin', 'mi', 'jie', 'kui', 'senpai', 'fairy']); run.coin = 200; items(run, 2); for (const k of ['cutter', 'tabs', 'cosign']) R.applyUpgrade(run, k); },
  '人資專員五人滿編（含 Vivi）': (run) => { joins(run, ['kevin', 'mi', 'vivi', 'yan']); run.coin = 200; items(run, 1); setHp(run, .7); setSp(run, .7); },
  '三人、招式全升級、強化全拿': (run) => { joins(run, ['kevin', 'mi']); run.coin = 200; items(run, 1); for (const id of run.roster) for (const q of run.skills[id]) R.applyTrain(run, id, q); for (const k in R.UPGRADES) if (R.UPGRADES[k].tier >= 2 && R.upOk(run, k)) R.applyUpgrade(run, k); },
  '三人、已經買了護盾加簽': (run) => { joins(run, ['heilun', 'cha']); run.coin = 200; items(run, 1); run.next = { foeHp: 1, ward: 900, sign: 'ward' }; setHp(run, .5); setSp(run, .5); },
  '三人、之前事件給過敵人少血與氣勢': (run) => { joins(run, ['zhe', 'an']); run.coin = 60; items(run, 1); run.next = { foeHp: .85, ward: 0, mo: 20, down: .2, sign: 'down' }; R.applyUpgrade(run, 'bell'); },
};
const JOB = { '人資專員五人滿編（含 Vivi）': 'hr' };
function build(state, seed, map, starter = 'kui') { const run = R.newRun(R.mulberry(seed * 977 + 3), starter, null, map, 0, JOB[state] || null); R.prepare(run); STATES[state](run); return run; }
const snap = run => JSON.parse(JSON.stringify({ coin: run.coin, items: run.items, atk: run.atk, def: run.def, moStart: run.moStart, next: run.next, roster: run.roster, picks: run.picks, plus: run.plus || [], hp: run.hp, sp: run.sp, skills: run.skills }));
const statSnap = () => JSON.stringify(R.ALL.map(id => [R.STAT[id].hp, R.STAT[id].sp, R.STAT[id].atk, R.STAT[id].spd]));
const near = (a, b) => Math.abs(a - b) < 1e-9, clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
// 實際變化跟 e 對不對得上：回傳對不上的地方（空陣列＝完全一致）
function diff(b, a, e, run) { const out = [], no = (c, m) => { if (!c) out.push(m); }, hero = run.starter || b.roster[0];
  no(a.coin - b.coin === e.coin, `額度 ${a.coin - b.coin}（寫 ${e.coin}）`);
  const gained = a.picks.filter(k => !b.picks.includes(k)), lost = b.picks.filter(k => !a.picks.includes(k));
  no(gained.length === e.up2 + e.up3 && gained.filter(k => R.UPGRADES[k].tier === 2).length === e.up2 && gained.filter(k => R.UPGRADES[k].tier === 3).length === e.up3, `多了強化 ${gained.join()}（寫 進階 ${e.up2}、核心 ${e.up3}）`); no(lost.length === e.lose, `少了強化 ${lost.join()}（寫 ${e.lose}）`);
  const want = { ...e.items }; for (const k of gained) if (R.CORE_KIT[k]) want[R.CORE_KIT[k]] = (want[R.CORE_KIT[k]] || 0) + 1;      // 第一次拿到這幾個核心會附一件道具
  let c = 0, r = 0; for (const k in R.ITEMS) { const d = (a.items[k] || 0) - (b.items[k] || 0) - (want[k] || 0); if (R.ITEM_COMMON.includes(k) && d >= 0) c += d; else if (R.ITEM_RARE.includes(k) && d >= 0) r += d; else no(d === 0, `${R.ITEMS[k].name} ${(a.items[k] || 0) - (b.items[k] || 0)}（寫 ${want[k] || 0}）`); }
  no(c === e.rndC && r === e.rndR, `隨機道具 普通 ${c}、稀有 ${r}（寫 ${e.rndC}、${e.rndR}）`);
  no(near(a.atk / b.atk, e.atk), `攻擊 ×${a.atk / b.atk}（寫 ×${e.atk}）`); no(near(a.def / b.def, e.def), `受傷 ×${a.def / b.def}（寫 ×${e.def}）`); no(a.moStart - b.moStart === e.mo, `開場氣勢 ${a.moStart - b.moStart}（寫 ${e.mo}）`);
  const bn = b.next || {}, an = a.next || {}; no((an.mo || 0) - (bn.mo || 0) === e.nMo, `下一場氣勢 ${(an.mo || 0) - (bn.mo || 0)}（寫 ${e.nMo}）`); no((an.ward || 0) - (bn.ward || 0) === e.nWard, `下一場護盾 ${(an.ward || 0) - (bn.ward || 0)}（寫 ${e.nWard}）`);
  no(near((an.down || 0) - (bn.down || 0), e.nDown), `下一場敵方攻擊 ${(an.down || 0) - (bn.down || 0)}（寫 ${e.nDown}）`); no(Math.abs((an.foeHp || 1) / (bn.foeHp || 1) - e.nFoe) < 2e-3, `下一場敵人 HP ×${(an.foeHp || 1) / (bn.foeHp || 1)}（寫 ×${e.nFoe}）`); no((an.sign || null) === (bn.sign || null), '加簽被動到');
  no(a.plus.length - b.plus.length === e.train && b.plus.every(p => a.plus.includes(p)) && a.plus.every(p => { const [h, k] = p.split(':'); return a.roster.includes(h) && a.skills[h].includes(k); }), `升級的招式 ${a.plus.length - b.plus.length}（寫 ${e.train}）`);
  no(a.roster.length - b.roster.length === e.join && b.roster.every(h => a.roster.includes(h)), `名冊 ${a.roster.length - b.roster.length}（寫 ${e.join}）`);
  for (const id of a.roster) { const S = R.STAT[id], isNew = !b.roster.includes(id), hp0 = isNew ? S.hp : b.hp[id], sp0 = isNew ? S.sp : b.sp[id];
    let hp = hp0; if (id !== 'vivi' && e.hp) hp = clamp(hp0 + Math.round(S.hp * e.hp), 1, S.hp); if (id === hero && e.hero) hp = Math.max(1, hp - Math.round(S.hp * e.hero));
    let sp = sp0; if (e.sp) sp = clamp(sp0 + Math.round(S.sp * e.sp), 0, S.sp); if (gained.includes('coffee')) sp = Math.min(S.sp, sp + 80);
    no(a.hp[id] === hp, `${R.NAME[id]} HP ${b.hp[id]}→${a.hp[id]}（照寫的應該 ${hp}）`); no(a.sp[id] === sp, `${R.NAME[id]} SP ${b.sp[id]}→${a.sp[id]}（照寫的應該 ${sp}）`);
    no(JSON.stringify(a.skills[id]) === JSON.stringify(isNew ? R.SKILLS[id].map(q => q.key) : b.skills[id]), `${R.NAME[id]} 會的招式變了`); }
  return out; }
function legal(run, where) { const mx = R.rosterMax(run);
  ok(Number.isInteger(run.coin) && run.coin >= 0, `${where} 額度不合法：${run.coin}`); ok(Object.keys(R.ITEMS).every(k => Number.isInteger(run.items[k]) && run.items[k] >= 0) && Object.keys(run.items).every(k => R.ITEMS[k]), `${where} 道具數量不合法：${JSON.stringify(run.items)}`);
  ok(run.roster.length >= 1 && run.roster.length <= mx && new Set(run.roster).size === run.roster.length && run.roster.every(id => R.ALL.includes(id)), `${where} 名冊不合法：${run.roster}`);
  for (const id of run.roster) { ok(Number.isInteger(run.hp[id]) && run.hp[id] >= 1 && run.hp[id] <= R.STAT[id].hp, `${where} ${id} HP 超出範圍：${run.hp[id]}`); ok(Number.isInteger(run.sp[id]) && run.sp[id] >= 0 && run.sp[id] <= R.STAT[id].sp, `${where} ${id} SP 超出範圍：${run.sp[id]}`); }
  ok([run.atk, run.def, run.moStart].every(Number.isFinite) && run.atk > 0 && run.def > 0 && run.def <= 1.2, `${where} 攻防數值不合法`); ok(new Set(run.picks).size === run.picks.length && run.picks.every(k => R.UPGRADES[k]), `${where} 強化不合法：${run.picks}`);
  ok(!run.next || (run.next.foeHp > 0.5 && run.next.foeHp <= 1 && run.next.ward >= 0 && (run.next.mo || 0) >= 0 && (run.next.down || 0) >= 0 && (run.next.down || 0) < .6), `${where} 下一場加成不合法：${JSON.stringify(run.next)}`); }
function roundtrip(run, where) { const a = JSON.stringify(R.saveRun(run)), hpMax = run.roster.map(id => R.STAT[id].hp).join(), back = R.loadRun(JSON.parse(a), R.mulberry(7));
  ok(!!back, `${where} 存檔讀不回來`); if (back) { ok(JSON.stringify(R.saveRun(back.run)) === a, `${where} 存檔讀回來不一樣`); ok(back.run.roster.map(id => R.STAT[id].hp).join() === hpMax, `${where} 讀檔後 HP 上限變了`); } }

// ---------- 四、每個事件 × 每個選項 × 每種狀態 × 幾個亂數種子 ----------
const SEEDS = 14, seen = {}, usable = {}; let runs = 0;
for (const key of keys) { const ev = E[key], map = ev.map || 'office';
  for (const state of Object.keys(STATES)) {
    { const run = build(state, 1, map); ok(ev.opts.some((o, i) => R.eventOk(run, key, i)), `${key}【${state}】沒有任何選項可以選（會卡住）`); }
    ev.opts.forEach((o, i) => { const where0 = `${key}「${o.label}」【${state}】`, outs = outcomes(o, `${key}「${o.label}」`);
      for (let seed = 1; seed <= SEEDS; seed++) { const run = build(state, seed, map, seed % 5 === 0 ? 'jie' : 'kui'), where = `${where0}#${seed}`; runs++;
        if (seed === 1 && i === 0) { run.events[run.floor] = key; roundtrip(run, where + '（選之前）'); }
        const b = snap(run), st0 = statSnap(); let can, msg, err = null;
        try { can = R.eventOk(run, key, i); ok(JSON.stringify(snap(run)) === JSON.stringify(b), `${where} eventOk 改到狀態`); msg = R.applyEvent(run, key, i); } catch (x) { err = x; }
        ok(!err, `${where} 丟例外：${err && err.message}`); if (err) continue;
        ok(statSnap() === st0, `${where} 改到 STAT`); legal(run, where);
        if (!can) { ok(msg === null && JSON.stringify(snap(run)) === JSON.stringify(b), `${where} 不能選卻有效果`); continue; }
        usable[key + i] = true; clean(msg, where + ' 結果'); ok(wd(`${ev.name}：${msg}`) <= 34, `${where} 結果太長，行程表那一行放不下（連事件名 ${wd(`${ev.name}：${msg}`).toFixed(1)} 字，上限 34）：${msg}`);      // 行程表的提示只有一行、最寬 1010px（28px 字約 36 個）
        const a = snap(run), hit = outs.findIndex(x => diff(b, a, x.e, run).length === 0);
        if (hit < 0) ok(false, `${where} 實際變化跟 lines 對不上：${outs.map(x => diff(b, a, x.e, run).join('、')).join(' ｜ ')}`); else (seen[key + i] || (seen[key + i] = new Set())).add(hit);
        run.events[run.floor] = key; roundtrip(run, where); } }); } }
for (const key of keys) E[key].opts.forEach((o, i) => { ok(usable[key + i], `${key}「${o.label}」在所有測試狀態都不能選`); const n = outcomes(o, key).length; if (n > 1) ok((seen[key + i] || new Set()).size === n, `${key}「${o.label}」寫了 ${n} 種結果，只出現過 ${(seen[key + i] || new Set()).size} 種`); });

// ---------- 五、門檻：額度剛好夠／差一點、道具剛好一個／沒有 ----------
for (const key of keys) E[key].opts.forEach((o, i) => { const e = outcomes(o, key)[0].e, rich = '滿編、額度 200、道具各 2、有三個強化', who = `${key}「${o.label}」`, st = /加入/.test(o.lines.join()) ? '一人、額度 200、道具各 2、血少' : rich, map = E[key].map || 'office';
  if (e.coin < 0) { const r1 = build(st, 2, map); r1.coin = -e.coin - 1; ok(!R.eventOk(r1, key, i), `${who} 額度差 1 點應該不能選`); const r2 = build(st, 2, map); r2.coin = -e.coin; ok(R.eventOk(r2, key, i), `${who} 額度剛好應該能選`); R.applyEvent(r2, key, i); ok(r2.coin === 0, `${who} 花完應該剩 0，剩 ${r2.coin}`); }
  for (const k in e.items) if (e.items[k] < 0) { const r1 = build(st, 2, map); r1.items[k] = -e.items[k] - 1; ok(!R.eventOk(r1, key, i), `${who} ${R.ITEMS[k].name}不夠應該不能選`); const r2 = build(st, 2, map); r2.items[k] = -e.items[k]; ok(R.eventOk(r2, key, i), `${who} ${R.ITEMS[k].name}剛好應該能選`); R.applyEvent(r2, key, i); ok(r2.items[k] === 0, `${who} 用完應該剩 0`); }
  if (e.join) { for (const [state, n] of [['滿編、額度 200、道具各 2、有三個強化', 6], ['人資專員五人滿編（含 Vivi）', 5]]) { const r = build(state, 3, map); ok(r.roster.length === n && R.rosterMax(r) === n && !R.eventOk(r, key, i) && E[key].opts.some((p, j) => j !== i && R.eventOk(r, key, j)), `${who} 名冊滿了（${n} 人）不能選，但有別的可以選`); }
    const r = build('一人、額度 200、道具各 2、血少', 3, map), msg = R.applyEvent(r, key, i); ok(r.roster.length === 2 && msg.includes(R.NAME[r.roster[1]]), `${who} 帶了人，結果有寫是誰：${msg}`); ok(E[key].recruit === true, `${who} 會加人的事件要標 recruit`); }
  if (e.train) { const r = build('三人、招式全升級、強化全拿', 2, map); ok(!R.eventOk(r, key, i), `${who} 沒有招式可升級時不能選`); }
  if (e.up2 || e.up3) { const r = build('三人、招式全升級、強化全拿', 2, map); ok(!R.eventOk(r, key, i), `${who} 沒有強化可拿時不能選`); }
  if (e.lose) { const r = build('一人、額度 200、道具各 2、血少', 2, map); ok(!R.eventOk(r, key, i), `${who} 沒有強化可丟時不能選`); } });

// ---------- 六、機率跟寫的差不多（各 600 次） ----------
for (const key of keys) E[key].opts.forEach((o, i) => { const outs = outcomes(o, key); if (outs.length < 2) return; const cnt = outs.map(() => 0), N = 600;
  for (let sd = 1; sd <= N; sd++) { const run = build('滿編、額度 200、道具各 2、有三個強化', sd + 100, E[key].map || 'office'), b = snap(run); R.applyEvent(run, key, i); const a = snap(run), hit = outs.findIndex(x => diff(b, a, x.e, run).length === 0); if (hit >= 0) cnt[hit]++; }
  ok(outs.every((x, j) => Math.abs(cnt[j] / N - x.p) < .07), `${key}「${o.label}」機率跟寫的差太多：寫 ${outs.map(x => x.p).join('／')}，實際 ${cnt.map(c => (c / N).toFixed(2)).join('／')}`); });

// ---------- 七、抽事件：只在自己的地圖出現、每一個都抽得到、連續兩個下一場加成疊起來存檔也一致 ----------
for (const map of Object.keys(R.MAPS)) { const got = new Set(); for (let sd = 1; sd <= 900; sd++) { const run = R.newRun(R.mulberry(sd), sd % 2 ? 'kui' : 'jie', null, map); if (sd % 3 === 0) for (const h of ['kevin', 'mi', 'qiang', 'xu', 'yan']) R.join(run, h); run.floor = R.MAPS[map].findIndex(fl => fl.some(nd => nd.type === 'event')); if (run.floor < 0) break; R.prepare(run); const k = run.events[run.floor]; got.add(k); if (E[k].map && E[k].map !== map) ok(false, `${map} 抽到別張地圖的事件 ${k}`); }
  const mine = keys.filter(k => !E[k].map || E[k].map === map), miss = mine.filter(k => !got.has(k)); ok(!got.size || !miss.length, `${map} 抽不到：${miss.join()}`); }      // 沒有事件站的地圖不用查
{ const run = build('三人、已經買了護盾加簽', 5, 'taiwan'); R.applyEvent(run, 'c2_tw_window', 0); R.applyEvent(run, 'c2_tw_arcade', 1); R.applyEvent(run, 'c2_hl_rec_temp', 1); R.applyEvent(run, 'c2_of_bossout', 0); R.applyEvent(run, 'c2_mr_backup', 0);
  ok(JSON.stringify(run.next) === JSON.stringify({ foeHp: .748, ward: 1500, mo: 25, down: .15, sign: 'ward' }), '下一場加成會疊加、加簽還在：' + JSON.stringify(run.next)); roundtrip(run, '疊了五個下一場加成');
  const s = R.newState(run); ok(run.next === null && s.mo >= 25 && R.FRONT.every(h => s.ward[h] === 1500), '進場就用掉：氣勢和護盾都有加到'); }

console.log(`c2 事件 ${keys.length} 個、選項 ${keys.reduce((n, k) => n + E[k].opts.length, 0)} 個；跑了 ${runs} 次選擇、${checks} 項檢查`);
console.log(bad ? `有 ${bad} 項沒過` : '全部通過'); process.exit(bad ? 1 : 0);
