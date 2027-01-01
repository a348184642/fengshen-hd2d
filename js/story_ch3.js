/* 第三章：伐纣封神 · 朝歌终章（棋盘山桃柳 → 照妖镜七怪/美猴王 → 万沙招魂/太极补桥 → 定风珠破妖风/闻太师 → 八仙祝福/血葫芦/九龙罩 → 三妖妲己纣王与封神大结局）
 * 数据来源：原版 MainData SQLite（map / map_npc / map_object / map_box / battle / story / monster）
 * 全部通过 FS.StoryEvents 通用接口注册，不改写 FS.DATA。 */
(function () {
  'use strict';
  const FS = window.FS;
  const SE = FS.StoryEvents;
  if (!SE) { console.error('story_ch3.js 需在 story_events.js 之后加载'); return; }
  const D = FS.DATA;

  const M = {
    PANXI: 128,
    QIPAN_TEMPLE: 139,        // 棋盘山神庙：铁锤119发光点 (10,6)，左画像 (6,6)、右画像 (14,6) 取自 map_object
    MEISHAN_STREET: 140,      // 梅山镇主街：狗精伪装村民 (32,27)
    MEISHAN_HOUSE1: 141,      // 梅山镇左上角左边1民房：牛精 (5,4)
    MEISHAN_HOUSE2: 142,      // 梅山镇左上角右边2民房：羊精 (4,8)
    MEISHAN_INN: 143,         // 梅山镇客栈：猪精 (6,5)
    MEISHAN_CLINIC: 146,      // 梅山镇医馆：蛇精 (12,5)
    ZHONGNAN: 149,            // 终南山道观：云中子 (7,4) 赠照妖镜121
    MEISHAN_MT: 150,          // 梅山：蜈蚣精 (13,15)、猴精 (15,4)
    SHUILIAN_CAVE: 151,       // 水帘洞：猴精 (39,11)、孙悟空 (40,12)
    JIUDING_TEMPLE: 153,      // 九鼎山道观：度厄真人 (13,9) 借定风珠126
    WANSHA_TOWN: 155,         // 万沙镇：触发落魂劫魂剧情
    WANSHA_CLINIC: 160,       // 万沙镇医馆：道士 (3,6)、姜子牙法体 (3,7)
    KUNLUN_TEMPLE: 165,       // 昆仑山道观：元始天尊 (14,9)
    XUANDU_TEMPLE: 167,       // 玄都云道观：老子 (7,4) 赠太极图124
    LUOHUN_ALTAR: 169,        // 落魂台：断桥 (7,10)、草人 (7,7)（原版 map_object 草人坐标）
    HELE_VILLAGE: 170,        // 和乐村：原生三处隐藏发光点 (7,29)/(7,30)/(7,35)
    KONGTONG_TEMPLE: 179,     // 崆峒山道观：灵霄真人 (7,4) 赠信125
    QINGLONG_1: 180,          // 青龙关第一层：妖风屏障挡在通往二层 warp (30,8) 前
    QINGLONG_2: 181,          // 青龙关第二层：闻太师 (13,9)
    SWIRL_CAVE_1: 204,        // 旋涡海洞一层：原生真宝箱 (49,16) 藏血葫芦127
    ZHANXING_CAVE: 206,       // 践行洞窟：太乙真人 (23,15) 率八仙赐祝福
    CHAOGE_3F: 213,           // 朝歌底层大殿三层：妲己 (12,8)、稚鸡精 (11,7)、琵琶精 (13,7)
    ZHOUWANG_4F: 218,         // 朝歌中心大殿四层：纣王 (14,7)
    XUANYUAN_TOMB: 222,       // 轩辕坟密室：老巢妲己 (7,8)
    FLOATING_PALACE: 234,     // 浮游仙宫：玉鼎真人 (7,4) 赠九龙罩128
    WORLD_QIPAN: 239          // 世界地图1：桃精树柳立牌 (58,34)/(61,34)
  };

  const ITEM = {
    HERB: 93, SHEN: 95, LINGZHI: 96, VANILLA: 97, WUJI: 99,
    KUNYAO: 114,          // 捆妖绳（稚鸡精/琵琶精克星，不消耗）
    TIECHUI: 119,         // 铁锤（破神庙画像）
    DASHENBIAN: 120,      // 打神鞭（姜子牙随身法宝，桃柳克星）
    ZHAOYAOJING: 121,     // 照妖镜（梅山照妖）
    JINDOUYUN: 122,       // 筋斗云（美猴王赠，可快捷云游）
    CAOREN: 123,          // 稻草人（招魂消耗品）
    TAIJITU: 124,         // 太极图（补断桥消耗品）
    XIN: 125,             // 信（灵霄真人推荐信）
    DINGFENGZHU: 126,     // 定风珠（破青龙关妖风，借用可归还）
    XUEHULU: 127,         // 血葫芦（妲己克星，原宝箱在204 (49,16)）
    JIULONGZHAO: 128      // 九龙罩（困纣王神火罩，玉鼎赠）
  };

  const inParty = (g, id) => (g.party || []).some(m => m.id === id);
  const hasItem = (g, id) => (g.inv && (g.inv[id] || 0)) > 0;

  // 梅山六只伪装村民精怪（位置、怪物ID、变身旁白均对应原版 battle/map_npc/story）
  const SIX_DEMONS = [
    { key: 'niu', name: '牛精', mapId: M.MEISHAN_HOUSE1, pos: [5, 4], storyId: 602, line: '使用了照妖镜后，村民变成了牛精。', monsterId: 112, flag: 'ch3_demon_niu', hp: 300, atk: 31, def: 18, exp: 230, money: 160, poison: 0 },
    { key: 'gou', name: '狗精', mapId: M.MEISHAN_STREET, pos: [32, 27], storyId: 603, line: '使用了照妖镜后，村民变成了狗精。', monsterId: 109, flag: 'ch3_demon_gou', hp: 255, atk: 28, def: 14, exp: 200, money: 140, poison: 0.15 },
    { key: 'she', name: '蛇精', mapId: M.MEISHAN_CLINIC, pos: [12, 5], storyId: 604, line: '使用了照妖镜后，村民变成了蛇精。', monsterId: 111, flag: 'ch3_demon_she', hp: 265, atk: 29, def: 15, exp: 210, money: 150, poison: 0.3 },
    { key: 'zhu', name: '猪精', mapId: M.MEISHAN_INN, pos: [6, 5], storyId: 605, line: '使用了照妖镜后，村民变成了猪精。', monsterId: 110, flag: 'ch3_demon_zhu', hp: 275, atk: 29, def: 15, exp: 215, money: 150, poison: 0 },
    { key: 'yang', name: '羊精', mapId: M.MEISHAN_HOUSE2, pos: [4, 8], storyId: 606, line: '使用了照妖镜后，村民变成了羊精。', monsterId: 113, flag: 'ch3_demon_yang', hp: 260, atk: 28, def: 15, exp: 205, money: 145, poison: 0.15 },
    { key: 'wugong', name: '蜈蚣精', mapId: M.MEISHAN_MT, pos: [13, 15], storyId: 607, line: '使用了照妖镜后，村民变成了蜈蚣精。', monsterId: 114, flag: 'ch3_demon_wugong', hp: 295, atk: 31, def: 15, exp: 235, money: 165, poison: 0.35 }
  ];
  const sixDemonCount = g => SIX_DEMONS.filter(d => g.flags[d.flag]).length;

  function makeShield(itemId, itemName, opts) {
    opts = opts || {};
    return Object.assign({
      active: true, breakItemId: itemId, breakItemName: itemName,
      damageScale: opts.damageScale != null ? opts.damageScale : 0.08, lockMagic: opts.lockMagic !== false,
      tagLabel: opts.tagLabel || '妖法护体', scaleLabel: opts.scaleLabel || '秘宝未破减伤',
      breakBannerText: opts.breakBannerText || '秘 宝 破 邪',
      breakInfoText: opts.breakInfoText || '【{item}】宝光大放！{name}破除了敌人的护体妖光，伤害恢复全额！',
      breakToastText: opts.breakToastText || (itemName + '破防成功！秘宝未消耗！'),
      hintText: '敌人妖法护体，普通攻击和法术伤害极低！请在「道具」中使用秘宝【' + itemName + '】破防！'
    }, opts);
  }

  function regBoss(id, cfg) {
    cfg.id = id;
    cfg.bannerText = cfg.bannerText || cfg.name.split('').join(' ');
    cfg.cannotEscape = cfg.cannotEscape !== false;
    cfg.hideNpcOnWin = cfg.hideNpcOnWin !== false;
    if (!cfg.loseRespawn) cfg.loseRespawn = { map: M.WANSHA_TOWN, tx: 19, ty: 28, toast: '法力耗尽退回城镇休整（已完成的主线进度全部保留，可整备后再次挑战）' };
    SE.registerBoss(id, cfg);
    return cfg;
  }

  // ---------------- Boss 注册（怪物ID与立绘均 100% 来自原版 battle/monster 表） ----------------
  regBoss('ch3_tao_liu', {
    name: '桃精与柳鬼', sourceMonsterIds: [99, 100], bannerText: '棋 盘 树 妖',
    enemies: [
      { monsterId: 99, name: '桃精', hp: 460, atk: 32, def: 18, exp: 220, money: 170, isMainBoss: true },
      { monsterId: 100, name: '柳鬼', hp: 430, atk: 33, def: 17, exp: 220, money: 170, isMainBoss: true }
    ],
    exp: 480, money: 360,
    shield: makeShield(ITEM.DASHENBIAN, '打神鞭', {
      damageScale: 0.06, tagLabel: '树妖邪阵', scaleLabel: '邪阵减伤', breakBannerText: '打 神 鞭 伏 妖',
      breakInfoText: '【{item}】化作金色神鞭破空抽下！{name}一举打碎了桃柳妖的护身邪阵！',
      breakToastText: '打神鞭破阵！树妖邪法尽散（秘宝不消耗）！'
    }),
    loseRespawn: { map: M.QIPAN_TEMPLE, tx: 10, ty: 11 },
    introLines: [
      { speaker: '桃精', text: '什么人敢破我棋盘山的仙画阵法？乖乖化作肥料吧！' },
      { speaker: '柳鬼', text: '吼——食人精魄，滋补吾等道行！' }
    ],
    phase2Threshold: 0.45, phase2AtkBuff: 1.12,
    phase2Lines: [{ speaker: '柳鬼', text: '千枝万叶，缠住他们！' }]
  });

  for (const d of SIX_DEMONS) {
    regBoss('ch3_demon_' + d.key, {
      name: d.name, sourceMonsterId: d.monsterId,
      enemies: [{ monsterId: d.monsterId, name: d.name, hp: d.hp, atk: d.atk, def: d.def, exp: d.exp, money: d.money, poisonOnHitChance: d.poison, isMainBoss: true }],
      exp: d.exp, money: d.money,
      introLines: [{ speaker: d.name, text: d.name + '现出狰狞本相，张牙舞爪扑了上来！' }],
      phase2Threshold: 0.45, phase2AtkBuff: 1.1,
      phase2Lines: [{ speaker: d.name, text: '可恶的照妖镜……我要你好看！' }]
    });
  }

  regBoss('ch3_houjing', {
    name: '猴精', sourceMonsterId: 115, bannerText: '梅 山 猴 精',
    enemies: [{ monsterId: 115, name: '猴精', hp: 360, atk: 34, def: 15, exp: 280, money: 180, isMainBoss: true }],
    exp: 300, money: 200, shield: false,
    introLines: [
      { speaker: '猴精', text: '你们要干什么？哦——就是你拿了照妖镜害我六个兄弟现形？' },
      { speaker: '哪吒', text: '梅山七怪祸害百姓，今天连你一起收服！' }
    ],
    phase2Threshold: 0.5, phase2AtkBuff: 1.1,
    phase2Lines: [{ speaker: '猴精', text: '嘿嘿，手脚还挺利索！' }]
  });

  regBoss('ch3_wukong', {
    name: '美猴王', sourceMonsterId: 118, bannerText: '齐 天 美 猴 王',
    enemies: [{ monsterId: 118, name: '美猴王', hp: 1450, atk: 64, def: 32, exp: 750, money: 620, isMainBoss: true }],
    exp: 680, money: 560, shield: false,
    introLines: [
      { speaker: '旁白', text: '水帘洞瀑布银练飞泻，石座上的美猴王跃然而起，金箍棒直指洞前！' },
      { speaker: '美猴王', text: '何方小儿，竟敢打上门来？让俺老孙试试你们的斤两！' }
    ],
    phase2Threshold: 0.5, phase2AtkBuff: 1.12,
    phase2Lines: [{ speaker: '美猴王', text: '好本事！再吃俺老孙一棒！' }]
  });

  // 闻太师：统一第二章彩蛋与第三章正章 Boss（移除旧 ch2_wentai_talk 事件防一次对话触发两套战斗）
  const oldWentaiIdx = SE.events.findIndex(e => e.id === 'ch2_wentai_talk');
  if (oldWentaiIdx >= 0) SE.events.splice(oldWentaiIdx, 1);
  const wtCfg = SE.bosses['ch2_wentai_bonus'] || {};
  wtCfg.id = 'ch2_wentai_bonus'; wtCfg.name = '闻太师'; wtCfg.sourceMonsterId = 139;
  wtCfg.bannerText = '闻 太 师'; wtCfg.cannotEscape = true; wtCfg.hideNpcOnWin = true;
  wtCfg.enemies = [{ monsterId: 139, name: '闻太师', hp: 1950, atk: 78, def: 42, exp: 1200, money: 1100, poisonOnHitChance: 0.22, isMainBoss: true }];
  wtCfg.exp = 980; wtCfg.money = 980; wtCfg.shield = false;
  wtCfg.loseRespawn = { map: M.QINGLONG_1, tx: 20, ty: 30, toast: '败于闻太师手下，退回青龙关一层休整（可随时整备再来）' };
  wtCfg.introLines = [{ speaker: '闻太师', text: '你们要讨伐纣王，实在是太大胆了，看我闻太师怎么对付你们！' }];
  wtCfg.phase2Threshold = 0.5; wtCfg.phase2AtkBuff = 1.15;
  wtCfg.phase2Lines = [{ speaker: '闻太师', text: '哼，姜尚教的徒儿也不过如此！雌雄双锏，给我破！' }];

  regBoss('ch3_zhiji', {
    name: '稚鸡精', sourceMonsterId: 158, bannerText: '稚 鸡 精',
    enemies: [{ monsterId: 158, name: '稚鸡精', hp: 1850, atk: 74, def: 36, exp: 680, money: 580, poisonOnHitChance: 0.28, isMainBoss: true }],
    exp: 520, money: 450,
    shield: makeShield(ITEM.KUNYAO, '捆妖绳', {
      damageScale: 0.08, tagLabel: '狐妖护光', scaleLabel: '妖光减伤', breakBannerText: '捆 妖 破 邪',
      breakInfoText: '【{item}】嗖然飞出化作金索，将稚鸡精死死缚住！{name}破了她的妖光！',
      breakToastText: '捆妖绳缚住稚鸡精！邪光告破（秘宝不消耗）！',
      hintText: '稚鸡精妖光护体！使用【捆妖绳】（第二章漆黑山洞宝箱秘宝）将她捆住再攻击！'
    }),
    loseRespawn: { map: M.ZHANXING_CAVE, tx: 9, ty: 40 },
    introLines: [{ speaker: '稚鸡精', text: '姐姐说你们是坏人……小女子可不会让你伤到我呢！咯咯咯！' }],
    phase2Threshold: 0.5, phase2AtkBuff: 1.12,
    phase2Lines: [{ speaker: '稚鸡精', text: '你们竟敢伤我，我要你们偿命！' }]
  });

  regBoss('ch3_pipa_chaoge', {
    name: '琵琶精', sourceMonsterId: 80, bannerText: '琵 琶 精',
    enemies: [{ monsterId: 80, name: '琵琶精', hp: 1320, atk: 76, def: 34, exp: 680, money: 580, poisonOnHitChance: 0.25, isMainBoss: true }],
    exp: 520, money: 450,
    shield: makeShield(ITEM.KUNYAO, '捆妖绳', {
      damageScale: 0.08, tagLabel: '琵琶魔音', scaleLabel: '魔音减伤', breakBannerText: '捆 妖 破 邪',
      breakInfoText: '【{item}】破空而至捆住妖女！{name}斩断了琵琶精的魔音护壁！',
      breakToastText: '捆妖绳再立奇功！琵琶精魔音护壁尽破（秘宝不消耗）！',
      hintText: '琵琶精的克星同样是【捆妖绳】！在「道具」中使用捆妖绳破防！'
    }),
    loseRespawn: { map: M.ZHANXING_CAVE, tx: 9, ty: 40 },
    introLines: [{ speaker: '琵琶精', text: '伤我二姐还想走？看我把你们全部斩碎！' }],
    phase2Threshold: 0.5, phase2AtkBuff: 1.12,
    phase2Lines: [{ speaker: '琵琶精', text: '弦断身死，我也不放过你们！' }]
  });

  regBoss('ch3_daji', {
    name: '妲己（九尾狐妖）', sourceMonsterId: 161, bannerText: '狐 妖 妲 己',
    enemies: [{ monsterId: 161, name: '妲己', hp: 2950, atk: 88, def: 44, exp: 1100, money: 1000, poisonOnHitChance: 0.30, isMainBoss: true }],
    exp: 900, money: 900,
    shield: makeShield(ITEM.XUEHULU, '血葫芦', {
      damageScale: 0.07, tagLabel: '九尾狐火', scaleLabel: '狐火减伤', breakBannerText: '血 葫 收 妖',
      breakInfoText: '【{item}】瓶塞开启，玄冥血焰冲天而起直克狐妖本源！{name}以血葫芦破除了妲己的九尾妖火！',
      breakToastText: '血葫芦镇住九尾狐火！妲己妖力尽散（秘宝不消耗）！',
      hintText: '妲己的九尾狐火刀枪难侵！唯有旋涡海洞寻得的【血葫芦】能克她（在「道具」中使用血葫芦）！'
    }),
    loseRespawn: { map: M.ZHANXING_CAVE, tx: 9, ty: 40 },
    introLines: [
      { speaker: '妲己', text: '你们欺人太甚，我跟你们拼了！' },
      { speaker: '妲己', text: '哼，看在我姐妹们惨死的份上，把你们挫骨扬灰！' }
    ],
    phase2Threshold: 0.5, phase2AtkBuff: 1.15,
    phase2Lines: [{ speaker: '旁白', text: '妲己身后九条狐尾尽数舒展，滔天狐火席卷密室！' }]
  });

  regBoss('ch3_zhouwang', {
    name: '纣王（暴君）', sourceMonsterId: 171, bannerText: '暴 君 纣 王',
    enemies: [{ monsterId: 171, name: '纣王', hp: 4600, atk: 104, def: 52, exp: 1800, money: 2000, poisonOnHitChance: 0.25, isMainBoss: true }],
    exp: 1500, money: 1800,
    shield: makeShield(ITEM.JIULONGZHAO, '九龙罩', {
      damageScale: 0.08, tagLabel: '真龙气运', scaleLabel: '龙气护体', breakBannerText: '九 龙 神 火',
      breakInfoText: '你对纣王使用了九龙神火罩，纣王暂时被困在神火内！九条火龙缠住暴君，护体龙气烟消云散！',
      breakToastText: '九龙神火罩困住纣王！趁现在全力讨伐！',
      hintText: '纣王有真龙气运护体，寻常兵刃难伤！在「道具」中祭出玉鼎真人所赠【九龙罩】将他困入神火！'
    }),
    loseRespawn: { map: M.ZHANXING_CAVE, tx: 9, ty: 40 },
    introLines: [
      { speaker: '纣王', text: '天地玄黄，唯我独尊，顺我者昌，逆我者亡！' },
      { speaker: '纣王', text: '呸！几个叛臣暴民，便想杀朕灭商，来啊！' }
    ],
    phase2Threshold: 0.5, phase2AtkBuff: 1.15,
    phase2Lines: [{ speaker: '纣王', text: '朕是大商天子！天命在我，谁敢动朕！' }]
  });

  // ---------------- NPC eventKey 绑定与显隐规则（全部按原版 D.npcs 精确坐标匹配；单条显隐规则防覆盖） ----------------
  function bindStatic(mapId, pos, eventKey, hideDef) {
    SE.registerNpcDirective({ mapId, npcPos: pos, setEventKey: eventKey });
    if (hideDef) SE.registerNpcDirective(Object.assign({ mapId, npcPos: pos }, hideDef));
  }
  function hideStatic(mapId, pos) { SE.registerNpcDirective({ mapId, npcPos: pos, hideAlways: true }); }

  bindStatic(M.WORLD_QIPAN, [58, 34], 'qipan_trees', { hideIfFlag: 'ch3_trees_defeated' });
  bindStatic(M.WORLD_QIPAN, [61, 34], 'qipan_trees', { hideIfFlag: 'ch3_trees_defeated' });
  SE.registerNpcDirective({ mapId: M.WORLD_QIPAN, eventKey: 'qipan_trees', hideIfFlag: 'ch3_trees_defeated' });

  bindStatic(M.ZHONGNAN, [7, 4], 'yunzhongzi_ch3');
  for (const d of SIX_DEMONS) bindStatic(d.mapId, d.pos, 'demon_' + d.key, { hideIfFlag: d.flag });

  bindStatic(M.MEISHAN_MT, [15, 4], 'houjing_ch3', { hideIfFlag: 'ch3_houjing_fled' });
  bindStatic(M.SHUILIAN_CAVE, [40, 12], 'wukong_main');
  bindStatic(M.SHUILIAN_CAVE, [39, 11], 'wukong_pet_monkey', { hideIfFlag: 'ch3_wukong_done' });
  hideStatic(M.SHUILIAN_CAVE, [40, 14]);

  bindStatic(M.WANSHA_CLINIC, [3, 6], 'wansha_daoist');
  bindStatic(M.WANSHA_CLINIC, [3, 7], 'jiang_body_clinic', { hideUnlessFlag: 'ch3_show_jiang_body' });

  bindStatic(M.KUNLUN_TEMPLE, [14, 9], 'yuanshi_ch3');
  bindStatic(M.XUANDU_TEMPLE, [7, 4], 'laozi_ch3');
  bindStatic(M.KONGTONG_TEMPLE, [7, 4], 'lingxiao_ch3');
  bindStatic(M.JIUDING_TEMPLE, [13, 9], 'due_c3');

  bindStatic(M.ZHANXING_CAVE, [23, 15], 'taiyi_blessing');
  bindStatic(M.FLOATING_PALACE, [7, 4], 'yuding_jiulong');

  hideStatic(M.CHAOGE_3F, [12, 7]);
  hideStatic(M.CHAOGE_3F, [12, 9]);
  hideStatic(M.CHAOGE_3F, [11, 10]);
  hideStatic(M.CHAOGE_3F, [13, 10]);
  bindStatic(M.CHAOGE_3F, [12, 8], 'chaoge_daji', { hideIfFlag: 'ch3_pipa2_defeated' });
  bindStatic(M.CHAOGE_3F, [11, 7], 'chaoge_zhiji', { hideIfFlag: 'ch3_zhiji_defeated' });
  bindStatic(M.CHAOGE_3F, [13, 7], 'chaoge_pipa', { hideUnlessFlag: 'ch3_pipa2_appear' });

  bindStatic(M.XUANYUAN_TOMB, [7, 8], 'daji_xuanyuan', { hideIfFlag: 'ch3_daji_defeated' });
  bindStatic(M.ZHOUWANG_4F, [14, 7], 'zhouwang', { hideIfFlag: 'ch3_zhouwang_defeated' });

  // ---------------- 通用辅助与纯动作实现（不经过 _enqueue，避免嵌套队列死锁） ----------------
  const C3 = {
    MAP_IDS: M, ITEM_IDS: ITEM, SIX_DEMONS, sixDemonCount,
    MAPPING_NOTES: [
      '铁锤119在地图139棋盘山神庙隐藏发光点(10,6)（is_box=0），两侧画像取自 map_object (6,6)/(14,6)（switch_off=397）；打破两画像开启破阵剧情 story396/397。',
      '打神鞭120在商店/宝箱表中均无掉落，原版 story601 姜子牙台词明言「我带上我的法宝打神鞭即刻便出发」，即姜子牙随身法宝；进入第三章出发棋盘山或抵达神庙时自动亮宝发放（背包已有则不重复）。',
      '梅山七怪：六只伪装村民按 map_npc switch_off 精确对应 story602–607 与怪物ID 牛精112(141,5,4)、狗精109(140,32,27)、蛇精111(146,12,5)、猪精110(143,6,5)、羊精113(142,4,8)、蜈蚣精114(150,13,15)，需先向云中子借照妖镜121使现形再战斗（场景照妖显形，非战斗内破盾）。',
      '第七怪猴精 monsterId=115 原版 HP99999/DEF9999 打不死的追逃设计：改为可战胜后主动逃往水帘洞请美猴王（旗标控制立牌迁移到地图151），美猴王 battle#146 怪物118 战后按 story425 赠筋斗云122。',
      '万沙镇落魂剧情还原 story437–442/448/550/552/570：姜太公真实 removePartyMember 离队躺医馆(160,3,7)；太极图124来自玄都云老子 story453（补断桥消耗），草人123在落魂台169原版草人坐标(7,7)拾取，回医馆招魂消耗草人并 restorePartyMember 归队。所有阶段用永不清零的里程碑旗标判定防回退。',
      '定风珠借还链：灵霄真人 story465 给信125 → 度厄真人 story466 借定风珠126（消耗信125）→ 青龙关一层妖风屏障使用 story553 破风（不消耗定风珠）→ 支线可回度厄处归还定风珠致敬 story614「算你们有信用」换银两与灵药。若第二章彩蛋已获定风珠或已胜闻太师，主线自动识别不卡关。',
      '闻太师统一事件：移除第二章重复 ch2_wentai_talk 仅保留单一 exclusive 事件，胜利同时写 ch2_wentai_defeated 与 ch3_wentai_defeated；第二章已提前击败闻太师的玩家到第三章自动满足 3-9。',
      '朝歌终章完全对齐原版 battle 表 mibaoid：B#123 稚鸡精(158) mibaoid=114 捆妖绳、B#124 琵琶精(80) mibaoid=114 捆妖绳（对应 story499「稚鸡精和琵琶精的克星都是一样的」）、B#125 妲己(161) mibaoid=127 血葫芦（原宝箱在旋涡海洞一层204 (49,16) 真宝箱）、纣王(171) B#144 + story514 玉鼎赠九龙罩128 + story608「纣王暂时被困在神火内」。结局引用 story579/585–595 告别台词并弹出专属通关结算卡。'
    ],
    _propGroups: [],
    _sceneSig: '',
    _interactBusy: false,
    _soulCineRunning: false
  };

  function pureRun(g, actions, ctx) {
    return SE.runActions(g, actions || [], Object.assign({ game: g }, ctx || {}));
  }

  function nearestWalkTile(g, tx, ty) {
    const w = g.world;
    if (!w) return { tx, ty };
    if (w.walk[ty * w.w + tx]) return { tx, ty };
    for (let r = 1; r <= 10; r++) {
      let best = null, bd = 1e9;
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
        const nx = tx + dx, ny = ty + dy;
        if (nx < 1 || ny < 1 || nx >= w.w - 1 || ny >= w.h - 1 || !w.walk[ny * w.w + nx]) continue;
        const d = Math.hypot(nx - tx, ny - ty);
        if (d < bd) { bd = d; best = { tx: nx, ty: ny }; }
      }
      if (best) return best;
    }
    const p = g.findNearestWalkable(w, tx, ty);
    return { tx: p[0], ty: p[1] };
  }

  function tileWorld(g, tx, ty) { return { x: tx + 0.5 + g.world.ox, z: ty + 0.5 + g.world.oz }; }
  function goNpc(g, H, pred, mapId, fbTx, fbTy, label) { H.guideToNpc(g, pred, mapId, fbTx, fbTy, label); }
  function goPoint(g, H, mapId, tx, ty) { H.guideToPoint(g, mapId, tx, ty); }

  function beaconOnNpc(g, info, pred, mapId, tx, ty) {
    info.targetMap = mapId;
    if (g.mapId === mapId && g.world) {
      const n = (g.npcs || []).find(nn => nn && !nn.storyHidden && nn.actor && (typeof pred === 'function' ? pred(nn) : nn.eventKey === pred));
      if (n) { info.wx = n.actor.group.position.x; info.wz = n.actor.group.position.z; return; }
      const p = tileWorld(g, tx, ty); info.wx = p.x; info.wz = p.z;
    }
  }

  // 棋盘山铁锤砸画像
  function hammerPaintingActions(g, side) {
    const flag = side === 'left' ? 'ch3_paint_l' : 'ch3_paint_r';
    const label = side === 'left' ? '左侧画像' : '右侧画像';
    if (g.flags[flag]) return [{ showDialog: [{ speaker: '旁白', text: label + '已被铁锤砸碎，只剩满地木屑了。' }] }];
    const otherBroken = side === 'left' ? g.flags.ch3_paint_r : g.flags.ch3_paint_l;
    const acts = [{
      custom: gg => {
        gg.flags[flag] = 1;
        if (otherBroken) gg.flags.ch3_array_broken = 1;
        if (gg.heroActor) FS.UI.spawnBurst(gg.scene, gg.heroActor.group.position.clone().add(new THREE.Vector3(side === 'left' ? -1 : 1, 0.8, -1)), 0xffcf6b);
        gg.post.params.shake = 0.35;
      }
    }];
    if (otherBroken) {
      acts.push({ setFlag: { ch3_array_broken: 1, ch3_started: 1 } });
      acts.push({ showDialog: [
        { speaker: '旁白', text: label + '「哗啦」一声碎裂！神像后的邪阵符文寸寸崩裂。' },
        { speaker: '姜子牙', text: '据说打破香炉两旁的画就能破除阵法！现在应该可以过去了！' }
      ] });
    } else {
      acts.push({ showDialog: [
        { speaker: '旁白', text: '你抡起【铁锤】狠狠砸向' + label + '，画框应声碎裂！（还剩另一侧画像未破）' },
        { speaker: '哪吒', text: '据说打破香炉两旁的画就能破除阵法！还有一幅！' }
      ] });
    }
    acts.push({ custom: gg => C3.refreshSceneNow(gg) });
    return acts;
  }

  function interactPainting(g, side) {
    if (g.flags[side === 'left' ? 'ch3_paint_l' : 'ch3_paint_r']) { g.ui.toast('这幅画像已经砸碎了'); return Promise.resolve(); }
    if (!hasItem(g, ITEM.TIECHUI)) {
      return pureRun(g, [{ showDialog: [{ speaker: '旁白', text: '画像被桃柳妖气浸透，徒手撕不动！去大殿深处的发光处（10,6）找一把【铁锤】来砸开它。' }] }]);
    }
    if (C3._interactBusy) return Promise.resolve();
    C3._interactBusy = true;
    return pureRun(g, hammerPaintingActions(g, side)).then(() => { C3._interactBusy = false; }, () => { C3._interactBusy = false; });
  }

  // 照妖镜照妖
  function startDemonReveal(g, d) {
    if (g.flags[d.flag]) return Promise.resolve();
    if (!hasItem(g, ITEM.ZHAOYAOJING)) {
      return pureRun(g, [{ showDialog: [{ speaker: '旁白', text: '这名村民神色举止透着说不出的诡异，但没有法器照妖不便动手。听说终南山道观的【云中子】有一面能照出妖怪原形的【照妖镜】！' }] }]);
    }
    return pureRun(g, [
      { showDialog: [{ speaker: '旁白', text: d.line }, { speaker: '哪吒', text: '果然是妖孽！大家小心，拿下它！' }] },
      { startBossBattle: 'ch3_demon_' + d.key, winActions: [
        { setFlag: { [d.flag]: 1 } },
        { dynamic: gg => {
          const n = sixDemonCount(gg);
          const left = SIX_DEMONS.filter(x => !gg.flags[x.flag]);
          const lines = [{ speaker: '旁白', text: d.name + '被四人联手打回原形，化作一缕黑烟消散！' }];
          if (!left.length) lines.push({ speaker: '姜子牙', text: '梅山镇上的六只变化怪至此尽数伏诛（6/6）！只剩第七怪【猴精】还在东边梅山（150）山道上负隅顽抗，追上去！' });
          else lines.push({ speaker: '小龙女', text: '梅山七怪已除 ' + n + '/6，还剩【' + left.map(x => x.name).join('、') + '】混在镇上村民之中，继续用照妖镜照吧！' });
          return [{ showDialog: lines }];
        } }
      ] }
    ]);
  }

  function useZhaoyaoMenu(g) {
    if (sixDemonCount(g) >= 6) {
      return pureRun(g, [{ showDialog: [{ speaker: '照妖镜', text: '宝镜澄澈如雪，梅山镇诸妖皆已现形伏法（剩余猴精已在七怪追查中处理或正在前往水帘洞）' }] }]);
    }
    const onMapDemons = SIX_DEMONS.filter(d => d.mapId === g.mapId && !g.flags[d.flag]);
    if (onMapDemons.length) {
      return FS.UI.openMenu({
        title: '使用秘宝 · 照妖镜', hint: '当前地图尚有未现原形的可疑村民，选择要照的对象',
        cancellable: true, cancelValue: null,
        items: onMapDemons.map(d => ({ label: '照出' + d.name + '（村民位置 ' + d.pos[0] + ',' + d.pos[1] + '）', value: d.key, desc: '立即举镜照射，妖怪现形后进入战斗（照妖镜不消耗）' }))
          .concat([{ label: '暂时不使用', value: null }])
      }).then(pick => {
        const d = onMapDemons.find(x => x.key === pick);
        return d ? startDemonReveal(g, d) : Promise.resolve();
      });
    }
    const remain = SIX_DEMONS.filter(d => !g.flags[d.flag]);
    return FS.UI.openMenu({
      title: '使用秘宝 · 照妖镜', hint: '当前地图没有未收服的变化怪，可前往下一个目标村民处',
      cancellable: true, cancelValue: null,
      items: [
        { label: '前往下一只伪装村民（' + remain[0].name + '）并自动寻路', value: 'go', desc: '传送至地图 ' + remain[0].mapId + ' 附近并走向村民' },
        { label: '暂时不用', value: null }
      ]
    }).then(v => { if (v === 'go') C3._pendingDemonGuide = remain[0].key; });
  }

  // 筋斗云 122 快捷云游
  const CLOUD_SPOTS = [
    { label: '万沙镇（155 · 落魂招魂处）', map: 155, tx: 19, ty: 28 },
    { label: '落魂台（169 · 断桥处）', map: 169, tx: 7, ty: 13 },
    { label: '梅山镇大街（140）', map: 140, tx: 20, ty: 28 },
    { label: '青龙关一层（180 · 妖风处）', map: 180, tx: 22, ty: 31 },
    { label: '终南山道观（149 · 云中子）', map: 149, tx: 8, ty: 8 },
    { label: '践行洞窟（206 · 群仙祝福）', map: 206, tx: 12, ty: 36 },
    { label: '朝歌城外（207 · 帝都入口）', map: 207, tx: 16, ty: 56 },
    { label: '磻溪（128 · 姜太公垂钓处）', map: 128, tx: 27, ty: 20 }
  ];
  function useJindouyunMenu(g) {
    return FS.UI.openMenu({
      title: '筋斗云 · 瞬息万里', hint: '美猴王相赠的祥云已认主，选一个去处驾云直达',
      cancellable: true, cancelValue: null,
      items: CLOUD_SPOTS.map(s => ({ label: s.label, value: s, desc: '驾筋斗云立即前往（不消耗筋斗云）' })).concat([{ label: '按兵不动', value: null }])
    }).then(pick => {
      if (!pick) return false;
      return pureRun(g, [
        { teleport: { map: pick.map, tx: pick.tx, ty: pick.ty } },
        { custom: gg => { if (gg.ui.bannerText) gg.ui.bannerText('筋 斗 云', 1800); FS.Audio.sfx('magic'); } }
      ]).then(() => true);
    });
  }

  // 万沙劫魂剧情（幂等，支持 onEnterMap 自动与按钮手动两种触发）
  function triggerWanshaSoulCinematic(g) {
    if (g.flags.ch3_jiang_lost_soul || C3._soulCineRunning) return Promise.resolve(false);
    C3._soulCineRunning = true;
    const acts = [
      { showDialog: [
        { speaker: '神秘传话人', text: '是姜子牙吗？闻太师想与你共商大事，请跟我来。' },
        { speaker: '姜子牙', text: '你们在这等我。' },
        { speaker: '哪吒', text: '等等，这风来得邪门……好诡异的黑云！' },
        { speaker: '旁白', text: '黑云翻涌如墨，一阵刺耳的咒音过后，远处传来姜子牙一声闷哼：「啊！……」' },
        { speaker: '旁白', text: '乌云来得快去得也快。可黑云散尽时，姜太公已双目紧闭、魂魄离体……你们含泪将他的法体抬进了万沙镇医馆。' }
      ] },
      { removeMember: { id: 'jiangziya', silent: false, reason: '万沙镇落魂邪术失魂' } },
      { setFlag: { ch3_jiang_lost_soul: 1, ch3_show_jiang_body: 1, ch3_started: 1 } },
      { teleport: { map: M.WANSHA_CLINIC, tx: 5, ty: 10 } },
      { custom: gg => { SE.applyMapNpcDirectives(gg, M.WANSHA_CLINIC); C3.refreshSceneNow(gg); gg.saveNow && gg.saveNow(); } },
      { showDialog: [
        { speaker: '医馆道士', text: '这位仙长是被摄了生魂……性命无碍但迟迟醒不来。姜太公的魂召不回来真是奇怪，可能跟北面的落魂台有关系！' },
        { speaker: '医馆道士', text: '你们不妨去姜太公家乡西南方的昆仑山找他师父元始天尊打探一番！' },
        { speaker: '哪吒', text: '姜太公你坚持住！我们就算上天入地，也一定把你的魂找回来！' }
      ] }
    ];
    return pureRun(g, acts).then(v => { C3._soulCineRunning = false; return v; }, err => { C3._soulCineRunning = false; throw err; });
  }

  // 太极图补断桥与取草人
  function bridgeSpot(g) {
    const t = C3._bridgeTile || { tx: 7, ty: 10 };
    return { tx: t.tx, ty: t.ty, x: t.tx + 0.5 + g.world.ox, z: t.ty + 0.5 + g.world.oz };
  }
  function grassSpot(g) {
    const t = C3._grassTile || { tx: 7, ty: 7 };
    return { tx: t.tx, ty: t.ty, x: t.tx + 0.5 + g.world.ox, z: t.ty + 0.5 + g.world.oz };
  }
  function fixBridgeFlow(g) {
    if (g.flags.ch3_bridge_fixed) {
      return pureRun(g, [{ showDialog: [{ speaker: '旁白', text: '太极图化作的仙桥已稳稳横跨断桥，桥面流光溢彩可安心通行。' }] }]);
    }
    if (!hasItem(g, ITEM.TAIJITU)) {
      return pureRun(g, [{ showDialog: [{ speaker: '旁白', text: '前方木桥拦腰断成两截，深不见底的沟壑挡住去路。需向玄都云道观的【老子】求得【太极图】方能补好此桥！' }] }]);
    }
    return pureRun(g, [
      { showDialog: [{ speaker: '旁白', text: '太极图在断桥上方徐徐展开，阴阳二气化作金光桥梁——太极图融入桥身完成修补。' }] },
      { consumeItem: { id: ITEM.TAIJITU, num: 1 } },
      { setFlag: { ch3_bridge_fixed: 1 } },
      { custom: gg => {
        const spot = bridgeSpot(gg);
        FS.UI.spawnBurst(gg.scene, new THREE.Vector3(spot.x, 0.5, spot.z), 0xffe28a);
        FS.UI.rings2d.push({ wx: spot.x, wy: 0.3, wz: spot.z, r0: 10, r1: 150, color: '#ffe28a', age: 0, life: 1.1, lw: 5 });
        C3.refreshSceneNow(gg);
      } },
      { showDialog: [{ speaker: '旁白', text: '使用太极图后断桥已经被修复了。' }] }
    ]);
  }
  function takeGrassManFlow(g) {
    if (g.flags.ch3_got_caoren) return Promise.resolve();
    if (!g.flags.ch3_bridge_fixed) {
      return pureRun(g, [{ showDialog: [{ speaker: '旁白', text: '隔着断桥能看见台上供着一个扎好的草人——必须先修补断桥才能过去取下它（可用【太极图】）！' }] }]);
    }
    const spot = grassSpot(g);
    return pureRun(g, [
      { giveItem: { id: ITEM.CAOREN, num: 1, unique: true, label: '稻草人（摄魂媒介）' } },
      { setFlag: { ch3_got_caoren: 1 } },
      { custom: gg => { FS.UI.spawnBurst(gg.scene, new THREE.Vector3(spot.x, 0.8, spot.z), 0xffd24a); C3.refreshSceneNow(gg); } },
      { showDialog: [
        { speaker: '旁白', text: '你在这调查发现了草人！' },
        { speaker: '小龙女', text: '草人心口写着姜太公的八字……这就是摄走他魂魄的邪物！哪吒哥哥，快把草人带回万沙镇医馆招魂吧！' }
      ] }
    ]);
  }

  // 稻草人招魂复活
  function reviveJiangFlow(g) {
    if (g.flags.ch3_jiang_revived && inParty(g, 'jiangziya')) {
      return pureRun(g, [{ showDialog: [{ speaker: '姜子牙', text: '老夫已复原如初，不用再担心啦。接下来该去青龙关破风、讨伐朝歌了！' }] }]);
    }
    if (!hasItem(g, ITEM.CAOREN)) {
      return pureRun(g, [{ showDialog: [{ speaker: '医馆道士', text: '姜太公的魂还被拘在落魂台的草人里！快去北面落魂台调查草人，拿到【稻草人】后再来招魂。' }] }]);
    }
    return pureRun(g, [
      { showDialog: [{ speaker: '旁白', text: '哪吒将稻草人置于姜子牙法体眉心之前，咬破指尖以灵力念动太乙所传招魂真言——' }] },
      { consumeItem: { id: ITEM.CAOREN, num: 1 } },
      { setFlag: { ch3_jiang_revived: 1, ch3_show_jiang_body: 0 } },
      { custom: gg => {
        if (!inParty(gg, 'jiangziya')) gg.restorePartyMember('jiangziya');
        if (gg.refreshLevelStats) gg.refreshLevelStats();
        SE.applyMapNpcDirectives(gg, gg.mapId);
        C3.refreshSceneNow(gg);
      } },
      { showDialog: [{ speaker: '旁白', text: '哪吒对姜太公使用草人后招回了姜太公的魂魄，姜太公复活了！' }] },
      { restoreParty: true },
      { showDialog: [
        { speaker: '姜子牙', text: '多谢诸位舍命相救……那草人与落魂台的妖法果然歹毒！' },
        { speaker: '姜子牙', text: '通往朝歌的必经关隘是青龙关，那里妖风骇人难行。想定住那妖风，需去崆峒山找灵霄真人帮忙借【定风珠】！' }
      ] }
    ]);
  }

  // 定风珠破青龙妖风
  function windSpot(g) {
    const t = C3._windTile || { tx: 30, ty: 11 };
    return { tx: t.tx, ty: t.ty, x: t.tx + 0.5 + g.world.ox, z: t.ty + 0.5 + g.world.oz };
  }
  function calmWindFlow(g) {
    if (g.flags.ch3_wind_calmed) {
      return pureRun(g, [{ showDialog: [{ speaker: '旁白', text: '定风珠宝珠温润，青龙关的妖风早已被定住，楼道畅行无阻。' }] }]);
    }
    if (!hasItem(g, ITEM.DINGFENGZHU)) {
      return pureRun(g, [{ showDialog: [{ speaker: '旁白', text: '狂风如刀扑面而来，根本无法前行！需先向九鼎山道观度厄真人借【定风珠】（可先找崆峒山灵霄真人取推荐信）。' }] }]);
    }
    return pureRun(g, [
      { setFlag: { ch3_wind_calmed: 1 } },
      { custom: gg => {
        const sp = windSpot(gg);
        FS.Audio.sfx('magic');
        FS.UI.spawnBurst(gg.scene, new THREE.Vector3(sp.x, 0.8, sp.z), 0x7ff4ff);
        FS.UI.spawnBurst(gg.scene, new THREE.Vector3(sp.x, 1.2, sp.z), 0xffffff);
        FS.UI.rings2d.push({ wx: sp.x, wy: 0.3, wz: sp.z, r0: 10, r1: 170, color: '#8ff8ff', age: 0, life: 1.2, lw: 6 });
        C3.refreshSceneNow(gg);
      } },
      { showDialog: [{ speaker: '旁白', text: '使用了定风珠后，青龙关前的妖风不见了。' }] },
      { showDialog: [{ speaker: '哪吒', text: '好宝贝！定风珠果然名不虚传！大家上楼，会一会那位殷商闻太师！' }] }
    ]);
  }

  // ---------------- 场景 3D 物件构建与即时刷新 ----------------
  function disposeCh3Props() {
    for (const grp of C3._propGroups) {
      if (grp.parent) grp.parent.remove(grp);
      grp.traverse(o => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) {
          if (Array.isArray(o.material)) o.material.forEach(m => m.dispose());
          else o.material.dispose();
        }
      });
    }
    C3._propGroups = [];
  }

  function glowRing(color, r0, r1) {
    const geo = new THREE.RingGeometry(r0 || 0.55, r1 || 0.85, 36); geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ color: color || 0xffd24a, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const m = new THREE.Mesh(geo, mat); m.position.y = 0.06; return m;
  }

  function buildPainting(g, tx, ty, broken) {
    const grp = new THREE.Group();
    const pos = tileWorld(g, tx, ty);
    grp.position.set(pos.x, 0, pos.z);
    if (!broken) {
      const wood = new THREE.Mesh(new THREE.BoxGeometry(1.3, 2.0, 0.22), new THREE.MeshStandardMaterial({ color: 0x6b3d1e, roughness: 0.7 }));
      wood.position.y = 1.0; grp.add(wood);
      const canvas = document.createElement('canvas'); canvas.width = 64; canvas.height = 96;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#e6d2a2'; ctx.fillRect(3, 3, 58, 90);
      ctx.fillStyle = '#c73e2e'; ctx.beginPath(); ctx.arc(32, 30, 15, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#2a5a3a'; ctx.fillRect(26, 46, 12, 34);
      ctx.fillStyle = '#8e261c'; ctx.font = 'bold 18px serif'; ctx.fillText('妖', 23, 36); ctx.fillText('画', 23, 82);
      const tex = new THREE.CanvasTexture(canvas);
      const face = new THREE.Mesh(new THREE.PlaneGeometry(1.08, 1.72), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }));
      face.position.set(0, 1.02, 0.13); grp.add(face);
      const back = face.clone(); back.position.z = -0.13; back.rotation.y = Math.PI; grp.add(back);
      grp.add(glowRing(0xffb454, 0.75, 1.05));
    } else {
      const rubbleMat = new THREE.MeshStandardMaterial({ color: 0x7a4a28, roughness: 0.85 });
      for (let i = 0; i < 5; i++) {
        const r = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.24), rubbleMat);
        r.position.set((i - 2) * 0.22, 0.06, (i % 2 ? 0.18 : -0.15)); r.rotation.y = i * 0.7; grp.add(r);
      }
    }
    g.scene.add(grp);
    C3._propGroups.push(grp);
  }

  function ensureScene(g, force) {
    if (!g || !g.world || g.state !== 'field') return;
    const mid = +g.mapId;
    const ch3Maps = [M.QIPAN_TEMPLE, M.LUOHUN_ALTAR, M.QINGLONG_1, M.WANSHA_CLINIC];
    const sig = mid + '|' + (!!g.flags.ch3_paint_l) + (!!g.flags.ch3_paint_r) + (!!g.flags.ch3_bridge_fixed) + (!!g.flags.ch3_got_caoren) + (!!g.flags.ch3_wind_calmed) + (!!g.flags.ch3_show_jiang_body);
    if (!force && C3._sceneSig === sig) return;
    if (ch3Maps.indexOf(mid) < 0) { C3._sceneSig = sig; disposeCh3Props(); return; }
    disposeCh3Props();
    C3._sceneSig = sig;

    g.storyInteractables = (g.storyInteractables || []).filter(s => s && !s.ch3);
    g.storyBlockers = (g.storyBlockers || []).filter(b => b && !b.ch3);
    g.storyWarpGuards = (g.storyWarpGuards || []).filter(w => w && !w.ch3);

    if (mid === M.QIPAN_TEMPLE) {
      const lp = !g.flags.ch3_paint_l, rp = !g.flags.ch3_paint_r;
      buildPainting(g, 6, 6, !lp);
      buildPainting(g, 14, 6, !rp);
      if (lp) {
        const wp = tileWorld(g, 6, 6);
        g.storyInteractables.push({ ch3: true, id: 'paint_left', x: wp.x, z: wp.z, label: '铁锤敲碎左侧画像', enabled: () => !g.flags.ch3_paint_l, onInteract: () => interactPainting(g, 'left') });
      }
      if (rp) {
        const wp = tileWorld(g, 14, 6);
        g.storyInteractables.push({ ch3: true, id: 'paint_right', x: wp.x, z: wp.z, label: '铁锤敲碎右侧画像', enabled: () => !g.flags.ch3_paint_r, onInteract: () => interactPainting(g, 'right') });
      }
    } else if (mid === M.LUOHUN_ALTAR) {
      const bt = nearestWalkTile(g, 7, 10); C3._bridgeTile = bt;
      const gt = nearestWalkTile(g, 7, 7); C3._grassTile = gt;
      const bw = tileWorld(g, bt.tx, bt.ty);
      const bGrp = new THREE.Group(); bGrp.position.set(bw.x, 0, bw.z);
      const woodMat = new THREE.MeshStandardMaterial({ color: 0x7c512c, roughness: 0.8 });
      if (!g.flags.ch3_bridge_fixed) {
        for (let i = -2; i <= 2; i++) {
          const plank = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 1.6), woodMat);
          plank.position.set(i * 0.38, 0.12, i < 0 ? -0.5 : 0.5); plank.rotation.x = i < 0 ? 0.35 : -0.35; bGrp.add(plank);
        }
        const mist = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.1, 1.4, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0x9be7ff, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
        mist.position.y = 0.7; bGrp.add(mist);
      } else {
        for (let i = -3; i <= 3; i++) {
          const plank = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 2.6), woodMat);
          plank.position.set(i * 0.42, 0.06, 0); bGrp.add(plank);
        }
        const goldDeck = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.04, 2.4), new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }));
        goldDeck.position.y = 0.14; bGrp.add(goldDeck);
      }
      g.scene.add(bGrp); C3._propGroups.push(bGrp);
      g.storyInteractables.push({
        ch3: true, id: 'luohun_bridge', x: bw.x, z: bw.z,
        label: g.flags.ch3_bridge_fixed ? '太极仙桥（已修复）' : '断桥（用太极图修补）',
        enabled: () => !g.flags.ch3_bridge_fixed,
        onInteract: () => { if (!C3._interactBusy) { C3._interactBusy = true; fixBridgeFlow(g).finally(() => { C3._interactBusy = false; }); } }
      });
      g.storyWarpGuards.push({ ch3: true, tx: 7, ty: 4, test: () => (!g.flags.ch3_bridge_fixed ? '断桥尚未修好，无法通过北桥前往落魂台深处！请先用【太极图】修补断桥。' : false) });

      if (!g.flags.ch3_got_caoren) {
        const gw = tileWorld(g, gt.tx, gt.ty);
        const sGrp = new THREE.Group(); sGrp.position.set(gw.x, 0, gw.z);
        const strawMat = new THREE.MeshStandardMaterial({ color: 0xd8b360, roughness: 0.85 });
        const body = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.3, 0.8, 10), strawMat); body.position.y = 0.55; sGrp.add(body);
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), strawMat); head.position.y = 1.12; sGrp.add(head);
        const arms = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.1, 0.1), woodMat); arms.position.y = 0.82; sGrp.add(arms);
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.3, 6), woodMat); post.position.y = 0.6; sGrp.add(post);
        const tag = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.3), new THREE.MeshBasicMaterial({ color: 0xffe9a8, side: THREE.DoubleSide })); tag.position.set(0, 0.68, 0.22); sGrp.add(tag);
        sGrp.add(glowRing(0xffd24a, 0.6, 0.95));
        g.scene.add(sGrp); C3._propGroups.push(sGrp);
        g.storyInteractables.push({
          ch3: true, id: 'luohun_caoren', x: gw.x, z: gw.z,
          label: '调查台上的草人', enabled: () => !g.flags.ch3_got_caoren,
          onInteract: () => { if (!C3._interactBusy) { C3._interactBusy = true; takeGrassManFlow(g).finally(() => { C3._interactBusy = false; }); } }
        });
      }
    } else if (mid === M.QINGLONG_1) {
      const cand = [[30, 11], [30, 12], [31, 11], [29, 11]];
      let wt = null;
      for (const [cx, cy] of cand) {
        if (g.world.walk[cy * g.world.w + cx] && Math.hypot(cx - 30, cy - 8) >= 2.0) { wt = { tx: cx, ty: cy }; break; }
      }
      if (!wt) wt = nearestWalkTile(g, 30, 11);
      C3._windTile = wt;
      const ww = tileWorld(g, wt.tx, wt.ty);
      if (!g.flags.ch3_wind_calmed) {
        const wGrp = new THREE.Group(); wGrp.position.set(ww.x, 0, ww.z);
        const m1 = new THREE.MeshBasicMaterial({ color: 0x6ff0ff, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
        const m2 = new THREE.MeshBasicMaterial({ color: 0xe8ffff, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
        for (let i = 0; i < 4; i++) {
          const tor = new THREE.Mesh(new THREE.TorusGeometry(0.65 + i * 0.25, 0.09, 10, 40), i % 2 ? m2 : m1);
          tor.position.y = 0.4 + i * 0.55; tor.rotation.x = Math.PI / 2.2; tor.rotation.z = i * 0.5; wGrp.add(tor);
        }
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 1.15, 2.8, 24, 1, true), m1); col.position.y = 1.4; wGrp.add(col);
        g.scene.add(wGrp); C3._propGroups.push(wGrp);
        g.storyBlockers.push({ ch3: true, id: 'qinglong_wind', x: ww.x, z: ww.z, r: 1.15, isActive: () => !g.flags.ch3_wind_calmed });
        g.storyInteractables.push({
          ch3: true, id: 'qinglong_wind_it', x: ww.x, z: ww.z, label: '青龙关妖风（用定风珠镇风）',
          enabled: () => !g.flags.ch3_wind_calmed,
          onInteract: () => { if (!C3._interactBusy) { C3._interactBusy = true; calmWindFlow(g).finally(() => { C3._interactBusy = false; }); } }
        });
      }
      g.storyWarpGuards.push({ ch3: true, tx: 30, ty: 8, test: () => (!g.flags.ch3_wind_calmed ? '青龙关妖风刮骨如刀，根本上不去二层！需以【定风珠】定住妖风（调查前方青色风墙或在行囊使用定风珠）。' : false) });
    } else if (mid === M.WANSHA_CLINIC) {
      if (g.flags.ch3_show_jiang_body) {
        const bw = tileWorld(g, 3, 7);
        const bGrp = new THREE.Group(); bGrp.position.set(bw.x, 0, bw.z);
        bGrp.add(glowRing(0x9be7ff, 0.6, 1.0));
        const halo = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 1.3, 18, 1, true), new THREE.MeshBasicMaterial({ color: 0x9be7ff, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
        halo.position.y = 0.65; bGrp.add(halo);
        g.scene.add(bGrp); C3._propGroups.push(bGrp);
      }
    }
  }

  C3.refreshSceneNow = function (g) {
    g = g || window.Game;
    if (g && g.world) ensureScene(g, true);
  };

  // ---------------- 注册 onTalk 事件（全部 exclusive:true） ----------------
  SE.register({
    id: 'ch3_qipan_trees_talk', trigger: 'onTalk', exclusive: true, mapId: M.WORLD_QIPAN, npcKey: 'qipan_trees',
    actions: [{
      dynamic: async g => {
        if (g.flags.ch3_trees_defeated) return [{ showDialog: [{ speaker: '旁白', text: '两棵妖树已化作枯木，棋盘山妖气散尽。' }] }];
        if (!g.flags.ch3_array_broken) {
          return [{ showDialog: [{ speaker: '姜子牙', text: '这两棵古树妖气与地下神庙的画像阵法相连，硬闯有阵法护体！先去【棋盘山神庙】找到铁锤，打破两侧画像破阵！' }] }];
        }
        const pre = [];
        if (!hasItem(g, ITEM.DASHENBIAN)) pre.push({ giveItem: { id: ITEM.DASHENBIAN, num: 1, unique: true, label: '打神鞭（姜子牙随身法宝）' } });
        return pre.concat([
          { startBossBattle: 'ch3_tao_liu', winActions: [
            { setFlag: { ch3_trees_defeated: 1 } },
            { showDialog: [
              { speaker: '旁白', text: '打神鞭金光连闪，两棵妖树轰然倒地现出枯木原形！' },
              { speaker: '姜子牙', text: '刚才就是那两只树妖吧，真的好险！我们先去东边的梅山镇看看吧，听说那里的村民最近都怪怪的。' }
            ] }
          ] }
        ]);
      }
    }]
  });

  SE.register({
    id: 'ch3_yunzhongzi_talk', trigger: 'onTalk', exclusive: true, mapId: M.ZHONGNAN, npcKey: 'yunzhongzi_ch3', npcPos: [7, 4],
    actions: [{
      dynamic: async g => {
        if (hasItem(g, ITEM.ZHAOYAOJING)) {
          return [{ showDialog: [{ speaker: '云中子', text: '照妖镜你已收好——往可疑村民身上一照，妖怪便会现出原形。梅山镇几处民房、客栈和医馆里的“村民”尤其可疑！' }] }];
        }
        return [
          { giveItem: { id: ITEM.ZHAOYAOJING, num: 1, unique: true, label: '照妖镜' } },
          { setFlag: { ch3_got_zhaoyao: 1, ch3_started: 1 } },
          { showDialog: [
            { speaker: '云中子', text: '我是云中子，梅山七怪在梅山镇作怪，必须使他们现出原形，才有办法除掉，这个是照妖镜，只要往人身上一照，是妖怪便会现出原形，快拿去吧！' },
            { speaker: '旁白', text: '获得秘宝【照妖镜】（不会消耗）！接下来去梅山镇与可疑村民对话即可自动照妖；在行囊使用照妖镜也能快速照妖或寻路。' }
          ] }
        ];
      }
    }]
  });

  for (const d of SIX_DEMONS) {
    SE.register({
      id: 'ch3_demon_talk_' + d.key, trigger: 'onTalk', exclusive: true, mapId: d.mapId, npcKey: 'demon_' + d.key, npcPos: d.pos,
      actions: [{ dynamic: g => startDemonReveal(g, d).then(() => []) }]
    });
  }

  SE.register({
    id: 'ch3_houjing_talk', trigger: 'onTalk', exclusive: true, mapId: M.MEISHAN_MT, npcKey: 'houjing_ch3', npcPos: [15, 4],
    actions: [{
      dynamic: async g => {
        if (g.flags.ch3_houjing_fled) return [{ showDialog: [{ speaker: '旁白', text: '猴精早已吓破了胆，逃往花果山水帘洞去了。' }] }];
        if (sixDemonCount(g) < 6) return [{ showDialog: [{ speaker: '猴精', text: '俺们梅山七怪兄弟同心！先把镇上俺那六个兄弟打回原形，再上山来找俺不迟！' }] }];
        return [
          { showDialog: [{ speaker: '猴精', text: '你们要干什么？' }, { speaker: '哪吒', text: '你六个兄弟都已经伏法了，还想嘴硬？接招！' }] },
          { startBossBattle: 'ch3_houjing', winActions: [
            { setFlag: { ch3_houjing_fled: 1 } },
            { showDialog: [
              { speaker: '猴精', text: '哎哟喂！骨头都要散架了——爷爷打不过你，回花果山水帘洞找俺们大王撑腰去喽！' },
              { speaker: '旁白', text: '猴精化作一道金光窜上云端直奔东边水帘洞！眼看它要逃回老巢，众人决定追进水帘洞一探究竟。' }
            ] }
          ] }
        ];
      }
    }]
  });

  SE.register({
    id: 'ch3_pet_monkey_talk', trigger: 'onTalk', exclusive: true, mapId: M.SHUILIAN_CAVE, npcKey: 'wukong_pet_monkey', npcPos: [39, 11],
    actions: [{ dynamic: () => [
      { showDialog: [{ speaker: '猴精', text: '嘿嘿……那是俺们大王美猴王！有种跟我大王过两招，看你们还敢不敢欺负俺！' }] }
    ] }]
  });

  SE.register({
    id: 'ch3_wukong_talk', trigger: 'onTalk', exclusive: true, mapId: M.SHUILIAN_CAVE, npcKey: 'wukong_main', npcPos: [40, 12],
    actions: [{
      dynamic: async g => {
        if (g.flags.ch3_wukong_done) {
          return [{ showDialog: [{ speaker: '美猴王', text: '那朵筋斗云跟了你们就是缘分！在行囊里点它就能驾云去各处名城险关，省得走路费劲！' }] }];
        }
        if (!g.flags.ch3_houjing_fled) {
          return [{ showDialog: [{ speaker: '美猴王', text: '俺这水帘洞清静得很，你们跑这儿来做什么？先去梅山处理完那帮猴崽子的闲事再说吧。' }] }];
        }
        return [
          { startBossBattle: 'ch3_wukong', winActions: [
            { setFlag: { ch3_wukong_done: 1, ch3_seven_demons_cleared: 1 } },
            { giveItem: { id: ITEM.JINDOUYUN, num: 1, unique: true, label: '筋斗云' } },
            { showDialog: [
              { speaker: '美猴王', text: '我是水帘洞的美猴王，我徒儿作怪害人，我会严厉的处罚，希望你们饶了他，这是筋斗云，送给你们。' },
              { speaker: '美猴王', text: '那猴精俺自会带回花果山严加管教！你们身上有封神大任，后会有期！' },
              { speaker: '旁白', text: '梅山七怪至此尽数伏诛！获得秘宝【筋斗云】（在行囊使用可打开快捷云游菜单，前往各大关键地点）。' }
            ] }
          ] }
        ];
      }
    }]
  });

  SE.register({
    id: 'ch3_wansha_daoist_talk', trigger: 'onTalk', exclusive: true, mapId: M.WANSHA_CLINIC, npcKey: 'wansha_daoist', npcPos: [3, 6],
    actions: [{
      dynamic: async g => {
        if (g.flags.ch3_jiang_revived) return [{ showDialog: [{ speaker: '医馆道士', text: '真乃神迹！姜太公大难不死必有后福，祝你们早日平定朝歌！' }] }];
        if (g.flags.ch3_jiang_lost_soul) return [{ showDialog: [{ speaker: '医馆道士', text: '姜太公的魂召不回来真是奇怪，可能跟北面的落魂台有关系！你们不妨去姜太公家乡西南方的昆仑山找他师父打探一番。' }] }];
        return [{ showDialog: [{ speaker: '医馆道士', text: '万沙镇最近妖风阵阵，镇北的落魂台尤其邪门，几位仙长无事切莫靠近北边的落魂台啊。' }] }];
      }
    }]
  });
  SE.register({
    id: 'ch3_jiang_body_talk', trigger: 'onTalk', exclusive: true, mapId: M.WANSHA_CLINIC, npcKey: 'jiang_body_clinic', npcPos: [3, 7],
    actions: [{ dynamic: g => hasItem(g, ITEM.CAOREN) ? reviveJiangFlow(g).then(() => []) : [{ showDialog: [{ speaker: '旁白', text: '……（姜子牙法体毫无知觉。去北面落魂台找到【稻草人】后回来，或在行囊使用稻草人即可为他招魂。）' }] }] }]
  });

  SE.register({
    id: 'ch3_yuanshi_talk', trigger: 'onTalk', exclusive: true, mapId: M.KUNLUN_TEMPLE, npcKey: 'yuanshi_ch3', npcPos: [14, 9],
    actions: [{
      dynamic: async g => {
        if (!g.flags.ch3_jiang_lost_soul && !g.flags.ch3_jiang_revived) {
          return [{ showDialog: [{ speaker: '元始天尊', text: '封神杀劫方兴未艾，姜子牙此刻尚未遇劫。你们先去梅山镇协助云中子降妖，日后若有魂劫再入昆仑寻我。' }] }];
        }
        return [
          { setFlag: { ch3_met_yuanshi: 1 } },
          { showDialog: [
            { speaker: '元始天尊', text: '子牙命中有此一劫，他的生魂是被落魂台的邪术拘进了草人。凭你们几人之力还破不开落魂台的禁制。' },
            { speaker: '元始天尊', text: '姜子牙的魂被困在某处，你们驾云往芙冰村东方海面，去找老子帮忙。他手里的【太极图】能定乾坤补断桥，落到落魂台上便如探囊取物。' }
          ] }
        ];
      }
    }]
  });

  SE.register({
    id: 'ch3_laozi_talk', trigger: 'onTalk', exclusive: true, mapId: M.XUANDU_TEMPLE, npcKey: 'laozi_ch3', npcPos: [7, 4],
    actions: [{
      dynamic: async g => {
        if (g.flags.ch3_bridge_fixed || hasItem(g, ITEM.TAIJITU)) {
          return [{ showDialog: [{ speaker: '老子', text: '太极图可定地水火风——拿它去落魂台修补那处断桥（太极图会化作仙桥融入大地）。寻得草人后速回万沙镇招魂。' }] }];
        }
        if (!g.flags.ch3_met_yuanshi) {
          return [{ showDialog: [{ speaker: '老子', text: '贫道已算出姜尚有落魂之厄。你们可先前往姜太公家乡西南方的昆仑山道观，向他师父元始天尊问明缘由再来。' }] }];
        }
        return [
          { giveItem: { id: ITEM.TAIJITU, num: 1, unique: true, label: '太极图' } },
          { setFlag: { ch3_got_taiji: 1 } },
          { showDialog: [
            { speaker: '老子', text: '姜太公的魂被困在草人上，拿我的太极图去吧！' },
            { speaker: '旁白', text: '获得秘宝【太极图】！前往北面落魂台（地图169）断桥处调查断桥或从行囊使用太极图补桥（补桥消耗太极图），再取台上的稻草人！' }
          ] }
        ];
      }
    }]
  });

  SE.register({
    id: 'ch3_lingxiao_talk', trigger: 'onTalk', exclusive: true, mapId: M.KONGTONG_TEMPLE, npcKey: 'lingxiao_ch3', npcPos: [7, 4],
    actions: [{
      dynamic: async g => {
        if (hasItem(g, ITEM.DINGFENGZHU) || g.flags.ch3_wind_calmed) {
          return [{ showDialog: [{ speaker: '灵霄真人', text: '定风珠已经在你们手上了吧！去青龙关一层对付那阵妖风，拿它一吹风自然就定了。' }] }];
        }
        if (hasItem(g, ITEM.XIN)) {
          return [{ showDialog: [{ speaker: '灵霄真人', text: '我的信你收好了——带着信去九鼎山道观找度厄真人，他就肯借定风珠给你们。' }] }];
        }
        return [
          { giveItem: { id: ITEM.XIN, num: 1, unique: true, label: '灵霄真人的信' } },
          { setFlag: { ch3_got_letter: 1 } },
          { showDialog: [
            { speaker: '灵霄真人', text: '我是灵霄真人，青龙关的风不是普通的风，要先把风定住。我有一位朋友度厄真人，住在九鼎山。他有定风珠，带着我的信，要借到就不难了。' },
            { speaker: '旁白', text: '获得道具【信】！前往九鼎山道观（地图153）与度厄真人交谈，即可用信借来【定风珠】。' }
          ] }
        ];
      }
    }]
  });

  function returnDingfengFlow(g) {
    if (!hasItem(g, ITEM.DINGFENGZHU)) return pureRun(g, [{ showDialog: [{ speaker: '度厄真人', text: '你手里没有定风珠呀？' }] }]);
    return pureRun(g, [
      { consumeItem: { id: ITEM.DINGFENGZHU, num: 1 } },
      { setFlag: { ch3_returned_dingfeng: 1, ch3_borrowed_dingfeng: 0 } },
      { giveMoney: 800 },
      { giveItem: { id: ITEM.LINGZHI, num: 2 } },
      { giveItem: { id: ITEM.WUJI, num: 1 } },
      { showDialog: [
        { speaker: '度厄真人', text: '算你们有信用！' },
        { speaker: '旁白', text: '归还定风珠结下仙缘：度厄真人赠你银两 800 两、灵芝 ×2、龟龄集 ×1！（青龙关妖风已破，归还后不影响主线通行。）' }
      ] }
    ]);
  }
  C3.returnDingfengFlow = returnDingfengFlow;
  C3.reviveJiangFlow = reviveJiangFlow;
  C3.fixBridgeFlow = fixBridgeFlow;
  C3.calmWindFlow = calmWindFlow;
  C3.takeGrassManFlow = takeGrassManFlow;
  C3.interactPainting = interactPainting;
  C3.triggerWanshaSoulCinematic = triggerWanshaSoulCinematic;

  SE.register({
    id: 'ch3_due_talk', trigger: 'onTalk', exclusive: true, mapId: M.JIUDING_TEMPLE, npcKey: 'due_c3', npcPos: [13, 9],
    actions: [{
      dynamic: async g => {
        if (hasItem(g, ITEM.DINGFENGZHU)) {
          if (g.flags.ch3_wind_calmed && !g.flags.ch3_returned_dingfeng) {
            const pick = await FS.UI.openMenu({
              title: '度厄真人 · 定风珠之约', hint: g.flags.ch3_borrowed_dingfeng ? '珠子是凭灵霄真人的信借来的，可归还也可暂留收藏' : '你持有的定风珠是否要归还度厄真人？',
              cancellable: true, cancelValue: null,
              items: [
                { label: '归还定风珠（得银两800、灵芝×2、龟龄集）', value: 'return', desc: '兑现「记得要还我」的仙家信用，完成支线①' },
                { label: '先留着定风珠作纪念', value: null, desc: '离开对话，不影响主线' }
              ]
            });
            if (pick === 'return') await returnDingfengFlow(g);
            return [];
          }
          return [{ showDialog: [{ speaker: '度厄真人', text: '定风珠就在你们身上，速去青龙关一层把妖风定住！' }] }];
        }
        if (hasItem(g, ITEM.XIN)) {
          return [
            { consumeItem: { id: ITEM.XIN, num: 1 } },
            { giveItem: { id: ITEM.DINGFENGZHU, num: 1, unique: true, label: '定风珠' } },
            { setFlag: { ch3_borrowed_dingfeng: 1 } },
            { showDialog: [
              { speaker: '度厄真人', text: '既然是灵霄道兄写信作保，好！那我就借你们，记得要还我！' },
              { speaker: '旁白', text: '借得秘宝【定风珠】！去青龙关一层（180）风墙前调查或从行囊使用定风珠即可破风（破风不消耗定风珠；之后可回来归还完成守信支线）。' }
            ] }
          ];
        }
        return [{ showDialog: [{ speaker: '度厄真人', text: '我的定风珠不借人！（青龙关妖风非它不能破——去崆峒山道观找我的朋友灵霄真人取一封推荐信来吧。）' }] }];
      }
    }]
  });

  SE.register({
    id: 'ch3_wentai_unified', trigger: 'onTalk', exclusive: true, mapId: M.QINGLONG_2, npcKey: 'wentai_bonus',
    actions: [{
      dynamic: async g => {
        if (g.flags.ch2_wentai_defeated || g.flags.ch3_wentai_defeated) {
          return [{ showDialog: [{ speaker: '旁白', text: '闻太师已伏诛，青龙关威压不再。' }] }];
        }
        if (!g.flags.chapter2_complete) {
          return [{ showDialog: [{ speaker: '闻太师', text: '此处乃青龙关重地，生人勿近！（完成第二章后可来挑战这位殷商太师）' }] }];
        }
        const intro = !g.flags.ch3_wind_calmed ? [{ speaker: '闻太师', text: '未经定风珠便能摸上二层，倒有几分本事！老夫在此候教！' }] : [];
        return intro.concat([
          { startBossBattle: 'ch2_wentai_bonus', winActions: [
            { setFlag: { ch2_wentai_defeated: 1, ch3_wentai_defeated: 1 } },
            { dynamic: gg => hasItem(gg, ITEM.DINGFENGZHU) ? [{ giveMoney: 400 }] : [{ giveItem: { id: ITEM.DINGFENGZHU, num: 1, unique: true, label: '定风珠' } }] },
            { showDialog: [
              { speaker: '闻太师', text: '啊！你们...吾王万岁！！' },
              { speaker: '姜子牙', text: '闻太师算是一位忠臣，只是跟错了纣王，令人惋惜。' },
              { speaker: '旁白', text: '闻太师倒下，青龙关士气崩解。殷商最后一道坚固屏障已去，朝歌就在眼前！' }
            ] }
          ] }
        ]);
      }
    }]
  });

  SE.register({
    id: 'ch3_taiyi_blessing_talk', trigger: 'onTalk', exclusive: true, mapId: M.ZHANXING_CAVE, npcKey: 'taiyi_blessing', npcPos: [23, 15],
    actions: [{
      dynamic: async g => {
        const wtDone = !!(g.flags.ch3_wentai_defeated || g.flags.ch2_wentai_defeated);
        if (g.flags.ch3_blessing) {
          return [{ showDialog: [
            { speaker: '太乙真人', text: '群仙之力已灌注在你们四人周身。再叮嘱一遍：朝歌大殿里的稚鸡精和琵琶精克星都是【捆妖绳】！' },
            { speaker: '太乙真人', text: '妲己的克星【血葫芦】在旋涡海洞一层（204）东南角宝箱（49,16）；纣王凶顽，须先去浮游仙宫（234）找玉鼎真人借【九龙罩】！' }
          ] }];
        }
        if (!wtDone) {
          return [{ showDialog: [{ speaker: '太乙真人', text: '徒儿，青龙关的闻太师尚未伏诛，你们先去破了青龙关（若在第二章已提前击败过他，老夫自会知晓），再来领受群仙祝福！' }] }];
        }
        return [
          { setFlag: { ch3_blessing: 1 } },
          { restoreParty: true },
          { giveItem: { id: ITEM.LINGZHI, num: 2 } },
          { giveItem: { id: ITEM.SHEN, num: 3 } },
          { giveItem: { id: ITEM.WUJI, num: 1 } },
          { showDialog: [
            { speaker: '太乙真人', text: '好徒儿！你们连闯十殿、降四魔、收姜尚、破青龙，群仙都在看着你们！' },
            { speaker: '旁白', text: '文殊天尊、云中子、度厄真人、玉鼎真人、清虚真君、灵霄真人、元始天尊与众仙齐齐施法，八道金光汇入四人体内！' },
            { speaker: '太乙真人', text: '哪吒，小龙女，杨戬，姜太公的攻击力增加了！（全队永久伤害 +15%）' },
            { speaker: '太乙真人', text: '哪吒，小龙女，杨戬，姜太公的防御力增加了！（全队永久受伤 -12%）' },
            { speaker: '太乙真人', text: '前往朝歌听仔细了：稚鸡精和琵琶精的克星都是一样的——正是你们的【捆妖绳】！' },
            { speaker: '玉鼎真人', text: '至于妲己那九尾狐妖，需用【血葫芦】方能收她——血葫芦就在东面海上的【旋涡海洞一层】（地图204）东南角宝箱（49,16）里！' },
            { speaker: '元始天尊', text: '而纣王有真龙气运护身，去【浮游仙宫】（地图234）寻【玉鼎真人】取【九龙罩】，以神火困住他，商朝的气数便尽了！' }
          ] }
        ];
      }
    }]
  });

  SE.register({
    id: 'ch3_yuding_jiulong_talk', trigger: 'onTalk', exclusive: true, mapId: M.FLOATING_PALACE, npcKey: 'yuding_jiulong', npcPos: [7, 4],
    actions: [{
      dynamic: async g => {
        if (g.flags.ch3_has_jiulongzhao || hasItem(g, ITEM.JIULONGZHAO)) {
          return [{ showDialog: [{ speaker: '玉鼎真人', text: '九龙罩已在你囊中。与纣王交手时切勿硬拼其龙气护体，在战斗「道具」里先用九龙罩困住他！' }] }];
        }
        return [
          { giveItem: { id: ITEM.JIULONGZHAO, num: 1, unique: true, label: '九龙罩' } },
          { setFlag: { ch3_has_jiulongzhao: 1 } },
          { showDialog: [
            { speaker: '玉鼎真人', text: '纣王真狡猾！哪吒，这是九龙罩，在纣王面前使用，以火龙困住再除去他，暴君末日已到。' },
            { speaker: '旁白', text: '获得终极秘宝【九龙罩】（不消耗）！纣王虽勇，九龙神火罩下亦成困兽。' }
          ] }
        ];
      }
    }]
  });

  SE.register({
    id: 'ch3_chaoge_daji_talk', trigger: 'onTalk', exclusive: true, mapId: M.CHAOGE_3F, npcKey: 'chaoge_daji', npcPos: [12, 8],
    actions: [{
      dynamic: async g => {
        if (g.flags.ch3_pipa2_defeated) return [{ showDialog: [{ speaker: '旁白', text: '妲己早已吓得魂飞魄散，逃回北面轩辕坟老巢去了！' }] }];
        if (g.flags.ch3_court_confronted) return [{ showDialog: [{ speaker: '妲己', text: '妹妹们，快给我拦住他们！' }] }];
        return [
          { showDialog: [
            { speaker: '妲己', text: '嗯！你们终于来了！我是被纣王强迫入宫的，请你们饶了我们姐妹三人吧！大恩大德小女子永铭在心。' },
            { speaker: '杨戬', text: '以前听到的都是谣言吧！' },
            { speaker: '小龙女', text: '你们男生看到漂亮女生整个人就变了！' },
            { speaker: '姜子牙', text: '妖魅！惑弄众生！不能留你在世！' },
            { speaker: '妲己', text: '妹妹们！将他们捉起来！碎尸万段！哈.哈.哈...' }
          ] },
          { setFlag: { ch3_court_confronted: 1 } },
          { custom: gg => SE.applyMapNpcDirectives(gg, gg.mapId) },
          { showDialog: [{ speaker: '旁白', text: '殿内妖气大作——先与左前方的【稚鸡精】（坐标 11,7）交战！' }] }
        ];
      }
    }]
  });
  SE.register({
    id: 'ch3_chaoge_zhiji_talk', trigger: 'onTalk', exclusive: true, mapId: M.CHAOGE_3F, npcKey: 'chaoge_zhiji', npcPos: [11, 7],
    actions: [{
      dynamic: async g => {
        if (g.flags.ch3_zhiji_defeated) return [];
        if (!g.flags.ch3_court_confronted) {
          return [{ showDialog: [{ speaker: '旁白', text: '殿前的妲己正背对你们密语——先上前与妲己（12,8）对话触发朝歌对峙！' }] }];
        }
        return [
          { startBossBattle: 'ch3_zhiji', winActions: [
            { setFlag: { ch3_zhiji_defeated: 1, ch3_pipa2_appear: 1 } },
            { custom: gg => SE.applyMapNpcDirectives(gg, gg.mapId) },
            { showDialog: [
              { speaker: '妲己', text: '二妹！！！三妹你上，为她报仇！！！' },
              { speaker: '旁白', text: '右前方的琵琶精怒啸着扑出列（坐标 13,7）——与她交谈迎击，记得同样用【捆妖绳】破防！' }
            ] }
          ] }
        ];
      }
    }]
  });
  SE.register({
    id: 'ch3_chaoge_pipa_talk', trigger: 'onTalk', exclusive: true, mapId: M.CHAOGE_3F, npcKey: 'chaoge_pipa', npcPos: [13, 7],
    actions: [{
      dynamic: async g => {
        if (g.flags.ch3_pipa2_defeated) return [];
        if (!g.flags.ch3_zhiji_defeated || !g.flags.ch3_pipa2_appear) {
          return [{ showDialog: [{ speaker: '琵琶精', text: '别急嘛，等姐姐先陪你们玩玩~（先击败前方的稚鸡精）' }] }];
        }
        return [
          { startBossBattle: 'ch3_pipa_chaoge', winActions: [
            { setFlag: { ch3_pipa2_defeated: 1, ch3_pipa2_appear: 0 } },
            { custom: gg => SE.applyMapNpcDirectives(gg, gg.mapId) },
            { showDialog: [
              { speaker: '妲己', text: '三妹！！！（不好，先逃！）' },
              { speaker: '旁白', text: '眨眼之间，妲己化作一道粉烟夺门而逃，直奔城北轩辕坟密室（地图222）的老巢！追！' }
            ] }
          ] }
        ];
      }
    }]
  });

  SE.register({
    id: 'ch3_daji_xuanyuan_talk', trigger: 'onTalk', exclusive: true, mapId: M.XUANYUAN_TOMB, npcKey: 'daji_xuanyuan', npcPos: [7, 8],
    actions: [{
      dynamic: async g => {
        if (g.flags.ch3_daji_defeated) return [{ showDialog: [{ speaker: '旁白', text: '妲己已伏诛于此。' }] }];
        if (!g.flags.ch3_pipa2_defeated) {
          return [{ showDialog: [{ speaker: '妲己', text: '我二妹、三妹还在朝歌大殿陪着我呢，你们急着来送死么？' }] }];
        }
        return [
          { startBossBattle: 'ch3_daji', winActions: [
            { setFlag: { ch3_daji_defeated: 1 } },
            { showDialog: [
              { speaker: '妲己', text: '不……不可能……我的九尾妖火怎会怕这小小的葫芦……纣王……救我……' },
              { speaker: '姜子牙', text: '妖孽已除！妲己现出白狐原形，商朝气数已尽——只剩皇宫中心大殿最深处的暴君纣王了！' },
              { speaker: '旁白', text: '最后一战：前往朝歌中心大殿四层（地图218）决战纣王！务必携带玉鼎真人所赠的【九龙罩】！' }
            ] }
          ] }
        ];
      }
    }]
  });

  SE.register({
    id: 'ch3_zhouwang_talk', trigger: 'onTalk', exclusive: true, mapId: M.ZHOUWANG_4F, npcKey: 'zhouwang', npcPos: [14, 7],
    actions: [{
      dynamic: async g => {
        if (g.flags.ch3_zhouwang_defeated) return [{ showDialog: [{ speaker: '旁白', text: '纣王已败，天下初定，四海重归安宁。' }] }];
        if (!g.flags.ch3_daji_defeated) {
          return [{ showDialog: [{ speaker: '纣王', text: '呸！几个叛臣暴民，便想杀朕灭商，来啊！（先除去城外轩辕坟里助纣为虐的妲己，再来与朕决一死战！）' }] }];
        }
        return [
          { showDialog: [
            { speaker: '纣王', text: '天地玄黄，唯我独尊，顺我者昌，逆我者亡！' },
            { speaker: '哪吒', text: '你宠信狐妖、炮烙忠良、酒池肉林，天下苦你久矣！今天不是你死，就是我亡！' }
          ] },
          { startBossBattle: 'ch3_zhouwang', winActions: [
            { setFlag: { ch3_zhouwang_defeated: 1, chapter3_complete: 1, ch3_complete: 1, game_ending_complete: 1 } },
            { restoreParty: true },
            { showDialog: [
              { speaker: '旁白', text: '四人合力，终于将纣王打败了！' },
              { speaker: '纣王', text: '朕的大商……六百年的江山……怎会毁在朕的手里……（摘星楼上火光冲天，殷商六百年国祚至此落幕）' },
              { speaker: '姜子牙', text: '天下百姓终于不必再受暴政之苦。我受封神榜之命，还有许多未了之事要留在人间……哪吒，我们就此别过，珍重！' },
              { speaker: '杨戬', text: '哪吒兄弟，小龙女，姜师叔……他日若天下再有妖魔作乱，玉泉山杨戬随叫随到！' },
              { speaker: '小龙女', text: '……哪吒…我……呜呜' },
              { speaker: '哪吒', text: '小龙女，你不要哭！' },
              { speaker: '小龙女', text: '你一定要记得常常想我，我也会想你的…哪吒！再见！' },
              { speaker: '哪吒', text: '小龙女……' },
              { speaker: '旁白', text: '远处传来一声熟悉的呼唤——「徒儿！」太乙真人驾鹤而至，笑容慈祥地落在众人面前。' },
              { speaker: '哪吒', text: '师傅！' },
              { speaker: '太乙真人', text: '呵呵…看到你平安回来，为师非常高兴，呵呵呵…你跟师傅回乾元山，继续修行吧！' },
              { speaker: '哪吒', text: '徒儿遵命！（——然而四海云游未尽，伙伴们的羁绊永不散场：本重制版为你保留完整四人小队继续自由探索！）' },
              { speaker: '旁白', text: '【第一章 闹东海收小龙女 · 第二章 幽冥炼心群英结义 · 第三章 伐纣封神朝歌终章】全剧主线圆满通关！' }
            ] },
            { custom: gg => { C3.showEndingOverlay(gg); gg.saveNow && gg.saveNow(); } }
          ] }
        ];
      }
    }]
  });

  // ---------------- onUseKeyItem：所有 type=1 秘宝从行囊使用的入口（内部只用 pureRun，不嵌套 _enqueue） ----------------
  SE.register({
    id: 'ch3_use_tiechui', trigger: 'onUseKeyItem', itemId: ITEM.TIECHUI,
    actions: [{
      dynamic: async g => {
        if (g.mapId !== M.QIPAN_TEMPLE) {
          const pick = await FS.UI.openMenu({
            title: '铁锤（破画工具）', hint: '铁锤用于砸开棋盘山神庙内两侧的妖画',
            cancellable: true, cancelValue: null,
            items: [{ label: '神行前往棋盘山神庙砸画', value: 'go', desc: '传送到神庙内并提示砸画目标' }, { label: '收起铁锤', value: null }]
          });
          if (pick === 'go') {
            await g.teleportToMap(M.QIPAN_TEMPLE, 10, 10, 5, true);
            SE.applyMapNpcDirectives(g, M.QIPAN_TEMPLE);
            C3.refreshSceneNow(g);
            g.ui.toast('靠近左侧 (6,6) 或右侧 (14,6) 画像按空格调查即可用铁锤砸碎！', 4200);
          }
          return [];
        }
        if (!g.flags.ch3_paint_l) await interactPainting(g, 'left');
        else if (!g.flags.ch3_paint_r) await interactPainting(g, 'right');
        else await pureRun(g, [{ showDialog: [{ speaker: '旁白', text: '两幅画像都已经砸碎了，阵法已破！去世界地图寻找桃精树柳吧。' }] }]);
        return [];
      }
    }]
  });

  SE.register({
    id: 'ch3_use_zhaoyao', trigger: 'onUseKeyItem', itemId: ITEM.ZHAOYAOJING,
    actions: [{
      dynamic: async g => {
        await useZhaoyaoMenu(g);
        if (C3._pendingDemonGuide) {
          const key = C3._pendingDemonGuide; C3._pendingDemonGuide = null;
          const d = SIX_DEMONS.find(x => x.key === key);
          if (d) {
            await g.teleportToMap(d.mapId, d.pos[0], d.pos[1] + 3, 5, true);
            SE.applyMapNpcDirectives(g, d.mapId);
            if (window.FS.Quest && g.world) {
              FS.Quest.startAutoWalk(g, d.pos[0] + 0.5 + g.world.ox, d.pos[1] + 0.5 + g.world.oz, true);
            }
          }
        }
        return [];
      }
    }]
  });

  SE.register({
    id: 'ch3_use_jindouyun', trigger: 'onUseKeyItem', itemId: ITEM.JINDOUYUN,
    actions: [{ dynamic: g => useJindouyunMenu(g).then(() => []) }]
  });

  SE.register({
    id: 'ch3_use_taiji', trigger: 'onUseKeyItem', itemId: ITEM.TAIJITU,
    actions: [{
      dynamic: async g => {
        if (g.flags.ch3_bridge_fixed) return [{ showDialog: [{ speaker: '旁白', text: '太极图已经化作落魂台的仙桥，桥身稳固可放心通行。' }] }];
        if (g.mapId === M.LUOHUN_ALTAR) { await fixBridgeFlow(g); return []; }
        const pick = await FS.UI.openMenu({
          title: '使用秘宝 · 太极图', hint: '太极图能定地水火风、修补断桥（修补后将融入仙桥消耗）',
          cancellable: true, cancelValue: null,
          items: [
            { label: '神行前往落魂台断桥并修补', value: 'go', desc: '传送至落魂台（169）断桥前，立即修补断桥' },
            { label: '先留着，只去断桥旁看看', value: 'walk' },
            { label: '暂不使用', value: null }
          ]
        });
        if (pick === 'go' || pick === 'walk') {
          await g.teleportToMap(M.LUOHUN_ALTAR, 7, 12, 5, true);
          SE.applyMapNpcDirectives(g, M.LUOHUN_ALTAR);
          C3.refreshSceneNow(g);
          if (pick === 'go') await fixBridgeFlow(g);
        }
        return [];
      }
    }]
  });

  SE.register({
    id: 'ch3_use_caoren', trigger: 'onUseKeyItem', itemId: ITEM.CAOREN,
    actions: [{
      dynamic: async g => {
        if (g.flags.ch3_jiang_revived && inParty(g, 'jiangziya')) return [{ showDialog: [{ speaker: '旁白', text: '姜太公已被招魂复活，不再需要稻草人了。' }] }];
        if (g.mapId === M.WANSHA_CLINIC) { await reviveJiangFlow(g); return []; }
        const pick = await FS.UI.openMenu({
          title: '使用道具 · 稻草人', hint: '稻草人是拘住姜太公生魂的媒介，需在万沙镇医馆使用',
          cancellable: true, cancelValue: null,
          items: [
            { label: '神行回万沙镇医馆招魂', value: 'go', desc: '前往医馆（160）姜子牙法体旁立即招魂（稻草人消耗）' },
            { label: '暂不使用', value: null }
          ]
        });
        if (pick === 'go') {
          await g.teleportToMap(M.WANSHA_CLINIC, 5, 10, 5, true);
          SE.applyMapNpcDirectives(g, M.WANSHA_CLINIC);
          C3.refreshSceneNow(g);
          await reviveJiangFlow(g);
        }
        return [];
      }
    }]
  });

  SE.register({
    id: 'ch3_use_dingfengzhu', trigger: 'onUseKeyItem', itemId: ITEM.DINGFENGZHU,
    actions: [{
      dynamic: async g => {
        if (g.flags.ch3_wind_calmed) return [{ showDialog: [{ speaker: '定风珠', text: '宝珠清风拂面，青龙关妖风早已平息（可去九鼎山归还给度厄真人换谢礼）。' }] }];
        if (g.mapId === M.QINGLONG_1) { await calmWindFlow(g); return []; }
        const pick = await FS.UI.openMenu({
          title: '使用秘宝 · 定风珠', hint: '定住青龙关前刮骨妖风（不会消耗定风珠）',
          cancellable: true, cancelValue: null,
          items: [
            { label: '神行到青龙关妖风前并使用定风珠', value: 'go', desc: '传送至青龙关一层妖风屏障旁，立即祭出定风珠' },
            { label: '暂时不用', value: null }
          ]
        });
        if (pick === 'go') {
          await g.teleportToMap(M.QINGLONG_1, 30, 14, 5, true);
          SE.applyMapNpcDirectives(g, M.QINGLONG_1);
          C3.refreshSceneNow(g);
          await calmWindFlow(g);
        }
        return [];
      }
    }]
  });

  SE.register({
    id: 'ch3_use_dashenbian_field', trigger: 'onUseKeyItem', itemId: ITEM.DASHENBIAN,
    actions: [{ showDialog: [{ speaker: '姜子牙', text: '打神鞭乃是我随身法宝，专打世间妖邪！与棋盘山的桃精柳鬼开战后，在战斗「道具」中祭出打神鞭便可一举破其邪阵！' }] }]
  });

  // ---------------- onEnterMap：三类触发器之二（进图建景/自动发法宝/万沙进镇劫魂） ----------------
  SE.register({
    id: 'ch3_qipan_temple_enter', trigger: 'onEnterMap', mapId: M.QIPAN_TEMPLE,
    actions: [{
      custom: gg => {
        if (!hasItem(gg, ITEM.DASHENBIAN) && !gg.flags.ch3_trees_defeated) {
          gg.addItem(ITEM.DASHENBIAN, 1);
          gg.flags.got_item_120 = 1;
          gg.ui.toast('姜子牙亮出随身法宝【打神鞭】（桃精柳鬼的克星秘宝）！', 4200);
        }
        gg.flags.ch3_started = 1;
        C3.refreshSceneNow(gg);
      }
    }]
  });
  SE.register({
    id: 'ch3_luohun_enter_scene', trigger: 'onEnterMap', mapId: M.LUOHUN_ALTAR,
    actions: [{ custom: gg => C3.refreshSceneNow(gg) }]
  });
  SE.register({
    id: 'ch3_wansha_arrive', trigger: 'onEnterMap', mapId: M.WANSHA_TOWN,
    condition: g => !!g.flags.ch3_wukong_done && !g.flags.ch3_jiang_lost_soul,
    actions: [{ dynamic: async gg => { await triggerWanshaSoulCinematic(gg); return []; } }]
  });
  SE.register({
    id: 'ch3_qinglong_wind_enter', trigger: 'onEnterMap', mapId: M.QINGLONG_1,
    actions: [{ custom: gg => C3.refreshSceneNow(gg) }]
  });

  // ---------------- 大结局专属结算卡 ----------------
  function showEndingOverlay(g) {
    let ov = document.getElementById('ch3-ending-overlay');
    if (!ov) {
      ov = document.createElement('div');
      ov.id = 'ch3-ending-overlay';
      ov.innerHTML = `
        <div class="ending-card" role="dialog" aria-label="全剧通关结算">
          <div class="ending-seal">伐纣封神 · 大结局</div>
          <div class="ending-title">天下太平 · 群英封神</div>
          <div class="ending-sub">封神榜：伏魔三太子 · HD-2D 重制版全三章主线圆满通关</div>
          <div class="ending-poem" id="ch3-ending-poem"></div>
          <div class="ending-stats" id="ch3-ending-stats"></div>
          <div class="ending-party" id="ch3-ending-party"></div>
          <div class="ending-btns">
            <button type="button" class="primary" data-act="free">四人小队继续自由云游（推荐）</button>
            <button type="button" data-act="panxi">神行磻溪 · 故地重游</button>
            <button type="button" data-act="studio">挑战隐藏：黑白牛工作室</button>
          </div>
        </div>`;
      document.body.appendChild(ov);
      ov.addEventListener('click', e => {
        const btn = e.target && e.target.closest ? e.target.closest('button[data-act]') : null;
        if (!btn) return;
        const act = btn.getAttribute('data-act');
        const gg = window.Game || g;
        ov.classList.add('hidden');
        if (act === 'free') {
          gg.saveNow && gg.saveNow();
          gg.ui.toast('自由探索已开启：四人小队完整保留，可探索全部 259 张地图！', 4200);
        } else if (act === 'panxi') {
          gg.teleportToMap(M.PANXI, 27, 20, 5, true);
        } else if (act === 'studio') {
          gg.teleportToMap(259, 10, 12, 5, true);
          setTimeout(() => { try { gg.triggerEncounter(true); } catch (err) {} }, 900);
        }
      });
    }
    const q = (g.player && g.player.qs) || {};
    const maxLv = Math.max(...(g.party || [g.player]).map(m => m.lv || 1));
    const seal = ov.querySelector('.ending-seal');
    if (seal) seal.textContent = '全剧终 · 封神功德圆满';
    const poem = ov.querySelector('#ch3-ending-poem');
    if (poem) {
      poem.innerHTML = '陈塘关外闹东海，十殿冥河炼真心。<br>松溪杨戬结伴去，磻溪一车载姜尚。<br>棋盘破画桃柳尽，梅山照镜七怪降。<br>落魂草人归仙魄，定风一珠镇青龙。<br>捆绳血葫降群魅，九龙神火锁暴君。<br><b style="color:#ffe08a">—— 劫波渡尽，山河重光。感谢游玩《封神榜：伏魔三太子》HD-2D 重制版！</b>';
    }
    const stats = ov.querySelector('#ch3-ending-stats');
    if (stats) {
      stats.innerHTML = [
        ['3 / 3', '主线章节通关'],
        ['Lv.' + maxLv, '小队最高等级'],
        [String(q.wins || 0), '累计战斗胜利'],
        ['4 人', '满编队伍保留']
      ].map(x => `<div class="ending-stat"><b>${x[0]}</b><span>${x[1]}</span></div>`).join('');
    }
    const party = ov.querySelector('#ch3-ending-party');
    if (party) party.textContent = '当前同行伙伴：' + (g.party || [g.player]).map(m => m.name + '(Lv.' + m.lv + ')').join('、') + '（原版告归桥段仅作结局致敬演出，你的四人队伍完整保留）';
    ov.classList.remove('hidden');
    C3.endingShownAt = Date.now();
    if (g.saveNow) g.saveNow();
  }
  C3.showEndingOverlay = showEndingOverlay;
  C3.hideEndingOverlay = function () { const el = document.getElementById('ch3-ending-overlay'); if (el) el.classList.add('hidden'); };

  // ---------------- 第三章主线 12 节点里程碑与任务面板数据 ----------------
  const MILESTONES = [
    g => !!g.flags.ch3_array_broken,
    g => !!g.flags.ch3_trees_defeated,
    g => sixDemonCount(g) >= 6,
    g => !!g.flags.ch3_wukong_done,
    g => !!g.flags.ch3_jiang_lost_soul,
    g => !!g.flags.ch3_got_caoren,
    g => !!g.flags.ch3_jiang_revived,
    g => !!g.flags.ch3_wind_calmed,
    g => !!(g.flags.ch3_wentai_defeated || g.flags.ch2_wentai_defeated),
    g => !!(g.flags.ch3_blessing && (hasItem(g, ITEM.XUEHULU) || g.flags.got_item_127) && (g.flags.ch3_has_jiulongzhao || hasItem(g, ITEM.JIULONGZHAO))),
    g => !!g.flags.ch3_daji_defeated,
    g => !!g.flags.ch3_zhouwang_defeated
  ];
  const TOTAL_STEPS = MILESTONES.length;

  function computeCh3Stage(g) {
    for (let i = 0; i < MILESTONES.length; i++) if (!MILESTONES[i](g)) return i;
    return TOTAL_STEPS;
  }

  function startCh3Departure(g) {
    const acts = [];
    if (!hasItem(g, ITEM.DASHENBIAN)) {
      acts.push({ giveItem: { id: ITEM.DASHENBIAN, num: 1, unique: true, label: '打神鞭（姜子牙随身法宝）' } });
    }
    acts.push({ setFlag: { ch3_started: 1 } });
    acts.push({ showDialog: [
      { speaker: '姜子牙', text: '纣王昏庸残暴，各地妖魔作乱，我们一起去讨伐吧！西岐城以东的棋盘山是去朝歌的必经之路，我带上我的法宝打神鞭即刻便出发。' },
      { speaker: '旁白', text: '姜子牙亮出随身法宝【打神鞭】！众人即刻启程东进棋盘山——先去棋盘山神庙破去守护树妖的画像阵法！' }
    ] });
    acts.push({ teleport: { map: M.QIPAN_TEMPLE, tx: 10, ty: 11 } });
    acts.push({ custom: gg => C3.refreshSceneNow(gg) });
    return pureRun(g, acts);
  }
  C3.startCh3Departure = startCh3Departure;

  function buildCh3Info(g, q, stage, H) {
    const info = {
      stepIndex: stage,
      stepLabel: stage < TOTAL_STEPS ? ('3-' + (stage + 1) + ' / ' + TOTAL_STEPS) : '第三章完',
      title: '', objectiveShort: '', desc: '', targetMap: null, wx: null, wz: null, targetLabel: '', actionLabel: '', action: null, action2Label: '', action2: null
    };
    const common2 = () => { info.action2Label = '神行传送（自由选图）'; info.action2 = () => g.ui.openTeleportMenu(g); };

    if (stage === 0) {
      info.title = '棋盘山神庙 · 铁锤破画阵';
      if (!hasItem(g, ITEM.DASHENBIAN) && !g.flags.ch3_started) {
        info.objectiveShort = '3-1 出发棋盘山：姜子牙亮法宝打神鞭';
        info.desc = '完成第二章后正式开启第三章！姜子牙有随身法宝【打神鞭】（原版 story601），点击右侧按钮即可聆听出征宣言、领受打神鞭并一键启程前往棋盘山神庙（地图139）。';
        info.targetMap = M.QIPAN_TEMPLE; info.targetLabel = '棋盘山神庙';
        info.actionLabel = '领打神鞭 · 启程棋盘山神庙';
        info.action = () => { startCh3Departure(g); };
        common2();
      } else if (!hasItem(g, ITEM.TIECHUI)) {
        info.objectiveShort = '3-1 棋盘山神庙：发光处拾取铁锤';
        info.desc = '传说只有打破棋盘山神庙香炉两旁的画才能破除护妖阵法（原版 story396）。神庙大殿内 (10,6) 有一处隐藏发光点藏着【铁锤】，靠近按空格拾取！';
        info.targetMap = M.QIPAN_TEMPLE; info.targetLabel = '铁锤发光处(10,6)';
        if (g.mapId === M.QIPAN_TEMPLE) { const wp = tileWorld(g, 10, 6); info.wx = wp.x; info.wz = wp.z; }
        info.actionLabel = g.mapId === M.QIPAN_TEMPLE ? '自动寻路拾取铁锤' : '神行去神庙寻铁锤';
        info.action = () => goPoint(g, H, M.QIPAN_TEMPLE, 10, 6);
        info.action2Label = '传送铁锤旁直接拾取';
        info.action2 = () => g.teleportToMap(M.QIPAN_TEMPLE, 10, 8, 5, true);
      } else {
        const side = !g.flags.ch3_paint_l ? 'left' : 'right';
        const tx = side === 'left' ? 6 : 14;
        const remainN = (!g.flags.ch3_paint_l ? 1 : 0) + (!g.flags.ch3_paint_r ? 1 : 0);
        info.objectiveShort = '3-1 铁锤砸画：还剩 ' + remainN + ' 幅画像';
        info.desc = '铁锤已在手！靠近神庙两侧的【画像】按空格调查，或在行囊使用【铁锤】即可将其砸碎。破完左右两幅画像（6,6）与（14,6），桃精柳鬼的护身邪阵便会解开！';
        info.targetMap = M.QIPAN_TEMPLE; info.targetLabel = side === 'left' ? '左侧画像(6,6)' : '右侧画像(14,6)';
        if (g.mapId === M.QIPAN_TEMPLE) { const wp = tileWorld(g, tx, 6); info.wx = wp.x; info.wz = wp.z; }
        info.actionLabel = '自动寻路到画像旁';
        info.action = () => goPoint(g, H, M.QIPAN_TEMPLE, tx, 6);
        info.action2Label = '使用铁锤砸画';
        info.action2 = () => SE.onUseKeyItem(ITEM.TIECHUI, { game: g });
      }
    } else if (stage === 1) {
      info.title = '棋盘山外 · 打神鞭伏桃柳';
      info.objectiveShort = '3-2 树妖现形：以打神鞭破阵胜桃柳';
      info.desc = '画像阵法已破！世界地图1（239）北侧（58,34）与（61,34）的两棵【桃精树柳】正是作怪的树妖本体。与它们对话触发桃精+柳鬼 Boss 战：开战后务必在「道具」中先使用姜子牙的【打神鞭】破邪阵（对应原版 mibaoid=120），再全力斩杀！';
      info.targetLabel = '桃精树柳'; beaconOnNpc(g, info, 'qipan_trees', M.WORLD_QIPAN, 58, 34);
      info.actionLabel = g.mapId === M.WORLD_QIPAN ? '自动寻路迎战树妖' : '神行寻路树妖位置';
      info.action = () => goNpc(g, H, 'qipan_trees', M.WORLD_QIPAN, 56, 37);
      info.action2Label = '神行到树妖跟前';
      info.action2 = () => g.teleportToMap(M.WORLD_QIPAN, 59, 37, 5, true);
    } else if (stage === 2) {
      if (!hasItem(g, ITEM.ZHAOYAOJING)) {
        info.title = '终南山借镜 · 云中子赠宝';
        info.objectiveShort = '3-3 终南借镜：向云中子借照妖镜';
        info.desc = '东边梅山镇村民举止诡异——妖气竟藏在人皮之下！前往终南山道观（149）与【云中子】交谈（原版 story414），借得仙家法宝【照妖镜】，便能照出妖怪原形。';
        info.targetLabel = '云中子'; beaconOnNpc(g, info, 'yunzhongzi_ch3', M.ZHONGNAN, 7, 4);
        info.actionLabel = '神行寻路云中子';
        info.action = () => goNpc(g, H, n => n.eventKey === 'yunzhongzi_ch3', M.ZHONGNAN, 8, 8);
        info.action2Label = '直达云中子殿前';
        info.action2 = () => g.teleportToMap(M.ZHONGNAN, 7, 6, 5, true);
      } else {
        const d = SIX_DEMONS.find(x => !g.flags[x.flag]);
        const cnt = sixDemonCount(g);
        info.title = '梅山镇 · 照妖镜照出六精（' + cnt + '/6）';
        info.objectiveShort = '3-3 照妖伏怪：已收服 ' + cnt + '/6 只';
        info.desc = '手持照妖镜，前往梅山镇各处与可疑村民对话即可照出原形进入战斗（也可在行囊直接使用照妖镜选择目标）。当前目标：【' + d.name + '】，位于地图 ' + d.mapId + '（' + D.maps[String(d.mapId)].desc + '）坐标 (' + d.pos[0] + ',' + d.pos[1] + ')。已收 ' + cnt + '/6。';
        info.targetLabel = '伪装村民（' + d.name + '）';
        beaconOnNpc(g, info, 'demon_' + d.key, d.mapId, d.pos[0], d.pos[1]);
        const key = d.key;
        info.actionLabel = '寻路照出 ' + d.name + '（' + cnt + '/6）';
        info.action = () => goNpc(g, H, n => n.eventKey === 'demon_' + key, d.mapId, d.pos[0], d.pos[1] + 3);
        info.action2Label = '使用照妖镜菜单';
        info.action2 = () => SE.onUseKeyItem(ITEM.ZHAOYAOJING, { game: g });
      }
    } else if (stage === 3) {
      info.title = '梅山追猴精 · 水帘洞结美猴王';
      if (!g.flags.ch3_houjing_fled) {
        info.objectiveShort = '3-4 梅山追凶：击败猴精逼其现形';
        info.desc = '六只变化村民全已收服！第七怪【猴精】正在梅山深处（地图150）坐标 (15,4) 的山道旁。与他对话交战将其击败，看它往哪里逃！';
        info.targetLabel = '梅山猴精'; beaconOnNpc(g, info, 'houjing_ch3', M.MEISHAN_MT, 15, 4);
        info.actionLabel = '寻路挑战梅山猴精';
        info.action = () => goNpc(g, H, 'houjing_ch3', M.MEISHAN_MT, 15, 8);
        info.action2Label = '神行到猴精跟前';
        info.action2 = () => g.teleportToMap(M.MEISHAN_MT, 15, 7, 5, true);
      } else {
        info.objectiveShort = '3-4 水帘洞：战胜美猴王领筋斗云';
        info.desc = '猴精被打得落荒而逃，窜回了花果山【水帘洞】（地图151）！追进水帘洞（坐标 40,12 美猴王 NPC 立牌前），与【美猴王】过招切磋（此战硬碰硬无秘宝盾），战后它会替你严惩猴精并相赠【筋斗云】！';
        info.targetLabel = '美猴王'; beaconOnNpc(g, info, 'wukong_main', M.SHUILIAN_CAVE, 40, 12);
        info.actionLabel = '神行寻路挑战美猴王';
        info.action = () => goNpc(g, H, n => n.eventKey === 'wukong_main', M.SHUILIAN_CAVE, 40, 16);
        info.action2Label = '神行直达孙悟空跟前';
        info.action2 = () => g.teleportToMap(M.SHUILIAN_CAVE, 40, 14, 5, true);
      }
    } else if (stage === 4) {
      info.title = '万沙惊变 · 黑云劫走姜太公生魂';
      info.objectiveShort = '3-5 前往万沙镇：触发落魂妖风剧情';
      info.desc = '梅山事了，你们准备借道万沙镇北上朝歌。然而镇口一场诡异的黑云即将改写行程……（姜子牙将在此剧情真实离队住进万沙镇医馆，需找到落魂台的【稻草人】为他招魂才能归队！）';
      info.targetMap = M.WANSHA_TOWN; info.targetLabel = '万沙镇';
      info.actionLabel = '前往万沙镇触发劫魂剧情';
      info.action = () => { g.teleportToMap(M.WANSHA_TOWN, 19, 28, 5, true); };
      info.action2Label = '直接触发剧情演出';
      info.action2 = () => { triggerWanshaSoulCinematic(g); };
    } else if (stage === 5) {
      info.title = '太极补断桥 · 落魂台寻草人';
      if (!g.flags.ch3_met_yuanshi) {
        info.objectiveShort = '3-6 昆仑问师：寻元始天尊查魂踪';
        info.desc = `姜子牙法体躺在万沙镇医馆（当前队伍 ${(g.party || []).map(m => m.name).join('、')}，共 ${g.party.length} 人）。医馆道士提示可去昆仑山找姜子牙的师父元始天尊打探生魂下落。前往昆仑山道观（地图165）与【元始天尊】对话。`;
        info.targetLabel = '昆仑元始天尊'; beaconOnNpc(g, info, 'yuanshi_ch3', M.KUNLUN_TEMPLE, 14, 9);
        info.actionLabel = '神行寻路元始天尊';
        info.action = () => goNpc(g, H, n => n.eventKey === 'yuanshi_ch3', M.KUNLUN_TEMPLE, 14, 12);
        info.action2Label = '先问医馆道士线索';
        info.action2 = () => goNpc(g, H, n => n.eventKey === 'wansha_daoist', M.WANSHA_CLINIC, 3, 9);
      } else if (!g.flags.ch3_bridge_fixed) {
        info.title = g.flags.ch3_got_taiji || hasItem(g, ITEM.TAIJITU) ? '落魂台断桥 · 太极图补桥' : '玄都云访老子 · 借太极图';
        if (!(g.flags.ch3_got_taiji || hasItem(g, ITEM.TAIJITU))) {
          info.objectiveShort = '3-6 借太极图：玄都云道观访老子';
          info.desc = '元始天尊指点：姜子牙的生魂被困在草人上，去玄都云道观（地图167）找【老子】求【太极图】！太极图能定住落魂台断桥，让你过桥取回拘魂的草人。';
          info.targetLabel = '玄都云老子'; beaconOnNpc(g, info, 'laozi_ch3', M.XUANDU_TEMPLE, 7, 4);
          info.actionLabel = '神行寻路老子';
          info.action = () => goNpc(g, H, n => n.eventKey === 'laozi_ch3', M.XUANDU_TEMPLE, 7, 8);
          info.action2Label = '直达老子跟前';
          info.action2 = () => g.teleportToMap(M.XUANDU_TEMPLE, 7, 6, 5, true);
        } else {
          info.objectiveShort = '3-6 补断桥：在落魂台使用太极图';
          info.desc = '太极图到手！前往北面落魂台（地图169）找到断掉的木桥，靠近调查选择使用【太极图】修补（太极图将融入仙桥消耗），也可以在行囊直接使用【太极图】一键神行补桥！';
          info.targetMap = M.LUOHUN_ALTAR; info.targetLabel = '落魂台断桥';
          if (g.mapId === M.LUOHUN_ALTAR) { const sp = bridgeSpot(g); info.wx = sp.x; info.wz = sp.z; }
          info.actionLabel = '前往断桥调查修补';
          info.action = () => goPoint(g, H, M.LUOHUN_ALTAR, 7, 10);
          info.action2Label = '直接用太极图补桥';
          info.action2 = () => SE.onUseKeyItem(ITEM.TAIJITU, { game: g });
        }
      } else {
        info.title = '落魂台 · 取下拘魂稻草人';
        info.objectiveShort = '3-6 调查草人：拾取招魂媒介';
        info.desc = '断桥已被太极图修复（story552）！穿过仙桥，调查落魂台供台上的【草人】（原版地图物件坐标附近 7,7），即可取下拘住姜太公生魂的【稻草人】！';
        info.targetMap = M.LUOHUN_ALTAR; info.targetLabel = '落魂台草人';
        if (g.mapId === M.LUOHUN_ALTAR) { const gp = grassSpot(g); info.wx = gp.x; info.wz = gp.z; }
        info.actionLabel = '寻路到草人前调查';
        info.action = () => goPoint(g, H, M.LUOHUN_ALTAR, 7, 7);
        info.action2Label = '传送草人旁直接取';
        info.action2 = () => g.teleportToMap(M.LUOHUN_ALTAR, 7, 8, 5, true);
      }
    } else if (stage === 6) {
      info.title = '医馆招魂 · 姜太公复活归队';
      info.objectiveShort = '3-7 草人招魂：还姜太公生魂';
      info.desc = '稻草人已在手（使用后按剧情消耗）！回万沙镇医馆（160）与姜子牙法体对话、靠近法体调查，或在行囊直接使用【稻草人】，即可招回姜太公魂魄让他恢复原等级与装备归队！';
      info.targetMap = M.WANSHA_CLINIC; info.targetLabel = '姜子牙法体(医馆)';
      if (g.mapId === M.WANSHA_CLINIC) { const bp = tileWorld(g, 3, 7); info.wx = bp.x; info.wz = bp.z; }
      info.actionLabel = '神行去医馆为太公招魂';
      info.action = () => goNpc(g, H, n => n.eventKey === 'jiang_body_clinic', M.WANSHA_CLINIC, 4, 9);
      info.action2Label = '直接用稻草人招魂';
      info.action2 = () => SE.onUseKeyItem(ITEM.CAOREN, { game: g });
    } else if (stage === 7) {
      info.title = '灵霄借信 · 定风珠破青龙妖风';
      if (!hasItem(g, ITEM.DINGFENGZHU)) {
        if (!hasItem(g, ITEM.XIN)) {
          info.title = '定风珠前奏 · 崆峒求推荐信';
          info.objectiveShort = '3-8 求借定风：向灵霄真人取信';
          info.desc = '前往朝歌必经青龙关，而青龙关妖风非【定风珠】不能定（原版 story465/429）。先去崆峒山道观（地图179）找【灵霄真人】取一封给度厄真人的【信】。';
          info.targetLabel = '灵霄真人'; beaconOnNpc(g, info, 'lingxiao_ch3', M.KONGTONG_TEMPLE, 7, 4);
          info.actionLabel = '神行寻路灵霄真人';
          info.action = () => goNpc(g, H, n => n.eventKey === 'lingxiao_ch3', M.KONGTONG_TEMPLE, 7, 8);
          info.action2Label = '直达灵霄殿前';
          info.action2 = () => g.teleportToMap(M.KONGTONG_TEMPLE, 7, 6, 5, true);
        } else {
          info.title = '九鼎借珠 · 度厄真人赠定风珠';
          info.objectiveShort = '3-8 借定风珠：携信见度厄真人';
          info.desc = '已带上灵霄真人的【信】！去九鼎山道观（地图153）与【度厄真人】对话，交出信（信消耗）即可借到【定风珠】（借珠时别忘记度厄真人那句“记得要还我”——归还还有厚礼！）。';
          info.targetLabel = '度厄真人'; beaconOnNpc(g, info, 'due_c3', M.JIUDING_TEMPLE, 13, 9);
          info.actionLabel = '神行寻路度厄真人借珠';
          info.action = () => goNpc(g, H, n => n.eventKey === 'due_c3', M.JIUDING_TEMPLE, 13, 13);
          info.action2Label = '直达度厄殿前';
          info.action2 = () => g.teleportToMap(M.JIUDING_TEMPLE, 13, 11, 5, true);
        }
      } else {
        info.title = '青龙关妖风 · 定风珠开道';
        info.objectiveShort = '3-8 祭定风珠：吹散青龙关妖风';
        info.desc = '【定风珠】已在囊中！前往青龙关第一层（地图180），找到挡在上二层楼梯前那团青色旋转的【妖风屏障】靠近调查，或在行囊直接使用【定风珠】——吹散妖风开启上楼通路（定风珠不消耗）！';
        info.targetMap = M.QINGLONG_1; info.targetLabel = '青龙关妖风';
        if (g.mapId === M.QINGLONG_1) { const sp = windSpot(g); info.wx = sp.x; info.wz = sp.z; }
        info.actionLabel = '前往青龙关妖风屏障';
        info.action = () => goPoint(g, H, M.QINGLONG_1, 30, 13);
        info.action2Label = '直接使用定风珠破风';
        info.action2 = () => SE.onUseKeyItem(ITEM.DINGFENGZHU, { game: g });
      }
    } else if (stage === 8) {
      info.title = '青龙二层 · 忠魂绝响战闻太师';
      info.objectiveShort = '3-9 决战闻太师：清除朝歌最后屏障';
      info.desc = '妖风已破，通往二层的台阶已开！登临青龙关第二层（181）与殷商太师【闻太师】对话决战（原版 story467/B#113）。闻太师全凭一身盖世武勇（无秘宝盾），用你们四人全力与他堂堂正正一战！（若你第二章彩蛋已击败过他，此节点已自动达成。）';
      info.targetLabel = '闻太师'; beaconOnNpc(g, info, 'wentai_bonus', M.QINGLONG_2, 13, 9);
      info.actionLabel = '神行上楼寻闻太师';
      info.action = () => goNpc(g, H, n => n.eventKey === 'wentai_bonus' || (n.name || '').indexOf('闻太师') !== -1, M.QINGLONG_2, 13, 13);
      info.action2Label = '神行直达二层闻太师前';
      info.action2 = () => g.teleportToMap(M.QINGLONG_2, 13, 12, 5, true);
    } else if (stage === 9) {
      info.title = '群仙祝福与决战三宝整备';
      const needB = !g.flags.ch3_blessing;
      const needH = !(g.flags.ch3_has_xuehulu || hasItem(g, ITEM.XUEHULU) || g.flags.got_item_127);
      const needJ = !(g.flags.ch3_has_jiulongzhao || hasItem(g, ITEM.JIULONGZHAO));
      info.objectiveShort = '3-10 整备：祝福' + (needB ? '×' : '✓') + ' 血葫芦' + (needH ? '×' : '✓') + ' 九龙罩' + (needJ ? '×' : '✓');
      info.desc = '决战朝歌前的最后整备（三件事可任意顺序完成）：①去践行洞窟（206）找【太乙真人】领八仙祝福（全队永久伤害+15%、受伤-12%）并打听秘宝线索；②去旋涡海洞一层（204）开启东南角 (49,16) 原生宝箱取妲己克星【血葫芦】；③去浮游仙宫（234）找【玉鼎真人】领纣王克星【九龙罩】。另外确认背包有【捆妖绳】（114，第二章山洞宝箱）对付朝歌三妖！' + (hasItem(g, ITEM.KUNYAO) ? '（你已持有捆妖绳）' : '（警告：你背包暂无捆妖绳114，可去第二章女儿村北边山洞92 (51,14) 宝箱补取！）');
      if (needB) {
        info.targetLabel = '践行洞窟太乙真人'; beaconOnNpc(g, info, 'taiyi_blessing', M.ZHANXING_CAVE, 23, 15);
        info.actionLabel = '去领八仙群仙祝福';
        info.action = () => goNpc(g, H, n => n.eventKey === 'taiyi_blessing', M.ZHANXING_CAVE, 22, 18);
      } else if (needH) {
        info.targetMap = M.SWIRL_CAVE_1; info.targetLabel = '血葫芦宝箱(49,16)';
        if (g.mapId === M.SWIRL_CAVE_1) { const wp = tileWorld(g, 49, 16); info.wx = wp.x; info.wz = wp.z; }
        info.actionLabel = '去开宝箱取血葫芦';
        info.action = () => goPoint(g, H, M.SWIRL_CAVE_1, 49, 16);
      } else {
        info.targetLabel = '玉鼎真人（九龙罩）'; beaconOnNpc(g, info, 'yuding_jiulong', M.FLOATING_PALACE, 7, 4);
        info.actionLabel = '去向玉鼎真人领九龙罩';
        info.action = () => goNpc(g, H, n => n.eventKey === 'yuding_jiulong', M.FLOATING_PALACE, 7, 9);
      }
      if (needB && needH) {
        info.action2Label = '直接寻血葫芦宝箱';
        info.action2 = () => goPoint(g, H, M.SWIRL_CAVE_1, 49, 16);
      } else if (!needH && needJ) {
        info.action2Label = '神行去浮游仙宫';
        info.action2 = () => goNpc(g, H, n => n.eventKey === 'yuding_jiulong', M.FLOATING_PALACE, 7, 9);
      } else {
        info.action2Label = '神行传送（自由选图）';
        info.action2 = () => g.ui.openTeleportMenu(g);
      }
    } else if (stage === 10) {
      info.title = '朝歌幻局 · 连破三妖与轩辕坟灭妲己';
      if (!g.flags.ch3_court_confronted) {
        info.objectiveShort = '3-11 朝歌大殿：戳穿妲己美人计';
        info.desc = '大军兵临朝歌！潜入【朝歌底层大殿三层】（地图213），与正中央那位假装可怜的【妲己】（坐标12,8）对话——备好你的【捆妖绳】，她手下的稚鸡精与琵琶精可不欢迎你们！';
        info.targetLabel = '妲己（大殿）'; beaconOnNpc(g, info, 'chaoge_daji', M.CHAOGE_3F, 12, 8);
        info.actionLabel = '神行寻路与妲己对峙';
        info.action = () => goNpc(g, H, n => n.eventKey === 'chaoge_daji', M.CHAOGE_3F, 12, 12);
        info.action2Label = '直达大殿妲己跟前';
        info.action2 = () => g.teleportToMap(M.CHAOGE_3F, 12, 10, 5, true);
      } else if (!g.flags.ch3_zhiji_defeated) {
        info.objectiveShort = '3-11 第一妖：捆妖绳破稚鸡精';
        info.desc = '对峙已开！与左前方【稚鸡精】（11,7）交战。她妖光护体普通攻击仅 8% 伤害，开战后在战斗「道具」中祭出【捆妖绳】（114）破防（不消耗），再把她打倒！';
        info.targetLabel = '稚鸡精(11,7)'; beaconOnNpc(g, info, 'chaoge_zhiji', M.CHAOGE_3F, 11, 7);
        info.actionLabel = '寻路挑战稚鸡精';
        info.action = () => goNpc(g, H, n => n.eventKey === 'chaoge_zhiji', M.CHAOGE_3F, 11, 10);
        info.action2Label = '直达稚鸡精跟前';
        info.action2 = () => g.teleportToMap(M.CHAOGE_3F, 11, 9, 5, true);
      } else if (!g.flags.ch3_pipa2_defeated) {
        info.objectiveShort = '3-11 第二妖：再胜琵琶精';
        info.desc = '稚鸡精已伏诛！妲己尖叫着让三妹报仇——与右前方刚现身的【琵琶精】（13,7）对话开战，同样先用【捆妖绳】破防（她的克星也是捆妖绳，原版 story499），再合力击败！';
        info.targetLabel = '琵琶精(13,7)'; beaconOnNpc(g, info, 'chaoge_pipa', M.CHAOGE_3F, 13, 7);
        info.actionLabel = '寻路迎战琵琶精';
        info.action = () => goNpc(g, H, n => n.eventKey === 'chaoge_pipa', M.CHAOGE_3F, 13, 10);
        info.action2Label = '直达琵琶精跟前';
        info.action2 = () => g.teleportToMap(M.CHAOGE_3F, 13, 9, 5, true);
      } else {
        info.objectiveShort = '3-11 追杀：轩辕坟血葫芦灭妲己';
        info.desc = '妲己连失左右护法逃往城北【轩辕坟密室】（地图222）老巢（坐标7,8）！追过去与她决战：她有九尾狐火护体，用【血葫芦】（在「道具」中使用，对应原版 mibaoid=127）破她的狐火，彻底终结祸国妖妃！';
        info.targetLabel = '轩辕坟老巢妲己'; beaconOnNpc(g, info, 'daji_xuanyuan', M.XUANYUAN_TOMB, 7, 8);
        info.actionLabel = '追杀至轩辕坟战妲己';
        info.action = () => goNpc(g, H, n => n.eventKey === 'daji_xuanyuan', M.XUANYUAN_TOMB, 7, 11);
        info.action2Label = '神行直达密室妲己前';
        info.action2 = () => g.teleportToMap(M.XUANYUAN_TOMB, 7, 10, 5, true);
      }
    } else if (stage === 11) {
      info.title = '伐纣终章 · 九龙神火灭暴君';
      info.objectiveShort = '3-12 大结局：以九龙罩困杀纣王';
      info.desc = '妲己已死，商朝最后的屏障只剩皇宫最深处的【纣王】（朝歌中心大殿四层 218，坐标 14,7）！他真龙气运加身刀枪难入，开战后先用玉鼎真人赠的【九龙罩】困他于神火（对应原版 story514/608），然后四人合力灭商——迎接封神大结局！';
      info.targetLabel = '纣王'; beaconOnNpc(g, info, 'zhouwang', M.ZHOUWANG_4F, 14, 7);
      info.actionLabel = '直上大殿四层决战纣王';
      info.action = () => goNpc(g, H, n => n.eventKey === 'zhouwang', M.ZHOUWANG_4F, 14, 11);
      info.action2Label = '神行直达纣王座前';
      info.action2 = () => g.teleportToMap(M.ZHOUWANG_4F, 14, 10, 5, true);
    } else {
      info.title = '全剧终 · 封神大劫圆满落幕';
      info.objectiveShort = '全三章通关 · 自由云游 259 图';
      info.desc = '恭喜！你已击败纣王完成全剧主线！四人小队完整保留在你的存档里。现在可以自由探索全部 259 张地图、收齐隐藏发光点、挑战十殿剩余阎罗、黑白牛工作室彩蛋战，或重装再玩一遍你的封神传说！';
      info.targetMap = g.mapId;
      info.actionLabel = '重温通关结算画面';
      info.action = () => showEndingOverlay(g);
      info.action2Label = '神行探索 259 图';
      info.action2 = () => g.ui.openTeleportMenu(g);
    }
    return info;
  }
  C3.computeStage = computeCh3Stage;
  C3.computeCh3Stage = computeCh3Stage;

  // ---------------- 支线：定风珠借还 + 和乐村原生三处隐藏点 ----------------
  const HELE_KEYS = (D.boxes[String(M.HELE_VILLAGE)] || []).map((b, i) => 'box_' + M.HELE_VILLAGE + '_' + b.x + '_' + b.y + '_' + i);
  function heleTakenCount(g) {
    // 若当前正处和乐村，结合内存中已拾取状态统计；切图后依据 flags 持久记录
    const local = (g.mapId === M.HELE_VILLAGE && g.hiddens) ? g.hiddens.filter(h => h.obj.taken || g.flags[h.key]).length : 0;
    const byFlag = HELE_KEYS.filter(k => g.flags[k]).length;
    return Math.max(local, byFlag);
  }

  function checkCh3SideRewards(g) {
    const q = (g.player && g.player.qs) || null;
    const pushTitle = t => {
      if (q) { if (!q.titles.includes(t)) q.titles.push(t); g.player.title = t; }
    };
    if (g.flags.ch3_wukong_done && !g.flags.ch3_seven_title_given) {
      g.flags.ch3_seven_title_given = 1; pushTitle('梅山降妖人');
      g.ui.toast('支线称号达成：七怪伏诛，获称号「梅山降妖人」！', 3600);
    }
    if (heleTakenCount(g) >= 3 && !g.flags.ch3_hele_rewarded) {
      g.flags.ch3_hele_rewarded = 1;
      g.player.money = (g.player.money || 0) + 200;
      pushTitle('和乐寻宝人');
      FS.Audio.sfx('victory');
      g.ui.toast('和乐村三处秘藏尽数找到！银两 +200，获称号「和乐寻宝人」！', 4200);
      g.updateHUD(); g.saveNow();
    }
    if (g.flags.ch3_zhouwang_defeated && !g.flags.ch3_final_title_given) {
      g.flags.ch3_final_title_given = 1; pushTitle('伐纣封神');
      g.ui.toast('传说加冕：获得终极称号「伐纣封神」！', 4200);
    }
  }

  C3.hasDingfeng = g => hasItem(g, ITEM.DINGFENGZHU);
  C3.sideExtra = function (g) {
    const r1 = g.flags.ch3_returned_dingfeng ? '✅ 已归还定风珠，仙缘圆满（得银两800+灵药）'
      : (hasItem(g, ITEM.DINGFENGZHU) ? (g.flags.ch3_wind_calmed ? '🟡 定风珠已用过，可去九鼎山归还领厚礼' : '🔵 定风珠在身，先去青龙关破妖风后可归还') : '未借珠（可先找灵霄真人取信再向度厄借珠）');
    const hCount = heleTakenCount(g);
    const r2 = (g.flags.ch3_hele_rewarded || hCount >= 3) ? '✅ 和乐村三处秘藏已寻齐（奖励已领）' : '和乐村发光点：已寻 ' + hCount + '/3（地图170西北侧竹林小屋角落 (7,29)/(7,30)/(7,35)）';
    return { side1Text: '定风珠借还：' + r1, side2Text: r2 };
  };

  C3.doSide1Action = function (g, H) {
    H = H || { guideToNpc, guideToPoint };
    if (g.flags.ch3_returned_dingfeng) { g.ui.toast('定风珠借还仙缘已完成！'); return; }
    if (hasItem(g, ITEM.DINGFENGZHU)) {
      if (g.flags.ch3_wind_calmed) goNpc(g, H, n => n.eventKey === 'due_c3', M.JIUDING_TEMPLE, 13, 13);
      else goPoint(g, H, M.QINGLONG_1, 30, 13);
    } else {
      goNpc(g, H, n => n.eventKey === 'lingxiao_ch3', M.KONGTONG_TEMPLE, 7, 8);
    }
  };
  C3.doSide2Action = function (g, H) {
    H = H || { guideToPoint };
    if (heleTakenCount(g) >= 3) { g.ui.toast('和乐村三处秘藏都已找到了！'); return; }
    const boxes = D.boxes[String(M.HELE_VILLAGE)] || [];
    let nextPt = null;
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      const k = 'box_' + M.HELE_VILLAGE + '_' + b.x + '_' + b.y + '_' + i;
      if (!g.flags[k]) { nextPt = [b.x, b.y]; break; }
    }
    if (!nextPt) nextPt = [7, 29];
    goPoint(g, H, M.HELE_VILLAGE, nextPt[0], nextPt[1]);
  };

  // 保存队伍原等级装备快照辅助校验：供 E2E 与玩家存档参考
  C3.snapshotParty = g => (g.party || []).map(m => ({ id: m.id, lv: m.lv, exp: m.exp, weapon: m.weapon }));
  C3.hasPartyMember = (g, id) => inParty(g, id);

  FS.Chapter3 = C3;
  C3.questDef = {
    id: 'ch3',
    title: '第三章 · 伐纣封神 朝歌终章',
    totalSteps: TOTAL_STEPS,
    completeToast: '第三章「伐纣封神 · 朝歌终章」圆满通关！',
    isUnlocked: g => !!g.flags.chapter2_complete,
    computeStage: computeCh3Stage,
    getInfo: buildCh3Info,
    sideSummary: g => C3.sideExtra(g),
    onUpdate: (g, dt) => {
      C3._updAcc = (C3._updAcc || 0) + (dt || 0.016);
      if (C3._updAcc < 0.2) return;
      C3._updAcc = 0;
      if (g && g.state === 'field') { ensureScene(g, false); checkCh3SideRewards(g); }
    }
  };

  FS.QUEST_CHAPTER_DEFS = FS.QUEST_CHAPTER_DEFS || [];
  FS.QUEST_CHAPTER_DEFS.push(C3.questDef);
})();
