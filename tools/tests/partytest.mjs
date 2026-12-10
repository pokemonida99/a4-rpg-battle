// 尾牙篇（12/10）：地圖、入口站、三位頭目的規則（續杯、追光燈、加碼）、五個專屬事件。node tools/tests/partytest.mjs
import * as R from '../../js/rules.js';
let bad = 0, n = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('✗ ' + m); } };
const mk = (stage, team = ['kevin', 'mi', 'heilun', 'senpai']) => { const run = R.newRun(R.mulberry(3), 'kui', 'draft', 'party'); for (const h of team) R.join(run, h); const fl = R.MAP.findIndex(f => f.some(nd => nd.stage === stage)), k = R.MAP[fl].findIndex(nd => nd.stage === stage); run.floor = fl; run.node = R.MAP[fl][k]; for (let q = 0; q < fl; q++) run.path[q] = 0; const s = R.newState(run); R.startRound(s); s.rand = () => .5; return s; };
const clear = s => { for (const m of R.MINIONS) s.hp[m] = 0; }, toCharge = s => { let a, k = 0; do { a = R.enemyTurn(s, 'boss'); } while (!s.charging && !s.over && ++k < 12); return a; }, tank = s => { for (const h of R.FRONT) if (s.hp[h] > 0) { s.hp[h] = 99999; s.ward[h] = 0; } };
// ---------- 地圖 ----------
{ const run = R.newRun(R.mulberry(1), 'kui', null, 'party'); R.prepare(run); ok(R.MAP.length === 13, `十三站（${R.MAP.length}）`);
  for (const [f, st] of [[5, 'party_toast'], [9, 'party_encore'], [12, 'party_chairman']]) { const fl = R.MAP[f]; ok(fl.length === 2 && fl.every(nd => nd.stage === st && nd.pre), `第 ${f + 1} 站是 ${st} 的兩個入口，各有入場準備`); ok(JSON.stringify(fl[0].pre) !== JSON.stringify(fl[1].pre), `第 ${f + 1} 站兩個入口的準備不一樣`); }
  ok(R.MAP.flat().filter(nd => nd.stage).every(nd => R.STAGES[nd.stage] || (nd.pool || []).every(p => R.STAGES[p])), '每一站的關卡都存在'); for (const k of ['party_toast', 'party_encore', 'party_chairman']) { const B = R.STAGES[k].boss; ok(B.firm && B.weak.length === 2, `${k} 有兩個弱點、底氣要打弱點`); }
  const sv = R.saveRun(run), back = R.loadRun(JSON.parse(JSON.stringify(sv))); ok(back && back.run.map === 'party', '尾牙篇的存檔讀得回來'); }
// 入口站的入場準備真的有套用
{ const run = R.newRun(R.mulberry(2), 'kui', 'draft', 'party'); R.prepare(run); run.floor = 5; for (let q = 0; q < 5; q++) run.path[q] = 0; run.hp.kui = Math.round(R.STAT.kui.hp * .3); run.sp.kui = 0; const fl = R.MAP[5], hp0 = run.hp.kui, sp0 = run.sp.kui, i = fl.findIndex(nd => nd.pre.hp), j = fl.findIndex(nd => nd.pre.sp);
  if (i >= 0) { R.enterNode(run, i); ok(run.hp.kui > hp0, `入口「${fl[i].name}」：入場前回血（${hp0} → ${run.hp.kui}）`); } if (j >= 0) { const run2 = R.newRun(R.mulberry(2), 'kui', 'draft', 'party'); R.prepare(run2); run2.floor = 5; run2.sp.kui = 0; R.enterNode(run2, j); ok(run2.sp.kui > 0, `入口「${fl[j].name}」：入場前回 SP（0 → ${run2.sp.kui}）`); }
  ok(i >= 0 || j >= 0, '續杯協理的入口至少一個回血或回 SP'); }
// ---------- 續杯協理：被普攻打中多一杯，下一擊每杯多兩成，最多三杯，出手後歸零 ----------
{ const s = mk('party_toast'); clear(s); tank(s); ok(R.toastK(s) === 1, '一開始沒有續杯'); let r = R.doAttack(s, 'kevin', 'boss'); ok(s.toast === 1 && r.hits[0].toast === 1, `普攻打中：續一杯（${s.toast}）`); ok(Math.abs(R.toastK(s) - 1.2) < 1e-9, `下一擊 ×${R.toastK(s)}`);
  r = R.doSkill(s, 'mi', R.SKILLS.mi.find(k => k.type && k.target === 'foe').key, 'boss'); ok(s.toast === 1, '招式打中不會續杯'); R.doAttack(s, 'heilun', 'boss'); R.doAttack(s, 'kui', 'boss'); R.doAttack(s, 'kevin', 'boss'); ok(s.toast === R.TOAST_MAX, `最多 ${R.TOAST_MAX} 杯（${s.toast}）`);
  const s2 = mk('party_toast'); clear(s2); tank(s2); s2.plan.boss = 'kui'; const a0 = R.enemyTurn(s2, 'boss'); const s3 = mk('party_toast'); clear(s3); tank(s3); s3.toast = 3; s3.plan.boss = 'kui'; const a3 = R.enemyTurn(s3, 'boss');
  if (a0.hits && a0.hits.length && a3.hits && a3.hits.length) { ok(Math.abs(a3.hits[0].v / a0.hits[0].v - 1.6) < .02, `三杯的一擊是平常的 1.6 倍（${a0.hits[0].v} → ${a3.hits[0].v}）`); ok(a3.toasted === 3 && !s3.toast, '出手後杯數歸零'); } else ok(false, `協理第一下不是攻擊（${a0.kind}／${a3.kind}）`);
  const s4 = mk('party_toast'); clear(s4); s4.broken = true; R.doAttack(s4, 'kevin', 'boss'); ok(!s4.toast, '理虧的時候普攻不會續杯'); }
// ---------- 安可才藝副總：蓄力時站進追光燈，誰都打不到；換人或用道具搶走 ----------
{ let s = mk('party_encore'); clear(s); tank(s); const c = toCharge(s); ok(s.charging && s.spot && c.spot, '蓄力時站進追光燈'); const hp0 = s.hp.boss, sh0 = s.shield; let r = R.doAttack(s, 'kevin', 'boss'); ok(r.hits[0].guard && r.hits[0].spot && r.hits[0].v === 0 && s.hp.boss === hp0 && s.shield === sh0, '燈下普攻打不到、底氣也削不到');
  r = R.doSkill(s, 'mi', R.SKILLS.mi.find(k => k.type && k.target === 'foe').key, 'boss'); ok(r.hits.every(h => h.dst !== 'boss' || h.v === 0), '燈下招式也打不到'); const key = 'tea'; s.items[key] = 1; s.hp.kui = 100; const tg = R.itemTargets(s, key, 'kui'); ok(tg.includes('kui'), '奶茶可以給自己喝'); r = R.doItem(s, 'kui', key, 'kui'); ok(!s.spot && r.spotOff, `用道具（${key}）把燈搶走`); r = R.doAttack(s, 'heilun', 'boss'); ok(!r.hits[0].spot && r.hits[0].v > 0, '搶走之後打得到');
  s = mk('party_encore', ['kevin', 'mi', 'heilun', 'senpai', 'cha']); clear(s); tank(s); toCharge(s); ok(s.spot && R.bench(s).length > 0, '有候補可以換'); const sub = R.bench(s)[0]; r = R.doSwap(s, s.queue.find(h => R.FRONT.includes(h)) || R.FRONT[0], sub); ok(!s.spot && r.spotOff, '換人也能把燈搶走');
  s = mk('party_encore'); clear(s); tank(s); toCharge(s); const u = R.enemyTurn(s, 'boss'); ok(u.kind === 'bossUlt' && !s.spot && !s.charging, '大招放完燈就關了'); }
// ---------- 加碼董事長：蓄力時送我方 20 氣勢；大招出手時我方氣勢 40 以上，大招多六成 ----------
{ const run = k => { const s = mk('party_chairman'); clear(s); tank(s); s.mo = 0; const c = toCharge(s); return { s, c }; };
  let { s, c } = run(); ok(c.bonusMo === 20 && s.mo >= 20, `蓄力時送 20 氣勢（現在 ${s.mo}）`); s.mo = R.BONUS_MO - 1; const lo = R.enemyTurn(s, 'boss'); ok(lo.kind === 'bossUlt' && lo.bonusHit === false, `氣勢 ${R.BONUS_MO - 1}：大招沒有加碼`);
  ({ s, c } = run()); s.mo = R.BONUS_MO; const hi = R.enemyTurn(s, 'boss'); ok(hi.kind === 'bossUlt' && hi.bonusHit === true, `氣勢 ${R.BONUS_MO}：大招加碼`); ok(Math.abs(hi.pow / lo.pow - R.BONUS_K) < 1e-9, `加碼的大招是 ${R.BONUS_K} 倍（${lo.pow} → ${hi.pow}）`);
  const v = r => r.hits.reduce((a, h) => a + h.v, 0); ok(v(hi) > v(lo) * 1.4, `實際傷害也多了（${v(lo)} → ${v(hi)}）`); }
// ---------- 小兵 ----------
for (const [k, like] of [['party_crowd', 'drone'], ['party_ticket', 'courier'], ['party_guard', 'knight'], ['party_senior', 'smoker'], ['party_cart', 'knight'], ['party_photo', 'courier'], ['sup_party', 'sup_office']]) { const K = R.KINDS[k]; ok(K && (K.like === like || k === 'sup_party') && K.name && K.note && !/[—─]/.test(K.name + K.note + (K.move || '')), `${k}（${K && K.name}）資料齊全`); }
ok(R.KINDS.party_crowd.name === '起鬨同事', '起鬨同事的名字（美術是一個人，不是「拱人上台組」）');
// ---------- 五個專屬事件：每個選項都跑得動、結果句不會太長 ----------
{ const keys = Object.keys(R.EVENTS).filter(k => R.EVENTS[k].map === 'party'); ok(keys.length === 5, `五個尾牙篇事件（${keys.length}）`);
  for (const k of keys) { const E = R.EVENTS[k]; ok(E.opts.length >= 2 && E.opts.length <= 3 && E.name.length <= 12, `${k} 有兩到三個選項`); E.opts.forEach((o, i) => { for (const coin of [0, 300]) { const run = R.newRun(R.mulberry(7 + i), 'kui', 'draft', 'party'); for (const h of ['kevin', 'mi']) R.join(run, h); R.prepare(run); run.coin = coin; for (const it in R.ITEMS) run.items[it] = coin ? 2 : 0;
        if (!R.eventOk(run, k, i)) { ok(coin === 0, `${k}「${o.label}」額度 300、道具各 2 還是不能選`); continue; } let msg; try { msg = R.applyEvent(run, k, i); } catch (e) { ok(false, `${k}「${o.label}」出錯 ${e.message}`); continue; }
        ok(typeof msg === 'string' && msg.length > 0 && !/undefined|NaN|[—─]/.test(msg), `${k}「${o.label}」有結果句：${msg}`); ok(run.roster.every(h => run.hp[h] > 0 && Number.isFinite(run.hp[h]) && Number.isFinite(run.sp[h])) && run.coin >= 0, `${k}「${o.label}」之後隊伍數字正常`); const back = R.loadRun(JSON.parse(JSON.stringify(R.saveRun(run)))); ok(!!back, `${k}「${o.label}」之後存檔讀得回來`); } }); } }
console.log(bad ? `有 ${bad} 項沒過（共 ${n} 項）` : `全部通過（${n} 項）`);
