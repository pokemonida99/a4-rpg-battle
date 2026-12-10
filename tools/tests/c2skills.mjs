// 內容更新 2：十五個新招式（NEW_SKILLS3）與八組新合體技，每一個真的放一次。node tools/tests/c2skills.mjs
import fs from 'node:fs'; import * as R from '../../js/rules.js';
let bad = 0, n = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('✗ ' + m); } };
const NEW = { kui: 'tableflip', jie: 'seenzone', kevin: 'firewall', mi: 'thankyou', yan: 'uninvite', heilun: 'namecard', cha: 'gossip', qiang: 'unbox', senpai: 'frozen', wu: 'poppers', you: 'passpot', fairy: 'cheese', xu: 'bitter', zhe: 'spill', an: 'citation' };
const NEW_U = ['u_rush', 'u_intern', 'u_medkit', 'u_ship', 'u_lottery', 'u_room', 'u_squat', 'u_ball'];
// 一場四個人的戰鬥：主角小葵（或阿傑）加指定的同事，不夠四個用 Kevin、小米補
const mk = (ids, starter = 'kui') => { const run = R.newRun(R.mulberry(11), starter, starter === 'kui' ? 'draft' : 'burn', 'office'); for (const h of [...ids, 'kevin', 'mi', 'heilun']) if (run.roster.length < 4) R.join(run, h); run.skills[starter] = R.SKILLS[starter].map(k => k.key); R.prepare(run); return run; };
const fight = (run, stage = 'chief') => { const f = R.MAP.findIndex(fl => fl.some(nd => nd.stage === stage || (nd.pool || []).includes(stage))); run.floor = f; run.node = R.MAP[f].find(nd => nd.stage === stage || (nd.pool || []).includes(stage)); if (run.node.pool) run.alt[run.node.stage] = stage; const s = R.newState(run); R.startRound(s); return s; };
const minions = s => R.MINIONS.filter(m => R.alive(s, m)), tough = s => { for (const m of minions(s)) s.hp[m] = 60000; };      // 小兵血灌滿，打完還站著才看得到附帶效果
const dirty = (s, h) => { s.smoke[h] = 'ma'; s.hmark[h] = 2; }, clean = (s, h) => !s.smoke[h] && !(s.hmark[h] > 0);
const keys = Object.values(R.SKILLS).flat().map(k => k.key), others = [...Object.keys(R.ITEMS), ...Object.keys(R.UPGRADES)];

// ---------- 資料格式 ----------
ok(Object.keys(NEW).length === 15, '十五個人各一招');
for (const id in NEW) { const k = R.SKILLS[id].find(x => x.key === NEW[id]); ok(!!k, `${id} 有 ${NEW[id]}`); if (!k) continue;
  ok(keys.filter(x => x === k.key).length === 1 && !others.includes(k.key), `${k.key} 的 key 不重複`);
  ok(k.name && k.name.length <= 7 && Number.isInteger(k.sp) && k.sp > 0 && k.note && k.desc && Array.isArray(k.fx) && k.fx.length, `${k.key} 欄位齊全、名字七個字以內`);
  ok(['foe', 'all', 'self', 'party', 'ally'].includes(k.target) && (k.target !== 'ally' || ['any', 'other', 'hurt', 'sp', 'down'].includes(k.ally)), `${k.key} 的對象`);
  ok(!!k.type === k.fx.some(x => x[0] === 'dmg') && (!k.type || R.TYPES[k.type]), `${k.key}：攻擊招才有屬性`);
  ok(!k.ic && fs.existsSync(`art/map/icons/sk_${k.key}.png`), `${k.key} 有自己的圖示 art/map/icons/sk_${k.key}.png`);      // 12/10：原本借同一個人的舊招式（ic），圖示生好之後改成各有一張
  ok(!/[—─]|──/.test(k.name + k.note + k.desc), `${k.key} 的文字沒有破折號`);
  ok(R.SKILLS[id].at(-1).key === k.key, `${k.key} 排在最後（主角學招的順序不變）`); }
ok(R.backOk('fairy', 'cheese') && !R.backOk('cha', 'gossip') && !R.backOk('wu', 'poppers'), '後排：鼠仙女的新招可以用，茶茶、小蝶的是攻擊招不行');

// ---------- 每一招真的放一次 ----------
const cast = (id, pre, target, stage) => { const run = mk([id], id === 'jie' ? 'jie' : 'kui'), s = fight(run, stage), k = R.SKILLS[id].find(x => x.key === NEW[id]); tough(s); s.mo = 0; if (pre) pre(s);
  const t = typeof target === 'function' ? target(s) : target, sp0 = s.sp[id], cost = R.spCost(s, id, k); ok(R.knows(s, id, k.key) && R.skillOk(s, id, k), `${k.key} 放得出來`);
  let pv; try { pv = R.preview(s, id, k.target === 'ally' || k.target === 'self' || k.target === 'party' ? minions(s)[0] : t || minions(s)[0], k.key); } catch (e) { ok(false, `${k.key} 預估出錯 ${e.message}`); }
  ok(k.type ? pv > 0 : pv === null, `${k.key} 的傷害預估（${pv}）`);
  let r; try { r = R.doSkill(s, id, k.key, t); } catch (e) { ok(false, `${k.key} 出錯 ${e.message}`); return {}; }
  ok(r && r.kind === 'skill' && r.key === k.key, `${k.key} 回傳結果`); ok(cost === k.sp && r.sp === s.sp[id] && s.sp[id] < sp0 && s.sp[id] <= sp0 - cost + 10, `${k.key} 扣 SP ${k.sp}（${sp0} → ${s.sp[id]}；被動可能回一點）`);
  if (k.type) ok(r.hits.some(h => h && !h.guard && h.v > 0 && h.type === k.type), `${k.key} 有打到、屬性是${R.TYPES[k.type]}`);
  if (k.target === 'all') ok(minions(s).every(m => r.hits.some(h => h.dst === m && h.v > 0)), `${k.key} 每一隻小兵都打到`);
  return { s, r, k }; };
const m0 = s => minions(s)[0], bossOnly = s => { for (const m of R.MINIONS) s.hp[m] = 0; s.shield = 8; s.broken = false; }, chipped = (s, shs) => s.broken || s.shield <= 8 - shs.reduce((a, x) => a + x - (s.L.firm ? 1 : 0), 0);      // shs＝每一下寫明削幾點
{ const { s, r } = cast('kui', s => { s.hp.kui = 1000; }, m0); ok(s && s.hp.kui === 1400, `我真的會翻桌：自己回 400（${s && s.hp.kui}）`); }
{ const { s } = cast('jie', s => dirty(s, 'jie')); ok(s && s.evade.jie && clean(s, 'jie'), '已讀不回：閃過下一擊、解除異常'); }
{ const { s } = cast('kevin', s => { s.ward.kevin = 0; }); ok(s && s.ward.kevin >= 600, `防火牆全開：自己護盾 600（${s && s.ward.kevin}）`); }
{ const { s, r } = cast('mi', s => { for (const h of R.FRONT) s.hp[h] = 1000; }); ok(s && R.FRONT.every(h => s.hp[h] === 1250) && (r.heals || []).length === 4, '感謝您的來電：前排全員回 250'); }
{ const { s } = cast('yan', null, m0); ok(s && s.stun[m0(s)], '這場你不用來：小兵暈眩'); }
{ const { s } = cast('yan', bossOnly, 'boss'); ok(s && chipped(s, [3]), `這場你不用來：打頭目多削底氣（剩 ${s && s.shield}）`); }
{ const { s, r } = cast('heilun'); ok(s && s.mo >= 10 + R.MO.skill && (r.fxs || []).some(x => x.t === 'mo' && x.v === 10), `名片先發一輪：氣勢多 10（${s && s.mo}）`); }
{ const { s, r } = cast('cha', null, m0); ok(s && s.burn[m0(s)] >= 2 && r.burns && r.burns.length === 1, '剛出爐的八卦：灼燒兩回合'); }
{ const { s, r } = cast('qiang', null, m0); ok(s && s.mark[m0(s)] > 0 && r.marked, '開箱驗貨：標記'); }
{ const { s, r } = cast('senpai'); ok(s && minions(s).every(m => s.atkDown[m] > 0 && Math.abs(s.downK[m] - .15) < 1e-9) && r.down, '這幾筆先凍結：每一隻攻擊力下降一成五'); }
{ const { s, r } = cast('wu'); ok(s && minions(s).every(m => s.burn[m] >= 1) && r.burns, '尾牙拉炮：每一隻都灼燒'); }
{ const { s } = cast('you'); ok(s && s.evade.you, '這鍋大家分：自己閃過下一擊'); }
{ const { s, r } = cast('fairy', s => { s.hp.kui = 1000; dirty(s, 'kui'); }, 'kui'); ok(s && s.hp.kui === 1900 && clean(s, 'kui') && (r.heals || []).length === 1, `起司分你一塊：回 900、解除異常（${s && s.hp.kui}）`); }
{ const { s } = cast('xu', null, m0); const p = s && s.poison[m0(s)]; ok(p && p.n === 3 && p.v === Math.round(R.STAT.xu.atk * .3 * s.run.atk), `這帖比較苦：中毒三回合（每回合 ${p && p.v}）`); }
{ const { s } = cast('zhe', null, m0); ok(s && s.atkDown[m0(s)] > 0 && Math.abs(s.downK[m0(s)] - .2) < 1e-9, '啊，咖啡灑了：攻擊力下降兩成'); }
{ const { s } = cast('an', bossOnly, 'boss'); ok(s && chipped(s, [2]), `這樣要開單喔：多削底氣（剩 ${s && s.shield}）`); }
// 拿手招（＋）版：效果 ＋25%、SP －20%
{ const run = mk(['fairy']); R.applyTrain(run, 'fairy', 'cheese'); const s = fight(run), k = R.SKILLS.fairy.find(x => x.key === 'cheese'); s.hp.kui = 1000; R.doSkill(s, 'fairy', 'cheese', 'kui'); ok(R.spCost(s, 'fairy', k) === Math.ceil(34 * .8) && s.hp.kui === 1000 + Math.round(900 * 1.25), `起司分你一塊＋：回 1125、SP 28（${s.hp.kui}）`); }
// 站後排的鼠仙女也能用新招
{ const run = mk(['fairy', 'kevin', 'mi', 'heilun']); ok(R.setBack(run, 'fairy'), '鼠仙女排到後排'); const s = fight(run), k = R.SKILLS.fairy.find(x => x.key === 'cheese'); s.hp.kui = 1000; ok(s.back === 'fairy' && R.skillOk(s, 'fairy', k), '後排的鼠仙女可以用起司'); R.doSkill(s, 'fairy', 'cheese', 'kui'); ok(s.hp.kui === 1900, '後排補得到前排'); }

// ---------- 合體技 ----------
ok(R.UNITES.length === 19 && new Set(R.UNITES.map(U => U.key)).size === 19 && NEW_U.every(k => R.UNITES.some(U => U.key === k)), '合體技十九組、key 不重複');
ok(new Set(R.UNITES.map(U => U.who.slice().sort().join('+'))).size === R.UNITES.length, '沒有重複的配對');
for (const id of R.ALL) { const n = R.SKILLS[id].length + R.UNITES.filter(U => U.who.includes(id)).length; ok(n <= 8, `${id} 的招式加合體技 ${n} 個（人物頁排得下八個）`); }
const unite = (key, pre, target) => { const U = R.UNITES.find(x => x.key === key), run = mk(U.who), s = fight(run); tough(s); s.mo = 0; if (pre) pre(s);
  ok(U.who.length === 2 && U.sp.length === 2 && U.name && U.note && U.desc && !/[—─]/.test(U.name + U.note + U.desc) && (U.target === 'foe' || U.target === 'all' ? !!R.TYPES[U.type] : !U.type), `${key} 欄位`);
  ok(U.who.every(h => R.unitesOf(h).includes(U)) && U.who.every(h => R.uniteOk(s, h, U)), `${key}：兩個人都可以發動`);
  const t = typeof target === 'function' ? target(s) : target, sp0 = U.who.map(h => s.sp[h]), back = U.fx.filter(x => x[0] === 'sp' && x[1] === 'party').reduce((a, x) => a + x[2], 0); s.queue = s.queue.filter(q => q !== U.who[0]); let r; try { r = R.doUnite(s, U.who[0], key, t); } catch (e) { ok(false, `${key} 出錯 ${e.message}`); return {}; }
  ok(r && r.kind === 'unite' && U.who.every((h, i) => R.uniteCost(s.run, U, i) === U.sp[i] && s.sp[h] === Math.min(R.STAT[h].sp, sp0[i] - U.sp[i] + back)), `${key} 兩人各扣 SP ${U.sp.join('／')}（${U.who.map((h, i) => sp0[i] + '→' + s.sp[h])}）`);
  ok(!s.queue.includes(U.who[1]) && !R.uniteOk(s, U.who[1], U), `${key} 放完夥伴這回合的行動也用掉`);
  if (U.type) { ok(r.hits.filter(h => h && !h.guard && h.v > 0 && h.type === U.type).length >= 2, `${key} 兩下都有打到、屬性是${R.TYPES[U.type]}`); const sum = U.fx.filter(x => x[0] === 'dmgBy').reduce((a, x) => a + x[2], 0); ok(U.target === 'foe' ? sum >= 4.0 && sum <= 4.4 : sum >= 3.0 && sum <= 3.4, `${key} 合計倍率 ${sum.toFixed(1)}`); }
  return { s, r, U }; };
{ const { s, r } = unite('u_rush', null, m0); ok(s && s.mo >= 20 + R.MO.skill * 2 && new Set(r.hits.map(h => h.by)).size === 2, `客戶說明天要：兩人各一下、氣勢多 20（${s && s.mo}）`); }
{ const { s } = unite('u_rush', bossOnly, 'boss'); ok(s && chipped(s, [1, 3]), `客戶說明天要：打頭目多削底氣（剩 ${s && s.shield}）`); }
{ const { s, r } = unite('u_intern', null, m0); const hz = r.hits.find(h => h.by === 'zhe'), hy = r.hits.find(h => h.by === 'you'); ok(s && hz && hy && hz.v > hy.v * 2 && s.burn[m0(s)] >= 2, '這個給實習生做：阿哲打得重、老油條補一下、灼燒'); }
{ const { s, r } = unite('u_medkit', s => { s.hp.kui = 0; s.hp.kevin = 1000; dirty(s, 'kevin'); }); ok(s && s.hp.kui === Math.round(R.STAT.kui.hp * .35) + 800 && s.hp.kevin === 1800 && clean(s, 'kevin') && r.heals.some(h => h.revive), `急救箱在櫃檯：倒下的人復活再回 800（小葵 ${s && s.hp.kui}）`); }
{ const { s } = unite('u_medkit', s => { s.hp.kui = 500; }); ok(s && s.hp.kui === 500 + Math.round(R.STAT.kui.hp * .35) + 800, `急救箱在櫃檯：沒人倒下就替傷最重的回三成五（小葵 ${s && s.hp.kui}）`); }
{ const { s, r } = unite('u_ship'); ok(s && minions(s).every(m => r.hits.filter(h => h.dst === m && h.v > 0).length === 2 && s.atkDown[m] > 0), '這批今天要出貨：每一隻吃兩下、攻擊力下降'); }
{ const { s, r } = unite('u_lottery', s => { s.hp.wu = 100; s.hp.you = 100; s.sp.kui = 0; s.sp.kevin = 0; }); ok(s && s.hp.wu === 100 + Math.round(R.STAT.wu.hp * .3) && s.hp.you === 100 + Math.round(R.STAT.you.hp * .3) && s.sp.kui === 30 && s.sp.kevin === 30 && s.mo >= 30 + R.MO.skill * 2, `尾牙抽獎有內定：兩人回三成、其他人 SP +30、氣勢 +30（${s && [s.hp.wu, s.hp.you, s.sp.kui, s.mo]}）`); }
{ const { s } = unite('u_room', null, m0); ok(s && s.stun[m0(s)], '會議室幫你訂了：小兵暈眩'); }
{ const { s } = unite('u_room', bossOnly, 'boss'); ok(s && chipped(s, [1, 3]), `會議室幫你訂了：打頭目多削底氣（剩 ${s && s.shield}）`); }
{ const { s } = unite('u_squat', s => { s.ward = {}; dirty(s, 'kui'); }); ok(s && s.ward.kui >= 900 && s.ward.an >= 900 && s.ward.qiang >= 2200 && s.guardian === 'qiang' && clean(s, 'kui'), `搬重物先蹲下：全員護盾、阿強 2200 並吸引攻擊（${s && [s.ward.kui, s.ward.qiang]}）`); }
{ const { s } = unite('u_ball', s => { for (const h of R.FRONT) { s.hp[h] = 1000; s.sp[h] = Math.min(s.sp[h], 90); } }); ok(s && R.FRONT.every(h => s.hp[h] === 1800 && s.regen[h] && s.regen[h].v === 300 && s.regen[h].n === 3) && s.sp.kui === 120 && s.sp.wu === 90 - 44 + 30 && s.sp.fairy === 90 - 58 + 30, `舞會到十二點：全員回 800、再生、SP +30（小葵 SP ${s && s.sp.kui}）`); }
// 夥伴先動過、SP 不夠、倒下：放不出來
{ const U = R.UNITES.find(x => x.key === 'u_room'), s = fight(mk(U.who)); s.queue = s.queue.filter(q => q !== 'zhe'); ok(!R.uniteOk(s, 'yan', U), '夥伴這回合動過了就不能放'); }
{ const U = R.UNITES.find(x => x.key === 'u_room'), s = fight(mk(U.who)); s.sp.zhe = U.sp[1] - 1; ok(!R.uniteOk(s, 'yan', U), '夥伴 SP 不夠就不能放'); s.sp.zhe = 200; s.hp.zhe = 0; ok(!R.uniteOk(s, 'yan', U), '夥伴倒下就不能放'); }
// 站後排的小蝶也能一起放
{ const run = mk(['wu', 'fairy', 'kevin', 'mi']); R.setBack(run, 'wu'); const s = fight(run), U = R.UNITES.find(x => x.key === 'u_ball'); ok(s.back === 'wu' && R.uniteOk(s, 'fairy', U) && R.uniteOk(s, 'wu', U), '小蝶站後排，舞會到十二點照樣能放'); let r; try { r = R.doUnite(s, 'fairy', 'u_ball'); } catch (e) { ok(false, '後排合體技出錯 ' + e.message); } ok(r && r.kind === 'unite', '後排合體技放得出來'); }

// ---------- 主角學招：招式變六招之後 ----------
for (const st of ['kui', 'jie']) { const run = R.newRun(R.mulberry(5), st, R.SKILLS[st][0].key, 'office'); R.prepare(run);
  ok(run.skills[st].length === 2 && R.unlearned(run).length === 4 && R.unlearned(run).at(-1) === NEW[st], `${st} 開局會兩招、還有四招沒學，新招排最後`);
  for (let i = 0; i < 4; i++) R.applyUpgrade(run, 'learn'); ok(run.skills[st].length === 6 && new Set(run.skills[st]).size === 6 && !R.unlearned(run).length, `${st} 學滿六招、沒有重複`);
  R.applyUpgrade(run, 'learn'); ok(run.skills[st].length === 6, `${st} 學滿之後再學不會多出東西`);
  const back = R.loadRun(JSON.parse(JSON.stringify(R.saveRun(run))), R.mulberry(1)); ok(back && back.run.skills[st].includes(NEW[st]), `${st} 新招存檔讀回來還在`); }
// 打贏第二、第四場各學一招：照順序學，新招不會插隊
{ const run = R.newRun(R.mulberry(7), 'kui', 'draft', 'office'); R.prepare(run); const got = [];
  for (let i = 0; i < 5; i++) { run.floor = 0; run.node = R.MAP[0][0]; run.path = [0]; const s = R.newState(run); for (const f of R.foes(s)) s.hp[f] = 0; s.over = 'win'; R.endStage(s, run); if (run.lastLearn) got.push(run.lastLearn); }
  ok(got.join() === 'counter,sweep' && R.unlearned(run).join() === 'backup,tableflip', `邊打邊學的兩招照舊（${got}），剩下 ${R.unlearned(run)}`); }
// 過關獎勵的「學新招」：抽得到新招，學了就不再出現
{ let seen = 0; for (let i = 0; i < 300 && !seen; i++) { const run = R.newRun(R.mulberry(900 + i), 'kui', 'draft', 'office'); R.join(run, 'kevin'); R.prepare(run); run.floor = 1; run.node = R.MAP[1][0]; run.path = [0, 0]; const rw = R.offerReward(run), j = rw.opts.findIndex(o => o.t === 'learn' && o.key === 'tableflip'); if (j >= 0) { seen++; const msg = R.applyReward(run, j); ok(run.skills.kui.includes('tableflip') && /我真的會翻桌/.test(msg) && !R.unlearned(run).includes('tableflip'), '過關獎勵學會新招'); } } ok(seen === 1, '過關獎勵抽得到新招'); }
// 舊存檔（同事還沒有新招）照樣讀得回來
{ const run = mk(['yan']); const d = JSON.parse(JSON.stringify(R.saveRun(run))); d.skills.yan = d.skills.yan.filter(k => k !== 'uninvite'); const back = R.loadRun(d, R.mulberry(1)); ok(back && !back.run.skills.yan.includes('uninvite') && back.run.skills.yan.length === 4, '舊存檔讀得回來（那一輪的同事沒有新招）'); }
console.log(bad ? `有 ${bad} 項沒過（共 ${n} 項）` : `全部通過（${n} 項）`); if (bad) process.exitCode = 1;
