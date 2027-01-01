/* 第二章：幽冥炼心 · 群英结义（收杨戬 + 真离队/归队剧情 + 魔家四将/秘宝破邪 + 西岐禳疫收姜子牙）
 * 数据来源：原版 MainData SQLite（map / map_npc / map_box / battle / skill / story / role_lv）
 * 全部通过 FS.StoryEvents 通用接口注册，不改写 FS.DATA。 */
(function () {
  'use strict';
  const FS = window.FS;
  const SE = FS.StoryEvents;
  if (!SE) { console.error('story_ch2.js 需在 story_events.js 之后加载'); return; }
  const D = FS.DATA;

  // 地图映射（显式注明与原版 map 表对应关系）
  const M = {
    DONGHAI_PALACE: 14,       // 东海龙宫（太乙真人 NPC 在原数据 (12,26)）
    NAIZHAI_VILLAGE: 22,      // 奈何村
    HELL_MAP: 30,             // 地狱全地图（水下/幽冥枢纽，含多个恢复瓦罐 mobjs type=4）
    HELL_1: 31,               // 第一殿 秦广王 NPC (28,4)
    HELL_2: 32,               // 第二殿 楚江王 NPC (27,24)
    HELL_3: 33,               // 第三殿 宋帝王 NPC (24,4)
    HELL_4: 34,               // 第四殿 五官王 NPC (17,7)
    HELL_5: 35,               // 第五殿 森罗王 NPC (25,8)
    HELL_6: 36,               // 第六殿 卞城王 (6,27)；鬼差 (10,17)；铁链109隐藏发光点 (5,17)
    HELL_7: 37,               // 第七殿 泰山王 NPC (4,3)
    HELL_8: 38,               // 第八殿 都市王 NPC (12,7)
    HELL_9: 39,               // 第九殿 平等王 NPC (9,1)；定神珠110宝箱 (10,25)
    HELL_10: 43,              // 第十殿 转轮王 NPC (7,3)，通往转世点 warp (12,1)->47
    STONE_VALLEY: 44,         // 石泉谷（灵泉补给）
    REINCARNATE: 47,          // 哪吒转世点（太乙真人 (6,1)、静态小龙女动画 (5,3)）
    PINGAN_VILLAGE: 48,       // 平安村（地图256世界16上，太乙转世后落脚村）
    YUQUAN_MOUNT: 56,         // 玉泉山（含结尾动画杨戬分身 (17,54)，屏蔽防重影）
    YUQUAN_TEMPLE: 57,        // 玉泉山道观（玉鼎真人 (13,9)，D.npcs 名字截断为“玉泉山道观玉鼎真”）
    SHENMU_FLOOR4: 59,        // 森林神木第四层（杨戬 (12,13)，D.npcs 名字截断为“森林神木第四层杨”）
    JIULONG_FLOOR4: 63,       // 九龙岛迷宫地下四层（四恶人 (17,13)/(15,13)/(13,13)/(11,13) 名字均截断同名）
    WULONG_TEMPLE: 65,        // 五龙山道观（文殊天尊 (7,4)，名字截断）
    JIADONG_TOWN: 74,         // 佳东镇
    JIADONG_CAVE: 82,         // 佳东镇后山洞迷宫（花狐貂 (11,10)）
    QINGFENG_TEMPLE: 91,      // 清峰山道观（清虚真君 (14,9)）
    DARK_CAVE: 92,            // 女儿村北边漆黑的山洞（真宝箱 (51,14) 藏捆妖绳114）
    NVER_PALACE: 93,          // 女儿国
    NVER_RIGHT_CELL: 96,      // 女儿国右边牢房（黄天化 (13,9)、琵琶精 (13,10)）
    JIAMENG_1: 97,            // 佳梦关第一层（魔礼寿为 switch_on=292 过滤项未进 D.npcs，由本模块注入）
    JIAMENG_2: 98,            // 佳梦关第二层（被囚小龙女 (9,11)）
    JIAMENG_4: 100,           // 佳梦关第四层（魔礼红 (14,11)、魔礼青 (15,11)、魔礼海 (16,11)）
    OUTDOOR_HOME: 101,        // 野外人家（中毒养伤的杨戬立牌 (5,9)，original res npc062）
    FUBING_VILLAGE: 102,      // 芙冰村
    BOATMAN_HOUSE: 103,       // 芙冰村左上角民房1（船家 (6,6)）
    BAIZHI_HOUSE: 104,        // 芙冰村右上角民房2（百知仙 (5,7)）
    XIANGXIE: 110,            // 香榭居（百草仙子 (13,11)）
    XIJI_LEFT: 111,           // 西岐左村（神木桨116隐藏发光点在原版数据 (25,9)）
    XIJI_HALL1: 125,          // 西岐主城大殿一层（姬昌 (25,18)，该图所有 NPC 名字均截断为“西岐主城大殿一层”）
    HUOYUN_CAVE: 127,         // 火云洞（神农 (15,11)）
    PANXI: 128,               // 磻溪（姜子牙钓鱼 NPC (29,14)，story=389）
    QINGLONG_2: 181           // 青龙关第二层（闻太师章末彩蛋 Boss (13,9)）
  };

  // 关键道具 ID（全部为 D.items 中原版秘宝，isdisappear=0 不消耗，=1 用后消耗）
  const ITEM = {
    HERB: 93, VANILLA: 97, ANTIDOTE: 105,
    CHAIN: 109,          // 铁链（地狱六殿鬼差支线，isdisappear=1）
    YUPEI: 111,          // 玉佩（玉鼎真人信物，给杨戬入队，isdisappear=0）
    DUNLONGCHUN: 112,    // 遁龙椿（九龙岛四恶人克星，不消耗）
    YEMINGZHU: 113,      // 夜明珠（照亮女儿村北边山洞92）
    KUNYAOSHENG: 114,    // 捆妖绳（琵琶精克星，不消耗；原宝箱在地图92 (51,14)）
    ZUANXINDING: 115,    // 钻心钉（魔家四将克星，不消耗；黄天化赠）
    SHENMUJIANG: 116,    // 神木桨（给船家装船去香榭居，isdisappear=1；原发光点在西岐左村111 (25,9)）
    XUELIAN: 117,        // 雪莲（救杨戬黑风毒，isdisappear=1；百草仙子赠）
    DANYAO: 118,         // 丹药（投入西岐古井解瘟疫，isdisappear=1；神农赠）
    DINGFENGZHU: 126     // 定风珠（章末彩蛋：青龙关闻太师战后赐下，为第三章定风埋伏笔）
  };

  const inParty = (g, id) => (g.party || []).some(m => m.id === id);
  const hasFlag = (g, k) => !!g.flags[k];
  const safeGetPos = (pos) => (pos ? pos.slice() : null);

  // ---------------- 十殿阎罗固定 Boss 数据 ----------------
  // 主线要求打通第 1/5/10 殿（秦广王、森罗王、转轮王），其余 7 殿作为自由挑战（计入“十殿磨炼 x/10”支线进度）
  const TEN_KINGS = [
    { key: 'qinguang', name: '秦广王', title: '第一殿 · 秦广王', mapId: M.HELL_1, monsterId: 27, pos: [28, 4], main: true, flag: 'boss_qinguang_defeated', hp: 230, atk: 21, def: 14, exp: 170, money: 160, line: '我是地狱第一殿秦广王，从现在开始要接受一连串的磨炼，借此修炼心性，通过这十殿后才能重回阳间，来吧！', winLine: '通往下一殿的路已为你敞开，往后的路还很漫长，请走吧！' },
    { key: 'chujiang', name: '楚江王', title: '第二殿 · 楚江王', mapId: M.HELL_2, monsterId: 28, pos: [27, 24], main: false, flag: 'boss_chujiang_defeated', hp: 205, atk: 21, def: 14, exp: 140, money: 130, line: '我是第二殿楚江王，我来试试你有多少能耐。', winLine: '好小子！果然不错，往前去吧！' },
    { key: 'songdi', name: '宋帝王', title: '第三殿 · 宋帝王', mapId: M.HELL_3, monsterId: 33, pos: [24, 4], main: false, flag: 'boss_songdi_defeated', hp: 220, atk: 23, def: 15, exp: 150, money: 140, line: '我是宋帝王，接受考验吧！', winLine: '有此胆识与实力，快去下一殿罢！' },
    { key: 'wuguan', name: '五官王', title: '第四殿 · 五官王', mapId: M.HELL_4, monsterId: 34, pos: [17, 7], main: false, flag: 'boss_wuguan_defeated', hp: 235, atk: 23, def: 15, exp: 155, money: 145, line: '我是五官王，善有善报恶有恶报，切记！且让我看看你的心性。', winLine: '门已经为你打开，继续向前走吧！' },
    { key: 'senluo', name: '森罗王', title: '第五殿 · 森罗王', mapId: M.HELL_5, monsterId: 37, pos: [25, 8], main: true, flag: 'boss_senluo_defeated', hp: 320, atk: 25, def: 16, exp: 220, money: 200, line: '这里是第五殿诛心之地。我是森罗王，看你们能不能通过我这关！', winLine: '你们过关了！贪嗔痴念已磨去几分，继续前行吧！' },
    { key: 'biancheng', name: '卞城王', title: '第六殿 · 卞城王', mapId: M.HELL_6, monsterId: 38, pos: [6, 27], main: false, flag: 'boss_biancheng_defeated', hp: 245, atk: 25, def: 16, exp: 165, money: 150, line: '请接受卞城王的考验！', winLine: '请走吧！前路多珍重。' },
    { key: 'taishan', name: '泰山王', title: '第七殿 · 泰山王', mapId: M.HELL_7, monsterId: 44, pos: [4, 3], main: false, flag: 'boss_taishan_defeated', hp: 260, atk: 26, def: 17, exp: 175, money: 160, line: '泰山王在此候教。', winLine: '请往下一殿走吧！' },
    { key: 'dushi', name: '都市王', title: '第八殿 · 都市王', mapId: M.HELL_8, monsterId: 45, pos: [12, 7], main: false, flag: 'boss_dushi_defeated', hp: 280, atk: 27, def: 17, exp: 185, money: 170, line: '我是都市王，此殿由我来考验你。', winLine: '经过漫长的考验，你们已经成长不少，真是勇敢。' },
    { key: 'pingdeng', name: '平等王', title: '第九殿 · 平等王', mapId: M.HELL_9, monsterId: 48, pos: [9, 1], main: false, flag: 'boss_pingdeng_defeated', hp: 295, atk: 28, def: 18, exp: 195, money: 180, line: '我是平等王，希望你能通过我这关。', winLine: '你过关了！十殿尽头就在前方。' },
    { key: 'zhuanlun', name: '转轮王', title: '第十殿 · 转轮王', mapId: M.HELL_10, monsterId: 49, pos: [7, 3], main: true, flag: 'boss_zhuanlun_defeated', hp: 430, atk: 29, def: 18, exp: 290, money: 260, line: '我是转轮王，这是最后一殿。能否重获肉身，就看你们的造化了！', winLine: '哪吒你已修炼完成，由后殿出口去寻太乙真人，可助你莲花转世！' }
  ];
  const MAIN_HELL_FLAGS = ['boss_qinguang_defeated', 'boss_senluo_defeated', 'boss_zhuanlun_defeated'];
  const hellMainCount = g => MAIN_HELL_FLAGS.filter(f => g.flags[f]).length;
  const tenKingCount = g => TEN_KINGS.filter(k => g.flags[k.flag]).length;

  // ---------------- Boss 配置（数值按本作 HD-2D 尺度平衡，原型怪物 ID 均取自原版 battle 表） ----------------
  for (const k of TEN_KINGS) {
    SE.registerBoss('ch2_' + k.key, {
      id: 'ch2_' + k.key,
      name: k.name,
      sourceMonsterId: k.monsterId,
      bannerText: k.name.split('').join(' '),
      cannotEscape: true,
      hideNpcOnWin: true,
      loseRespawn: { map: M.NAIZHAI_VILLAGE, tx: 21, ty: 25, toast: '法力耗尽退回奈何村休整（客栈与地狱恢复瓦罐可补给，已通过关卡不会丢失）' },
      enemies: [{ monsterId: k.monsterId, name: k.name, hp: k.hp, atk: k.atk, def: k.def, exp: k.exp, money: k.money, isMainBoss: true }],
      exp: k.exp, money: k.money,
      introLines: [{ speaker: k.name, text: k.line }],
      phase2Threshold: 0.45, phase2AtkBuff: 1.12,
      phase2Lines: [{ speaker: k.name, text: `${k.name}：好一个灵珠子转世！那就再接我这一招——` }],
      winActions: [
        { setFlag: { key: k.flag, value: 1, noSave: true } },
        { showDialog: [{ speaker: k.name, text: k.winLine }] }
      ]
    });
  }

  SE.registerBoss('ch2_jiulong_four', {
    id: 'ch2_jiulong_four', name: '九龙四恶人', sourceMonsterIds: [63, 64, 65, 66],
    bannerText: '九 龙 四 恶', cannotEscape: true, hideNpcOnWin: true,
    loseRespawn: { map: M.PINGAN_VILLAGE, tx: 18, ty: 20 },
    enemies: [
      { monsterId: 63, name: '王魔', hp: 195, atk: 22, def: 15, exp: 85, money: 70, isMainBoss: true },
      { monsterId: 64, name: '杨森', hp: 205, atk: 23, def: 14, exp: 85, money: 70, isMainBoss: true },
      { monsterId: 65, name: '高友乾', hp: 190, atk: 24, def: 18, exp: 85, money: 70, isMainBoss: true },
      { monsterId: 66, name: '李兴霸', hp: 215, atk: 25, def: 15, exp: 85, money: 70, isMainBoss: true }
    ],
    exp: 340, money: 300,
    // 原版 battle#67 mibaoid=112（遁龙椿）：未用遁龙椿锁定时物理与法术皆受邪阵压制
    shield: {
      active: true, breakItemId: ITEM.DUNLONGCHUN, breakItemName: '遁龙椿', damageScale: 0.05, lockMagic: true,
      tagLabel: '邪阵', scaleLabel: '邪阵护体', breakBannerText: '遁 龙 伏 魔',
      breakInfoText: '【{item}】金光化作三条金圈将四恶人捆上金柱！{name}破除了九龙邪阵！',
      breakToastText: '遁龙椿锁住了四恶人！邪阵已破（秘宝不消耗）！',
      hintText: '四恶人布下九龙邪阵刀枪不入！在「道具」中祭出【遁龙椿】困住他们再攻击（对物理与法术均有效）！'
    },
    introLines: [
      { speaker: '王魔', text: '哈哈哈……这些乳臭未干的小子，居然敢闯到九龙岛地下四层！' },
      { speaker: '李兴霸', text: '就把他们捉起来做人干，如何？四人一起上吧！' }
    ],
    phase2Threshold: 0.5, phase2AtkBuff: 1.08,
    phase2Lines: [{ speaker: '杨森', text: '老大，这几个娃娃邪门得很，全力收拾他们！' }]
  });

  SE.registerBoss('ch2_huahu_diao', {
    id: 'ch2_huahu_diao', name: '花狐貂', sourceMonsterId: 71,
    bannerText: '花 狐 貂', cannotEscape: true, hideNpcOnWin: true,
    loseRespawn: { map: M.JIADONG_TOWN, tx: 21, ty: 33, toast: '被花狐貂咬伤退回佳东镇休整（秘宝进度保留，可再次挑战）' },
    enemies: [{ monsterId: 71, name: '花狐貂', hp: 380, atk: 27, def: 17, exp: 280, money: 240, poisonOnHitChance: 0.3, isMainBoss: true }],
    exp: 280, money: 240,
    introLines: [
      { speaker: '旁白', text: '幽暗的后山洞里，一只生着翅膀、形似巨鼠的异兽猛地扑来——正是魔礼寿的宝贝花狐貂！' },
      { speaker: '小龙女', text: '大家小心它的利爪，听说被咬伤还会中毒！' }
    ],
    phase2Threshold: 0.45, phase2AtkBuff: 1.15,
    phase2Lines: [{ speaker: '花狐貂', text: '吱——嗷！！' }]
  });

  SE.registerBoss('ch2_pipa_jing', {
    id: 'ch2_pipa_jing', name: '琵琶精（女儿国女王）', sourceMonsterId: 80,
    bannerText: '琵 琶 精', cannotEscape: true, hideNpcOnWin: true,
    loseRespawn: { map: M.JIADONG_TOWN, tx: 21, ty: 33 },
    enemies: [{ monsterId: 80, name: '琵琶精', hp: 470, atk: 30, def: 19, exp: 340, money: 300, isMainBoss: true }],
    exp: 340, money: 300,
    // 原版 battle#75 mibaoid=114（捆妖绳）
    shield: {
      active: true, breakItemId: ITEM.KUNYAOSHENG, breakItemName: '捆妖绳', damageScale: 0.08, lockMagic: true,
      tagLabel: '妖绳护体', scaleLabel: '妖术减伤', breakBannerText: '捆 妖 破 邪',
      breakInfoText: '【{item}】光华一闪捆住女妖！{name}一举破除了琵琶精的妖法护罩！',
      breakToastText: '捆妖绳缚住琵琶精！邪法尽破（秘宝不消耗）！',
      hintText: '女王妖法护体难伤分毫！用「道具」祭出【捆妖绳】将其捆住（可在北边山洞宝箱寻得捆妖绳）！'
    },
    introLines: [
      { speaker: '琵琶精', text: '啊！原来你们是来对付我的，休想逃出我的手掌心！' },
      { speaker: '杨戬', text: '大家切莫被她的迷魂术迷惑，以捆妖绳破她妖法！' }
    ],
    phase2Threshold: 0.45, phase2AtkBuff: 1.12,
    phase2Lines: [{ speaker: '琵琶精', text: '臭小子们，竟逼我显出原形——' }]
  });

  SE.registerBoss('ch2_mo_lishou', {
    id: 'ch2_mo_lishou', name: '魔礼寿', sourceMonsterId: 81,
    bannerText: '魔 礼 寿', cannotEscape: true, hideNpcOnWin: true,
    loseRespawn: { map: M.JIADONG_TOWN, tx: 21, ty: 33 },
    enemies: [{ monsterId: 81, name: '魔礼寿', hp: 490, atk: 31, def: 19, exp: 360, money: 320, isMainBoss: true }],
    exp: 360, money: 320,
    shield: {
      active: true, breakItemId: ITEM.ZUANXINDING, breakItemName: '钻心钉', damageScale: 0.08, lockMagic: true,
      tagLabel: '魔盾', scaleLabel: '魔盾减伤', breakBannerText: '钻 心 破 魔',
      breakInfoText: '【{item}】宝光夺目直透魔躯！{name}以钻心钉破开了魔家防御！',
      breakToastText: '钻心钉出手！魔家护体魔功告破（秘宝不消耗）！',
      hintText: '魔礼寿护体魔功坚厚！在「道具」中使用黄天化所赠的【钻心钉】破防！'
    },
    introLines: [{ speaker: '魔礼寿', text: '可恶小子，打死我的花狐貂，纳命来！' }],
    phase2Threshold: 0.5, phase2AtkBuff: 1.12,
    phase2Lines: [{ speaker: '魔礼寿', text: '二哥三哥四弟，为我报仇啊！' }]
  });

  SE.registerBoss('ch2_mojia_three', {
    id: 'ch2_mojia_three', name: '魔家三将', sourceMonsterIds: [85, 86, 87],
    bannerText: '佳 梦 决 战', cannotEscape: true, hideNpcOnWin: true,
    loseRespawn: { map: M.JIADONG_TOWN, tx: 21, ty: 33 },
    enemies: [
      { monsterId: 85, name: '魔礼海', hp: 560, atk: 38, def: 22, exp: 160, money: 130, isMainBoss: true },
      { monsterId: 86, name: '魔礼青', hp: 600, atk: 42, def: 22, exp: 160, money: 130, poisonOnHitChance: 0.35, isMainBoss: true },
      { monsterId: 87, name: '魔礼红', hp: 540, atk: 38, def: 23, exp: 160, money: 130, isMainBoss: true }
    ],
    exp: 520, money: 480,
    shield: {
      active: true, breakItemId: ITEM.ZUANXINDING, breakItemName: '钻心钉', damageScale: 0.08, lockMagic: true,
      tagLabel: '混元魔阵', scaleLabel: '混元伞减伤', breakBannerText: '三 钉 破 阵',
      breakInfoText: '【{item}】火焰华光冲霄而起，连破混元魔阵！{name}成功破防！',
      breakToastText: '钻心钉破开混元伞魔阵！速攻三将（秘宝不消耗）！',
      hintText: '混元伞与三将魔阵连成一片！先用「道具」里的【钻心钉】破阵！'
    },
    introLines: [
      { speaker: '魔礼海', text: '就是他们打死老四和他的花狐貂，太可恶了！' },
      { speaker: '魔礼红', text: '一群不自量力的小鬼，尝尝老夫混元伞的威力！' },
      { speaker: '魔礼青', text: '我这把青云剑好久没沾血了，就拿你们磨磨刀！' }
    ],
    phase2Threshold: 0.5, phase2AtkBuff: 1.12,
    phase2Lines: [{ speaker: '魔礼红', text: '混元伞收不住他们？拼了！' }]
  });

  // 章末彩蛋 Boss：青龙关闻太师（第二章完结后可挑战，为第三章“定风珠过妖风关”铺垫）
  SE.registerBoss('ch2_wentai_bonus', {
    id: 'ch2_wentai_bonus', name: '闻太师', sourceMonsterId: 139,
    bannerText: '闻 太 师', cannotEscape: true, hideNpcOnWin: true,
    loseRespawn: { map: M.QINGLONG_2, tx: 9, ty: 10, toast: '败于闻太师手下，已退回青龙关入口休整（可随时再来挑战）' },
    enemies: [{ monsterId: 139, name: '闻太师', hp: 1850, atk: 74, def: 40, exp: 1100, money: 1100, poisonOnHitChance: 0.22, isMainBoss: true }],
    exp: 900, money: 900,
    introLines: [{ speaker: '闻太师', text: '你们要讨伐纣王，实在是太胆大妄为了，看我闻太师怎么对付你们！' }],
    phase2Threshold: 0.5, phase2AtkBuff: 1.15,
    phase2Lines: [{ speaker: '闻太师', text: '哼，姜尚教的徒儿也不过如此！雌雄双锏，给我破！' }]
  });

  // ---------------- 通用动作辅助 ----------------
  function getMainNextHell(g) {
    return TEN_KINGS.filter(k => k.main).find(k => !g.flags[k.flag]) || null;
  }

  // 给予雪莲/丹药等一次性秘宝时提供“神行前往使用地并使用”的友好菜单，避免玩家在错误地图干着急
  function travelOrUseMenu(title, hint, confirmLabel, mapId, tx, ty, useFn) {
    return FS.UI.openMenu({
      title, hint, cancellable: true, cancelValue: null,
      items: [
        { label: confirmLabel, value: 'go', desc: '立即前往目标地图并使用该秘宝（秘宝按剧情消耗，其余秘宝不消耗）' },
        { label: '暂时不用', value: null }
      ]
    }).then(async v => {
      if (v !== 'go') return false;
      const g = window.Game || SE.game;
      if (g.mapId !== mapId) await g.teleportToMap(mapId, tx, ty, 6, true);
      await useFn(g);
      return true;
    });
  }

  // ---------------- 注册 NPC eventKey 绑定与显隐规则（全部按原始坐标 npcPos 或注入 eventKey 精确匹配） ----------------
  function bindStatic(mapId, pos, eventKey, extraHide) {
    SE.registerNpcDirective({ mapId, npcPos: pos, setEventKey: eventKey });
    if (extraHide) SE.registerNpcDirective(Object.assign({ mapId, npcPos: pos }, extraHide));
  }
  function hideStatic(mapId, pos) {
    SE.registerNpcDirective({ mapId, npcPos: pos, hideAlways: true });
  }

  // 太乙真人（东海龙宫引路入幽冥）
  bindStatic(M.DONGHAI_PALACE, [12, 26], 'taiyi_donghai');
  // 十殿阎罗
  for (const k of TEN_KINGS) {
    bindStatic(k.mapId, k.pos, 'king_' + k.key, { hideIfFlag: k.flag });
  }
  // 六殿鬼差
  bindStatic(M.HELL_6, [10, 17], 'chain_guicha');
  // 转世点太乙真人 + 隐藏多余静态小龙女立牌
  bindStatic(M.REINCARNATE, [6, 1], 'taiyi_47');
  SE.registerNpcDirective({ mapId: M.REINCARNATE, npcPos: [5, 3], hideWhenMember: 'xiaolongnv' });
  // 玉泉山、玉鼎、杨戬
  hideStatic(M.YUQUAN_MOUNT, [17, 54]); // 结尾动画杨戬分身
  bindStatic(M.YUQUAN_TEMPLE, [13, 9], 'yuding_zhenren');
  bindStatic(M.SHENMU_FLOOR4, [12, 13], 'yangjian_shumu', { hideIfFlag: 'ch2_yangjian_joined' });
  // 文殊天尊与九龙四恶人（隐藏动画用 st=0 分身避免重叠）
  bindStatic(M.WULONG_TEMPLE, [7, 4], 'wenshu_tianzun');
  bindStatic(M.JIULONG_FLOOR4, [17, 13], 'jiulong_four');
  bindStatic(M.JIULONG_FLOOR4, [15, 13], 'jiulong_four');
  bindStatic(M.JIULONG_FLOOR4, [13, 13], 'jiulong_four');
  bindStatic(M.JIULONG_FLOOR4, [11, 13], 'jiulong_four');
  for (const p of [[17, 13], [15, 13], [13, 13], [11, 13]]) {
    SE.registerNpcDirective({ mapId: M.JIULONG_FLOOR4, npcPos: p, hideIfFlag: 'boss_jiulong_defeated' });
  }
  for (const p of [[13, 16], [14, 15], [15, 16]]) hideStatic(M.JIULONG_FLOOR4, p);

  // 花狐貂、清虚真君、琵琶精与黄天化
  bindStatic(M.JIADONG_CAVE, [11, 10], 'huahu_diao', { hideIfFlag: 'boss_huahu_defeated' });
  hideStatic(M.JIADONG_CAVE, [11, 12]); // 杨戬动画分身
  bindStatic(M.QINGFENG_TEMPLE, [14, 9], 'qingxu_zhenjun');
  bindStatic(M.NVER_RIGHT_CELL, [13, 10], 'pipa_jing', { hideIfFlag: 'boss_pipa_defeated' });
  bindStatic(M.NVER_RIGHT_CELL, [13, 9], 'huang_tianhua', { hideIfFlag: 'ch2_got_zuanxinding' }); // 黄天化赠钉后“后会有期”离去

  // 佳梦关：一层魔礼寿注入（原版 switch_on=292 未导出），卫兵让位；二层小龙女、四层三将
  SE.registerSpawn({ mapId: M.JIAMENG_1, eventKey: 'mo_lishou', name: '魔礼寿', sprite: 'npc028', prefTx: 11, prefTy: 15, minNpcDist: 2.2, hideIfFlag: 'ch2_molishou_defeated' });
  SE.registerNpcDirective({ mapId: M.JIAMENG_1, eventKey: 'mo_lishou', hideIfFlag: 'ch2_molishou_defeated' });
  hideStatic(M.JIAMENG_1, [11, 16]);
  bindStatic(M.JIAMENG_2, [9, 11], 'rescue_xiaolongnv', { hideWhenMember: 'xiaolongnv' });
  bindStatic(M.JIAMENG_4, [14, 11], 'mojia_group');
  bindStatic(M.JIAMENG_4, [15, 11], 'mojia_group');
  bindStatic(M.JIAMENG_4, [16, 11], 'mojia_group');
  for (const p of [[14, 11], [15, 11], [16, 11]]) {
    SE.registerNpcDirective({ mapId: M.JIAMENG_4, npcPos: p, hideIfFlag: 'boss_mojia_defeated' });
  }

  // 野外人家杨戬：离队养伤时显示病榻立牌，归队后自动隐藏
  bindStatic(M.OUTDOOR_HOME, [5, 9], 'yangjian_sick', { hideWhenMember: 'yangjian' });
  bindStatic(M.BAIZHI_HOUSE, [5, 7], 'baizhixian');
  bindStatic(M.BOATMAN_HOUSE, [6, 6], 'fubing_boatman');
  bindStatic(M.XIANGXIE, [13, 11], 'baicao_xianzi');
  bindStatic(M.XIJI_HALL1, [25, 18], 'jichang');
  bindStatic(M.HUOYUN_CAVE, [15, 11], 'shennong');
  bindStatic(M.PANXI, [29, 14], 'jiangziya_panxi', { hideWhenMember: 'jiangziya' });
  for (const p of [[27, 12], [14, 24], [25, 11], [27, 11], [26, 12], [0, 0]]) hideStatic(M.PANXI, p); // 清理原版动画/结尾静态分身

  // 闻太师（原版地图181在 sw=0 导出的 NPC 中无独立项？D.npcs[181] 有 (13,9) 闻太师 story467，若无则动态注入兜底）
  if (!((D.npcs[M.QINGLONG_2] || []).some(n => n.x === 13 && n.y === 9))) {
    SE.registerSpawn({ mapId: M.QINGLONG_2, eventKey: 'wentai_bonus', name: '闻太师', sprite: 'npc055', prefTx: 13, prefTy: 9, hideIfFlag: 'ch2_wentai_defeated' });
  }
  bindStatic(M.QINGLONG_2, [13, 9], 'wentai_bonus', { hideIfFlag: 'ch2_wentai_defeated' });
  SE.registerNpcDirective({ mapId: M.QINGLONG_2, eventKey: 'wentai_bonus', hideIfFlag: 'ch2_wentai_defeated' });

  // ---------------- 可复用的剧情子流程动作数组 ----------------
  function yangjianRecruitActions() {
    return [
      { showDialog: [
        { speaker: '杨戬', text: '果然是师父的信物，哪吒！我这就跟着你们，一起去斩妖除魔。' },
        { speaker: '杨戬', text: '师父说我擅长幻术攻击之法，临行前再多教了我几手：幻啄鸡精炼、幻毒蚣带剧毒，今后并肩作战！' }
      ] },
      { recruitMember: { id: 'yangjian', levelSync: true, skillsDesc: '幻啄鸡(4MP单体法伤) · 幻毒蚣(8MP法伤带毒) · 横扫千军' } },
      { setFlag: { ch2_yangjian_joined: 1 } }
    ];
  }

  function cureYangjianActions() {
    return [
      { consumeItem: { id: ITEM.XUELIAN, num: 1 } },
      { restoreMember: { id: 'yangjian', silent: true } },
      { setFlag: { ch2_yangjian_cured: 1, ch2_yangjian_poisoned: 0 } },
      { showDialog: [
        { speaker: '旁白', text: '你将天山雪莲轻轻喂入杨戬口中，雪莲花瓣化作清暖流遍全身——杨戬脸上的青黑毒气渐渐褪去，缓缓睁开了眼睛。' },
        { speaker: '杨戬', text: '谢谢你们为我奔波找解药，我已经完全好了！我昏迷期间梦见师父在呼唤我，梦中师父留了话：西岐城瘟疫需去火云洞求神农三圣的丹药方能解！' },
        { speaker: '小龙女', text: '太好了，杨戬归队！我们这就去火云洞求丹药，再去西岐救人吧！' }
      ] },
      { restoreParty: true }
    ];
  }

  function boatSailActions() {
    return [
      { consumeItem: { id: ITEM.SHENMUJIANG, num: 1 } },
      { setFlag: { ch2_boat_ready: 1 } },
      { showDialog: [
        { speaker: '船家', text: '啊！是神木桨，我来把它装上！（船家将蟠桃神木桨装上船，老船焕然一新，扬帆可破浪远航！）' },
        { speaker: '船家', text: '坐稳喽！我们顺着渭水湖泊直驶向香榭居——那里有能治百病的百草仙子！' }
      ] },
      { teleport: { map: M.XIANGXIE, tx: 13, ty: 19 } }
    ];
  }

  function curePlagueActions() {
    return [
      { consumeItem: { id: ITEM.DANYAO, num: 1 } },
      { setFlag: { ch2_plague_cured: 1 } },
      { custom: async (g) => {
        if (g.heroActor) {
          FS.UI.spawnBurst(g.scene, g.heroActor.group.position.clone().add(new THREE.Vector3(0, 1.2, 0)), 0x7dffb4);
          FS.UI.rings2d.push({ wx: g.heroActor.group.position.x, wy: 0.3, wz: g.heroActor.group.position.z, r0: 10, r1: 180, color: '#8effc0', age: 0, life: 1.4, lw: 5 });
        }
      } },
      { showDialog: [
        { speaker: '旁白', text: '哪吒将丹药投入井中，丹光化作甘霖沿着水脉流向西岐全城。不久，城中的瘟疫就消除了，百姓的咳喘与寒热纷纷退去。' },
        { speaker: '太乙真人', text: '哪吒！这些日子斩妖除魔救了很多人，为师很高兴。神界和人界都犯了杀劫，将有一场人神大劫难。你们现在要去找姜太公——他是神界指派唯一有封神能力的人！' },
        { speaker: '西伯侯姬昌', text: '诸位救了我全城百姓！老夫方才起了一卦，在渭水之畔的磻溪住着一位垂钓的智者，若能请他出山，商纣暴政可除。先去西岐主城大殿来找我商议吧！' }
      ] }
    ];
  }

  // ---------------- 主线与支线 onTalk 事件注册 ----------------
  // 所有 Ch2 事件均设 exclusive:true，由 game.js talkToNpc 优先接管，不触发原版截断 story 文本二次播放
  SE.register({
    id: 'ch2_taiyi_donghai', trigger: 'onTalk', exclusive: true, npcKey: 'taiyi_donghai', npcPos: [12, 26], mapId: M.DONGHAI_PALACE,
    actions: [{
      dynamic: async (g) => {
        if (g.flags.ch2_started) {
          return [{ showDialog: [{ speaker: '太乙真人', text: g.flags.ch2_lotus_reborn ? '莲花化身已成，速往平安村西方的玉泉山寻访玉鼎真人的高徒杨戬！' : '你既入幽冥炼心，先去地狱全图（30）历练。主线需过秦广王（31）、森罗王（35）、转轮王（43）三殿考验，通关后往第十殿北侧转世点（47）寻我。地狱途中的金色恢复瓦罐可回满全队气血与法力！' }] }];
        }
        return [
          { showDialog: [
            { speaker: '太乙真人', text: '哪吒，小龙女！东海之事虽暂平，然纣王无道、四方妖气冲天，哪吒你天生火气太暴，若不磨一磨心性，恐被邪劫所趁。' },
            { speaker: '哪吒', text: '师伯（师父故友）请指点！只要能护住爹娘与天下百姓，刀山火海我也不惧！' },
            { speaker: '太乙真人', text: '好。入幽冥、闯地狱十殿磨炼心性，待你修成莲花化身，再结交天下义士共讨昏君！小龙女可愿同行？' },
            { speaker: '小龙女', text: '恩！哪吒去哪儿，我就去哪儿——我跟他一起进地狱！' },
            { speaker: '旁白', text: '太乙真人拂尘一挥，金光大道直通幽冥。小龙女坚决与哪吒同行，二人身影落入通往奈何村的幽暗漩涡……' }
          ] },
          { setFlag: { ch2_started: 1 } },
          { restoreParty: true },
          { teleport: { map: M.HELL_MAP, tx: 53, ty: 89 } },
          { custom: async (g) => { g.ui.toast('已进入地狱全图（30）：可前往第一殿(31)，途经恢复瓦罐按空格可回满全队 HP/MP！', 5200); } }
        ];
      }
    }]
  });

  for (const k of TEN_KINGS) {
    SE.register({
      id: 'ch2_king_' + k.key, trigger: 'onTalk', exclusive: true, mapId: k.mapId, npcKey: 'king_' + k.key, npcPos: k.pos, unlessFlag: k.flag,
      actions: [
        { startBossBattle: 'ch2_' + k.key }
      ]
    });
  }

  SE.register({
    id: 'ch2_taiyi_47', trigger: 'onTalk', exclusive: true, mapId: M.REINCARNATE, npcKey: 'taiyi_47', npcPos: [6, 1],
    actions: [{
      dynamic: async (g) => {
        if (g.flags.ch2_lotus_reborn) {
          return [{ showDialog: [{ speaker: '太乙真人', text: '莲花化身刀枪难侵！去平安村（48）补充装备后，往西方被云雾环绕的玉泉山（56）找玉鼎真人吧，他徒儿杨戬必能助你一臂之力。' }] }];
        }
        const cnt = hellMainCount(g);
        if (cnt < 3) {
          return [{ showDialog: [
            { speaker: '太乙真人', text: `徒儿，你还未完成十殿中三位主殿阎王的试炼（当前已过 ${cnt}/3：秦广王、森罗王、转轮王）。先去一一胜过他们再来找我罢！` }
          ] }];
        }
        return [
          { showDialog: [
            { speaker: '哪吒', text: '师傅！十殿炼心之苦，徒儿已经走过来了！' },
            { speaker: '太乙真人', text: '徒儿！你肉身虽舍，灵台不灭。且看为师取这莲花荷叶铺地——借莲花为骨、荷叶为衣，重塑真身！' },
            { speaker: '旁白', text: '太乙真人拿出莲花荷叶，铺在地上，将哪吒往里一推——哪吒借莲花转世，周身绽放清圣洁光，力量焕然一新！' },
            { speaker: '太乙真人', text: '昏君纣王残暴无道，百姓深受其虐，天下已陷入前所未有的恐慌。你为师的故人玉鼎真人门下有个徒儿叫杨戬，去玉泉山寻他吧！' },
            { speaker: '哪吒', text: '师傅请放心！徒儿愿为天下苍生除暴安良！（习得新绝技：火尖枪·莲华破！）' }
          ] },
          { custom: async (g) => {
            const nz = (g.party || []).find(m => m.id === 'nezha') || g.player;
            if (nz.skills.indexOf('huoJianQiang') === -1) nz.skills.push('huoJianQiang');
            g.flags.ch2_lotus_reborn = 1;
          } },
          { restoreParty: true },
          { teleport: { map: M.PINGAN_VILLAGE, tx: 18, ty: 24 } },
          { setFlag: { ch2_lotus_reborn: 1 } }
        ];
      }
    }]
  });

  SE.register({
    id: 'ch2_yuding', trigger: 'onTalk', exclusive: true, mapId: M.YUQUAN_TEMPLE, npcKey: 'yuding_zhenren', npcPos: [13, 9],
    actions: [{
      dynamic: async (g) => {
        if (g.flags.ch2_yangjian_joined) {
          return [{ showDialog: [{ speaker: '玉鼎真人', text: '杨戬跟了你们，我便放心了。他性烈而勇，你们凡事多商量。往西北九龙岛黑云压顶，怕有妖孽作乱。' }] }];
        }
        if (g.inv[ITEM.YUPEI] > 0 || g.flags.ch2_got_yupei) {
          return [{ showDialog: [{ speaker: '玉鼎真人', text: '玉佩乃为师信物，拿去森林神木第四层（地图59）给杨戬看，他自会信你、随你下山！' }] }];
        }
        if (g.flags.ch2_yangjian_refused) {
          return [
            { showDialog: [
              { speaker: '玉鼎真人', text: '哈哈哈，我那徒儿性子倔，非要看师父的信物才肯认人。也罢——' },
              { speaker: '玉鼎真人', text: '我徒弟也真是的，这玉佩你拿去，这样就没问题了！快上森林神木四层给他看吧。' }
            ] },
            { giveItem: { id: ITEM.YUPEI, num: 1, unique: true, label: '玉佩（玉鼎真人信物）' } },
            { setFlag: { ch2_got_yupei: 1 } }
          ];
        }
        return [{ showDialog: [
          { speaker: '玉鼎真人', text: '我乃玉鼎真人，得知你要斩妖除魔，我徒儿杨戬擅长攻击法术，想必定能助你一臂之力。' },
          { speaker: '玉鼎真人', text: '可惜他不在这儿。他平日最爱去西方雾气森林中的巨大神木上玩耍，你先上森林神木第四层（地图59）找他见上一面吧！' }
        ] }];
      }
    }]
  });

  SE.register({
    id: 'ch2_yangjian_shumu', trigger: 'onTalk', exclusive: true, mapId: M.SHENMU_FLOOR4, npcKey: 'yangjian_shumu', npcPos: [12, 13],
    actions: [{
      dynamic: async (g) => {
        if (g.inv[ITEM.YUPEI] > 0 || g.flags.ch2_got_yupei) return yangjianRecruitActions();
        return [
          { showDialog: [
            { speaker: '杨戬', text: '我是杨戬。你说我师父要我助你一臂之力？空口无凭，要我如何相信你？' },
            { speaker: '哪吒', text: '这……（杨戬果然谨慎，我们回玉泉山道观请玉鼎真人给个信物！）' }
          ] },
          { setFlag: { ch2_yangjian_refused: 1 } }
        ];
      }
    }]
  });

  SE.register({
    id: 'ch2_wenshu', trigger: 'onTalk', exclusive: true, mapId: M.WULONG_TEMPLE, npcKey: 'wenshu_tianzun', npcPos: [7, 4],
    actions: [{
      dynamic: async (g) => {
        if (g.flags.ch2_got_dunlongchun || g.inv[ITEM.DUNLONGCHUN] > 0) {
          return [{ showDialog: [{ speaker: '文殊天尊', text: '遁龙椿乃九龙岛四恶人的克星。记着：在战斗中打开「道具」先使用秘宝将他们困住，如此要打倒四恶人就非难事了！' }] }];
        }
        return [
          { showDialog: [
            { speaker: '文殊天尊', text: '我乃文殊天尊。九龙岛王魔、杨森、高友乾、李兴霸四恶人借邪阵为害一方，普通兵刃根本伤不到他们。' },
            { speaker: '文殊天尊', text: '这秘宝遁龙椿正是四恶人的克星，你们拿去吧！记着，在战斗中要先使用秘宝将他们困住，如此要打倒四恶人就非难事了！' }
          ] },
          { giveItem: { id: ITEM.DUNLONGCHUN, num: 1, unique: true, label: '遁龙椿' } },
          { setFlag: { ch2_got_dunlongchun: 1 } }
        ];
      }
    }]
  });

  SE.register({
    id: 'ch2_jiulong_four_talk', trigger: 'onTalk', exclusive: true, mapId: M.JIULONG_FLOOR4, npcKey: 'jiulong_four', unlessFlag: 'boss_jiulong_defeated',
    actions: [{
      dynamic: async (g) => {
        const hasChun = (g.inv[ITEM.DUNLONGCHUN] || 0) > 0;
        if (!hasChun) {
          const v = await FS.UI.openMenu({
            title: '四恶人邪阵难破', hint: '提示：未持有秘宝遁龙椿时攻击会大幅减伤', cancellable: true, cancelValue: null,
            items: [
              { label: '先去五龙山道观求取【遁龙椿】', value: 'wenshu', desc: '神行五龙山（64）再进道观（65）找文殊天尊借宝' },
              { label: '明知凶险，也要硬闯试试！', value: 'fight' }
            ]
          });
          if (v === 'wenshu') { await g.teleportToMap(M.WULONG_TEMPLE, 7, 14, 6, true); return []; }
          if (v !== 'fight') return [];
        }
        return [
          { startBossBattle: 'ch2_jiulong_four' },
          { setFlag: { boss_jiulong_defeated: 1 } },
          { showDialog: [
            { speaker: '旁白', text: '遁龙椿显威、四恶人伏诛！笼罩在九龙镇与九龙岛上空的乌云随之散开。修桥匠人也赶紧动身，通往西方佳东镇（74）的断桥很快便修通了。' },
            { speaker: '杨戬', text: '总算为村民除了四恶人！我听见东边佳东镇的人议论，说那边后山洞里藏着吃人的大妖怪……不如我们去佳东镇看看！' }
          ] }
        ];
      }
    }]
  });

  SE.register({
    id: 'ch2_huahu_diao_talk', trigger: 'onTalk', exclusive: true, mapId: M.JIADONG_CAVE, npcKey: 'huahu_diao', npcPos: [11, 10], unlessFlag: 'boss_huahu_defeated',
    actions: [
      { startBossBattle: 'ch2_huahu_diao' },
      { setFlag: { boss_huahu_defeated: 1 } },
      { showDialog: [
        { speaker: '旁白', text: '花狐貂惨叫一声倒下，化作一道黑烟散去。然而尚未等众人喘口气，洞顶忽然罩下一张金丝妖网！' },
        { speaker: '魔礼寿（画外音）', text: '好大的胆子，竟敢伤我魔礼寿心爱的灵貂！小丫头（小龙女），就先把你擒回佳梦关，看哪吒你能奈我何！' },
        { speaker: '小龙女', text: '呀——哪吒、杨戬，小心魔家四将的法宝！别管我，快去找到克制他们的宝贝——' },
        { speaker: '哪吒', text: '小龙女！……可恶，我们只看见一道遁光往佳梦关去了。杨戬，你快随我沿路寻查，一定能找回她！' },
        { speaker: '杨戬', text: '冷静，哪吒！刚才听佳东镇村民提过清峰山（91）道观里的清虚真君与魔家四将有渊源，我们先去清峰山向他请教破魔之法！' }
      ] },
      { removeMember: { id: 'xiaolongnv', silent: true, reason: '被魔家四将掳往佳梦关' } },
      { setFlag: { ch2_xiaolongnv_taken: 1 } },
      { custom: async (g) => { g.ui.bannerText('小 龙 女 被 掳', 2400); g.ui.toast('小龙女暂时离队（当前出战：哪吒、杨戬），主线将前往营救她！', 5000); } }
    ]
  });

  SE.register({
    id: 'ch2_qingxu', trigger: 'onTalk', exclusive: true, mapId: M.QINGFENG_TEMPLE, npcKey: 'qingxu_zhenjun', npcPos: [14, 9],
    actions: [{
      dynamic: async (g) => {
        if (g.flags.ch2_got_yemingzhu || g.inv[ITEM.YEMINGZHU] > 0) {
          return [{ showDialog: [{ speaker: '清虚真君', text: '夜明珠可在女儿村北边的漆黑山洞（92）中照明，洞内藏着妖怪们忌惮的【捆妖绳】。持捆妖绳去女儿国右牢（96）破琵琶精，救出我徒儿黄天化便能拿到破魔家四将的【钻心钉】！' }] }];
        }
        return [
          { showDialog: [
            { speaker: '清虚真君', text: '我乃清虚真君。你们杀了魔礼寿的花狐貂，所以小龙女才被魔家四将捉走了。' },
            { speaker: '清虚真君', text: '魔家四将的克星是钻心钉，在我徒儿黄天化身上，但他日前下山被女儿国琵琶精困住了！你们先去救他。这颗是夜明珠，女儿村北边的山洞漆黑如墨，有了它就能照明寻到克妖之宝！' }
          ] },
          { giveItem: { id: ITEM.YEMINGZHU, num: 1, unique: true, label: '夜明珠' } },
          { setFlag: { ch2_got_yemingzhu: 1 } }
        ];
      }
    }]
  });

  SE.register({
    id: 'ch2_pipa_talk', trigger: 'onTalk', exclusive: true, mapId: M.NVER_RIGHT_CELL, npcKey: 'pipa_jing', npcPos: [13, 10], unlessFlag: 'boss_pipa_defeated',
    actions: [{
      dynamic: async (g) => {
        const hasRope = (g.inv[ITEM.KUNYAOSHENG] || 0) > 0;
        if (!hasRope) {
          const v = await FS.UI.openMenu({
            title: '琵琶精妖法难制', hint: '提示：建议先用捆妖绳破防', cancellable: true, cancelValue: null,
            items: [
              { label: '先去北边山洞找【捆妖绳】', value: 'cave', desc: '传送至地图92，夜明珠照明的洞窟深处宝箱内有捆妖绳' },
              { label: '直接迎战琵琶精！', value: 'fight' }
            ]
          });
          if (v === 'cave') { await g.teleportToMap(M.DARK_CAVE, 10, 33, 6, true); g.ui.toast('山洞内黑暗难行，记得在行囊使用【夜明珠】照明！', 4200); return []; }
          if (v !== 'fight') return [];
        }
        return [
          { startBossBattle: 'ch2_pipa_jing' },
          { setFlag: { boss_pipa_defeated: 1 } },
          { showDialog: [{ speaker: '旁白', text: '女王死后，在地上化作一把石琵琶，一阵阴风吹过，石琵琶也烟消云散——原来她是一只琵琶精变的！牢房里传来黄天化的呼喊声。' }] }
        ];
      }
    }]
  });

  SE.register({
    id: 'ch2_huangtianhua_talk', trigger: 'onTalk', exclusive: true, mapId: M.NVER_RIGHT_CELL, npcKey: 'huang_tianhua', npcPos: [13, 9], unlessFlag: 'ch2_got_zuanxinding',
    actions: [{
      dynamic: async (g) => {
        if (!g.flags.boss_pipa_defeated) {
          return [{ showDialog: [{ speaker: '黄天化', text: '我是黄天化！这牢门被女王的妖法封着——先去击败隔壁那个琵琶精（就在本房间北侧 NPC 处），我才能脱身给你们法宝！' }] }];
        }
        return [
          { showDialog: [
            { speaker: '黄天化', text: '我是黄天化。原来是哪吒和二郎，谢谢你们搭救！这只钻心钉你们拿好，对魔家四将使用定能破其魔功——赶快用它去救小龙女吧！后会有期！' }
          ] },
          { giveItem: { id: ITEM.ZUANXINDING, num: 1, unique: true, label: '钻心钉' } },
          { setFlag: { ch2_got_zuanxinding: 1 } }
        ];
      }
    }]
  });

  SE.register({
    id: 'ch2_molishou_talk', trigger: 'onTalk', exclusive: true, mapId: M.JIAMENG_1, npcKey: 'mo_lishou', unlessFlag: 'ch2_molishou_defeated',
    actions: [{
      dynamic: async (g) => {
        if ((g.inv[ITEM.ZUANXINDING] || 0) <= 0) {
          const v = await FS.UI.openMenu({
            title: '魔礼寿守关', hint: '未持有钻心钉时破防极难', cancellable: true, cancelValue: null,
            items: [{ label: '仍要挑战魔礼寿', value: 'fight' }, { label: '返回准备', value: null }]
          });
          if (v !== 'fight') return [];
        }
        return [
          { startBossBattle: 'ch2_mo_lishou' },
          { setFlag: { ch2_molishou_defeated: 1 } },
          { showDialog: [{ speaker: '魔礼寿', text: '不……可能！钻心钉竟然落在你们手里……我大哥二哥不会放过你们的……' }] }
        ];
      }
    }]
  });

  SE.register({
    id: 'ch2_rescue_xln', trigger: 'onTalk', exclusive: true, mapId: M.JIAMENG_2, npcKey: 'rescue_xiaolongnv', npcPos: [9, 11],
    actions: [{
      dynamic: async (g) => {
        if (!g.flags.ch2_molishou_defeated) {
          return [{ showDialog: [{ speaker: '小龙女', text: '哪吒！杨戬！你们真的追来了……一层出口还守着魔礼寿，先打倒他我才能安心跟你们走！' }] }];
        }
        return [
          { showDialog: [
            { speaker: '小龙女', text: '谢谢你们来救我，很高兴大家都平安无事！这些日子在牢里，魔礼青炼的黑风毒可厉害了，你们要当心——让我们一起消灭魔家四将吧！' }
          ] },
          { restoreMember: { id: 'xiaolongnv' } },
          { setFlag: { ch2_xiaolongnv_rescued: 1, ch2_xiaolongnv_taken: 0 } }
        ];
      }
    }]
  });

  SE.register({
    id: 'ch2_mojia_group_talk', trigger: 'onTalk', exclusive: true, mapId: M.JIAMENG_4, npcKey: 'mojia_group', unlessFlag: 'boss_mojia_defeated',
    actions: [{
      dynamic: async (g) => {
        if (!inParty(g, 'xiaolongnv')) {
          return [{ showDialog: [{ speaker: '哪吒', text: '等等！小龙女还在二层关着，绝不能丢下她直接打上楼！先回佳梦关第二层把她救出来！' }] }];
        }
        return [
          { startBossBattle: 'ch2_mojia_three' },
          { setFlag: { boss_mojia_defeated: 1 } },
          { showDialog: [
            { speaker: '旁白', text: '钻心钉连破三将法宝，魔家三将终于倒下！众人还来不及庆贺，杨戬忽然身子一晃，单膝跪倒在地。' },
            { speaker: '杨戬', text: '呃……方才魔礼青的剑锋划破了我的手臂……那黑风毒气，好生厉害……' },
            { speaker: '小龙女', text: '杨戬！杨戬……你醒醒呀！他身体发烫、唇色发青，是中毒了！' },
            { speaker: '哪吒', text: '糟糕！不能让他留在这儿受风，我们先把他扶到附近的人家（野外人家 101）安置下来，再想办法找解毒良药！' }
          ] },
          { removeMember: { id: 'yangjian', silent: true, reason: '魔礼青黑风毒发作昏迷养伤' } },
          { setFlag: { ch2_yangjian_poisoned: 1 } },
          { teleport: { map: M.OUTDOOR_HOME, tx: 8, ty: 14 } },
          { custom: async (g) => { g.ui.bannerText('杨 戬 中 毒', 2400); g.ui.toast('杨戬暂时离队养伤（当前出战：哪吒、小龙女），需寻找【雪莲】为他解毒！', 5000); } }
        ];
      }
    }]
  });

  SE.register({
    id: 'ch2_yangjian_sick_talk', trigger: 'onTalk', exclusive: true, mapId: M.OUTDOOR_HOME, npcKey: 'yangjian_sick', npcPos: [5, 9],
    actions: [{
      dynamic: async (g) => {
        if (g.flags.ch2_yangjian_cured || inParty(g, 'yangjian')) {
          return [{ showDialog: [{ speaker: '杨戬', text: '我的毒已经全好了！咱们快去火云洞（127）找神农求丹药，解救西岐城的百姓吧！' }] }];
        }
        if ((g.inv[ITEM.XUELIAN] || 0) > 0) {
          const v = await FS.UI.openMenu({
            title: '救治杨戬', hint: '背包中有【天山雪莲】', cancellable: true, cancelValue: null,
            items: [
              { label: '喂杨戬服下天山雪莲', value: 'use', desc: '消耗1株雪莲（一次性药品），杨戬立即康复归队' },
              { label: '稍后再服', value: null }
            ]
          });
          if (v !== 'use') return [];
          return cureYangjianActions();
        }
        return [
          { showDialog: [
            { speaker: '屋中居民', text: '你的伙伴昏迷不醒而且身体发青，一定是中了剧毒！我们凡间草药治不好这种仙家奇毒，只有百里外湖心【香榭居】的百草仙子才有【雪莲】。' },
            { speaker: '屋中居民', text: '可香榭居四面环水，船家的旧船没有神木桨出不了远海。听说水上之村【芙冰村】的百知仙知道神木桨的下落！你们快去吧，我们会照顾好他的。' }
          ] }
        ];
      }
    }]
  });

  SE.register({
    id: 'ch2_baizhixian_talk', trigger: 'onTalk', exclusive: true, mapId: M.BAIZHI_HOUSE, npcKey: 'baizhixian', npcPos: [5, 7],
    actions: [{
      dynamic: async (g) => {
        if (g.inv[ITEM.SHENMUJIANG] > 0 || g.flags.ch2_boat_ready) {
          return [{ showDialog: [{ speaker: '百知仙', text: '你已经拿到神木桨了！把桨交给芙冰村左上角民房里的船家（地图103），他就能开船送你去香榭居（110）！' }] }];
        }
        return [{ showDialog: [
          { speaker: '百知仙', text: '我知道你们会来找我，可船家的破船要远航香榭居，非得一支神木桨不可。' },
          { speaker: '百知仙', text: '我掐指一算：那神木桨几百年前曾在西岐城现世，如今流落民间，被遗落在【西岐左村（111）东北角的暗处】（一片发光处，坐标约 25,9），你们去那儿仔细找找吧！' }
        ] }];
      }
    }]
  });

  SE.register({
    id: 'ch2_boatman_talk', trigger: 'onTalk', exclusive: true, mapId: M.BOATMAN_HOUSE, npcKey: 'fubing_boatman', npcPos: [6, 6],
    actions: [{
      dynamic: async (g) => {
        if (g.flags.ch2_boat_ready) {
          const v = await FS.UI.openMenu({
            title: '船家 · 渡船', hint: '船已装好神木桨，随时可出海', cancellable: true, cancelValue: null,
            items: [{ label: '开船前往香榭居（地图110）', value: 'go' }, { label: '先留在岸上', value: null }]
          });
          if (v !== 'go') return [];
          return [{ teleport: { map: M.XIANGXIE, tx: 13, ty: 19 } }];
        }
        if ((g.inv[ITEM.SHENMUJIANG] || 0) > 0) return boatSailActions();
        return [{ showDialog: [{ speaker: '船家', text: '这船老旧，根本无法远航去香榭居啊！除非能找到传说中蟠桃神木做的【神木桨】……我听说芙冰村的百知仙算得出它的下落。' }] }];
      }
    }]
  });

  SE.register({
    id: 'ch2_baicao_talk', trigger: 'onTalk', exclusive: true, mapId: M.XIANGXIE, npcKey: 'baicao_xianzi', npcPos: [13, 11],
    actions: [{
      dynamic: async (g) => {
        if (!g.flags.ch2_yangjian_cured && (g.inv[ITEM.XUELIAN] || 0) === 0) {
          return [
            { showDialog: [
              { speaker: '百草仙子', text: '我就是百草仙子。你们的朋友杨戬，乃是中了魔礼青的黑风毒，这是天山雪莲，给他服下就没事了！' },
              { speaker: '百草仙子', text: '唉！我虽能治百病，可近来西岐城那场大瘟疫我却帮不上忙——需火云洞三皇（伏羲、神农、轩辕）的丹药，投入西岐水井方能救万民！' }
            ] },
            { giveItem: { id: ITEM.XUELIAN, num: 1, unique: true, label: '天山雪莲' } },
            { setFlag: { ch2_got_xuelian: 1 } }
          ];
        }
        return [{ showDialog: [{ speaker: '百草仙子', text: '快去野外人家（101）给杨戬喂下雪莲吧！他醒来后若问起西岐瘟疫，就去火云洞（127）找神农求丹药。' }] }];
      }
    }]
  });

  SE.register({
    id: 'ch2_shennong_talk', trigger: 'onTalk', exclusive: true, mapId: M.HUOYUN_CAVE, npcKey: 'shennong', npcPos: [15, 11],
    actions: [{
      dynamic: async (g) => {
        if (g.flags.ch2_got_dan || g.flags.ch2_plague_cured || (g.inv[ITEM.DANYAO] || 0) > 0) {
          return [{ showDialog: [{ speaker: '神农', text: g.flags.ch2_plague_cured ? '西岐瘟疫既已平息，你们便去寻那渭水磻溪垂钓之人吧，天下苍生的封神大业，正要落在他肩头。' : '这是救瘟疫的丹药，快拿去西岐（地图111）投入井中！民众饮用井水即可解毒。' }] }];
        }
        return [
          { showDialog: [
            { speaker: '伏羲', text: '西岐瘟疫乃妖邪浊气所染，需将此神丹投入西岐水井之中。' },
            { speaker: '神农', text: '这是救瘟疫的丹药，乃我三皇采天地灵气炼成。民众饮用井水，即可尽数解毒。赶快到西岐城（西岐左村 111）去吧！' }
          ] },
          { giveItem: { id: ITEM.DANYAO, num: 1, unique: true, label: '三皇救疫丹药' } },
          { setFlag: { ch2_got_dan: 1 } }
        ];
      }
    }]
  });

  SE.register({
    id: 'ch2_jichang_talk', trigger: 'onTalk', exclusive: true, mapId: M.XIJI_HALL1, npcKey: 'jichang', npcPos: [25, 18],
    actions: [{
      dynamic: async (g) => {
        if (!g.flags.ch2_plague_cured) {
          return [{ showDialog: [{ speaker: '西伯侯姬昌', text: '我是西伯侯姬昌。目前全城瘟疫笼罩，你们要好好保重身体！若能救得满城百姓，西岐上下必铭记大德！' }] }];
        }
        return [
          { showDialog: [
            { speaker: '西伯侯姬昌', text: '你们帮我救了全城百姓，内心非常感激。我刚刚算了一卦：在磻溪（地图128）有一位智者姜尚姜子牙，有经天纬地之才，正可助我们讨伐纣王！' },
            { speaker: '西伯侯姬昌', text: '姜子牙不愿出山？恩！……我跟你们一起去拜访姜子牙！诸位先行一步到磻溪，我随后便到。' }
          ] },
          { setFlag: { ch2_jichang_ready: 1 } }
        ];
      }
    }]
  });

  SE.register({
    id: 'ch2_jiangziya_talk', trigger: 'onTalk', exclusive: true, mapId: M.PANXI, npcKey: 'jiangziya_panxi', npcPos: [29, 14],
    actions: [{
      dynamic: async (g) => {
        if (g.flags.ch2_jiangziya_joined || inParty(g, 'jiangziya')) {
          return [{ showDialog: [{ speaker: '姜子牙', text: '哪吒！小龙女！杨戬！如今我们四人同心协力，便是纣王的千军万马也不在话下。封神劫起，前路还长！' }] }];
        }
        if (g.flags.ch2_jichang_ready) {
          return [
            { showDialog: [
              { speaker: '哪吒', text: '姜子牙前辈！纣王昏庸残暴，各地妖魔作乱，你愿意帮我们讨伐纣王吗？' },
              { speaker: '姜子牙', text: '老夫只想在此钓鱼，你们走吧！' },
              { speaker: '旁白', text: '正僵持间，西伯侯姬昌风尘仆仆地赶到磻溪，整衣躬身向垂钓老人行大礼。' },
              { speaker: '西伯侯姬昌', text: '先生大才，埋首渭水岂不可惜？你愿意助我灭商、救天下黎民于水火吗？' },
              { speaker: '姜子牙', text: '哦？要老朽出山也不难——你愿意亲自帮我拉车吗？' },
              { speaker: '旁白', text: '姬昌不怒反喜，立刻卸下袍带亲自为姜子牙拉车，一步、十步、八十步……共行八十余步，半步不退！姜子牙下车整冠告罪，终于答应助姬昌灭商！' }
            ] },
            { custom: async (g) => {
              const p = g.heroActor ? g.heroActor.group.position : new THREE.Vector3();
              for (let i = 0; i < 5; i++) {
                FS.UI.rings2d.push({ wx: p.x - i * 0.8, wy: 0.25, wz: p.z - i * 0.5, r0: 8, r1: 90, color: i % 2 ? '#ffe082' : '#9fffd0', age: 0, life: 1.5 + i * 0.2, lw: 5 });
              }
              FS.UI.spawnBurst(g.scene, new THREE.Vector3(p.x, 1.2, p.z), 0xffe28a);
            } },
            { showDialog: [
              { speaker: '姜子牙', text: '罢了！既遇明主与诸位赤诚之士，老夫这把老骨头便豁出去了。哪吒！小龙女！杨戬！从今往后，我们四人便一起闯荡这封神乱世吧！' }
            ] },
            { recruitMember: { id: 'jiangziya', levelSync: true, skillsDesc: '昏睡术(4MP控场) · 疾兵术(攻击翻倍) · 天罡术(防御翻倍) · 炫光术(群伤) · 强神术(群疗)' } },
            { setFlag: { ch2_jiangziya_joined: 1, chapter2_complete: 1, chapter3_preview: 1 } },
            { showDialog: [
              { speaker: '旁白', text: '【第二章 · 幽冥炼心 · 群英结义 完成！】哪吒、小龙女、杨戬、姜子牙四人小队正式齐聚！' },
              { speaker: '姜子牙', text: '往东越过棋盘山便是梅山镇与青龙关，闻太师奉纣王之命镇守青龙关，关口妖风大作。他日你们前去闯关，可先探一探终南山、九鼎山的仙人借【定风珠】！' }
            ] }
          ];
        }
        return [
          { showDialog: [{ speaker: '姜子牙', text: '老夫只想在此钓鱼，你们走吧！（磻溪村民曾言：没有西伯侯姬昌亲自相请，是请不动姜老爷的。）' }] }
        ];
      }
    }]
  });

  // 章末彩蛋：闻太师对话挑战
  SE.register({
    id: 'ch2_wentai_talk', trigger: 'onTalk', exclusive: true, mapId: M.QINGLONG_2, npcKey: 'wentai_bonus', npcPos: [13, 9],
    actions: [{
      dynamic: async (g) => {
        if (!g.flags.chapter2_complete) {
          return [{ showDialog: [{ speaker: '闻太师', text: '此处乃青龙关重地，生人勿近！（完成第二章后可来挑战这位殷商太师）' }] }];
        }
        return [
          { startBossBattle: 'ch2_wentai_bonus' },
          { setFlag: { ch2_wentai_defeated: 1 } },
          { giveItem: { id: ITEM.DINGFENGZHU, num: 1, unique: true, label: '定风珠' } },
          { showDialog: [
            { speaker: '闻太师', text: '好……好一个姜子牙，才下山便教出这等阵容！老夫输得心服口服。' },
            { speaker: '旁白', text: '闻太师退去前留下一枚【定风珠】（此珠能定住青龙关外的狂暴风沙），第三章「兵临青龙关 · 讨伐朝歌」即将开启！' }
          ] }
        ];
      }
    }]
  });

  // 支线①：第六殿鬼差失铁链（铁链109隐藏点在原版地图36 (5,17)）
  SE.register({
    id: 'ch2_chain_guicha_talk', trigger: 'onTalk', exclusive: true, mapId: M.HELL_6, npcKey: 'chain_guicha', npcPos: [10, 17],
    actions: [{
      dynamic: async (g) => {
        if (g.flags.ch2_chain_done) {
          return [{ showDialog: [{ speaker: '鬼差', text: '太感谢你了！本殿旁有一条神秘河，背对着河等待吧，说不定能等到好运！' }] }];
        }
        if ((g.inv[ITEM.CHAIN] || 0) > 0) {
          const v = await FS.UI.openMenu({
            title: '鬼差的铁链', hint: '交还铁链109（任务物品消耗）换取谢礼', cancellable: true, cancelValue: null,
            items: [{ label: '归还铁链，完成支线', value: 'ok' }, { label: '暂不归', value: null }]
          });
          if (v !== 'ok') return [];
          return [
            { showDialog: [
              { speaker: '鬼差', text: '这就是我丢的那副铁链！你竟然真帮我找回来了，太感谢你了！这点银两和香草你收下，祝你在十殿一路顺遂！' }
            ] },
            { consumeItem: { id: ITEM.CHAIN, num: 1 } },
            { giveMoney: 120 },
            { giveItem: { id: ITEM.VANILLA, num: 2 } },
            { setFlag: { ch2_chain_done: 1 } }
          ];
        }
        return [{ showDialog: [{ speaker: '鬼差', text: '我的一副铁链不知道丢哪里去了！如果你找到，请拿来还我。（铁链遗落就在第六殿这附近的地上发光处，坐标约 (5,17)，闪闪发光很容易认！）' }] }];
      }
    }]
  });

  // ---------------- onUseKeyItem 秘宝场景使用事件（全部走通用 onUseKeyItem 触发器） ----------------
  // 夜明珠 113：在地图92照亮洞窟，并可自动寻路去捆妖绳宝箱
  function caveLightActions(g) {
    return [
      { setFlag: { ch2_cave_lit: 1 } },
      { custom: async (g) => {
        if (g.heroActor) {
          const p = g.heroActor.group.position;
          FS.UI.spawnBurst(g.scene, p.clone().add(new THREE.Vector3(0, 1, 0)), 0xfff1a8);
          FS.UI.rings2d.push({ wx: p.x, wy: 0.3, wz: p.z, r0: 10, r1: 200, color: '#fff3a0', age: 0, life: 1.4, lw: 6 });
        }
        if (g.post && g.post.params) g.post.params.bloomStrength = Math.max(g.post.params.bloomStrength || 0.3, 0.55);
      } },
      { showDialog: [
        { speaker: '旁白', text: '你祭出夜明珠，宝珠骤然散发出皎洁月华，霎时间将黑漆漆的洞窟照得亮如白昼！前方道路与金光宝箱清晰可见——就在 (51,14) 处的宝箱里，静静躺着一条金光灿灿的【捆妖绳】！' }
      ] },
      { custom: async (g) => {
        if (FS.Quest && FS.Quest.startAutoWalk) FS.Quest.startAutoWalk(g, 51.5 + g.world.ox, 14.5 + g.world.oz, true);
      } }
    ];
  }

  SE.register({
    id: 'ch2_use_yemingzhu_here', trigger: 'onUseKeyItem', itemId: ITEM.YEMINGZHU, mapId: M.DARK_CAVE,
    actions: [{ dynamic: async (g) => caveLightActions(g) }]
  });
  SE.register({
    id: 'ch2_use_yemingzhu_far', trigger: 'onUseKeyItem', itemId: ITEM.YEMINGZHU, condition: (g) => +g.mapId !== M.DARK_CAVE,
    actions: [{ custom: async (g) => { await travelOrUseMenu('使用秘宝 · 夜明珠', '夜明珠需在女儿村北边的漆黑山洞（92）使用以照亮寻物', '前往山洞并使用夜明珠', M.DARK_CAVE, 10, 33, async (gg) => { await SE.runActions(gg, caveLightActions(gg)); }); } }]
  });

  // 玉佩 111：在森林神木 59 直接交杨戬可入队；其他图提供神行提示
  SE.register({
    id: 'ch2_use_yupei_here', trigger: 'onUseKeyItem', itemId: ITEM.YUPEI, mapId: M.SHENMU_FLOOR4,
    actions: [{ dynamic: async (g) => {
      if (g.flags.ch2_yangjian_joined || inParty(g, 'yangjian')) { g.ui.toast('杨戬早已与你同行，无需再交付信物。'); return []; }
      return yangjianRecruitActions();
    } }]
  });
  SE.register({
    id: 'ch2_use_yupei_far', trigger: 'onUseKeyItem', itemId: ITEM.YUPEI, condition: (g) => +g.mapId !== M.SHENMU_FLOOR4,
    actions: [{ custom: async (g) => { await travelOrUseMenu('玉鼎真人的信物玉佩', '请将玉佩交给森林神木第四层（59）的杨戬查看（玉佩永不消耗）', '前往森林神木第四层并出示玉佩', M.SHENMU_FLOOR4, 15, 13, async (gg) => { await SE.runActions(gg, yangjianRecruitActions()); }); } }]
  });

  // 雪莲 117 / 丹药 118 / 铁链 109 / 神木桨 116 的道具栏使用
  SE.register({
    id: 'ch2_use_xuelian_here', trigger: 'onUseKeyItem', itemId: ITEM.XUELIAN, mapId: M.OUTDOOR_HOME,
    actions: [{ dynamic: async (g) => {
      if (g.flags.ch2_yangjian_cured || inParty(g, 'yangjian')) { g.ui.toast('杨戬身体已康复，不必再服雪莲。'); return []; }
      return cureYangjianActions();
    } }]
  });
  SE.register({
    id: 'ch2_use_xuelian_far', trigger: 'onUseKeyItem', itemId: ITEM.XUELIAN, condition: (g) => +g.mapId !== M.OUTDOOR_HOME,
    actions: [{ dynamic: async (g) => {
      if (g.flags.ch2_yangjian_cured || inParty(g, 'yangjian')) { g.ui.toast('杨戬并未中毒，雪莲留着也没用。'); return []; }
      await travelOrUseMenu('救治杨戬 · 天山雪莲', '雪莲需喂给中毒养伤中的杨戬服用（野外人家 101）', '立即前往野外人家并喂服雪莲', M.OUTDOOR_HOME, 8, 14, async (gg) => { await SE.runActions(gg, cureYangjianActions()); });
      return [];
    } }]
  });

  SE.register({
    id: 'ch2_use_danyao_here', trigger: 'onUseKeyItem', itemId: ITEM.DANYAO, mapId: M.XIJI_LEFT,
    actions: [{ dynamic: async (g) => {
      if (g.flags.ch2_plague_cured) { g.ui.toast('西岐城的瘟疫早已解除，百姓安居。'); return []; }
      return curePlagueActions();
    } }]
  });
  SE.register({
    id: 'ch2_use_danyao_far', trigger: 'onUseKeyItem', itemId: ITEM.DANYAO, condition: (g) => +g.mapId !== M.XIJI_LEFT,
    actions: [{ dynamic: async (g) => {
      if (g.flags.ch2_plague_cured) { g.ui.toast('西岐城的瘟疫早已解除。'); return []; }
      await travelOrUseMenu('西岐禳疫 · 三皇丹药', '需将丹药投往西岐左村（111）的古井中，解救全城瘟疫', '前往西岐左村并投入井中', M.XIJI_LEFT, 20, 24, async (gg) => { await SE.runActions(gg, curePlagueActions()); });
      return [];
    } }]
  });

  SE.register({
    id: 'ch2_use_boat_oar_here', trigger: 'onUseKeyItem', itemId: ITEM.SHENMUJIANG, mapId: M.BOATMAN_HOUSE,
    actions: [{ dynamic: async (g) => {
      if (g.flags.ch2_boat_ready) { g.ui.toast('神木桨早已装上船啦！去与船家说话即可出海。'); return []; }
      return boatSailActions();
    } }]
  });
  SE.register({
    id: 'ch2_use_boat_oar_far', trigger: 'onUseKeyItem', itemId: ITEM.SHENMUJIANG, condition: (g) => +g.mapId !== M.BOATMAN_HOUSE,
    actions: [{ dynamic: async (g) => {
      if (g.flags.ch2_boat_ready) { g.ui.toast('神木桨已经装在船上了。'); return []; }
      await travelOrUseMenu('装船秘木 · 神木桨', '需将神木桨交给芙冰村船家（地图103）装船出海', '前往船家并装上神木桨', M.BOATMAN_HOUSE, 6, 11, async (gg) => { await SE.runActions(gg, boatSailActions()); });
      return [];
    } }]
  });

  SE.register({
    id: 'ch2_use_chain_far', trigger: 'onUseKeyItem', itemId: ITEM.CHAIN,
    actions: [{ custom: async (g) => {
      g.ui.toast('铁链属于第六殿鬼差：请前往地狱第六殿（地图36）寻找铁链或对话鬼差归还。', 3800);
    } }]
  });

  // 其余战斗用秘宝（112/114/115）在地图外使用时给出方向提示，不消耗
  for (const itId of [ITEM.DUNLONGCHUN, ITEM.KUNYAOSHENG, ITEM.ZUANXINDING]) {
    SE.register({
      id: 'ch2_key_battle_hint_' + itId, trigger: 'onUseKeyItem', itemId: itId,
      actions: [{ custom: async (g) => {
        const info = {
          112: '【遁龙椿】用于九龙岛四层（63）四恶人战中：在战斗菜单「道具」里祭出即可破邪阵（秘宝不消耗）。',
          114: '【捆妖绳】用于女儿国右牢（96）琵琶精战中：在战斗菜单「道具」里祭出捆住女妖（秘宝不消耗）。',
          115: '【钻心钉】用于佳梦关魔礼寿（97）与魔家三将（100）战中：战斗「道具」里祭出破魔阵（秘宝不消耗）。'
        }[itId];
        g.ui.toast(info, 4600);
      } }]
    });
  }

  // 西岐左村（111）古井互动点：放置 3D 金环与调查点，可与 onUseKeyItem(118) 双路径禳疫
  SE.register({
    id: 'ch2_well_scene_setup', trigger: 'onEnterMap', mapId: M.XIJI_LEFT,
    actions: [{ custom: async (g) => {
      if (g.storyInteractables && g.storyInteractables.some(s => s.id === 'xiji_well')) return;
      if (!g.world) return;
      const spot = SE._pickOpenTile(g, 20, 21, 2.0, 3.2);
      if (!spot) return;
      g._ch2WellPos = { tx: spot.tx, ty: spot.ty, x: spot.x, z: spot.z };
      const grp = new THREE.Group();
      grp.position.set(spot.x, 0.05, spot.z);
      const geo = new THREE.RingGeometry(0.65, 0.92, 36); geo.rotateX(-Math.PI / 2);
      const mat = new THREE.MeshBasicMaterial({ color: 0x7dffc0, transparent: true, opacity: 0.82, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
      grp.add(new THREE.Mesh(geo, mat));
      const inner = new THREE.Mesh(new THREE.CircleGeometry(0.6, 28), new THREE.MeshStandardMaterial({ color: 0x1d5d68, roughness: 0.25, metalness: 0.2 }));
      inner.rotation.x = -Math.PI / 2; inner.position.y = 0.03; grp.add(inner);
      g.scene.add(grp);
      SE._sceneObjects.push(grp);
      g.storyInteractables.push({
        id: 'xiji_well',
        get x() { return spot.x; }, get z() { return spot.z; },
        label: '西岐古井（投三皇丹药解瘟疫）',
        enabled: () => !g.flags.ch2_plague_cured,
        onInteract: () => {
          if ((g.inv[ITEM.DANYAO] || 0) <= 0 && !g.flags.ch2_plague_cured) { g.ui.toast('井水浑浊泛着瘟疫病气——需先寻得【三皇丹药】（去火云洞127找神农）再投入井中！', 3600); return; }
          SE.onUseKeyItem(ITEM.DANYAO, { game: g, context: 'wellInteract' });
        }
      });
    } }]
  });

  // 章后十殿集齐称号奖励（支线页自动发放一次）
  function checkTenKingsReward(g) {
    if (tenKingCount(g) >= 10 && !g.flags.ch2_ten_kings_rewarded) {
      g.flags.ch2_ten_kings_rewarded = 1;
      g.player.money = (g.player.money || 0) + 500;
      const q = g.player.qs || (g.player.qs = {});
      if (!q.titles) q.titles = [];
      if (!q.titles.includes('十殿明王')) q.titles.push('十殿明王');
      g.player.title = '十殿明王';
      g.ui.toast('【十殿磨炼全通关】十位阎罗全部折服！银两 +500 两，获称号「十殿明王」！', 5000);
      FS.Audio.sfx('victory');
      g.updateHUD(); g.saveNow();
    }
  }

  // 进入地图自动提示（仅提示一次、不强制战斗）
  SE.register({
    id: 'ch2_enter_dark_cave_hint', trigger: 'onEnterMap', mapId: M.DARK_CAVE, unlessFlag: 'ch2_cave_lit',
    actions: [{ custom: async (g) => {
      if ((g.inv[ITEM.YEMINGZHU] || 0) > 0) g.ui.toast('山洞内一片漆黑！打开右侧菜单 →「使用道具」使用【夜明珠】，即可照亮全洞！', 4800);
      else g.ui.toast('山洞漆黑如墨，无照明法宝寸步难行——先去清峰山道观（91）向清虚真君借【夜明珠】！', 4800);
    } }]
  });

  // ---------------- 导出第二章任务定义（供 quest.js 章节注册表消费） ----------------
  function computeCh2Stage(g) {
    if (g.flags.ch2_jiangziya_joined || g.flags.chapter2_complete) return 8; // 已完结优先判完结，兼容任意旧档标志组合
    if (!g.flags.chapter1_complete) return -1; // 未解锁
    if (!g.flags.ch2_started) return 0;
    if (!g.flags.ch2_lotus_reborn) return 1;
    if (!g.flags.ch2_yangjian_joined) return 2;
    if (!g.flags.boss_jiulong_defeated) return 3;
    if (!g.flags.boss_huahu_defeated) return 4;
    if (!g.flags.ch2_got_zuanxinding) return 5;
    if (!g.flags.boss_mojia_defeated) return 6;
    if (!g.flags.ch2_jiangziya_joined) return 7;
    return 8;
  }

  function buildCh2Info(g, q, stage, H) {
    const info = { stepIndex: stage, stepLabel: `2-${stage + 1} / 8`, title: '', objectiveShort: '', desc: '', targetMap: null, wx: null, wz: null, targetLabel: '', actionLabel: '', action: null, action2Label: '', action2: null };
    const npcPosInfo = (pred, targetMap, fbTx, fbTy, label) => {
      info.targetMap = targetMap; info.targetLabel = label;
      const n = H.findNpc(g, pred);
      if (n && targetMap === g.mapId) { info.wx = n.actor.group.position.x; info.wz = n.actor.group.position.z; }
      info.actionLabel = (g.mapId === targetMap ? '自动寻路前往' : '一键前往') + label;
      info.action = () => H.guideToNpc(g, pred, targetMap, fbTx, fbTy);
    };

    if (stage < 0 || stage > 7) {
      info.stepLabel = '第二章完';
      info.title = '群英结义 · 四人小队齐聚';
      info.desc = '哪吒（莲花化身）、小龙女、杨戬、姜子牙已齐聚队伍！可继续挑战十殿其余阎罗、搜刮隐藏点，或前往青龙关第二层（地图181）挑战章末彩蛋 Boss【闻太师】赢取【定风珠】。第三章预告：棋盘山妖木 · 梅山七怪 · 定风破关！';
      info.actionLabel = '前往挑战闻太师（彩蛋Boss）';
      info.action = () => H.guideToNpc(g, n => n.eventKey === 'wentai_bonus', M.QINGLONG_2, 13, 11);
      info.action2Label = '全图神行传送';
      info.action2 = () => g.ui.openTeleportMenu(g);
      info.targetLabel = '';
      return info;
    }

    info.action2Label = '全图神行传送';
    info.action2 = () => g.ui.openTeleportMenu(g);

    if (stage === 0) {
      info.title = '幽冥同行（太乙点化 · 小龙女相随）';
      info.objectiveShort = '2-1 东海龙宫找太乙真人，共赴幽冥炼心';
      info.desc = '东海风波虽平，太乙真人指点哪吒「火气太暴，需入地狱十殿磨炼心性，方可修成莲花化身、结交义士共扶苍生」。去东海龙宫（地图14）与殿内的太乙真人对话出发（小龙女同行）。';
      npcPosInfo(n => n.eventKey === 'taiyi_donghai', M.DONGHAI_PALACE, 13, 26, '太乙真人');
    } else if (stage === 1) {
      const cnt = hellMainCount(g);
      const nextK = getMainNextHell(g);
      if (nextK) {
        info.title = `十殿炼心 · 破三殿试炼（主殿 ${cnt}/3）`;
        info.objectiveShort = `2-2 十殿炼心：下一试炼「${nextK.title}」（已通主殿 ${cnt}/3）`;
        info.desc = `地狱十殿中主线需胜过三位主殿阎王：秦广王(31)、森罗王(35)、转轮王(43)。当前已过 ${cnt}/3，下一处目标：${nextK.title}（地图${nextK.mapId}）。其余 7 殿阎王可在各殿自由挑战（支线页记录 10 殿全通奖励）；地狱全图（30）有恢复瓦罐可回满全队 HP/MP！`;
        npcPosInfo(n => n.eventKey === 'king_' + nextK.key, nextK.mapId, nextK.pos[0], nextK.pos[1] + 2, nextK.name);
        info.actionLabel = `前往挑战${nextK.name}`;
        info.action2Label = '地狱全图补给/选殿';
        info.action2 = () => { g.teleportToMap(M.HELL_MAP, 53, 89, 6, true); g.ui.toast('已回到地狱全图（30），沿路金色恢复瓦罐可回满全队状态', 3600); };
      } else {
        info.title = '三殿尽破 · 转世点寻太乙';
        info.objectiveShort = '2-2 前往哪吒转世点（47）找太乙真人莲花转世';
        info.desc = '秦广王、森罗王与转轮王三殿试炼均已通过！从第十殿（43）北侧出口（坐标 12,1）可步行进入哪吒转世点（47），直接在此与太乙真人对话即可借莲花重塑肉身，习得「火尖枪·莲华破」并降临平安村！';
        npcPosInfo(n => n.eventKey === 'taiyi_47', M.REINCARNATE, 11, 4, '太乙真人');
        info.actionLabel = '前往转世点寻太乙';
      }
    } else if (stage === 2) {
      info.title = '玉泉访道 · 收服杨戬';
      info.objectiveShort = '2-3 玉泉山访道，邀杨戬加入队伍';
      if (g.inv[ITEM.YUPEI] > 0 || g.flags.ch2_got_yupei) {
        info.title = '持玉佩会杨戬（玉佩已到手）';
        info.desc = '已获得玉鼎真人的信物【玉佩】！前往森林神木第四层（59）与杨戬对话出示玉佩（也可在行囊直接使用玉佩），杨戬便会正式入队并带来幻术攻击法术！';
        npcPosInfo(n => n.eventKey === 'yangjian_shumu', M.SHENMU_FLOOR4, 15, 13, '杨戬');
      } else if (g.flags.ch2_yangjian_refused) {
        info.title = '返道观求玉佩信物';
        info.desc = '杨戬为人谨慎，不肯轻信口头之言。回玉泉山道观（57）向玉鼎真人说明来意，求取信物【玉佩】后再去森林神木见他。';
        npcPosInfo(n => n.eventKey === 'yuding_zhenren', M.YUQUAN_TEMPLE, 13, 19, '玉鼎真人');
      } else {
        info.desc = '莲花化身后太乙指点：西方被云雾环绕的玉泉山有猛将。先去平安村（48）补给，再往玉泉山（56）进道观（57）问玉鼎真人，或直上森林神木第四层（59）拜会杨戬。';
        npcPosInfo(n => n.eventKey === 'yangjian_shumu', M.SHENMU_FLOOR4, 15, 13, '杨戬');
        info.actionLabel = '先上神木拜会杨戬';
        info.action2Label = '先去道观问玉鼎真人';
        info.action2 = () => H.guideToNpc(g, n => n.eventKey === 'yuding_zhenren', M.YUQUAN_TEMPLE, 13, 19);
      }
    } else if (stage === 3) {
      info.title = '九龙岛 · 遁龙椿伏四恶';
      info.objectiveShort = '2-4 借遁龙椿，除九龙岛四恶人';
      if (!g.flags.ch2_got_dunlongchun && !(g.inv[ITEM.DUNLONGCHUN] > 0)) {
        info.desc = '杨戬建议先探九龙岛。但九龙镇村民正受四恶人欺压，九龙岛四层（63）的王魔、杨森、高友乾、李兴霸布有刀枪不入的邪阵——先上五龙山（64）道观（65）找文殊天尊借克星秘宝【遁龙椿】！';
        npcPosInfo(n => n.eventKey === 'wenshu_tianzun', M.WULONG_TEMPLE, 7, 14, '文殊天尊');
      } else {
        info.desc = '已取得秘宝【遁龙椿】（不消耗）！前往九龙岛迷宫地下四层（63）挑战四恶人（与王魔/杨森/高友乾/李兴霸任意一人交谈即触发群战）。开战后先在「道具」中使用【遁龙椿】破掉邪阵，再全力输出！';
        npcPosInfo(n => n.eventKey === 'jiulong_four', M.JIULONG_FLOOR4, 20, 19, '九龙四恶人');
      }
    } else if (stage === 4) {
      info.title = '后山降貂 · 异变陡生';
      info.objectiveShort = '2-5 探佳东镇后山洞，降伏花狐貂';
      info.desc = '四恶人伏诛、九龙镇桥路已通。向东前往佳东镇（74），进镇北后山洞迷宫（82）寻找村民谈之色变的吃人妖兽【花狐貂】。提醒：此战之后剧情将有重要同伴暂时离队，请做好心理准备！';
      npcPosInfo(n => n.eventKey === 'huahu_diao', M.JIADONG_CAVE, 25, 19, '花狐貂');
      info.action2Label = '佳东镇休整补给';
      info.action2 = () => g.teleportToMap(M.JIADONG_TOWN, 21, 33, 6, true);
    } else if (stage === 5) {
      info.title = '夜明珠探洞 · 女儿国破琵琶';
      info.objectiveShort = '2-6 寻捆妖绳破琵琶精，救黄天化得钻心钉';
      if (!g.flags.ch2_got_yemingzhu && !(g.inv[ITEM.YEMINGZHU] > 0)) {
        info.desc = '小龙女被魔家四将掳往佳梦关！眼下仅哪吒与杨戬二人同行。先去清峰山（90）清峰山道观（91）向清虚真君请教克制魔家四将之法，他会赠你照明洞窟的【夜明珠】。';
        npcPosInfo(n => n.eventKey === 'qingxu_zhenjun', M.QINGFENG_TEMPLE, 14, 19, '清虚真君');
      } else if (!(g.inv[ITEM.KUNYAOSHENG] > 0) && !g.flags.got_item_114) {
        info.desc = '清虚真君指点：魔家四将的克星钻心钉在徒儿黄天化身上，而黄天化正被女儿国琵琶精困住。琵琶精最怕的【捆妖绳】藏在女儿村北边漆黑山洞（92）的宝箱（51,14）中。进洞后使用【夜明珠】即可照亮并自动寻路至宝箱！';
        info.targetMap = M.DARK_CAVE; info.targetLabel = '捆妖绳宝箱';
        info.wx = 51.5 + (g.mapId === M.DARK_CAVE && g.world ? g.world.ox : 0); info.wz = 14.5 + (g.mapId === M.DARK_CAVE && g.world ? g.world.oz : 0);
        info.actionLabel = g.mapId === M.DARK_CAVE ? '寻路前往捆妖绳宝箱' : '前往漆黑山洞寻宝';
        info.action = () => H.guideToPoint(g, M.DARK_CAVE, 51, 14);
        info.action2Label = '使用夜明珠照明';
        info.action2 = () => SE.onUseKeyItem(ITEM.YEMINGZHU, { game: g });
      } else if (!g.flags.boss_pipa_defeated) {
        info.desc = '已获得克妖秘宝【捆妖绳】（不消耗）！前往女儿国右牢（96）与琵琶精交谈开战，开战后先在「道具」中祭出【捆妖绳】破她妖法，再将她击败！';
        npcPosInfo(n => n.eventKey === 'pipa_jing', M.NVER_RIGHT_CELL, 13, 18, '琵琶精');
      } else {
        info.desc = '琵琶精已被击败！与同一牢房中的【黄天化】对话，即可获赠魔家四将的克星秘宝【钻心钉】（秘宝不消耗）。';
        npcPosInfo(n => n.eventKey === 'huang_tianhua', M.NVER_RIGHT_CELL, 13, 18, '黄天化');
      }
    } else if (stage === 6) {
      info.title = '佳梦关 · 破魔家救龙女';
      info.objectiveShort = '2-7 破佳梦关魔家四将，救回小龙女';
      if (!g.flags.ch2_molishou_defeated) {
        info.desc = '携【钻心钉】杀上佳梦关！第一层（97）魔礼寿正把守关口，与其交战并在道具中使用【钻心钉】破魔盾，打通前往第二层的通道。';
        npcPosInfo(n => n.eventKey === 'mo_lishou', M.JIAMENG_1, 11, 19, '魔礼寿');
      } else if (!inParty(g, 'xiaolongnv')) {
        info.title = '佳梦关二层 · 营救小龙女';
        info.desc = '魔礼寿已败！进入佳梦关第二层（98），与被囚的【小龙女】对话，即可将她救回并让她带着原有等级装备正式归队！';
        npcPosInfo(n => n.eventKey === 'rescue_xiaolongnv', M.JIAMENG_2, 20, 16, '被囚小龙女');
        info.actionLabel = '寻路营救小龙女';
      } else {
        info.title = '决战四层 · 魔家三将';
        info.desc = `小龙女已归队（当前队伍 ${g.party.map(m => m.name).join('、')}）！登上佳梦关第四层（100）挑战魔礼海、魔礼青、魔礼红三将合击。开战后先用【钻心钉】破混元魔阵，小心魔礼青的黑风毒！`;
        npcPosInfo(n => n.eventKey === 'mojia_group', M.JIAMENG_4, 13, 16, '魔家三将');
      }
    } else if (stage === 7) {
      info.title = '雪莲解奇毒 · 西岐禳疫请姜尚';
      info.objectiveShort = '2-8 解杨戬毒、平西岐瘟疫、磻溪请姜子牙';
      if (!g.flags.ch2_yangjian_cured) {
        if (!(g.inv[ITEM.SHENMUJIANG] > 0) && !g.flags.ch2_boat_ready) {
          info.desc = '杨戬中魔礼青黑风毒，在野外人家（101）昏迷养伤（离队状态）！需去香榭居找百草仙子求【雪莲】，而渡船需【神木桨】。可寻芙冰村（102）右上角民房的百知仙（104）打听，或直接前往西岐左村（111）东北角发光点（25,9）拾取神木桨！';
          info.targetMap = M.XIJI_LEFT; info.targetLabel = '神木桨发光处(25,9)';
          info.actionLabel = '寻路拾取神木桨(25,9)';
          info.action = () => H.guideToPoint(g, M.XIJI_LEFT, 25, 9);
          info.action2Label = '问百知仙神木桨下落';
          info.action2 = () => H.guideToNpc(g, n => n.eventKey === 'baizhixian', M.BAIZHI_HOUSE, 5, 11);
        } else if (!g.flags.ch2_boat_ready) {
          info.desc = '神木桨已到手！前往芙冰村左上角民房（103）与船家对话（或在行囊使用神木桨），船家便会装上神木桨，开船送你去香榭居！';
          npcPosInfo(n => n.eventKey === 'fubing_boatman', M.BOATMAN_HOUSE, 6, 11, '船家');
        } else if (!g.flags.ch2_got_xuelian && !(g.inv[ITEM.XUELIAN] > 0)) {
          info.desc = '船已装好神木桨，你们顺利抵达香榭居（110）！去与湖心小筑中的【百草仙子】对话，领解黑风毒的仙药【天山雪莲】（一次性消耗品）。';
          npcPosInfo(n => n.eventKey === 'baicao_xianzi', M.XIANGXIE, 13, 19, '百草仙子');
        } else {
          info.desc = '雪莲到手！回野外人家（101）与昏迷的【杨戬】对话选择喂服雪莲（或在行囊直接使用雪莲），杨戬即刻康复归队并恢复全队状态！';
          npcPosInfo(n => n.eventKey === 'yangjian_sick', M.OUTDOOR_HOME, 8, 14, '病榻上的杨戬');
          info.action2Label = '直接给杨戬服雪莲';
          info.action2 = () => SE.onUseKeyItem(ITEM.XUELIAN, { game: g });
        }
      } else if (!g.flags.ch2_got_dan && !(g.inv[ITEM.DANYAO] > 0) && !g.flags.ch2_plague_cured) {
        info.desc = `杨戬已康复归队（当前队伍：${(g.party || []).map(m => m.name).join('、')}）！杨戬转述梦中师父指引：西岐城正流行瘟疫，需去火云洞（127）求神农三圣炼制的【丹药】。`;
        npcPosInfo(n => n.eventKey === 'shennong', M.HUOYUN_CAVE, 15, 18, '火云洞神农');
      } else if (!g.flags.ch2_plague_cured) {
        info.desc = '已获三皇丹药！前往西岐左村（111），找到村内发光的【西岐古井】（靠近按空格投入丹药），或在行囊直接使用【丹药】，即可消除全城瘟疫并得知姜太公的消息。';
        const wp = (g._ch2WellPos || { tx: 20, ty: 21 });
        info.targetMap = M.XIJI_LEFT; info.targetLabel = '西岐古井';
        info.actionLabel = '前往西岐古井投药';
        info.action = () => H.guideToPoint(g, M.XIJI_LEFT, wp.tx, wp.ty);
        info.action2Label = '直接服药禳疫';
        info.action2 = () => SE.onUseKeyItem(ITEM.DANYAO, { game: g });
      } else if (!g.flags.ch2_jichang_ready) {
        info.desc = '西岐瘟疫已消！太乙真人与西伯侯姬昌先后现身提点：欲求平定天下大劫，需请封神之人姜太公出山。前往西岐主城大殿一层（125，主城124内）与【西伯侯姬昌】（居中大席后的 npc016 长者）对话！';
        npcPosInfo(n => n.eventKey === 'jichang', M.XIJI_HALL1, 25, 21, '西伯侯姬昌');
      } else {
        info.title = '磻溪访贤 · 姬昌拉车请姜尚';
        info.desc = '姬昌已起卦得知贤者在磻溪，并愿与你一同前往！前往渭水之畔的磻溪（128）寻访垂钓的【姜子牙】（坐标 29,14 老者），见证「姬昌拉车八百步（八十步）」的千古典故，迎姜子牙正式入队！';
        npcPosInfo(n => n.eventKey === 'jiangziya_panxi', M.PANXI, 14, 24, '姜子牙');
      }
    }
    return info;
  }

  FS.Chapter2 = {
    MAP_IDS: M, ITEM_IDS: ITEM, TEN_KINGS, BOSSES: SE.bosses,
    MAIN_HELL_FLAGS, hellMainCount, tenKingCount, computeStage: computeCh2Stage,
    MAPPING_NOTES: [
      '杨戬 NPC 原 res=npc052（四方向立牌素材齐全），原模板误填 npc024(太乙) 已更正；姜子牙沿用 npc004。',
      '原版角色表 role01..04 恰为 哪吒/小龙女/杨戬/姜子牙（无雷震子）；skill 表 roleId 1/2/3 分别对应小龙女/杨戬/姜子牙法术，本章采用其招式名并按 MP 尺度缩放。',
      '原版 D.npcs 名称字段截断 8 字（如玉鼎真、第四层杨、地下四同名），故第二章全部通过 mapNpcDirectives 按原始 data.x/data.y 坐标绑定 eventKey，避免同名错配。',
      '秘宝链全部源自原版数据：玉佩111(玉鼎213)、遁龙椿112(文殊234, mibaoid112)、夜明珠113(清虚269)、捆妖绳114(地图92宝箱51,14, mibaoid114)、钻心钉115(黄天化290, mibaoid115)、神木桨116(地图111隐藏点25,9)、雪莲117(百草322, 用后消耗)、丹药118(神农332, 投井354, 用后消耗)。',
      '小龙女于 2-5 花狐貂战后被魔家四将掳走：g.removePartyMember 移出 party[] 并存入 partyReserve 快照随存档持久化；2-7 二层交谈 g.restorePartyMember 恢复原等级/经验/装备归队。杨戬于 2-7 战后中毒离队、2-8 服雪莲归队同理。'
    ],
    questDef: {
      id: 'ch2',
      title: '第二章 · 幽冥炼心 群英结义',
      totalSteps: 8,
      isUnlocked: g => !!g.flags.chapter1_complete,
      computeStage: computeCh2Stage,
      getInfo: buildCh2Info,
      sideSummary: (g) => {
        const chain = g.flags.ch2_chain_done ? '✅ 已完成' : (g.inv[ITEM.CHAIN] > 0 ? '🟡 铁链已寻得，去交还鬼差' : '未开始（地图36第六殿拾铁链交鬼差）');
        return {
          chainText: `鬼差的铁链：${chain}`,
          kingsText: `十殿磨炼：已折服阎罗 ${tenKingCount(g)}/10 位（主线只需过秦广王、森罗王、转轮王 3 殿；10 位全过奖银两500+称号「十殿明王」${g.flags.ch2_ten_kings_rewarded ? '，已领取' : ''}）。`
        };
      },
      onUpdate: (g) => checkTenKingsReward(g)
    }
  };

  // 任务队列供 quest.js 初始化时消费
  FS.QUEST_CHAPTER_DEFS = FS.QUEST_CHAPTER_DEFS || [];
  FS.QUEST_CHAPTER_DEFS.push(FS.Chapter2.questDef);
})();
