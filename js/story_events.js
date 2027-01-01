/* FS.StoryEvents：数据驱动剧情事件（onTalk / onEnterMap / onUseKeyItem）+ 链式动作 + 固定 Boss 战 + 秘宝破防铺路 */
(function () {
  'use strict';
  const FS = window.FS;
  const D = FS.DATA;

  // 地图与关键道具映射表（显式注明原版数据对应关系与命名差异）
  const MAP_IDS = {
    CHENTANG_HOME: 1,        // 陈塘关（哪吒家，李靖 x9,y16；殷氏 x8,y16）
    CHENTANG_VILLAGE: 2,     // 陈塘村（武器店6 / 防具店4 / 百货店5 均由此进屋）
    WEAPON_SHOP: 6,          // 陈塘村武器店
    ARMOR_SHOP: 4,           // 陈塘村防具店
    GENERAL_SHOP: 5,         // 陈塘村百货店
    BEIHAI_PALACE: 12,       // 北海龙宫（一层，经 (5,6) 传送门到二层）
    BEIHAI_INNER: 13,        // 北海龙宫二层（原数据含定海珠宝箱 (2,3) 与战败台词 NPC；原版 story47 北海龙王战文本未挂载 NPC，由本模块运行时注入 Boss NPC）
    DONGHAI_PALACE: 14,      // 东海龙宫（原数据含东海龙王 NPC 名「东海龙宫东海龙王」at (13,3)，story 54/altStory 613）
    XINYUE_ISLAND: 15,       // 新月岛迷宫（含原版「新月岛迷宫小龙女」NPC at (3,6)）
    SEA_FLOOR: 245,          // 海底（水下枢纽：warp(29,3)->北海龙宫12，warp(49,21)->东海龙宫14，多条水路通世界地图255）
    WORLD_MAP: 255,          // 世界地图15（含新月岛入口 (31,25)/(34,17)）
    SHIQUAN_VALLEY: 44       // 石泉谷（静立回血神泉所在地）
  };
  const ITEM_IDS = {
    HERB: 93, QI_HERB: 97, ANTIDOTE: 105, // 药草 / 香草(回mp) / 牛黄丸(解毒)
    DINGHAIZHU: 108                        // 定海珠（type=1 秘宝；原版描述即“在海底旋涡前使用”，宝箱原版位于地图13 (2,3)）
  };

  function makeBossConfigs() {
    return {
      beihai_king: {
        id: 'beihai_king', name: '北海龙王', sourceMonsterId: 16,
        balanceNote: '参考 FS.DATA.monsters[16]（原版 HP200/ATK31/DEF23）按 Lv.6–8 单人/小队流程缩放平衡',
        bannerText: '北 海 龙 王', cannotEscape: true, hideNpcOnWin: true,
        enemies: [{ monsterId: 16, name: '北海龙王', hp: 110, atk: 11, def: 10, exp: 150, money: 180, isMainBoss: true }],
        exp: 130, money: 180,
        introLines: [
          { speaker: '北海龙王', text: '好小子，竟然闯我北海龙宫、偷我龙宫秘宝！今儿个非教训你不可！' },
          { speaker: '哪吒', text: '要拿定海珠平海底漩涡，救一方百姓！得罪了，龙王！' }
        ],
        phase2Threshold: 0.5, phase2AtkBuff: 1.12,
        phase2Lines: [{ speaker: '北海龙王', text: '小娃娃倒有些本事！看本王翻江倒海——' }]
      },
      xinYue_trial: {
        id: 'xinYue_trial', name: '新月岛解围战', sourceMonsterIds: [3, 2],
        balanceNote: '固定解围战：两只低阶海怪，不逃跑，支持多角色回合',
        bannerText: '新 月 岛 解 围', cannotEscape: true, hideNpcOnWin: false,
        enemies: [
          { monsterId: 3, name: '袭岛海怪', hp: 46, atk: 11, def: 8, exp: 40, money: 30, isMainBoss: true },
          { monsterId: 2, name: '巡海虾精', hp: 36, atk: 10, def: 6, exp: 30, money: 25, isMainBoss: false }
        ],
        exp: 80, money: 60,
        introLines: [
          { speaker: '小龙女', text: '哼，哪里来的海妖，竟敢在新月岛撒野——咦，你是陈塘关的哪吒？' },
          { speaker: '哪吒', text: '小龙女小心！这几只妖孽交给我，我们联手退敌！' }
        ]
      },
      donghai_king: {
        id: 'donghai_king', name: '东海龙王', sourceMonsterId: 22,
        balanceNote: '参考 FS.DATA.monsters[22]（原版 HP400/ATK40/DEF35）平衡为多角色第一章终盘 Boss，附水幕护盾',
        bannerText: '东 海 龙 王', cannotEscape: true, hideNpcOnWin: true,
        guestMemberId: 'xiaolongnv', // 助战 guest：战后 1-6 才正式写入 party[]（原版剧情 55–58 小龙女助哪吒战父）
        enemies: [{ monsterId: 22, name: '东海龙王', hp: 265, atk: 18, def: 16, exp: 320, money: 320, isMainBoss: true, poisonOnHitChance: 0.25 }],
        exp: 320, money: 320,
        shield: {
          active: true, breakItemName: '定海珠', breakItemId: 108, damageScale: 0.15,
          hintText: '敌人护体水幕极厚，需以定海珠破法！（在「道具」中使用定海珠，未破防普攻仅15%伤害）'
        },
        introLines: [
          { speaker: '东海龙王', text: '哪吒！闯我东海、伤我水族，今天叫你有来无回！' },
          { speaker: '小龙女', text: '爹爹，莫要再执迷不悟！哪吒哥哥，我来助你——小心爹爹的水幕护身，需以定海珠破之！' }
        ],
        phase2Threshold: 0.5, phase2AtkBuff: 1.12,
        phase2Lines: [
          { speaker: '东海龙王', text: '可恶……竟把本王逼到这般田地！四海之怒，给我起！' },
          { speaker: '小龙女', text: '爹爹攻势更急了，哪吒哥哥小心！交给我恢复气血！' }
        ]
      }
    };
  }

  const StoryEvents = FS.StoryEvents = {
    MAP_IDS, ITEM_IDS,
    bosses: makeBossConfigs(),
    MAPPING_NOTES: [
      '北海龙宫匹配 id=12，二层 id=13；东海龙宫 id=14；新月岛 id=15（新月岛迷宫）；海底 id=245 为水下枢纽（连接 12 与 14）；石泉谷 id=44。',
      '定海珠为 D.items[108]（type=1 秘宝，不可消耗），原版地图13宝箱(2,3)亦含 108，本系统同时兼容 Boss 奖励与宝箱拾取。',
      '原版 D.story[47]（北海龙王开战）与 [50]/[51]（小龙女相关战）存在文本，但对应 NPC 未写入 D.npcs，故在地图13由运行时注入事件 NPC「北海龙王」（sprite npc011），不改 FS.DATA。',
      '东海龙王 NPC 使用原数据地图14「东海龙宫东海龙王」(13,3)；1-5 由小龙女以 guestMemberId 助战（与原版55–58助战剧情呼应），战后 1-6 recruitMember 正式加入 party[]。'
    ],

    events: [],
    bossesExtra: {},
    game: null,
    _queue: Promise.resolve(),
    activeIds: new Set(),
    _sceneObjects: [],
    _vortexGroup: null,
    _portalGroup: null,
    _vortexPos: null,
    _log: [],

    extraSpawns: [],
    mapNpcDirectives: [],
    registerBoss(id, cfg) { this.bosses[id] = cfg; if (cfg && !cfg.id) cfg.id = id; return cfg; },
    registerSpawn(def) { if (def && def.mapId && def.eventKey) this.extraSpawns.push(def); return def; },
    registerNpcDirective(def) { if (def) this.mapNpcDirectives.push(def); return def; },

    _enqueue(fn) {
      const next = this._queue.catch(() => {}).then(fn);
      this._queue = next.catch(() => {});
      return next;
    },

    register(def) { if (def && def.id) this.events.push(def); return def; },

    _matchesNpcKey(npcKeySpec, actual) {
      if (!npcKeySpec || !actual) return false;
      const specs = Array.isArray(npcKeySpec) ? npcKeySpec : [npcKeySpec];
      return specs.some(k => typeof k === 'string' && k && (actual === k || (k.length >= 2 && actual.indexOf(k) !== -1)));
    },

    _matchOneNpcPos(posSpec, npc) {
      if (!npc || !posSpec) return false;
      const tx = +posSpec[0], ty = +posSpec[1];
      if (npc.data && +npc.data.x === tx && +npc.data.y === ty) return true;
      if (+npc.baseX === tx && +npc.baseY === ty) return true;
      return false;
    },

    _matchesNpcPos(posSpec, npc) {
      if (!npc || !posSpec) return false;
      const list = (Array.isArray(posSpec[0]) ? posSpec : [posSpec]);
      return list.some(p => this._matchOneNpcPos(p, npc));
    },

    _eventMatches(ev, type, mapId, key, itemId, g, npc) {
      if (ev.trigger !== type) return false;
      if (ev.mapId != null && +ev.mapId !== +mapId) return false;
      if (ev.mapIds && ev.mapIds.indexOf(+mapId) === -1) return false;
      if (type === 'onTalk') {
        const posOk = ev.npcPos ? this._matchesNpcPos(ev.npcPos, npc) : false;
        const keyOk = ev.npcKey ? this._matchesNpcKey(ev.npcKey, key) : false;
        if (ev.npcPos || ev.npcKey) { if (!(posOk || keyOk)) return false; }
        else return false;
      }
      if (type === 'onUseKeyItem' && +ev.itemId !== +itemId) return false;
      if (ev.unlessFlag && g.flags[ev.unlessFlag]) return false;
      if (ev.requiresFlags) for (const k of Object.keys(ev.requiresFlags)) if (g.flags[k] !== ev.requiresFlags[k]) return false;
      if (ev.minMainStage != null && FS.Quest && FS.Quest.computeStage && FS.Quest.computeStage(g) < ev.minMainStage) return false;
      if (ev.condition && !ev.condition(g, npc)) return false;
      return true;
    },

    hasExclusiveTalkEvent(mapId, npc, context) {
      const g = context && context.game || this.game || window.Game;
      if (!g || !npc) return false;
      const key = npc.eventKey || npc.name;
      return this.events.some(ev => ev.exclusive && this._eventMatches(ev, 'onTalk', mapId, key, null, g, npc));
    },

    onTalk(mapId, npcKey, context) {
      const g = context && context.game || this.game || window.Game;
      if (!g) return Promise.resolve(false);
      this.game = g;
      const npc = context && context.npc;
      const key = typeof npcKey === 'object' && npcKey ? (npcKey.eventKey || npcKey.name) : (npcKey || (npc && (npc.eventKey || npc.name)));
      const matches = this.events.filter(ev => this._eventMatches(ev, 'onTalk', mapId, key, null, g, npc));
      if (!matches.length) return Promise.resolve(false);
      return this._enqueue(async () => {
        for (const ev of matches) {
          if (!this._eventMatches(ev, 'onTalk', mapId, key, null, g, npc) || this.activeIds.has(ev.id)) continue;
          this.activeIds.add(ev.id);
          try {
            this._log.push({ type: 'onTalk', eventId: ev.id, mapId: +mapId, key, ts: Date.now() });
            await this.runActions(g, ev.actions || [], { game: g, event: ev, npc: context && context.npc, npcKey: key });
            this.applyMapNpcDirectives(g, +mapId);
          } finally { this.activeIds.delete(ev.id); }
        }
        return true;
      });
    },

    onEnterMap(mapId, context) {
      const g = context && context.game || this.game || window.Game;
      if (!g) return Promise.resolve(false);
      this.game = g;
      const matches = this.events.filter(ev => this._eventMatches(ev, 'onEnterMap', mapId, null, null, g));
      if (!matches.length) return Promise.resolve(false);
      return this._enqueue(async () => {
        for (const ev of matches) {
          if (!this._eventMatches(ev, 'onEnterMap', mapId, null, null, g) || this.activeIds.has(ev.id)) continue;
          this.activeIds.add(ev.id);
          try {
            this._log.push({ type: 'onEnterMap', eventId: ev.id, mapId: +mapId, ts: Date.now() });
            await this.runActions(g, ev.actions || [], { game: g, event: ev });
          } finally { this.activeIds.delete(ev.id); }
        }
        return true;
      });
    },

    onUseKeyItem(itemId, context) {
      const g = context && context.game || this.game || window.Game;
      this.game = g;
      if (!g) return Promise.resolve(false);
      const it = D.items[String(itemId)] || { id: itemId, name: String(itemId) };
      const ctx = Object.assign({ game: g, item: it }, context || {});

      return this._enqueue(async () => {
        if (it.id === ITEM_IDS.DINGHAIZHU || it.name === '定海珠') {
          return this._useDinghaizhu(g, ctx);
        }
        const matches = this.events.filter(ev => this._eventMatches(ev, 'onUseKeyItem', g.mapId, null, it.id, g));
        for (const ev of matches) {
          if (this.activeIds.has(ev.id)) continue;
          this.activeIds.add(ev.id);
          try {
            this._log.push({ type: 'onUseKeyItem', itemId: it.id, mapId: +g.mapId, eventId: ev.id, ts: Date.now() });
            await this.runActions(g, ev.actions || [], { game: g, event: ev, item: it });
          } finally { this.activeIds.delete(ev.id); }
        }
        if (!matches.length) g.ui.toast(`秘宝「${it.name}」此刻暂无特殊感应（秘宝不会消耗）`, 2800);
        return matches.length > 0;
      });
    },

    async _useDinghaizhu(g, ctx) {
      const onceKey = 'dinghaizhu_use_running';
      if (this.activeIds.has(onceKey)) return true;
      if (g.flags.vortex_cleared) {
        if (!ctx || !ctx.inBattle) await FS.UI.say([{ speaker: '定海珠', text: '宝珠光华温润，海底漩涡早已恢复平静。' }]);
        return true;
      }
      const atVortexMap = g.mapId === MAP_IDS.SEA_FLOOR || (ctx && ctx.context === 'vortexInteract');
      const clearChain = [
        { setFlag: { key: 'vortex_cleared', value: 1 } },
        { clearObstacle: { id: 'sea_vortex' } },
        { unlockPortal: { id: 'sea_route' } },
        { showDialog: [{ speaker: '旁白', text: '你使用了定海珠，大海逐渐平静了下来，可以通行了。狂暴的水流化作柔和碧波，通往新月岛与东海龙宫的水路已打开。' }] }
      ];
      this.activeIds.add(onceKey);
      try {
        if (atVortexMap) {
          this._log.push({ type: 'onUseKeyItem', itemId: itId108(), mapId: g.mapId, mode: 'at_vortex', ts: Date.now() });
          await this.runActions(g, clearChain, { game: g, context: ctx });
          return true;
        }
        const choice = await FS.UI.openMenu({
          title: '使用秘宝 · 定海珠',
          hint: '此处并非海底漩涡入口',
          cancellable: true, cancelValue: null,
          items: [
            { label: '神行前往海底漩涡前并使用定海珠', value: 'go', desc: '立即前往海底（245）漩涡入口镇海开道' },
            { label: '暂时不使用', value: null, desc: '保留定海珠，前往漩涡处再使用' }
          ]
        });
        if (choice !== 'go') return false;
        const arr = this._vortexArrivalTile(g);
        await g.teleportToMap(MAP_IDS.SEA_FLOOR, arr.tx, arr.ty, 6, true);
        await new Promise(r => setTimeout(r, 350));
        this._log.push({ type: 'onUseKeyItem', itemId: itId108(), mapId: g.mapId, mode: 'bag_travel_and_use', ts: Date.now() });
        await this.runActions(g, clearChain, { game: g, context: ctx });
        return true;
      } finally { this.activeIds.delete(onceKey); }
    },

    _vortexArrivalTile(g) {
      // 海底 245 的东海龙宫入口 warp 在 (49,21)，漩涡放在其西侧水域边缘
      return { tx: 43, ty: 20 };
    },

    // 通用链式动作执行器：返回 true/false（Boss 战败且未配置 continueOnLose 时中止后续动作）
    async runActions(g, actions, ctx) {
      const list = Array.isArray(actions) ? actions : [actions];
      for (const a of list) {
        if (!a) continue;
        if (typeof a.dynamic === 'function') {
          const sub = await a.dynamic(g || this.game || window.Game, ctx || {});
          if (sub && (Array.isArray(sub) ? sub.length : true)) {
            const subOk = await this.runActions(g || this.game || window.Game, sub, ctx || {});
            if (subOk === false) return false;
          }
          continue;
        }
        const ok = await this.runAction(g || this.game || window.Game, a, ctx || {});
        if (ok === false && !(a && a.continueOnLose)) return false;
      }
      return true;
    },

    async runAction(g, a, ctx) {
      if (!g || !a) return true;
      ctx = ctx || {};
      if (typeof a === 'string') { await FS.UI.say([{ speaker: '旁白', text: a }]); return true; }

      if (a.custom) { await a.custom(g, ctx); return true; }

      if (a.teleport) {
        const t = a.teleport;
        await g.teleportToMap(t.map || t.mapId, t.tx, t.ty, t.dir || 6, t.withFade !== false);
        this.applyMapNpcDirectives(g, t.map || t.mapId);
        return true;
      }

      if (a.removeMember !== undefined) {
        const rm = typeof a.removeMember === 'string' ? { id: a.removeMember } : a.removeMember;
        const out = g.removePartyMember ? g.removePartyMember(rm.id, { noSave: rm.noSave }) : null;
        if (out && !rm.silent) {
          g.ui.bannerText(out.name + ' 离 队', 2200);
          g.ui.toast(`${out.name}暂时离队（${rm.reason || '剧情离队'}，归队时将恢复原有等级装备）`, 4200);
        }
        this.applyMapNpcDirectives(g, g.mapId);
        return true;
      }

      if (a.restoreMember !== undefined) {
        const rm = typeof a.restoreMember === 'string' ? { id: a.restoreMember } : a.restoreMember;
        const m = g.restorePartyMember ? g.restorePartyMember(rm.id) : null;
        if (m && !rm.silent) {
          FS.Audio.sfx('levelup');
          g.ui.bannerText(m.name.split('').join(' ') + ' 归 队', 2400);
          g.ui.toast(`${m.name}回到队伍（保留原等级 Lv.${m.lv} 与装备，状态已回满）！`, 4000);
        }
        this.applyMapNpcDirectives(g, g.mapId);
        return true;
      }

      if (a.consumeItem !== undefined) {
        const ci = typeof a.consumeItem === 'number' ? { id: a.consumeItem, num: 1 } : a.consumeItem;
        if (g.consumeItem) g.consumeItem(ci.id, ci.num || 1);
        g.updateHUD();
        return true;
      }

      if (a.restoreParty) {
        for (const m of (g.party || [g.player])) {
          m.hp = m.maxHp; m.mp = m.maxMp; m.poison = 0; m.poisoned = false; if (m.qi != null) m.qi = 10;
        }
        g.updateHUD();
        return true;
      }

      if (a.hideNpc !== undefined) {
        const h = a.hideNpc;
        const hide = h.hide !== false;
        for (const n of (g.npcs || [])) {
          if (!n.actor) continue;
          const posMatch = h.npcPos && this._matchesNpcPos(h.npcPos, n);
          const keyMatch = h.eventKey && n.eventKey === h.eventKey;
          const nameMatch = h.nameIncludes && (n.name || '').indexOf(h.nameIncludes) !== -1;
          if (posMatch || keyMatch || nameMatch) { n.storyHidden = hide; n.actor.group.visible = !hide; }
        }
        return true;
      }

      if (a.showDialog !== undefined || a.dialog !== undefined) {
        const d = a.showDialog !== undefined ? a.showDialog : a.dialog;
        if (typeof d === 'number' || (/^\d+$/.test(String(d)) && D.story[String(d)])) await FS.UI.showStory(+d, { name: ctx.npcName || '哪吒' });
        else await FS.UI.say(d, { speaker: a.speaker });
        return true;
      }

      if (a.giveItem !== undefined) {
        let opt = a.giveItem;
        if (typeof opt === 'number') opt = { id: opt, num: 1 };
        if (Array.isArray(opt)) opt = { id: opt[0], num: opt[1] || 1 };
        const id = opt.id || opt.itemId || null;
        if (!id) return true;
        const itemDef = D.items[String(id)];
        const already = (g.inv[id] || 0) > 0;
        if (!(opt.unique && already)) g.addItem(id, opt.num || 1);
        const label = opt.label || (itemDef && itemDef.name) || ('物品' + id);
        g.flags['got_item_' + id] = 1;
        if (id === ITEM_IDS.DINGHAIZHU) g.flags.got_dinghaizhu = 1;
        FS.Audio.sfx('item');
        g.ui.toast(`获得 ${itemDef && itemDef.type === 1 ? '秘宝' : '物品'}：${label}${opt.unique && already ? '（已持有，未重复发放）' : ' ×' + (opt.num || 1)}`, 3400);
        g.updateHUD();
        return true;
      }

      if (a.giveMoney !== undefined) {
        const amt = typeof a.giveMoney === 'number' ? a.giveMoney : (a.giveMoney.amount || 30);
        g.player.money = (g.player.money || 0) + amt;
        g.updateHUD();
        FS.Audio.sfx('item');
        g.ui.toast(`获得盘缠：银两 +${amt} 两`, 2800);
        return true;
      }

      if (a.setFlag !== undefined) {
        const sf = a.setFlag;
        if (Array.isArray(sf)) g.flags[sf[0]] = sf[1] !== undefined ? sf[1] : 1;
        else if (sf.key || sf.name) g.flags[sf.key || sf.name] = sf.value !== undefined ? sf.value : 1;
        else for (const k of Object.keys(sf)) if (k !== 'value' && k !== 'continueOnLose') g.flags[k] = sf[k];
        this.applyMapNpcDirectives(g, g.mapId);
        if (g.saveNow && !a.noSave) g.saveNow();
        return true;
      }

      if (a.clearObstacle !== undefined) {
        const id = typeof a.clearObstacle === 'string' ? a.clearObstacle : (a.clearObstacle.id || a.clearObstacle.obstacleId);
        this.clearObstacle(g, id);
        return true;
      }

      if (a.unlockPortal !== undefined) {
        const p = typeof a.unlockPortal === 'string' ? { id: a.unlockPortal } : a.unlockPortal;
        const id = p.id || p.portalId || 'sea_route';
        g.flags['portal_' + id + '_unlocked'] = 1;
        if (id === 'sea_route') g.flags.sea_route_unlocked = 1;
        this.refreshPortalVisual(g);
        g.ui.toast('通路已开启：' + (p.label || '海底水路传送阵'), 3200);
        g.updateHUD();
        return true;
      }

      if (a.recruitMember !== undefined) {
        const isStr = typeof a.recruitMember === 'string';
        const o = isStr ? { id: a.recruitMember } : a.recruitMember;
        const m = g.addPartyMember ? g.addPartyMember(o.id, { levelSync: !!o.levelSync }) : null;
        if (m) {
          const isXln = m.id === 'xiaolongnv';
          FS.Audio.sfx('levelup');
          if (g.heroActor) FS.UI.spawnBurst(g.scene, g.heroActor.group.position.clone().add(new THREE.Vector3(0, 1, 0)), 0xffe28a);
          g.ui.bannerText(o.banner || (m.name.split('').join(' ') + ' 入 队'), 2400);
          const defaultSkills = isXln ? '提神术 / 解毒术 / 扰魂术' : (o.skillsDesc || '新增专属招式已加入战斗菜单');
          g.ui.toast(`${m.name} 正式加入队伍！习得 ${defaultSkills}`, 4200);
          g.updateHUD();
          await FS.UI.openMenu({
            title: o.modalTitle || '伙伴入队',
            foot: '队伍已更新：左上角可查看全队 HP 与 MP，大地图自动列队跟随',
            cancellable: false,
            items: [{ label: o.welcomeLabel || `欢迎${m.name}加入队伍！`, value: 'ok', desc: isXln && isStr ? 'MP 法术：提神术(3MP回血) · 解毒术(3MP解毒) · 扰魂术(6MP法术伤害)' : ('MP 法术 / 招式：' + defaultSkills) }]
          });
          this.applyMapNpcDirectives(g, g.mapId);
          g.updateHUD();
          g.saveNow();
        }
        return true;
      }

      if (a.startBossBattle !== undefined) {
        const bc = typeof a.startBossBattle === 'string' ? (this.bosses[a.startBossBattle] || {}) : a.startBossBattle;
        const res = await this.startBossBattle(g, bc);
        if (res && res.win) {
          if (ctx && ctx.npc && bc.hideNpcOnWin !== false) {
            ctx.npc.storyHidden = true;
            if (ctx.npc.actor && ctx.npc.actor.group) ctx.npc.actor.group.visible = false;
          }
          const wa = a.winActions || bc.winActions;
          if (wa && wa.length) await this.runActions(g, wa, ctx);
          this.applyMapNpcDirectives(g, g.mapId);
          return true;
        }
        const la = a.loseActions || bc.loseActions;
        if (la && la.length) await this.runActions(g, la, ctx);
        return false;
      }

      return true;
    },

    startBossBattle(gOrConfig, maybeConfig) {
      const g = (gOrConfig && gOrConfig.scene) ? gOrConfig : (this.game || window.Game);
      let bossConfig = (gOrConfig && gOrConfig.scene) ? (maybeConfig || {}) : (gOrConfig || {});
      if (typeof bossConfig === 'string') bossConfig = this.bosses[bossConfig] || { id: bossConfig };
      this.game = g;
      if (!g || !g.battle) return Promise.resolve({ win: false });
      return g.battle.startBoss(bossConfig);
    },

    clearObstacle(g, id) {
      if (id === 'sea_vortex' || id === 'vortex') {
        g.flags.vortex_cleared = 1;
        g.flags.obstacle_sea_vortex_cleared = 1;
        if (this._vortexGroup) {
          this._vortexGroup.visible = false;
          this._disposeGroup(this._vortexGroup);
          this._vortexGroup = null;
        }
        const pos = this._vortexPos;
        if (pos) {
          FS.UI.spawnBurst(g.scene, new THREE.Vector3(pos.x, 0.5, pos.z), 0x7fe8ff);
          FS.UI.spawnBurst(g.scene, new THREE.Vector3(pos.x, 0.4, pos.z), 0xffffff);
          FS.UI.rings2d.push({ wx: pos.x, wy: 0.3, wz: pos.z, r0: 8, r1: 180, color: '#7fe8ff', age: 0, life: 1.2, lw: 6 });
          FS.UI.rings2d.push({ wx: pos.x, wy: 0.3, wz: pos.z, r0: 5, r1: 130, color: '#fff2a8', age: 0, life: 1.0, lw: 4 });
        }
      }
      g.flags['obstacle_' + id + '_cleared'] = 1;
      g.ui.bannerText('水 波 散 开', 2200);
      g.updateHUD();
      return true;
    },

    clearSceneObjects() {
      for (const grp of this._sceneObjects) this._disposeGroup(grp);
      this._sceneObjects = [];
      this._vortexGroup = null;
      this._portalGroup = null;
      this._vortexPos = null;
    },

    _disposeGroup(grp) {
      if (!grp) return;
      if (grp.parent) grp.parent.remove(grp);
      grp.traverse(obj => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          if (Array.isArray(obj.material)) obj.material.forEach(m => m.dispose());
          else obj.material.dispose();
        }
      });
    },

    _pickOpenTile(g, prefTx, prefTy, minNpcDist, minWarpDist) {
      const w = g.world, W = w.w, H = w.h;
      let best = null, bestScore = -1e9;
      for (let ty = 2; ty < H - 2; ty++) for (let tx = 2; tx < W - 2; tx++) {
        if (!w.walk[ty * W + tx]) continue;
        const x = tx + 0.5 + w.ox, z = ty + 0.5 + w.oz;
        if (g.warps.some(wp => Math.hypot(wp.x - x, wp.z - z) < (minWarpDist || 2.6))) continue;
        let nearNpc = false;
        for (const n of g.npcs) if (n.actor && Math.hypot(n.actor.group.position.x - x, n.actor.group.position.z - z) < (minNpcDist || 3)) nearNpc = true;
        if (nearNpc) continue;
        let open = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const nx = tx + dx, ny = ty + dy;
          if (nx >= 0 && ny >= 0 && nx < W && ny < H && w.walk[ny * W + nx]) open++;
        }
        const score = open * 4 - Math.hypot(tx - prefTx, ty - prefTy) * 3;
        if (score > bestScore) { bestScore = score; best = { tx, ty, x, z }; }
      }
      return best || (() => { const p = g.findNearestWalkable(w, prefTx, prefTy); return { tx: p[0], ty: p[1], x: p[0] + 0.5 + w.ox, z: p[1] + 0.5 + w.oz }; })();
    },

    onLoadMap(g, mapId, opts) {
      this.game = g;
      if (!g || !g.world) return;
      const mid = +mapId;
      if (!g.storyInteractables) g.storyInteractables = [];
      if (!g.storyBlockers) g.storyBlockers = [];

      if (mid === MAP_IDS.BEIHAI_INNER && !g.flags.boss_beihai_defeated) {
        if (!g.npcs.some(n => n.eventKey === 'beihai_king')) {
          const spot = this._pickOpenTile(g, 8, 9, 2.8, 2.8);
          g._pendingStoryNpcJobs.push(FS.createCharActor('npc011', 1.25).then(actor => {
            if (!g.world || g.mapId !== MAP_IDS.BEIHAI_INNER) { actor.dispose(); return; }
            actor.group.position.set(spot.x, 0, spot.z);
            actor.setDir(6);
            actor.userData.worldYaw = Math.PI;
            g.actorsGroup.add(actor.group);
            g.npcs.push({
              eventKey: 'beihai_king', data: { x: spot.tx, y: spot.ty, story: 0, altStory: 0 }, actor,
              name: '北海龙王', story: 0, altStory: 0,
              minx: spot.tx, maxx: spot.tx, miny: spot.ty, maxy: spot.ty,
              baseX: spot.tx, baseY: spot.ty, moveT: 9999, moving: false, mvDx: 0, mvDz: 0, mvTime: 0, talked: false,
              isStorySpawn: true
            });
          }).catch(() => {}));
        }
      }

      if (mid === MAP_IDS.SEA_FLOOR) this._setupSeaVortex(g);

      // 通用注入剧情 NPC（第二章 Boss / 剧情角色），落点自动避让传送门与静态 NPC
      for (const sp of this.extraSpawns.filter(s => +s.mapId === mid)) {
        if (sp.hideIfFlag && g.flags[sp.hideIfFlag]) continue;
        if (g.npcs.some(n => n.eventKey === sp.eventKey)) continue;
        const spot = this._pickOpenTile(g, sp.prefTx, sp.prefTy, sp.minNpcDist || 2.0, 2.4);
        if (!spot) continue;
        if (!g._pendingStoryNpcJobs) g._pendingStoryNpcJobs = [];
        g._pendingStoryNpcJobs.push(FS.createCharActor(sp.sprite || 'npc008', sp.worldHeight || 1.12).then(actor => {
          if (!g.world || g.mapId !== mid) { actor.dispose(); return; }
          actor.group.position.set(spot.x, 0, spot.z);
          actor.setDir(6);
          actor.userData.worldYaw = Math.PI;
          g.actorsGroup.add(actor.group);
          const rec = {
            eventKey: sp.eventKey, data: { x: sp.prefTx, y: sp.prefTy, story: 0, altStory: 0 }, actor,
            name: sp.name, story: 0, altStory: 0,
            minx: spot.tx, maxx: spot.tx, miny: spot.ty, maxy: spot.ty,
            baseX: spot.tx, baseY: spot.ty, moveT: 9999, moving: false, mvDx: 0, mvDz: 0, mvTime: 0, talked: false,
            isStorySpawn: true
          };
          g.npcs.push(rec);
          this._applyDirectivesToNpc(g, rec);
        }).catch(() => {}));
      }
      this.applyMapNpcDirectives(g, mid);
    },

    _directiveMatches(d, n) {
      const posOk = d.npcPos ? this._matchesNpcPos(d.npcPos, n) : false;
      const keyOk = d.eventKey ? n.eventKey === d.eventKey : false;
      const nameOk = d.nameIncludes ? (n.name || '').indexOf(d.nameIncludes) !== -1 : false;
      return posOk || keyOk || nameOk;
    },

    _applyDirectivesToNpc(g, n) {
      if (!n) return;
      let hidden = !!n.storyHidden;
      for (const d of this.mapNpcDirectives) {
        if (d.mapId != null && +d.mapId !== +g.mapId) continue;
        if (!this._directiveMatches(d, n)) continue;
        if (d.setEventKey) n.eventKey = d.setEventKey;
        if (d.eventKeyTo) n.eventKey = d.eventKeyTo;
        let h = null;
        if (d.hideAlways) h = true;
        if (d.hideIfFlag) h = !!g.flags[d.hideIfFlag];
        if (d.hideUnlessFlag) h = !g.flags[d.hideUnlessFlag];
        if (d.hideWhenMember) h = (g.party || []).some(m => m.id === d.hideWhenMember);
        if (d.showWhen) h = false;
        if (h !== null) hidden = h;
      }
      n.storyHidden = hidden;
      if (n.actor && n.actor.group) n.actor.group.visible = !hidden;
    },

    applyMapNpcDirectives(g, mapId) {
      if (!g || !g.npcs || (mapId != null && +g.mapId !== +mapId)) return;
      for (const n of g.npcs) this._applyDirectivesToNpc(g, n);
    },

    _setupSeaVortex(g) {
      if (g.flags.vortex_cleared) { this.refreshPortalVisual(g); return; }
      const spot = this._pickOpenTile(g, 44, 20, 2.2, 2.8);
      this._vortexPos = { tx: spot.tx, ty: spot.ty, x: spot.x, z: spot.z };
      const grp = new THREE.Group();
      grp.position.set(spot.x, 0.06, spot.z);
      const outerGeo = new THREE.TorusGeometry(1.05, 0.14, 12, 44);
      outerGeo.rotateX(Math.PI / 2);
      const outerMat = new THREE.MeshBasicMaterial({ color: 0x3ec8ff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
      const outer = new THREE.Mesh(outerGeo, outerMat);
      grp.add(outer);
      const innerGeo = new THREE.TorusGeometry(0.62, 0.1, 10, 36);
      innerGeo.rotateX(Math.PI / 2);
      const innerMat = new THREE.MeshBasicMaterial({ color: 0xa8f4ff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
      const inner = new THREE.Mesh(innerGeo, innerMat);
      grp.add(inner);
      const coreGeo = new THREE.CircleGeometry(0.85, 32);
      coreGeo.rotateX(-Math.PI / 2);
      const coreMat = new THREE.MeshBasicMaterial({ color: 0x073b6b, transparent: true, opacity: 0.85, side: THREE.DoubleSide });
      const core = new THREE.Mesh(coreGeo, coreMat);
      core.position.y = -0.03;
      grp.add(core);
      grp.userData.spin = [outer, inner];
      g.scene.add(grp);
      this._vortexGroup = grp;
      this._sceneObjects.push(grp);

      g.storyBlockers.push({ id: 'sea_vortex', x: spot.x, z: spot.z, r: 1.35, isActive: () => !g.flags.vortex_cleared });
      g.storyInteractables.push({
        id: 'sea_vortex',
        get x() { return spot.x; }, get z() { return spot.z; },
        label: '调查海底漩涡（需以定海珠镇海）',
        enabled: () => !g.flags.vortex_cleared,
        onInteract: () => this.interactSeaVortex(g)
      });
      g.ui.toast('前方海底漩涡水流狂暴：靠近调查或在行囊中使用【定海珠】可破涡开道', 4200);
    },

    refreshPortalVisual(g) {
      if (!g || g.mapId !== MAP_IDS.SEA_FLOOR || !g.flags.vortex_cleared) return;
      if (this._vortexGroup) { this._disposeGroup(this._vortexGroup); this._vortexGroup = null; }
      if (this._portalGroup) return;
      const pos = this._vortexPos || (() => { const s = this._pickOpenTile(g, 44, 20, 2.2, 2.8); return { x: s.x, z: s.z, tx: s.tx, ty: s.ty }; })();
      this._vortexPos = pos;
      const grp = new THREE.Group();
      grp.position.set(pos.x, 0.08, pos.z);
      const geo = new THREE.TorusGeometry(0.95, 0.1, 12, 44);
      geo.rotateX(Math.PI / 2);
      const mat = new THREE.MeshBasicMaterial({ color: 0xffe082, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
      const ring = new THREE.Mesh(geo, mat);
      grp.add(ring);
      const ring2 = new THREE.Mesh(geo.clone(), new THREE.MeshBasicMaterial({ color: 0x6ff4ff, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }));
      ring2.scale.setScalar(0.7);
      grp.add(ring2);
      grp.userData.spin = [ring, ring2];
      g.scene.add(grp);
      this._portalGroup = grp;
      this._sceneObjects.push(grp);
      g.storyInteractables.push({
        id: 'sea_portal',
        get x() { return pos.x; }, get z() { return pos.z; },
        label: '定海传送阵（前往新月岛 / 东海龙宫）',
        enabled: () => !!g.flags.vortex_cleared,
        onInteract: () => this.openSeaPortalMenu(g)
      });
    },

    async interactSeaVortex(g) {
      if (g.flags.vortex_cleared) return this.openSeaPortalMenu(g);
      if (!g.inv[ITEM_IDS.DINGHAIZHU]) {
        await FS.UI.say([
          { speaker: '旁白', text: '前方海底漩涡疯狂旋转，强大吸力将海流尽数卷入。没有镇海秘宝，根本无法通行！' },
          { speaker: '哪吒', text: '听村民说：在大漩涡前使用定海珠，可使大海恢复平静。定海珠应该就在北海龙宫二层！' }
        ]);
        return false;
      }
      const pick = await FS.UI.openMenu({
        title: '海底漩涡', foot: '拥有秘宝：定海珠', cancellable: true, cancelValue: null,
        items: [
          { label: '祭出定海珠，镇平漩涡！', value: 'use', desc: '触发 onUseKeyItem(108)，永久打通前往新月岛与东海龙宫通路' },
          { label: '稍后再来', value: null }
        ]
      });
      if (pick === 'use') return this.onUseKeyItem(ITEM_IDS.DINGHAIZHU, { game: g, context: 'vortexInteract' });
      return false;
    },

    async openSeaPortalMenu(g) {
      const v = await FS.UI.openMenu({
        title: '定海传送阵 · 水路已通', cancellable: true, cancelValue: null,
        items: [
          { label: '前往新月岛迷宫（小龙女）', value: 'moon', desc: '传送至新月岛迷宫入口' },
          { label: '前往东海龙宫入口', value: 'east', desc: '传送至东海龙宫门前' },
          { label: '留在原地', value: null }
        ]
      });
      if (v === 'moon') await g.teleportToMap(MAP_IDS.XINYUE_ISLAND, 31, 28, 6, true);
      else if (v === 'east') await g.teleportToMap(MAP_IDS.DONGHAI_PALACE, 13, 27, 6, true);
    },

    update(g, dt) {
      if (!g) return;
      const t = performance.now() * 0.001;
      if (this._vortexGroup && this._vortexGroup.visible) {
        this._vortexGroup.rotation.y = t * 1.8;
        const s = 1 + Math.sin(t * 4) * 0.08;
        this._vortexGroup.scale.set(s, 1, s);
      }
      if (this._portalGroup && this._portalGroup.parent) this._portalGroup.rotation.y = -t * 1.2;
    }
  };

  function itId108() { return ITEM_IDS.DINGHAIZHU; }

  StoryEvents.events = [
    {
      id: 'ch1_lijing', trigger: 'onTalk', mapId: MAP_IDS.CHENTANG_HOME, npcKey: '李靖', onceFlag: 'met_lijing', unlessFlag: 'met_lijing',
      actions: [
        { setFlag: { key: 'met_lijing', value: 1 } },
        { showDialog: [
          { speaker: '李靖', text: '哪吒，东海近来妖气翻涌，你既决意出海查明真相，为父给你四十两盘缠，家中箱柜里的物件也尽管带上。' },
          { speaker: '李靖', text: '去陈塘村武器铺添一件趁手兵刃，再启程闯北海龙宫！' }
        ] },
        { giveMoney: 40 }
      ]
    },
    {
      id: 'ch1_yinshi', trigger: 'onTalk', mapId: MAP_IDS.CHENTANG_HOME, npcKey: '殷氏', onceFlag: 'met_yinshi', unlessFlag: 'met_yinshi',
      actions: [
        { setFlag: { key: 'met_yinshi', value: 1 } },
        { showDialog: [{ speaker: '殷氏', text: '我的儿啊，出门在外千万小心！娘给你备了几味药草和提神的香草，受伤乏力时记得服用。' }] },
        { giveItem: { id: ITEM_IDS.HERB, num: 3 } },
        { giveItem: { id: ITEM_IDS.QI_HERB, num: 2 } }
      ]
    },
    {
      id: 'ch1_beihai_king', trigger: 'onTalk', mapId: MAP_IDS.BEIHAI_INNER,
      npcKey: ['beihai_king', '北海龙王'], onceFlag: 'boss_beihai_defeated', unlessFlag: 'boss_beihai_defeated',
      actions: [
        { setFlag: { key: 'talked_beihai_king', value: 1 } },
        {
          startBossBattle: StoryEvents.bosses.beihai_king,
          winActions: [
            { setFlag: { key: 'boss_beihai_defeated', value: 1 } },
            { giveItem: { id: ITEM_IDS.DINGHAIZHU, num: 1, unique: true, label: '定海珠' } },
            { setFlag: { key: 'got_dinghaizhu', value: 1 } },
            { showDialog: [{ speaker: '北海龙王', text: '罢了罢了……这定海珠你且拿去！持它在海底大漩涡前祭出，便可镇住狂流，新月岛与东海的水路自会打开。' }] }
          ]
        }
      ]
    },
    {
      id: 'ch1_use_dinghaizhu', trigger: 'onUseKeyItem', itemId: ITEM_IDS.DINGHAIZHU,
      actions: []
    }
  ];

  function xinYueActions() {
    return [
      {
        showDialog: [
          { speaker: '小龙女', text: '你是……陈塘关那个闹海的哪吒？我最近总被东海的巡海妖兵纠缠，说我偏心人间！' },
          { speaker: '哪吒', text: '龙宫欺人太甚！小龙女别怕，我来帮你解围！' }
        ]
      },
      {
        startBossBattle: StoryEvents.bosses.xinYue_trial,
        winActions: [
          { setFlag: { key: 'met_xiaolongnv_newmoon', value: 1 } },
          { showDialog: [
            { speaker: '小龙女', text: '多谢你出手相助……其实爹爹把东海守得铁桶一般，他的水幕护身极为厉害，寻常兵器伤不了分毫。' },
            { speaker: '小龙女', text: '但我听说你从北海夺得了【定海珠】！只要带上它去东海龙宫，在战斗道具里祭出定海珠，就能破开爹爹的水幕。我助你战爹爹！' },
            { speaker: '哪吒', text: '好！有了定海珠，我们一起东海龙宫见龙王，问个明白！' }
          ] }
        ]
      }
    ];
  }
  StoryEvents.events.push(
    { id: 'ch1_xinyue_enter', trigger: 'onEnterMap', mapId: MAP_IDS.XINYUE_ISLAND, unlessFlag: 'met_xiaolongnv_newmoon', actions: xinYueActions() },
    { id: 'ch1_xinyue_talk', trigger: 'onTalk', mapId: MAP_IDS.XINYUE_ISLAND, npcKey: '小龙女', unlessFlag: 'met_xiaolongnv_newmoon', actions: xinYueActions() }
  );
  StoryEvents.events.push({
    id: 'ch1_donghai_king', trigger: 'onTalk', mapId: MAP_IDS.DONGHAI_PALACE,
    npcKey: '东海龙王', unlessFlag: 'boss_donghai_defeated',
    actions: [
      {
        startBossBattle: StoryEvents.bosses.donghai_king,
        winActions: [
          { setFlag: { key: 'boss_donghai_defeated', value: 1 } },
          { showDialog: [{ speaker: '东海龙王', text: '罢了……有定海珠镇海、又有龙儿帮你，老夫认栽。哪吒，你闹得我四海不宁，只盼你莫要牵连无辜！' }] },
          { recruitMember: 'xiaolongnv' },
          { setFlag: { key: 'chapter1_complete', value: 1 } },
          { setFlag: { key: 'chapter2_preview', value: 1 } },
          { showDialog: [{ speaker: '小龙女', text: '哪吒哥哥，今后我与你一同游历。天下之大、封神劫起——后面的故事，还长着呢！' }] }
        ]
      }
    ]
  });
})();
