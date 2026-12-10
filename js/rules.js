// 《上班旅人》的戰鬥與肉鴿規則（純邏輯，不碰畫面）：game.js 拿結果去演，tools/sim.mjs 拿它跑幾百輪調數值。
// 規則摘要：
// ・開局從阿傑或小葵選一個人、三個招式選一個，一個人出發；路上在「招募站」三選一、或打贏「救援戰」收夥伴。名冊最多 6 人，排在前 4 個的上場（順序在行程表頁調）。
// ・每回合照速度排順序。全隊共用一條「氣勢」（0～100）：攻擊、招式、防禦、道具、應援都會加，氣勢夠（MO.ult）且 SP 夠才能放奧義，放完扣掉。
// ・敵人的血、攻擊力會照上場人數縮放（SCALE），一個人出發也打得動。
// ・場上有小兵時奧客總經理「護衛中」，打他傷害無效。甩鍋課長沒有護衛，但每回合第一次被打會甩給小兵（pot）。
// ・頭目被打中「底氣」-1（部分招式 -2），歸零就「理虧」：下一次行動取消（蓄好的大招只是延後），期間受到的傷害 1.5 倍，之後底氣回滿。
// ・頭目每幾次行動會蓄力一次，下一次行動放大招打全體，放完如果場上沒小兵就再叫兩隻。
// ・防禦：到自己下一次行動前受傷減半，氣勢加得比攻擊多一點。招式（SKILLS）只花 SP、不用氣勢。
// ・每一場的頭目共用 'boss' 這個位置（數值在進場時蓋到 STAT.boss），小兵名單 MINIONS、上場名單 HEROES／FRONT 也是進場時換。
export const ALL = ['kui', 'jie', 'kevin', 'mi', 'vivi', 'yan', 'heilun', 'cha', 'qiang', 'senpai', 'wu', 'you', 'fairy', 'xu', 'zhe', 'an'], STARTERS = ['kui', 'jie'];
export const HEROES = [], FRONT = [], MINIONS = ['ma', 'mb'];      // 這一場上場的人（FRONT＝站前排、會被打的；Vivi 在後排只負責應援）
export const STAT = {
  kui: { hp: 2680, sp: 142, atk: 1250, spd: 356, cost: 60 }, kevin: { hp: 4860, sp: 118, atk: 780, spd: 142, cost: 50 },
  jie: { hp: 2380, sp: 388, atk: 1500, spd: 228, cost: 180 }, mi: { hp: 2320, sp: 356, atk: 950, spd: 264, cost: 160 },
  vivi: { hp: 9999, sp: 999, atk: 0, spd: 12, cost: 99 },
  yan: { hp: 2200, sp: 320, atk: 900, spd: 300, cost: 140 }, heilun: { hp: 2500, sp: 200, atk: 1100, spd: 240, cost: 90 }, cha: { hp: 2000, sp: 300, atk: 800, spd: 280, cost: 120 },
  qiang: { hp: 4400, sp: 130, atk: 1000, spd: 150, cost: 60 }, senpai: { hp: 2300, sp: 220, atk: 1300, spd: 250, cost: 110 },
  wu: { hp: 2100, sp: 280, atk: 850, spd: 330, cost: 120 }, you: { hp: 2400, sp: 210, atk: 1150, spd: 340, cost: 100 }, fairy: { hp: 1900, sp: 360, atk: 1000, spd: 270, cost: 150 },
  zong: { hp: 3900, sp: 120, atk: 850, spd: 130, cost: 55 }, hui: { hp: 2300, sp: 180, atk: 1150, spd: 260, cost: 90 }, xu: { hp: 2200, sp: 300, atk: 800, spd: 290, cost: 130 },
  zhe: { hp: 2100, sp: 200, atk: 1050, spd: 310, cost: 90 }, an: { hp: 3600, sp: 140, atk: 800, spd: 190, cost: 60 },      // 11/21 新同事（使用者：能力值較弱）：阿哲靠「邊做邊學」越走越強，小安比另外三個坦薄但快
  boss: { hp: 78000, spd: 200, spd2: 100, atk: 1150, shield: 8, cycle: 5 }, ma: { hp: 3800, spd: 180, atk: 400 }, mb: { hp: 3800, spd: 170, atk: 400 }, mc: { hp: 3800, spd: 160, atk: 400 }, md: { hp: 3800, spd: 150, atk: 400 },
};
// 召喚物：鼠仙女的灰鼠、棕鼠（11/21 使用者：不再是同事，數值不顯示；一次召兩隻，在場三回合，站在前後排中間自己行動）。
// rounds 在場幾回合；hp 棕鼠能擋多少（看不到）；guard 棕鼠擋下來的傷害倍率；sp 灰鼠一杯黑咖啡回多少；bite、down 灰鼠咬一口的威力與讓對方攻擊下降多少
export const PETS = ['zong', 'hui'], PET = { rounds: 3, hp: 3000, guard: .7, sp: 80, bite: 450, down: .15 };
export const SLOTS = ['ma', 'mb', 'mc', 'md'];      // 一般敵人最多站四個位置
// 夥伴的定位（招募時顯示，也用來保證第一次招募有坦或補可以選）
export const ROLE = { kui: '輸出', jie: '輸出', kevin: '坦', mi: '補', vivi: '應援', yan: '控場', heilun: '輔助', cha: '輔助', qiang: '坦', senpai: '輸出', wu: '輔助', you: '輸出', fairy: '輔助', zong: '坦', hui: '輸出', xu: '補', zhe: '輸出', an: '坦' };
// 敵人照上場人數縮放：[血量倍率, 攻擊倍率]
export const SCALE = { 1: [.3, .52], 2: [.52, .7], 3: [.76, .86], 4: [1, 1] };
// 整體難度旋鈕（戰鬥 2.0 之後我方變強，敵人整體往上調）：小兵血、小兵攻擊、頭目血、頭目攻擊、頭目大招
export const TUNE = { hp: 1.2, atk: 1.4, bhp: 1.5, batk: 1.35, ult: 1.65 };
export let BOSS_ULT = {};      // 頭目大招對每個人的傷害（進場時算好）
// 道具（11/24 系統改版，跟 GPT 討論 design/revamp/）：恢復、攻擊、防禦、輔助、干擾、特殊。用掉使用者這次行動（「急件快遞」核心可以快用一次）。
// cat 類別；rare 1 普通／2 稀有／3 特級；price 福利社價格（null＝福利社不賣）；n 開局數量；aim 對誰用：ally 我方一人、foe 敵人一個、foes 敵方全體、party 前排全員、team 不用選人
// 效果欄位：hp 補血、sp 補 SP、revive 復活、dmg 傷害（type 屬性；不吃使用者攻擊力，會算弱點、標記、理虧）、burn 灼燒回合、poison [每回合, 回合]、down [降攻幅度, 次數]、mark 標記回合、
//          sh 削底氣、stun 暈眩（頭目改成削 stunSh 底氣）、ward 護盾、cleanse 解除異常、regen [每回合, 回合]、evade 閃過下一擊、mo 氣勢
export const ITEMS = {
  tea: { name: '珍珠奶茶', n: 3, note: 'HP 回復 2000', hp: 2000, cat: '恢復', rare: 1, price: 25, aim: 'ally' },
  coffee: { name: '黑咖啡', n: 2, note: 'SP 回復 150', sp: 150, cat: '恢復', rare: 1, price: 30, aim: 'ally' },
  bento: { name: '雞排便當', n: 1, note: '讓倒下的同伴復活', revive: .5, cat: '恢復', rare: 2, price: 60, aim: 'ally' },
  stapler: { name: '訂書機', note: '單體 1800 打屬性傷害', dmg: 1800, type: 'blunt', cat: '攻擊', rare: 1, price: 30, aim: 'foe' },
  knife: { name: '美工刀', note: '單體 1800 斬屬性傷害', dmg: 1800, type: 'slash', cat: '攻擊', rare: 1, price: 30, aim: 'foe' },
  warmer: { name: '暖暖包', note: '單體 1200 火屬性傷害，灼燒兩回合', dmg: 1200, type: 'fire', burn: 2, cat: '攻擊', rare: 1, price: 35, aim: 'foe' },
  coolpatch: { name: '退熱貼', note: '單體 1500 冰屬性傷害，降低攻擊力', dmg: 1500, type: 'ice', down: [.15, 2], cat: '攻擊', rare: 1, price: 35, aim: 'foe' },
  highlighter: { name: '螢光筆', note: '全體 1100 光屬性傷害，標記兩回合', dmg: 1100, type: 'holy', mark: 2, cat: '攻擊', rare: 2, price: null, aim: 'foes' },
  toner: { name: '碳粉匣', note: '全體 1100 暗屬性傷害，中毒三回合', dmg: 1100, type: 'dark', poison: [350, 3], cat: '攻擊', rare: 2, price: null, aim: 'foes' },
  tape: { name: '泡棉膠帶', note: '一人獲得 1500 護盾', ward: 1500, cat: '防禦', rare: 1, price: 30, aim: 'ally' },
  poncho: { name: '輕便雨衣', note: '前排全員獲得 900 護盾', ward: 900, cat: '防禦', rare: 2, price: null, aim: 'party' },
  earplug: { name: '降噪耳塞', note: '一人閃過下一次攻擊（到他下次行動為止）', evade: true, cat: '防禦', rare: 2, price: null, aim: 'ally' },
  bandage: { name: 'OK 繃', note: '解除異常，HP 回復 600', cleanse: true, hp: 600, cat: '輔助', rare: 1, price: 25, aim: 'ally' },
  balm: { name: '薄荷膏', note: '再生：每回合回復 800，持續三回合', regen: [800, 3], cat: '輔助', rare: 1, price: 30, aim: 'ally' },
  notice: { name: '散會通知', note: '小兵暈眩，頭目底氣 -2', stun: true, stunSh: 2, cat: '干擾', rare: 2, price: null, aim: 'foe' },
  stamp: { name: '主管紅章', note: '標記三回合，底氣 -1', mark: 3, sh: 1, cat: '干擾', rare: 2, price: null, aim: 'foe' },
  tonic: { name: '提神飲料', note: '氣勢 +25', mo: 25, cat: '特殊', rare: 2, price: null, aim: 'team' },
  usb: { name: '救援隨身碟', note: '前排全員 SP +80，氣勢 +20', sp: 80, mo: 20, cat: '特殊', rare: 3, price: null, aim: 'party' },
  // 第二批（12/10，design/content2/C_relics.md）。ic＝圖還沒畫，先借哪一個現有道具的圖（itemIcon）。
  // 新的效果欄位：aim 'party' 的 hp／cleanse（前排全員補血、解除異常）、aim 'ally' 的 up（接下來幾次行動攻擊力 ＋25%）、aim 'foe' 的 delay（這回合排到最後才動）
  sanitizer: { name: '乾洗手', note: '前排全員解除異常，各回復 400 HP', cleanse: true, hp: 400, cat: '輔助', rare: 1, price: 30, aim: 'party', ic: 'bandage' },
  essence: { name: '雞精', note: '一人接下來三次行動攻擊力 +25%', up: 3, cat: '輔助', rare: 1, price: 30, aim: 'ally', ic: 'tonic' },
  ticket: { name: '號碼牌', note: '一個敵人這回合最後才動，下一次行動傷害減三成', delay: true, down: [.3, 1], cat: '干擾', rare: 2, price: null, aim: 'foe', ic: 'notice' },
  snackbox: { name: '下午茶點心盒', note: '前排全員各回復 1000 HP', hp: 1000, cat: '恢復', rare: 2, price: null, aim: 'party', ic: 'bag' },
  aircon: { name: '冷氣遙控器', note: '全體 900 冰屬性傷害，下一次行動傷害減兩成', dmg: 900, type: 'ice', down: [.2, 1], cat: '攻擊', rare: 2, price: null, aim: 'foes', ic: 'coolpatch' },
  shredder: { name: '碎紙機', note: '單體 4200 斬屬性傷害，底氣 -2', dmg: 4200, type: 'slash', sh: 2, cat: '攻擊', rare: 3, price: null, aim: 'foe', ic: 'knife' } };
export const ITEM_COMMON = Object.keys(ITEMS).filter(k => ITEMS[k].rare === 1 && !['tea', 'coffee'].includes(k)), ITEM_RARE = Object.keys(ITEMS).filter(k => ITEMS[k].rare === 2 && k !== 'bento'), ITEM_SPECIAL = Object.keys(ITEMS).filter(k => ITEMS[k].rare === 3);
export const itemIcon = k => ['tea', 'coffee'].includes(k) ? null : k === 'bento' ? 'up_bento' : 'it_' + ((ITEMS[k] && ITEMS[k].ic) || k);      // 奶茶、咖啡用 art/items/ 的圖；其他用 art/map/icons/it_<代號>.png
// 招式：只花 SP。target：foe 選一個敵人、all 敵方全體、ally 選一個同伴、party 我方全體、self 自己
// ally 的對象：hurt 受傷的人（預設）、other 自己以外、any 誰都可以、sp 自己以外 SP 沒滿的人。pierce＝無視小兵護衛與甩鍋
const JIE_DOWN = .15;      // 阿傑的招式順便讓目標下一次行動的傷害降這麼多（11/21 使用者）
export const SKILLS = {
  kui: [{ key: 'draft', name: '先出一版', sp: 20, note: '單體二連斬　底氣 -2', target: 'foe', desc: '對一個敵人連砍兩刀，每一刀都削底氣。' },
    { key: 'counter', name: '這需求我擋', sp: 18, note: '減傷並反擊', target: 'self', desc: '擺好架勢：下一次受傷只剩四成，並反擊。' },
    { key: 'sweep', name: '全部一起改', sp: 24, note: '敵方全體', target: 'all', desc: '一刀掃過所有敵人；只剩一個敵人時變成更重的一刀。' }],
  jie: [{ key: 'burn', name: '怒火另存新檔', sp: 40, note: '單體攻擊　灼燒　攻擊力下降', target: 'foe', desc: '火焰魔法，目標接下來兩回合每回合開始再燒一次，下一次行動的傷害減一成五。' },
    { key: 'freeze', name: '這案子先冷凍', sp: 46, note: '單體攻擊　攻擊力下降', target: 'foe', desc: '冰住一個敵人：接下來幾次行動的傷害減三成。' },
    { key: 'barrage', name: '全部砍掉重練', sp: 40, note: '敵方全體　回 15 SP', target: 'all', desc: '暗屬性魔法轟炸所有敵人，打完回復 15 SP。' }],
  kevin: [{ key: 'taunt', name: '這個我來', sp: 16, note: '吸引攻擊　受傷減三成', target: 'self', desc: '到下次行動前，敵人的單體攻擊都打 Kevin，而且他受的傷害減三成。' }, { key: 'bash', name: '盾擊', sp: 20, note: '單體攻擊　自己進入防禦', target: 'foe', desc: '用盾牌撞一個敵人，同時擺好防禦姿勢（受傷減半）。' }],
  mi: [{ key: 'mend', name: '治癒專線', sp: 36, note: '單體回復 1500', target: 'ally', ally: 'hurt', desc: '幫一個同伴回復 1500 HP。' }, { key: 'soothe', name: '安撫話術', sp: 48, note: '全體回復 700', target: 'party', desc: '前排全員各回復 700 HP。' }],
  vivi: [{ key: 'treat', name: '老闆請客', sp: 80, note: '全員 SP ＋60', target: 'party', desc: '請大家喝飲料，前排全員回復 60 SP。' }],
  yan: [{ key: 'delay', name: '這個時程我再喬', sp: 36, note: '敵人這回合最後才動', target: 'foe', desc: '輕擊一個敵人，並把它這回合還沒做的行動排到最後面。' }, { key: 'lock', name: '需求先凍結', sp: 40, note: '敵方全體攻擊力下降', target: 'all', desc: '所有敵人下一次行動的傷害減三成。' }],
  heilun: [{ key: 'mark', name: '這單業績算我的', sp: 22, note: '標記　受傷增三成', target: 'foe', desc: '標記一個敵人兩回合：它受到的傷害多三成；它被打倒時氣勢 ＋20。' }, { key: 'deal', name: '先給你友情價', sp: 18, note: '單體攻擊　氣勢多 ＋15', target: 'foe', desc: '用公事包敲一個敵人，順便多賺 15 點氣勢。' }],
  cha: [{ key: 'push', name: '阿強比較會啦', sp: 26, note: '指定同伴代擋下一擊', target: 'ally', ally: 'other', desc: '下一次單體攻擊改由你指定的同伴承受，而且傷害減半。' }, { key: 'chat', name: '陪我聊一下嘛', sp: 24, note: '下一次單體攻擊落空', target: 'self', desc: '拉住敵人聊天：敵人的下一次單體攻擊會打向茶茶，並且落空。' }],
  qiang: [{ key: 'carry', name: '這個我來搬', sp: 16, note: '吸引攻擊　累積扛責', target: 'self', desc: '到下次行動前，單體攻擊都打阿強，傷害減四成；每擋一次累積一層「扛責」（最多三層）。' }, { key: 'box', name: '整箱給你', sp: 22, note: '單體重擊　底氣 -2', target: 'foe', desc: '整箱砸下去。每一層扛責多三成傷害，砸完扛責歸零。' }],
  senpai: [{ key: 'probe', name: '這份需求誰簽的', sp: 20, note: '單體攻擊　證據 ＋1', target: 'foe', desc: '邊打邊蒐證，累積一層「證據」（最多三層），給奧義用。' }, { key: 'expose', name: '前後說法不一致', sp: 26, note: '單體攻擊　理虧時加倍', target: 'foe', desc: '抓對方的破綻。目標理虧時傷害加倍，並多拿一層證據。' }],
  wu: [{ key: 'encore', name: '安可，再來一次', sp: 34, note: '同伴立刻再動一次', target: 'ally', ally: 'other', desc: '一位同伴馬上再行動一次。' }, { key: 'dance', name: '尾牙熱舞', sp: 40, note: '全隊攻擊力提升兩回合', target: 'party', desc: '跳一段，全隊的傷害多五成，持續兩回合。' }],
  you: [{ key: 'slack', name: '帶薪摸魚', sp: 0, note: 'SP ＋40　閃過下一擊', target: 'self', desc: '躲去茶水間：回復 40 SP，到下次行動前閃過一次攻擊。' }, { key: 'backdoor', name: '我跟總經理很熟', sp: 26, note: '單體攻擊　無視護衛', target: 'foe', pierce: true, desc: '走後門：小兵護衛和甩鍋都擋不住這一下。' }],
  fairy: [{ key: 'mice', name: '老鼠們，上工', sp: 40, note: '召喚灰鼠、棕鼠　三回合', target: 'self', desc: '叫出灰鼠和棕鼠，在場三回合：棕鼠輪到自己就去擋敵人的單體攻擊，灰鼠每回合送一杯黑咖啡（SP ＋80）、咬敵人一口讓它攻擊下降。牠們不佔上場名額，離場後可以再叫。' }, { key: 'wand', name: '仙女棒點一下', sp: 40, note: '同伴下一擊必爆擊加倍', target: 'ally', ally: 'any', desc: '點一位同伴：他的下一擊一定爆擊，而且傷害加倍。' }],
  zong: [{ key: 'sip', name: '續命咖啡', sp: 14, note: '自己回 900 HP 並防禦', target: 'self', desc: '喝一口：回復 900 HP，並擺好防禦（受傷減半）。' }, { key: 'news', name: '報紙蓋頭', sp: 18, note: '單體攻擊　攻擊力下降', target: 'foe', desc: '用報紙捲敲下去，目標下一次行動的傷害減三成。' }],
  hui: [{ key: 'overtime', name: '今天也加班', sp: 16, note: '單體攻擊　加班 ＋1', target: 'foe', desc: '邊打邊累積「加班」（最多四層）：每一層讓灰鼠之後的傷害多兩成，整場有效。' }, { key: 'allnight', name: '爆肝', sp: 10, note: '扣自己血　單體重擊', target: 'foe', desc: '拿自己一成五的 HP 換一記重擊，削兩點底氣。' }],
  xu: [{ key: 'transfer', name: '幫您轉接', sp: 40, note: '同伴 SP ＋80', target: 'ally', ally: 'sp', desc: '把電話轉過去：一位同伴回復 80 SP。' }, { key: 'mix', name: '特調一杯', sp: 32, note: '回復 1100 並減傷', target: 'ally', ally: 'any', desc: '一位同伴回復 1100 HP，到他下次行動前受傷減半。' }],
  zhe: [{ key: 'eager', name: '這個我可以', sp: 16, type: 'fire', target: 'foe', note: '單體攻擊　灼燒兩回合', desc: '舉手搶著做：火屬性攻擊，目標灼燒兩回合。', fx: [['dmg', 1.2], ['burn', 2]] }, { key: 'copies', name: '影印五十份', sp: 24, type: 'slash', target: 'all', note: '敵方全體', desc: '整疊紙甩出去：斬屬性，打所有敵人。', fx: [['dmg', .6]] },
    { key: 'retry', name: '我再試一次', sp: 26, type: 'fire', target: 'foe', note: '單體攻擊　底氣 -3', desc: '不死心再來一槍：火屬性，多削兩點底氣。', fx: [['dmg', 1.0, { sh: 3 }]] }, { key: 'errand', name: '我去買咖啡', sp: 24, target: 'party', note: '全員 SP +12　自己閃過下一擊', desc: '跑腿去：前排全員各回 12 SP；自己離開位子，下一次打來的攻擊會落空。', fx: [['sp', 'party', 12], ['evade', 'self']] }],
  an: [{ key: 'wetfloor', name: '小心地滑', sp: 16, target: 'self', note: '吸引攻擊　自己護盾 600', desc: '立牌一放：敵人的單體攻擊改打小安，自己先得到 600 護盾。', fx: [['taunt'], ['ward', 'self', 600]] }, { key: 'spray', name: '先噴再說', sp: 20, type: 'ice', target: 'foe', note: '單體攻擊　攻擊力下降', desc: '滅火器噴下去：冰屬性，目標下一次行動的傷害減兩成。', fx: [['dmg', 1.0], ['down', .2]] },
    { key: 'drill', name: '防災演練', sp: 30, target: 'party', note: '全員護盾 400　解除異常', desc: '大家照演練走：前排全員各得 400 護盾，並解除異常。', fx: [['ward', 'party', 400], ['cleanse', 'party']] }, { key: 'cordon', name: '這區先封鎖', sp: 26, type: 'ice', target: 'foe', note: '單體攻擊　排到最後', desc: '拉封鎖線：冰屬性攻擊，把目標這回合的行動排到最後。', fx: [['dmg', .9], ['delay']] }],
};
// 奧義的名字與一句話（新夥伴的；原本五個人的寫在 battle.js 的 DEFS）
export const ULTS = { zhe: ['第一次獨立提案', '對一個敵人連刺三槍（火屬性），每一槍都削底氣，目標灼燒三回合。'], an: ['全員戴好安全帽', '前排全員得到 1400 護盾並解除異常，敵人的單體攻擊改打小安。'], yan: ['會議改到下週', '敵人這回合還沒做的行動全部排到我方後面，我方這回合受到的傷害減四成。'], heilun: ['VIP 大單，今天簽', '攻擊並標記所有敵人兩回合：敵人受傷多三成。'],
  cha: ['大家都是好朋友', '到茶茶下一次行動前，全隊受到的傷害減半；並削所有敵人的底氣。'], qiang: ['一個人扛整個部門', '到阿強下一次行動前，他替同伴扛一半傷害，並反擊出手的敵人。'], senpai: ['紀錄我都留著', '重擊一個敵人，每一層證據大幅增加傷害，用完證據歸零。'],
  wu: ['全場跟著我跳', '前排其他同伴這回合各再行動一次。'], you: ['這我十年前就做過', '無視小兵護衛，直接重擊頭目並大幅削底氣。'], fairy: ['午夜前的魔法', '倒下的同伴以三成 HP 站起來，其他人回復兩成 HP。'],
  zong: ['再撐一下就下班', '到下一回合結束前，全隊再怎麼被打都會留下 1 HP。'], hui: ['報表全部交出去', '公事包連砸四下，隨機打向敵人，每一下都削底氣。'], xu: ['全部門下午茶', '前排全員回復四成 HP 與 60 SP，還多一杯珍珠奶茶。'] };
// ---------- 戰鬥 2.0：新招式（每人兩招）、普攻附帶效果、被動 ----------
// 新招式用「效果清單」fx 描述，doSkill 照著跑（runFx）。目標 target 同上；fx 每一項是 [動作, 參數…]：
// dmg 倍率 {sh:多削幾點底氣}（target 是 all 就打全體）、burn 回合、poison 回合 每回合倍率、mark、down 幅度（敵人下一次行動傷害降這麼多）、stun（小兵跳過下一次行動；頭目改成多削 2 底氣）、delay、
// ward 對象 數值（護盾：到那個人下次行動開始前，先吸收這麼多傷害）、heal 對象 數值、regen 對象 每回合 回合數、sp 對象 數值、up 對象 次數（攻擊 +25%）、cleanse 對象、taunt、evade 對象。對象：self 自己、ally 選的同伴、party 前排全員
const NEW_SKILLS = {
  kui: [{ key: 'deadline', name: '今天一定要結案', sp: 30, type: 'holy', target: 'foe', note: '單體攻擊　底氣 -3', desc: '把話講死的一刀：光屬性，多削兩點底氣。', fx: [['dmg', 1.2, { sh: 3 }]] },
    { key: 'backup', name: '我幫你補位', sp: 26, target: 'ally', ally: 'any', note: '同伴護盾 700　解除異常', desc: '替一位同伴擋在前面：護盾 700，並解除他身上的異常。', fx: [['ward', 'ally', 700], ['cleanse', 'ally']] }],
  jie: [{ key: 'escalate', name: '副本給你主管', sp: 58, type: 'fire', target: 'all', note: '敵方全體　灼燒　攻擊力下降', desc: '火屬性燒過所有敵人，每一個都灼燒兩回合，下一次行動的傷害減一成五。', fx: [['dmg', .8], ['burn', 2], ['down', JIE_DOWN]] },
    { key: 'sanitize', name: '先把風險洗乾淨', sp: 44, type: 'holy', target: 'foe', note: '單體攻擊　全員護盾 300　攻擊力下降', desc: '光屬性攻擊一個敵人，同時前排全員各得 300 護盾；目標下一次行動的傷害減一成五。', fx: [['dmg', 1.0], ['ward', 'party', 300], ['down', JIE_DOWN]] }],
  kevin: [{ key: 'cover', name: '先過我這關', sp: 28, target: 'party', note: '全員護盾 500', desc: '前排全員各得 500 護盾，到各自下次行動前有效。', fx: [['ward', 'party', 500]] },
    { key: 'gavel', name: '本案退回重辦', sp: 24, type: 'holy', target: 'foe', note: '單體攻擊　暈眩', desc: '光屬性一槌：小兵暈眩、跳過下一次行動；打頭目改成多削兩點底氣。', fx: [['dmg', 1.1], ['stun']] }],
  mi: [{ key: 'followup', name: '後續我來追', sp: 32, target: 'ally', ally: 'any', note: '再生三回合　護盾 350', desc: '一位同伴接下來三回合每回合回 350 HP，並先得到 350 護盾。', fx: [['regen', 'ally', 350, 3], ['ward', 'ally', 350]] },
    { key: 'disinfect', name: '負能量請消毒', sp: 30, type: 'holy', target: 'foe', note: '單體攻擊　攻擊力下降', desc: '光屬性攻擊，目標下一次行動的傷害減兩成。', fx: [['dmg', 1.2], ['down', .2]] }],
  vivi: [{ key: 'budget', name: '這筆我核了', sp: 90, target: 'ally', ally: 'any', note: '同伴攻擊 +25%　護盾 600', desc: '核准預算：一位同伴接下來兩次行動攻擊力 +25%，並得到 600 護盾。', fx: [['up', 'ally', 2], ['ward', 'ally', 600]] },
    { key: 'morale', name: '今天不談績效', sp: 100, target: 'party', note: '全員回復 450　解除異常', desc: '前排全員各回 450 HP，並解除異常。', fx: [['heal', 'party', 450], ['cleanse', 'party']] }],
  yan: [{ key: 'reschedule', name: '空檔先補起來', sp: 30, target: 'ally', ally: 'any', note: '回復 900　護盾 450', desc: '一位同伴回 900 HP，並得到 450 護盾。', fx: [['heal', 'ally', 900], ['ward', 'ally', 450]] },
    { key: 'minutes', name: '會議紀錄有寫', sp: 34, type: 'dark', target: 'foe', note: '單體攻擊　標記', desc: '暗屬性攻擊並標記目標：它受到的傷害多三成。', fx: [['dmg', 1.2], ['mark']] }],
  heilun: [{ key: 'fineprint', name: '小字你有看嗎', sp: 28, type: 'dark', target: 'foe', note: '單體攻擊　中毒三回合', desc: '暗屬性攻擊，目標中毒三回合，每回合開始扣血。', fx: [['dmg', .9], ['poison', 3, .25]] },
    { key: 'insurance', name: '這單有保', sp: 24, target: 'ally', ally: 'any', note: '同伴護盾 800　SP +15', desc: '一位同伴得到 800 護盾，並回復 15 SP。', fx: [['ward', 'ally', 800], ['sp', 'ally', 15]] }],
  cha: [{ key: 'cheer', name: '你剛剛超會接', sp: 28, target: 'ally', ally: 'other', note: '同伴攻擊 +25%　SP +20', desc: '誇一位同伴：接下來兩次行動攻擊力 +25%，並回復 20 SP。', fx: [['up', 'ally', 2], ['sp', 'ally', 20]] },
    { key: 'rumor', name: '大家都在說喔', sp: 30, type: 'dark', target: 'all', note: '敵方全體　攻擊力下降', desc: '暗屬性打所有敵人，每一個下一次行動的傷害減一成五。', fx: [['dmg', .6], ['down', .15]] }],
  qiang: [{ key: 'pallet', name: '棧板先借過', sp: 28, type: 'blunt', target: 'all', note: '敵方全體　攻擊力下降', desc: '推著棧板撞過所有敵人，每一個下一次行動的傷害減一成五。', fx: [['dmg', .8], ['down', .15]] },
    { key: 'handover', name: '換我幫你扛', sp: 24, target: 'ally', ally: 'other', note: '同伴護盾 1000　自己回 500', desc: '一位同伴得到 1000 護盾，自己回 500 HP。', fx: [['ward', 'ally', 1000], ['heal', 'self', 500]] }],
  senpai: [{ key: 'attach', name: '附件請補齊', sp: 30, type: 'holy', target: 'foe', note: '單體攻擊　標記', desc: '光屬性攻擊並標記目標：它受到的傷害多三成。', fx: [['dmg', 1.0], ['mark']] },
    { key: 'redact', name: '這段先遮起來', sp: 28, type: 'dark', target: 'foe', note: '單體攻擊　攻擊力下降', desc: '暗屬性攻擊，目標下一次行動的傷害減兩成五。', fx: [['dmg', 1.3], ['down', .25]] }],
  wu: [{ key: 'spotlight', name: '主管請看這邊', sp: 24, type: 'holy', target: 'foe', note: '單體攻擊　吸引並閃過一擊', desc: '光屬性攻擊，並把敵人的單體攻擊引到自己身上、閃過下一擊。', fx: [['dmg', 1.0], ['taunt'], ['evade', 'self']] },
    { key: 'cooldown', name: '中場喝口水', sp: 30, target: 'party', note: '全員回復 400　SP +40　再生', desc: '前排全員各回 400 HP 與 40 SP，接下來兩回合每回合再回 180 HP。', fx: [['heal', 'party', 400], ['sp', 'party', 40], ['regen', 'party', 180, 2]] }],
  you: [{ key: 'spiked', name: '這杯誰放的', sp: 24, type: 'dark', target: 'foe', note: '單體攻擊　中毒三回合', desc: '暗屬性攻擊，目標中毒三回合，每回合開始扣血。', fx: [['dmg', .8], ['poison', 3, .3]] },
    { key: 'outofoffice', name: '系統顯示已離線', sp: 30, target: 'ally', ally: 'other', note: '同伴解除異常　閃過下一擊', desc: '讓一位同伴顯示「已離線」：解除異常，並閃過下一次攻擊。', fx: [['cleanse', 'ally'], ['evade', 'ally']] }],
  fairy: [{ key: 'nightshift', name: '冷氣借開一下', sp: 38, type: 'ice', target: 'foe', note: '單體攻擊　延到最後', desc: '冰屬性重擊，並把目標這回合還沒做的行動排到最後面。', fx: [['dmg', 1.4], ['delay']] },
    { key: 'snacks', name: '茶水間有餅乾', sp: 44, target: 'party', note: '全員護盾 500　SP +15', desc: '前排全員各得 500 護盾，並回復 15 SP。', fx: [['ward', 'party', 500], ['sp', 'party', 15]] }],
  zong: [{ key: 'doorstop', name: '門先幫你頂著', sp: 22, type: 'blunt', target: 'foe', note: '單體攻擊　吸引攻擊　護盾 700', desc: '頂住門打一下：敵人的單體攻擊改打棕鼠，自己得到 700 護盾。', fx: [['dmg', .9], ['taunt'], ['ward', 'self', 700]] },
    { key: 'hotpack', name: '抽屜還有暖暖包', sp: 26, target: 'ally', ally: 'any', note: '回復 500　再生三回合', desc: '一位同伴回 500 HP，接下來三回合每回合再回 250。', fx: [['heal', 'ally', 500], ['regen', 'ally', 250, 3]] }],
  hui: [{ key: 'handoff', name: '這份先切出去', sp: 24, type: 'slash', target: 'foe', note: '單體攻擊　自己回 450', desc: '斬屬性攻擊，順便喘口氣：自己回 450 HP。', fx: [['dmg', 1.2], ['heal', 'self', 450]] },
    { key: 'burnout', name: '印表機也過熱', sp: 30, type: 'fire', target: 'all', note: '敵方全體　灼燒兩回合', desc: '火屬性燒過所有敵人，每一個都灼燒兩回合。', fx: [['dmg', .7], ['burn', 2]] }],
  xu: [{ key: 'antidote', name: '這個要飯後吃', sp: 36, target: 'party', note: '全員解除異常　回復 300', desc: '前排全員解除異常，各回 300 HP。', fx: [['cleanse', 'party'], ['heal', 'party', 300]] },
    { key: 'prescription', name: '先吃藥再開會', sp: 28, type: 'ice', target: 'foe', note: '單體攻擊　攻擊力下降', desc: '冰屬性攻擊，目標下一次行動的傷害減兩成五。', fx: [['dmg', 1.0], ['down', .25]] }],
};
for (const id in NEW_SKILLS) SKILLS[id].push(...NEW_SKILLS[id]);
// 復活的招式（11/21 使用者：補血的人要能復活人，Vivi 也多一招）。對象 ally:'down'＝倒下的同伴，站在場上的和候補區的都算
export const REVIVE_SKILLS = { mi: 'recall', xu: 'wakeup', vivi: 'rehire' };
// 鼠仙女：兩隻老鼠都在場才能用的一招（11/21 使用者同意補上）。兩隻各咬全體一下、全員回 SP、老鼠多留一回合
SKILLS.fairy.push({ key: 'rally', ic: 'mice', name: '老鼠們，總動員', sp: 50, type: 'blunt', target: 'all', note: '兩隻老鼠咬全體　全員 SP +30　老鼠多留一回合', desc: '兩隻老鼠都在場才能用：牠們各咬所有敵人一口，前排全員回 30 SP，老鼠多留一回合。', fx: [['petBite', 2.4], ['sp', 'party', 30], ['petStay', 1]] });
SKILLS.mi.push({ key: 'recall', name: '幫您重新接通', sp: 60, target: 'ally', ally: 'down', note: '倒下的同伴復活　HP 40%', desc: '把斷線的同伴接回來：倒下的同伴以四成 HP 復活。候補區倒下的人也救得到。', fx: [['revive', .4]] });
SKILLS.xu.push({ key: 'wakeup', name: '這帖提神的', sp: 45, target: 'ally', ally: 'down', note: '倒下的同伴復活　HP 30%', desc: '櫃檯常備的提神藥：倒下的同伴以三成 HP 復活。候補區倒下的人也救得到。', fx: [['revive', .3]] });
SKILLS.vivi.push({ key: 'rehire', name: '誰准你下班的', sp: 300, target: 'ally', ally: 'down', note: '倒下的同伴復活　HP 50%', desc: '老闆一句話：倒下的同伴以五成 HP 復活。候補區倒下的人也救得到。', fx: [['revive', .5]] });
// ---------- 內容更新 2：十五位同事各多一招（補每個人缺的戰術位置；只用 runFx 現有的動作）。圖示先借同一個人的舊招式（ic） ----------
// 缺什麼補什麼：小葵第三種屬性＋自己回血、阿傑自保、Kevin／小米／黑輪／學姊／小蝶／老油條全體技、小燕暈眩、茶茶單體火、阿強斬＋標記、鼠仙女補血、許許中毒、阿哲降攻、小安光屬性削底氣
const NEW_SKILLS3 = {
  kui: [{ key: 'tableflip', ic: 'counter', name: '我真的會翻桌', sp: 26, type: 'blunt', target: 'foe', note: '單體攻擊　自己回 400', desc: '忍到極限把桌子掀了：打屬性攻擊，掀完氣消一點，自己回 400 HP。', fx: [['dmg', 1.1], ['heal', 'self', 400]] }],
  jie: [{ key: 'seenzone', ic: 'sanitize', name: '已讀不回', sp: 32, target: 'self', note: '閃過下一擊　解除異常', desc: '訊息看了就是不回：解除自己身上的異常，到下次行動前閃過一次攻擊。', fx: [['cleanse', 'self'], ['evade', 'self']] }],
  kevin: [{ key: 'firewall', ic: 'cover', name: '防火牆全開', sp: 26, type: 'fire', target: 'all', note: '敵方全體　自己護盾 600', desc: '防火牆往前推：火屬性燒過所有敵人，自己得到 600 護盾。', fx: [['dmg', .6], ['ward', 'self', 600]] }],
  mi: [{ key: 'thankyou', ic: 'soothe', name: '感謝您的來電', sp: 42, type: 'holy', target: 'all', note: '敵方全體　全員回復 250', desc: '一句話請所有人掛電話：光屬性打所有敵人，前排全員各回 250 HP。', fx: [['dmg', .6], ['heal', 'party', 250]] }],
  yan: [{ key: 'uninvite', ic: 'delay', name: '這場你不用來', sp: 38, type: 'slash', target: 'foe', note: '單體攻擊　暈眩', desc: '把對方從與會名單劃掉：斬屬性攻擊，小兵暈眩、跳過下一次行動；打頭目改成多削兩點底氣。', fx: [['dmg', .9], ['stun']] }],
  heilun: [{ key: 'namecard', ic: 'deal', name: '名片先發一輪', sp: 28, type: 'slash', target: 'all', note: '敵方全體　氣勢多 ＋10', desc: '見人就發名片：斬屬性打所有敵人，順便多賺 10 點氣勢。', fx: [['dmg', .6], ['mo', 10]] }],
  cha: [{ key: 'gossip', ic: 'rumor', name: '剛出爐的八卦', sp: 26, type: 'fire', target: 'foe', note: '單體攻擊　灼燒兩回合', desc: '這個消息還很燙：火屬性攻擊，目標灼燒兩回合。', fx: [['dmg', 1.0], ['burn', 2]] }],
  qiang: [{ key: 'unbox', ic: 'box', name: '開箱驗貨', sp: 28, type: 'slash', target: 'foe', note: '單體攻擊　標記', desc: '美工刀一劃當場驗貨：斬屬性攻擊並標記目標，它受到的傷害多三成。', fx: [['dmg', 1.0], ['mark']] }],
  senpai: [{ key: 'frozen', ic: 'redact', name: '這幾筆先凍結', sp: 30, type: 'ice', target: 'all', note: '敵方全體　攻擊力下降', desc: '有問題的帳全部凍結：冰屬性打所有敵人，每一個下一次行動的傷害減一成五。', fx: [['dmg', .65], ['down', .15]] }],
  wu: [{ key: 'poppers', ic: 'dance', name: '尾牙拉炮', sp: 34, type: 'fire', target: 'all', note: '敵方全體　灼燒一回合', desc: '拉炮對著台下一起拉：火屬性打所有敵人，每一個都灼燒一回合。', fx: [['dmg', .6], ['burn', 1]] }],
  you: [{ key: 'passpot', ic: 'slack', name: '這鍋大家分', sp: 30, type: 'blunt', target: 'all', note: '敵方全體　閃過下一擊', desc: '把鍋甩出去就溜：打屬性打所有敵人，自己閃過下一次攻擊。', fx: [['dmg', .7], ['evade', 'self']] }],
  fairy: [{ key: 'cheese', ic: 'snacks', name: '起司分你一塊', sp: 34, target: 'ally', ally: 'any', note: '回復 900　解除異常', desc: '老鼠們存的起司：一位同伴回 900 HP，並解除異常。', fx: [['heal', 'ally', 900], ['cleanse', 'ally']] }],
  xu: [{ key: 'bitter', ic: 'prescription', name: '這帖比較苦', sp: 30, type: 'dark', target: 'foe', note: '單體攻擊　中毒三回合', desc: '良藥苦口，但這帖不是良藥：暗屬性攻擊，目標中毒三回合，每回合開始扣血。', fx: [['dmg', .9], ['poison', 3, .3]] }],
  zhe: [{ key: 'spill', ic: 'errand', name: '啊，咖啡灑了', sp: 22, type: 'dark', target: 'foe', note: '單體攻擊　攻擊力下降', desc: '端咖啡絆了一下：暗屬性攻擊，目標下一次行動的傷害減兩成。', fx: [['dmg', 1.0], ['down', .2]] }],
  an: [{ key: 'citation', ic: 'cordon', name: '這樣要開單喔', sp: 22, type: 'holy', target: 'foe', note: '單體攻擊　底氣 -2', desc: '違規當場開單：光屬性攻擊，多削一點底氣。', fx: [['dmg', 1.2, { sh: 2 }]] }],
};
for (const id in NEW_SKILLS3) SKILLS[id].push(...NEW_SKILLS3[id]);
export const START2 = { kui: 'deadline', jie: 'sanitize' };      // 主角一開始除了自己挑的那一招，另外會這一招（先有第二種屬性可以用）
// 普攻附帶效果（每次普通攻擊都有）與被動特質（整場常駐）的說明文字；實際效果在 rider()、passive hooks
export const RIDER = { kui: '自己得到 180 護盾', jie: '目標下一次行動的傷害減一成', kevin: '自己回復 180 HP', mi: 'HP 最低的同伴回復 180 HP', yan: 'SP 最少的另一位同伴 +6 SP', heilun: '氣勢 +3', cha: 'HP 最低的另一位同伴得到 220 護盾', qiang: '下回合開始時自己回 220 HP',
  senpai: '打頭目多削 1 點底氣', wu: '目標這回合受到的傷害多三成', you: '普攻回復的 SP 加倍', fairy: '另一位同伴 +8 SP', zong: '自己得到 200 護盾', hui: '自己回復 120 HP', xu: '另一位同伴 +10 SP', zhe: '目標灼燒一回合', an: '解除自己身上的異常' };
export const zheK = run => 1 + .03 * Math.min(12, (run && run.floor) || 0);      // 阿哲「邊做邊學」：照走到第幾站算
export const SENSE = ['yan', 'senpai'], canSense = s => HEROES.some(h => SENSE.includes(h) && alive(s, h));      // 看得到敵人下一步的人（要在場上、沒倒下）
export const PASSIVE = { kui: ['交件前再看一眼', '自己的行動打中弱點時，回復 6 SP。'], jie: ['燒完記得存檔', '自己的行動打中灼燒中的敵人時，氣勢 +3。'], kevin: ['站著就是進度', '每次行動結束，自己得到 180 護盾。'], mi: ['值班補貼', '行動結束時，如果有同伴 HP 低於一半，自己回 8 SP。'],
  vivi: ['公主有交代', '每回合開始，氣勢 +3。'], yan: ['行程留白', '在場時看得到敵人的弱點和下一步；成功延後敵人的行動時，自己回 8 SP。'], heilun: ['成交有回饋', '被標記的敵人倒下時，自己回 10 SP。'], cha: ['氣氛不能冷', '行動結束時，前排有三人以上站著，氣勢 +2。'],
  qiang: ['扛久就習慣', '每回合開始，自己每有一層「扛責」就回 100 HP。'], senpai: ['查核有補助', '在場時看得到敵人的弱點和下一步；打中被標記的敵人時，回復 5 SP。'], wu: ['暖場有成', '每回合第一次有同伴用招式時，自己回 5 SP。'], you: ['看破不說破', '每回合第一次閃過攻擊時，氣勢 +5。'],
  fairy: ['鼠輩互助會', '每回合開始，每有一隻召喚的老鼠在場，自己回 6 SP。'], zong: ['老班底撐場', '每回合開始，HP 不到一半時得到 350 護盾。'], hui: ['加班餐費', '自己行動結束時，每有一層「加班」就回 2 SP。'], xu: ['轉接有回音', '用招式或奧義幫同伴回 SP 之後，自己回 6 SP。'],
  zhe: ['邊做邊學', '行程每往前一站，攻擊力 +3%（最多 +36%）。'], an: ['安全第一', '自己行動結束時，HP 最低的另一位同伴得到 200 護盾。'] };
// ---------- 合體技（幻想水滸傳式）：指定的兩三個人都在場才有 ----------
// 輪到其中一人、其他成員這回合都還沒動時可以放：所有成員的行動都用掉、各扣自己的 SP。算招式傷害。
// fx 多幾個動作：dmgBy 第幾個成員 倍率（用那個人的攻擊力）、wardTo 第幾個成員 數值、tauntBy 第幾個成員、mark0（先標記再打）、healPct 第幾個成員 比例、reviveOrHeal 比例、mo 數值；對象多一個 others（成員以外的前排）
export const UNITES = [
  { key: 'u_final', who: ['kui', 'jie'], name: '學長，這版真的定了', sp: [32, 72], type: 'fire', target: 'foe', note: '兩人各打一記重的　灼燒', desc: '小葵交稿、學長放火：兩人各打一下（火屬性 2.1 倍），目標灼燒三回合。', fx: [['dmgBy', 0, 2.1], ['dmgBy', 1, 2.1], ['burn', 3]] },
  { key: 'u_sign', who: ['kui', 'senpai'], name: '請先簽名再改', sp: [30, 34], type: 'slash', target: 'foe', note: '兩人各砍一刀重的　底氣 -4', desc: '小葵和學姊各砍一刀（斬屬性 2.2 倍），多削三點底氣，目標下一次行動傷害減三成。', fx: [['dmgBy', 0, 2.2], ['dmgBy', 1, 2.2, { sh: 4 }], ['down', .3]] },
  { key: 'u_shift', who: ['kevin', 'mi'], name: 'AI 先擋，真人後補', sp: [40, 46], type: 'holy', target: 'party', note: '全員護盾 800　回復 700　Kevin 吸引攻擊', desc: 'Kevin 開 AI 護盾擋在前面、小米跟著補：前排全員各得 800 護盾、回 700 HP，敵人的單體攻擊改打 Kevin。', fx: [['ward', 'party', 800], ['heal', 'party', 700], ['tauntBy', 0]] },
  { key: 'u_delay', who: ['kevin', 'yan'], name: '系統判定要延期', sp: [24, 48], type: 'blunt', target: 'foe', note: '重擊　延到最後　全員護盾', desc: 'Kevin 重擊一個敵人（打屬性 3.6 倍），把它排到最後行動，前排全員得到 1600 護盾。', fx: [['dmgBy', 0, 3.6], ['delay'], ['ward', 'party', 1600]] },
  { key: 'u_ticket', who: ['mi', 'xu'], name: '您的問題已轉專人', sp: [64, 48], target: 'party', note: '全員回復 1800　解除異常　SP +40', desc: '前排全員回 1800 HP、解除異常，並各回 40 SP。', fx: [['heal', 'party', 1800], ['cleanse', 'party'], ['sp', 'party', 40]] },
  { key: 'u_carry', who: ['cha', 'qiang'], name: '你先聊，我來扛', sp: [36, 26], type: 'blunt', target: 'foe', note: '重擊　阿強護盾並吸引攻擊', desc: '茶茶拉住敵人聊天，阿強整箱砸下去（打屬性 4.2 倍）；阿強得到 2400 護盾，敵人的單體攻擊改打他。', fx: [['dmgBy', 1, 4.2], ['wardTo', 1, 2400], ['tauntBy', 1]] },
  { key: 'u_stamp', who: ['senpai', 'you'], name: '摸魚也有時間戳', sp: [38, 34], type: 'dark', target: 'foe', note: '先標記　兩人各打一下', desc: '先標記目標（受傷多三成），學姊和老油條再各打一下（暗屬性 2.2 倍），多削三點底氣。', fx: [['mark0'], ['dmgBy', 0, 2.2], ['dmgBy', 1, 2.2, { sh: 4 }]] },
  { key: 'u_approve', who: ['vivi', 'heilun'], name: '公主核准，業務買單', sp: [100, 36], type: 'holy', target: 'all', note: '敵方全體　標記　氣勢 +30', desc: '黑輪拿著公主的核准打遍所有敵人（光屬性 2.4 倍），全部標記，氣勢多 30。', fx: [['dmgBy', 1, 2.4], ['mark'], ['mo', 30]] },
  { key: 'u_mc', who: ['wu', 'cha'], name: '主持人不要再加碼', sp: [48, 36], target: 'party', note: '其他人攻擊 +25%　SP +50', desc: '兩個人把場子炒熱：其他同伴接下來三次行動攻擊力 +25%，各回 50 SP，氣勢多 25。', fx: [['up', 'others', 3], ['sp', 'others', 50], ['mo', 25]] },
  { key: 'u_extinguish', who: ['zhe', 'an'], name: '滅火器借我一下', sp: [30, 24], type: 'ice', target: 'foe', note: '兩人各打一下　全員護盾', desc: '阿哲搶過滅火器亂噴、小安拿立牌補一下：兩人各打一下（冰屬性 2 倍），前排全員得到 1000 護盾。', fx: [['dmgBy', 0, 2.0], ['dmgBy', 1, 2.0], ['ward', 'party', 1000]] },
  { key: 'u_rebuild', who: ['jie', 'fairy'], name: '午夜前全部重建', sp: [84, 72], type: 'ice', target: 'all', note: '敵方全體兩下　復活或回復', desc: '阿傑和鼠仙女各打全體一下（冰屬性 1.7 倍）；有同伴倒下就以一半 HP 復活，沒有就替傷最重的回一半。', fx: [['dmgBy', 0, 1.7], ['dmgBy', 1, 1.7], ['reviveOrHeal', .5]] },
  // 內容更新 2：八組新的，給原本只有一組的人（小燕、黑輪、老油條、阿哲、小安、許許、阿強、小蝶、鼠仙女）。每個人「招式＋合體技」最多八個：人物頁的招式欄只排得下四列
  { key: 'u_rush', who: ['yan', 'heilun'], name: '客戶說明天要', sp: [44, 34], type: 'dark', target: 'foe', note: '兩人各打一下　氣勢 +20', desc: '黑輪先答應客戶、小燕回頭壓時程：兩人各打一下（暗屬性 2.1 倍），多削兩點底氣，氣勢多 20。', fx: [['dmgBy', 0, 2.1], ['dmgBy', 1, 2.1, { sh: 3 }], ['mo', 20]] },
  { key: 'u_intern', who: ['you', 'zhe'], name: '這個給實習生做', sp: [26, 36], type: 'fire', target: 'foe', note: '阿哲重擊　灼燒兩回合', desc: '老油條出一張嘴、阿哲埋頭做完：阿哲重擊一個敵人（火屬性 3.3 倍，多削一點底氣），老油條補一下（0.9 倍），目標灼燒兩回合。', fx: [['dmgBy', 1, 3.3, { sh: 2 }], ['dmgBy', 0, .9], ['burn', 2]] },
  { key: 'u_medkit', who: ['an', 'xu'], name: '急救箱在櫃檯', sp: [30, 54], target: 'party', note: '復活或回復　全員回 800', desc: '小安喊人、許許開急救箱：有同伴倒下就以三成五 HP 復活，沒有就替傷最重的回三成五；前排全員再回 800 HP 並解除異常。', fx: [['reviveOrHeal', .35], ['heal', 'party', 800], ['cleanse', 'party']] },
  { key: 'u_ship', who: ['qiang', 'heilun'], name: '這批今天要出貨', sp: [30, 40], type: 'blunt', target: 'all', note: '全體兩下　攻擊力下降', desc: '黑輪接的急單、阿強整車推過去：兩人各打全體一下（打屬性 1.6 倍），每個敵人下一次行動的傷害減一成五。', fx: [['dmgBy', 0, 1.6], ['dmgBy', 1, 1.6], ['down', .15]] },
  { key: 'u_lottery', who: ['wu', 'you'], name: '尾牙抽獎有內定', sp: [40, 30], target: 'party', note: '兩人回三成　氣勢 +30', desc: '大獎剛好都被主持人和老油條抽走：兩人各回三成 HP，其他同伴拿參加獎各回 30 SP，氣勢多 30。', fx: [['healPct', 0, .3], ['healPct', 1, .3], ['sp', 'others', 30], ['mo', 30]] },
  { key: 'u_room', who: ['yan', 'zhe'], name: '會議室幫你訂了', sp: [46, 32], type: 'ice', target: 'foe', note: '兩人各打一下　暈眩', desc: '阿哲訂好會議室、小燕把人請進去：兩人各打一下（冰屬性 2 倍），小兵暈眩、跳過下一次行動；打頭目改成多削兩點底氣。', fx: [['dmgBy', 0, 2.0], ['dmgBy', 1, 2.0, { sh: 3 }], ['stun']] },
  { key: 'u_squat', who: ['qiang', 'an'], name: '搬重物先蹲下', sp: [30, 28], target: 'party', note: '全員護盾 900　阿強吸引', desc: '小安喊口令、阿強照姿勢扛起來：前排全員各得 900 護盾並解除異常，阿強得到 2200 護盾，敵人的單體攻擊改打他。', fx: [['ward', 'party', 900], ['cleanse', 'party'], ['wardTo', 0, 2200], ['tauntBy', 0]] },
  { key: 'u_ball', who: ['wu', 'fairy'], name: '舞會到十二點', sp: [44, 58], target: 'party', note: '全員回 800　再生　SP +30', desc: '小蝶帶舞、鼠仙女施魔法：前排全員回 800 HP、回 30 SP，接下來三回合每回合再回 300 HP。', fx: [['heal', 'party', 800], ['regen', 'party', 300, 3], ['sp', 'party', 30]] },
];
// ---------- 戰鬥 2.0：屬性與弱點 ----------
// 六種屬性。每個人的普攻、每個攻擊招式、每個攻擊奧義各有一個屬性；每種敵人有兩個弱點（KINDS 的 weak、頭目的 weak）。
// 打中弱點：傷害 ×1.3、氣勢 +6（一個指令只加一次）、打頭目多削 1 點底氣（一個指令只多削一次）
export const TYPES = { slash: '斬', blunt: '打', fire: '火', ice: '冰', holy: '光', dark: '暗' };
export const ATK_TYPE = { kui: 'slash', jie: 'dark', kevin: 'blunt', mi: 'holy', vivi: 'holy', yan: 'ice', heilun: 'blunt', cha: 'holy', qiang: 'blunt', senpai: 'slash', wu: 'slash', you: 'slash', fairy: 'holy', zong: 'blunt', hui: 'blunt', xu: 'ice', zhe: 'fire', an: 'ice' };
export const ULT_TYPE = { kui: 'slash', jie: 'dark', mi: 'holy', vivi: 'holy', heilun: 'dark', cha: 'holy', senpai: 'slash', you: 'slash', hui: 'blunt', zhe: 'fire' };
const SK_TYPE = { draft: 'slash', sweep: 'slash', burn: 'fire', freeze: 'ice', barrage: 'dark', bash: 'blunt', delay: 'ice', deal: 'blunt', box: 'blunt', probe: 'slash', expose: 'slash', backdoor: 'slash', news: 'blunt', overtime: 'blunt', allnight: 'blunt' };
for (const id in SKILLS) for (const k of SKILLS[id]) if (SK_TYPE[k.key]) k.type = SK_TYPE[k.key];
// 一般敵人的種類（每一場的 kinds 指定哪個位置站誰，沒寫就是社畜小兵）。hp／atk＝相對這一場小兵基準值的倍率；spd＝行動速度（沒寫用原本的）
// drain：打中扣對方多少 SP。armor：被「普通攻擊」打到只吃這個倍率的傷害（招式、奧義照常）。heal：場上有敵人受傷時不攻擊，改成幫傷最重的回這麼多血（照人數縮放）
export const KINDS = {
  drone: { name: '社畜小兵', hp: 1, atk: 1, move: '加班連打', weak: ['slash', 'fire'] },
  courier: { name: '催稿信差', weak: ['ice', 'blunt'], hp: .75, atk: .75, spd: 330, drain: 25, move: '催稿', note: '動作快，被他打中會扣 25 SP' },
  knight: { name: '公文櫃重甲兵', weak: ['fire', 'dark'], hp: 1.2, atk: 1.0, spd: 90, armor: .5, move: '蓋章重擊', note: '普通攻擊打他只有一半傷害，用招式或奧義' },
  intern: { name: '續命實習生', weak: ['dark', 'slash'], hp: .7, atk: .5, spd: 210, heal: 900, move: '遞提神飲料', note: '會幫受傷的敵人回血，先解決他' },
  // dull：被「招式」打到只吃這個倍率的傷害（普通攻擊、奧義照常；跟重甲兵相反）。smoke：被他打中的人，下一次普通攻擊傷害減半（行動過一次就散；他倒下也散）
  auntie: { name: '大媽同事', weak: ['holy', 'blunt'], hp: 1.4, atk: .8, spd: 180, dull: .5, move: '你去問別人', note: '一問三不知：用招式打她只有一半傷害，改用普通攻擊' },
  smoker: { name: '臭臭阿北', weak: ['ice', 'holy'], hp: 1.1, atk: .75, spd: 240, smoke: true, move: '借過，我抽一下', note: '二手煙：被他打中的人，下一次普通攻擊傷害減半。改用招式，或先打倒他' },
};
// 輔助小兵（v0.48，使用者 11/22：頭目與菁英戰的第三隻小兵是輔助，會補血跟 buff）。sup＝不攻擊，輪流「補血」（最傷的同伴，不補自己）和「打氣」（頭目下一次攻擊 ×up）；該補血時沒人受傷就改打氣，頭目已經被打氣過就改補血
KINDS.sup_office = { name: '茶水間補給員', weak: ['slash', 'dark'], hp: .7, atk: .4, spd: 215, sup: { heal: 1100, up: 1.3 }, move: '續杯', note: '不會攻擊：輪流幫最傷的同伴補血、幫頭目打氣（下一次攻擊 ＋30%）。先打倒牠，頭目就少了補給' };
KINDS.sup_tw = { ...KINDS.sup_office, name: '巡攤後勤仔', weak: ['fire', 'blunt'], move: '補貨' };
KINDS.sup_hell = { ...KINDS.sup_office, name: '續命行政員', weak: ['holy', 'fire'], move: '續命' };
// 台灣篇的一般敵人：現有敵人的台灣版，機制一樣、名字和圖不同。like＝本來是誰（沒有專屬圖時畫面拿那個頂著）
for (const [k, like, name, move, note] of [['tw_drone', 'drone', '燈彩值班兵', '燈籠連打'], ['tw_knight', 'knight', '剪黏檔案衛', '屋脊重擊', '一身剪黏很硬：普通攻擊打他只有一半傷害，用招式或奧義'], ['tw_auntie', 'auntie', '總務帳房姑', '帳不是我記的', '一問三不知：用招式打她只有一半傷害，改用普通攻擊'],
  ['tw_courier', 'courier', '限時叫號使', '號碼過了', '動作快，被他打中會扣 25 SP'], ['tw_intern', 'intern', '續攤補給生', '再來一杯', '會幫受傷的敵人回血，先解決他'], ['tw_smoker', 'smoker', '煙霧巡樓伯', '巡一下，抽一根', '二手煙：被他打中的人，下一次普通攻擊傷害減半。改用招式，或先打倒他']])
  KINDS[k] = { ...KINDS[like], like, name, move, note };
// 台灣篇三種小兵有自己的行為（v0.27）：pack＝同場每多一隻同種的，攻擊多這個比例；late＝被他打中的人「過號」，下一回合排到最後才動；hype＝補血的對象是小兵的話，那隻下一次攻擊 ×1.3
Object.assign(KINDS.tw_drone, { atk: .9, pack: .2, note: '結伴值班：同場每多一隻值班兵，攻擊多兩成。先打倒一隻，或用全體招式一起清' });
Object.assign(KINDS.tw_courier, { late: true, note: '動作快，被他打中會扣 25 SP，還會「過號」：下一回合排到最後才動' });
Object.assign(KINDS.tw_intern, { hype: true, note: '會幫受傷的敵人回血，被補到的小兵下一次攻擊傷害 ＋30%。先解決他' });
// 另外三種（v0.29）：selfWard＝每次攻擊完替自己上這麼多護盾（斬屬性的攻擊無視護盾）；grudge＝被「招式」打中就記一筆，下一次攻擊每筆多這個比例（最多兩筆）；smoke2＝煙會多嗆到旁邊一個人
Object.assign(KINDS.tw_knight, { selfWard: 450, note: '普通攻擊打他只有一半傷害；他每次攻擊完會替自己上 450 護盾。斬屬性的攻擊無視護盾' });
Object.assign(KINDS.tw_auntie, { grudge: .25, note: '招式打她只有一半傷害，還會被記一筆：她下一次攻擊每筆多兩成五（最多兩筆）。改用普通攻擊' });
Object.assign(KINDS.tw_smoker, { smoke2: true, note: '二手煙會多嗆到旁邊一個人：被嗆到的人下一次普通攻擊傷害減半。改用招式，或先打倒他' });
// 尾牙篇（12/10，設計 design/party/）的一般敵人：行為沿用現有的幾種，名字和圖是新的。like＝沒有專屬圖時畫面拿誰頂著
Object.assign(KINDS, {
  party_crowd: { like: 'drone', name: '起鬨同事', hp: 1, atk: .9, spd: 200, weak: ['slash', 'dark'], late: true, move: '上去啦上去啦', note: '被他點到的人，下一回合排到最後才動' },
  party_ticket: { like: 'courier', name: '摸彩券糾察', hp: .75, atk: .75, spd: 330, weak: ['slash', 'fire'], drain: 25, move: '查票', note: '動作快，被他打中會扣 25 SP' },
  party_guard: { like: 'knight', name: '全勤獎守門員', hp: 1.2, atk: 1.0, spd: 90, armor: .5, weak: ['blunt', 'dark'], move: '全勤重擊', note: '出勤很硬：普通攻擊打他只有一半傷害，用招式或奧義' },
  party_senior: { like: 'smoker', name: '敬酒前輩', hp: 1.1, atk: .75, spd: 240, weak: ['ice', 'holy'], hexPoison: .04, move: '來，乾一杯', note: '被他敬到會宿醉（中毒）兩回合，每回合扣 4% HP；可以用「解除異常」清掉' },
  party_cart: { like: 'knight', name: '冷盤推車手', hp: 1.1, atk: .9, spd: 160, weak: ['blunt', 'fire'], selfWard: 450, move: '借過，上菜', note: '每次送完菜就把鍋蓋蓋上：攻擊完替自己上 450 護盾。斬屬性的攻擊無視護盾' },
  party_photo: { like: 'courier', name: '合照攝影師', hp: .8, atk: .75, spd: 300, weak: ['ice', 'holy'], hexMark: true, move: '看這邊，三二一', note: '被他框住的人特別上相也特別痛：受到的傷害多三成，行動兩次才解除' },
});
KINDS.sup_party = { ...KINDS.sup_office, like: 'sup_office', name: '紅包康樂股長', weak: ['fire', 'dark'], move: '發紅包' };
export const packN = (s, id) => { const K = KINDS[s.kind[id]]; return K && K.pack ? MINIONS.filter(m => m !== id && alive(s, m) && s.kind[m] === s.kind[id]).length : 0; };
// 地獄分公司的一般敵人：長得像原本那幾種，行為不一樣。
// firstWard＝第一次行動先替自己上護盾；hexMark＝打中的人被「列管」（受到的傷害 +30%，到他行動兩次為止）；heavy＝每第幾次行動是 1.6 倍重擊；wardAlly＝每兩次行動有一次改成替同伴上護盾；hexPoison＝打中的人中毒兩回合（每回合扣這個比例的最大 HP）
Object.assign(KINDS, {
  hell_clock: { like: 'drone', name: '打卡未遂員', hp: 1, atk: 1, weak: ['blunt', 'ice'], firstWard: 500, move: '補打卡', note: '第一次行動會先替自己上 500 護盾，趁他上盾前先打' },
  hell_runner: { like: 'courier', name: '永遠急件信差', hp: .75, atk: .75, spd: 330, weak: ['ice', 'holy'], hexMark: true, move: '急件，現在就要', note: '動作快；被他打中會被「列管」：受到的傷害多三成，行動兩次才解除' },
  hell_guard: { like: 'knight', name: '封存公文櫃', hp: 1.2, atk: 1.0, spd: 90, armor: .5, weak: ['fire', 'dark'], heavy: 2, move: '櫃門重擊', note: '普通攻擊打他只有一半傷害；他每兩次行動有一次是重擊' },
  hell_intern: { like: 'intern', name: '續命水實習生', hp: .7, atk: .5, spd: 210, heal: 1000, weak: ['slash', 'ice'], move: '續命水', note: '會幫受傷的敵人回血，先解決他' },
  hell_auntie: { like: 'auntie', name: '無限轉接大姊', hp: 1.4, atk: .8, spd: 180, dull: .5, weak: ['blunt', 'holy'], wardAlly: 800, move: '幫您轉接', note: '用招式打她只有一半傷害；她每兩次行動有一次改成替同伴上 800 護盾' },
  hell_smoke: { like: 'smoker', name: '通風口管理員', hp: 1.1, atk: .75, spd: 240, weak: ['ice', 'holy'], hexPoison: .04, move: '風扇壞了', note: '被他打中會中毒兩回合，每回合扣 4% HP；可以用「解除異常」的招式清掉' },
});
// 鏡像內戰（第二張地圖）：對面站的是自己人的鏡像。血量、攻擊照本人換算，速度一樣，特長也帶過去：
// 坦克皮厚（普攻減半）、補師幫敵人回血、小燕與黑輪打中扣 SP、阿傑一次打全體（aoe＝對每個人的傷害倍率）。
export const NAME = { kui: '小葵', jie: '阿傑', kevin: 'Kevin', mi: '小米', vivi: 'Vivi', yan: '小燕', heilun: '黑輪', cha: '茶茶', qiang: '阿強', senpai: '學姊', wu: '小蝶', you: '老油條', fairy: '鼠仙女', zong: '棕鼠', hui: '灰鼠', xu: '許許', zhe: '阿哲', an: '小安' };
const MIRROR_TRAIT = { kevin: { armor: .5, note: '跟本人一樣皮厚：普通攻擊只有一半傷害' }, qiang: { armor: .5, note: '跟本人一樣皮厚：普通攻擊只有一半傷害' }, zong: { armor: .6, note: '皮厚：普通攻擊傷害打六折' },
  mi: { heal: 700, note: '跟本人一樣會補血，先解決' }, xu: { heal: 600, note: '跟本人一樣會補血，先解決' }, fairy: { heal: 600, note: '會幫敵人回血，先解決' },
  yan: { drain: 30, note: '打中會扣 30 SP' }, heilun: { drain: 20, note: '打中會扣 20 SP' }, jie: { aoe: .55, note: '跟本人一樣，一次打全體' } };
for (const id of [...ALL, ...PETS]) if (id !== 'vivi') KINDS['m_' + id] = { hero: id, name: '鏡像' + NAME[id], hp: Math.max(.75, Math.min(1.5, STAT[id].hp / 2600)), atk: Math.max(.7, STAT[id].atk / 1150), spd: STAT[id].spd, move: SKILLS[id][0].name, weak: ROLE[id] === '坦' ? ['fire', 'dark'] : ROLE[id] === '補' ? ['dark', 'slash'] : ROLE[id] === '輸出' ? ['ice', 'holy'] : ['blunt', 'fire'], ...MIRROR_TRAIT[id] };
// 氣勢：起始值、放奧義要多少、各種行動加多少
export const MO = { start: 30, max: 100, ult: 40, attack: 14, skill: 14, defend: 16, item: 6, cheer: 35 };
// 戰鬥的種類。boss：這一場的頭目（沒有就是純小兵戰）；guard＝小兵在場時無敵；pot＝每回合第一次被打甩給小兵；ult＝大招傷害的基準；text＝招式名
export const STAGES = {
  intro: { name: '遲到的社畜', sub: '第一天上班', minions: ['ma', 'mb'], minion: { hp: 3400, atk: 330 }, boss: null },
  crowd: { name: '加班大隊', sub: '人越來越多了', minions: ['ma', 'mb', 'mc'], kinds: { mc: 'courier' }, minion: { hp: 4200, atk: 340 }, boss: null },
  holiday: { name: '假日加班場', sub: '說好的補休呢', minions: ['ma', 'mb', 'mc'], kinds: { ma: 'knight', mb: 'smoker', mc: 'intern' }, minion: { hp: 6000, atk: 450 }, boss: null },
  night: { name: '夜班大隊', sub: '燈還亮著', minions: ['ma', 'mb', 'mc'], kinds: { ma: 'knight', mc: 'intern' }, minion: { hp: 5600, atk: 430 }, boss: null },
  // 第三、四站的另外幾種組合（每一輪抽一種，見 MAPS 的 pool）：大媽和阿北第一次登場不同場，阿北不跟重甲兵同場
  crowd_a: { name: '總務櫃檯', sub: '這個我沒經手，你問隔壁看看', minions: ['ma', 'mb', 'mc'], kinds: { mc: 'auntie' }, minion: { hp: 4000, atk: 340 }, boss: null },
  crowd_s: { name: '樓梯間的煙', sub: '這個我不會用啦，你幫我按一下', minions: ['ma', 'mb', 'mc'], kinds: { mc: 'smoker' }, minion: { hp: 4200, atk: 340 }, boss: null },
  night_a: { name: '檔案室夜班', sub: '早就說了，這個不是我負責的', minions: ['ma', 'mb', 'mc'], kinds: { ma: 'knight', mc: 'auntie' }, minion: { hp: 5200, atk: 430 }, boss: null },
  night_s: { name: '頂樓吸菸區', sub: '燈還亮著，煙也還在', minions: ['ma', 'mb', 'mc'], kinds: { ma: 'courier', mb: 'smoker', mc: 'intern' }, minion: { hp: 5600, atk: 430 }, boss: null },
  chief: { name: '甩鍋課長', sub: '這不是我的問題', minions: ['ma', 'mb', 'mc'], kinds: { mc: 'sup_office' }, minion: { hp: 3000, atk: 360 },
    boss: { id: 'chief', name: '甩鍋課長', hp: 47000, spd: 200, spd2: 0, atk: 950, shield: 5, cycle: 4, guard: false, pot: false, wok: 'pass', ult: 900, text: { charge: '蓄力　這鍋你背', atk: '鍋鏟伺候', ult: '奧義　黑鍋壓頂', summon: '召喚　找人背鍋', down: '這……這次真的不是我的問題。' } } },
  // 第六站的另外兩位頭目（每一輪跟甩鍋課長三選一）
  // v0.48 起（使用者 11/22：一般行程、台灣篇、地獄分公司的頭目與菁英整個重新設計，每位一條自己的規則，design/boss2/README.md）：一般行程六位先換。都帶三隻小兵，第三隻是輔助（KINDS 的 sup）。
  // wok:'pass'＝甩鍋課長：蓄力時把鍋掛在我方一人身上，大招只打他；背鍋的人用普通攻擊打課長，鍋就甩回去，大招落空。
  // mimic＝鸚鵡長官：上一個指令打中他的屬性，接下來同屬性只吃一半傷害（一直換屬性打就沒事）。
  // shift＝猴子長官：每回合開始換一組弱點（畫面一定顯示，不用先打中才知道）。
  // credit＝豬腦長官：我方每打倒一隻小兵，他攻擊 ＋20%（最多三層，放完大招歸零），但底氣 −2。
  // ticket＝奧客總經理：每回合開始貼一張客訴單在我方一人身上（第二階段貼兩張，每人最多兩張）；大招對身上每張單多 50% 傷害；被貼的人防禦一次就撕掉。
  // 舊的 echo（附議小兵）、proj（臨時專案）、brag（成果灌水）、pot（甩給小兵）、guard（護衛，只剩鏡像 Vivi 在用）的程式還留著，沒有頭目在用。
  parrot: { name: '鸚鵡長官', sub: '對，我剛剛也是這個意思', minions: ['ma', 'mb', 'mc'], kinds: { ma: 'courier', mc: 'sup_office' }, minion: { hp: 3800, atk: 360 },
    boss: { id: 'parrot', name: '鸚鵡長官', hp: 47000, spd: 220, spd2: 0, atk: 1050, shield: 6, cycle: 4, guard: false, pot: false, mimic: true, ult: 1050, text: { charge: '蓄力　主管說得有道理', atk: '照案敲定', ult: '奧義　全體一致通過', summon: '召喚　找幾個人來附議', down: '我只是轉達，又不是我決定的……' } } },
  // proj＝臨時專案：蓄力時指定一隻小兵（沒有小兵就先叫一隻），放大招時那隻還活著才放得出來，倒了大招就落空
  monkey: { name: '猴子長官', sub: '這個很簡單啊，今天做得完吧？', minions: ['ma', 'mb', 'mc'], kinds: { mc: 'sup_office' }, minion: { hp: 3000, atk: 380 },
    boss: { id: 'monkey', name: '猴子長官', hp: 45000, spd: 270, spd2: 0, atk: 1100, shield: 5, cycle: 4, guard: false, pot: false, shift: true, ult: 1150, text: { charge: '蓄力　我突然有個想法', atk: '順手捅一下', ult: '奧義　今晚就要上線', summon: '召喚　大家先放下手邊工作', down: '不然先改回原本那版好了。' } } },
  // 菁英：沒有護衛也不甩鍋，但是大招會把氣勢扣掉（moDrain），身邊帶一個催稿的、一個會補血的
  audit: { name: '考績魔導士', sub: '請進，把門帶上', minions: ['ma', 'mb', 'mc'], kinds: { ma: 'courier', mb: 'knight', mc: 'sup_office' }, minion: { hp: 4200, atk: 380 },
    boss: { id: 'audit', name: '考績魔導士', hp: 36000, spd: 230, spd2: 0, atk: 900, shield: 6, cycle: 4, guard: false, pot: false, ult: 900, moDrain: 999, text: { charge: '蓄力　年度考核', atk: '紅筆退件', ult: '奧義　考績丙等', summon: '召喚　找人來補件' } } },
  // 第九站的另一位菁英（每一輪跟考績魔導士二選一）。brag＝成果灌水：大招威力＝0.5＋底氣比例（從蓄力開始算最低的那一刻），底氣削得越多越不痛
  pig: { name: '豬腦長官', sub: '方向是我定的，大家只是把它做出來', minions: ['ma', 'mb', 'mc'], kinds: { ma: 'auntie', mb: 'smoker', mc: 'sup_office' }, minion: { hp: 3800, atk: 380 },
    boss: { id: 'pig', name: '豬腦長官', hp: 39000, spd: 190, spd2: 0, atk: 1000, shield: 7, cycle: 4, guard: false, pot: false, credit: true, ult: 1000, text: { charge: '蓄力　這案子我從頭就在帶', atk: '功勞蓋章', ult: '奧義　年度成果發表', summon: '召喚　執行細節請同仁補充', down: '執行有落差，這個要再檢討。' } } },
  // ---- 台灣篇的關卡（base＝沒指定的位置站誰）。三個頭目各有一個新機制：
  // v0.49 起這三位也重新設計了（design/boss2/README.md）。帶三隻小兵，第三隻是輔助「巡攤後勤仔」。
  // plates＝剪黏課長：底氣只有三點，就是三片護甲；每片讓他少受這麼多比例的傷害；打中弱點一個指令敲掉一片（別的方式削不動），三片掉光就理虧，恢復後三片黏回去。
  // tally＝不夜城營運總監：大招倒數從這個數字開始，他每行動一次少一、我方每用一次招式或合體技也少一；輪到他時倒數已經是 0 就直接放大招、倒數重來。沒有蓄力、沒有屬性鎖。
  // tiers＝鐵皮增建處長：血分三層，一下打不穿兩層；頂樓水塔（第三層）每次行動先回 1.5% 血、二樓鐵皮普通攻擊減半、一樓本體蓄力變快攻擊變重；每拆完一層理虧一次。
  // 以下是舊的說明，wok（非 pass）、fee、layers 的程式還留著，沒有頭目在用：
  // wok＝這鍋你背：蓄力時把鍋掛在我方一個人身上，大招只打他（1.7 倍）；那個人在防禦，鍋就彈回去，頭目受重傷並理虧
  // fee＝加收服務費：招牌亮著時我方用招式多扣這麼多 SP；普通攻擊打中他三下招牌就熄，他下一次蓄力再點亮
  // layers＝再加一層就好：他每行動一次加蓋一層（最多三層），被招式打中拆一層；大招威力＝0.7＋0.4×層數
  tw_intro: { name: '巷口騎樓', sub: '颱風天，照常上班', base: 'tw_drone', minions: ['ma', 'mb'], minion: { hp: 3400, atk: 330 }, boss: null },
  tw_rescue1: { name: '燈會值班', sub: '燈還沒掛完，誰都不准走', base: 'tw_drone', minions: ['ma', 'mb'], kinds: { mb: 'tw_courier' }, minion: { hp: 3600, atk: 330 }, boss: null },
  tw_ridge: { name: '屋脊巡邏', sub: '上面的人說，再巡一圈', base: 'tw_drone', minions: ['ma', 'mb', 'mc'], kinds: { ma: 'tw_knight' }, minion: { hp: 4200, atk: 350 }, boss: null },
  tw_stall: { name: '騎樓攤位', sub: '這個不歸我們管', base: 'tw_drone', minions: ['ma', 'mb', 'mc'], kinds: { mc: 'tw_auntie' }, minion: { hp: 4200, atk: 350 }, boss: null },
  tw_plaza: { name: '廟埕夜班', sub: '燈會結束前，都算上班時間', base: 'tw_drone', minions: ['ma', 'mb', 'mc'], kinds: { ma: 'tw_knight', mb: 'tw_courier', mc: 'tw_intern' }, minion: { hp: 5000, atk: 420 }, boss: null },
  tw_pot: { name: '剪黏課長', sub: '這幾片是我親手黏的，敲壞要賠', base: 'tw_drone', minions: ['ma', 'mb', 'mc'], kinds: { mc: 'sup_tw' }, minion: { hp: 2700, atk: 320 },
    boss: { id: 'tw_pot', like: 'chief', name: '剪黏課長', hp: 33000, spd: 200, spd2: 0, atk: 760, shield: 3, cycle: 4, guard: false, pot: false, plates: .1, ult: 800, text: { charge: '蓄力　重新上漆', atk: '黏刀伺候', ult: '奧義　碎瓷齊飛', summon: '召喚　再找兩個來幫忙黏', down: '……掉漆了。' } } },
  tw_queue: { name: '排隊人龍', sub: '號碼牌抽了嗎', base: 'tw_drone', minions: ['ma', 'mb', 'mc'], kinds: { ma: 'tw_courier', mc: 'tw_intern' }, minion: { hp: 5200, atk: 430 }, boss: null },
  tw_alley: { name: '夜市後巷', sub: '借過，後面還有三桶', base: 'tw_drone', minions: ['ma', 'mb', 'mc'], kinds: { ma: 'tw_smoker', mc: 'tw_auntie' }, minion: { hp: 5200, atk: 430 }, boss: null },
  tw_night: { name: '不夜城營運總監', sub: '本店全年無休，同仁也是', base: 'tw_drone', minions: ['ma', 'mb', 'mc'], kinds: { ma: 'tw_courier', mc: 'sup_tw' }, minion: { hp: 3600, atk: 350 },
    boss: { id: 'tw_night', like: 'audit', name: '不夜城營運總監', hp: 40000, spd: 240, spd2: 0, atk: 780, shield: 7, cycle: 4, guard: false, pot: false, tally: 12, ult: 760, text: { charge: '蓄力　招牌全部點亮', atk: '價目牌飛擲', ult: '奧義　全年無休', summon: '召喚　叫下一班來', down: '今天……提早打烊。' } } },
  tw_stairs: { name: '頂樓樓梯間', sub: '電梯停了，用走的', base: 'tw_drone', minions: ['ma', 'mb', 'mc'], kinds: { ma: 'tw_knight', mb: 'tw_smoker', mc: 'tw_intern' }, minion: { hp: 5600, atk: 460 }, boss: null },
  tw_hall: { name: '鐵皮走廊', sub: '這一層是後來加的', base: 'tw_drone', minions: ['ma', 'mb', 'mc'], kinds: { ma: 'tw_knight', mb: 'tw_courier', mc: 'tw_auntie' }, minion: { hp: 5800, atk: 470 }, boss: null },
  tw_roof: { name: '鐵皮增建處長', sub: '再加一層就好，很快', base: 'tw_drone', minions: ['ma', 'mb', 'mc'], kinds: { ma: 'tw_knight', mb: 'tw_smoker', mc: 'sup_tw' }, minion: { hp: 3300, atk: 380 },
    boss: { id: 'tw_roof', like: 'boss', name: '鐵皮增建處長', hp: 64000, spd: 210, spd2: 0, atk: 920, shield: 9, cycle: 4, guard: false, pot: false, tiers: true, ult: 850, text: { charge: '蓄力　再加一層就好', atk: '鋼梁槌', ult: '奧義　整棟壓下來', summon: '召喚　留守的都上來', down: '結構……本來就沒有問題……' } } },
  // ---- 地獄分公司（第三張地圖）。v0.50 起三位也重新設計了（design/boss2/README.md），帶三隻小兵，第三隻是輔助「續命行政員」：
  // gates＝門禁人資長：前兩隻小兵（ma、mb）各鎖住他一個弱點，鎖著的弱點打他不算弱點（沒有加成、也削不動底氣）；打倒那隻就解開。
  // save＝永存檔案室主任：蓄力時存檔（記下當時的血），大招讀檔把血補回存檔值；讀檔前把他打到理虧，檔就壞了。
  // hours＝永續加班總監：每回合開始加班時數 ＋1，攻擊每小時多這個比例（最多 ＋100%）；理虧時時數歸零。
  // 以下是舊的說明，notice、backlog、reassign 的程式還留著，沒有頭目在用：
  // notice＝補件通知：普通攻擊的回合兩次一組，第一次點名 HP 比例最高的人（列管），第二次打那個人 1.6 倍，打完自己上護盾
  // backlog＝舊案回流：開場和每次理虧恢復後，接下來兩次行動開始各回血，而且下一次普通攻擊改成打全體＋中毒
  // reassign＝責任重新分配：血量第一次掉到 70%、35% 時，下一次普通攻擊改成特殊攻擊：前排有兩個人以上身上有護盾 → 只打護盾最多的那個（2.2 倍）；不然打全體（1 倍）
  hell_intro: { name: '地下十九樓', sub: '歡迎報到。門禁顯示：離職流程尚未完成', base: 'hell_clock', minions: ['ma', 'mb'], kinds: { mb: 'hell_runner' }, minion: { hp: 3400, atk: 330 }, boss: null },
  hell_belt: { name: '急件輸送帶', sub: '每一件都是急件，燒也燒不完', base: 'hell_clock', minions: ['ma', 'mb', 'mc'], kinds: { ma: 'hell_guard', mb: 'hell_runner' }, minion: { hp: 4200, atk: 350 }, boss: null },
  hell_water: { name: '續命飲水機', sub: '喝完再撐一下', base: 'hell_clock', minions: ['ma', 'mb'], kinds: { ma: 'hell_intern' }, minion: { hp: 4000, atk: 340 }, boss: null },
  hell_file: { name: '附件缺一份', sub: '少一份就是沒有交', base: 'hell_clock', minions: ['ma', 'mb', 'mc'], kinds: { mc: 'hell_auntie' }, minion: { hp: 4200, atk: 350 }, boss: null },
  hell_gate: { name: '門禁人資長', sub: '離職可以，先證明你有到職', base: 'hell_clock', minions: ['ma', 'mb', 'mc'], kinds: { mb: 'hell_runner', mc: 'sup_hell' }, minion: { hp: 2500, atk: 320 },
    boss: { id: 'hell_gate', like: 'audit', name: '門禁人資長', hp: 34000, spd: 220, spd2: 0, atk: 740, shield: 5, cycle: 4, guard: false, pot: false, gates: true, ult: 720, text: { charge: '蓄力　資格複審', atk: '退件', ult: '奧義　門禁全面管制', summon: '召喚　叫警衛上來', down: '門……怎麼自己開了。' } } },
  hell_loop: { name: '紅單無限迴圈', sub: '簽完這張還有下一張', base: 'hell_clock', minions: ['ma', 'mb', 'mc'], kinds: { ma: 'hell_guard', mb: 'hell_runner', mc: 'hell_intern' }, minion: { hp: 5600, atk: 450 }, boss: null },
  hell_fridge: { name: '便當認領處', sub: '冰箱裡的便當，上面寫的不是你的名字', base: 'hell_clock', minions: ['ma', 'mb', 'mc'], kinds: { ma: 'hell_intern', mc: 'hell_auntie' }, minion: { hp: 5000, atk: 420 }, boss: null },
  hell_sign: { name: '不得代簽', sub: '簽到要本人，代簽的請去重排', base: 'hell_clock', minions: ['ma', 'mb', 'mc'], kinds: { mb: 'hell_auntie', mc: 'hell_smoke' }, minion: { hp: 5000, atk: 420 }, boss: null },
  hell_archive: { name: '永存檔案室主任', sub: '你說做完了？我這邊還查得到', base: 'hell_clock', minions: ['ma', 'mb', 'mc'], kinds: { ma: 'hell_guard', mc: 'sup_hell' }, minion: { hp: 3400, atk: 370 },
    boss: { id: 'hell_archive', like: 'tw_pot', name: '永存檔案室主任', hp: 44000, spd: 190, spd2: 0, atk: 900, shield: 5, cycle: 4, guard: false, pot: false, save: true, ult: 1000, text: { charge: '蓄力　先存個檔', atk: '歸檔重擊', ult: '奧義　全部退回重辦', summon: '召喚　把檔案櫃推出來', down: '這一件……終於可以結案了。' } } },
  hell_last: { name: '最後一件，真的', sub: '這句話你聽過幾次了', base: 'hell_clock', minions: ['ma', 'mb', 'mc'], kinds: { ma: 'hell_guard', mb: 'hell_smoke', mc: 'hell_intern' }, minion: { hp: 6000, atk: 480 }, boss: null },
  hell_vending: { name: '販賣機故障', sub: '螢幕顯示處理中，錢已經投下去了', base: 'hell_clock', minions: ['ma', 'mb', 'mc'], kinds: { ma: 'hell_runner', mc: 'hell_smoke' }, minion: { hp: 5600, atk: 460 }, boss: null },
  hell_director: { name: '永續加班總監', sub: '不是不讓你走，是團隊還需要你', base: 'hell_clock', minions: ['ma', 'mb', 'mc'], kinds: { ma: 'hell_guard', mb: 'hell_auntie', mc: 'sup_hell' }, minion: { hp: 3600, atk: 400 },
    boss: { id: 'hell_director', like: 'boss', name: '永續加班總監', hp: 72000, spd: 205, spd2: 0, atk: 1050, shield: 9, cycle: 4, guard: false, pot: false, hours: .1, ult: 1000, text: { charge: '蓄力　再開一個會', atk: '責任落實', ult: '奧義　全員留下', summon: '召喚　叫下一班上來', down: '……核准。' } } },
  // ---- 鏡像內戰的關卡：hero＝這個頭目長得像誰（畫面拿那個夥伴的圖翻過來用） ----
  m1: { name: '鏡子裡的同事', sub: '那不是我嗎', minions: ['ma', 'mb'], kinds: { ma: 'm_heilun', mb: 'm_cha' }, minion: { hp: 4000, atk: 400 }, boss: null },
  m2: { name: '鏡像加班', sub: '連加班的樣子都一樣', minions: ['ma', 'mb', 'mc'], kinds: { ma: 'm_qiang', mb: 'm_yan', mc: 'm_xu' }, minion: { hp: 4600, atk: 420 }, boss: null },
  m4: { name: '鏡像假日班', sub: '連補休都一起沒了', minions: ['ma', 'mb', 'mc'], kinds: { ma: 'm_kevin', mb: 'm_heilun', mc: 'm_mi' }, minion: { hp: 6000, atk: 480 }, boss: null },
  m3: { name: '鏡像夜班', sub: '對面也還沒下班', minions: ['ma', 'mb', 'mc'], kinds: { ma: 'm_zong', mb: 'm_senpai', mc: 'm_wu' }, minion: { hp: 5600, atk: 470 }, boss: null },
  m_kevin: { name: '鏡像 Kevin', sub: '這個，用 AI 擋就好了', minions: ['ma', 'mb'], kinds: { ma: 'm_you', mb: 'm_mi' }, minion: { hp: 3600, atk: 420 },
    boss: { id: 'm_kevin', hero: 'kevin', name: '鏡像 Kevin', hp: 58000, spd: 150, spd2: 0, atk: 1000, shield: 9, cycle: 4, guard: false, pot: false, ult: 1000, text: { charge: '蓄力　鐵壁展開', atk: '盾擊', ult: '奧義　用 AI 壓過去', summon: '召喚　叫鏡像來擋' } } },
  m_fairy: { name: '鏡像鼠仙女', sub: '午夜之前，都給我趴下', minions: ['ma', 'mb'], kinds: { ma: 'm_zong', mb: 'm_hui' }, minion: { hp: 4400, atk: 450 },
    boss: { id: 'm_fairy', hero: 'fairy', name: '鏡像鼠仙女', hp: 42000, spd: 270, spd2: 0, atk: 1000, shield: 6, cycle: 4, guard: false, pot: false, ult: 1050, moDrain: 40, text: { charge: '蓄力　午夜的鐘聲', atk: '仙女棒敲頭', ult: '奧義　魔法失效', summon: '召喚　老鼠們，上工' } } },
  m_vivi: { name: '鏡像 Vivi', sub: '全員，不准下班', minions: ['ma', 'mb', 'mc', 'md'], kinds: { ma: 'm_jie', mb: 'm_kui', mc: 'random', md: 'random' }, minion: { hp: 4000, atk: 430 },      // 阿傑、小葵之外，每次再隨機來兩位鏡像同事
    boss: { id: 'm_vivi', hero: 'vivi', name: '鏡像 Vivi', hp: 74000, spd: 210, spd2: 0, atk: 1250, shield: 8, cycle: 4, guard: true, pot: false, ult: 1400, text: { charge: '蓄力　皇家敕令', atk: '權杖制裁', ult: '奧義　全員不准下班', summon: '召喚　阿傑、小葵，回來' } } },
  boss: { name: '奧客總經理', sub: '我要找你們主管', minions: ['ma', 'mb', 'mc'], kinds: { mc: 'sup_office' }, minion: { hp: 3800, atk: 400 },
    boss: { id: 'boss', name: '奧客總經理', hp: 64000, spd: 200, spd2: 0, atk: 1100, shield: 8, cycle: 5, guard: false, pot: false, ticket: true, ult: 1100, text: { charge: '蓄力　我要客訴！', atk: '退件重擊', ult: '奧義　客訴總清算', summon: '召喚　加班大隊' } } },
};
// 頭目的弱點；locks＝蓄力時會不會出現「屬性鎖」（已經有自己蓄力機制的頭目不出）
// 最終頭目的第二階段：血掉到一半時花一次行動變身（[台詞, 蓄力週期改成幾次行動一次, 攻擊力倍率]），順便把小兵叫回來
const PHASE2 = { boss: ['叫你們主管出來！', 4, 1.15], hell_director: ['全員留下，沒有人可以走。', 3, 1.12], m_vivi: ['全員，不准下班。', 4, 1] };
// ---- 尾牙篇（第五張地圖，12/10）。三位頭目各一條規則（跟 GPT 討論，design/party/gpt_a.md）：
// toast＝續杯協理：每被普通攻擊打中一次（一個指令算一次）多一杯，每杯讓他下一次出手 ＋toast，最多三杯，出手後清空。所以普攻留給小兵，用招式打他。
// spot＝安可才藝副總：蓄力時站在追光燈下，普攻、招式、奧義全部閃過（鎖也拆不了）；我方有人換人（接棒），或用攻擊道具打中他，追光燈就被搶走。
// bonus＝加碼董事長：蓄力時送我方這麼多氣勢；大招出手那一刻我方氣勢還有 BONUS_MO 以上，大招加倍。所以要在大招前把氣勢花掉（放奧義）。
export const BONUS_MO = 40, BONUS_K = 1.6, TOAST_MAX = 3, toastK = s => s.L && s.L.toast ? 1 + s.L.toast * (s.toast || 0) : 1;
Object.assign(STAGES, {
  party_intro: { name: '簽到處', sub: '名牌貼好，笑容準備', base: 'party_crowd', minions: ['ma', 'mb'], minion: { hp: 3400, atk: 330 }, boss: null },
  party_lottery: { name: '摸彩券只能本人領', sub: '代領的請回去重排', base: 'party_crowd', minions: ['ma', 'mb', 'mc'], kinds: { mc: 'party_ticket' }, minion: { hp: 4200, atk: 350 }, boss: null },
  party_bike: { name: '頭獎機車旁', sub: '機車旁邊不要站人', base: 'party_crowd', minions: ['ma', 'mb'], kinds: { ma: 'party_guard' }, minion: { hp: 4000, atk: 340 }, boss: null },
  party_carts: { name: '冷盤推車陣', sub: '借過，後面還有三桌', base: 'party_crowd', minions: ['ma', 'mb', 'mc'], kinds: { ma: 'party_cart', mc: 'party_senior' }, minion: { hp: 4200, atk: 350 }, boss: null },
  party_toast: { name: '續杯協理', sub: '今天不談公事，先談酒量', base: 'party_crowd', minions: ['ma', 'mb', 'mc'], kinds: { ma: 'party_senior', mb: 'party_cart', mc: 'sup_party' }, minion: { hp: 2800, atk: 330 },
    boss: { id: 'party_toast', like: 'chief', name: '續杯協理', hp: 36000, spd: 200, spd2: 0, atk: 800, shield: 5, cycle: 4, guard: false, pot: false, toast: .2, ult: 820, text: { charge: '蓄力　杯子排成一列', atk: '乾啦', ult: '奧義　整桌乾啦', summon: '召喚　再叫一桌來敬', down: '這杯……算公傷嗎？' } } },
  party_stage: { name: '誰把同事拱上去了', sub: '掌聲鼓勵，不准下來', base: 'party_crowd', minions: ['ma', 'mb', 'mc'], kinds: { mb: 'party_photo', mc: 'party_senior' }, minion: { hp: 5000, atk: 420 }, boss: null },
  party_encore: { name: '安可才藝副總', sub: '沒人自願？那我點名囉', base: 'party_crowd', minions: ['ma', 'mb', 'mc'], kinds: { mb: 'party_photo', mc: 'sup_party' }, minion: { hp: 3600, atk: 360 },
    boss: { id: 'party_encore', like: 'audit', name: '安可才藝副總', hp: 42000, spd: 230, spd2: 0, atk: 820, shield: 7, cycle: 4, guard: false, pot: false, spot: true, ult: 800, text: { charge: '蓄力　追光燈打過來', atk: '麥克風甩擊', ult: '奧義　安可到你會', summon: '召喚　下一組準備', down: '原來換人……真的比較好看。' } } },
  party_line: { name: '合照封鎖線', sub: '攝影師說，再自然一點', base: 'party_crowd', minions: ['ma', 'mb', 'mc'], kinds: { ma: 'party_photo', mb: 'party_guard', mc: 'party_ticket' }, minion: { hp: 5600, atk: 460 }, boss: null },
  party_chairman: { name: '加碼董事長', sub: '今天不談業績，獎項照業績', base: 'party_crowd', minions: ['ma', 'mb', 'mc'], kinds: { ma: 'party_ticket', mb: 'party_guard', mc: 'sup_party' }, minion: { hp: 3500, atk: 390 },
    boss: { id: 'party_chairman', like: 'boss', name: '加碼董事長', hp: 68000, spd: 205, spd2: 0, atk: 980, shield: 9, cycle: 4, guard: false, pot: false, bonus: 20, ult: 900, text: { charge: '蓄力　我再加碼一點', atk: '摸彩籤橫掃', ult: '奧義　最後再加碼一點', summon: '召喚　工作人員都上來', down: '明年的預算……明年再說。' } } },
});
const BOSS_WEAK = { party_toast: ['ice', 'slash'], party_encore: ['blunt', 'dark'], party_chairman: ['fire', 'holy'], boss: ['holy', 'slash'], chief: ['fire', 'blunt'], audit: ['slash', 'fire'], parrot: ['ice', 'slash'], monkey: ['fire', 'holy'], pig: ['slash', 'dark'], tw_pot: ['blunt', 'ice'], tw_night: ['dark', 'ice'], tw_roof: ['fire', 'blunt'], hell_gate: ['blunt', 'holy'], hell_archive: ['fire', 'ice'], hell_director: ['slash', 'dark'], m_kevin: ['fire', 'dark'], m_fairy: ['slash', 'fire'], m_vivi: ['dark', 'blunt'] };
const FIRM = ['chief', 'parrot', 'monkey', 'audit', 'pig', 'boss', 'tw_night', 'tw_roof', 'hell_gate', 'hell_archive', 'hell_director', 'party_toast', 'party_encore', 'party_chairman'];      // 重新設計過的頭目（v0.48 先一般行程六位）：拿掉了小兵護衛，改成底氣要打中弱點才削得動，不然四個人輪流普攻就能讓他一直理虧、完全不出手
for (const st of Object.values(STAGES)) if (st.boss) { st.boss.weak = BOSS_WEAK[st.boss.id] || []; st.boss.firm = FIRM.includes(st.boss.id); st.boss.locks = !(st.boss.proj || st.boss.wok || st.boss.brag || st.boss.layers || st.boss.tally || st.boss.gates || st.boss.save); if (PHASE2[st.boss.id]) st.boss.p2 = PHASE2[st.boss.id]; }
// 肉鴿路線（行程表）：一層一站，有兩個選項的那一層要選一邊走。
// type：battle 戰鬥（打贏三選一強化）、rest 茶水間、gift 福委會（直接三選一）、recruit 招募（三個人選一個）、event 事件（EVENTS 抽一個，選一個選項）。rescue＝打贏救出一個夥伴。bonus＝打贏多拿的道具。
// 兩張地圖：office＝一般行程（討伐奧客總經理）；mirror＝鏡像內戰（很難，對面是自己人的鏡像，最後是鏡像 Vivi 帶著阿傑、小葵）。
// 兩張的站數與岔路形狀一樣（畫面上鏡像地圖是把藍圖左右翻過來），招募、事件、休息都照舊。MAP＝現在這一輪用的那一張（newRun／loadRun 會切）
export const MAPS = { office: [
  [{ type: 'battle', stage: 'intro', tag: '戰鬥', icon: 'battle' }],
  [{ type: 'recruit', name: '新人報到', tag: '招募', icon: 'recruit', sub: '三位同事選一位同行' }],
  [{ type: 'battle', stage: 'crowd', pool: ['crowd', 'crowd_a', 'crowd_s'], tag: '戰鬥', icon: 'battle' }],
  [{ type: 'rest', name: '茶水間', tag: '休息', icon: 'rest', sub: 'HP 回復一半　SP 補滿' }, { type: 'battle', stage: 'night', pool: ['night', 'night_a', 'night_s'], tag: '救援', icon: 'rescue', rescue: true, sub: '打贏救出一位夥伴' }],
  [{ type: 'event', name: '走廊轉角', tag: '事件', icon: 'event', sub: '不知道會遇到什麼' }, { type: 'recruit', name: '人力銀行', tag: '招募', icon: 'recruit', sub: '三位同事選一位同行' }],
  [{ type: 'battle', stage: 'chief', pool: ['chief', 'parrot', 'monkey'], tag: '頭目', icon: 'chief' }],
  [{ type: 'gift', name: '福委會', tag: '福利', icon: 'gift', sub: '直接三選一強化' }, { type: 'recruit', name: '獵頭公司', tag: '招募', icon: 'hunt', sub: '三位同事選一位同行' }, { type: 'shop', name: '報帳處', tag: '採買', icon: 'shop', sub: '道具半價、稀有道具、強化、特訓' }],
  [{ type: 'event', name: '樓梯間', tag: '事件', icon: 'event', sub: '不知道會遇到什麼' }, { type: 'battle', stage: 'holiday', tag: '救援', icon: 'rescue', rescue: true, sub: '打贏救出一位夥伴' }],
  [{ type: 'rest', name: '茶水間', tag: '休息', icon: 'rest', sub: 'HP 回復一半　SP 補滿' }, { type: 'battle', stage: 'audit', pool: ['audit', 'pig'], tag: '菁英', icon: 'elite', bonus: { tea: 1, coffee: 1, bento: 1 }, sub: '打贏多拿奶茶、咖啡、便當各一' }],
  [{ type: 'battle', stage: 'boss', tag: '魔王', icon: 'boss' }],
],
  mirror: [
  [{ type: 'battle', stage: 'm1', tag: '戰鬥', icon: 'battle' }],
  [{ type: 'recruit', name: '新人報到', tag: '招募', icon: 'recruit', sub: '三位同事選一位同行' }],
  [{ type: 'battle', stage: 'm2', tag: '戰鬥', icon: 'battle' }],
  [{ type: 'rest', name: '茶水間', tag: '休息', icon: 'rest', sub: 'HP 回復一半　SP 補滿' }, { type: 'battle', stage: 'm3', tag: '救援', icon: 'rescue', rescue: true, sub: '打贏救出一位夥伴' }],
  [{ type: 'event', name: '走廊轉角', tag: '事件', icon: 'event', sub: '不知道會遇到什麼' }, { type: 'recruit', name: '人力銀行', tag: '招募', icon: 'recruit', sub: '三位同事選一位同行' }],
  [{ type: 'battle', stage: 'm_kevin', tag: '頭目', icon: 'chief' }],
  [{ type: 'gift', name: '福委會', tag: '福利', icon: 'gift', sub: '直接三選一強化' }, { type: 'recruit', name: '獵頭公司', tag: '招募', icon: 'hunt', sub: '三位同事選一位同行' }, { type: 'shop', name: '報帳處', tag: '採買', icon: 'shop', sub: '道具半價、稀有道具、強化、特訓' }],
  [{ type: 'event', name: '樓梯間', tag: '事件', icon: 'event', sub: '不知道會遇到什麼' }, { type: 'battle', stage: 'm4', tag: '救援', icon: 'rescue', rescue: true, sub: '打贏救出一位夥伴' }],
  [{ type: 'rest', name: '茶水間', tag: '休息', icon: 'rest', sub: 'HP 回復一半　SP 補滿' }, { type: 'battle', stage: 'm_fairy', tag: '菁英', icon: 'elite', bonus: { tea: 1, coffee: 1, bento: 1 }, sub: '打贏多拿奶茶、咖啡、便當各一' }],
  [{ type: 'battle', stage: 'm_vivi', tag: '魔王', icon: 'boss' }],
] };
// 台灣篇：十二站、三條支線（上、中、下）。to＝從這一站可以走到下一層的哪幾站（沒寫就是都可以）；相鄰的路才換得過去
const LANE = [[0, 1], [0, 1, 2], [1, 2]], B = (stage, tag = '戰鬥', icon = 'battle', more = {}) => ({ type: 'battle', stage, tag, icon, ...more }), RESCUE = { rescue: true, sub: '打贏救出一位夥伴' };
const N = (type, name, tag, icon, sub) => ({ type, name, tag, icon, sub }), REST = name => N('rest', name, '休息', 'rest', 'HP 回復一半　SP 補滿'), GIFT = name => N('gift', name, '福利', 'gift', '直接三選一強化'), EVT = name => N('event', name, '事件', 'event', '不知道會遇到什麼'), REC = (name, icon = 'recruit') => N('recruit', name, '招募', icon, '三位同事選一位同行');
const lanes = fl => fl.map((nd, i) => ({ ...nd, to: LANE[i] })), SHOPN = name => N('shop', name, '採買', 'shop', '道具半價、稀有道具、強化、特訓');
MAPS.taiwan = [
  [B('tw_intro')],
  lanes([REC('里民活動中心'), B('tw_rescue1', '救援', 'rescue', RESCUE), REC('巷口早餐店', 'hunt')]),
  lanes([B('tw_ridge'), EVT('騎樓轉角'), B('tw_stall')]),
  [REST('廟口茶攤'), B('tw_plaza', '救援', 'rescue', RESCUE), GIFT('里長辦公室')],
  [B('tw_pot', '頭目', 'chief')],
  lanes([REC('獵頭攤車', 'hunt'), EVT('夜市入口'), REST('豆花攤')]),
  lanes([B('tw_queue'), B('tw_night', '菁英', 'elite', { bonus: { tea: 1, coffee: 1, bento: 1 }, sub: '打贏多拿奶茶、咖啡、便當各一' }), B('tw_alley')]),
  [GIFT('福委會攤位'), REST('剉冰店'), SHOPN('夜市雜貨攤')],
  [EVT('天橋')],
  lanes([B('tw_stairs', '救援', 'rescue', RESCUE), REST('頂樓水塔'), GIFT('頂樓菜園')]),
  [B('tw_hall'), EVT('曬衣場'), REC('頂樓鄰居')],
  [B('tw_roof', '魔王', 'boss')],
];
// 地獄分公司：十三站。三次岔路各有三條支線（紅單線偏戰鬥、補給線偏補品、簽核線偏情報與特訓），選了一條要走完兩站才會合
// 新的站：supply 補給（直接拿道具 give）、train 免費特訓（挑一個招式升級成＋）
const SUP = (name, give, sub) => ({ type: 'supply', name, tag: '補給', icon: 'shop', give, sub }), TRAIN = name => ({ type: 'train', name, tag: '特訓', icon: 'up_learn', sub: '免費把一個招式升級成＋' }), own = fl => fl.map((nd, i) => ({ ...nd, to: [i] }));
MAPS.hell = [
  [B('hell_intro')],
  [REC('地下報到處')],
  own([B('hell_belt'), B('hell_water', '救援', 'rescue', RESCUE), EVT('新人教育')]),
  [GIFT('沒收物品櫃'), SUP('員工餐', { tea: 2 }, '珍珠奶茶 ＋2'), B('hell_file')],
  [B('hell_gate', '頭目', 'chief')],
  [REST('午休室'), REC('地下獵頭分行', 'hunt'), SHOPN('地下福利社')],
  own([B('hell_loop', '菁英', 'elite', { bonus: { tea: 1, coffee: 1, bento: 1 }, sub: '打贏多拿奶茶、咖啡、便當各一' }), B('hell_fridge', '救援', 'rescue', RESCUE), B('hell_sign')]),
  [EVT('加班同意書'), SUP('福委會預算', { bento: 1, coffee: 1 }, '雞排便當 ＋1　黑咖啡 ＋1'), TRAIN('職能小教室')],
  [B('hell_archive', '頭目', 'chief')],
  [REST('茶水間'), REC('地下人力仲介')],
  own([B('hell_last', '菁英', 'elite', { bonus: { tea: 1, coffee: 1, bento: 1 }, sub: '打贏多拿奶茶、咖啡、便當各一' }), B('hell_vending'), EVT('離職面談')]),
  [GIFT('離職紀念品'), SUP('最後一杯', { tea: 1, coffee: 1, bento: 1 }, '奶茶、咖啡、便當各 ＋1'), TRAIN('最後交接')],
  [B('hell_director', '魔王', 'boss')],
];
export const supply = (run, nd) => { for (const k in nd.give || {}) run.items[k] += nd.give[k]; };
// 頭目連戰（12/10 使用者要更多內容）：12 站、5 場頭目戰，其中三場可以選對手；沒有一般戰鬥、沒有事件。開局連招兩位同事、領一次福利，之後每打完一場頭目有一站可以休息、採買或招募。
// 頭目從三張地圖借來（一般行程、台灣篇、地獄分公司），每場照樣給頭目級獎勵（保證一個核心）。RUSH_K＝這條路線敵人血與攻擊的倍率（照第幾站）：前面沒幾個強化要放水，後面核心多了要加壓
// 尾牙篇：13 站三段（簽到處與摸彩區 → 宴會廳辦桌 → 舞台與後台）。三場關鍵戰各有兩個入口，打的是同一位，差在入場前的準備（pre：hp＝全員回復這個比例的 HP、sp＝回復這個比例的 SP、mo＝這一場開場氣勢多這麼多）
const GATE = (stage, tag, icon, name, sub, pre) => ({ type: 'battle', stage, tag, icon, name, sub, pre });
MAPS.party = [
  [{ type: 'battle', stage: 'party_intro', tag: '戰鬥', icon: 'battle' }],
  [N('recruit', '落單的跨部門同事', '招募', 'recruit', '三位同事選一位同行')],
  [{ type: 'battle', stage: 'party_lottery', tag: '戰鬥', icon: 'battle' }, N('event', '摸彩區', '事件', 'event', '不知道會遇到什麼')],
  [{ type: 'battle', stage: 'party_bike', tag: '救援', icon: 'rescue', rescue: true, sub: '打贏救出被抓去顧獎品的同事' }, N('shop', '臨時採購桌', '採買', 'shop', '道具半價、稀有道具、強化、特訓')],
  [N('rest', '洗手間', '休息', 'rest', 'HP 回復一半　SP 補滿'), { type: 'battle', stage: 'party_carts', tag: '戰鬥', icon: 'battle' }],
  [GATE('party_toast', '頭目', 'chief', '續杯協理・先墊胃', '入場前全員 HP 回復 15%', { hp: .15 }), GATE('party_toast', '頭目', 'chief', '續杯協理・先喝茶', '入場前全員 SP 回復三成', { sp: .3 })],
  [N('gift', '保留的好菜', '福利', 'gift', '直接三選一強化'), N('event', '主桌旁邊', '事件', 'event', '不知道會遇到什麼')],
  [{ type: 'battle', stage: 'party_stage', tag: '救援', icon: 'rescue', rescue: true, sub: '打贏救回被推上台的同事' }, N('recruit', '逃離表演名單的同事', '招募', 'hunt', '三位同事選一位同行')],
  [N('shop', '桌邊補給推車', '採買', 'shop', '道具半價、稀有道具、強化、特訓'), N('rest', '側廳沙發', '休息', 'rest', 'HP 回復一半　SP 補滿')],
  [GATE('party_encore', '菁英', 'elite', '安可才藝副總・幕後暖身', '入場前全員 SP 回復三成', { sp: .3 }), GATE('party_encore', '菁英', 'elite', '安可才藝副總・深呼吸', '入場前全員 HP 回復 15%', { hp: .15 })],
  [{ type: 'battle', stage: 'party_line', tag: '戰鬥', icon: 'battle' }, N('event', '後台', '事件', 'event', '不知道會遇到什麼')],
  [N('rest', '布幕後面', '休息', 'rest', 'HP 回復一半　SP 補滿'), N('gift', '壓軸慰勞', '福利', 'gift', '直接三選一強化')],
  [GATE('party_chairman', '魔王', 'boss', '加碼董事長・掌聲進場', '這一場開場氣勢 ＋10', { mo: 10 }), GATE('party_chairman', '魔王', 'boss', '加碼董事長・吃飽進場', '入場前全員 HP 回復兩成', { hp: .2 })],
];
const BOSSN = (stage, pool, sub) => ({ type: 'battle', stage, ...(pool ? { pool } : {}), tag: '頭目', icon: 'chief', sub });
MAPS.rush = [
  [N('recruit', '人力仲介', '招募', 'recruit', '三位同事選一位同行')],
  [N('recruit', '隔壁部門借人', '招募', 'hunt', '三位同事選一位同行')],
  [N('gift', '賽前福委會', '福利', 'gift', '直接三選一強化')],
  [BOSSN('chief', ['chief', 'parrot', 'monkey'], '第一戰：辦公室的主管')],
  [N('recruit', '板凳區', '招募', 'recruit', '三位同事選一位同行'), N('shop', '場邊報帳處', '採買', 'shop', '道具半價、稀有道具、強化、特訓')],
  [BOSSN('tw_pot', null, '第二戰：廟埕的剪黏課長'), BOSSN('hell_gate', null, '第二戰：地下的門禁人資長')],
  [N('rest', '休息室', '休息', 'rest', 'HP 回復一半　SP 補滿'), N('gift', '中場福委會', '福利', 'gift', '直接三選一強化')],
  [BOSSN('audit', ['audit', 'pig'], '第三戰：考績或搶功'), BOSSN('tw_night', null, '第三戰：不夜城營運總監')],
  [N('recruit', '替補席', '招募', 'recruit', '三位同事選一位同行'), N('shop', '場邊報帳處', '採買', 'shop', '道具半價、稀有道具、強化、特訓'), N('rest', '休息室', '休息', 'rest', 'HP 回復一半　SP 補滿')],
  [BOSSN('hell_archive', null, '第四戰：永存檔案室主任'), BOSSN('tw_roof', null, '第四戰：鐵皮增建處長')],
  [N('rest', '休息室', '休息', 'rest', 'HP 回復一半　SP 補滿'), N('gift', '決賽前福委會', '福利', 'gift', '直接三選一強化')],
  [{ type: 'battle', stage: 'boss', pool: ['boss', 'hell_director'], tag: '魔王', icon: 'boss', sub: '決賽：奧客總經理或永續加班總監' }],
];
export const RUSH_K = [1, 1, 1, .8, 1, .9, 1, .92, 1, .92, 1, 1], rushK = run => run && run.map === 'rush' ? RUSH_K[run.floor] || 1 : 1;
export let MAP = MAPS.office;
export const useMap = key => { MAP = MAPS[key] || MAPS.office; return MAP; };
// 有 pool 的站每一輪抽一種敵人組合（記在 run.alt[原本的 stage]）；stageOf＝這一輪這一站實際打哪一場。舊存檔沒有 alt，就打原本那一場
export const stageOf = (run, nd) => (nd && run && run.alt && run.alt[nd.stage]) || (nd && nd.stage);
export const nodeName = (nd, run) => nd.name || STAGES[stageOf(run, nd)].name;
// 過關強化（三選一）
export const UPGRADES = {
  raise: { name: '加薪', desc: '全員攻擊力 ＋15%' }, leave: { name: '特休', desc: '全員 HP 上限 ＋20%，並補滿' }, chair: { name: '人體工學椅', desc: '受到的傷害 －15%' },
  drinks: { name: '手搖飲團購', desc: '珍珠奶茶 ＋2' }, coffee: { name: '新咖啡機', desc: '黑咖啡 ＋2，全員 SP 補滿' }, morale: { name: '士氣大振', desc: '每場戰鬥開始時氣勢 ＋30' }, bento: { name: '加菜金', desc: '雞排便當 ＋1' },
  learn: { name: '在職進修', desc: '主角學會一個還不會的招式，自己挑' },
  // 流派強化：跟夥伴的招式互動。need＝隊上有其中一個人才會出現；once＝只能拿一次
  ember: { name: '火上加油', desc: '灼燒傷害 ＋60%，多燒一回合', need: ['jie'], once: true },
  bounty: { name: '業績獎金', desc: '被標記的敵人倒下時，全員 SP ＋25', need: ['heilun'], once: true },
  riposte: { name: '以牙還牙', desc: '反擊的傷害 ＋80%', need: ['kui', 'qiang'], once: true },
  dossier: { name: '存證信函', desc: '每場戰鬥開始就有 2 層證據', need: ['senpai'], once: true },
  crunch: { name: '責任制', desc: '每場戰鬥開始就有 2 層加班', need: ['hui'], once: true },
  tempo: { name: '準時開會', desc: '每回合開始時氣勢 ＋8', once: true },
  weakpoint: { name: '抓語病', desc: '頭目理虧時受到的傷害，從 1.5 倍變成 2 倍', once: true },
  firstaid: { name: '急救箱', desc: '每場戰鬥第一次有人要倒下時，改成保留三成 HP', once: true },
  // 辦公小物（v0.17）：每個只能拿一次；有些是雙面的，有好處也有代價。圖示 art/map/icons/up_<代號>.png
  redpen: { name: '主管紅筆', desc: '招式和合體技傷害 ＋20%，但 SP 消耗 ＋20%', once: true }, cutter: { name: '裁紙刀', desc: '普通攻擊傷害 ＋25%', once: true }, thermos: { name: '保溫怒氣瓶', desc: '奧義的傷害 ＋25%', once: true },
  partition: { name: '桌上隔板', desc: '每回合開始，前排全員獲得 150 護盾', once: true }, blanket: { name: '午睡重力毯', desc: '全員 HP 上限 ＋20% 並補滿，但速度 －10%', once: true }, cheatsheet: { name: '急救小抄', desc: '防禦時順便回復 8% HP', once: true },
  mug: { name: '超大馬克杯', desc: '普通攻擊回的 SP 加倍，但黑咖啡 －1', once: true }, snackdrawer: { name: '抽屜零食庫', desc: '每場戰鬥開始，全員回復 10% HP', once: true }, fridge: { name: '公用冰箱', desc: '奶茶、咖啡、便當各 ＋1，但受到的傷害 ＋5%', once: true },
  applause: { name: '掌聲按鈕', desc: '打中弱點增加的氣勢從 6 變成 10', once: true }, countdown: { name: '倒數桌曆', desc: '頭目一蓄力，氣勢 ＋15', once: true }, bell: { name: '散會鈴', desc: '放奧義只要 35 氣勢', once: true },
  tabs: { name: '六色索引貼', desc: '打中弱點的傷害從 1.3 倍變成 1.5 倍', once: true }, carbon: { name: '三聯複寫紙', desc: '合體技的 SP 消耗 －30%', once: true }, notebook: { name: '會議紀錄本', desc: '每場戰鬥開始，頭目底氣先減 2 點', once: true },
};
// 11/24 系統改版（使用者：三選一太不誘人；跟 GPT 討論 design/revamp/）：稀有度 tier 1 普通、2 進階、3 核心（會改變打法的規則型）。
// old＝不再出現在獎勵與商店（舊存檔拿過的照樣有效，程式不刪）。全部強化都只拿一次。
Object.assign(UPGRADES, {
  cosign: { name: '交叉會簽', desc: '同一回合兩位同事都打中同一個敵人的弱點：多削 1 底氣，氣勢 ＋6（每回合一次）', core: true },
  shift: { name: '輪班表', desc: '每回合第一次換人：換上來的人獲得 600 護盾，SP ＋35', core: true, roster: 5 },
  rota: { name: '公假輪休', desc: '每回合前兩次防禦：HP 比例最低的前排回復 6% HP，SP ＋12（同一人每回合一次）', core: true },
  express: { name: '急件快遞', desc: '每場戰鬥使用第一件道具不耗行動，用完還能再下指令', core: true },
  recycle: { name: '回收分類', desc: '每回合使用第一件道具：給同伴補血、補 SP、加護盾或再生，目標再獲得 400 護盾；攻擊道具打中的敵人標記兩回合', core: true },
  relay: { name: '茶水間接力', desc: '每回合第一次普攻後，SP 比例最低的另一位前排 SP ＋18，氣勢 ＋3', core: true },
  seal: { name: '議程封存', desc: '頭目理虧後，全隊接下來第一招傷害 ＋25%、SP 消耗減半（只限一招，可留到下回合結束）', core: true },
  notes: { name: '小組共筆', desc: '每回合第一次普攻會標記目標一回合；當回合第一招打中被標記的頭目，多削 1 底氣（跟交叉會簽合計每回合最多多削 1）', core: true },
  nap: { name: '午休守門員', desc: '每回合第一個防禦的人：獲得 500 護盾、吸引攻擊；他下一次普攻多打 900', core: true },
  drill: { name: '火災演習', desc: '每回合第一次讓敵人灼燒：所有灼燒中的敵人各受 800 火屬性傷害', core: true, burn: true } });
// 第二批（12/10，design/content2/C_relics.md）：四個進階、四個核心，補現有強化沒照顧到的打法（中毒、低 HP、後排應援、候補區；護盾反彈、延後與暈眩、奧義連發、合體技）。ic＝先借哪個現有強化的圖
Object.assign(UPGRADES, {
  lunchbox: { name: '隔夜便當', desc: '中毒傷害 ＋60%，多毒一回合', poison: true, ic: 'bento' },
  allnighter: { name: '截止前一晚', desc: 'HP 不到一半的人，傷害 ＋30%（道具不算）', ic: 'countdown' },
  megaphone: { name: '加油棒', desc: '後排每次應援：HP 比例最低的前排回復 15% HP，氣勢多 ＋5', need: ['vivi', 'fairy', 'wu', 'cha'], ic: 'morale' },
  sofa: { name: '會客室沙發', desc: '候補區的同事每回合回復一半的 HP 與 SP（原本三分之一）', roster: 5, ic: 'blanket' },
  bumper: { name: '防撞條', desc: '每回合第一次有人用護盾擋下攻擊：擋掉多少，就回敬對方 1.5 倍（最多 1800）；附泡棉膠帶 ×1', core: true, ic: 'riposte' },
  table: { name: '擱置再議', desc: '每回合第一次延後或打暈敵人：到回合結束前，打他都算打中弱點；附號碼牌 ×1', core: true, need: ['yan', 'an', 'fairy', 'kevin'], ic: 'tempo' },
  merge: { name: '併案處理', desc: '放完奧義，下一位行動的同伴接著放奧義只要一半氣勢（每回合一次）', core: true, ic: 'thermos' },
  cc: { name: '副本抄送', desc: '每回合第一次合體技：搭檔不會用掉這回合的行動，照樣可以再出手', core: true, pair: true, ic: 'carbon' } });
{ const T = { lunchbox: 2, allnighter: 2, megaphone: 2, sofa: 2, raise: 1, leave: 1, chair: 1, cutter: 1, partition: 1, cheatsheet: 1, coffee: 2, firstaid: 2, applause: 2, bell: 2, weakpoint: 2, tabs: 2, carbon: 2, notebook: 2, redpen: 2, ember: 2, bounty: 2, dossier: 2, crunch: 2 };
  for (const k in UPGRADES) { const U = UPGRADES[k]; U.tier = U.core ? 3 : T[k] || 0; if (!U.tier) U.old = true; else U.once = true; }
  UPGRADES.coffee.desc = '每場戰鬥開始，前排全員 SP ＋40；拿到時全員 SP ＋80';
  UPGRADES.express.desc += '；附訂書機 ×1'; UPGRADES.recycle.desc += '；附泡棉膠帶 ×1'; UPGRADES.drill.desc += '；附暖暖包 ×1'; UPGRADES.crunch.need = ['fairy']; UPGRADES.bounty.need = ['heilun', 'senpai', 'wu']; }
export const TIER_NAME_UP = ['', '普通', '進階', '核心'];
// 強化的標籤（結案報告的「打法」、選卡時顯示）
export const UP_TAG = { raise: '火力', ember: '火力', riposte: '火力', weakpoint: '火力', redpen: '火力', cutter: '火力', thermos: '火力', leave: '耐久', chair: '耐久', firstaid: '耐久', partition: '耐久', blanket: '耐久', cheatsheet: '耐久',
  drinks: '補給', coffee: '補給', bento: '補給', mug: '補給', snackdrawer: '補給', fridge: '補給', morale: '氣勢', tempo: '氣勢', applause: '氣勢', countdown: '氣勢', bell: '氣勢', learn: '技巧', bounty: '技巧', dossier: '技巧', crunch: '技巧', tabs: '技巧', carbon: '技巧', notebook: '技巧',
  cosign: '技巧', shift: '耐久', rota: '耐久', express: '補給', recycle: '補給', relay: '氣勢', seal: '火力', notes: '技巧', nap: '耐久', drill: '火力',
  lunchbox: '技巧', allnighter: '火力', megaphone: '氣勢', sofa: '耐久', bumper: '耐久', table: '技巧', merge: '氣勢', cc: '火力' };
const BASE = JSON.parse(JSON.stringify(STAT));
// 事件站：到那一層時抽一個（prepare 抽好記在 run.events[樓層]，重開遊戲還是同一個）。每個選項把代價與好處寫在 lines 給玩家看；
// ok(run)＝現在選不選得了（沒寫就是一定可以）；go(run) 真的套用，回傳一句結果。kind 給模擬用：heal 補血、buff 永久加成、item 拿道具。
const crew = run => run.roster.filter(id => id !== 'vivi');
const hpAll = (run, k) => { for (const id of crew(run)) run.hp[id] = Math.max(1, Math.min(STAT[id].hp, run.hp[id] + Math.round(STAT[id].hp * k))); };
const spAll = (run, k) => { for (const id of run.roster) run.sp[id] = Math.max(0, Math.min(STAT[id].sp, run.sp[id] + Math.round(STAT[id].sp * k))); };
// 事件用的積木：隨機拿一個小物、隨機丟一個小物（只丟「旗標型」的，丟了不用回算數值）、隨機升級一個招式、下一場戰鬥的加成（run.next）
const LOSABLE = ['redpen', 'cutter', 'thermos', 'partition', 'cheatsheet', 'applause', 'countdown', 'bell', 'tabs', 'carbon', 'notebook', 'snackdrawer', 'tempo', 'weakpoint', 'firstaid', 'ember', 'bounty', 'riposte', 'dossier', 'crunch', 'lunchbox', 'allnighter', 'megaphone', 'sofa'];
export const upOk = (run, k) => { const U = UPGRADES[k]; return !!U && !U.old && !run.picks.includes(k) && !(U.need && !U.need.some(id => run.roster.includes(id))) && !(U.roster && run.roster.filter(h => h !== 'vivi').length < U.roster) && !(U.burn && !run.roster.some(h => h === 'jie' || h === 'zhe') && !(run.items.warmer > 0)) && !(U.poison && !run.roster.some(h => h === 'heilun' || h === 'you') && !(run.items.toner > 0)) && !(U.pair && !UNITES.some(u => u.who.every(h => run.roster.includes(h)))); };      // 火災演習：要有灼燒來源（阿傑、阿哲或暖暖包）；隔夜便當：要有中毒來源（黑輪、老油條或碳粉匣）；副本抄送：名冊裡要湊得出一組合體技
export function randomRelic(run) { const pool = Object.keys(UPGRADES).filter(k => upOk(run, k)); if (!pool.length) return null; const k = pool[Math.floor(run.rand() * pool.length)]; applyUpgrade(run, k); return k; }
export function loseRelic(run) { const mine = run.picks.filter(k => LOSABLE.includes(k)); if (!mine.length) return null; const k = mine[Math.floor(run.rand() * mine.length)]; run.picks.splice(run.picks.indexOf(k), 1); return k; }
export function randomTrain(run) { const tr = offerTrain(run); if (!tr.length) return null; applyTrain(run, tr[0][0], tr[0][1]); return tr[0]; }
const nextUp = (run, o) => { run.next = { foeHp: 1, ward: 0, ...(run.next || {}), ...o }; };
export const EVENTS = {
  lift: { name: '電梯故障', text: '電梯卡在兩層樓中間，門上貼著「維修中，預計完成時間：未定」。', opts: [
    { label: '爬樓梯', icon: 'bo_atk', kind: 'buff', lines: ['全員 HP －15%', '全員攻擊力 ＋8%'], go: run => { hpAll(run, -.15); run.atk *= 1.08; return '爬了十二層樓，腿很痠，但是火氣上來了'; } },
    { label: '等維修', icon: 'clock', kind: 'rest', lines: ['全員 SP 補滿', '珍珠奶茶 －1（等太久喝掉了）'], ok: run => run.items.tea > 0, go: run => { spAll(run, 1); run.items.tea--; return '等了四十分鐘，奶茶喝完了，精神倒是補回來了'; } }] },
  box: { name: '匿名意見箱', text: '茶水間門口多了一個意見箱，旁邊寫著「歡迎暢所欲言（本箱完全匿名）」。箱子沒有鎖。', opts: [
    { label: '認真寫一張', icon: 'up_morale', kind: 'buff', lines: ['每場戰鬥開始時氣勢 ＋15'], go: run => { run.moStart += 15; return '把想講的都寫下來，心情好多了'; } },
    { label: '偷看別人寫的', icon: 'up_coffee', kind: 'item', lines: ['黑咖啡 ＋1', '全員 HP －10%（被抓到，罰站）'], go: run => { run.items.coffee++; hpAll(run, -.1); return '裡面夾著一張咖啡兌換券。然後就被人資看到了'; } }] },
  raffle: { name: '尾牙抽獎', text: '福委會提早辦抽獎，你手上剛好有一張獎券。頭獎是雞排便當。', opts: [
    { label: '抽！', icon: 'gift', kind: 'item', lines: ['四成：雞排便當 ＋1', '三成五：珍珠奶茶 ＋2', '兩成五：銘謝惠顧'], go: run => { const r = run.rand(); if (r < .4) { run.items.bento++; return '中了頭獎：雞排便當一個'; } if (r < .75) { run.items.tea += 2; return '中了參加獎：珍珠奶茶兩杯'; } return '銘謝惠顧。明年請早'; } },
    { label: '把獎券讓給同事', icon: 'up_leave', kind: 'heal', lines: ['全員 HP 回復 30%'], go: run => { hpAll(run, .3); return '同事中獎請大家吃點心，全隊都吃飽了'; } }] },
  chat: { name: '主管請喝咖啡', text: '別部門的主管端著兩杯咖啡走過來：「有空嗎？聊個五分鐘就好。」', opts: [
    { label: '陪聊半小時', icon: 'up_coffee', kind: 'item', lines: ['黑咖啡 ＋2', '全員 SP －30%（聽到耳朵長繭）'], go: run => { run.items.coffee += 2; spAll(run, -.3); return '五分鐘聊了半小時，咖啡倒是拿了兩杯'; } },
    { label: '說還有事先走', icon: 'up_chair', kind: 'buff', lines: ['受到的傷害 －6%'], go: run => { run.def *= .94; return '練習了一次拒絕，之後比較不怕被唸了'; } }] },
  meal: { name: '加班便當', text: '會議室桌上有一疊沒人領的加班便當，還是熱的。', opts: [
    { label: '現在吃掉', icon: 'up_leave', kind: 'heal', lines: ['全員 HP 回復 50%'], go: run => { hpAll(run, .5); return '全隊吃了一頓熱的，力氣回來了'; } },
    { label: '留著當存糧', icon: 'up_bento', kind: 'item', lines: ['雞排便當 ＋1'], go: run => { run.items.bento++; return '多帶了一個便當上路'; } }] },
  jam: { name: '影印機卡紙', text: '影印機卡紙，螢幕上的錯誤代碼沒有人看得懂。後面已經排了五個人。', opts: [
    { label: '自己修', icon: 'up_learn', kind: 'buff', lines: ['主角 HP －25%（手被夾到）', '主角學會一個新招式；都會了就攻擊力 ＋6%'], go: run => { const id = run.starter || run.roster[0]; run.hp[id] = Math.max(1, run.hp[id] - Math.round(STAT[id].hp * .25)); const u = unlearned(run); if (u.length) { run.skills[run.starter].push(u[0]); return `修好了，還順便悟出一招「${SKILLS[run.starter].find(k => k.key === u[0]).name}」`; } run.atk *= 1.06; return '修好了。原來只是紙放反'; } },
    { label: '交給總務', icon: 'rest', kind: 'rest', lines: ['全員 SP 回復 50%（等的時候休息一下）'], go: run => { spAll(run, .5); return '總務十分鐘就修好了，大家趁機休息'; } }] },
};
Object.assign(EVENTS, {
  mentor: { name: '帶新人', text: '人資把一個新人帶到你面前：「他今天報到，先跟著你們。」新人手上只有一本空白筆記本。', opts: [
    { label: '認真教', icon: 'bo_atk', kind: 'buff', lines: ['全員 SP －40%（講到口乾舌燥）', '全員攻擊力 ＋7%'], go: run => { spAll(run, -.4); run.atk *= 1.07; return '教了一輪，自己的觀念也順了一遍'; } },
    { label: '丟一疊文件給他', icon: 'up_coffee', kind: 'item', lines: ['黑咖啡 ＋1（新人買來孝敬的）'], go: run => { run.items.coffee++; return '新人看不懂，只好跑去買咖啡請大家'; } }] },
  checkup: { name: '年度健檢', text: '健檢車停在樓下，廣播第三次唸到你們部門的名字。', opts: [
    { label: '乖乖去做', icon: 'up_leave', kind: 'heal', lines: ['全員 HP 補滿', '珍珠奶茶 －1（醫生說少喝含糖飲料）'], ok: run => run.items.tea > 0, go: run => { hpAll(run, 1); run.items.tea--; return '抽血、量血壓、被唸了一頓。身體倒是調回來了'; } },
    { label: '翹掉去補眠', icon: 'rest', kind: 'rest', lines: ['全員 SP 補滿'], go: run => { spAll(run, 1); return '在會議室角落睡了二十分鐘，神清氣爽'; } }] },
  groupbuy: { name: '辦公室團購', text: '群組跳出訊息：「珍奶買十送二，還差三杯成團！」', opts: [
    { label: '跟團', icon: 'up_drinks', kind: 'item', lines: ['珍珠奶茶 ＋2', '全員 HP －8%（下樓搬貨）'], go: run => { run.items.tea += 2; hpAll(run, -.08); return '搬了三箱上樓，換到兩杯'; } },
    { label: '當主揪', icon: 'up_bento', kind: 'item', lines: ['雞排便當 ＋1（店家送的）', '全員 SP －25%（對帳對到眼花）'], go: run => { run.items.bento++; spAll(run, -.25); return '收錢、對帳、分飲料。店家多送一個便當'; } }] },
  drill: { name: '消防演習', text: '警鈴響了。廣播說：「這是演習，請各樓層依序從安全梯疏散。」', opts: [
    { label: '認真跑完', icon: 'up_chair', kind: 'buff', lines: ['全員 HP －12%', '受到的傷害 －7%'], go: run => { hpAll(run, -.12); run.def *= .93; return '跑了十二層樓。至少現在知道怎麼護住頭了'; } },
    { label: '躲在廁所', icon: 'rest', kind: 'rest', lines: ['全員 SP 回復 40%'], go: run => { spAll(run, .4); return '安靜的二十分鐘，沒有人找'; } }] },
  letter: { name: '老闆的勉勵信', text: '全公司都收到一封主旨是「致每一位夥伴」的長信，一共三千字。', opts: [
    { label: '讀完還回信', icon: 'up_morale', kind: 'buff', lines: ['每場戰鬥開始時氣勢 ＋12'], go: run => { run.moStart += 12; return '居然有一段寫得還不錯'; } },
    { label: '已讀不回', icon: 'up_leave', kind: 'heal', lines: ['全員 HP 回復 25%（省下來的時間拿去休息）'], go: run => { hpAll(run, .25); return '標成已讀，去泡了一杯茶'; } }] },
  rec_elevator: { name: '電梯裡的紙箱', recruit: true, text: '電梯門一開，裡面的同事抱著紙箱：「我那組被併掉了，你們還缺人嗎？」', opts: [
    { label: '我們缺人，一起走', icon: 'recruit', kind: 'buff', lines: ['一位同事加入（隨機）', '全員 SP －20%（陪他重跑報到流程）'], ok: run => run.roster.length < 6, go: run => { const id = joinRandom(run); if (!id) return '名冊已經滿了'; spAll(run, -.2); return `${NAME[id]}抱著紙箱加入了`; } },
    { label: '幫他按開門鍵', icon: 'up_coffee', kind: 'item', lines: ['黑咖啡 ＋1（他塞給你的）'], go: run => { run.items.coffee++; return '他說謝謝，順手塞了一罐咖啡給你'; } }] },
  rec_loan: { name: '跨部門借調', recruit: true, text: '隔壁部門的主管攔住你：「人可以借你們，但我們有個案子，你們順便扛一下。」', opts: [
    { label: '成交，借人', icon: 'hunt', kind: 'buff', lines: ['一位同事加入（隨機）', '全員 HP －15%（多扛一個案子）'], ok: run => run.roster.length < 6, go: run => { const id = joinRandom(run); if (!id) return '名冊已經滿了'; hpAll(run, -.15); return `${NAME[id]}被借調過來了`; } },
    { label: '婉拒，我們也忙不過來', icon: 'rest', kind: 'heal', lines: ['全員 HP 回復 25%（省下一個案子的力氣）'], go: run => { hpAll(run, .25); return '少扛一個案子，大家鬆了一口氣'; } }] },
  rec_lunch: { name: '午餐併桌', recruit: true, text: '員工餐廳客滿，只好跟不認識的同事併桌。聊著聊著，對方說想換個團隊試試。', opts: [
    { label: '請你喝奶茶，一起走', icon: 'recruit', kind: 'buff', lines: ['一位同事加入（隨機）', '珍珠奶茶 －1（請客）'], ok: run => run.roster.length < 6 && run.items.tea > 0, go: run => { const id = joinRandom(run); if (!id) return '名冊已經滿了'; run.items.tea--; return `${NAME[id]}端著餐盤坐過來，決定跟你們走`; } },
    { label: '聊聊就好', icon: 'up_morale', kind: 'buff', lines: ['每場戰鬥開始時氣勢 ＋8（聽到別組更慘）'], go: run => { run.moStart += 8; return '聽完他們那組的事，突然覺得自己還行'; } }] },
  lost: { name: '失物招領', text: '影印機旁邊有一個沒寫名字的紙袋，裡面好像是飲料。', opts: [
    { label: '送去櫃檯', icon: 'bo_atk', kind: 'buff', lines: ['全員攻擊力 ＋5%（做了好事，心情好）'], go: run => { run.atk *= 1.05; return '失主剛好在櫃檯，連聲道謝'; } },
    { label: '自己留著', icon: 'gift', kind: 'item', lines: ['一半機會：黑咖啡 ＋2', '一半機會：珍珠奶茶 ＋2'], go: run => { if (run.rand() < .5) { run.items.coffee += 2; return '是兩杯黑咖啡'; } run.items.tea += 2; return '是兩杯珍珠奶茶'; } }] },
});
// 事件第二批（v0.20，GPT 寫的十四個；map＝只在那張地圖出現）。新效果：下一場戰鬥敵人少血／我方先上護盾（nextUp）、隨機特訓、隨機小物、丟小物、揭曉下一個頭目的弱點（run.reveal 交給畫面記進圖鑑）
const nextBoss = run => { for (let f = run.floor + 1; f < MAP.length; f++) { const nd = MAP[f].find(n => n.tag === '頭目' || n.tag === '魔王'); if (nd) return STAGES[stageOf(run, nd)].boss.id; } return null; };
Object.assign(EVENTS, {
  tw_temple_plaza: { name: '廟口臨時窗口', map: 'taiwan', text: '燈會服務台少一個人，總務說你看起來很會處理民怨。桌上還壓著下一位頭目的場地申請書。', opts: [
    { label: '接手窗口，順便讀附件', icon: 'up_dossier', kind: 'buff', lines: ['全員 SP －20%', '揭曉下個頭目弱點'], ok: run => !!nextBoss(run), go: run => { spAll(run, -0.2); run.reveal = nextBoss(run); return '接手窗口，順便讀附件：全員 SP －20%、揭曉下個頭目弱點'; } },
    { label: '搬完護欄就下班', icon: 'up_partition', kind: 'buff', lines: ['全員 HP －10%', '下戰全員護盾300'], go: run => { hpAll(run, -0.1); nextUp(run, { ward: 300 }); return '搬完護欄就下班：全員 HP －10%、下戰全員護盾300'; } }] },
  tw_night_market: { name: '夜市報帳挑戰', map: 'taiwan', text: '同事說這攤願意配合公司報帳，但品項必須寫成「團隊凝聚耗材」。你得決定誰負責排隊。', opts: [
    { label: '自己排，順便搬整箱', icon: 'up_drinks', kind: 'item', lines: ['全員 HP －12%', '奶茶 ＋2'], go: run => { hpAll(run, -0.12); run.items.tea += 2; return '自己排，順便搬整箱：全員 HP －12%、奶茶 ＋2'; } },
    { label: '請攤主逐項開明細', icon: 'up_bento', kind: 'item', lines: ['全員 SP －20%', '便當 ＋1'], go: run => { spAll(run, -0.2); run.items.bento += 1; return '請攤主逐項開明細：全員 SP －20%、便當 ＋1'; } }] },
  tw_typhoon_leave: { name: '颱風假遠端待命', map: 'taiwan', text: '公司宣布停止進辦公室，隨即補上一句「請保持聯繫」。工作群組的未讀數比窗外雨勢長得還快。', opts: [
    { label: '喝咖啡，把急件清完', icon: 'up_coffee', kind: 'rest', lines: ['咖啡 －1', '全員 SP ＋60%'], ok: run => run.items.coffee >= 1, go: run => { run.items.coffee -= 1; spAll(run, 0.6); return '喝咖啡，把急件清完：咖啡 －1、全員 SP ＋60%'; } },
    { label: '整理交接，關掉通知', icon: 'up_leave', kind: 'heal', lines: ['全員 SP －15%', '全員 HP ＋35%'], go: run => { spAll(run, -0.15); hpAll(run, 0.35); return '整理交接，關掉通知：全員 SP －15%、全員 HP ＋35%'; } }] },
  tw_scooter_commute: { name: '機車停車格攻防', map: 'taiwan', text: '整排車只剩一個很考驗幾何能力的位置。同事拿出捲尺，說停車也能累積專業能力。', opts: [
    { label: '親自示範移車技術', icon: 'up_learn', kind: 'buff', lines: ['主角 HP －20%', '隨機一招升級 ＋'], ok: run => offerTrain(run).length > 0, go: run => { { const id = run.starter || run.roster[0]; run.hp[id] = Math.max(1, run.hp[id] - Math.round(STAT[id].hp * 0.2)); } randomTrain(run); return '親自示範移車技術：主角 HP －20%、隨機一招升級 ＋'; } },
    { label: '停遠一點，走路開會', icon: 'up_morale', kind: 'buff', lines: ['全員 HP －8%', '開場氣勢 ＋8'], go: run => { hpAll(run, -0.08); run.moStart += 8; return '停遠一點，走路開會：全員 HP －8%、開場氣勢 ＋8'; } }] },
  hell_asset_inventory: { name: '離職用品清點', map: 'hell', text: '資產管理員堅持，員工離職後連精神損耗也要辦繳回。你可以交出一件用品，換取一張補給核准單。', opts: [
    { label: '交用品，換補給', icon: 'up_leave', kind: 'heal', lines: ['失去一個隨機強化', '全員 HP ＋60%', '全員 SP ＋60%'], ok: run => run.picks.some(k => LOSABLE.includes(k)), go: run => { loseRelic(run); hpAll(run, 0.6); spAll(run, 0.6); return '交用品，換補給：失去一個隨機強化、全員 HP ＋60%、全員 SP ＋60%'; } },
    { label: '逐項申覆，保住資產', icon: 'up_partition', kind: 'buff', lines: ['全員 SP －25%', '下戰全員護盾350'], go: run => { spAll(run, -0.25); nextUp(run, { ward: 350 }); return '逐項申覆，保住資產：全員 SP －25%、下戰全員護盾350'; } }] },
  hell_furnace_training: { name: '爐邊在職訓練', map: 'hell', text: '培訓教室設在鍋爐旁，講師說這叫沉浸式壓力管理。結訓證書上只印著「尚可繼續工作」。', opts: [
    { label: '坐第一排實作', icon: 'up_learn', kind: 'buff', lines: ['全員 HP －18%', '隨機一招升級 ＋'], ok: run => offerTrain(run).length > 0, go: run => { hpAll(run, -0.18); randomTrain(run); return '坐第一排實作：全員 HP －18%、隨機一招升級 ＋'; } },
    { label: '留下來整理安全教材', icon: 'up_chair', kind: 'buff', lines: ['全員 SP －25%', '永久減傷 ＋3%'], go: run => { spAll(run, -0.25); run.def *= 0.97; return '留下來整理安全教材：全員 SP －25%、永久減傷 ＋3%'; } }] },
  hell_performance_shredder: { name: '績效碎紙室', map: 'hell', text: '碎紙機正在吞掉你們的年度成果，卻把缺失紀錄完整吐回來。旁邊有一份尚未送出的敵方人力預算。', opts: [
    { label: '先抽走敵方預算', icon: 'up_weakpoint', kind: 'buff', lines: ['全員 SP －20%', '下戰敵人HP －15%'], go: run => { spAll(run, -0.2); nextUp(run, { foeHp: 0.85 }); return '先抽走敵方預算：全員 SP －20%、下戰敵人HP －15%'; } },
    { label: '伸手搶救自己的成果', icon: 'bo_atk', kind: 'buff', lines: ['主角 HP －25%', '永久攻擊 ＋4%'], go: run => { { const id = run.starter || run.roster[0]; run.hp[id] = Math.max(1, run.hp[id] - Math.round(STAT[id].hp * 0.25)); } run.atk *= 1.04; return '伸手搶救自己的成果：主角 HP －25%、永久攻擊 ＋4%'; } }] },
  hell_exit_interview: { name: '永不結束的離職面談', map: 'hell', text: '人資問你為什麼想走，表格卻只有「個人因素」可以勾。你發現面談官的抽屜裡塞著頭目評鑑表。', opts: [
    { label: '用奶茶換一句實話', icon: 'up_dossier', kind: 'buff', lines: ['奶茶 －1', '揭曉下個頭目弱點'], ok: run => run.items.tea >= 1 && !!nextBoss(run), go: run => { run.items.tea -= 1; run.reveal = nextBoss(run); return '用奶茶換一句實話：奶茶 －1、揭曉下個頭目弱點'; } },
    { label: '把所有問題講完', icon: 'up_morale', kind: 'buff', lines: ['全員 SP －30%', '開場氣勢 ＋12'], go: run => { spAll(run, -0.3); run.moStart += 12; return '把所有問題講完：全員 SP －30%、開場氣勢 ＋12'; } }] },
  general_shared_calendar: { name: '共用行事曆撞期', text: '三場會議同時邀請你，主辦人都寫著「務必出席」。你可以花時間重新協調，也可以趁混亂清掉眼前的工作。', opts: [
    { label: '逐一協調，空出休息', icon: 'up_leave', kind: 'heal', lines: ['全員 SP －15%', '全員 HP ＋30%'], go: run => { spAll(run, -0.15); hpAll(run, 0.3); return '逐一協調出休息時間：全員 SP －15%、全員 HP ＋30%'; } },
    { label: '邊啃便當邊清急件', icon: 'up_weakpoint', kind: 'buff', lines: ['便當 －1', '下戰敵人HP －18%'], ok: run => run.items.bento >= 1, go: run => { run.items.bento -= 1; nextUp(run, { foeHp: 0.82 }); return '邊啃便當邊清急件：便當 －1、下戰敵人HP －18%'; } }] },
  general_storage_cleanup: { name: '倉庫神祕紙箱', text: '紙箱上寫著「有用，勿丟」，日期卻比你的年資還長。總務答應，願意整理的人可以挑一件帶走。', opts: [
    { label: '搬開整排紙箱', icon: 'gift', kind: 'buff', lines: ['全員 HP －18%', '隨機強化 ＋1'], go: run => { hpAll(run, -0.18); randomRelic(run); return '搬開整排紙箱：全員 HP －18%、隨機強化 ＋1'; } },
    { label: '先做分類清冊', icon: 'up_coffee', kind: 'item', lines: ['全員 SP －15%', '咖啡 ＋1'], go: run => { spAll(run, -0.15); run.items.coffee += 1; return '先做分類清冊：全員 SP －15%、咖啡 ＋1'; } }] },
  general_version_conflict: { name: '最終版的最終版', text: '共用資料夾出現七份最終版，每一份的修改時間都在未來。你得決定要研究差異，還是把所有人找來當面確認。', opts: [
    { label: '逐行比對修改內容', icon: 'up_learn', kind: 'buff', lines: ['全員 SP －25%', '隨機一招升級 ＋'], ok: run => offerTrain(run).length > 0, go: run => { spAll(run, -0.25); randomTrain(run); return '逐行比對修改內容：全員 SP －25%、隨機一招升級 ＋'; } },
    { label: '買奶茶，當面定稿', icon: 'up_morale', kind: 'buff', lines: ['奶茶 －1', '開場氣勢 ＋10'], ok: run => run.items.tea >= 1, go: run => { run.items.tea -= 1; run.moStart += 10; return '買奶茶，當面定稿：奶茶 －1、開場氣勢 ＋10'; } }] },
  general_chair_repair: { name: '會議椅維修日', text: '椅子每轉一圈就發出一聲求救，同事卻說這是使用正常的證明。工具箱裡還有一張看不懂的組裝圖。', opts: [
    { label: '拆開研究承重結構', icon: 'up_chair', kind: 'buff', lines: ['主角 HP －20%', '永久減傷 ＋3%'], go: run => { { const id = run.starter || run.roster[0]; run.hp[id] = Math.max(1, run.hp[id] - Math.round(STAT[id].hp * 0.2)); } run.def *= 0.97; return '拆開研究承重結構：主角 HP －20%、永久減傷 ＋3%'; } },
    { label: '熬著把扶手鎖緊', icon: 'up_partition', kind: 'buff', lines: ['全員 SP －15%', '下戰全員護盾300'], go: run => { spAll(run, -0.15); nextUp(run, { ward: 300 }); return '熬著把扶手鎖緊：全員 SP －15%、下戰全員護盾300'; } }] },
  general_lunch_rehearsal: { name: '午休簡報彩排', text: '同事說只借你五分鐘，投影片卻有八十頁。便當已經送到，投影機也已經亮了。', opts: [
    { label: '陪他練到能講重點', icon: 'bo_atk', kind: 'buff', lines: ['全員 SP －25%', '永久攻擊 ＋3%'], go: run => { spAll(run, -0.25); run.atk *= 1.03; return '陪他練到能講重點：全員 SP －25%、永久攻擊 ＋3%'; } },
    { label: '分便當，請他先吃飯', icon: 'up_leave', kind: 'heal', lines: ['便當 －1', '全員 HP ＋50%'], ok: run => run.items.bento >= 1, go: run => { run.items.bento -= 1; hpAll(run, 0.5); return '分便當，請他先吃飯：便當 －1、全員 HP ＋50%'; } }] },
  general_inbox_overflow: { name: '信箱容量已滿', text: '信箱跳出容量警告，最占空間的是主管每天轉寄的勵志圖片。清理附件時，你找到一批忘記領取的補給券。', opts: [
    { label: '整理附件，領補給券', icon: 'up_drinks', kind: 'item', lines: ['全員 SP －20%', '奶茶 ＋1', '咖啡 ＋1'], go: run => { spAll(run, -0.2); run.items.tea += 1; run.items.coffee += 1; return '整理附件，領補給券：全員 SP －20%、奶茶 ＋1、咖啡 ＋1'; } },
    { label: '喝咖啡，一次清空待辦', icon: 'up_weakpoint', kind: 'buff', lines: ['咖啡 －1', '下戰敵人HP －15%'], ok: run => run.items.coffee >= 1, go: run => { run.items.coffee -= 1; nextUp(run, { foeHp: 0.85 }); return '喝咖啡，一次清空待辦：咖啡 －1、下戰敵人HP －15%'; } }] },
});
// 11/24 系統改版的事件：跟新道具、核心強化、報帳額度扣在一起（文字是草稿，等使用者看口吻）
const giveItem = (run, k, n = 1) => { run.items[k] = (run.items[k] || 0) + n; return ITEMS[k].name; };
Object.assign(EVENTS, {
  rv_stockroom: { name: '總務倉庫清點', text: '總務說今天一定要清完倉庫，誰幫忙搬，搬到的東西就送誰。架上的紙箱都沒寫裡面裝什麼。', opts: [
    { label: '整排搬下來', icon: 'it_bag', kind: 'item', lines: ['全員 HP －12%', '隨機兩件戰術道具'], go: run => { hpAll(run, -0.12); const a = giveItem(run, pickN(run, ITEM_COMMON, 1)[0]), b = giveItem(run, pickN(run, ITEM_COMMON, 1)[0]); return `腰有點痠，拿到${a}和${b}`; } },
    { label: '只拿最上面那箱', icon: 'it_poncho', kind: 'item', lines: ['報帳額度 －20', '隨機一件稀有道具'], ok: run => run.coin >= 20, go: run => { run.coin -= 20; return `被要求填領用單、付了處理費，拿到${giveItem(run, pickN(run, ITEM_RARE, 1)[0])}`; } }] },
  rv_expense: { name: '報帳被退件', text: '會計退回你的報帳單，便利貼上寫著：「發票抬頭不對，請重開。」', opts: [
    { label: '一張一張補單據', icon: 'up_coin', kind: 'buff', lines: ['全員 SP －25%', '報帳額度 ＋50'], go: run => { spAll(run, -0.25); run.coin += 50; return '補到半夜，錢終於下來了'; } },
    { label: '算了，不報了', icon: 'rest', kind: 'heal', lines: ['全員 HP ＋30%', '全員 SP ＋30%'], go: run => { hpAll(run, 0.3); spAll(run, 0.3); return '少一件事煩心，整個人輕鬆多了'; } }] },
  rv_seminar: { name: '外部講座', text: '人資幫大家報了「高效職場心法」講座。講師在台上講了四十分鐘，還在講自己的創業故事。', opts: [
    { label: '坐第一排認真抄筆記', icon: 'up_notes', kind: 'buff', lines: ['全員 HP －20%', '隨機一個核心強化'], ok: run => Object.keys(UPGRADES).some(k => upOk(run, k) && UPGRADES[k].tier === 3), go: run => { hpAll(run, -0.2); const k = upPick(run, 3); if (!k) return '筆記抄滿了，但沒什麼收穫'; applyUpgrade(run, k); return `從一大堆廢話裡抓到一句真的有用的：「${UPGRADES[k].name}」`; } },
    { label: '坐後排補眠', icon: 'up_nap', kind: 'heal', lines: ['全員 HP ＋40%', '全員 SP 補滿'], go: run => { hpAll(run, 0.4); spAll(run, 1); return '睡得很好，掌聲把你叫醒的時候剛好結束'; } }] },
  rv_printer: { name: '影印機卡紙', text: '影印機又卡紙了，面板閃著紅燈。排在你後面的同事已經嘆了三次氣。', opts: [
    { label: '自己拆開來修', icon: 'it_toner', kind: 'item', lines: ['全員 HP －10%', '碳粉匣 ＋1'], go: run => { hpAll(run, -0.1); return `手黑了一片，順便拆出一個還能用的${giveItem(run, 'toner')}`; } },
    { label: '打電話叫廠商', icon: 'it_tape', kind: 'item', lines: ['報帳額度 －15', '泡棉膠帶 ＋1、訂書機 ＋1'], ok: run => run.coin >= 15, go: run => { run.coin -= 15; giveItem(run, 'tape'); giveItem(run, 'stapler'); return '廠商修好了，還留下一卷泡棉膠帶和一台備用訂書機'; } }] },
});
// 尾牙篇專屬事件（12/10，GPT 起稿 design/party/gpt_a.md，數值照現有事件的級距改過；文字等使用者看過）
Object.assign(EVENTS, {
  party_tickets: { name: '重複的摸彩券', map: 'party', text: '工作人員發現你們這桌多領了一份摸彩券。「要不要幫忙分一下？」話還沒說完，整疊已經塞到你手上。', opts: [
    { label: '幫忙整理', icon: 'up_coin', kind: 'buff', lines: ['全員 SP －20%', '報帳額度 ＋60'], go: run => { spAll(run, -0.2); run.coin += 60; return '一張一張對完名字，總務塞了一筆工作費過來'; } },
    { label: '自費補印一份', icon: 'it_tape', kind: 'item', lines: ['報帳額度 －30', '泡棉膠帶 ＋1、黑咖啡 ＋1'], ok: run => run.coin >= 30, go: run => { run.coin -= 30; giveItem(run, 'tape'); run.items.coffee++; return '影印店老闆順手多給了一捲膠帶跟一杯咖啡'; } }] },
  party_shrimp: { name: '主桌漏送的一盤蝦', map: 'party', text: '服務生把主桌的蝦送到你們這桌，同行的主管還沒發現。盤子旁邊附著一張小卡：「請協助拍照」。', opts: [
    { label: '拍完再吃', icon: 'rest', kind: 'heal', lines: ['報帳額度 －20（幫主桌補一盤）', '全員 HP ＋35%'], ok: run => run.coin >= 20, go: run => { run.coin -= 20; hpAll(run, 0.35); return '照片拍得很好看，蝦也很好吃'; } },
    { label: '趁熱開動', icon: 'up_bento', kind: 'buff', lines: ['全員 HP ＋20%', '下一場開場氣勢 ＋15', '全員 SP －15%（被叫去主桌說明）'], go: run => { hpAll(run, 0.2); spAll(run, -0.15); nextUp(run, { mo: (run.next && run.next.mo || 0) + 15 }); return '吃飽了，被唸了，但是值得'; } }] },
  party_bike: { name: '頭獎機車，先幫忙移一下', map: 'party', text: '機車擋住逃生通道，總召說只要往旁邊移一點點。地上的膠帶線已經貼了三次「一點點」。', opts: [
    { label: '自己推過去', icon: 'bo_def', kind: 'buff', lines: ['全員 HP －15%', '永久減傷 ＋3%'], go: run => { hpAll(run, -0.15); run.def *= 0.97; return '推完手都在抖，但以後扛什麼都不怕了'; } },
    { label: '請推車來', icon: 'it_bandage', kind: 'item', lines: ['報帳額度 －40', '全員 SP ＋40%', 'OK 繃 ＋1'], ok: run => run.coin >= 40, go: run => { run.coin -= 40; spAll(run, 0.4); giveItem(run, 'bandage'); return '飯店的人三分鐘就移好了，還附一片 OK 繃'; } }] },
  party_teardown: { name: '自願留下來撤場', map: 'party', text: '康樂股長遞來一張撤場名單，最上面已經印好「自願」兩個字。旁邊的人小聲說，簽了真的有慰勞品。', opts: [
    { label: '簽下去', icon: 'bo_atk', kind: 'buff', lines: ['全員 HP －12%', '永久攻擊 ＋4%'], go: run => { hpAll(run, -0.12); run.atk *= 1.04; return '搬了四十張圓桌，手臂粗了一圈'; } },
    { label: '提供物資代替人力', icon: 'it_poncho', kind: 'buff', lines: ['珍珠奶茶 －1', '報帳額度 ＋50', '下一場全員護盾 500'], ok: run => run.items.tea >= 1, go: run => { run.items.tea -= 1; run.coin += 50; nextUp(run, { ward: Math.max(500, run.next && run.next.ward || 0) }); return '一杯奶茶換到一筆補助，還有人幫你們擋在前面'; } }] },
  party_afterparty: { name: '續攤群組已成立', map: 'party', text: '手機震動，新群組的名字叫「不勉強，想走可以走」。定位已經傳來，後面補了一句：「順便聊明年的事。」', opts: [
    { label: '露臉十分鐘', icon: 'rest', kind: 'heal', lines: ['報帳額度 －35', '全員 HP ＋25%', '全員 SP ＋25%'], ok: run => run.coin >= 35, go: run => { run.coin -= 35; hpAll(run, 0.25); spAll(run, 0.25); return '喝了一杯就走，沒有人發現'; } },
    { label: '派貼圖代表出席', icon: 'it_notice', kind: 'item', lines: ['全員 SP －20%', '散會通知 ＋1', '下一場開場氣勢 ＋10'], go: run => { spAll(run, -0.2); giveItem(run, 'notice'); nextUp(run, { mo: (run.next && run.next.mo || 0) + 10 }); return '貼圖傳了十二張，群組安靜了'; } }] },
});
// 事件第三批（內容擴充 2）：三十個，key 一律 c2_ 開頭（會存進存檔，定了就不要改）。通用 10、四張地圖各 5；其中兩個是招募事件。
// 這一批有三個選項的事件；lines 的寫法固定（tools/tests/c2events.mjs 會照 lines 對實際變化），機率選項用「一半機會：」「五成：」開頭。
// nextAdd：下一場加成用「加上去」的（已經買了加簽也不會被蓋掉），欄位順序跟 loadRun 讀回來的一樣
const nextAdd = (run, o) => { const n = run.next || {}, mo = (n.mo || 0) + (o.mo || 0), down = Math.round(((n.down || 0) + (o.down || 0)) * 100) / 100;
  run.next = { foeHp: Math.round((n.foeHp || 1) * (o.foeHp || 1) * 1000) / 1000, ward: (n.ward || 0) + (o.ward || 0), ...(mo ? { mo } : {}), ...(down ? { down } : {}), ...(n.sign ? { sign: n.sign } : {}) }; };
const heroHp = (run, k) => { const id = run.starter || run.roster[0]; run.hp[id] = Math.max(1, run.hp[id] - Math.round(STAT[id].hp * k)); };
const canTrain = run => run.roster.some(id => (run.skills[id] || []).some(k => !isPlus(run, id, k)));      // 不動亂數（offerTrain 會洗牌）
const canUp = (run, tier) => Object.keys(UPGRADES).some(k => upOk(run, k) && UPGRADES[k].tier === tier);
const trainMsg = run => { const t = randomTrain(run); return t ? `${NAME[t[0]]}的「${SKILLS[t[0]].find(q => q.key === t[1]).name}」升級成＋` : '沒有招式可以升級了'; };
const upMsg = (run, tier) => { const k = upPick(run, tier); if (!k) return null; applyUpgrade(run, k); return UPGRADES[k].name; };
const give2 = (run, pool) => pickN(run, pool, 2).map(k => giveItem(run, k)).join('和');
const canJoin = run => run.roster.length < rosterMax(run) && ALL.some(id => !run.roster.includes(id));
Object.assign(EVENTS, {
  // ── 通用 ──
  c2_receipt: { name: '發票對獎', text: '抽屜深處翻出一疊忘了報的發票，其中幾張今天剛好開獎。', opts: [
    { label: '乖乖拿去報帳', icon: 'up_coin', kind: 'buff', lines: ['報帳額度 ＋40'], go: run => { run.coin += 40; return '會計翻了三次白眼，錢還是下來了'; } },
    { label: '先對獎再說', icon: 'up_dice', kind: 'item', lines: ['一半機會：報帳額度 ＋90', '一半機會：什麼都沒有'], go: run => { if (run.rand() < .5) { run.coin += 90; return '中了。中獎的發票其實不能再拿去報帳，不過現在誰在乎'; } return '一張都沒中，而且報帳期限剛好是昨天'; } }] },
  c2_fridge: { name: '冰箱大掃除', text: '公用冰箱貼出公告：週五下班前，沒寫名字的一律丟掉。最裡面有三盒看不出年份的東西。', opts: [
    { label: '捲起袖子清', icon: 'it_coolpatch', kind: 'item', lines: ['全員 HP －10%', '退熱貼 ＋2'], go: run => { hpAll(run, -.1); giveItem(run, 'coolpatch', 2); return '最底下冰著兩片退熱貼，沒寫名字，現在是你的了'; } },
    { label: '只救自己的飲料', icon: 'up_drinks', kind: 'item', lines: ['珍珠奶茶 ＋1'], go: run => { giveItem(run, 'tea'); return '趕在公告生效前，把自己那杯搶救出來'; } }] },
  c2_reorg: { name: '組織調整說明會', text: '公司宣布組織調整，簡報第一頁寫著「本次調整不影響任何人」。會議一共排了兩小時。', opts: [
    { label: '坐前排問到底', icon: 'up_notebook', kind: 'buff', lines: ['全員 SP －30%', '隨機一個進階強化'], ok: run => canUp(run, 2), go: run => { spAll(run, -.3); const u = upMsg(run, 2); return u ? `問到第三題，台上終於鬆口給了「${u}」` : '問了三題，得到三個「會後再說」'; } },
    { label: '坐後排補報帳單', icon: 'up_coin', kind: 'buff', lines: ['報帳額度 ＋30'], go: run => { run.coin += 30; return '兩小時剛好把三個月的報帳單補完'; } },
    { label: '那天剛好請假', icon: 'up_leave', kind: 'heal', lines: ['全員 HP ＋25%'], go: run => { hpAll(run, .25); return '隔天看會議紀錄，只有一行：「詳見簡報」'; } }] },
  c2_vending: { name: '販賣機吃錢', text: '茶水間的販賣機又吃錢了。上面那張「故障」的紙條已經泛黃。', opts: [
    { label: '用力拍它', icon: 'it_tonic', kind: 'item', lines: ['主角 HP －15%', '提神飲料 ＋1'], go: run => { heroHp(run, .15); giveItem(run, 'tonic'); return '手掌紅了一片。掉下來的不是按的那一罐，不過也能喝'; } },
    { label: '再投一次', icon: 'it_bag', kind: 'item', lines: ['報帳額度 －25', '隨機兩件戰術道具'], ok: run => run.coin >= 25, go: run => { run.coin -= 25; return `它吐出${give2(run, ITEM_COMMON)}。販賣機為什麼賣這個，沒人知道`; } },
    { label: '填報修單', icon: 'clock', kind: 'rest', lines: ['全員 SP ＋25%'], go: run => { spAll(run, .25); return '報修單編號是 0001。原來從來沒有人報修過'; } }] },
  c2_phishing: { name: '中獎通知信', text: '信箱跳出一封「恭喜您抽中福委會禮品」，寄件人的公司名稱拼錯一個字母。資訊部上週才說要辦釣魚信演練。', opts: [
    { label: '點開連結', icon: 'gift', kind: 'item', lines: ['一半機會：隨機兩件稀有道具', '一半機會：全員 SP －25%'], go: run => { if (run.rand() < .5) return `居然是真的，福委會只是打錯字。領到${give2(run, ITEM_RARE)}`; spAll(run, -.25); return '是演練。被請去上了兩小時的資安課'; } },
    { label: '轉寄給資訊部', icon: 'up_coin', kind: 'buff', lines: ['報帳額度 ＋25'], go: run => { run.coin += 25; return '資訊部發了檢舉獎金，還把你寫進月報的「資安楷模」'; } }] },
  c2_supplies: { name: '文具請領單', text: '總務規定領文具要填三聯單，而且一次只能領一種用途。櫃子裡的東西倒是很齊全。', opts: [
    { label: '領「裝訂用品」', icon: 'it_stapler', kind: 'item', lines: ['訂書機 ＋1', '美工刀 ＋1'], go: run => { giveItem(run, 'stapler'); giveItem(run, 'knife'); return '用途欄寫「裝訂」。總務看了你一眼，還是蓋了章'; } },
    { label: '領「包裝用品」', icon: 'it_tape', kind: 'item', lines: ['泡棉膠帶 ＋1', 'OK 繃 ＋1'], go: run => { giveItem(run, 'tape'); giveItem(run, 'bandage'); return '用途欄寫「包裝」。OK 繃算不算包裝，總務想了一下也蓋了'; } },
    { label: '這次先不領', icon: 'up_coin', kind: 'buff', lines: ['報帳額度 ＋35'], go: run => { run.coin += 35; return '沒領的額度可以折現。這大概是全公司最合理的一條規定'; } }] },
  c2_update: { name: '系統更新', text: '電腦跳出強制更新，進度條停在 99% 已經二十分鐘。畫面上寫著「請勿關閉電源」。', opts: [
    { label: '長按電源鍵', icon: 'up_dice', kind: 'buff', lines: ['一半機會：隨機一招升級成＋', '一半機會：全員 SP －25%'], ok: canTrain, go: run => { if (run.rand() < .5) return `重開之後反而變快了。${trainMsg(run)}`; spAll(run, -.25); return '重開之後，那份還沒存檔的報告不見了'; } },
    { label: '等它跑完', icon: 'clock', kind: 'rest', lines: ['全員 SP ＋35%'], go: run => { spAll(run, .35); return '又等了四十分鐘。這段時間什麼都不能做，反而很放鬆'; } }] },
  c2_selfreview: { name: '年度自評表', text: '人資發下年度自評表，第一題是「請用三百字描述你今年最大的貢獻」。截止時間是今天下班前。', opts: [
    { label: '認真回想一遍', icon: 'up_learn', kind: 'buff', lines: ['全員 SP －20%', '隨機一招升級成＋'], ok: canTrain, go: run => { spAll(run, -.2); return `寫著寫著就開竅了。${trainMsg(run)}`; } },
    { label: '把去年的改年份', icon: 'up_coin', kind: 'buff', lines: ['報帳額度 ＋25'], go: run => { run.coin += 25; return '五分鐘交卷。準時繳交有獎勵金，全公司只有三個人領到'; } },
    { label: '寫滿三百字感謝', icon: 'up_applause', kind: 'buff', lines: ['全員 SP －10%', '每場開場氣勢 ＋8'], go: run => { spAll(run, -.1); run.moStart += 8; return '一口氣感謝了十四個人，連樓下警衛都寫進去了'; } }] },
  c2_leftbox: { name: '自由取用', text: '離職同事的桌上留了一個紙箱，上面寫著「自由取用」。他那張人體工學椅也還在。', opts: [
    { label: '翻紙箱', icon: 'it_bag', kind: 'item', lines: ['全員 SP －10%', '隨機一件稀有道具'], go: run => { spAll(run, -.1); return `翻到箱底，在一疊過期的名片下面找到${giveItem(run, pickN(run, ITEM_RARE, 1)[0])}`; } },
    { label: '把椅子推回座位', icon: 'up_chair', kind: 'buff', lines: ['全員 HP －12%', '受到的傷害 －5%'], go: run => { hpAll(run, -.12); run.def *= .95; return '推過半層樓，輪子卡了兩次。坐下去那一刻覺得都值得'; } }] },
  c2_rec_stairs: { name: '樓梯間的電話', recruit: true, text: '樓梯間有人壓低聲音講電話，聽起來是在跟別家公司約面試。他一回頭，剛好跟你對上眼。', opts: [
    { label: '問他要不要來', icon: 'recruit', kind: 'buff', lines: ['一位同事加入（隨機）', '報帳額度 －30'], ok: run => canJoin(run) && run.coin >= 30, go: run => { const id = joinRandom(run); if (!id) return '名冊已經滿了'; run.coin -= 30; return `請了一杯飲料壓驚，${NAME[id]}決定先不看外面的機會了`; } },
    { label: '假裝沒聽到', icon: 'it_earplug', kind: 'item', lines: ['降噪耳塞 ＋1'], go: run => { giveItem(run, 'earplug'); return '他鬆了一口氣，塞給你一副耳塞，說這樣比較像真的沒聽到'; } },
    { label: '順便幫他看履歷', icon: 'up_coin', kind: 'buff', lines: ['全員 SP －15%', '報帳額度 ＋35'], go: run => { spAll(run, -.15); run.coin += 35; return '改了四十分鐘。他堅持要付顧問費'; } }] },
  // ── 一般行程：辦公大樓 ──
  c2_of_aircon: { name: '空調準時關', map: 'office', text: '大樓的中央空調六點整準時關閉，申請延長要三位主管簽名。現在是六點零一分。', opts: [
    { label: '開窗硬撐', icon: 'bo_atk', kind: 'buff', lines: ['全員 HP －10%', '全員攻擊力 ＋4%'], go: run => { hpAll(run, -.1); run.atk *= 1.04; return '襯衫黏在背上，每個人打字都變得很用力'; } },
    { label: '付費延長空調', icon: 'bo_hp', kind: 'heal', lines: ['報帳額度 －25', '全員 HP ＋30%', '全員 SP ＋30%'], ok: run => run.coin >= 25, go: run => { run.coin -= 25; hpAll(run, .3); spAll(run, .3); return '管理室說延長費可以刷額度。冷氣回來的那一刻有人鼓掌'; } }] },
  c2_of_seats: { name: '座位大風吹', map: 'office', text: '辦公室重新排座位，靠窗的位子抽籤決定。籤筒是行政用喜餅盒做的。', opts: [
    { label: '伸手抽一支', icon: 'up_dice', kind: 'heal', lines: ['全員 SP －10%', '一半機會：全員 HP ＋40%', '一半機會：受到的傷害 －5%'], go: run => { spAll(run, -.1); if (run.rand() < .5) { hpAll(run, .4); return '抽到靠窗。搬完東西，下午的太陽曬得剛剛好'; } run.def *= .95; return '抽到主管正前方。坐了一個禮拜，現在被盯著也不會抖了'; } },
    { label: '花額度跟人換', icon: 'up_morale', kind: 'buff', lines: ['報帳額度 －20', '每場開場氣勢 ＋10'], ok: run => run.coin >= 20, go: run => { run.coin -= 20; run.moStart += 10; return '換到茶水間旁邊。咖啡走三步就到，心情好很多'; } },
    { label: '坐原位就好', icon: 'rest', kind: 'rest', lines: ['全員 SP ＋25%'], go: run => { spAll(run, .25); return '大家搬了一下午，只有你們準時把事情做完'; } }] },
  c2_of_bossout: { name: '主管都不在', map: 'office', text: '主管們全部去外面開策略會議，整層樓突然安靜下來。有人小聲放起了音樂。', opts: [
    { label: '把積的事清掉', icon: 'up_weakpoint', kind: 'buff', lines: ['全員 SP －20%', '下一場：敵人 HP －12%'], go: run => { spAll(run, -.2); nextAdd(run, { foeHp: .88 }); return '沒人打斷，一個下午做完三天的量，下一件事也先起了頭'; } },
    { label: '坐坐看主管的椅子', icon: 'up_chair', kind: 'buff', lines: ['每場開場氣勢 ＋8'], go: run => { run.moStart += 8; return '椅背會自己往後倒，還有腰靠。原來從這個高度看出去是這樣'; } },
    { label: '準時下班', icon: 'up_leave', kind: 'heal', lines: ['全員 HP ＋25%', '全員 SP ＋15%'], go: run => { hpAll(run, .25); spAll(run, .15); return '五點半走出大樓，天還是亮的，有點不習慣'; } }] },
  c2_of_signoff: { name: '電子簽核上線', map: 'office', text: '公司導入電子簽核，說可以省下一半的時間。公告最後一行補充：紙本流程照舊，兩邊都要跑。', opts: [
    { label: '去上教育訓練', icon: 'up_cosign', kind: 'buff', lines: ['全員 SP －35%', '隨機一個核心強化'], ok: run => canUp(run, 3), go: run => { spAll(run, -.35); const u = upMsg(run, 3); return u ? `系統示範到一半當機。隔壁傳來紙條：「${u}」` : '系統示範到一半當機，提早下課'; } },
    { label: '先跑紙本', icon: 'up_coin', kind: 'buff', lines: ['全員 HP －8%', '報帳額度 ＋40'], go: run => { hpAll(run, -.08); run.coin += 40; return '抱著卷宗跑了四個樓層，章蓋齊了，款項也跟著下來'; } }] },
  c2_of_guard: { name: '警衛大哥', map: 'office', text: '一樓的警衛大哥什麼都知道：誰幾點走、誰的包裹最多、哪位主管今天臉色不好。', opts: [
    { label: '請他喝奶茶', icon: 'up_dossier', kind: 'buff', lines: ['珍珠奶茶 －1', '下一場：敵方攻擊 －20%'], ok: run => run.items.tea >= 1, go: run => { run.items.tea -= 1; nextAdd(run, { down: .2 }); return '他邊喝邊講，連對方今天幾點會開始不耐煩都說了'; } },
    { label: '幫他顧櫃台', icon: 'it_poncho', kind: 'item', lines: ['全員 SP －10%', '輕便雨衣 ＋1'], go: run => { spAll(run, -.1); giveItem(run, 'poncho'); return '代收了十一件包裹。他從失物招領箱挑了一件雨衣送你'; } }] },
  // ── 台灣篇 ──
  c2_tw_arcade: { name: '騎樓躲雨', map: 'taiwan', text: '風雨越來越大，整排機車都擠在騎樓下。賣雨衣的阿伯推著車經過，今天每件貴二十。', opts: [
    { label: '買一件', icon: 'it_poncho', kind: 'item', lines: ['報帳額度 －20', '輕便雨衣 ＋1'], ok: run => run.coin >= 20, go: run => { run.coin -= 20; giveItem(run, 'poncho'); return '阿伯說颱風天不二價。收據品名寫「防災用品」，應該報得過'; } },
    { label: '直接衝', icon: 'up_morale', kind: 'buff', lines: ['全員 HP －12%', '下一場：氣勢 ＋25'], go: run => { hpAll(run, -.12); nextAdd(run, { mo: 25 }); return '到公司全身濕透，打卡機顯示遲到一分鐘。火氣整個上來了'; } },
    { label: '等雨小一點', icon: 'clock', kind: 'rest', lines: ['全員 SP ＋30%'], go: run => { spAll(run, .3); return '雨沒有變小，不過主管也還困在路上'; } }] },
  c2_tw_poe: { name: '擲筊問案子', map: 'taiwan', text: '路過土地公廟，同事說案子卡這麼久，不如問一下。筊杯就放在供桌上。', opts: [
    { label: '擲筊', icon: 'up_dice', kind: 'buff', lines: ['五成：隨機一招升級成＋', '兩成五：每場開場氣勢 ＋6', '兩成五：全員 SP －15%'], ok: canTrain, go: run => { const r = run.rand(); if (r < .5) return `聖筊。神明說可以，${trainMsg(run)}`; if (r < .75) { run.moStart += 6; return '笑筊。神明笑而不答，大家也跟著笑了'; } spAll(run, -.15); return '陰筊。連擲三次都一樣，神明的意思很清楚'; } },
    { label: '添香油錢', icon: 'bo_def', kind: 'buff', lines: ['報帳額度 －20', '下一場：前排護盾 ＋800'], ok: run => run.coin >= 20, go: run => { run.coin -= 20; nextAdd(run, { ward: 800 }); return '收據抬頭開公司，品名寫「公關費」。有拜有保庇'; } },
    { label: '拜一下就走', icon: 'bo_hp', kind: 'heal', lines: ['全員 HP ＋15%'], go: run => { hpAll(run, .15); return '雙手合十，心裡默念：希望今天不要再改了'; } }] },
  c2_tw_rooftop: { name: '頂樓加蓋漏水', map: 'taiwan', text: '頂樓加蓋的會議室開始漏水，水桶已經用到第四個。主管說會議照開。', opts: [
    { label: '拿膠帶補屋頂', icon: 'bo_def', kind: 'buff', lines: ['泡棉膠帶 －1', '受到的傷害 －5%'], ok: run => run.items.tape >= 1, go: run => { run.items.tape -= 1; run.def *= .95; return '踩著辦公椅貼完。補過這種屋頂，之後沒什麼擋不住的'; } },
    { label: '負責倒水桶', icon: 'up_coin', kind: 'buff', lines: ['全員 SP －15%', '報帳額度 ＋35'], go: run => { spAll(run, -.15); run.coin += 35; return '來回倒了十幾趟。總務說這算修繕支援，可以請款'; } },
    { label: '提議改到樓下', icon: 'bo_hp', kind: 'heal', lines: ['全員 HP ＋20%'], go: run => { hpAll(run, .2); return '樓下是鐵皮屋簷，雨聲大到沒人聽得見簡報。會議提早結束'; } }] },
  c2_tw_ringtoss: { name: '夜市套圈圈', map: 'taiwan', text: '加班完路過夜市，同事在套圈圈的攤子前停了下來，說這也是一種專案管理。', opts: [
    { label: '瞄準最後一排', icon: 'gift', kind: 'item', lines: ['報帳額度 －15', '一半機會：隨機兩件稀有道具', '一半機會：珍珠奶茶 ＋1'], ok: run => run.coin >= 15, go: run => { run.coin -= 15; if (run.rand() < .5) return `最後一圈套中了，老闆臉都綠了：${give2(run, ITEM_RARE)}`; giveItem(run, 'tea'); return '十個圈全部落空。老闆送了一杯奶茶，說下次再來'; } },
    { label: '套前排的就好', icon: 'it_bag', kind: 'item', lines: ['報帳額度 －15', '隨機兩件戰術道具'], ok: run => run.coin >= 15, go: run => { run.coin -= 15; return `目標明確、範圍可控：${give2(run, ITEM_COMMON)}。這才叫專案管理`; } },
    { label: '看別人套', icon: 'rest', kind: 'heal', lines: ['全員 HP ＋15%', '全員 SP ＋15%'], go: run => { hpAll(run, .15); spAll(run, .15); return '站在旁邊吃完一份地瓜球。看別人落空也挺療癒的'; } }] },
  c2_tw_window: { name: '颱風天貼窗戶', map: 'taiwan', text: '颱風要來了，總務發下膠帶，交代每扇窗都要貼米字。貼到一半，有人說這樣其實沒用。', opts: [
    { label: '還是貼完', icon: 'up_partition', kind: 'buff', lines: ['全員 SP －15%', '下一場：前排護盾 ＋600'], go: run => { spAll(run, -.15); nextAdd(run, { ward: 600 }); return '有沒有用不知道，至少看起來很有準備'; } },
    { label: '膠帶收進口袋', icon: 'it_tape', kind: 'item', lines: ['泡棉膠帶 ＋1'], go: run => { giveItem(run, 'tape'); return '反正沒用。膠帶倒是好膠帶'; } },
    { label: '去搬沙包', icon: 'bo_def', kind: 'buff', lines: ['全員 HP －12%', '受到的傷害 －4%'], go: run => { hpAll(run, -.12); run.def *= .96; return '搬了二十包堵在門口。腰很痠，但人變得很耐撞'; } }] },
  // ── 地獄分公司 ──
  c2_hl_rec_temp: { name: '暫時支援第三年', map: 'hell', recruit: true, text: '地下四樓有位同事，識別證上的「暫時支援」已經褪色。他問你們那邊還有沒有位子。', opts: [
    { label: '幫他辦調動', icon: 'recruit', kind: 'buff', lines: ['一位同事加入（隨機）', '全員 SP －15%'], ok: canJoin, go: run => { const id = joinRandom(run); if (!id) return '名冊已經滿了'; spAll(run, -.15); return `調動單九張，每張都要蓋章。${NAME[id]}總算不用再暫時支援`; } },
    { label: '聽他講這層的事', icon: 'up_dossier', kind: 'buff', lines: ['下一場：敵方攻擊 －15%'], go: run => { nextAdd(run, { down: .15 }); return '待了三年，這層樓誰會在幾點發火，他比誰都清楚'; } }] },
  c2_hl_reject: { name: '第七次退件', map: 'hell', text: '離職申請第七次被退件，這次的理由是「字跡過於堅定」。', opts: [
    { label: '重寫一份', icon: 'up_learn', kind: 'buff', lines: ['全員 SP －20%', '隨機一招升級成＋'], ok: canTrain, go: run => { spAll(run, -.2); return `寫到第八遍手都熟了。${trainMsg(run)}`; } },
    { label: '拿退件單去集點', icon: 'gift', kind: 'item', lines: ['隨機一件稀有道具'], go: run => `集滿七張退件單可以換贈品。換到${giveItem(run, pickN(run, ITEM_RARE, 1)[0])}` },
    { label: '當場撕掉', icon: 'up_tempo', kind: 'buff', lines: ['下一場：氣勢 ＋25'], go: run => { nextAdd(run, { mo: 25 }); return '撕得很小聲，但是很過癮'; } }] },
  c2_hl_elevator: { name: '只往下的電梯', map: 'hell', text: '這部電梯的按鈕只有往下。裡面貼著公告：「往上請走樓梯。樓梯維修中。」', opts: [
    { label: '硬走樓梯', icon: 'bo_atk', kind: 'buff', lines: ['全員 HP －15%', '全員攻擊力 ＋5%'], go: run => { hpAll(run, -.15); run.atk *= 1.05; return '樓梯少了幾階，剩下的用跳的。跳上來的人脾氣都不太好'; } },
    { label: '搭電梯休息', icon: 'clock', kind: 'rest', lines: ['報帳額度 －15', '全員 SP ＋50%'], ok: run => run.coin >= 15, go: run => { run.coin -= 15; spAll(run, .5); return '電梯很舒服，還有背景音樂。收費標準貼在角落，字很小'; } }] },
  c2_hl_mealticket: { name: '加班費改發餐券', map: 'hell', text: '地下分公司不發加班費，改發餐券。餐券只能在地下七樓的員工餐廳用，餐廳只開到五點。', opts: [
    { label: '五點前衝下去', icon: 'up_bento', kind: 'item', lines: ['全員 HP －10%', '雞排便當 ＋1', '珍珠奶茶 ＋1'], go: run => { hpAll(run, -.1); giveItem(run, 'bento'); giveItem(run, 'tea'); return '四點五十八分衝到櫃台，阿姨已經在收了，還是包了一份'; } },
    { label: '拿去跟同事換', icon: 'it_bag', kind: 'item', lines: ['隨機兩件戰術道具'], go: run => `跟同事換到${give2(run, ITEM_COMMON)}。餐券對方也用不掉` },
    { label: '折現', icon: 'up_coin', kind: 'buff', lines: ['報帳額度 ＋40'], go: run => { run.coin += 40; return '會計說折現要扣手續費、行政費和折現費。居然還有剩'; } }] },
  c2_hl_barter: { name: '一物換一物', map: 'hell', text: '地下總務不收額度，只收東西。櫃台的牌子寫著：「一物換一物，換了不退。」', opts: [
    { label: '拿強化去換', icon: 'up_recycle', kind: 'buff', lines: ['失去一個隨機強化', '隨機一個核心強化'], ok: run => run.picks.some(k => LOSABLE.includes(k)) && canUp(run, 3), go: run => { const lost = loseRelic(run), u = upMsg(run, 3); return `「${lost ? UPGRADES[lost].name : '舊東西'}」換成「${u || '一張收據'}」。總務說這叫資產活化`; } },
    { label: '拿便當去換', icon: 'it_bag', kind: 'item', lines: ['雞排便當 －1', '隨機兩件稀有道具'], ok: run => run.items.bento >= 1, go: run => { run.items.bento -= 1; return `總務聞了一下便當，很乾脆地推出${give2(run, ITEM_RARE)}`; } },
    { label: '看看就好', icon: 'rest', kind: 'rest', lines: ['全員 SP ＋20%'], go: run => { spAll(run, .2); return '逛了一圈，什麼都沒換。光是不用填單就覺得輕鬆'; } }] },
  // ── 鏡像內戰 ──
  c2_mr_clockin: { name: '分身幫你打卡', map: 'mirror', text: '你的數位分身每天八點五十九分準時打卡，比你早十一分鐘。人資來信，建議你「向它看齊」。', opts: [
    { label: '比它更早到', icon: 'bo_atk', kind: 'buff', lines: ['全員 SP －25%', '全員攻擊力 ＋4%'], go: run => { spAll(run, -.25); run.atk *= 1.04; return '八點五十八分打卡。贏了一分鐘，代價是少睡一小時'; } },
    { label: '讓它繼續代打', icon: 'up_nap', kind: 'rest', lines: ['報帳額度 －15', '全員 SP ＋40%'], ok: run => run.coin >= 15, go: run => { run.coin -= 15; spAll(run, .4); return '每天多睡十一分鐘。分身的電費算你的，不過值得'; } }] },
  c2_mr_meeting: { name: '分身代開會', map: 'mirror', text: '會議邀請上寫著「本人或分身擇一出席即可」。你的分身已經先按了接受。', opts: [
    { label: '跟去旁聽', icon: 'up_dossier', kind: 'buff', lines: ['全員 SP －15%', '下一場：敵方攻擊 －15%'], go: run => { spAll(run, -.15); nextAdd(run, { down: .15 }); return '坐在自己的分身後面聽了一小時，它的習慣動作全記下來了'; } },
    { label: '讓分身去', icon: 'up_nap', kind: 'heal', lines: ['全員 HP ＋20%', '全員 SP ＋20%'], go: run => { hpAll(run, .2); spAll(run, .2); return '分身開會，本人補眠。它寫的會議紀錄比你自己寫的還清楚'; } }] },
  c2_mr_review: { name: '分身考績甲等', map: 'mirror', text: '考績出來了。你的分身拿甲等，評語是「配合度高，從不請假」；你拿乙等。', opts: [
    { label: '去申訴', icon: 'up_coin', kind: 'buff', lines: ['全員 SP －20%', '報帳額度 ＋45'], go: run => { spAll(run, -.2); run.coin += 45; return '附了十二頁佐證去申訴。考績沒改，倒是補發了一筆獎金'; } },
    { label: '偷看它的工作紀錄', icon: 'up_learn', kind: 'buff', lines: ['全員 HP －12%', '隨機一招升級成＋'], ok: canTrain, go: run => { hpAll(run, -.12); return `原來它只是比較仔細。${trainMsg(run)}`; } },
    { label: '算了，它也是我', icon: 'up_morale', kind: 'buff', lines: ['每場開場氣勢 ＋8'], go: run => { run.moStart += 8; return '這樣想的話，等於自己也拿了甲等'; } }] },
  c2_mr_backup: { name: '分身備份日', map: 'mirror', text: '資訊部通知：今天是分身備份日，本人必須在場，保持不動四十分鐘。', opts: [
    { label: '偷改分身設定', icon: 'up_weakpoint', kind: 'buff', lines: ['全員 SP －20%', '下一場：敵人 HP －15%'], go: run => { spAll(run, -.2); nextAdd(run, { foeHp: .85 }); return '趁備份的時候，把它的「積極度」往下調了兩格'; } },
    { label: '順便備份自己', icon: 'it_usb', kind: 'item', lines: ['報帳額度 －40', '救援隨身碟 ＋1'], ok: run => run.coin >= 40, go: run => { run.coin -= 40; giveItem(run, 'usb'); return '隨身碟要自費。裡面存了一份還沒被改過的自己'; } },
    { label: '乖乖坐好', icon: 'clock', kind: 'heal', lines: ['全員 HP ＋30%'], go: run => { hpAll(run, .3); return '四十分鐘不能動也不能回訊息，難得可以理直氣壯地發呆'; } }] },
  c2_mr_hallway: { name: '走廊上的自己', map: 'mirror', text: '走廊上迎面走來你自己。兩邊同時說了不好意思，又同時往同一邊讓。', opts: [
    { label: '搶先報出暗號', icon: 'up_dice', kind: 'buff', lines: ['一半機會：全員攻擊力 ＋6%', '一半機會：全員 SP －20%'], go: run => { if (run.rand() < .5) { run.atk *= 1.06; return '說出一件只有本人才知道的事，它愣住了。贏的感覺真好'; } spAll(run, -.2); return '它也知道。兩邊對了半小時的答案，沒有結果'; } },
    { label: '請它喝咖啡', icon: 'up_dossier', kind: 'buff', lines: ['黑咖啡 －1', '下一場：氣勢 ＋20', '下一場：前排護盾 ＋500'], ok: run => run.items.coffee >= 1, go: run => { run.items.coffee -= 1; nextAdd(run, { mo: 20, ward: 500 }); return '它喝咖啡的口味跟你一樣。聊開了，分身的班表也到手了'; } },
    { label: '低頭快步通過', icon: 'bo_hp', kind: 'heal', lines: ['全員 HP ＋15%'], go: run => { hpAll(run, .15); return '沒有眼神接觸，就不算遇到'; } }] },
});
export const eventOk = (run, key, i) => { const o = EVENTS[key] && EVENTS[key].opts[i]; return !!o && (!o.ok || o.ok(run)); };
export function applyEvent(run, key, i) { return eventOk(run, key, i) ? EVENTS[key].opts[i].go(run) : null; }
export function redo(s, e) { if (!Array.isArray(e)) return null; const [k, id, a, b] = e; if (!HEROES.includes(id) || !alive(s, id)) return null; const foe = t => typeof t === 'string' && SLOTS_ALL().includes(t) && alive(s, t);
  if (k === 'a') return foe(a) && id !== s.back ? doAttack(s, id, a) : null; if (k === 'd') return doDefend(s, id); if (k === 'c') return id === s.back ? doCheer(s, id) : null; if (k === 'u') return canUlt(s, id) ? doUlt(s, id) : null; if (k === 'w') return doSwap(s, id, a); if (k === 'x') return canSuper(s, id) ? doSuper(s, id) : null;
  if (k === 'i') return ITEMS[a] && s.items[a] > 0 && itemsLeft(s) > 0 ? doItem(s, id, a, b) : null;
  if (k === 's') { const sk = (SKILLS[id] || []).find(x => x.key === a); return sk && knows(s, id, a) && skillOk(s, id, sk) ? doSkill(s, id, a, b ?? undefined) : null; }
  if (k === 'n') { const U = UNITES.find(x => x.key === a); return U && uniteOk(s, id, U) ? doUnite(s, id, a, b ?? undefined) : null; } return null; }
const SLOTS_ALL = () => ['boss', ...MINIONS];
export const mulberry = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

// 報帳處（採買站）：打贏戰鬥會拿到「報帳額度」（run.coin：一般 40、菁英 70、頭目 90），在採買站花掉。一站賣三樣：一個小物、一份補給包（奶茶、咖啡、便當各一）、一次特訓
// 職位：開局選一個，整輪有效。[名字, 好處, 限制, 一句話]
export const JOBS = {      // 11/24 改版（使用者：「每次看了都覺得那就都不要代理好了」）：好處要明顯、能帶出打法；限制改成改變操作，不單純扣數值
  fire: ['救火組長', '每場戰鬥第一次用招式不花 SP，傷害 ＋40%；開局有泡棉膠帶、散會通知各一', '第一回合不能防禦或換人', '先滅火，檢討等一下。'],
  welfare: ['福利委員', '每回合第一次補血，被補到的人再獲得 400 護盾；開局多一杯奶茶', '奶茶、咖啡要給別人喝（前排只剩自己時例外）', '有吃有保庇。'],
  risk: ['風控專員', '每回合第一個防禦的人多拿 400 護盾，氣勢 ＋8；開局有輕便雨衣、降噪耳塞各一', '前排沒人有護盾時，放奧義要多花 10 氣勢', '這筆風險我先擋。'],
  window: ['專案窗口', '打中弱點的傷害再高一些；每回合前三次打中弱點，出手的人 SP ＋8', '同一個人不能連續兩回合用同一招', '找對窗口，少跑三樓。'],
  buyer: ['採購主任', '開局有 50 點報帳額度、訂書機與螢光筆各一；道具打 75 折；報帳處的核心固定是道具類（急件快遞或回收分類）', '報帳處只能買道具類核心，不能買其他強化', '這個我有拿到價。'],
  hr: ['人資專員', '開局從三位同事中挑一位同行', '名冊最多 5 人', '人先補齊，事情再說。'],
  host: ['會議主持', '每場戰鬥開始時氣勢 ＋20；每場第一次放奧義後，前排全員 SP ＋20', '第一回合不能放奧義', '好，直接進重點。'],
  edu: ['教育委員', '主角一開始就會全部招式，還能升級一招；特訓站可以升級兩招', '過關獎勵的道具包換成招式升級', '學起來就是你的。'],
  staff: ['一般職員', '開局有 30 點報帳額度，多一杯珍珠奶茶', '沒有限制', '照自己的步調。'],
  duty: ['值班主任', '護盾量 ＋35%', '戰鬥中的回復量 －20%', '問題先擋著，明天再說。'] };
export const JOB_OLD = ['duty'], JOB_PLAIN = 'staff', JOB_KIT = { fire: ['tape', 'notice'], risk: ['poncho', 'earplug'], buyer: ['stapler', 'highlighter'] };      // 職位交接包（11/24 GPT 第三輪）      // duty：舊存檔用，不再出現；staff：一般職員，固定放在第四張
// 開局給三個職位挑（沒有採買站的地圖不出採購主任）
export function offerJobs(rand = Math.random, map = 'office') { const pool = Object.keys(JOBS).filter(k => !JOB_OLD.includes(k) && k !== JOB_PLAIN && (k !== 'buyer' || (MAPS[map] || []).some(fl => fl.some(nd => nd.type === 'shop')))); for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; } return pool.slice(0, 3); }
export const rosterMax = run => run && run.job === 'hr' ? 5 : 6;
// 職位的限制（給畫面把按鈕灰掉、說原因；規則也照這個擋）
export const jobBlock = (s, what) => { const j = s.run.job; if (j === 'fire' && s.round <= 1 && (what === 'defend' || what === 'swap')) return '救火組長：第一回合不能防禦、換人';
  if (what === 'ult' && j === 'host' && s.round <= 1) return '會議主持：第一回合不能放奧義'; return null; };
export const mergeOn = s => has(s, 'merge') && s.ultHot === 1 && !s.mergeDone;      // 併案處理：上一位同伴剛放完奧義，這回合還沒用過半價
export const ultCost = s => Math.ceil((ultMo(s.run) + (s.run.job === 'risk' && !FRONT.some(h => alive(s, h) && s.ward[h] > 0) ? 10 : 0)) * (mergeOn(s) ? .5 : 1));      // 風控專員：沒人帶護盾，奧義貴 10
export const skillBlock = (s, id, key) => s.run.job === 'window' && s.lastSk && s.lastSk[id] && s.lastSk[id][0] === key && s.lastSk[id][1] === s.round - 1 ? '專案窗口：上回合用過這招' : null;
const jobDmg = (s, o, wk) => s.run.job === 'window' && wk ? 1.08 : 1;
const jobHeal = s => s.run.job === 'duty' ? .8 : 1, jobWard = s => s.run.job === 'duty' ? 1.35 : 1;
// ---------- 商店（11/24 改版，使用者：福利社跟地圖上的報帳處要有差異，例如半價）----------
// 福利社（行程表上隨時開）：只賣道具、原價；每一站合計最多買兩件，便當每張地圖一件；另有兩款這一站到貨的普通戰術道具。
// 報帳處（要走到那一站）：普通道具半價、三款稀有道具（偶爾有特級）、進階強化 90、核心強化 150、特訓 45、素質 ＋1、內部調派、換一格強化。
// 加班等級 6：福利社每站只能買一件（storeMax）；等級 8：報帳處的強化漲價（OT_UP）
export const PRICE = { up2: 90, up3: 150, train: 45, reroll: 20, draw: 120, sign: 25 }, STORE_MAX = 2, OT_UP = { up2: 30, up3: 50 }, storeMax = run => run && run.ot >= 6 ? 1 : STORE_MAX;
// 戰前加簽（11/24 GPT 第三輪）：報帳處每次來能買一張，只限下一場、不能累積，開場自動生效
// 現場加辦（11/24 GPT 第三輪）：一般戰三成機會多一個可選目標，做到了戰後多拿一件普通戰術道具；沒做到沒有懲罰
export const TASKS = ['help', 'tools', 'spare'], TASK = { help: ['跨科支援', '兩位不同的同事各用一次道具'], tools: ['工具實測', '用兩種不同的道具'], spare: ['留有餘裕', '打贏時沒人倒下，氣勢至少 40'] };
export const taskDone = s => !!s.task && (s.task === 'help' ? new Set(s.itemBy).size >= 2 : s.task === 'tools' ? new Set(s.itemKinds).size >= 2 : FRONT.every(h => alive(s, h)) && s.mo >= 40);
export const SIGNS = { ward: ['安全加簽', '下一場戰鬥開始，前排全員獲得 900 護盾', { ward: 900 }], mo: ['提案加簽', '下一場戰鬥開始，氣勢 ＋20', { mo: 20 }], down: ['稽核加簽', '下一場戰鬥開始，敵方全體攻擊力 －20%（兩次行動）', { down: .2 }] };
export const STORE = { tea: 25, coffee: 30, bento: 60, draw: 120 }, BOOST = { atk: ['攻擊', '全隊攻擊力 ＋5%'], def: ['防禦', '全隊受到的傷害 －4%'], hp: ['體力', '全隊 HP 上限 ＋6%'], spd: ['速度', '全隊速度 ＋5%'], mo: ['氣勢', '每場開場氣勢 ＋6'] }, BOOST_MAX = 5;
// 體力、速度是直接改 STAT（跟「特休」一樣），所以讀檔時要照買過的次數重算（loadRun）
function boostStat(k) { for (const id of ALL) { if (id === 'vivi') continue; if (k === 'hp') STAT[id].hp = Math.round(STAT[id].hp * 1.06); else if (k === 'spd') STAT[id].spd = Math.round(STAT[id].spd * 1.05); } }
export const boostLv = (run, k) => (run.boost || {})[k] || 0, boostPrice = (run, k) => 60 + 30 * boostLv(run, k);
export const drawPool = run => ALL.filter(id => id !== 'vivi' && !run.roster.includes(id) && id !== run.guestLeft);
const pickN = (run, pool, n) => { const p = pool.slice(); for (let i = p.length - 1; i > 0; i--) { const j = Math.floor(run.rand() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; } return p.slice(0, n); };
// 福利社這一站的貨（記在 run.store[樓層]，重開遊戲還是同一批）
export function storeStock(run) { const o = run.store || (run.store = {}); const st = o[run.floor]; if (st && Array.isArray(st.tac) && Number.isInteger(st.n)) return st; return (o[run.floor] = { tac: pickN(run, ITEM_COMMON, 2), n: 0, sold: [] }); }
export const storeLeft = run => Math.max(0, storeMax(run) - storeStock(run).n);
export const storeList = run => ['tea', 'coffee', 'bento', ...storeStock(run).tac];
export const storeOk = (run, what) => { const st = storeStock(run); if (!ITEMS[what] || !storeList(run).includes(what) || storeLeft(run) <= 0) return false; if (what === 'bento' && (run.bentoMap || 0) >= 1) return false; if (st.tac.includes(what) && st.sold.includes(what)) return false; return run.coin >= itemCost(run, what, 'store'); };
export function storeBuy(run, what) { if (!storeOk(run, what)) return null; const st = storeStock(run); run.coin -= itemCost(run, what, 'store'); run.items[what] = (run.items[what] || 0) + 1; st.n++; st.sold.push(what); if (what === 'bento') run.bentoMap = (run.bentoMap || 0) + 1; return { item: what }; }
// 名冊滿的時候調來的人：who＝要回公司的那位（不能是主角）；不給 who＝讓新來的回去（錢不退）
export function storeSettle(run, who) { const id = run.drawPend; if (!id) return null; if (!who) { run.drawPend = null; return { declined: id }; } if (who === run.starter || !run.roster.includes(who)) return null; const gone = joinOrSwap(run, id, who); if (gone === null) return null; run.drawPend = null; return { joined: id, gone }; }
export const coinFor = nd => 40 + (nd.tag === '菁英' ? 30 : 0) + (nd.tag === '頭目' || nd.tag === '魔王' ? 50 : 0);
// 報帳處這一站的貨（run.shop[樓層]）。cheap：半價的兩格（一格奶茶或咖啡、一格普通戰術道具，便當偶爾取代）；rare：三款稀有道具（兩成機會其中一格換成特級）；up2／up3：公開的進階、核心強化
const upPick = (run, tier, not = []) => { const p = Object.keys(UPGRADES).filter(k => upOk(run, k) && UPGRADES[k].tier === tier && !not.includes(k)); return p.length ? p[Math.floor(run.rand() * p.length)] : null; };
export function shopStock(run) { const o = run.shop || (run.shop = {}); const st = o[run.floor]; if (st && Array.isArray(st.rare) && Array.isArray(st.cheap)) return st;
  const cheap = [run.rand() < .5 ? 'tea' : 'coffee', pickN(run, ITEM_COMMON, 1)[0]]; if (run.rand() < .2) cheap[0] = 'bento';
  const rare = pickN(run, ITEM_RARE, 3); if (run.rand() < .2) rare[rare.length - 1] = pickN(run, ITEM_SPECIAL, 1)[0];
  const buyerCore = run.job === 'buyer' ? ['express', 'recycle'].find(k => upOk(run, k)) || null : undefined;      // 採購主任：核心格固定是道具類核心
  return (o[run.floor] = { cheap, rare, up2: upPick(run, 2), up3: buyerCore !== undefined ? buyerCore : upPick(run, 3), sold: [], rerolled: false }); }
// what：'cheap0'、'cheap1'、'rare0'～'rare2'、'up2'、'up3'、'train'（arg＝[id, key]）、'boost'（arg＝素質）、'draw'、'reroll'（arg＝'up2' 或 'up3'）
export const shopItem = (st, what) => { const m = /^(cheap|rare)(\d)$/.exec(what); return m ? st[m[1]][+m[2]] || null : null; };
export function shopPrice(run, what, arg) { const st = shopStock(run), it = shopItem(st, what); if (it) return itemCost(run, it, 'shop'); if (what === 'up2' || what === 'up3' || what === 'train' || what === 'reroll' || what === 'draw' || what === 'sign') return PRICE[what] + ((run.ot >= 8 && OT_UP[what]) || 0); if (what === 'boost') return BOOST[arg] ? boostPrice(run, arg) : null; return null; }
export function shopOk(run, what, arg) { const st = shopStock(run), p = shopPrice(run, what, arg); if (p == null || run.coin < p) return false; if (what !== 'reroll' && st.sold.includes(what)) return false;
  if (what === 'up2' || what === 'up3') return !!st[what] && (run.job !== 'buyer' || ['express', 'recycle'].includes(st[what])) && upOk(run, st[what]);
  if (what === 'reroll') return run.job !== 'buyer' && !st.rerolled && (arg === 'up2' || arg === 'up3') && !st.sold.includes(arg) && !!upPick(run, arg === 'up2' ? 2 : 3, [st[arg]]);
  if (what === 'train') return !arg || !isPlus(run, arg[0], arg[1]); if (what === 'boost') return !!BOOST[arg] && boostLv(run, arg) < BOOST_MAX;
  if (what === 'draw') return !run.drawPend && drawPool(run).length > 0 && swapOut(run) !== null; if (what === 'sign') return !!SIGNS[arg] && !(run.next && run.next.sign); return !!shopItem(st, what); }
export function buy(run, what, arg) { if (!shopOk(run, what, arg)) return false; const st = shopStock(run), p = shopPrice(run, what, arg), it = shopItem(st, what); let res = true;
  if (it) run.items[it] = (run.items[it] || 0) + 1;
  else if (what === 'up2' || what === 'up3') applyUpgrade(run, st[what]);
  else if (what === 'train') { if (!arg) return false; applyTrain(run, arg[0], arg[1]); }
  else if (what === 'boost') { (run.boost || (run.boost = {}))[arg] = boostLv(run, arg) + 1; if (arg === 'atk') run.atk *= 1.05; else if (arg === 'def') run.def *= .96; else if (arg === 'hp') { const old = Object.fromEntries(run.roster.map(id => [id, STAT[id].hp])); boostStat('hp'); for (const id of run.roster) if (id !== 'vivi' && run.hp[id] > 0) run.hp[id] += STAT[id].hp - old[id]; } else if (arg === 'spd') boostStat('spd'); else run.moStart += 6; }
  else if (what === 'draw') { const pool = drawPool(run), id = pool[Math.floor(run.rand() * pool.length)]; if (run.roster.length < rosterMax(run)) { join(run, id); res = { joined: id }; } else { run.drawPend = id; res = { pend: id }; } }
  else if (what === 'reroll') { st[arg] = upPick(run, arg === 'up2' ? 2 : 3, [st[arg]]); st.rerolled = true; }
  else if (what === 'sign') nextUp(run, { ...SIGNS[arg][2], sign: arg });
  run.coin -= p; if (what !== 'reroll') st.sold.push(what); return res; }
// 菁英詞綴：每一場菁英戰抽一條（記在 run.affix[樓層]，行程表上先看得到）：[名字, 規則, 打贏多拿什麼]
export const AFFIX = { late: ['加班中', '敵人攻擊力 ＋20%', '多拿一個隨機強化'], armor: ['公文護體', '每個敵人開場有 600 護盾', '隨機一個招式升級成＋'], rush: ['急件插隊', '第一回合最快的敵人最先動', '黑咖啡 ＋1'], toxic: ['帶毒附件', '被小兵打中會中毒', '雞排便當 ＋1'], crunch: ['連夜趕件', '第三回合起敵人攻擊力 ＋25%', '多拿一個隨機強化'],
  // 第二批（12/10）：每一條逼玩家換一種打法——少靠道具、少按普攻、第一回合先鋪陳、省著用 SP、不要一隻一隻收
  audit: ['用品稽核', '道具的傷害、回復、護盾只剩六成', '隨機一件稀有道具'], retort: ['會回嘴', '普通攻擊打中敵人，自己掉 8% HP', '隨機一個招式升級成＋'], brief: ['先開會再說', '第一回合敵人受到的傷害減半', '提神飲料 ＋1'],
  drowsy: ['剛打完卡', '開場前排全員 SP 只剩一半', '多拿一個隨機強化'], rally: ['替同事出頭', '每少一個敵人，其他敵人攻擊 ＋15%', '多拿一個隨機強化'] };
export const rallyK = s => s.affix === 'rally' ? 1 + .15 * Math.min(3, MINIONS.filter(m => !alive(s, m)).length) : 1;      // 替同事出頭：小兵倒幾個就加幾層（最多三層；被叫回來就少一層）
export const affixOf = (run, floor = run.floor, nd = run.node) => nd && nd.tag === '菁英' ? (run.affix || {})[floor] || null : null;
// 加班等級（通關後解鎖的難度，0～5，往上累加）：每一級多一條對我方不利的規則
export const OVERTIME = [['用品要登記', '每場戰鬥最多用兩次道具'], ['先過行政關', '一般敵人開場各有 600 護盾'], ['急件插隊', '每場戰鬥第一回合，最快的小兵最先動'], ['特休打對折', '休息站只回復兩成五 HP'], ['主管已讀不理', '頭目只有第一次理虧會取消行動'],
  // 6～8（12/10）：跟 11/24 改版的福利社、三格獎勵、報帳處有關
  ['零用金凍結', '福利社每站只能買一件'], ['獎勵照表發放', '過關獎勵不能「換一組」'], ['請購要加簽', '報帳處的進階強化 120 點、核心強化 200 點']];
export const OT_MAX = OVERTIME.length;
// ---------- 一輪遊戲的進度 ----------
// starter：開局選的人；skill：三選一的招式。沒給就用舊的五人隊（影片與舊測試用）。
// 週目（11/21 使用者定）：二週目敵人的血與攻擊 ×1.8、開局多帶一位上一輪的同事；三週目 ×2.5（原本 2，同一天改的）、多帶一位再加 Vivi。通關一個週目才開下一個（記在 game.js 的 PREF.cyc）
export const CYCLE_K = [1, 1.8, 2.5], CYCLE_MAX = CYCLE_K.length, cycK = run => CYCLE_K[((run && run.cycle) || 1) - 1] || 1, CYCLE_SP = 2, CYCLE_ITEMS = 2, cycSp = run => run && run.cycle >= 2 ? CYCLE_SP : 1,      // 二週目起（11/21 使用者）：普攻、防禦回的 SP 加倍，開局道具數量加倍
   CYCLE_NAME = ['一週目', '二週目', '三週目'];
export function newRun(rand = Math.random, starter = null, skill = null, map = 'office', ot = 0, job = null, cycle = 1, carry = []) {
  for (const id in BASE) Object.assign(STAT[id], BASE[id]); useMap(map);
  const run = { rand, map: MAPS[map] ? map : 'office', floor: 0, node: MAP[0][0], path: [], offers: {}, events: {}, tally: { brk: 0, ult: 0, fights: 0 }, atk: 1, def: 1, moStart: MO.start, items: {}, hp: {}, sp: {}, skills: {}, roster: [], starter, picks: [], rounds: 0, summons: 0, alt: {}, plus: [], next: null, affix: {}, coin: 0, shop: {}, ot: Math.max(0, Math.min(OT_MAX, ot | 0)), job: JOBS[job] ? job : null, guest: null, back: null, cycle: Math.max(1, Math.min(CYCLE_MAX, cycle | 0 || 1)), carry: [], store: {}, bentoMap: 0, drawPend: null, boost: Object.fromEntries(Object.keys(BOOST).map(k => [k, 0])) };
  for (const fl of MAP) for (const nd of fl) if (nd.pool) run.alt[nd.stage] = nd.pool[Math.floor(rand() * nd.pool.length)];
  for (const k in ITEMS) run.items[k] = (ITEMS[k].n || 0) * (run.cycle >= 2 ? CYCLE_ITEMS : 1);
  if (starter) { join(run, starter); run.skills[starter] = [skill || SKILLS[starter][0].key, START2[starter]].filter(Boolean); } else for (const id of ['kui', 'kevin', 'jie', 'mi', 'vivi']) join(run, id);
  if (starter && run.job) { const j = run.job; if (j === 'edu') { run.skills[starter] = SKILLS[starter].map(k => k.key); const k = run.skills[starter].find(q => !isPlus(run, starter, q) && q !== skill); if (k) applyTrain(run, starter, k); } else if (j === 'buyer') run.coin = 50; else if (j === 'host') run.moStart += 20; else if (j === 'welfare') run.items.tea++; else if (j === 'staff') { run.coin = 30; run.items.tea++; } for (const k of JOB_KIT[j] || []) run.items[k]++; }      // 人資專員的同事由畫面讓玩家挑（hrOffer／join）

  if (starter && run.cycle >= 2) { const c = (Array.isArray(carry) ? carry : []).find(id => ALL.includes(id) && id !== 'vivi' && id !== starter && !run.roster.includes(id)); if (c && join(run, c)) run.carry.push(c); if (run.cycle >= 3 && join(run, 'vivi')) run.carry.push('vivi'); }
  return run;
}
// 加入名冊（滿血滿 SP、會全部招式）
export function join(run, id) { if (run.roster.includes(id) || run.roster.length >= rosterMax(run)) return false; run.roster.push(id); run.hp[id] = STAT[id].hp; run.sp[id] = STAT[id].sp; run.skills[id] = SKILLS[id].map(k => k.key); return true; }
// 第一場的陪打：沒被選的那位主角先同行（run.guest），打贏第一場就離隊（endStage），之後還是可能在招募站遇到
export const hrOffer = run => { const p = ALL.filter(id => id !== 'vivi' && !run.roster.includes(id) && !STARTERS.includes(id)); for (let i = p.length - 1; i > 0; i--) { const j = Math.floor(run.rand() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; } return p.slice(0, 3); };
export const guestOf = starter => STARTERS.find(id => id !== starter) || null;
export function addGuest(run) { const g = run.starter && guestOf(run.starter); if (!g || run.map === 'rush' || run.cycle >= 2 || run.floor !== 0 || run.tally.fights > 0 || run.roster.includes(g) || !join(run, g)) return null; run.guest = g; return g; }
const leave = (run, id) => { run.roster.splice(run.roster.indexOf(id), 1); delete run.hp[id]; delete run.sp[id]; delete run.skills[id]; run.plus = (run.plus || []).filter(p => !String(p).startsWith(id + ':')); };
// 名冊滿了還要帶人：joinOrSwap 的 who＝玩家指定誰離隊；沒指定就換掉名冊最後一位（主角不會被換掉）。回傳被換掉的人（沒滿就是 ''）；帶不了回傳 null
export const swapOut = run => run.roster.length < rosterMax(run) ? '' : [...run.roster].reverse().find(h => h !== run.starter) || null;
export function joinOrSwap(run, id, who) { if (run.roster.includes(id)) return null; const out = run.roster.length >= rosterMax(run) && who && who !== run.starter && run.roster.includes(who) ? who : swapOut(run); if (out === null) return null; if (out) { run.roster.splice(run.roster.indexOf(out), 1); delete run.hp[out]; delete run.sp[out]; delete run.skills[out]; run.plus = (run.plus || []).filter(p => !String(p).startsWith(out + ':')); } return join(run, id) ? out : null; }
// 事件裡「有人想加入」：隨機帶一位還沒同行的同事（名冊滿了就沒有）
export function joinRandom(run) { const p = ALL.filter(id => !run.roster.includes(id)); if (!p.length || run.roster.length >= rosterMax(run)) return null; const id = p[Math.floor(run.rand() * p.length)]; return join(run, id) ? id : null; }
// 後排（v0.32）：上場＝前排最多四人＋後排一人。後排不會被打，也不能自己攻擊（合體技例外：站後排照樣能一起放、照樣出手）。
// Vivi 只能站後排，而且只有應援和奧義（老闆不做那麼多事）；鼠仙女、小蝶、茶茶可以站前排或後排，站後排時只能應援、用 BACK_SKILLS 裡的輔助招式、道具、奧義。
// run.back＝玩家指定站後排的人；沒指定而名冊裡有 Vivi，就是 Vivi
export const BACKERS = ['vivi', 'fairy', 'wu', 'cha'], BACK_SKILLS = { vivi: ['rehire'], fairy: ['mice', 'wand', 'snacks', 'rally', 'cheese'], wu: ['encore', 'dance', 'cooldown'], cha: ['push', 'cheer'] };
export const backOf = run => run.back && BACKERS.includes(run.back) && run.roster.includes(run.back) ? run.back : run.roster.includes('vivi') ? 'vivi' : null;
export function setBack(run, id) { if (id == null) { run.back = null; return true; } if (!BACKERS.includes(id) || !run.roster.includes(id) || id === run.starter) return false; run.back = id; return true; }
// 上場的人：名冊前四個（至少要有一個不是 Vivi 的人）
export function active(run) { const b = backOf(run), front = run.roster.filter(id => id !== b && id !== 'vivi').slice(0, 4); return b ? [...front, b] : front; }      // 前排在前、後排放最後
// 名冊裡把第 i 個往前（d=-1）或往後（d=1）移
export function reorder(run, i, d) { const j = i + d; if (j < 0 || j >= run.roster.length) return false; [run.roster[i], run.roster[j]] = [run.roster[j], run.roster[i]]; return true; }
// 這一層現在走得到哪幾站（看上一層選的那一站的 to）
export const reachable = run => { const fl = MAP[run.floor] || [], prev = run.floor > 0 && MAP[run.floor - 1][run.path[run.floor - 1]]; return prev && prev.to ? prev.to.filter(i => fl[i]) : fl.map((_, i) => i); };
export const enterNode = (run, i) => { run.node = MAP[run.floor][i]; run.path[run.floor] = i; const pre = run.node.pre; if (pre) { if (pre.hp) hpAll(run, pre.hp); if (pre.sp) spAll(run, pre.sp); if (pre.mo) nextUp(run, { mo: (run.next && run.next.mo || 0) + pre.mo }); } return run.node; };      // pre＝尾牙篇關鍵戰的入場準備
export const isFinal = run => run.floor >= MAP.length - 1;
// 這一層的站有沒有要先決定的人選（招募的兩個候選、救援戰救誰）；到這一層時抽好，玩家選之前就看得到
export function prepare(run) { const fl = MAP[run.floor]; if (!fl || run.offers[run.floor]) return; const o = run.offers[run.floor] = {};
  if (fl.some(nd => nd.tag === '菁英') && !(run.affix || (run.affix = {}))[run.floor]) { const ks = Object.keys(AFFIX); run.affix[run.floor] = ks[Math.floor(run.rand() * ks.length)]; }
  if (fl.some(nd => nd.type === 'event') && !run.events[run.floor]) { const used = Object.values(run.events), pool = Object.keys(EVENTS).filter(k => !used.includes(k) && (!EVENTS[k].map || EVENTS[k].map === run.map)); { const rec = pool.filter(k => EVENTS[k].recruit), own = pool.filter(k => EVENTS[k].map), r = run.rand(), few = run.roster.length < 5, from = rec.length && few && r < .35 ? rec : own.length && r < (few ? .7 : .35) ? own : pool; run.events[run.floor] = from[Math.floor(run.rand() * from.length)]; } }      // 人還不多：三成五是招募事件；這張地圖有專屬事件的話再三成五抽專屬的；其餘隨機
  const pool = () => { const p = ALL.filter(id => !run.roster.includes(id) && !Object.values(o).flat().includes(id)); for (let i = p.length - 1; i > 0; i--) { const j = Math.floor(run.rand() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; } return p; };
  fl.forEach((nd, k) => { if (run.roster.length >= rosterMax(run) && nd.type !== 'recruit') return;      // 名冊滿了：救援戰不會多救人；招募站還是有人選（要帶就換掉名冊最後一位）
    if (nd.type === 'recruit') { const p = pool(), needs = !run.roster.some(id => ROLE[id] === '坦' || ROLE[id] === '補'), first = needs ? p.find(id => ROLE[id] === '坦' || ROLE[id] === '補') : p[0], second = p.find(id => id !== first && (!needs || ROLE[id] !== ROLE[first])); o[k] = [first, second, p.find(id => id !== first && id !== second)].filter(Boolean); if (run.roster.length === 1 && run.starter) { const mate = p.find(id => UNITES.some(u => u.who.length === 2 && u.who.includes(id) && u.who.includes(run.starter))); if (mate && !o[k].includes(mate)) o[k][o[k].length - 1] = mate; } }      // 招募盡量三選一（人不夠就少一點）
    else if (nd.rescue) { const p = pool(); if (p.length) o[k] = [p[0]]; } }); }
export const advance = run => { run.floor++; prepare(run); return run; };
// 打贏一場：把血和道具帶走，血補兩成五（倒下的人從兩成五站起來）、SP 補三成；救援戰救出的人加入（回傳他的名字代號）
// 把這一場的統計（理虧幾次、放了幾次奧義）加進這一輪；輸掉的那一場由畫面在結案時呼叫
export function addTally(s, run) { if (s.tallied) return; s.tallied = true; run.tally.brk += s.tally.brk; run.tally.ult += s.tally.ult; }
export function endStage(s, run) { for (const id of crew(run)) if (!HEROES.includes(id) && !(run.hp[id] > 0)) run.hp[id] = Math.round(STAT[id].hp * .25);      // 倒在候補區的人，打完也站起來（跟倒在場上的一樣回兩成五）
  for (const id of HEROES) { run.hp[id] = Math.min(STAT[id].hp, Math.max(0, s.hp[id]) + Math.round(STAT[id].hp * .25)); run.sp[id] = Math.min(STAT[id].sp, s.sp[id] + Math.round(STAT[id].sp * .3)); }
  addTally(s, run); run.tally.fights++;
  run.guestLeft = null; if (run.guest) { const g = run.guest; run.guest = null; if (run.roster.includes(g) && run.roster.length > 1 && g !== run.starter) { leave(run, g); run.guestLeft = g; } }
  run.lastLearn = null; if (run.starter && LEARN_AT.includes(run.tally.fights)) { const u = unlearned(run); if (u.length) { run.skills[run.starter].push(u[0]); run.lastLearn = u[0]; } }      // 主角邊打邊學：打贏第二、第四場各學會一招（不用等抽到「在職進修」）
  run.items = { ...s.items }; for (const k in run.node.bonus || {}) run.items[k] += run.node.bonus[k]; run.rounds += s.round; run.summons += s.summons;
  run.lastCoin = coinFor(run.node); run.coin = (run.coin || 0) + run.lastCoin;
  run.lastReward = null; { const af = s.affix; if (af === 'late' || af === 'crunch' || af === 'drowsy' || af === 'rally') { const k = randomRelic(run); if (k) run.lastReward = `詞綴獎勵：強化「${UPGRADES[k].name}」`; } else if (af === 'armor' || af === 'retort') { const t = randomTrain(run); if (t) run.lastReward = `詞綴獎勵：${NAME[t[0]]}的「${SKILLS[t[0]].find(k => k.key === t[1]).name}」升級成＋`; } else if (af === 'rush') { run.items.coffee++; run.lastReward = '詞綴獎勵：黑咖啡 ＋1'; } else if (af === 'toxic') { run.items.bento++; run.lastReward = '詞綴獎勵：雞排便當 ＋1'; } else if (af === 'audit') { run.lastReward = `詞綴獎勵：${giveItem(run, pickN(run, ITEM_RARE, 1)[0])} ＋1`; } else if (af === 'brief') { run.lastReward = `詞綴獎勵：${giveItem(run, 'tonic')} ＋1`; } }
  if (s.task && s.over === 'win' && taskDone(s)) { const k = pickN(run, ITEM_COMMON, 1)[0]; run.items[k] = (run.items[k] || 0) + 1; run.lastReward = (run.lastReward ? run.lastReward + '。' : '') + `加辦「${TASK[s.task][0]}」完成：${ITEMS[k].name} ＋1`; }
  const who = run.node.rescue && (run.offers[run.floor] || {})[run.path[run.floor]]; return who && join(run, who[0]) ? who[0] : null; }
// 茶水間：HP 回復一半、SP 補滿（名冊全員，候補也算）。回傳總共補了多少血
// 行程表上用道具（11/21 使用者：大地圖也要能回血）：珍珠奶茶補 HP、黑咖啡補 SP；雞排便當要有人倒下，行程表上沒有人是倒著的，所以用不到
export const mapItemTargets = (run, key) => { const it = ITEMS[key]; if (!it || it.revive || it.aim !== 'ally' || !(it.hp || it.sp) || !(run.items[key] > 0)) return []; return run.roster.filter(id => it.hp ? id !== 'vivi' && run.hp[id] > 0 && run.hp[id] < STAT[id].hp : run.sp[id] < STAT[id].sp); };
export function useMapItem(run, key, id) { if (!mapItemTargets(run, key).includes(id)) return null; const it = ITEMS[key]; run.items[key]--; const r = { key, id, heal: 0, spGain: 0 };
  if (it.hp) { r.heal = Math.min(Math.round(it.hp * jobHeal({ run })), STAT[id].hp - run.hp[id]); run.hp[id] += r.heal; } if (it.sp) { r.spGain = Math.min(it.sp, STAT[id].sp - run.sp[id]); run.sp[id] += r.spGain; } return r; }
export function rest(run) { let sum = 0; for (const id of run.roster) { if (id !== 'vivi') { const v = Math.min(STAT[id].hp - run.hp[id], Math.round(STAT[id].hp * (run.ot >= 4 ? .25 : .5))); run.hp[id] += v; sum += v; } run.sp[id] = STAT[id].sp; } return sum; }
export const LEARN_AT = [2, 4];
export const unlearned = run => run.starter ? SKILLS[run.starter].map(k => k.key).filter(k => !run.skills[run.starter].includes(k)) : [];
export function offerUpgrades(run) { const pool = Object.keys(UPGRADES).filter(k => upOk(run, k)); for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(run.rand() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; } return pool.slice(0, 3); }      // 舊的介面（事件、模擬器用）：隨機三個還能拿的強化
// ---------- 過關獎勵（11/24 改版）：三格各是不同類別——永久強化／隊伍成長／道具包，另外可以全部不要、領報帳額度 ----------
// 一般戰：強化普通八成、進階兩成；菁英：進階八成、核心兩成；頭目與魔王：保證核心。福委會：三個不同標籤的強化（進階七成、核心三成，最多一個核心）
export const REWARD_SKIP = { normal: 15, elite: 20, boss: 25, gift: 20 };
export const rewardKind = nd => !nd ? 'normal' : nd.type === 'gift' ? 'gift' : nd.tag === '頭目' || nd.tag === '魔王' ? 'boss' : nd.tag === '菁英' ? 'elite' : 'normal';
const tierRoll = (run, k) => { const r = run.rand(); return k === 'boss' ? 3 : k === 'elite' ? (r < .2 ? 3 : 2) : k === 'gift' ? (r < .3 ? 3 : 2) : r < .2 ? 2 : 1; };
const upOf = (run, tier, not = []) => upPick(run, tier, not) || upPick(run, tier === 1 ? 2 : tier - 1, not) || upPick(run, tier === 3 ? 2 : 1, not) || upPick(run, 3, not) || null;
const growth = (run, not = []) => { const u = unlearned(run).filter(k => !not.some(o => o.t === 'learn' && o.key === k)); if (u.length && run.rand() < .4) return { t: 'learn', key: u[Math.floor(run.rand() * u.length)] }; const tr = offerTrain(run).filter(([h, k]) => !not.some(o => o.t === 'train' && o.id === h && o.key === k)); return tr.length ? { t: 'train', id: tr[0][0], key: tr[0][1] } : null; };
export const PACKS = [{ name: '紅筆催件組', items: ['highlighter', 'stapler'], note: '先全體標記，再集中打一個' }, { name: '茶水間急救組', items: ['coffee', 'tape'], note: 'SP 不夠就先補，先頂住' }, { name: '消防演習組', items: ['warmer', 'poncho'], note: '燒對手，也擋得住大招' }];
const packOf = (run, k) => { const it = {}, add = x => { it[x] = (it[x] || 0) + 1; }; let coin = 0;
  if (k === 'boss') { const r = pickN(run, ITEM_RARE, 2); if (run.rand() < .2) r[1] = pickN(run, ITEM_SPECIAL, 1)[0]; r.forEach(add); coin = 30; }
  else if (run.rand() < .5) { const P = PACKS[Math.floor(run.rand() * PACKS.length)]; P.items.forEach(add); return { t: 'items', items: it, coin: k === 'elite' ? 15 : 10, name: P.name, note: P.note }; }      // 11/24 GPT 第三輪：一半機會是有名字的組合包，拿到就知道怎麼打
  else if (k === 'elite') { add(pickN(run, ITEM_RARE, 1)[0]); add(pickN(run, ITEM_COMMON, 1)[0]); coin = 15; }
  else { add(run.rand() < .15 ? 'bento' : run.rand() < .5 ? 'tea' : 'coffee'); add(pickN(run, ITEM_COMMON, 1)[0]); coin = 10; }      // 11/24 GPT 審查：道具包另附額度，兼顧眼前與之後
  return { t: 'items', items: it, coin }; };
export function offerReward(run) { const o = run.reward; if (o && o.floor === run.floor && o.node === run.path[run.floor]) return o; const k = rewardKind(run.node), opts = [];
  if (k === 'gift') { const tags = []; let cores = 0; for (let i = 0; i < 3; i++) { let t = tierRoll(run, k); if (t === 3 && cores) t = 2; const pool = Object.keys(UPGRADES).filter(q => upOk(run, q) && UPGRADES[q].tier === t && !opts.some(x => x.key === q) && !tags.includes(UP_TAG[q])); const q = pool.length ? pool[Math.floor(run.rand() * pool.length)] : upOf(run, t, opts.map(x => x.key)); if (!q) continue; if (UPGRADES[q].tier === 3) cores++; tags.push(UP_TAG[q]); opts.push({ t: 'up', key: q }); } }
  else { const u = upOf(run, tierRoll(run, k)); if (u) opts.push({ t: 'up', key: u });
    if (k === 'boss') { const tr = offerTrain(run), two = tr.filter((x, i) => tr.findIndex(y => y[0] === x[0]) === i).slice(0, 2); if (two.length) opts.push({ t: 'train2', list: two }); }
    else { const g = growth(run); if (g) opts.push(g); }
    if (run.job === 'edu') { const g = growth(run, opts); opts.push(g || packOf(run, k)); } else opts.push(packOf(run, k));
    if (opts.length < 3) { const u2 = upOf(run, 1, opts.filter(x => x.t === 'up').map(x => x.key)); if (u2) opts.push({ t: 'up', key: u2 }); } }
  return (run.reward = { floor: run.floor, node: run.path[run.floor], kind: k, opts, skip: REWARD_SKIP[k] }); }
// 換一組（11/24）：花 REROLL_COST 點重抽這次的三格，每次獎勵限一次（多的報帳額度有地方花）
export const REROLL_COST = 15;
export const rerollOk = run => { const o = offerReward(run); return !(run.ot >= 7) /* 加班等級 7：過關獎勵不能換一組 */ && !o.rerolled && run.coin >= REROLL_COST; };
export function rerollReward(run) { if (!rerollOk(run)) return false; const old = run.reward; run.coin -= REROLL_COST; run.reward = null; const nw = offerReward(run); nw.rerolled = true; nw.skip = old.skip; return true; }
// i：選第幾格；-1＝都不要，領額度。回傳一句結果
export function applyReward(run, i) { const R0 = offerReward(run), o = R0.opts[i]; run.reward = null;
  if (i < 0 || !o) { run.coin += R0.skip; return `領了 ${R0.skip} 點報帳額度`; }
  if (o.t === 'up') { applyUpgrade(run, o.key); return `拿到${TIER_NAME_UP[UPGRADES[o.key].tier]}強化「${UPGRADES[o.key].name}」`; }
  if (o.t === 'learn') { if (!run.skills[run.starter].includes(o.key)) run.skills[run.starter].push(o.key); return `${NAME[run.starter]}學會「${SKILLS[run.starter].find(k => k.key === o.key).name}」`; }
  if (o.t === 'train') { applyTrain(run, o.id, o.key); return `${NAME[o.id]}的「${SKILLS[o.id].find(k => k.key === o.key).name}」升級成＋`; }
  if (o.t === 'train2') { for (const [h, k] of o.list) applyTrain(run, h, k); return o.list.map(([h, k]) => `${NAME[h]}「${SKILLS[h].find(q => q.key === k).name}＋」`).join('、'); }
  if (o.t === 'items') { for (const k in o.items) run.items[k] = (run.items[k] || 0) + o.items[k]; run.coin += o.coin || 0; return '拿到' + Object.keys(o.items).map(k => ITEMS[k].name + (o.items[k] > 1 ? ` ×${o.items[k]}` : '')).join('、') + (o.coin ? `，額度 ＋${o.coin}` : ''); }
  return ''; }
// opt：在職進修要學哪一招（沒給就學排在最前面那個還不會的）
export const CORE_KIT = { express: 'stapler', recycle: 'tape', drill: 'warmer', bumper: 'tape', table: 'ticket' };      // 核心搭檔補給：第一次拿到這幾個核心，送一件能馬上試的道具
export function applyUpgrade(run, key, opt) { if (!UPGRADES[key]) return; if (CORE_KIT[key] && !run.picks.includes(key)) run.items[CORE_KIT[key]] = (run.items[CORE_KIT[key]] || 0) + 1; run.picks.push(key);
  if (key === 'raise') run.atk *= 1.15; else if (key === 'chair') run.def *= .85; else if (key === 'morale') run.moStart += 30; else if (key === 'drinks') run.items.tea += 2; else if (key === 'bento') run.items.bento += 1;
  else if (key === 'coffee') { for (const id of run.roster) run.sp[id] = Math.min(STAT[id].sp, run.sp[id] + 80); }
  else if (key === 'learn') { const u = unlearned(run); if (u.length) run.skills[run.starter].push(u.includes(opt) ? opt : u[0]); }
  else if (key === 'leave' || key === 'blanket') { statPick(key); for (const id of run.roster) run.hp[id] = STAT[id].hp; }
  else if (key === 'mug') run.items.coffee = Math.max(0, run.items.coffee - 1); else if (key === 'fridge') { for (const k in run.items) run.items[k]++; run.def *= 1.05; } }
// 套裝：同一個標籤的強化／小物拿到三個就生效
export const SETS = { 火力: ['提案一次過', '打中弱點的傷害再 ＋15%'], 耐久: ['部門防災演練', '每回合開始，前排全員回復 3% HP'], 補給: ['茶水間自治會', '每場戰鬥開始，全員回復 12% SP'], 氣勢: ['全員拍手通過', '每場戰鬥開始，氣勢 ＋15'], 技巧: ['跨部門有交接', '招式的 SP 消耗 －10%'] };
export const tagCount = (run, tag) => run.picks.filter(k => UP_TAG[k] === tag).length, setOn = (run, tag) => tagCount(run, tag) >= 3;
// 會改到基本素質的強化（特休、重力毯）：newRun 會把 STAT 還原，讀檔時要照拿過的重算一次
function statPick(key) { for (const id of ALL) { if (id !== 'vivi') STAT[id].hp = Math.round(STAT[id].hp * 1.2); if (key === 'blanket') STAT[id].spd = Math.round(STAT[id].spd * .9); } }
// ---------- 特訓：休息站可以不休息，改挑一個招式升級成「＋」（每招一次）：傷害與回復量 ＋25%，SP 消耗 －20% ----------
export const isPlus = (run, id, key) => (run.plus || []).includes(id + ':' + key);
export const skCost = (run, id, sk) => Math.ceil(Math.round(sk.sp * (isPlus(run, id, sk.key) ? .8 : 1) * (setOn(run, '技巧') ? .9 : 1) * (run.picks.includes('redpen') && (sk.type || sk.fx && sk.fx.some(x => x[0] === 'dmg')) ? 1.2 : 1) * 1000) / 1000);
export const uniteCost = (run, U, i) => Math.ceil(U.sp[i] * (run.picks.includes('carbon') ? .7 : 1) * (run.picks.includes('redpen') && U.type ? 1.2 : 1));
export const ultMo = run => run.picks.includes('bell') ? 35 : MO.ult;
export function offerTrain(run) { const act = active(run), pool = run.roster.filter(id => id !== 'vivi' || true).flatMap(id => (run.skills[id] || []).filter(k => !isPlus(run, id, k)).map(k => [id, k])); for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(run.rand() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  pool.sort((a, b) => act.includes(b[0]) - act.includes(a[0])); const out = []; for (const p of pool) { if (out.length >= 3) break; if (out.filter(o => o[0] === p[0]).length < 2) out.push(p); } return out; }      // 三個選項：上場的人優先，同一個人最多佔兩個
export function applyTrain(run, id, key) { if (!isPlus(run, id, key)) (run.plus || (run.plus = [])).push(id + ':' + key); }

// ---------- 存檔：站與站之間的進度（戰鬥打到一半不存，重開會回到進站前） ----------
// SAVE_V＝存檔格式的版本。格式有變就加一，並在 MIGRATE[舊版號] 放一個把舊資料改成下一版的函式；
// 沒有對應的轉換、或轉完檢查不過，loadRun 回傳 null（存檔作廢，不會帶著壞資料進遊戲）。
export const SAVE_V = 6;
// 1→2：行程表在第 5 站插了一層事件站，後面的樓層編號都往後一格
// 2→3：第 8 站又插了一層事件站「樓梯間」
const insertFloor = K => d => { const sh = o => Object.fromEntries(Object.entries(o || {}).map(([k, v]) => [+k >= K ? +k + 1 : +k, v])); if (d.floor >= K) { d.floor++; d.path.splice(K, 0, 0); } d.offers = sh(d.offers); d.events = sh(d.events); return d; };
// 3→4：灰鼠、棕鼠改成鼠仙女的召喚物，不再是同事——從名冊與招募名單拿掉；打到一半的戰鬥改成從頭打（指令紀錄對不上了）
const dropPets = d => { const P = ['zong', 'hui'], isP = id => P.includes(id); if (Array.isArray(d.roster)) d.roster = d.roster.filter(id => !isP(id)); for (const k of ['hp', 'sp', 'skills']) if (d[k] && typeof d[k] === 'object') for (const q of P) delete d[k][q]; if (Array.isArray(d.plus)) d.plus = d.plus.filter(x => !P.some(q => String(x).startsWith(q + ':'))); if (isP(d.rescued)) d.rescued = null;
  if (d.offers && typeof d.offers === 'object') for (const f in d.offers) if (d.offers[f] && typeof d.offers[f] === 'object') for (const k in d.offers[f]) if (Array.isArray(d.offers[f][k])) d.offers[f][k] = d.offers[f][k].filter(id => !isP(id)); if (d.pend === 'battle') d.blog = []; return d; };
// 4→5：小米、許許、Vivi 多一招復活——已經在名冊裡的補上（主角照舊邊打邊學）；規則改了不少，打到一半的戰鬥從頭打
const addRevive = d => { const R = { mi: 'recall', xu: 'wakeup', vivi: 'rehire' }; if (d.skills && typeof d.skills === 'object') for (const id in R) if (Array.isArray(d.skills[id]) && d.starter !== id && !d.skills[id].includes(R[id])) d.skills[id].push(R[id]); if (d.pend === 'battle') d.blog = []; return d; };
// 5→6：鼠仙女多一招「老鼠們，總動員」；打到一半的戰鬥從頭打
const addRally = d => { if (d.skills && Array.isArray(d.skills.fairy) && d.starter !== 'fairy' && !d.skills.fairy.includes('rally')) d.skills.fairy.push('rally'); if (d.pend === 'battle') d.blog = []; return d; };
const MIGRATE = { 1: insertFloor(4), 2: insertFloor(7), 3: dropPets, 4: addRevive, 5: addRally };
export function saveRun(run, extra = {}) { const { rand, node, ...d } = run; return { v: SAVE_V, ...JSON.parse(JSON.stringify(d)), ...extra }; }
export function loadRun(data, rand = Math.random) {
  try {
    let d = JSON.parse(JSON.stringify(data)); if (!d || !Number.isInteger(d.v) || d.v < 1 || d.v > SAVE_V) return null;
    while (d.v < SAVE_V) { const f = MIGRATE[d.v]; if (!f) return null; d = f(d); d.v++; }
    const num = x => typeof x === 'number' && Number.isFinite(x), ok = c => { if (!c) throw new Error('bad save'); };
    const mp = d.map ?? 'office'; ok(MAPS[mp]); useMap(mp);
    ok(Number.isInteger(d.floor) && d.floor >= 0 && d.floor < MAP.length);
    ok(Array.isArray(d.roster) && d.roster.length >= 1 && d.roster.length <= 6 && new Set(d.roster).size === d.roster.length && d.roster.every(id => ALL.includes(id)));
    ok(d.starter == null || d.roster.includes(d.starter)); ok(Array.isArray(d.picks) && d.picks.every(k => UPGRADES[k]));
    ok(Array.isArray(d.path) && d.path.length <= MAP.length); for (let k = 0; k < d.floor; k++) ok(Number.isInteger(d.path[k]) && MAP[k][d.path[k]]);
    ok(d.pend == null || (d.pend === 'upgrade' && Number.isInteger(d.path[d.floor]) && MAP[d.floor][d.path[d.floor]] && d.floor < MAP.length - 1) || (d.pend === 'battle' && Number.isInteger(d.path[d.floor]) && MAP[d.floor][d.path[d.floor]] && MAP[d.floor][d.path[d.floor]].type === 'battle' && Number.isFinite(d.bseed)));
    ok(d.rescued == null || d.roster.includes(d.rescued));
    ok([d.atk, d.def, d.moStart, d.rounds, d.summons].every(num) && d.atk > 0 && d.def > 0);
    ok(d.items && typeof d.items === 'object' && Object.keys(d.items).every(k => !ITEMS[k] || (num(d.items[k]) && d.items[k] >= 0)));      // 11/24 道具變多：舊存檔沒有的道具算 0 個
    ok(d.offers && typeof d.offers === 'object' && Object.values(d.offers).every(o => o && Object.values(o).every(l => Array.isArray(l) && l.every(id => ALL.includes(id)))));
    ok(d.events && typeof d.events === 'object' && Object.values(d.events).every(k => EVENTS[k]));
    const pools = Object.fromEntries(MAP.flat().filter(nd => nd.pool).map(nd => [nd.stage, nd.pool])); ok(d.alt == null || (typeof d.alt === 'object' && Object.entries(d.alt).every(([k, v]) => pools[k] && pools[k].includes(v))));
    const run = newRun(rand, d.roster[0], null, mp);      // newRun 會把 STAT 還原成基本值；「特休」強化改過的 HP 上限照拿過的次數重算
    for (const k of d.picks) if (k === 'leave' || k === 'blanket') statPick(k); for (const k of ['hp', 'spd']) for (let i = 0; i < Math.max(0, Math.min(BOOST_MAX, +(d.boost || {})[k] || 0)); i++) boostStat(k);
    run.hp = {}; run.sp = {}; run.skills = {};
    for (const id of d.roster) { ok(num(d.hp?.[id]) && num(d.sp?.[id]) && Array.isArray(d.skills?.[id]) && d.skills[id].length >= 1 && d.skills[id].every(k => SKILLS[id].some(s => s.key === k)));
      run.hp[id] = Math.max(0, Math.min(STAT[id].hp, d.hp[id])); run.sp[id] = Math.max(0, Math.min(STAT[id].sp, d.sp[id])); run.skills[id] = d.skills[id].slice(); }
    Object.assign(run, { floor: d.floor, path: d.path.slice(), offers: d.offers, events: { ...d.events }, tally: { brk: +(d.tally?.brk) || 0, ult: +(d.tally?.ult) || 0, fights: +(d.tally?.fights) || 0 }, atk: d.atk, def: d.def, moStart: d.moStart, items: Object.fromEntries(Object.keys(ITEMS).map(k => [k, Math.round(d.items[k]) || 0])), roster: d.roster.slice(), starter: d.starter ?? null, picks: d.picks.slice(), rounds: d.rounds, summons: d.summons, alt: { ...(d.alt || {}) }, coin: Number.isFinite(d.coin) && d.coin >= 0 ? d.coin : 0, shop: d.shop && typeof d.shop === 'object' ? Object.fromEntries(Object.entries(d.shop).filter(([k, v]) => v && Array.isArray(v.rare) && Array.isArray(v.cheap) && Array.isArray(v.sold) && [...v.rare, ...v.cheap].every(x => ITEMS[x]) && [v.up2, v.up3].every(x => x == null || UPGRADES[x]))) : {}, store: d.store && typeof d.store === 'object' ? Object.fromEntries(Object.entries(d.store).filter(([k, v]) => v && Array.isArray(v.tac) && v.tac.every(x => ITEMS[x]) && Number.isInteger(v.n) && Array.isArray(v.sold))) : {}, bentoMap: +d.bentoMap || 0, affix: d.affix && typeof d.affix === 'object' ? Object.fromEntries(Object.entries(d.affix).filter(([k, v]) => AFFIX[v])) : {}, next: d.next && typeof d.next === 'object' ? { foeHp: +d.next.foeHp || 1, ward: +d.next.ward || 0, ...(+d.next.mo ? { mo: +d.next.mo } : {}), ...(+d.next.down ? { down: +d.next.down } : {}), ...(SIGNS[d.next.sign] ? { sign: d.next.sign } : {}) } : null, ot: Number.isInteger(d.ot) ? Math.max(0, Math.min(OT_MAX, d.ot)) : 0, job: JOBS[d.job] ? d.job : null, plus: Array.isArray(d.plus) ? d.plus.filter(p => { const [h, k] = String(p).split(':'); return d.roster.includes(h) && SKILLS[h].some(x => x.key === k); }) : [] });
    if (d.reward && typeof d.reward === 'object' && Array.isArray(d.reward.opts) && REWARD_SKIP[d.reward.kind] && d.reward.opts.every(o => o && (o.t === 'up' ? UPGRADES[o.key] : o.t === 'items' ? o.items && Object.keys(o.items).every(k => ITEMS[k]) : o.t === 'learn' ? d.starter && SKILLS[d.starter].some(k => k.key === o.key) : o.t === 'train' ? d.roster.includes(o.id) && SKILLS[o.id].some(k => k.key === o.key) : o.t === 'train2' ? Array.isArray(o.list) && o.list.every(([h, k]) => d.roster.includes(h) && SKILLS[h].some(q => q.key === k)) : false))) run.reward = d.reward;      // 過關獎勵的三格：重開遊戲還是同一組
    run.drawPend = ALL.includes(d.drawPend) && d.drawPend !== 'vivi' && !d.roster.includes(d.drawPend) ? d.drawPend : null;
    run.boost = Object.fromEntries(Object.keys(BOOST).map(k => [k, Math.max(0, Math.min(BOOST_MAX, +(d.boost || {})[k] || 0))]));
    run.cycle = Number.isInteger(d.cycle) && d.cycle >= 1 && d.cycle <= CYCLE_MAX ? d.cycle : 1; run.carry = Array.isArray(d.carry) ? d.carry.filter(id => ALL.includes(id) && d.roster.includes(id)) : [];
    run.back = BACKERS.includes(d.back) && d.roster.includes(d.back) ? d.back : null;
    run.guest = STARTERS.includes(d.guest) && d.roster.includes(d.guest) && d.guest !== d.starter ? d.guest : null; if ('guestLeft' in d) run.guestLeft = STARTERS.includes(d.guestLeft) ? d.guestLeft : null;
    if ('lastLearn' in d) run.lastLearn = d.starter && SKILLS[d.starter] && SKILLS[d.starter].some(k => k.key === d.lastLearn) ? d.lastLearn : null; if ('lastCoin' in d) run.lastCoin = Number.isFinite(d.lastCoin) && d.lastCoin >= 0 ? d.lastCoin : 0; if ('lastReward' in d) run.lastReward = typeof d.lastReward === 'string' ? d.lastReward.slice(0, 80) : null;
    { const fl = MAP[d.floor], o = run.offers[d.floor]; if (o && !d.pend && fl.some((nd, k) => (nd.type === 'recruit' || (nd.rescue && run.roster.length < rosterMax(run))) && !(o[k] && o[k].length))) delete run.offers[d.floor]; }
    run.node = MAP[d.floor][d.pend ? d.path[d.floor] : 0]; prepare(run);
    return { run, pend: d.pend || null, rescued: d.rescued || null, bseed: d.pend === 'battle' ? d.bseed >>> 0 : null, blog: d.pend === 'battle' && Array.isArray(d.blog) ? d.blog.filter(Array.isArray).slice(0, 400) : [] };
  } catch (e) { return null; }
}

// 鏡像關卡（11/22 使用者）：對面的鏡像同事能力值跟本人一樣（血量、攻擊力、速度，這一趟的強化也算進去），人數也跟我方上場人數一樣。
// 頭目算一個人，其餘補鏡像同事；位置最多頭目加四個。關卡沒指定是誰的位置就隨機挑一位。
export const isMirror = st => Object.values((st && st.kinds) || {}).some(k => k === 'random' || !!(KINDS[k] && KINDS[k].hero));
export const foeSlots = (run, st) => !isMirror(st) ? st.minions : SLOTS.slice(0, Math.max(st.boss ? 0 : 1, Math.min(SLOTS.length, active(run).length - (st.boss ? 1 : 0))));

// ---------- 一場戰鬥 ----------
export function newState(run = newRun()) {
  if (typeof run === 'function') { run = newRun(run); run.floor = MAP.length - 1; run.node = MAP[run.floor][0]; }      // 舊用法 newState(rand)：五人隊直接打魔王
  const st = STAGES[stageOf(run, run.node)], rand = run.rand, act = active(run); const back0 = backOf(run); HEROES.length = 0; HEROES.push(...act); FRONT.length = 0; FRONT.push(...act.filter(id => id !== back0));
  const nx = run.next || { foeHp: 1, ward: 0 }; run.next = null;      // 事件給的「下一場戰鬥」加成，進場就用掉
  const af = affixOf(run), [hk0, ak0] = SCALE[Math.min(4, HEROES.length)], hk = hk0 * nx.foeHp * cycK(run) * rushK(run), ak = ak0 * (af === 'late' ? 1.2 : 1) * (run.map === 'mirror' ? .9 : 1) * cycK(run) * rushK(run), sc = (v, k) => Math.round(v * k);      // 鏡像內戰本來就難，敵人攻擊打九折
  const mir = isMirror(st), slots = foeSlots(run, st), ck = cycK(run);
  const kind = {}, spare = Object.keys(KINDS).filter(k => KINDS[k].hero && !Object.values(st.kinds || {}).includes(k) && !(st.boss && k === 'm_' + st.boss.hero)); MINIONS.length = 0; MINIONS.push(...slots);
  for (const m of SLOTS) { const want = (st.kinds || {})[m] || (mir && slots.includes(m) ? 'random' : null); kind[m] = want === 'random' ? spare.splice(Math.floor(rand() * spare.length), 1)[0] : want || st.base || 'drone'; const K = KINDS[kind[m]], H = mir && K.hero ? STAT[K.hero] : null;
    Object.assign(STAT[m], H ? { hp: sc(H.hp, nx.foeHp * ck), atk: sc(H.atk, run.atk * (af === 'late' ? 1.2 : 1) * ck), spd: H.spd } : { hp: sc(st.minion.hp * K.hp * TUNE.hp, hk), atk: sc(st.minion.atk * K.atk * TUNE.atk, ak), spd: K.spd || BASE[m].spd }); }
  BOSS_ULT = {}; if (st.boss) { Object.assign(STAT.boss, st.boss, { hp: sc(st.boss.hp * TUNE.bhp, hk), atk: sc(st.boss.atk * TUNE.batk, ak) }); for (const id of FRONT) BOSS_ULT[id] = sc(st.boss.ult * TUNE.ult * (.82 + .18 * STAT[id].hp / 2680), ak); }
  const s = { run, kind, hk, L: st.boss, hasBoss: !!st.boss, potUsed: false, rand, hp: {}, sp: {}, mo: run.moStart, defend: {}, items: { ...run.items }, round: 0, queue: [], events: [], shield: st.boss ? st.boss.shield : 0, broken: false, charging: false, bossTurns: 0,
    aegis: false, taunt: false, carry: false, duty: 0, bulwark: false, cover: null, dodge: false, counter: {}, meeting: false, friends: false, evidence: run.picks.includes('dossier') ? 2 : 0, aidUsed: false, plan: {}, tally: { brk: 0, ult: 0, ko: 0 }, burn: {}, mark: {}, atkDown: {}, atkUp: 0, evade: {}, bless: {}, endure: 0, overtime: run.picks.includes('crunch') ? 2 : 0, fairyBuff: act.includes('fairy'), pets: {}, summons: 0, over: null,
    smoke: {}, echo: null, proj: null, bragLow: 0, inSkill: false, inUlt: false, plusK: 1, fward: {}, acts: {}, hmark: {}, hpoison: {}, noticeT: null, bregen: st.boss && st.boss.backlog ? 2 : 0, backlogAtk: !!(st.boss && st.boss.backlog), reassign: false, reDone: 0, ward: {}, regen: {}, poison: {}, stun: {}, up: {}, downK: {}, guardian: null, late: {}, fup: {}, grudge: {}, cmdLog: [], super: {}, superUsed: {}, back: back0, warmed: false, dodged: false, locks: null, lockN: 0, cmd: { mo: false, chip: false, lock: false }, curType: null, extra: 0, bonus: {}, onBonus: null, wok: null, mimic: null, bweak: null, credit: 0, ticket: {}, count: st.boss && st.boss.tally ? st.boss.tally : 0, tier: st.boss && st.boss.tiers ? 3 : 0, glock: st.boss && st.boss.gates ? { ma: st.boss.weak[0], mb: st.boss.weak[1] } : {}, saveHp: null, hours: 0, sign: st.boss && st.boss.fee ? 3 : 0, layers: st.boss && st.boss.layers ? 1 : 0, layerHit: false };      // smoke[我方]＝被哪個敵人的煙嗆到；echo＝鸚鵡這次要附議誰；proj＝猴子的臨時專案是誰；bragLow＝豬腦蓄力以來底氣最低剩多少
  for (const id of HEROES) { s.hp[id] = run.picks.includes('snackdrawer') && id !== 'vivi' && run.hp[id] > 0 ? Math.min(STAT[id].hp, run.hp[id] + Math.round(STAT[id].hp * .1)) : run.hp[id]; s.sp[id] = run.sp[id]; }
  if (st.boss && run.picks.includes('notebook')) s.shield = Math.max(1, s.shield - 2);
  if (setOn(run, '補給')) for (const id of HEROES) s.sp[id] = Math.min(STAT[id].sp, s.sp[id] + Math.round(STAT[id].sp * .12)); if (setOn(run, '氣勢')) s.mo = Math.min(MO.max, s.mo + 15);
  s.affix = af; if (af === 'armor') for (const f of [...(st.boss ? ['boss'] : []), ...MINIONS]) s.fward[f] = Math.max(s.fward[f] || 0, Math.round(600 * hk));
  s.mo = Math.min(60, s.mo); s.quick = {};      // 開場氣勢最多 60
  s.ultK = st.boss ? st.boss.ult * TUNE.ult * ak : 0;      // 換人上場時用來算頭目大招對他的傷害
  s.wkBy = {}; s.lastSk = {}; s.lunch = {}; s.expressed = false; s.fireUsed = false; s.hostUlt = false; s.sealed = 0; s.freeTurn = null; s.bumpDone = false; s.tableDone = false; s.tabled = null; s.ultHot = 0; s.mergeDone = false; s.ccDone = false;
  if (run.picks.includes('coffee')) for (const id of FRONT) s.sp[id] = Math.min(STAT[id].sp, s.sp[id] + 40);      // 新咖啡機
  if (af === 'drowsy') for (const id of FRONT) s.sp[id] = Math.floor(s.sp[id] / 2);      // 剛打完卡：開場前排 SP 砍半（新咖啡機、套裝加的也算進去之後才砍）
  s.itemUses = 0; s.stunned1 = false; if (nx.ward > 0) for (const h of FRONT) s.ward[h] = Math.round(nx.ward * jobWard(s)); s.nx = nx;
  s.itemBy = []; s.itemKinds = []; s.task = !st.boss && run.node && run.node.tag !== '菁英' && run.node.type === 'battle' && rand() < .3 ? TASKS[Math.floor(rand() * TASKS.length)] : null;      // 現場加辦（GPT 第三輪）
  if (nx.mo) s.mo = Math.min(MO.max, s.mo + nx.mo); if (nx.down) for (const f of [...(st.boss ? ['boss'] : []), ...MINIONS]) weaken(s, f, 2, nx.down); /* 戰前加簽 */ if (run.ot >= 2) for (const m of MINIONS) s.fward[m] = Math.round(600 * hk);
  s.hp.boss = st.boss ? STAT.boss.hp : 0; for (const m of SLOTS) s.hp[m] = MINIONS.includes(m) ? STAT[m].hp : 0;
  return s;
}
export const alive = (s, id) => s.hp[id] > 0;
// 連攜：對有異常狀態的敵人用對的屬性，每種屬性一個。[名字, 條件, 效果]（說明給畫面用，實際在 hitFoe）
export const COMBO = { slash: ['破盾', '敵人有護盾', '這一下無視護盾'], blunt: ['追打', '敵人暈眩中', '傷害 ＋40%'], fire: ['引爆', '敵人中毒中', '傷害 ＋40%，中毒結束'], ice: ['急凍', '敵人灼燒中', '傷害 ＋40%，灼燒結束'], holy: ['說教', '敵人攻擊力下降中', '傷害 ＋20%，打頭目多削 1 底氣'], dark: ['落井下石', '敵人被標記', '傷害再 ＋20%'] };
export const tabledNow = (s, f) => !!s.tabled && s.tabled.round === s.round && s.tabled.fs.includes(f);      // 擱置再議：這個敵人這回合被延後或打暈過
export const weakOf = (s, f) => tabledNow(s, f) ? Object.keys(TYPES) : (f === 'boss' ? s.bweak || (s.L && s.L.weak) : KINDS[s.kind[f]] && KINDS[s.kind[f]].weak) || [];
const newCmd = s => { const mm = s.cmd && s.cmd.mimicNext; if (mm) s.mimic = mm; s.cmd = { mo: false, chip: false, lock: false }; };      // 鸚鵡：上一個指令打中他的屬性，從下一個指令開始才減半（同一招連打兩下不會自己擋自己）
export const mimicOf = s => (s.L && s.L.mimic && ((s.cmd && s.cmd.mimicNext) || s.mimic)) || null;      // 鸚鵡現在不怕哪個屬性（給畫面和傷害預估用）
export const creditK = s => s.L && s.L.credit ? 1 + .2 * (s.credit || 0) : 1;      // 豬腦搶功之後攻擊幾倍
export const ticketsOf = (s, id) => (s.ticket && s.ticket[id]) || 0;
export const gateLocked = (s, t) => !!(s.L && s.L.gates && t) && Object.entries(s.glock || {}).some(([m, x]) => x === t && alive(s, m));      // 門禁人資長：這個屬性的弱點現在是不是被警衛鎖住
export const hoursK = s => s.L && s.L.hours ? 1 + Math.min(1, s.L.hours * Math.max(0, s.hours - 1)) : 1;      // 加班總監：第一小時照常，之後每小時多 hours 比例
export const plateK = s => s.L && s.L.plates && !s.broken ? 1 - s.L.plates * s.shield : 1;      // 剪黏課長現在吃幾成傷害（護甲還剩幾片就打幾折）
export const TIER_NAME = ['', '一樓本體', '二樓鐵皮', '頂樓水塔'], tierFloor = s => Math.ceil(STAT.boss.hp * (s.tier - 1) / 3);      // 鐵皮增建處長：這一層的血打到哪裡為止
function tierDrop(s) { s.tier--; if (s.tier === 1) { STAT.boss.cycle = 3; STAT.boss.atk = Math.round(STAT.boss.atk * 1.12); } const brk = !s.broken; if (brk) { s.broken = true; s.shield = 0; s.tally.brk++; } return brk; }      // 拆掉一層：他理虧；剩最後一層時蓄力變快、攻擊變重      // 每下一個指令（或敵人每行動一次）重算「只給一次」的加成
// 這個人現在打得出哪些屬性（普攻＋學會的攻擊招式）
export const typesOf = (s, id) => [...new Set([ATK_TYPE[id], ...SKILLS[id].filter(k => k.type && (s.run.skills[id] || []).includes(k.key)).map(k => k.type)].filter(Boolean))];
// 拖太久的懲罰：第 13 回合起，敵人的傷害每回合多 10%（最多兩倍）；「連夜趕件」第三回合起再 ＋25%
export const rage = s => Math.min(2, 1 + .1 * Math.max(0, s.round - 12)) * (s.affix === 'crunch' && s.round >= 3 ? 1.25 : 1);
export const smoked = (s, id) => !!(s.smoke[id] && alive(s, s.smoke[id]));      // 這個人現在是不是被煙嗆到（下一次普通攻擊減半）
// 豬腦長官的大招現在幾成威力（1＝100%）。蓄力中看蓄力以來最低的底氣，還沒蓄力就看現在的底氣
export const roofPow = s => .7 + .4 * s.layers;      // 鐵皮增建處長的大招威力（看加蓋幾層）
export const bragPow = s => s.L && s.L.brag ? .5 + (s.charging ? s.bragLow : s.shield) / s.L.shield : 1;
const noticeWho = s => FRONT.filter(h => alive(s, h)).sort((a, b) => s.hp[b] / STAT[b].hp - s.hp[a] / STAT[a].hp)[0];      // 補件通知點名誰：HP 比例最高的
const wardWho = (s, id) => ['boss', ...MINIONS].filter(f => alive(s, f) && f !== id).sort((a, b) => s.hp[a] / STAT[a].hp - s.hp[b] / STAT[b].hp)[0] || id;      // 轉接大姊替誰上護盾：自己以外血最少的
const hurtFoe = (s, not) => ['boss', ...MINIONS].filter(f => f !== not && alive(s, f) && s.hp[f] < STAT[f].hp).sort((a, b) => s.hp[a] / STAT[a].hp - s.hp[b] / STAT[b].hp)[0];
const has = (s, k) => s.run.picks.includes(k);      // 這一輪有沒有拿某個強化
export const guarded = s => !!(s.L && s.L.guard) && MINIONS.some(id => alive(s, id));
export const foes = s => ['boss', ...MINIONS].filter(id => alive(s, id));
export const knows = (s, id, key) => (s.run.skills[id] || []).includes(key);
const vary = (s, v, k = .08) => Math.round(v * (1 - k + s.rand() * 2 * k));
const weaken = (s, f, n, k = .3) => { s.downK[f] = Math.max(s.atkDown[f] > 0 ? s.downK[f] || .3 : 0, k); s.atkDown[f] = Math.max(s.atkDown[f] || 0, n); };      // 敵人攻擊力下降 n 次、幅度 k；已經有比較強的就留著
// ---------- 超級化（11/21 使用者：戰鬥中變身，二週目才有，要很強；阿哲、小安也算）----------
// 氣勢滿（SUPER.mo）時輪到這七個人可以超級化：用掉 SUPER.cost 氣勢（剩下的剛好夠接一招奧義）、HP 回滿、解除異常，不用掉行動，接著照常下指令。持續 SUPER.rounds 回合（變身那一回合算第一回合），每人每場一次。
// 超級狀態：打出去的傷害 ×atk、受到的傷害 ×def、速度 ×spd、招式不花 SP。倒下或被換下場就結束。
export const SUPERS = ['kui', 'jie', 'qiang', 'you', 'senpai', 'zhe', 'an'], SUPER = { cycle: 2, mo: 100, cost: 60, rounds: 3, atk: 2, def: .7, spd: 1.3 };
export const superOpen = run => ((run && run.cycle) || 1) >= SUPER.cycle, isSuper = (s, id) => (s.super[id] || 0) > 0;
export const canSuper = (s, id) => superOpen(s.run) && SUPERS.includes(id) && FRONT.includes(id) && alive(s, id) && !isSuper(s, id) && !s.superUsed[id] && s.mo >= SUPER.mo;
export function doSuper(s, id) { s.cmdLog.push(['x', id]); newCmd(s); s.mo = Math.max(0, s.mo - SUPER.cost); s.super[id] = SUPER.rounds; s.superUsed[id] = true; cleanse(s, id); s.hp[id] = STAT[id].hp; s.queue.unshift(id); return { kind: 'super', id, mo: s.mo, hp: s.hp[id], rounds: SUPER.rounds }; }
export const spCost = (s, id, sk) => isSuper(s, id) || (s.run.job === 'fire' && !s.fireUsed) ? 0 : Math.ceil(skCost(s.run, id, sk) * (s.sealed ? .5 : 1));
const check = s => { if (s.hasBoss ? s.hp.boss <= 0 : MINIONS.every(m => !alive(s, m))) s.over = 'win'; else if (FRONT.every(id => !alive(s, id)) && !bench(s).length) s.over = 'lose'; };      // 前排全倒，但候補還有人站著：不算輸，候補會自動補上來
const gain = (s, n) => { s.mo = Math.max(0, Math.min(MO.max, s.mo + n)); return s.mo; };
// 附帶效果的結果都記成 r.fxs 裡的一筆，畫面照著演：{ t: 'ward'|'heal'|'sp'|'mo'|'tag', dst, v, hp, sp, mo, text }
const FX = { ward: (s, dst, v, why) => { if (!alive(s, dst)) return null; v = Math.round(v * jobWard(s)); s.ward[dst] = Math.max(s.ward[dst] || 0, v); return { t: 'ward', dst, v, why }; },
  heal: (s, dst, v, why) => { if (!alive(s, dst)) return null; const x = Math.min(Math.round(v * jobHeal(s)), STAT[dst].hp - s.hp[dst]); s.hp[dst] += x; return x > 0 ? { t: 'heal', dst, v: x, hp: s.hp[dst], why } : null; },
  sp: (s, dst, v, why) => { if (!alive(s, dst)) return null; const x = Math.min(v, STAT[dst].sp - s.sp[dst]); s.sp[dst] += x; return x > 0 ? { t: 'sp', dst, v: x, sp: s.sp[dst], why } : null; },
  mo: (s, v, why) => ({ t: 'mo', v, mo: gain(s, v), why }), tag: (dst, text) => ({ t: 'tag', dst, text }) };
const addFx = (r, x) => { if (x) (r.fxs || (r.fxs = [])).push(x); return x; };
const lowHp = (s, not) => FRONT.filter(h => alive(s, h) && h !== not).sort((a, b) => s.hp[a] / STAT[a].hp - s.hp[b] / STAT[b].hp)[0];
const lowSp = (s, not, first = []) => FRONT.filter(h => alive(s, h) && h !== not && s.sp[h] < STAT[h].sp).sort((a, b) => first.includes(b) - first.includes(a) || s.sp[a] / STAT[a].sp - s.sp[b] / STAT[b].sp)[0];
export const cleanse = (s, id) => { const had = !!s.smoke[id] || s.hmark[id] > 0 || !!(s.hpoison[id] && s.hpoison[id].n > 0) || !!s.late[id]; s.late[id] = false; s.smoke[id] = null; s.hmark[id] = 0; s.hpoison[id] = null; return had; };
// 普攻附帶效果
function rider(s, id, target, r) { const h0 = r.hits[0], hit = h0 && !h0.guard && h0.v > 0;
  if (id === 'kui') addFx(r, FX.ward(s, id, 180)); else if (id === 'kevin') addFx(r, FX.heal(s, id, 180)); else if (id === 'hui') addFx(r, FX.heal(s, id, 120)); else if (id === 'zong') addFx(r, FX.ward(s, id, 200));
  else if (id === 'mi') { const t = lowHp(s); if (t) addFx(r, FX.heal(s, t, 180)); } else if (id === 'cha') { const t = lowHp(s, id) || id; addFx(r, FX.ward(s, t, 220)); }
  else if (id === 'yan') { const t = lowSp(s, id); if (t) addFx(r, FX.sp(s, t, 6)); } else if (id === 'fairy') { const t = lowSp(s, id); if (t) addFx(r, FX.sp(s, t, 8)); } else if (id === 'xu') { const t = lowSp(s, id, s.queue); if (t) addFx(r, FX.sp(s, t, 10)); }
  else if (id === 'heilun') addFx(r, FX.mo(s, 3)); else if (id === 'an') { if (cleanse(s, id)) addFx(r, FX.tag(id, '解除異常')); } else if (id === 'qiang') { s.regen[id] = { v: 220, n: 1 }; addFx(r, FX.tag(id, '下回合回 220')); }
  else if (id === 'you') { const x = addFx(r, FX.sp(s, id, r.spGain)); if (x) { r.spGain += x.v; r.fxs.pop(); } }
  else if (hit && alive(s, h0.dst)) { const f = h0.dst;
    if (id === 'jie') { weaken(s, f, 1, .1); addFx(r, FX.tag(f, '攻擊力 ↓')); }
    else if (id === 'wu') { s.mark[f] = Math.max(s.mark[f] || 0, 1); addFx(r, FX.tag(f, '露出破綻')); }
    else if (id === 'zhe') { s.burn[f] = Math.max(s.burn[f] || 0, 1); addFx(r, FX.tag(f, '灼燒')); burnHook(s, id, r); } } }
// 每次行動結束：被動特質、攻擊提升的次數
function after(s, id, r) { const hs = (r.hits || []).filter(h => h && !h.guard && h.v > 0), me = FRONT.includes(id);
  if (s.run.job === 'welfare') welfareWard(s, [...(r.heals || []).filter(h => h && h.v > 0 && !h.revive).map(h => h.dst), ...(r.fxs || []).filter(x => x.t === 'heal').map(x => x.dst), ...(r.kind === 'item' && r.heal > 0 && !r.revive && !r.bench ? [r.target] : [])].filter(h => h && FRONT.includes(h)), r);
  if (s.up[id] > 0 && r.kind !== 'item' && r.kind !== 'defend') s.up[id]--; if (s.hmark[id] > 0) s.hmark[id]--;
  if (id === 'kui' && hs.some(h => h.wk)) addFx(r, FX.sp(s, id, 6, '交件前再看一眼')); if (id === 'jie' && hs.some(h => s.burn[h.dst] > 0)) addFx(r, FX.mo(s, 3, '燒完記得存檔'));
  if (id === 'kevin' && alive(s, id)) addFx(r, FX.ward(s, id, 180, '站著就是進度')); if (id === 'mi' && FRONT.some(h => h !== id && alive(s, h) && s.hp[h] < STAT[h].hp * .5)) addFx(r, FX.sp(s, id, 8, '值班補貼'));
  if (id === 'yan' && (r.delayed || r.delayedAll)) addFx(r, FX.sp(s, id, 8, '行程留白')); if (id === 'cha' && FRONT.filter(h => alive(s, h)).length >= 3) addFx(r, FX.mo(s, 2, '氣氛不能冷'));
  if (id === 'senpai' && hs.some(h => s.mark[h.dst] > 0 || h.bounty)) addFx(r, FX.sp(s, id, 5, '查核有補助')); if (id === 'hui' && s.overtime > 0) addFx(r, FX.sp(s, id, Math.min(8, s.overtime * 2), '加班餐費'));
  if (id === 'xu' && (r.kind === 'skill' || r.kind === 'ult') && [...(r.spGains || []), ...(r.fxs || []).filter(x => x.t === 'sp')].some(x => x.dst !== id && x.v > 0)) addFx(r, FX.sp(s, id, 6, '轉接有回音'));
  if (id === 'an' && me && alive(s, id)) { const t = lowHp(s, id); if (t) addFx(r, FX.ward(s, t, 200, '安全第一')); }
  if (r.kind === 'skill' && id !== 'wu' && !s.warmed && FRONT.includes('wu') && alive(s, 'wu')) { s.warmed = true; addFx(r, FX.sp(s, 'wu', 5, '暖場有成')); }
  if (me && r.kind === 'attack' && id === 'senpai') { /* 多削底氣在 doAttack 裡算 */ }
  if (s.L && s.L.tally && (r.kind === 'skill' || r.kind === 'unite') && alive(s, 'boss') && s.count > 0) { s.count--; r.tallyTo = s.count; }      // 不夜城：我方每用一次招式，他的大招倒數少一
  r.mo = s.mo; return r; }

// 排這一回合的行動順序（頭目可能一回合動兩次）。回合開始時結算灼燒，結果放在 s.events 給畫面演
export function startRound(s) { autoSub(s); s.round++; s.wkBy = {}; s.cosignDone = false; s.shiftDone = false; s.rotaN = 0; s.recycled = false; s.relayDone = false; s.notesAtk = false; s.notesSk = false; s.napDone = false; s.drillDone = false; s.bumpDone = false; s.tableDone = false; s.mergeDone = false; s.ccDone = false; s.winN = 0; s.xChip = false; if (s.sealed && s.round > s.sealed + 1) s.sealed = 0; s.potUsed = false; s.meeting = false; s.extra = 0; s.bonus = {}; s.onBonus = null; if (s.atkUp > 0) s.atkUp--; if (s.endure > 0) s.endure--; s.events = []; for (const id in s.super) if (s.super[id] > 0) { s.super[id] = alive(s, id) && HEROES.includes(id) ? s.super[id] - 1 : 0; if (!s.super[id]) s.events.push({ kind: 'superEnd', who: id }); } { const b = benchRest(s); if (b.length) s.events.push({ kind: 'bench', who: b }); }
  if (has(s, 'tempo')) s.events.push({ kind: 'tempo', mo: gain(s, 8) });
  for (const f in s.burn) if (s.burn[f] > 0 && alive(s, f)) { s.burn[f]--; const v = Math.round(520 * s.run.atk * (has(s, 'ember') ? 1.6 : 1)); s.hp[f] = Math.max(0, s.hp[f] - v); s.events.push({ kind: 'burn', dst: f, v, hp: s.hp[f], kill: s.hp[f] <= 0 }); check(s); }
  for (const f in s.poison) { const p = s.poison[f]; if (p && p.n > 0 && alive(s, f)) { p.n--; s.hp[f] = Math.max(0, s.hp[f] - p.v); s.events.push({ kind: 'poison', dst: f, v: p.v, hp: s.hp[f], kill: s.hp[f] <= 0 }); check(s); } }
  for (const f in s.mark) if (s.mark[f] > 0) s.mark[f]--;
  if (s.L && s.L.tiers && s.tier > 1 && alive(s, 'boss') && s.hp.boss <= tierFloor(s)) { s.hp.boss = tierFloor(s); tierDrop(s); s.events.push({ kind: 'tier', tier: s.tier, hp: s.hp.boss, shield: s.shield }); }      // 灼燒、中毒把這一層燒完
  for (const h of FRONT) { const p = s.hpoison[h]; if (p && p.n > 0 && alive(s, h)) { p.n--; const v = Math.min(s.hp[h] - 1, Math.round(STAT[h].hp * p.k)); if (v > 0) { s.hp[h] -= v; s.events.push({ kind: 'hpoison', dst: h, v, hp: s.hp[h] }); } } }      // 我方中毒：不會毒死
  s.warmed = false; s.dodged = false;
  if (s.L && s.L.shift && alive(s, 'boss')) { const all = Object.keys(TYPES), mine = [...new Set(FRONT.filter(h => alive(s, h)).flatMap(h => typesOf(s, h)))], old = s.bweak || [], a = (mine.filter(t => !old.includes(t)).length ? mine.filter(t => !old.includes(t)) : mine.length ? mine : all), w1 = a[Math.floor(s.rand() * a.length)], b = all.filter(t => t !== w1 && !old.includes(t)), w2 = (b.length ? b : all.filter(t => t !== w1))[Math.floor(s.rand() * (b.length || all.length - 1))]; s.bweak = [w1, w2]; s.events.push({ kind: 'shift', weak: s.bweak.slice() }); }      // 猴子長官改需求：兩個弱點都換新的，其中一個一定是我方現在打得出來的屬性
  if (s.L && s.L.hours && alive(s, 'boss') && !s.broken) { s.hours++; if (s.hours > 1) s.events.push({ kind: 'hours', n: s.hours, k: hoursK(s) }); }      // 加班總監：時數一直加
  if (s.L && s.L.ticket && alive(s, 'boss')) { const got = []; for (let k = 0; k < (s.p2 ? 2 : 1); k++) { const c = FRONT.filter(h => alive(s, h) && (s.ticket[h] || 0) < 2); if (!c.length) break; const h = c[Math.floor(s.rand() * c.length)]; s.ticket[h] = (s.ticket[h] || 0) + 1; got.push(h); } if (got.length) s.events.push({ kind: 'ticket', who: got, n: got.map(h => s.ticket[h]) }); }      // 奧客總經理貼客訴單
  for (const h of FRONT) { const g = s.regen[h]; if (g && g.n > 0 && alive(s, h)) { g.n--; const x = FX.heal(s, h, g.v); if (x) s.events.push({ kind: 'regen', dst: h, v: x.v, hp: x.hp }); } }
  if (setOn(s.run, '耐久')) for (const h of FRONT) if (alive(s, h)) { const x = FX.heal(s, h, Math.round(STAT[h].hp * .03)); if (x) s.events.push({ kind: 'regen', dst: h, v: x.v, hp: x.hp }); }
  if (has(s, 'partition')) { for (const h of FRONT) if (alive(s, h)) s.ward[h] = Math.max(s.ward[h] || 0, Math.round(150 * jobWard(s))); s.events.push({ kind: 'passive', who: FRONT.find(h => alive(s, h)), name: '桌上隔板　全員護盾 150' }); }
  // 每回合開始的被動
  if (HEROES.includes('vivi')) s.events.push({ kind: 'passive', who: 'vivi', name: '公主有交代', mo: gain(s, 3) });
  if (FRONT.includes('qiang') && alive(s, 'qiang') && s.duty > 0) { const x = FX.heal(s, 'qiang', 100 * s.duty); if (x) s.events.push({ kind: 'regen', dst: 'qiang', v: x.v, hp: x.hp, name: '扛久就習慣' }); }
  for (const q of PETS) if (s.pets[q] && (s.pets[q].left <= 0 || !alive(s, q))) { dismiss(s, q); s.events.push({ kind: 'petLeave', who: q }); }
  if (HEROES.includes('fairy') && alive(s, 'fairy')) { const n = petsOut(s).length, x = n && FX.sp(s, 'fairy', 6 * n); if (x) s.events.push({ kind: 'passive', who: 'fairy', name: '鼠輩互助會', sp: x.sp, v: x.v }); }
  if (FRONT.includes('zong') && alive(s, 'zong') && s.hp.zong <= STAT.zong.hp * .5) { const x = FX.ward(s, 'zong', 350); s.events.push({ kind: 'passive', who: 'zong', name: '老班底撐場', ward: x ? x.v : 350 }); }
  const list = [...HEROES, ...petsOut(s), 'boss', ...MINIONS].filter(id => alive(s, id)).map(id => [id, STAT[id].spd * (s.quick[id] ? 1.2 : 1) * (s.super[id] > 0 ? SUPER.spd : 1)]); s.quick = {};      // 上一回合防禦的人，這回合速度 ＋20%
  if (rage(s) > 1) s.events.push({ kind: 'rage', k: rage(s) }); if (alive(s, 'boss') && STAT.boss.spd2) list.push(['boss', STAT.boss.spd2]);
  for (const f of ['boss', ...MINIONS]) if (alive(s, f) && !s.plan[f]) planFoe(s, f);      // 剛上場或剛被叫回來的敵人，補上下一步要打誰
  s.queue = list.sort((a, b) => b[1] - a[1]).map(x => x[0]);
  { const lt = s.queue.filter(q => s.late[q]); if (lt.length) { s.queue = [...s.queue.filter(q => !s.late[q]), ...lt]; s.events.push({ kind: 'late', who: lt }); } s.late = {}; }      // 過號：上一回合被叫號使打中的人，這回合最後才動
  if (s.round === 1 && (s.run.ot >= 3 || s.affix === 'rush')) { const m = MINIONS.filter(x => alive(s, x)).sort((a, b) => STAT[b].spd - STAT[a].spd)[0]; if (m) { s.queue = [m, ...s.queue.filter(q => q !== m)]; s.events.push({ kind: 'rush', who: m }); } }
  return s.queue; }
// 輪到某個人（回傳 false＝這個人已經倒了，跳過）。自己身上「到下次行動前」的效果在這裡結束
export function beginTurn(s, id) {
  autoSub(s); if (!alive(s, id)) return false; s.onBonus = null; if (s.freeTurn === id) { s.freeTurn = null; return true; }      // 急件快遞：剛用完道具接著再動，護盾、防禦不重設
  if (HEROES.includes(id)) { if (s.ultHot > 0) s.ultHot--;      // 併案處理：放完奧義之後「下一位行動的同伴」才算（ultHot 2 → 1 的那一次行動）
    if (s.bonus[id] > 0) { s.bonus[id]--; s.onBonus = id; }      // 這一次是別人送的「再動一次」：不能再送給別人
    s.ward[id] = 0; if (s.guardian === id) s.guardian = null;      // 護盾、吸引攻擊都只到自己下次行動開始
    s.defend[id] = false; s.counter[id] = false; if (id === 'kevin') { s.aegis = false; s.taunt = false; } if (id === 'qiang') { s.carry = false; s.bulwark = false; } if (id === 'cha') s.friends = false; s.evade[id] = false; }
  return true;
}
// 敵人的意圖：每個敵人事先決定「下一次單體攻擊打誰」（s.plan），畫面才能照實預告。真正出手時如果那個人倒了才重抽
function planFoe(s, id) { const t = FRONT.filter(h => alive(s, h)); s.plan[id] = t.length ? t[Math.floor(s.rand() * t.length)] : null;
  if (id === 'boss' && s.L && s.L.echo && s.echo == null) { const ms = MINIONS.filter(m => alive(s, m)); s.echo = ms.length ? ms[Math.floor(s.rand() * ms.length)] : null; } }      // 鸚鵡：順便指定下一次要附議哪隻小兵（沒有小兵就自己打）
// 給畫面用：這個敵人下一步要做什麼。kind：atk 單體攻擊、drain 攻擊並扣 SP、aoe 打全體、heal 幫同伴回血、charge 蓄力、ult 大招（全體）、stun 理虧中
// target 已經把「幫忙擋」算進去（Kevin 的吸引、阿強的搬、茶茶的代擋與聊天），所以玩家開了嘲諷會馬上看到箭頭改指向坦克
export function intent(s, id) { if (!alive(s, id)) return null; const raw = s.plan[id] && alive(s, s.plan[id]) ? s.plan[id] : null;
  const target = !raw ? null : s.dodge && alive(s, 'cha') ? 'cha' : s.cover && alive(s, s.cover) ? s.cover : s.carry && alive(s, 'qiang') ? 'qiang' : s.taunt && alive(s, 'kevin') ? 'kevin' : s.guardian && alive(s, s.guardian) ? s.guardian : petGuard(s) || raw, weak = s.atkDown[id] > 0;
  // 頭目多的欄位：pow＝豬腦大招幾成威力；proj／lost＝猴子的大招綁在哪隻小兵身上、那隻是不是已經倒了；echo＝鸚鵡這次附議誰（lost＝那隻已經倒了，這次落空）
  if (id !== 'boss' && s.stun[id]) return { kind: 'stun' };
  if (id === 'boss') { if (s.broken) return { kind: 'stun' }; if (s.L.p2 && !s.p2 && s.hp.boss <= STAT.boss.hp * .5 && !s.charging) return { kind: 'phase2' }; if (s.L.tally) return s.count <= 0 ? { kind: 'ult', weak, hyped: !!s.fup.boss, tallyUlt: true } : { kind: 'atk', target, weak, hyped: !!s.fup.boss, tally: s.count }; if (s.charging) return { kind: 'ult', weak, locks: s.locks ? s.locks.slice() : null, lockN: s.lockN, wok: s.L.wok && s.wok && s.wok !== 'boss' && alive(s, s.wok) ? s.wok : null, wokPass: s.L.wok === 'pass', wokBack: s.L.wok === 'pass' && s.wok === 'boss', load: s.L.save && s.saveHp != null ? Math.round(s.saveHp / STAT.boss.hp * 100) : null, drain: s.L.moDrain >= 999, tickets: s.L.ticket ? FRONT.filter(h => alive(s, h) && ticketsOf(s, h)).length : 0, hyped: !!s.fup.boss, pow: s.L.layers ? roofPow(s) : s.L.brag ? bragPow(s) : null, proj: s.L.proj ? s.proj : null, lost: !!s.L.proj && !(s.proj && alive(s, s.proj)) }; if ((s.bossTurns + 1) % STAT.boss.cycle === STAT.boss.cycle - 1) return { kind: 'charge' };
    if (s.L.notice) return s.noticeT && alive(s, s.noticeT) ? { kind: 'atk', target: s.guardian && alive(s, s.guardian) ? s.guardian : s.noticeT, weak, heavy: true, then: '打完自己上護盾' } : { kind: 'notice', target: noticeWho(s) };
    if (s.L.backlog && s.backlogAtk) return { kind: 'aoe', weak, hex: '中毒' };
    if (s.L.reassign && s.reassign) { const ws = FRONT.filter(h => alive(s, h) && s.ward[h] > 0); return ws.length >= 2 ? { kind: 'atk', target: ws.sort((a, b) => s.ward[b] - s.ward[a])[0], weak, heavy: true, re: true } : { kind: 'aoe', weak, re: true }; }
    if (s.L.echo && s.echo) { if (!alive(s, s.echo)) return { kind: 'echo', echo: s.echo, lost: true }; const K = KINDS[s.kind[s.echo]], hurt = K.heal && hurtFoe(s); return hurt ? { kind: 'echo', echo: s.echo, act: 'heal', target: hurt } : { kind: 'echo', echo: s.echo, act: K.drain ? 'drain' : 'atk', target, weak, drain: K.drain }; }
    return { kind: 'atk', target, weak, hyped: !!s.fup.boss, credit: s.L.credit ? s.credit : 0 }; }
  const K = KINDS[s.kind[id]], nAct = (s.acts[id] || 0) + 1;
  if (K.sup) { const hurt = hurtFoe(s, id), canUp = alive(s, 'boss') && !s.fup.boss; return hurt && (nAct % 2 === 1 || !canUp) ? { kind: 'heal', target: hurt } : canUp ? { kind: 'cheer', target: 'boss' } : { kind: 'atk', target, weak }; } if (K.firstWard && nAct === 1) return { kind: 'ward', target: id }; if (K.wardAlly && nAct % 2 === 0) return { kind: 'ward', target: wardWho(s, id) };
  if (K.heal) { const hurt = hurtFoe(s); if (hurt) return { kind: 'heal', target: hurt, hype: !!K.hype && hurt !== 'boss' && hurt !== id }; }
  if (K.heavy && nAct % K.heavy === 0) return { kind: 'atk', target, weak, heavy: true }; if (K.hexMark || K.hexPoison) return { kind: 'atk', target, weak, hex: K.hexMark ? '列管' : '中毒' };
  return K.aoe ? { kind: 'aoe', weak } : { kind: K.drain ? 'drain' : 'atk', target, weak, drain: K.drain, smoke: !!K.smoke, late: !!K.late, pack: packN(s, id), hyped: !!s.fup[id], grudge: K.grudge ? s.grudge[id] || 0 : 0, then: K.selfWard ? '打完自己上護盾' : undefined }; }
// 傷害預估（不含浮動與爆擊）：普通攻擊或某一招打某個敵人大約多少。打不到（護衛中）回傳 0；這一招不是攻擊回傳 null
const SKPOW = { draft: 1.7, sweep: s => foes(s).length === 1 ? 1.5 : .75, bash: 1.4, barrage: .8, burn: 1.1, freeze: 1, delay: .7, deal: 1.2, box: s => 1.5 * (1 + .3 * s.duty), probe: .9, expose: (s, t) => t === 'boss' && s.broken ? 2 : 1.3, backdoor: 1.1, mice: .45, news: 1.2, overtime: 1, allnight: 2 };
export function preview(s, id, target, key) { const sk = key && SKILLS[id].find(x => x.key === key), fd = sk && sk.fx && sk.fx.find(x => x[0] === 'dmg'), pw = key ? SKPOW[key] ?? (fd ? fd[1] : null) : 1; if (pw == null) return null; if (!alive(s, target)) return 0;
  if (target === 'boss' && guarded(s) && !(sk && sk.pierce)) return 0; const m = typeof pw === 'function' ? pw(s, target) : pw, armor = (target !== 'boss' && (key ? KINDS[s.kind[target]].dull : KINDS[s.kind[target]].armor) || 1) * (!key && smoked(s, id) ? .5 : 1);
  return Math.round(STAT[id].atk * m * s.run.atk * (has(s, 'allnighter') && s.hp[id] < STAT[id].hp * .5 ? 1.3 : 1) * (s.affix === 'brief' && s.round <= 1 ? .5 : 1) * (key ? (isPlus(s.run, id, key) ? 1.25 : 1) * (has(s, 'redpen') ? 1.2 : 1) : has(s, 'cutter') ? 1.25 : 1) * (s.super[id] > 0 ? SUPER.atk : 1) * (s.atkUp > 0 ? 1.5 : 1) * (s.up[id] > 0 ? 1.25 : 1) * (s.bless[id] ? 2 : 1) * (id === 'hui' ? 1 + .2 * s.overtime : 1) * (id === 'zhe' ? zheK(s.run) : 1) * (s.fairyBuff && (id === 'zong' || id === 'hui') ? 1.2 : 1) * (target === 'boss' && s.broken ? (has(s, 'weakpoint') ? 2 : 1.5) : 1) * (s.mark[target] > 0 ? 1.3 : 1) * (armor || 1) * (target === 'boss' && mimicOf(s) && mimicOf(s) === (key ? (sk && sk.type) || null : ATK_TYPE[id]) ? .5 : 1) * (s.run.job ? jobDmg(s, { basic: !key }, false, key ? (sk && sk.type) || null : ATK_TYPE[id]) : 1)); }
export const canUlt = (s, id) => !jobBlock(s, 'ult') && s.mo >= ultCost(s) && s.sp[id] >= STAT[id].cost && !(id === 'wu' && (s.onBonus === id || s.extra >= EXTRA_MAX));

// 打敵人：回傳一筆結果 { dst, v, guard, crit, kill, brk, hp, shield, pot }
// ---- 11/24 改版的核心強化與職位用到的小工具 ----
function brokeHook(s, r) { if (has(s, 'seal') && !s.sealed) { s.sealed = s.round; r.sealed = true; } }      // 議程封存：理虧之後，全隊下一招加強（留到下回合結束）
function burnHook(s, id, r) { if (!has(s, 'drill') || s.drillDone) return; s.drillDone = true; const fs = foes(s).filter(f => s.burn[f] > 0); if (!fs.length) return; r.drill = []; for (const f of fs) { const h = hitFoe(s, id, f, 800, { type: 'fire', noCrit: true }); if (h) { (r.hits || (r.hits = [])).push({ ...h, drill: true }); r.drill.push(f); } } }      // 火災演習
// 第二批的核心強化（12/10）
function ctrlHook(s, fs, r) { fs = [...new Set(fs)].filter(f => f && alive(s, f)); if (!has(s, 'table') || s.tableDone || !fs.length) return; s.tableDone = true; s.tabled = { round: s.round, fs }; r.tabled = fs.slice(); for (const f of fs) addFx(r, FX.tag(f, '擱置再議　打他都算弱點')); }      // 擱置再議：每回合第一次延後或打暈敵人
const poisonOn = (s, f, v, n) => { const k = has(s, 'lunchbox'); s.poison[f] = { v: Math.round(v * (k ? 1.6 : 1)), n: n + (k ? 1 : 0) }; };      // 隔夜便當：中毒 ＋60%、多一回合
function welfareWard(s, list, r) { if (s.run.job !== 'welfare' || s.welRound === s.round || !list.length) return; s.welRound = s.round; for (const h of [...new Set(list)]) addFx(r, FX.ward(s, h, 400, '福利委員')); }
function hitFoe(s, src, dst, base, o = {}) {
  if (!alive(s, dst)) return null; const type = o.type ?? s.curType ?? ATK_TYPE[src] ?? null, lk = {};
  if (dst === 'boss' && s.spot && !o.pierce) return { src, dst, v: 0, guard: true, spot: true, hp: s.hp.boss, shield: s.shield };      // 才藝副總：追光燈下全部閃過（鎖也拆不到）
  if (dst === 'boss' && s.L.toast && o.basic && !s.cmd.toast && !s.broken && (s.toast || 0) < TOAST_MAX) { s.cmd.toast = true; s.toast = (s.toast || 0) + 1; lk.toast = s.toast; }      // 續杯協理：被普攻打中就多一杯（一個指令算一次）
  // 屬性鎖：頭目蓄力中，用鎖上的屬性打他一下拆一個（一個指令最多拆一個；護衛中、被甩鍋也算）。全拆 → 大招取消、頭目理虧
  if (dst === 'boss' && s.locks && s.locks.length && type && !s.cmd.lock) { const i = s.locks.indexOf(type); if (i >= 0) { s.locks.splice(i, 1); s.cmd.lock = true; lk.lock = s.locks.length; lk.lockType = type; if (!s.locks.length) { s.locks = null; s.charging = false; s.broken = true; s.shield = 0; s.tally.brk++; lk.lockAll = true; lk.brk = true; } } }
  if (dst === 'boss' && guarded(s) && !o.pierce) return { src, dst, v: 0, guard: true, hp: s.hp.boss, shield: s.shield, ...lk };
  if (dst === 'boss' && s.L.pot && !s.potUsed && !o.pierce) { const m = MINIONS.find(x => alive(s, x)); if (m) { s.potUsed = true; return { ...hitFoe(s, src, m, base, { ...o, type }), pot: true, ...lk }; } }      // 甩鍋：這回合第一下由小兵背
  const bl = !!s.bless[src]; if (bl) s.bless[src] = false; const crit = bl || (!o.noCrit && s.rand() < .12); let v = vary(s, base) * s.run.atk * (has(s, 'allnighter') && !o.item && HEROES.includes(src) && s.hp[src] > 0 && s.hp[src] < STAT[src].hp * .5 ? 1.3 : 1) * (s.affix === 'brief' && s.round <= 1 ? .5 : 1) * (s.super[src] > 0 ? SUPER.atk : 1) * (s.atkUp > 0 ? 1.5 : 1) * (s.up[src] > 0 ? 1.25 : 1) * (crit ? (bl ? 2 : 1.5) : 1) * (src === 'hui' ? 1 + .2 * s.overtime : 1) * (src === 'zhe' ? zheK(s.run) : 1) * (s.fairyBuff && (src === 'zong' || src === 'hui') ? 1.2 : 1) * (dst === 'boss' && s.broken ? (has(s, 'weakpoint') ? 2 : 1.5) : 1) * (s.mark[dst] > 0 ? 1.3 : 1); const armor = o.basic && dst !== 'boss' && KINDS[s.kind[dst]].armor; if (armor) v *= armor; const dull = s.inSkill && dst !== 'boss' && KINDS[s.kind[dst]].dull; if (dull) v *= dull; const gl = dst === 'boss' && gateLocked(s, type), wk = !!type && weakOf(s, dst).includes(type) && !gl; if (wk) v *= (has(s, 'tabs') ? 1.5 : 1.3) + (setOn(s.run, '火力') ? .15 : 0); if (s.run.job) v *= jobDmg(s, o, wk, type);
  if (dst === 'boss' && s.L.plates) v *= plateK(s); const tin = dst === 'boss' && !!s.L.tiers && s.tier === 2 && !!o.basic; if (tin) v *= .5;      // 剪黏護甲打折；鐵皮那一層普通攻擊減半
  const mim = dst === 'boss' && !!s.L.mimic && !!type && s.mimic === type; if (mim) v *= .5; if (dst === 'boss' && s.L.mimic && type) s.cmd.mimicNext = type;      // 鸚鵡：剛學過的屬性只吃一半；這一下的屬性記起來，下一個指令開始算
  let combo = null, chip2 = 0;
  if (type === 'ice' && s.burn[dst] > 0) { combo = 'ice'; v *= 1.4; s.burn[dst] = 0; } else if (type === 'fire' && s.poison[dst] && s.poison[dst].n > 0) { combo = 'fire'; v *= 1.4; s.poison[dst].n = 0; }
  else if (type === 'blunt' && dst !== 'boss' && s.stun[dst]) { combo = 'blunt'; v *= 1.4; } else if (type === 'holy' && s.atkDown[dst] > 0) { combo = 'holy'; v *= 1.2; chip2 = 1; }
  else if (type === 'dark' && s.mark[dst] > 0) { combo = 'dark'; v *= 1.2; } else if (type === 'slash' && s.fward[dst] > 0) combo = 'slash';
  if (s.inSkill) v *= s.plusK * (has(s, 'redpen') ? 1.2 : 1); else if (s.inUlt) { if (has(s, 'thermos')) v *= 1.25; } else if (o.basic && has(s, 'cutter')) v *= 1.25; v = Math.round(v);
  const fab = combo === 'slash' ? 0 : Math.min(s.fward[dst] || 0, v); if (fab > 0) { s.fward[dst] -= fab; v -= fab; }      // 敵人的護盾先吸收（弱點、削底氣、拆鎖照算）
  let tierDown = false; if (dst === 'boss' && s.L.tiers && s.tier > 1 && s.hp.boss - v <= tierFloor(s)) { v = Math.max(0, s.hp.boss - tierFloor(s)); tierDown = true; }      // 一下打不穿兩層：多的傷害不算
  s.hp[dst] = Math.max(0, s.hp[dst] - v); const r = { src, dst, v, crit, weak: true, kill: s.hp[dst] <= 0, hp: s.hp[dst], type, ...lk }; if (tin) { r.armor = true; r.weak = false; } if (tierDown) { if (tierDrop(s)) r.brk = true; r.tierDown = s.tier; } if (fab > 0) { r.fab = fab; r.fward = s.fward[dst]; } if (combo) r.combo = combo; if (wk) { r.wk = true; if (!s.cmd.mo) { s.cmd.mo = true; r.wkMo = has(s, 'applause') ? 10 : 6; gain(s, r.wkMo); } } if (armor) { r.armor = true; r.weak = false; } if (dull) { r.dull = true; r.weak = false; const G = KINDS[s.kind[dst]].grudge; if (G && alive(s, dst) && (s.grudge[dst] || 0) < 2 && !s.cmd.grudge) { s.cmd.grudge = true; s.grudge[dst] = (s.grudge[dst] || 0) + 1; r.grudge = s.grudge[dst]; } }      // 一個指令最多記一筆（連打兩下的招式也只算一筆）
  if (dst === 'boss' && s.L.fee && o.basic && s.sign > 0 && v > 0) { s.sign--; r.sign = s.sign; }      // 不夜城：普攻打中一下，招牌暗一格
  if (dst === 'boss' && s.L.layers && s.inSkill && s.layers > 0 && !s.layerHit) { s.layers--; s.layerHit = true; r.layerDown = s.layers; }      // 鐵皮：一招拆一層
  if (r.kill && dst === s.proj) r.projDown = true;      // 猴子的臨時專案被打倒：大招放不出來了
  if (mim) r.mimic = true; if (gl) r.gateLock = type;
  if (r.kill && s.glock && s.glock[dst] && alive(s, 'boss') && !gateLocked(s, s.glock[dst])) r.unlock = s.glock[dst];      // 打倒警衛：那個弱點解開了
  if (r.kill && dst !== 'boss' && s.L && s.L.credit && alive(s, 'boss')) { s.credit = Math.min(3, (s.credit || 0) + 1); r.credit = s.credit; if (!s.broken) { s.shield = Math.max(0, s.shield - 2); r.bossShield = s.shield; if (s.shield === 0) { s.broken = true; s.tally.brk++; r.creditBrk = true; } } }      // 豬腦搶功：打倒小兵他變強，但底氣掉 2
  if (r.kill && s.mark[dst] > 0) { s.mark[dst] = 0; gain(s, 20); r.bounty = true; if (FRONT.includes('heilun') && alive(s, 'heilun')) { const x = FX.sp(s, 'heilun', 10, '成交有回饋'); if (x) r.fxs = [x]; } if (has(s, 'bounty')) { r.bountySp = 25; for (const h of FRONT) if (alive(s, h)) s.sp[h] = Math.min(STAT[h].sp, s.sp[h] + 25); } }
  if (wk && s.run.job === 'window' && !s.cmd.jsp && HEROES.includes(src) && (s.winN || 0) < 3) { s.cmd.jsp = true; s.winN = (s.winN || 0) + 1; const x = FX.sp(s, src, 8, '專案窗口'); if (x) (r.fxs || (r.fxs = [])).push(x); }
  if (wk && has(s, 'cosign') && HEROES.includes(src) && !s.cosignDone && alive(s, dst)) { const w = s.wkBy[dst] || (s.wkBy[dst] = []); if (!w.includes(src)) w.push(src); if (w.length >= 2) { s.cosignDone = true; r.cosign = true; gain(s, 6); if (dst === 'boss' && !s.broken && !s.xChip) { s.xChip = true; s.shield = Math.max(0, s.shield - 1); if (s.shield === 0) { s.broken = true; r.brk = true; s.tally.brk++; } } } }
  if (dst === 'boss' && !s.broken && !r.kill) { const first = wk && !s.cmd.chip, more = (first ? 1 : 0) + chip2, base = (o.sh ?? 1) - (s.L.firm && !wk ? 1 : 0), dec = s.L.plates ? (first ? 1 : 0) : base + more; if (wk) s.cmd.chip = true; if ((s.L.firm || s.L.plates) && !wk && dec === 0) r.firm = true; if (s.L.plates && dec) r.plate = s.shield - dec; s.shield = Math.max(0, s.shield - dec);      // firm（v0.48 重新設計的頭目）：沒打中弱點的那一下削不動底氣（招式自己寫明多削的照算）。學歧路旅人：先找弱點才破得了防
    if (s.charging) s.bragLow = Math.min(s.bragLow, s.shield); if (s.shield === 0) { s.broken = true; r.brk = true; s.tally.brk++; } }
  if (r.brk || r.creditBrk || r.lockAll) brokeHook(s, r);
  if (dst === 'boss') r.shield = s.shield; check(s); return r;
}
// 打我方。list：[[id, 傷害]]。各種「幫忙擋」的效果在這裡處理；回傳 [{ dst, v, guard, miss, kill, hp }]，另外 out.counters 是反擊打回去的結果
function hitHeroes(s, src, list) {
  const out = []; out.counters = []; const single = list.length === 1;
  if (s.aegis && alive(s, 'kevin')) { let sum = 0; for (const [id, v] of list) { if (!alive(s, id)) continue; sum += v; if (id !== 'kevin') out.push({ src, dst: id, v: 0, guard: true, hp: s.hp[id] }); }
    const v = Math.min(s.hp.kevin - 1, Math.round(sum * .35 * s.run.def)); s.hp.kevin -= v; out.unshift({ src, dst: 'kevin', v, cover: true, hp: s.hp.kevin }); return out; }      // 鐵壁不會讓 Kevin 倒下
  if (s.bulwark && alive(s, 'qiang')) { let sum = 0; for (const [id, v] of list) { if (!alive(s, id)) continue; sum += id === 'qiang' ? v : v * .5; if (id !== 'qiang') out.push({ src, dst: id, v: 0, guard: true, hp: s.hp[id] }); }
    const v = Math.min(s.hp.qiang - 1, Math.round(sum * .6 * s.run.def)); s.hp.qiang -= v; out.unshift({ src, dst: 'qiang', v, cover: true, hp: s.hp.qiang }); const c = hitFoe(s, 'qiang', src, (STAT.qiang.atk * .9 + v * .8) * (has(s, 'riposte') ? 1.8 : 1), { noCrit: true }); if (c) out.counters.push(c); return out; }
  if (single && s.dodge && alive(s, 'cha')) { s.dodge = false; out.taunted = list[0][0]; out.push({ src, dst: 'cha', v: 0, miss: true, hp: s.hp.cha }); return out; }
  if (single && s.cover && alive(s, s.cover)) { const to = s.cover; s.cover = null; if (to !== list[0][0]) out.taunted = list[0][0]; list = [[to, list[0][1] * .5]]; }
  else if (single && s.carry && alive(s, 'qiang')) { if (list[0][0] !== 'qiang') out.taunted = list[0][0]; list = [['qiang', list[0][1] * .6]]; s.duty = Math.min(3, s.duty + 1); out.duty = s.duty; }
  else if (single && s.taunt && alive(s, 'kevin')) { if (list[0][0] !== 'kevin') out.taunted = list[0][0]; list = [['kevin', list[0][1] * .7]]; }
  else if (single && s.guardian && alive(s, s.guardian)) { if (list[0][0] !== s.guardian) out.taunted = list[0][0]; list = [[s.guardian, list[0][1]]]; }
  else if (single && petGuard(s)) { out.taunted = list[0][0]; list = [['zong', list[0][1] * PET.guard]]; }
  for (const [id, raw] of list) { if (!alive(s, id)) continue; if (s.evade[id]) { s.evade[id] = false; const m = { src, dst: id, v: 0, miss: true, hp: s.hp[id] }; if (!s.dodged && FRONT.includes('you') && alive(s, 'you')) { s.dodged = true; m.fxs = [FX.mo(s, 5, '看破不說破')]; } out.push(m); continue; }
    const ctr = !!s.counter[id]; let v = Math.round(vary(s, raw) * Math.max(.65, s.run.def) * (s.hmark[id] > 0 ? 1.3 : 1) * (s.defend[id] ? .5 : 1) * (s.meeting ? .6 : 1) * (s.friends ? .5 : 1) * (ctr ? .4 : 1) * (s.super[id] > 0 ? SUPER.def : 1)); const ab = Math.min(s.ward[id] || 0, v); if (ab > 0) { s.ward[id] -= ab; v -= ab; } const saved = s.endure > 0 && v >= s.hp[id]; if (saved) v = s.hp[id] - 1; const aid = v >= s.hp[id] && !s.aidUsed && !PETS.includes(id) && has(s, 'firstaid'); if (aid) s.aidUsed = true;
    s.hp[id] = aid ? Math.round(STAT[id].hp * .3) : Math.max(0, s.hp[id] - v); out.push({ src, dst: id, v, ab, ward: s.ward[id] || 0, def: !!s.defend[id] || ctr, endure: saved, aid, kill: s.hp[id] <= 0, hp: s.hp[id] }); if (s.hp[id] <= 0 && s.super[id] > 0) s.super[id] = 0;
    if (ab > 0 && has(s, 'bumper') && !s.bumpDone && !PETS.includes(id) && alive(s, src)) { s.bumpDone = true; const c = hitFoe(s, id, src, Math.min(1800, Math.round(ab * 1.5)), { noCrit: true }); if (c) out.counters.push({ ...c, bumper: true }); }      // 防撞條：每回合第一次護盾擋下攻擊，照擋掉的量回敬（畫面當成反擊來演）
    if (ctr) { s.counter[id] = false; if (alive(s, id)) { const c = hitFoe(s, id, src, STAT[id].atk * 1.2 * (has(s, 'riposte') ? 1.8 : 1)); if (c) out.counters.push(c); } } }
  for (const h of out) if (h.kill && PETS.includes(h.dst)) { dismiss(s, h.dst); h.petDown = true; }
  check(s); return out;
}

// ---------- 我方指令。都回傳 { kind, id, ... , hits:[…] } ----------
// 普通攻擊：回復自己 6% 最大 SP（至少 8）。防禦：受傷減半，另外回 10 SP
export function doAttack(s, id, target) { s.cmdLog.push(['a', id, target]); newCmd(s); const sm = smoked(s, id); s.smoke[id] = null; const hits = [hitFoe(s, id, target, STAT[id].atk * (sm ? .5 : 1), { basic: true, type: ATK_TYPE[id], sh: id === 'senpai' ? 2 : 1 })].filter(Boolean);
  const spGain = Math.min(STAT[id].sp - s.sp[id], Math.max(8, Math.round(STAT[id].sp * .06)) * (has(s, 'mug') ? 2 : 1) * cycSp(s.run)); s.sp[id] += spGain; const r = { kind: 'attack', id, target, hits, smoked: sm, spGain, mo: gain(s, MO.attack) }; if (s.L && s.L.wok === 'pass' && s.wok === id && target === 'boss' && s.charging && hits.length) { s.wok = 'boss'; r.wokPass = true; }      // 甩鍋課長：背鍋的人普攻打他，鍋甩回去
  rider(s, id, target, r);
  if (s.affix === 'retort' && hits[0] && !hits[0].guard && alive(s, id)) { const v = Math.min(s.hp[id] - 1, Math.round(STAT[id].hp * .08)); if (v > 0) { s.hp[id] -= v; r.selfDmg = v; r.selfHp = s.hp[id]; addFx(r, FX.tag(id, `被回嘴　－${v}`)); } }      // 詞綴「會回嘴」：普攻打中就掉血，不會倒下
  { const h0 = hits[0], ok = h0 && !h0.guard && alive(s, h0.dst);
    if (s.lunch[id] && h0 && alive(s, target)) { s.lunch[id] = false; const x = hitFoe(s, id, target, 900, { type: 'blunt', noCrit: true }); if (x) { hits.push({ ...x, nap: true }); r.nap = true; } }      // 午休守門員：防禦完的反擊
    if (has(s, 'notes') && !s.notesAtk && ok) { s.notesAtk = true; s.mark[h0.dst] = Math.max(s.mark[h0.dst] || 0, 1); r.marked = [h0.dst]; addFx(r, FX.tag(h0.dst, '小組共筆　標記')); }
    if (has(s, 'relay') && !s.relayDone) { const t = lowSp(s, id); if (t) { s.relayDone = true; addFx(r, FX.sp(s, t, 18, '茶水間接力')); addFx(r, FX.mo(s, 3)); } } }
  r.sp = s.sp[id]; return after(s, id, r); }
export function doDefend(s, id) { if (jobBlock(s, 'defend')) return null; s.cmdLog.push(['d', id]); newCmd(s); s.defend[id] = true; s.smoke[id] = null; const spGain = Math.min(10 * cycSp(s.run), STAT[id].sp - s.sp[id]); s.sp[id] += spGain; s.quick[id] = true; const r = { kind: 'defend', id, spGain, sp: s.sp[id], mo: gain(s, MO.defend) }; if (s.ticket && s.ticket[id] > 0) { r.ticketOff = s.ticket[id]; s.ticket[id] = 0; }      // 奧客的客訴單：防禦一次就撕掉
  if (has(s, 'cheatsheet') && FRONT.includes(id)) addFx(r, FX.heal(s, id, Math.round(STAT[id].hp * .08), '急救小抄')); if (FRONT.includes(id)) { if (s.run.job === 'risk' && s.riskRound !== s.round) { s.riskRound = s.round; addFx(r, FX.ward(s, id, 400, '風控專員')); addFx(r, FX.mo(s, 8)); }
    if (has(s, 'nap') && !s.napDone) { s.napDone = true; addFx(r, FX.ward(s, id, 500, '午休守門員')); s.guardian = id; s.lunch[id] = true; addFx(r, FX.tag(id, '我來擋')); }
    if (has(s, 'rota') && (s.rotaN || 0) < 2) { const t = FRONT.filter(h => alive(s, h) && !(s.rotaGot || (s.rotaGot = {}))[h + ':' + s.round]).sort((a, b) => s.hp[a] / STAT[a].hp - s.hp[b] / STAT[b].hp)[0]; if (t) { s.rotaN = (s.rotaN || 0) + 1; s.rotaGot[t + ':' + s.round] = true; addFx(r, FX.heal(s, t, Math.round(STAT[t].hp * .06), '公假輪休')); addFx(r, FX.sp(s, t, 12)); } } }
  return after(s, id, r); }
export const CHEER_SP = 60;      // 後排的應援：除了加氣勢，前排每個人再回這麼多 SP（11/21 使用者：後排的人也要能幫忙回 SP）
export function doCheer(s, id = s.back || 'vivi') { s.cmdLog.push(['c', id]); const r = { kind: 'cheer', id, mo: gain(s, MO.cheer) }; for (const h of FRONT) if (alive(s, h)) addFx(r, FX.sp(s, h, CHEER_SP));
  if (has(s, 'megaphone')) { const t = lowHp(s); if (t) addFx(r, FX.heal(s, t, Math.round(STAT[t].hp * .15), '加油棒')); r.mo = gain(s, 5); }
  return r; }
export const itemsLeft = s => s.run.ot >= 1 ? Math.max(0, 2 - s.itemUses) : 99;
export function itemTargets(s, key, user) { const it = ITEMS[key]; if (!it || itemsLeft(s) <= 0) return [];
  if (it.aim === 'foe') return foes(s); if (it.aim !== 'ally') return ['all'];
  let l = it.revive ? fallen(s) : HEROES.filter(id => alive(s, id) && (it.hp && !it.cleanse ? s.hp[id] < STAT[id].hp && id !== 'vivi' : it.sp ? s.sp[id] < STAT[id].sp : id !== 'vivi'));
  if (s.run.job === 'welfare' && user && (key === 'tea' || key === 'coffee') && FRONT.filter(h => alive(s, h)).length >= 2) l = l.filter(h => h !== user);      // 福利委員：奶茶咖啡要給別人
  return l; }
export const ITEM_COST = { highlighter: 45, toner: 45, poncho: 45, earplug: 30, notice: 40, stamp: 35, tonic: 35, usb: 75, bento: 30, ticket: 35, snackbox: 40, aircon: 45, shredder: 75 };      // 報帳處的價格（普通道具＝福利社半價）
export const itemCost = (run, k, where) => { const it = ITEMS[k], base = where === 'store' ? it.price : ITEM_COST[k] ?? Math.ceil(it.price / 2); return base == null ? null : Math.ceil(base * (run.job === 'buyer' ? .75 : 1)); };
export function doItem(s, id, key, target) { s.cmdLog.push(['i', id, key, target]);
  const it = ITEMS[key]; s.items[key]--; s.itemUses++; s.smoke[id] = null; newCmd(s); const r = { kind: 'item', id, key, target, hits: [] }, ik = s.affix === 'audit' ? .6 : 1 /* 詞綴「用品稽核」：傷害、回復、護盾只剩六成 */; s.itemBy.push(id); s.itemKinds.push(key); if (s.spot) { s.spot = false; r.spotOff = true; }
  if (it.aim === 'ally') {
    if (it.cleanse && cleanse(s, target)) addFx(r, FX.tag(target, '解除異常'));
    if (it.hp) { r.heal = Math.min(Math.round(it.hp * jobHeal(s) * ik), STAT[target].hp - s.hp[target]); s.hp[target] += r.heal; if (r.heal > 0) welfareWard(s, [target], r); }
    if (it.sp) { r.spGain = Math.min(Math.round(it.sp * ik), STAT[target].sp - s.sp[target]); s.sp[target] += r.spGain; }
    if (it.up) { s.up[target] = Math.max(s.up[target] || 0, it.up); addFx(r, FX.tag(target, '攻擊力 ↑')); }
    if (it.revive) { r.revive = true; r.heal = Math.round(STAT[target].hp * it.revive); r.bench = raise(s, target, r.heal).bench; }
    if (it.ward) addFx(r, FX.ward(s, target, Math.round(it.ward * ik))); if (it.evade) { s.evade[target] = true; addFx(r, FX.tag(target, '閃過下一擊')); } if (it.regen) { s.regen[target] = { v: Math.round(it.regen[0] * ik), n: it.regen[1] }; addFx(r, FX.tag(target, '再生')); }
    r.hp = r.bench ? r.heal : s.hp[target]; r.sp = r.bench ? s.run.sp[target] : s.sp[target];
    if (has(s, 'recycle') && !s.recycled && (it.hp || it.sp || it.revive || it.ward || it.regen) && alive(s, target)) { s.recycled = true; addFx(r, FX.ward(s, target, 400, '回收分類')); }
  } else if (it.aim === 'party') { for (const h of FRONT) if (alive(s, h)) { if (it.cleanse && cleanse(s, h)) addFx(r, FX.tag(h, '解除異常')); if (it.hp) addFx(r, FX.heal(s, h, Math.round(it.hp * ik))); if (it.ward) addFx(r, FX.ward(s, h, Math.round(it.ward * ik))); if (it.sp) addFx(r, FX.sp(s, h, Math.round(it.sp * ik))); } if (it.mo) addFx(r, FX.mo(s, it.mo)); }
  else if (it.aim === 'team') { if (it.mo) addFx(r, FX.mo(s, it.mo)); }
  else { const tg = it.aim === 'foes' ? foes(s) : [target].filter(f => f && alive(s, f)), hitL = [];
    for (const f of tg) { if (it.dmg) { const h = hitFoe(s, id, f, it.dmg * ik, { type: it.type, noCrit: true, item: true }); if (h) { r.hits.push(h); if (!h.guard && !h.kill && alive(s, h.dst)) hitL.push(h.dst); } } else if (alive(s, f)) hitL.push(f); }
    for (const f of hitL) { if (it.burn) { s.burn[f] = Math.max(s.burn[f] || 0, has(s, 'ember') ? it.burn + 1 : it.burn); r.burns = [...(r.burns || []), f]; }
      if (it.poison) { poisonOn(s, f, it.poison[0] * s.run.atk, it.poison[1]); addFx(r, FX.tag(f, '中毒')); }
      if (it.delay && s.queue.includes(f)) { const moved = s.queue.filter(q => q === f); s.queue = s.queue.filter(q => q !== f).concat(moved); r.delayed = f; addFx(r, FX.tag(f, '延到最後')); }
      if (it.down) { weaken(s, f, it.down[1], it.down[0]); r.down = [...(r.down || []), f]; }
      if (it.mark) { s.mark[f] = Math.max(s.mark[f] || 0, it.mark); r.marked = [...(r.marked || []), f]; }
      if (it.stun) { if (f === 'boss') chipBoss(s, it.stunSh, r); else { s.stun[f] = true; (r.stunned || (r.stunned = [])).push(f); addFx(r, FX.tag(f, '暈眩')); } }
      if (it.sh && f === 'boss') chipBoss(s, it.sh, r); }
    if (r.burns) burnHook(s, id, r); ctrlHook(s, [r.delayed, ...(r.stunned || [])], r);
    if (has(s, 'recycle') && !s.recycled && it.dmg && hitL.length) { s.recycled = true; for (const f of hitL) s.mark[f] = Math.max(s.mark[f] || 0, 2); r.marked = [...new Set([...(r.marked || []), ...hitL])]; addFx(r, FX.tag(hitL[0], '回收分類　標記')); } }
  r.mo = gain(s, MO.item);
  if (has(s, 'express') && !s.expressed && alive(s, id)) { s.expressed = true; r.quick = true; s.queue.unshift(id); s.freeTurn = id; }      // 急件快遞：每場第一件道具不用掉行動
  return after(s, id, r);
}
// 直接削頭目底氣（道具、核心強化用）。回傳有沒有因此理虧
function chipBoss(s, n, r) { if (!alive(s, 'boss') || s.broken || !n) return false; s.shield = Math.max(0, s.shield - n); r.shield = s.shield; r.chip = (r.chip || 0) + n; if (s.shield === 0) { s.broken = true; s.tally.brk++; r.brk = true; brokeHook(s, r); } return !!r.brk; }
// 換人（FFX 式）：輪到前排某個人時，可以把他換下去、換一位候補上來，用掉這次行動；換上來的人下一回合開始行動。名冊順序跟著換，打完也維持
export const bench = s => s.run.roster.filter(id => id !== 'vivi' && !HEROES.includes(id) && s.run.hp[id] > 0);
// 候補區（11/21 使用者）：倒下的人自動換候補上來；候補每回合回三分之一 HP 與 SP（三回合全滿，倒下的不回）；復活的招式與道具救得到候補區倒下的人
export const BENCH_ROUNDS = 3;
export const benchDown = s => s.run.roster.filter(id => id !== 'vivi' && !HEROES.includes(id) && !(s.run.hp[id] > 0)), fallen = s => [...FRONT.filter(h => !alive(s, h)), ...benchDown(s)];
const raise = (s, h, v) => { const on = HEROES.includes(h); if (on) s.hp[h] = v; else s.run.hp[h] = v; return { dst: h, v, hp: v, revive: true, bench: !on }; };
function benchRest(s) { const run = s.run, out = []; for (const id of run.roster) { if (id === 'vivi' || HEROES.includes(id) || !(run.hp[id] > 0)) continue; const n = has(s, 'sofa') ? 2 : BENCH_ROUNDS, h = Math.min(STAT[id].hp - run.hp[id], Math.ceil(STAT[id].hp / n)), p = Math.min(STAT[id].sp - run.sp[id], Math.ceil(STAT[id].sp / n)); if (h > 0 || p > 0) { run.hp[id] += h; run.sp[id] += p; out.push(id); } } return out; }
// 前排有人倒下、候補有人站著：照名冊順序補上來。換上來的人下一回合開始行動。回傳這次換了誰（給畫面演）；規則自己在每次行動前、每回合開始前也會叫一次，所以模擬器不用另外處理
export function autoSub(s) { const out = []; if (s.over) return out; for (const id of FRONT.slice()) { if (alive(s, id)) continue; const sub = bench(s)[0]; if (!sub) break; swapIn(s, id, sub); out.push({ id, sub, hp: s.hp[sub], sp: s.sp[sub] }); } return out; }
export function doSwap(s, id, sub) { const i = HEROES.indexOf(id), j = FRONT.indexOf(id); if (i < 0 || j < 0 || !bench(s).includes(sub) || jobBlock(s, 'swap')) return null; s.cmdLog.push(['w', id, sub]); newCmd(s); swapIn(s, id, sub);
  const free = s.swapRound !== s.round && s.onBonus !== id; s.swapRound = s.round; if (free) s.queue.unshift(sub);      // 每回合第一次換人不用掉行動：換上來的人接著行動（第二次起才用掉行動）
  const r = { kind: 'swap', id, sub, free, mo: free ? s.mo : gain(s, MO.item) }; if (s.spot) { s.spot = false; r.spotOff = true; } if (has(s, 'shift') && !s.shiftDone) { s.shiftDone = true; addFx(r, FX.ward(s, sub, 600, '輪班表')); addFx(r, FX.sp(s, sub, 35)); } r.hp = s.hp[sub]; r.sp = s.sp[sub]; return r; }
function swapIn(s, id, sub) { const i = HEROES.indexOf(id), j = FRONT.indexOf(id), run = s.run; if (s.super[id] > 0) s.super[id] = 0;
  run.hp[id] = Math.max(0, s.hp[id]); run.sp[id] = s.sp[id]; HEROES[i] = sub; FRONT[j] = sub; s.hp[sub] = run.hp[sub]; s.sp[sub] = run.sp[sub];
  { const a = run.roster.indexOf(id), b = run.roster.indexOf(sub); [run.roster[a], run.roster[b]] = [run.roster[b], run.roster[a]]; }
  BOSS_ULT[sub] = Math.round(s.ultK * (.82 + .18 * STAT[sub].hp / 2680));
  for (const k of ['ward', 'regen', 'up', 'smoke', 'hmark', 'hpoison', 'defend', 'evade', 'counter', 'bless', 'bonus', 'late']) if (s[k]) s[k][id] = k === 'ward' || k === 'up' || k === 'hmark' ? 0 : null;      // 換下去的人身上的狀態都清掉
  if (id === 'kevin') { s.taunt = false; s.aegis = false; } if (id === 'qiang') { s.carry = false; s.bulwark = false; } if (id === 'cha') { s.friends = false; s.dodge = false; } if (s.cover === id) s.cover = null; if (s.guardian === id) s.guardian = null;
  if (s.wok === id) s.wok = sub; if (s.noticeT === id) s.noticeT = sub; for (const f in s.plan) if (s.plan[f] === id) s.plan[f] = sub;      // 敵人原本瞄準他的，改瞄準換上來的人
  s.queue = s.queue.filter(q => q !== id); s.fairyBuff = HEROES.includes('fairy'); }
// 招式現在能不能用：SP 夠、而且有對象（補血要有人受傷、代擋要有別的同伴）
const allyPool = (s, id, sk) => { const a = sk.ally || 'hurt', f = FRONT.filter(h => alive(s, h)); return a === 'down' ? fallen(s) : a === 'hurt' ? f.filter(h => s.hp[h] < STAT[h].hp) : a === 'other' ? f.filter(h => h !== id) : a === 'sp' ? f.filter(h => h !== id && s.sp[h] < STAT[h].sp) : f; };
// 「再動一次」的護欄：被送行動的那一次不能再送給別人；全隊一回合最多多動 3 次
export const EXTRA_MAX = 3;
export const backOk = (id, key) => (BACK_SKILLS[id] || []).includes(key);
export const skillOk = (s, id, sk) => !skillBlock(s, id, sk.key) && (id !== s.back || backOk(id, sk.key)) && (id !== 'vivi' || backOk(id, sk.key)) && s.sp[id] >= spCost(s, id, sk) && (sk.target !== 'ally' || allyPool(s, id, sk).length > 0) && !(sk.key === 'encore' && (s.onBonus === id || s.extra >= EXTRA_MAX)) && !(sk.key === 'mice' && petsOut(s).length > 0) && !(sk.key === 'rally' && petsOut(s).length < 2);
export const allyTargets = allyPool;
export function doSkill(s, id, key, target) { s.cmdLog.push(['s', id, key, target ?? null]);
  const sk = SKILLS[id].find(x => x.key === key), atk = STAT[id].atk, K = isPlus(s.run, id, key) ? 1.25 : 1, kv = v => Math.round(v * K); s.sp[id] -= spCost(s, id, sk); const fire1 = s.run.job === 'fire' && !s.fireUsed, sealK = s.sealed ? 1.25 : 1; s.fireUsed = true; s.sealed = 0; s.plusK = K * (fire1 ? 1.4 : 1) * sealK; s.lastSk[id] = [key, s.round]; newCmd(s); s.smoke[id] = null; s.inSkill = true; s.curType = sk.type || null; s.layerHit = false; const fee = s.L && s.L.fee && s.sign > 0 ? Math.min(s.L.fee, s.sp[id]) : 0; s.sp[id] -= fee; const r = { kind: 'skill', id, key, name: sk.name, target, hits: [] }, push = h => { if (h) r.hits.push(h); return h; }, all = () => [...MINIONS, 'boss'].filter(f => alive(s, f));
  if (key === 'sweep') { const fs = all(); if (fs.length === 1) push(hitFoe(s, id, fs[0], atk * 1.5)); else for (const f of fs) push(hitFoe(s, id, f, atk * .75)); }
  else if (key === 'draft') { push(hitFoe(s, id, target, atk * .8)); if (alive(s, target)) push(hitFoe(s, id, target, atk * .9)); }
  else if (key === 'counter') s.counter[id] = true;
  else if (key === 'taunt') s.taunt = true;
  else if (key === 'bash') { push(hitFoe(s, id, target, atk * 1.4)); s.defend.kevin = true; }
  else if (key === 'barrage') { for (const f of all()) push(hitFoe(s, id, f, atk * .8)); r.spGain = Math.min(15, STAT[id].sp - s.sp[id]); s.sp[id] += r.spGain; }
  else if (key === 'burn') { const h = push(hitFoe(s, id, target, atk * 1.1)); if (h && !h.guard && alive(s, h.dst)) { s.burn[h.dst] = has(s, 'ember') ? 3 : 2; r.burn = h.dst; weaken(s, h.dst, 1, JIE_DOWN); r.down = [h.dst]; } }
  else if (key === 'freeze') { const h = push(hitFoe(s, id, target, atk)); if (h && !h.guard && !h.kill) { weaken(s, h.dst, h.dst === 'boss' ? 4 : 2); r.down = [h.dst]; } }
  else if (key === 'mend') { const v = Math.min(Math.round(kv(1500) * jobHeal(s)), STAT[target].hp - s.hp[target]); s.hp[target] += v; r.heals = [{ dst: target, v, hp: s.hp[target] }]; }
  else if (key === 'soothe') r.heals = FRONT.filter(h => alive(s, h)).map(h => { const v = Math.min(Math.round(kv(700) * jobHeal(s)), STAT[h].hp - s.hp[h]); s.hp[h] += v; return { dst: h, v, hp: s.hp[h] }; });
  else if (key === 'treat') r.spGains = FRONT.filter(h => alive(s, h)).map(h => { const v = Math.min(kv(60), STAT[h].sp - s.sp[h]); s.sp[h] += v; return { dst: h, v, sp: s.sp[h] }; });
  else if (key === 'delay') { push(hitFoe(s, id, target, atk * .7)); if (s.queue.includes(target) && alive(s, target)) { const moved = s.queue.filter(q => q === target); s.queue = s.queue.filter(q => q !== target).concat(moved); r.delayed = target; } }
  else if (key === 'lock') { r.down = all(); for (const f of r.down) weaken(s, f, 1); }
  else if (key === 'mark') { if (alive(s, target)) { s.mark[target] = 3; r.marked = [target]; } }
  else if (key === 'deal') { push(hitFoe(s, id, target, atk * 1.2)); gain(s, 15); r.bonusMo = 15; }
  else if (key === 'push') { s.cover = target; r.cover = target; }
  else if (key === 'chat') s.dodge = true;
  else if (key === 'carry') s.carry = true;
  else if (key === 'box') { push(hitFoe(s, id, target, atk * 1.5 * (1 + .3 * s.duty), { sh: 2 })); r.duty = s.duty; s.duty = 0; }
  else if (key === 'probe') { push(hitFoe(s, id, target, atk * .9)); s.evidence = Math.min(3, s.evidence + 1); r.evidence = s.evidence; }
  else if (key === 'expose') { const b = target === 'boss' && s.broken; push(hitFoe(s, id, target, atk * (b ? 2.0 : 1.3))); if (b) s.evidence = Math.min(3, s.evidence + 1); r.evidence = s.evidence; r.exposed = b; }
  else if (key === 'encore') { s.queue.unshift(target); s.bonus[target] = (s.bonus[target] || 0) + 1; s.extra++; r.encore = [target]; }
  else if (key === 'dance') { s.atkUp = Math.max(s.atkUp, 2); r.atkUp = true; }
  else if (key === 'slack') { s.evade[id] = true; r.spGain = Math.min(40, STAT[id].sp - s.sp[id]); s.sp[id] += r.spGain; }
  else if (key === 'backdoor') push(hitFoe(s, id, target, atk * 1.1, { pierce: true }));
  else if (key === 'mice') { summon(s); r.summon = PETS.slice(); }
  else if (key === 'wand') { s.bless[target] = true; r.bless = target; }
  else if (key === 'sip') { const v = Math.min(Math.round(kv(900) * jobHeal(s)), STAT[id].hp - s.hp[id]); s.hp[id] += v; s.defend[id] = true; r.heals = [{ dst: id, v, hp: s.hp[id] }]; }
  else if (key === 'news') { const h = push(hitFoe(s, id, target, atk * 1.2)); if (h && !h.guard && !h.kill) { weaken(s, h.dst, 1); r.down = [h.dst]; } }
  else if (key === 'overtime') { push(hitFoe(s, id, target, atk)); s.overtime = Math.min(4, s.overtime + 1); r.overtime = s.overtime; }
  else if (key === 'allnight') { r.selfDmg = Math.min(s.hp[id] - 1, Math.round(STAT[id].hp * .15)); s.hp[id] -= r.selfDmg; r.selfHp = s.hp[id]; push(hitFoe(s, id, target, atk * 2, { sh: 2 })); }
  else if (key === 'transfer') { const v = Math.min(kv(80), STAT[target].sp - s.sp[target]); s.sp[target] += v; r.spGains = [{ dst: target, v, sp: s.sp[target] }]; }
  else if (key === 'mix') { const v = Math.min(Math.round(kv(1100) * jobHeal(s)), STAT[target].hp - s.hp[target]); s.hp[target] += v; s.defend[target] = true; r.heals = [{ dst: target, v, hp: s.hp[target] }]; r.shielded = target; }
  else if (sk.fx) runFx(s, id, sk, target, r, push, all);
  if (has(s, 'notes') && !s.notesSk && target === 'boss' && s.mark.boss > 0 && r.hits.some(h => h && !h.guard && h.dst === 'boss')) { s.notesSk = true; if (!s.xChip) { s.xChip = true; chipBoss(s, 1, r); r.notesChip = true; } }
  if (fire1) r.fireFree = true; if (sealK > 1) r.sealUsed = true; if (r.burn) burnHook(s, id, r); ctrlHook(s, [r.delayed, ...(r.stunned || [])], r);
  s.inSkill = false; s.plusK = 1; s.curType = null; if (K > 1) r.plus = true; if (fee) r.fee = fee; gain(s, MO.skill); after(s, id, r); r.sp = s.sp[id]; return r;
}
export function doUlt(s, id) { s.cmdLog.push(['u', id]);
  newCmd(s); s.curType = ULT_TYPE[id] || null; s.inUlt = true; s.sp[id] -= STAT[id].cost; const mg = mergeOn(s); gain(s, -ultCost(s)); if (mg) s.mergeDone = true; s.ultHot = 2; s.tally.ult++; s.smoke[id] = null; const r = { kind: 'ult', id, sp: s.sp[id], mo: s.mo, hits: [], ...(mg ? { merge: true } : {}) }, push = h => { if (h) r.hits.push(h); return h; }, all = () => [...MINIONS, 'boss'].filter(f => alive(s, f));
  const prime = () => alive(s, 'boss') && !guarded(s) ? 'boss' : MINIONS.filter(m => alive(s, m)).sort((a, b) => s.hp[b] - s.hp[a])[0] || (alive(s, 'boss') ? 'boss' : null);      // 單體奧義自動挑的對象：打得到頭目就打頭目
  if (id === 'kui') {      // 吐槽一閃：每隻小兵兩刀；最後一刀劈頭目
    for (const m of MINIONS) if (alive(s, m)) { push({ ...hitFoe(s, id, m, 1900, { noCrit: true }), stage: m }); if (alive(s, m)) push({ ...hitFoe(s, id, m, 2100, { noCrit: true }), stage: m }); }
    { const hit = hitFoe(s, id, 'boss', 4400, { sh: 2 }); if (hit) push({ ...hit, stage: hit.pot ? hit.dst : 'boss' }); }
  } else if (id === 'jie') {      // 深淵死線：敵方全體
    for (const m of MINIONS) push(hitFoe(s, id, m, 2600, { noCrit: true })); push(hitFoe(s, id, 'boss', 6200, { sh: 1 })); if (alive(s, 'boss') && !r.hits.at(-1)?.guard) push(hitFoe(s, id, 'boss', 5200, { sh: 1, noCrit: true }));
  } else if (id === 'kevin') { s.aegis = true;
  } else if (id === 'mi') {      // 聖光專線：全員補滿，聖光打一個敵人（先打小兵）
    r.heals = FRONT.filter(h => alive(s, h)).map(h => { const v = STAT[h].hp - s.hp[h]; s.hp[h] = STAT[h].hp; return { dst: h, v, hp: s.hp[h] }; });
    push(hitFoe(s, id, MINIONS.find(m => alive(s, m)) || 'boss', 2000));
  } else if (id === 'vivi') {      // 皇家敕令：攻擊力提升三回合，全員總攻擊（先清小兵，再打頭目）
    s.atkUp = 3; const tgt = wantBoss => { const m = MINIONS.find(x => alive(s, x)); return wantBoss && alive(s, 'boss') && !guarded(s) ? 'boss' : m || (alive(s, 'boss') ? 'boss' : null); };
    FRONT.filter(h => alive(s, h)).forEach((h, i) => { const t = tgt(i >= 2 || FRONT.length < 3); if (t) { const hit = hitFoe(s, h, t, STAT[h].atk * 1.6); if (hit) push({ ...hit, by: h }); } });
    { const t = tgt(true); if (t) { const hit = hitFoe(s, id, t, t === 'boss' ? 7000 : 3000, { sh: 2, noCrit: true }); if (hit) push({ ...hit, by: 'vivi', final: true }); } }
  } else if (id === 'yan') {      // 會議改到下週：敵人這回合剩下的行動排到最後，我方這回合減傷
    s.queue = s.queue.filter(q => HEROES.includes(q)).concat(s.queue.filter(q => !HEROES.includes(q))); s.meeting = true; r.delayedAll = true;
  } else if (id === 'heilun') { r.marked = all(); for (const f of r.marked) s.mark[f] = 3; for (const f of all()) push(hitFoe(s, id, f, 2200, { sh: 1 }));
  } else if (id === 'cha') { s.friends = true; for (const f of all()) push(hitFoe(s, id, f, 900, { sh: 2, noCrit: true }));
  } else if (id === 'qiang') { s.bulwark = true;
  } else if (id === 'senpai') { const t = prime(); if (t) push(hitFoe(s, id, t, 3400 + 2600 * s.evidence, { sh: 2 })); r.evidence = s.evidence; s.evidence = 0;
  } else if (id === 'wu') { r.encore = FRONT.filter(h => h !== id && alive(s, h)).slice(0, Math.max(0, EXTRA_MAX - s.extra)); s.queue = [...r.encore, ...s.queue]; for (const h of r.encore) s.bonus[h] = (s.bonus[h] || 0) + 1; s.extra += r.encore.length;
  } else if (id === 'you') { const t = alive(s, 'boss') ? 'boss' : prime(); if (t) push(hitFoe(s, id, t, 5200, { sh: 3, pierce: true }));
  } else if (id === 'fairy') { r.heals = FRONT.filter(h => h !== id || alive(s, h)).map(h => { const up = !alive(s, h), v = up ? Math.round(STAT[h].hp * .3) : Math.min(Math.round(STAT[h].hp * .2 * jobHeal(s)), STAT[h].hp - s.hp[h]); s.hp[h] += v; return { dst: h, v, hp: s.hp[h], revive: up }; }); for (const h of benchDown(s)) r.heals.push(raise(s, h, Math.round(STAT[h].hp * .3)));
  } else if (id === 'zhe') { const t = prime(); if (t) { for (let i = 0; i < 3; i++) if (alive(s, t)) push(hitFoe(s, id, t, 1600, { sh: 1, noCrit: i < 2 })); if (alive(s, t) && r.hits.some(h => h && !h.guard)) { s.burn[t] = Math.max(s.burn[t] || 0, 3); r.burns = [t]; } }
  } else if (id === 'an') { for (const h of FRONT) if (alive(s, h)) { addFx(r, FX.ward(s, h, 1400)); if (cleanse(s, h)) addFx(r, FX.tag(h, '解除異常')); } s.guardian = id; addFx(r, FX.tag(id, '看這邊！'));
  } else if (id === 'zong') { s.endure = 2;
  } else if (id === 'hui') { for (let i = 0; i < 4; i++) { const fs = all().filter(f => !(f === 'boss' && guarded(s))); if (!fs.length) break; push(hitFoe(s, id, fs[Math.floor(s.rand() * fs.length)], 1500, { sh: 1 })); }
  } else if (id === 'xu') { r.heals = FRONT.filter(h => alive(s, h)).map(h => { const v = Math.min(Math.round(STAT[h].hp * .4 * jobHeal(s)), STAT[h].hp - s.hp[h]); s.hp[h] += v; return { dst: h, v, hp: s.hp[h] }; });
    r.spGains = FRONT.filter(h => alive(s, h)).map(h => { const v = Math.min(60, STAT[h].sp - s.sp[h]); s.sp[h] += v; return { dst: h, v, sp: s.sp[h] }; }); s.items.tea++; r.tea = true; }
  if (s.run.job === 'host' && !s.hostUlt) { s.hostUlt = true; for (const h of FRONT) if (alive(s, h)) addFx(r, FX.sp(s, h, 20, h === id ? '會議主持' : undefined)); }
  if (r.delayedAll) ctrlHook(s, foes(s), r);
  s.curType = null; s.inUlt = false; after(s, id, r); r.sp = s.sp[id]; return r;
}
// 照效果清單跑一個新招式
function runFx(s, id, sk, target, r, push, all, team = [id]) { const atk = STAT[id].atk, who = w => (w === 'self' ? [id] : w === 'party' ? FRONT.filter(h => alive(s, h)) : w === 'others' ? FRONT.filter(h => alive(s, h) && !team.includes(h)) : [target]).filter(h => h && (alive(s, h) || false)); let hitList = [];
  for (const [op, a, b, c2] of sk.fx) {
    if (op === 'dmg') { const tg = sk.target === 'all' ? all() : [target]; for (const f of tg) { const o = { ...(b || {}) }; if (sk.fx.some(x => x[0] === 'stun') && f === 'boss') o.sh = (o.sh ?? 1) + 2; const h = push(hitFoe(s, id, f, atk * a, o)); if (h && !h.guard && !h.kill && alive(s, h.dst)) hitList.push(h.dst); } }
    else if (op === 'dmgBy') { const by = team[a], tg = sk.target === 'all' ? all() : [target]; for (const f of tg) { const h = push(hitFoe(s, by, f, STAT[by].atk * b, { ...(c2 || {}) })); if (h) { h.by = by; if (!h.guard && !h.kill && alive(s, h.dst) && !hitList.includes(h.dst)) hitList.push(h.dst); } } }
    else if (op === 'petBite') { for (const f of all()) { const h = push(hitFoe(s, id, f, PET.bite * a, { noCrit: true, type: 'blunt' })); if (h && !h.guard && !h.kill && alive(s, h.dst)) hitList.push(h.dst); } }
    else if (op === 'petStay') { for (const q of PETS) if (s.pets[q]) s.pets[q].left += a; }
    else if (op === 'mark0') { if (target && alive(s, target)) { s.mark[target] = 3; r.marked = [target]; } }
    else if (op === 'wardTo') addFx(r, FX.ward(s, team[a], b)); else if (op === 'tauntBy') { s.guardian = team[a]; addFx(r, FX.tag(team[a], '我來扛！')); }
    else if (op === 'healPct') { const h = team[a], x = FX.heal(s, h, Math.round(STAT[h].hp * b)); if (x) (r.heals || (r.heals = [])).push({ dst: h, v: x.v, hp: x.hp }); }
    else if (op === 'revive') { if (target && fallen(s).includes(target)) (r.heals || (r.heals = [])).push(raise(s, target, Math.round(STAT[target].hp * a))); }
    else if (op === 'reviveOrHeal') { const dead = fallen(s)[0], h = dead || lowHp(s), v = Math.round(STAT[h].hp * a); if (dead) { (r.heals || (r.heals = [])).push(raise(s, h, v)); } else { const x = FX.heal(s, h, v); if (x) (r.heals || (r.heals = [])).push({ dst: h, v: x.v, hp: x.hp }); } }
    else if (op === 'mo') addFx(r, FX.mo(s, a));
    else if (op === 'burn') { for (const f of hitList) s.burn[f] = Math.max(s.burn[f] || 0, has(s, 'ember') ? a + 1 : a); if (hitList.length) { r.burns = hitList.slice(); burnHook(s, id, r); } }
    else if (op === 'poison') { for (const f of hitList) { poisonOn(s, f, atk * b * s.run.atk, a); addFx(r, FX.tag(f, '中毒')); } }
    else if (op === 'mark') { for (const f of hitList) s.mark[f] = 3; if (hitList.length) r.marked = hitList.slice(); }
    else if (op === 'down') { for (const f of hitList) weaken(s, f, 1, a); if (hitList.length) r.down = hitList.slice(); }
    else if (op === 'stun') { for (const f of hitList) if (f !== 'boss') { s.stun[f] = true; (r.stunned || (r.stunned = [])).push(f); addFx(r, FX.tag(f, '暈眩')); } }
    else if (op === 'delay') { for (const f of hitList) if (s.queue.includes(f)) { const moved = s.queue.filter(q => q === f); s.queue = s.queue.filter(q => q !== f).concat(moved); r.delayed = f; } }
    else if (op === 'ward') for (const h of who(a)) addFx(r, FX.ward(s, h, Math.round(b * s.plusK)));
    else if (op === 'heal') for (const h of who(a)) { const x = FX.heal(s, h, Math.round(b * s.plusK)); if (x) (r.heals || (r.heals = [])).push({ dst: h, v: x.v, hp: x.hp }); }
    else if (op === 'regen') for (const h of who(a)) { s.regen[h] = { v: Math.round(b * s.plusK), n: c2 }; addFx(r, FX.tag(h, '再生')); }
    else if (op === 'sp') for (const h of who(a)) { const x = FX.sp(s, h, Math.round(b * s.plusK)); if (x) (r.spGains || (r.spGains = [])).push({ dst: h, v: x.v, sp: x.sp }); }
    else if (op === 'up') for (const h of who(a)) { s.up[h] = Math.max(s.up[h] || 0, b); addFx(r, FX.tag(h, '攻擊力 ↑')); }
    else if (op === 'cleanse') for (const h of who(a)) { if (cleanse(s, h)) addFx(r, FX.tag(h, '解除異常')); }
    else if (op === 'taunt') { s.guardian = id; addFx(r, FX.tag(id, '看這邊！')); }
    else if (op === 'evade') for (const h of who(a)) { s.evade[h] = true; addFx(r, FX.tag(h, '閃過下一擊')); } } }

// 合體技：現在能不能放（成員都上場、都活著、SP 都夠、其他成員這回合還沒動；被送的那一次行動不能放）
// 站後排的人也算在場、也會出手（11/22 使用者：站在後排的人也可以合體技）；以前要她出手的合體技站後排放不了，現在沒有這個限制
export const unitesOf = id => UNITES.filter(U => U.who.includes(id) && U.who.every(h => HEROES.includes(h)));
export const uniteOk = (s, id, U) => U.who.includes(id) && s.onBonus !== id && U.who.every((h, i) => HEROES.includes(h) && alive(s, h) && s.sp[h] >= uniteCost(s.run, U, i) && (h === id || s.queue.includes(h)));
export function doUnite(s, id, key, target) { s.cmdLog.push(['n', id, key, target ?? null]); const U = UNITES.find(x => x.key === key); newCmd(s); s.inSkill = true; s.curType = U.type || null; s.layerHit = false;
  const cc = has(s, 'cc') && !s.ccDone; if (cc) s.ccDone = true;      // 副本抄送：每回合第一次合體技，搭檔留在行動順序裡
  U.who.forEach((h, i) => { s.sp[h] -= uniteCost(s.run, U, i); s.smoke[h] = null; if (h !== id && !cc) { const q = s.queue.indexOf(h); if (q >= 0) s.queue.splice(q, 1); } });
  const r = { kind: 'unite', id, key, name: U.name, who: U.who.slice(), target, hits: [] }, push = h => { if (h) r.hits.push(h); return h; }, all = () => [...MINIONS, 'boss'].filter(f => alive(s, f));
  runFx(s, id, U, target, r, push, all, U.who); ctrlHook(s, [r.delayed, ...(r.stunned || [])], r); if (cc) { r.cc = U.who.filter(h => h !== id && s.queue.includes(h)); for (const h of r.cc) addFx(r, FX.tag(h, '副本抄送　還能再動')); }
  s.inSkill = false; s.curType = null; gain(s, MO.skill * 2); after(s, id, r); r.sps = U.who.map(h => ({ dst: h, sp: s.sp[h] })); r.sp = s.sp[id]; return r; }

// ---------- 召喚物 ----------
export const isPet = id => PETS.includes(id), petsOut = s => PETS.filter(q => s.pets[q] && alive(s, q)), petGuard = s => s.pets.zong && s.pets.zong.guard && alive(s, 'zong') ? 'zong' : null;
function summon(s) { for (const q of PETS) { s.pets[q] = { left: PET.rounds, guard: false }; s.hp[q] = q === 'zong' ? PET.hp : 1; s.ward[q] = 0; s.evade[q] = false; s.defend[q] = false; s.counter[q] = false; s.hmark[q] = 0; } s.queue = [...PETS, ...s.queue.filter(q => !PETS.includes(q))]; }      // 一叫出來就先各動一次
function dismiss(s, q) { s.pets[q] = null; s.hp[q] = 0; s.queue = s.queue.filter(x => x !== q); }
// 輪到召喚物：棕鼠擺好架式（之後敵人的單體攻擊都打牠，到牠離場或倒下）；灰鼠送黑咖啡給 SP 最少的人，再咬一個敵人
export function petTurn(s, id) { const P = s.pets[id], r = { kind: 'pet', id, hits: [] }; if (!P || !alive(s, id)) { r.none = true; return r; } newCmd(s); P.left--; r.left = P.left;
  if (id === 'zong') { P.guard = true; r.guard = true; }
  else { const t = HEROES.filter(h => h !== 'vivi' && alive(s, h) && s.sp[h] < STAT[h].sp).sort((a, b) => s.sp[a] / STAT[a].sp - s.sp[b] / STAT[b].sp)[0], x = t && FX.sp(s, t, PET.sp); if (x) r.spGains = [{ dst: t, v: x.v, sp: x.sp }];
    const f = MINIONS.filter(m => alive(s, m)).sort((a, b) => s.hp[a] - s.hp[b])[0] || (alive(s, 'boss') ? 'boss' : null), h = f && hitFoe(s, id, f, PET.bite, { noCrit: true, type: 'blunt' }); if (h) { r.hits.push(h); if (!h.guard && alive(s, h.dst)) { weaken(s, h.dst, 1, PET.down); r.down = [h.dst]; } } }
  r.mo = s.mo; return r; }

// ---------- 敵人行動 ----------
export function enemyTurn(s, id) { newCmd(s);
  const targets = FRONT.filter(h => alive(s, h)), pick = () => { const t = s.plan[id]; s.plan[id] = null; return t && alive(s, t) ? t : targets[Math.floor(s.rand() * targets.length)]; }, weak = s.atkDown[id] > 0, cheer = id === 'boss' && !!s.fup.boss, k = (weak ? 1 - (s.downK[id] || .3) : 1) * rage(s) * rallyK(s) * (cheer ? 1.3 : 1) * (id === 'boss' ? creditK(s) * hoursK(s) * toastK(s) : 1); if (weak && !(id === 'boss' && s.broken)) { s.atkDown[id]--; if (!s.atkDown[id]) s.downK[id] = 0; }
  if (id !== 'boss' && s.stun[id]) { s.stun[id] = false; return { kind: 'foeStun', id }; }
  const r = foeAct(s, id, targets, pick, weak, k); if (cheer && r.hits && r.hits.length) { s.fup.boss = false; r.cheered = true; } if (id === 'boss' && s.toast && (r.hits && r.hits.length || r.kind === 'stunned')) { if (r.kind !== 'stunned') r.toasted = s.toast; s.toast = 0; }      // 輔助小兵的打氣：頭目下一次有打到人的行動 ＋30%，用掉就沒了
  if (s.pre) { r.pre = s.pre; s.pre = null; } if (s.ignored) { r.ignored = true; r.shieldBack = s.shield; s.ignored = false; } if (!s.over) planFoe(s, id); return r;
}
// 敵人打完之後的附帶效果：扣 SP（drain）、二手煙（smoke）。鸚鵡附議時拿被附議那隻小兵的種類來套
function afterHit(s, id, K, hits) { for (const h of hits) { if (!(h.v > 0) || PETS.includes(h.dst)) continue;
  if (K.drain && s.sp[h.dst] > 0) { h.spLoss = Math.min(K.drain, s.sp[h.dst]); s.sp[h.dst] -= h.spLoss; h.sp = s.sp[h.dst]; }
  if (K.smoke && alive(s, h.dst)) { s.smoke[h.dst] = id; h.smoke = true; if (K.smoke2) { const o = FRONT.filter(x => x !== h.dst && alive(s, x) && !s.smoke[x]); if (o.length) { const x = o[Math.floor(s.rand() * o.length)]; s.smoke[x] = id; h.smoke2 = x; } } }
  if (K.late && alive(s, h.dst)) { s.late[h.dst] = true; h.hex = '過號　下回合最後才動'; }
  if (s.affix === 'toxic' && id !== 'boss' && !K.hexPoison && alive(s, h.dst)) { s.hpoison[h.dst] = { k: .04, n: 2 }; h.hex = '中毒'; }
  if (K.hexMark && alive(s, h.dst)) { s.hmark[h.dst] = 2; h.hex = '列管　受傷 ＋30%'; } if (K.hexPoison && alive(s, h.dst)) { s.hpoison[h.dst] = { k: K.hexPoison, n: 2 }; h.hex = '中毒'; } } }
// 叫一隻小兵（回）來：滿血、重新決定要打誰；上一隻留下的煙不算在新來的頭上
function callIn(s, m) { s.hp[m] = STAT[m].hp; s.acts[m] = 0; s.fward[m] = 0; s.fup[m] = false; s.grudge[m] = 0; planFoe(s, m); for (const h in s.smoke) if (s.smoke[h] === m) s.smoke[h] = null; }
function foeAct(s, id, targets, pick, weak, k) {
  if (id !== 'boss') { const K = KINDS[s.kind[id]], nAct = (s.acts[id] = (s.acts[id] || 0) + 1);
    if (K.firstWard && nAct === 1) { s.fward[id] = Math.round(K.firstWard * s.hk); return { kind: 'foeWard', id, dst: id, v: s.fward[id] }; }
    if (K.wardAlly && nAct % 2 === 0) { const t = wardWho(s, id), v = Math.round(K.wardAlly * s.hk); s.fward[t] = Math.max(s.fward[t] || 0, v); return { kind: 'foeWard', id, dst: t, v }; }
    if (K.sup) { const hurt = hurtFoe(s, id), canUp = alive(s, 'boss') && !s.fup.boss, heal = hurt && (nAct % 2 === 1 || !canUp);
      if (heal) { const v = Math.min(Math.round(K.sup.heal * s.hk), STAT[hurt].hp - s.hp[hurt]); s.hp[hurt] += v; return { kind: 'foeHeal', id, dst: hurt, v, hp: s.hp[hurt], sup: true }; }
      if (canUp) { s.fup.boss = true; return { kind: 'foeCheer', id, dst: 'boss' }; } }      // 沒人要補、頭目也打過氣了：往下走，自己出手打一下（很弱）
    if (K.heal) { const hurt = hurtFoe(s); if (hurt) { const v = Math.min(Math.round(K.heal * (K.hero ? cycK(s.run) : s.hk)), STAT[hurt].hp - s.hp[hurt]); s.hp[hurt] += v; const hype = !!K.hype && hurt !== 'boss' && hurt !== id; if (hype) s.fup[hurt] = true; return { kind: 'foeHeal', id, dst: hurt, v, hp: s.hp[hurt], hype }; } }
    const hv = K.heavy && nAct % K.heavy === 0 ? 1.6 : 1, pn = packN(s, id), up = !!s.fup[id], gn = K.grudge ? s.grudge[id] || 0 : 0, xk = (1 + (K.pack || 0) * pn) * (up ? 1.3 : 1) * (1 + (K.grudge || 0) * gn); s.fup[id] = false; s.grudge[id] = 0; const r = { kind: 'foeAtk', id, weak, heavy: hv > 1, pack: pn, hyped: up, grudge: gn, hits: hitHeroes(s, id, K.aoe ? targets.map(h => [h, STAT[id].atk * k * K.aoe * xk]) : [[pick(), STAT[id].atk * k * hv * xk]]) };
    afterHit(s, id, K, r.hits); if (K.selfWard && alive(s, id)) { r.selfWard = Math.round(K.selfWard * s.hk); s.fward[id] = Math.max(s.fward[id] || 0, r.selfWard); } return r; }
  if (s.broken) { s.broken = false; s.shield = STAT.boss.shield; if (s.L.backlog) { s.bregen = 2; s.backlogAtk = true; } const lost = s.L.save && s.saveHp != null, hrs = s.L.hours ? s.hours : 0; if (lost) s.saveHp = null; if (s.L.hours) s.hours = 0;      // 檔案室主任：存檔壞了；加班總監：時數歸零
    if (!(s.run.ot >= 5 && s.stunned1)) { s.stunned1 = true; return { kind: 'stunned', id, shield: s.shield, backlog: !!s.L.backlog, saveLost: lost, hoursOff: hrs }; } s.ignored = true; }      // 加班等級 5：第二次以後理虧不取消行動（底氣照樣回滿）
  if (s.L.p2 && !s.p2 && s.hp.boss <= STAT.boss.hp * .5 && !s.charging) { s.p2 = true; STAT.boss.cycle = s.L.p2[1]; STAT.boss.atk = Math.round(STAT.boss.atk * s.L.p2[2]); const r = { kind: 'phase2', id, text: s.L.p2[0] }; if (s.L.layers) { s.layers = 3; r.layers = 3; }
    if (MINIONS.length && !MINIONS.some(m => alive(s, m))) { for (const m of MINIONS) callIn(s, m); s.summons++; r.summon = true; } return r; }      // 第二階段：不是在蓄力中才變（蓄好的大招先放完）
  s.bossTurns++; const echo = s.echo; s.echo = null; let pre = null;
  if (s.L.backlog && s.bregen > 0) { s.bregen--; const v = Math.min(Math.round(1300 * s.hk), STAT.boss.hp - s.hp.boss); s.hp.boss += v; pre = s.pre = { regen: v, hp: s.hp.boss }; }      // 舊案回流：行動開始先回血
  if (s.L.reassign && !s.reassign) { const q = s.hp.boss / STAT.boss.hp, lv = q <= .35 ? 2 : q <= .7 ? 1 : 0; if (lv > s.reDone) { s.reDone = lv; s.reassign = true; } }
  if (s.L.tiers && s.tier === 3) { const v = Math.min(Math.round(STAT.boss.hp * .015), STAT.boss.hp - s.hp.boss); if (v > 0) { s.hp.boss += v; pre = s.pre = { regen: v, hp: s.hp.boss, name: '水塔補水' }; } }      // 頂樓水塔還在：每次行動先回血
  const done = r => { if (pre) r.pre = pre; return r; };
  if (s.L.tally) { if (s.count <= 0) { s.count = s.L.tally; const r = { kind: 'bossUlt', id, weak, pow: 1, opened: 0, tallyUlt: s.count, hits: hitHeroes(s, id, targets.map(h => [h, BOSS_ULT[h] * k])), blocked: (s.aegis && alive(s, 'kevin')) || (s.bulwark && alive(s, 'qiang')) }; if (!s.over && MINIONS.length && !MINIONS.some(m => alive(s, m))) { for (const m of MINIONS) callIn(s, m); s.summons++; r.summon = true; } return done(r); } s.count--; }      // 不夜城：倒數到 0 直接放大招，沒有蓄力；不然這次行動讓倒數少一
  if (s.charging) { s.charging = false; s.spot = false;
    if (s.L.proj) { const p = s.proj; s.proj = null; if (!p || !alive(s, p)) return { kind: 'ultMiss', id, of: p }; }      // 猴子：臨時專案倒了，大招放不出來
    if (s.L.wok === 'pass' && s.wok === 'boss') { s.wok = null; const r = { kind: 'ultMiss', id, wokBack: true }; if (!s.over && MINIONS.length && !MINIONS.some(m => alive(s, m))) { for (const m of MINIONS) callIn(s, m); s.summons++; r.summon = true; } return r; }      // 甩鍋課長：鍋被甩回來，大招落空
    if (s.L.wok) { const w = s.wok && alive(s, s.wok) && FRONT.includes(s.wok) ? s.wok : targets[Math.floor(s.rand() * targets.length)]; s.wok = null;
      if (s.L.wok !== 'pass' && s.defend[w]) { const v = Math.min(s.hp.boss, Math.round(BOSS_ULT[w] * 3)); s.hp.boss -= v; s.shield = 0; s.broken = true; s.tally.brk++; check(s); return { kind: 'wokBack', id, dst: w, v, hp: s.hp.boss, shield: 0, kill: s.hp.boss <= 0 }; }      // 背鍋的人在防禦：鍋彈回去
      const r = { kind: 'bossUlt', id, weak, single: w, hits: hitHeroes(s, id, [[w, BOSS_ULT[w] * k * (s.L.wok === 'pass' ? 2 : 1.7)]]), blocked: false }; if (!s.over && MINIONS.length && !MINIONS.some(m => alive(s, m))) { for (const m of MINIONS) callIn(s, m); s.summons++; r.summon = true; } return r; }
    const lockK = s.locks ? 1 - .25 * (s.lockN - s.locks.length) : 1, opened = s.locks ? s.lockN - s.locks.length : 0; s.locks = null;
    const bonusHit = !!s.L.bonus && s.mo >= BONUS_MO, pow = (s.L.layers ? roofPow(s) : s.L.brag ? .5 + s.bragLow / s.L.shield : 1) * lockK * (bonusHit ? BONUS_K : 1), r = { kind: 'bossUlt', id, weak, pow, opened, ...(s.L.bonus ? { bonusHit } : {}), hits: hitHeroes(s, id, targets.map(h => [h, BOSS_ULT[h] * k * pow * (1 + .5 * ticketsOf(s, h))])), blocked: (s.aegis && alive(s, 'kevin')) || (s.bulwark && alive(s, 'qiang')) };
    if (s.L.save && s.saveHp != null) { const v = Math.max(0, s.saveHp - s.hp.boss); if (alive(s, 'boss')) { s.hp.boss = Math.max(s.hp.boss, s.saveHp); r.load = v; r.loadHp = s.hp.boss; } s.saveHp = null; }      // 檔案室主任：讀檔，血回到存檔的時候
    if (s.L.ticket) { const tk = {}; for (const h of targets) if (ticketsOf(s, h)) tk[h] = s.ticket[h]; if (Object.keys(tk).length) r.tickets = tk; s.ticket = {}; } if (s.L.credit) { r.creditOff = s.credit; s.credit = 0; }      // 客訴單爆完就清掉；豬腦的搶功放完大招歸零
    if (s.L.moDrain && !r.blocked) { r.moLoss = Math.min(s.L.moDrain, s.mo); gain(s, -r.moLoss); r.mo = s.mo; }      // 考績魔導士：大招沒被完全擋下來就扣氣勢
    if (!s.over && !s.L.proj && MINIONS.length && !MINIONS.some(m => alive(s, m))) { for (const m of MINIONS) callIn(s, m); s.summons++; r.summon = true; } return r; }
  if (s.L.layers && s.layers < 3) s.layers++;      // 鐵皮：每行動一次加蓋一層
  if (!s.L.tally && s.bossTurns % STAT.boss.cycle === STAT.boss.cycle - 1) { s.charging = true; s.bragLow = s.shield; const r = { kind: 'charge', id }; if (has(s, 'countdown')) { r.moGain = 15; r.mo = gain(s, 15); } if (s.L.spot) s.spot = r.spot = true; if (s.L.bonus) { r.bonusMo = s.L.bonus; r.mo = gain(s, s.L.bonus); }
    if (s.L.save) { s.saveHp = s.hp.boss; r.save = Math.round(s.hp.boss / STAT.boss.hp * 100); }      // 檔案室主任：存檔
    if (s.L.wok) s.wok = r.wok = targets[Math.floor(s.rand() * targets.length)]; if (s.L.fee) s.sign = r.sign = 3; if (s.L.layers) r.layers = s.layers;
    if (s.L.locks) { const pool = [...new Set(targets.flatMap(h => typesOf(s, h)))], pick = []; for (let i = 0; i < 3 && pool.length; i++) pick.push((pool.length > 3 - i ? pool.splice(Math.floor(s.rand() * pool.length), 1) : [pool[Math.floor(s.rand() * pool.length)]])[0]); s.locks = pick; s.lockN = pick.length; r.locks = pick.slice(); }      // 屬性鎖只抽現在場上的人打得出來的屬性
    if (s.L.proj) { let ms = MINIONS.filter(m => alive(s, m)); if (!ms.length) { const m = MINIONS[0]; callIn(s, m); s.summons++; r.called = m; ms = [m]; }      // 猴子：沒有小兵就先叫一隻來接專案
      s.proj = r.proj = ms.sort((a, b) => s.hp[b] - s.hp[a])[0]; }
    return r; }
  if (s.L.notice) {      // 門禁人資長：點名 → 重擊 → 上護盾
    if (!(s.noticeT && alive(s, s.noticeT))) { const w = noticeWho(s); s.noticeT = w; s.hmark[w] = 2; return done({ kind: 'bossMark', id, dst: w }); }
    const w = s.noticeT; s.noticeT = null; const r = { kind: 'bossAtk', id, weak, heavy: true, hits: hitHeroes(s, id, [[w, STAT.boss.atk * k * 1.6]]) }; s.fward.boss = Math.round(2400 * s.hk); r.bward = s.fward.boss; return done(r); }
  if (s.L.backlog && s.backlogAtk) { s.backlogAtk = false; const r = { kind: 'bossAoe', id, weak, name: '舊案回流', hits: hitHeroes(s, id, targets.map(h => [h, STAT.boss.atk * k * .65])) }; for (const h of r.hits) if (h.v > 0 && alive(s, h.dst)) { s.hpoison[h.dst] = { k: .05, n: 2 }; h.hex = '中毒'; } return done(r); }
  if (s.L.reassign && s.reassign) { s.reassign = false; const ws = FRONT.filter(h => alive(s, h) && s.ward[h] > 0);
    if (ws.length >= 2) { const w = ws.sort((a, b) => s.ward[b] - s.ward[a])[0]; return done({ kind: 'bossAtk', id, weak, heavy: true, name: '挑一個負責', hits: hitHeroes(s, id, [[w, STAT.boss.atk * k * 2.2]]) }); }
    return done({ kind: 'bossAoe', id, weak, name: '全員共同承擔', hits: hitHeroes(s, id, targets.map(h => [h, STAT.boss.atk * k])) }); }
  if (s.L.echo && echo) {      // 鸚鵡：照抄被指定的那隻小兵（補血、扣 SP、二手煙都照抄，傷害用自己的攻擊力）
    if (!alive(s, echo)) return { kind: 'echoMiss', id, of: echo };
    const K = KINDS[s.kind[echo]], hurt = K.heal && hurtFoe(s);
    if (hurt) { const v = Math.min(Math.round(K.heal * 4 * s.hk), STAT[hurt].hp - s.hp[hurt]); s.hp[hurt] += v; return { kind: 'foeHeal', id, echo, dst: hurt, v, hp: s.hp[hurt] }; }
    const r = { kind: 'bossAtk', id, weak, echo, hits: hitHeroes(s, id, [[pick(), STAT.boss.atk * k]]) }; afterHit(s, id, K, r.hits); return r; }
  return done({ kind: 'bossAtk', id, weak, hits: hitHeroes(s, id, [[pick(), STAT.boss.atk * k]]) });
}
