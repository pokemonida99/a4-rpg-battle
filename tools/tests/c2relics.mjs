// 第二批內容（12/10）：8 個新強化、6 個新道具、5 個新菁英詞綴、加班等級 6～8。node tools/tests/c2relics.mjs
// 每個強化：掛鉤真的觸發、次數上限有擋住；每個道具：用得出來、效果發生；每個詞綴：生效、獎勵拿得到；加班等級：生效；存檔讀回一致
import fs from 'node:fs'; import * as R from '../../js/rules.js';
let bad = 0, n = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('✗ ' + m); } };
const near = (a, b, tol = 2) => Math.abs(a - b) <= tol;
// 名冊：小葵、Kevin、小米、阿傑上場，黑輪候補（more 另外加人）
const mk = (picks = [], { ot = 0, more = [], seed = 11 } = {}) => { const run = R.newRun(R.mulberry(seed), 'kui', 'draft', 'office', ot); for (const h of ['kevin', 'mi', 'jie', 'heilun', ...more]) R.join(run, h); for (const k of picks) R.applyUpgrade(run, k); R.prepare(run); return run; };
const goto = (run, stage) => { const f = R.MAP.findIndex(fl => fl.some(nd => nd.stage === stage || (nd.pool || []).includes(stage))); run.floor = f; run.node = R.MAP[f].find(nd => nd.stage === stage || (nd.pool || []).includes(stage)); if (run.node.pool) run.alt[run.node.stage] = stage; for (let q = 0; q < f; q++) if (run.path[q] == null) run.path[q] = 0; run.path[f] = R.MAP[f].indexOf(run.node); return f; };
const fight = (run, stage = 'crowd', af = null) => { const f = goto(run, stage); if (af) run.affix = { [f]: af }; const s = R.newState(run); R.startRound(s); s.rand = () => .5; return s; };      // rand 固定 .5：傷害沒有浮動、不會爆擊
const minion = s => R.MINIONS.find(m => R.alive(s, m));
const noMinions = s => { for (const m of R.MINIONS) s.hp[m] = 0; };

// ================= 強化 =================
ok(['lunchbox', 'allnighter', 'megaphone', 'sofa'].every(k => R.UPGRADES[k].tier === 2 && !R.UPGRADES[k].old) && ['bumper', 'table', 'merge', 'cc'].every(k => R.UPGRADES[k].tier === 3), '四個進階、四個核心');
for (const k of ['lunchbox', 'allnighter', 'megaphone', 'sofa', 'bumper', 'table', 'merge', 'cc']) { const U = R.UPGRADES[k]; ok(!!R.UP_TAG[k] && R.SETS[R.UP_TAG[k]], `${k} 有標籤`); ok(!U.ic && fs.existsSync(`art/map/icons/up_${k}.png`), `${k} 有自己的圖示 up_${k}.png`); ok(!/[—–]/.test(U.name + U.desc) && U.desc.split('，').every(l => l.length <= 30), `${k} 說明每段不超過 30 字、沒有破折號`); }
// 隔夜便當：中毒 ＋60%、多一回合；沒有中毒來源不會出現
{ const a = fight(mk()), b = fight(mk(['lunchbox'])); a.items.toner = b.items.toner = 1; R.doItem(a, 'kui', 'toner', null); R.doItem(b, 'kui', 'toner', null); const m = minion(a);
  ok(a.poison[m].v === 350 && a.poison[m].n === 3 && b.poison[m].v === 560 && b.poison[m].n === 4, `隔夜便當：碳粉匣的毒 ${a.poison[m].v}×${a.poison[m].n} → ${b.poison[m].v}×${b.poison[m].n}`); }
{ const run = mk(['lunchbox']); R.reorder(run, 4, -1); R.reorder(run, 3, -1); R.reorder(run, 2, -1); const s = fight(run), m = minion(s); ok(R.FRONT.includes('heilun'), '黑輪上場'); R.doSkill(s, 'heilun', 'fineprint', m); const base = Math.round(R.STAT.heilun.atk * .25); ok(!R.alive(s, m) || (s.poison[m].v === Math.round(base * 1.6) && s.poison[m].n === 4), '隔夜便當：招式的毒也算'); }
{ const run = R.newRun(R.mulberry(5), 'kui', 'draft'); R.join(run, 'kevin'); ok(!R.upOk(run, 'lunchbox'), '沒有中毒來源：隔夜便當不出現'); run.items.toner = 1; ok(R.upOk(run, 'lunchbox'), '有碳粉匣就會出現'); }
// 截止前一晚：HP 不到一半 ＋30%，道具不算
{ const hit = (picks, hp, item) => { const s = fight(mk(picks)), m = minion(s), h0 = s.hp[m]; if (hp) s.hp.kui = hp; if (item) { s.items.stapler = 1; R.doItem(s, 'kui', 'stapler', m); } else R.doAttack(s, 'kui', m); return h0 - s.hp[m]; };
  const full = hit(['allnighter']), low = hit(['allnighter'], 1000), none = hit([], 1000); ok(full === none && near(low, full * 1.3), `截止前一晚：滿血 ${full}、殘血 ${low}（沒拿 ${none}）`);
  ok(hit(['allnighter'], 1000, true) === hit([], 1000, true), '道具的傷害不算'); ok(R.preview(fight(mk(['allnighter'])), 'kui', 'ma') * 1.3 - (() => { const s = fight(mk(['allnighter'])); s.hp.kui = 1000; return R.preview(s, 'kui', 'ma'); })() < 2, '傷害預估也有算'); }
// 加油棒：後排應援順便補血、氣勢多 5；沒有能站後排的人不會出現
{ const s = fight(mk(['megaphone'], { more: ['vivi'] })); ok(s.back === 'vivi', 'Vivi 站後排'); s.hp.kevin = 1000; s.mo = 10; const r = R.doCheer(s), x = (r.fxs || []).find(q => q.t === 'heal');
  ok(x && x.dst === 'kevin' && x.v === Math.round(R.STAT.kevin.hp * .15) && s.mo === 10 + R.MO.cheer + 5 && r.mo === s.mo, `加油棒：Kevin 回 ${x && x.v}，氣勢 ${s.mo}`);
  const s0 = fight(mk([], { more: ['vivi'] })); s0.hp.kevin = 1000; s0.mo = 10; const r0 = R.doCheer(s0); ok(!(r0.fxs || []).some(q => q.t === 'heal') && s0.mo === 10 + R.MO.cheer, '沒拿就沒有'); ok(!R.upOk(mk(), 'megaphone') && R.upOk(mk([], { more: ['vivi'] }), 'megaphone'), '加油棒：名冊要有能站後排的人'); }
// 會客室沙發：候補每回合回一半
{ const rest = picks => { const run = mk(picks), s = fight(run); run.hp.heilun = 100; run.sp.heilun = 0; R.startRound(s); return [run.hp.heilun - 100, run.sp.heilun]; }, a = rest([]), b = rest(['sofa']);
  ok(a[0] === Math.ceil(R.STAT.heilun.hp / 3) && b[0] === Math.ceil(R.STAT.heilun.hp / 2) && b[1] === Math.ceil(R.STAT.heilun.sp / 2), `會客室沙發：候補回血 ${a[0]} → ${b[0]}`); const r3 = R.newRun(R.mulberry(5), 'kui', 'draft'); R.join(r3, 'kevin'); ok(!R.upOk(r3, 'sofa') && R.upOk(mk(), 'sofa'), '名冊五人以上才出現'); }
// 防撞條：每回合第一次護盾擋下攻擊就回敬，第二次沒有；上限 1800；下一回合又有
{ const s = fight(mk(['bumper'])); s.ward.mi = 500; s.plan.ma = 'mi'; const h0 = s.hp.ma, r = R.enemyTurn(s, 'ma'), c = (r.hits.counters || []).find(x => x.bumper), ab = r.hits[0].ab;
  ok(ab > 0 && c && c.dst === 'ma' && c.v === Math.round(ab * 1.5) && s.hp.ma === h0 - c.v, `防撞條：擋掉 ${ab}，回敬 ${c && c.v}`);
  s.ward.mi = 500; s.plan.mb = 'mi'; const r2 = R.enemyTurn(s, 'mb'); ok(r2.hits[0].ab > 0 && !(r2.hits.counters || []).some(x => x.bumper), '同一回合第二次不回敬');
  R.startRound(s); s.ward.mi = 9000; R.STAT.ma.atk = 6000; s.plan.ma = 'mi'; const r3 = R.enemyTurn(s, 'ma'), c3 = (r3.hits.counters || []).find(x => x.bumper); ok(c3 && c3.v === 1800, `下一回合又有，上限 1800（${c3 && c3.v}）`);
  const s0 = fight(mk()); s0.ward.mi = 500; s0.plan.ma = 'mi'; ok(!(R.enemyTurn(s0, 'ma').hits.counters || []).length, '沒拿就不回敬'); const run = mk(), t0 = run.items.tape; R.applyUpgrade(run, 'bumper'); ok(run.items.tape === t0 + 1, '防撞條附泡棉膠帶'); }
// 擱置再議：每回合第一次延後或打暈，那個敵人到回合結束前全屬性都是弱點；第二個不算；下一回合失效
{ const s = fight(mk(['table'])); s.items.notice = 1; s.items.ticket = 2; const [a, b] = R.MINIONS; ok(!R.weakOf(s, a).includes('holy'), '社畜小兵本來不怕光');
  const r = R.doItem(s, 'kui', 'notice', a); ok(s.stun[a] && r.tabled && r.tabled[0] === a && R.tabledNow(s, a) && R.weakOf(s, a).length === 6, '擱置再議：打暈之後六種屬性都是弱點');
  const h = R.doAttack(s, 'mi', a).hits[0]; ok(h.wk, '小米的光屬性普攻算打中弱點');
  const r2 = R.doItem(s, 'kui', 'ticket', b); ok(r2.delayed === b && !r2.tabled && !R.tabledNow(s, b), '同一回合第二個敵人不算');
  R.startRound(s); ok(!R.tabledNow(s, a) && !R.weakOf(s, a).includes('holy'), '下一回合恢復原狀'); const r3 = R.doItem(s, 'kui', 'ticket', b); ok(r3.tabled && R.tabledNow(s, b), '下一回合可以再觸發一次');
  const s0 = fight(mk()); s0.items.notice = 1; ok(!R.doItem(s0, 'kui', 'notice', a).tabled && R.weakOf(s0, a).length === 2, '沒拿就沒有'); const run = mk(), t0 = run.items.ticket; R.applyUpgrade(run, 'table'); ok(run.items.ticket === t0 + 1, '擱置再議附號碼牌'); }
{ const run = mk(['table'], { more: ['yan'] }); R.reorder(run, 5, -1); R.reorder(run, 4, -1); R.reorder(run, 3, -1); R.reorder(run, 2, -1); const s = fight(run, 'chief'); ok(R.FRONT.includes('yan') && s.queue.includes('boss'), '小燕上場'); noMinions(s);
  const r = R.doSkill(s, 'yan', 'delay', 'boss'); ok(r.delayed === 'boss' && R.tabledNow(s, 'boss') && s.queue[s.queue.length - 1] === 'boss', '招式延後頭目也算'); const sh = s.shield, h = R.doAttack(s, 'kevin', 'boss').hits[0]; ok(h.wk && s.shield < sh, `Kevin 普攻打頭目算弱點、削得動底氣（${sh} → ${s.shield}）`); }
{ const r0 = R.newRun(R.mulberry(5), 'kui', 'draft'); ok(!R.upOk(r0, 'table'), '沒有會延後、打暈的人：擱置再議不出現'); R.join(r0, 'kevin'); ok(R.upOk(r0, 'table'), '有 Kevin 就會出現'); }
// 併案處理：放完奧義，下一位同伴的奧義半價；每回合一次；不接著放就沒了
{ const s = fight(mk(['merge']), 'chief'); s.mo = 100; ok(R.ultCost(s) === 40, '平常 40 氣勢'); const r1 = R.doUlt(s, 'kui'); ok(!r1.merge, '第一發照原價'); s.mo = 100;
  R.beginTurn(s, 'jie'); ok(R.ultCost(s) === 20 && R.mergeOn(s), '下一位同伴只要 20'); const r2 = R.doUlt(s, 'jie'); ok(r2.merge && s.mo <= 100 - 20 + 12 && s.mo >= 80, `併案處理：第二發扣 20（剩 ${s.mo}）`);
  R.beginTurn(s, 'kevin'); ok(R.ultCost(s) === 40, '同一回合第三發不打折'); R.doDefend(s, 'kevin'); R.beginTurn(s, 'mi'); R.startRound(s); s.mo = 100;
  R.beginTurn(s, 'kui'); ok(R.ultCost(s) === 40, '隔了別人的行動就沒了'); R.doUlt(s, 'kui'); R.beginTurn(s, 'jie'); R.doAttack(s, 'jie', 'boss'); R.beginTurn(s, 'kevin'); ok(R.ultCost(s) === 40, '下一位沒接著放，再下一位就是原價');
  const s0 = fight(mk(), 'chief'); s0.mo = 100; R.doUlt(s0, 'kui'); R.beginTurn(s0, 'jie'); ok(R.ultCost(s0) === 40, '沒拿就沒有'); }
// 副本抄送：每回合第一次合體技，搭檔還在行動順序裡；第二次照舊
{ const s = fight(mk(['cc']), 'chief'), U = R.UNITES.find(u => u.key === 'u_final'); noMinions(s); ok(R.uniteOk(s, 'kui', U) && s.queue.includes('jie'), '小葵、阿傑放得出合體技'); s.queue = s.queue.filter(q => q !== 'kui');      // 真的輪到小葵時，她已經從行動順序裡拿出來了
  const r = R.doUnite(s, 'kui', 'u_final', 'boss');
  ok(r.cc && r.cc[0] === 'jie' && s.queue.includes('jie'), '副本抄送：阿傑還能再動'); ok(!R.uniteOk(s, 'jie', U), '阿傑不能馬上再拉小葵放一次');
  s.hp.kevin = 1000; const r2 = R.doUnite(s, 'mi', 'u_shift'); ok(!r2.cc && !s.queue.includes('kevin'), '同一回合第二次合體技，搭檔照舊用掉行動');
  R.startRound(s); const r3 = R.doUnite(s, 'kui', 'u_final', 'boss'); ok(r3.cc && s.queue.includes('jie'), '下一回合又有');
  const s0 = fight(mk(), 'chief'); noMinions(s0); R.doUnite(s0, 'kui', 'u_final', 'boss'); ok(!s0.queue.includes('jie'), '沒拿：搭檔用掉行動'); const r0 = R.newRun(R.mulberry(5), 'kui', 'draft'); R.join(r0, 'kevin'); ok(!R.upOk(r0, 'cc') && R.upOk(mk(), 'cc'), '名冊湊不出合體技不會出現'); }
// 會出現在獎勵與商店、三格與福委會抽得到
{ const seen = new Set(); for (let i = 0; i < 400; i++) { const run = mk([], { seed: 300 + i, more: ['vivi'] }); run.items.toner = 1; goto(run, i % 2 ? 'chief' : 'crowd'); for (const o of R.offerReward(run).opts) if (o.t === 'up') seen.add(o.key); const st = R.shopStock(run); seen.add(st.up2); seen.add(st.up3); }
  ok(['lunchbox', 'allnighter', 'megaphone', 'sofa', 'bumper', 'table', 'merge', 'cc'].every(k => seen.has(k)), `八個新強化在獎勵或報帳處都抽得到（${['lunchbox', 'allnighter', 'megaphone', 'sofa', 'bumper', 'table', 'merge', 'cc'].filter(k => !seen.has(k))}）`); }

// ================= 道具 =================
const NEW_ITEMS = ['sanitizer', 'essence', 'ticket', 'snackbox', 'aircon', 'shredder'];
ok(NEW_ITEMS.filter(k => R.ITEMS[k].rare === 1 && R.ITEMS[k].price > 0).length >= 2 && NEW_ITEMS.filter(k => R.ITEMS[k].rare === 2).length >= 3 && NEW_ITEMS.filter(k => R.ITEMS[k].rare === 3).length >= 1, '至少兩個普通、三個稀有、一個特級');
ok(['sanitizer', 'essence'].every(k => R.ITEM_COMMON.includes(k)) && ['ticket', 'snackbox', 'aircon'].every(k => R.ITEM_RARE.includes(k)) && R.ITEM_SPECIAL.includes('shredder') && R.ITEM_SPECIAL.includes('usb'), '新道具進了普通、稀有、特級的清單');
for (const k of NEW_ITEMS) { const it = R.ITEMS[k], run = mk(); ok(R.itemIcon(k) === 'it_' + k && fs.existsSync(`art/map/icons/it_${k}.png`), `${k} 有自己的圖示 ${R.itemIcon(k)}.png`); ok(R.itemCost(run, k, 'shop') > 0 && (it.rare > 1 ? R.itemCost(run, k, 'store') == null : R.itemCost(run, k, 'shop') === Math.ceil(it.price / 2)), `${k} 有價格`);
  run.items[k] = 1; const s = fight(run); s.hp.kevin = 1500; const t = R.itemTargets(s, k, 'kui'); ok(t.length > 0, `${k} 有對象`); let r; try { r = R.doItem(s, 'kui', k, t[0] === 'all' ? null : it.aim === 'foe' ? t[0] : t.includes('kevin') ? 'kevin' : t[0]); } catch (e) { ok(false, `${k} 出錯 ${e.message}`); continue; } ok(r && r.kind === 'item' && s.items[k] === 0, `${k} 用掉了`); }
ok(R.itemIcon('stapler') === 'it_stapler' && R.itemIcon('tea') === null && R.itemIcon('bento') === 'up_bento', '舊道具的圖示沒變');
{ const s = fight(mk()); s.items.sanitizer = 1; for (const h of R.FRONT) s.hp[h] = 1000; s.hmark.kui = 2; s.hpoison.mi = { k: .05, n: 2 }; s.smoke.jie = 'ma'; R.doItem(s, 'kevin', 'sanitizer', null);
  ok(R.FRONT.every(h => s.hp[h] === 1400) && !s.hmark.kui && !s.hpoison.mi && !s.smoke.jie, '乾洗手：前排各回 400、異常都解掉'); }
{ const s = fight(mk()); s.items.essence = 1; const m = minion(s); R.doItem(s, 'kui', 'essence', 'jie'); ok(s.up.jie === 3, '雞精：阿傑攻擊力提升三次'); const h0 = s.hp[m]; R.doAttack(s, 'jie', m); const d = h0 - s.hp[m], s2 = fight(mk()), g0 = s2.hp[m]; R.doAttack(s2, 'jie', m); ok(near(d, (g0 - s2.hp[m]) * 1.25) && s.up.jie === 2, `雞精：普攻 ${g0 - s2.hp[m]} → ${d}，剩兩次`); }
{ const s = fight(mk()); s.items.ticket = 1; const f = s.queue.find(q => R.MINIONS.includes(q)); ok(s.queue[s.queue.length - 1] !== f, '最快的小兵本來不在最後'); const r = R.doItem(s, 'kui', 'ticket', f); ok(r.delayed === f && s.queue[s.queue.length - 1] === f && s.atkDown[f] === 1 && near(s.downK[f], .3, .001), '號碼牌：排到最後、降攻三成一次'); }
{ const s = fight(mk()); s.items.snackbox = 1; for (const h of R.FRONT) s.hp[h] = 500; R.doItem(s, 'kui', 'snackbox', null); ok(R.FRONT.every(h => s.hp[h] === 1500), '下午茶點心盒：前排各回 1000'); }
{ const s = fight(mk()); s.items.aircon = 1; const h0 = Object.fromEntries(R.MINIONS.map(m => [m, s.hp[m]])); const r = R.doItem(s, 'kui', 'aircon', null); ok(R.MINIONS.every(m => h0[m] - s.hp[m] >= 900 && s.atkDown[m] === 1) && r.hits.every(h => h.type === 'ice'), '冷氣遙控器：全體冰傷、降攻'); }
{ const s = fight(mk(), 'chief'); noMinions(s); s.items.shredder = 1; const h0 = s.hp.boss, sh = s.shield, wk = R.weakOf(s, 'boss').includes('slash'); R.doItem(s, 'kui', 'shredder', 'boss'); ok(h0 - s.hp.boss >= 4200 && s.shield <= sh - 2, `碎紙機：頭目掉 ${h0 - s.hp.boss}、底氣 ${sh} → ${s.shield}${wk ? '（斬是弱點）' : ''}`); }
{ const run = mk(); run.coin = 200; const st = R.storeStock(run); st.tac = ['sanitizer', 'essence']; ok(R.storeList(run).includes('sanitizer') && R.storeBuy(run, 'sanitizer') && run.items.sanitizer === 1 && run.coin === 170, '福利社買得到乾洗手（30 點）'); }
{ const run = mk(); run.items.snackbox = 1; run.items.essence = 1; run.items.tape = 1; run.items.usb = 1; run.items.tea = 1; run.hp.kui = 100; run.sp.kui = 0; ok(!R.mapItemTargets(run, 'snackbox').length && !R.mapItemTargets(run, 'essence').length && !R.mapItemTargets(run, 'tape').length && !R.mapItemTargets(run, 'usb').length && R.mapItemTargets(run, 'tea').includes('kui') && R.mapItemTargets(run, 'coffee').includes('kui'), '行程表上只能用補一個人的道具（新道具不會被白白用掉）'); }
{ let sp = 0, both = new Set(); for (let i = 0; i < 300; i++) { const run = mk([], { seed: 700 + i }); goto(run, 'chief'); const st = R.shopStock(run), x = st.rare.find(k => R.ITEMS[k].rare === 3); if (x) { sp++; both.add(x); } for (const k of [...st.rare, ...st.cheap]) ok(!!R.ITEMS[k], '貨架上都是真的道具'); } ok(sp >= 30 && sp <= 100 && both.has('usb') && both.has('shredder'), `報帳處的特級格兩成機會（${sp}/300），兩種特級都會出現`); }

// ================= 菁英詞綴 =================
const NEW_AF = ['audit', 'retort', 'brief', 'drowsy', 'rally'];
ok(Object.keys(R.AFFIX).length === 10 && NEW_AF.every(k => R.AFFIX[k].length === 3 && R.AFFIX[k][1].length <= 20), '十個詞綴，規則一行寫得完');
{ const seen = new Set(); for (let i = 0; i < 200; i++) { const run = R.newRun(R.mulberry(900 + i), 'kui', 'draft'); goto(run, 'audit'); run.offers = {}; R.prepare(run); seen.add(run.affix[run.floor]); } ok(Object.keys(R.AFFIX).every(k => seen.has(k)), `十個詞綴都抽得到（${[...seen].length}）`); }
// 用品稽核
{ const use = af => { const s = fight(mk(), 'audit', af), m = minion(s), o = {}; s.items.stapler = s.items.tape = s.items.tea = s.items.coffee = s.items.snackbox = 1; let h0 = s.hp[m]; R.doItem(s, 'kui', 'stapler', m); o.dmg = h0 - s.hp[m]; s.hp.kevin = 1000; R.doItem(s, 'kui', 'tea', 'kevin'); o.heal = s.hp.kevin - 1000; s.ward.mi = 0; R.doItem(s, 'kui', 'tape', 'mi'); o.ward = s.ward.mi; s.sp.jie = 0; R.doItem(s, 'kui', 'coffee', 'jie'); o.sp = s.sp.jie; s.hp.kui = 100; R.doItem(s, 'mi', 'snackbox', null); o.party = s.hp.kui - 100; return o; }, a = use(null), b = use('audit');
  ok(near(b.dmg, a.dmg * .6) && b.heal === 1200 && b.ward === 900 && b.sp === 90 && b.party === 600 && a.heal === 2000 && a.ward === 1500 && a.party === 1000, `用品稽核：訂書機 ${a.dmg} → ${b.dmg}、奶茶 ${b.heal}、膠帶 ${b.ward}、咖啡 ${b.sp}、點心盒 ${b.party}`); }
// 會回嘴
{ const s = fight(mk(), 'audit', 'retort'), m = minion(s), r = R.doAttack(s, 'kui', m), v = Math.round(R.STAT.kui.hp * .08); ok(r.selfDmg === v && s.hp.kui === R.STAT.kui.hp - v && r.selfHp === s.hp.kui, `會回嘴：普攻自己掉 ${v}`);
  const hp = s.hp.jie; R.doSkill(s, 'jie', 'barrage'); ok(s.hp.jie === hp, '招式不會被回嘴'); s.hp.mi = 5; R.doAttack(s, 'mi', minion(s)); ok(s.hp.mi === 1, '不會倒下'); const s0 = fight(mk(), 'audit'); R.doAttack(s0, 'kui', minion(s0)); ok(s0.hp.kui === R.STAT.kui.hp, '沒有詞綴就不掉血'); }
// 先開會再說
{ const d = (af, rounds) => { const s = fight(mk(), 'audit', af); for (let i = 1; i < rounds; i++) { R.startRound(s); s.rand = () => .5; } const m = minion(s), h0 = s.hp[m]; R.doAttack(s, 'kui', m); return h0 - s.hp[m]; }; ok(near(d('brief', 1), d(null, 1) * .5) && d('brief', 2) === d(null, 2), `先開會再說：第一回合 ${d(null, 1)} → ${d('brief', 1)}，第二回合照常`); }
// 剛打完卡
{ const run = mk(), sp0 = { ...run.sp }, s = fight(run, 'audit', 'drowsy'); ok(R.FRONT.every(h => s.sp[h] === Math.floor(sp0[h] / 2)), '剛打完卡：開場前排 SP 砍半'); const s0 = fight(mk(), 'audit'); ok(R.FRONT.every(h => s0.sp[h] === sp0[h]), '沒有詞綴就是原本的 SP'); }
// 替同事出頭
{ const dmg = (af, kill) => { const s = fight(mk(), 'audit', af), ms = R.MINIONS.slice(); for (let i = 0; i < kill; i++) s.hp[ms[ms.length - 1 - i]] = 0; s.plan[ms[0]] = 'kevin'; const h0 = s.hp.kevin; R.enemyTurn(s, ms[0]); return [h0 - s.hp.kevin, R.rallyK(s)]; }, a = dmg('rally', 0), b = dmg('rally', 1), c = dmg(null, 1);
  ok(a[1] === 1 && near(b[1], 1.15, .001) && near(b[0], c[0] * 1.15) && c[1] === 1, `替同事出頭：倒一個之後打 Kevin ${c[0]} → ${b[0]}`); const s = fight(mk(), 'audit', 'rally'); for (const m of R.MINIONS) s.hp[m] = 0; ok(near(R.rallyK(s), 1 + .15 * Math.min(3, R.MINIONS.length), .001) && R.rallyK(s) <= 1.45 + 1e-9, '最多疊三層'); }
// 獎勵
{ const win = af => { const run = mk(), s = fight(run, 'audit', af); for (const f of R.foes(s)) s.hp[f] = 0; s.over = 'win'; const b = { picks: run.picks.length, plus: (run.plus || []).length, rare: R.ITEM_RARE.reduce((a, k) => a + (run.items[k] || 0), 0), tonic: run.items.tonic || 0 }; R.endStage(s, run); return { run, d: { picks: run.picks.length - b.picks, plus: run.plus.length - b.plus, rare: R.ITEM_RARE.reduce((a, k) => a + (run.items[k] || 0), 0) - b.rare, tonic: (run.items.tonic || 0) - b.tonic } }; };
  let w = win('audit'); ok(w.d.rare === 1 && /詞綴獎勵/.test(w.run.lastReward), `用品稽核的獎勵：${w.run.lastReward}`); w = win('retort'); ok(w.d.plus === 1 && /升級成＋/.test(w.run.lastReward), `會回嘴的獎勵：${w.run.lastReward}`);
  w = win('brief'); ok(w.d.tonic === 1 && /提神飲料/.test(w.run.lastReward), `先開會再說的獎勵：${w.run.lastReward}`); w = win('drowsy'); ok(w.d.picks === 1 && /強化/.test(w.run.lastReward), `剛打完卡的獎勵：${w.run.lastReward}`); w = win('rally'); ok(w.d.picks === 1, `替同事出頭的獎勵：${w.run.lastReward}`); }

// ================= 加班等級 6～8 =================
ok(R.OT_MAX === 8 && R.OVERTIME.length === 8 && R.OVERTIME.every(o => o.length === 2 && o[0] && o[1]), '加班等級共 8 級');
ok(R.newRun(R.mulberry(1), 'kui', null, 'office', 8).ot === 8 && R.newRun(R.mulberry(1), 'kui', null, 'office', 99).ot === 8, '開局可以選到第 8 級，超過就當 8');
{ const a = mk([], { ot: 5 }), b = mk([], { ot: 6 }); a.coin = b.coin = 300; ok(R.storeLeft(a) === 2 && R.storeLeft(b) === 1 && R.storeMax(b) === 1, '等級 6：福利社每站一件'); ok(R.storeBuy(b, 'tea') && R.storeLeft(b) === 0 && !R.storeOk(b, 'coffee') && !R.storeBuy(b, 'coffee'), '買了一件就不能再買'); ok(R.storeBuy(a, 'tea') && R.storeBuy(a, 'coffee') && !R.storeBuy(a, 'tea'), '等級 5 還是兩件'); R.advance(b); ok(R.storeLeft(b) === 1, '下一站又能買一件'); }
{ const a = mk([], { ot: 6 }), b = mk([], { ot: 7 }); for (const run of [a, b]) { goto(run, 'crowd'); run.coin = 100; } ok(R.rerollOk(a) && !R.rerollOk(b) && !R.rerollReward(b) && b.coin === 100, '等級 7：過關獎勵不能換一組'); ok(R.rerollReward(a) && a.coin === 100 - R.REROLL_COST, '等級 6 照常可以換'); ok(R.offerReward(b).opts.length === 3, '等級 7 的三格獎勵照樣有'); }
{ const a = mk([], { ot: 7 }), b = mk([], { ot: 8 }); for (const run of [a, b]) { goto(run, 'chief'); run.coin = 500; } ok(R.shopPrice(a, 'up2') === 90 && R.shopPrice(a, 'up3') === 150 && R.shopPrice(b, 'up2') === 120 && R.shopPrice(b, 'up3') === 200 && R.shopPrice(b, 'train') === R.PRICE.train, '等級 8：報帳處進階 120、核心 200，特訓不變');
  const st = R.shopStock(b); if (st.up3) { ok(R.buy(b, 'up3') && b.coin === 300 && b.picks.includes(st.up3), '等級 8 買核心真的扣 200'); } b.coin = 199; const b2 = mk([], { ot: 8, seed: 12 }); goto(b2, 'chief'); b2.coin = 199; ok(!R.shopOk(b2, 'up3'), '199 點買不起核心'); }
{ const s = fight(mk([], { ot: 8 })); ok(R.itemsLeft(s) === 2 && R.MINIONS.every(m => s.fward[m] > 0), '等級 8 還是帶著前面幾級的規則'); const run = mk([], { ot: 8 }); run.hp.kui = 100; R.rest(run); ok(run.hp.kui === 100 + Math.round(R.STAT.kui.hp * .25), '休息只回兩成五'); }

// ================= 存檔 =================
{ const run = mk(['lunchbox', 'allnighter', 'megaphone', 'sofa', 'bumper', 'table', 'merge', 'cc'], { ot: 8, more: ['vivi'] }); goto(run, 'audit'); run.affix = { [run.floor]: 'rally', 3: 'audit' }; for (const k of NEW_ITEMS) run.items[k] = 2; run.coin = 77; R.storeStock(run).tac = ['sanitizer', 'essence']; const st = R.shopStock(run); st.rare = ['ticket', 'snackbox', 'shredder'];
  const data = JSON.parse(JSON.stringify(R.saveRun(run))), back = R.loadRun(data, R.mulberry(1)); ok(!!back, '帶著新內容的存檔讀得回來');
  if (back) { const b = back.run; ok(JSON.stringify(b.picks) === JSON.stringify(run.picks) && JSON.stringify(b.items) === JSON.stringify(run.items) && b.ot === 8 && b.coin === 77, '強化、道具、加班等級、額度都一樣'); ok(b.affix[run.floor] === 'rally' && b.affix[3] === 'audit', '詞綴一樣'); ok(JSON.stringify(b.store[run.floor].tac) === '["sanitizer","essence"]' && JSON.stringify(b.shop[run.floor].rare) === '["ticket","snackbox","shredder"]', '福利社、報帳處的貨架一樣');
    ok(JSON.stringify(R.saveRun(b)) === JSON.stringify(R.saveRun(R.loadRun(JSON.parse(JSON.stringify(R.saveRun(b))), R.mulberry(2)).run)), '再存再讀還是一樣'); } }
{ const run = mk(); const data = JSON.parse(JSON.stringify(R.saveRun(run))); for (const k of NEW_ITEMS) delete data.items[k]; data.ot = 99; const back = R.loadRun(data, R.mulberry(1)); ok(back && NEW_ITEMS.every(k => back.run.items[k] === 0) && back.run.ot === 8, '舊存檔沒有新道具：算 0 個；加班等級超過上限當 8'); }
{ const run = mk(); const data = JSON.parse(JSON.stringify(R.saveRun(run))); data.affix = { 3: 'nope', 5: 'brief' }; data.picks = [...data.picks, 'nosuch']; ok(R.loadRun(data, R.mulberry(1)) === null, '存檔裡有不存在的強化：作廢'); data.picks.pop(); const back = R.loadRun(data, R.mulberry(1)); ok(back && back.run.affix[5] === 'brief' && !back.run.affix[3], '不存在的詞綴會被拿掉'); }
// 打到一半的戰鬥照指令紀錄重播，結果一樣（新強化、新道具、新詞綴都在裡面）
{ const play = log => { const run = mk(['bumper', 'table', 'merge', 'cc', 'allnighter', 'lunchbox'], { seed: 21 }); for (const k of NEW_ITEMS) run.items[k] = 1; run.items.toner = 1; const f = goto(run, 'audit'); run.affix = { [f]: 'retort' }; run.rand = R.mulberry(4242); const s = R.newState(run); let i = 0, turn = 0; const cmds = [];
    while (!s.over && s.round < 4) { R.startRound(s); while (s.queue.length && !s.over) { const id = s.queue.shift(); if (!R.beginTurn(s, id)) continue; if (!R.HEROES.includes(id)) { if (R.isPet(id)) R.petTurn(s, id); else R.enemyTurn(s, id); continue; }
      if (log) { R.redo(s, log[i++]); continue; } turn++; const m = minion(s) || 'boss', it = NEW_ITEMS.concat('toner').find(k => s.items[k] > 0 && R.itemTargets(s, k, id).length);
      if (turn % 3 === 1 && it) { const t = R.itemTargets(s, it, id); R.doItem(s, id, it, t[0] === 'all' ? null : R.ITEMS[it].aim === 'foe' ? m : t[0]); } else if (turn % 3 === 2 && R.canUlt(s, id)) R.doUlt(s, id); else if (id === 'kui' && R.uniteOk(s, id, R.UNITES[0])) R.doUnite(s, id, 'u_final', m); else R.doAttack(s, id, m); } }
    return { log: s.cmdLog.slice(), snap: JSON.stringify([s.hp, s.sp, s.mo, s.items, s.shield, s.round, s.queue, s.poison, s.ward]) }; };
  const a = play(null), b = play(a.log); ok(a.log.length >= 8 && a.snap === b.snap && JSON.stringify(a.log) === JSON.stringify(b.log), `戰鬥重播一致（${a.log.length} 個指令）`); }
console.log(bad ? `有 ${bad} 項沒過（共 ${n} 項）` : `全部通過（${n} 項）`);
