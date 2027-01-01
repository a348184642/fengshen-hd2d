/* 章节制主线（第一章：闹东海·收小龙女）+ 支线/探索分页任务面板 + 3D 信标 + BFS 自动寻路 + 石泉静立回血 + 隐藏搜刮收集 */
(function () {
  'use strict';
  const FS = window.FS;
  const D = FS.DATA;
  const CHAPTER_TITLE = '第一章 · 闹东海 收小龙女';

  const TOWNS = [
    { id: 48, name: '平安村', tx: 18, ty: 20 }, { id: 66, name: '九龙镇', tx: 20, ty: 20 },
    { id: 16, name: '捕鱼村', tx: 16, ty: 16 }, { id: 14, name: '东海龙宫', tx: 13, ty: 27 },
    { id: 44, name: '石泉谷', tx: 16, ty: 16 }, { id: 15, name: '新月岛迷宫', tx: 31, ty: 28 }
  ];
  const SHRINE_DEFS = [
    { mapId: 44, name: '石泉谷灵泉', prefTx: 18, prefTy: 16, radius: 2.2 },
    { mapId: 2, name: '陈塘村神龛', prefTx: 20, prefTy: 12, radius: 2.2 }
  ];

  function ensureQs(g) {
    const p = g.player || (g.party && g.party[0]);
    if (!p.qs) p.qs = {};
    const q = p.qs;
    if (q.bought == null) q.bought = 0;
    if (q.wins == null) q.wins = 0;
    if (q.leftHome == null) q.leftHome = false;
    if (!q.visited) q.visited = {};
    if (!q.rewarded) q.rewarded = {};
    if (q.lastStage == null) q.lastStage = -1;
    if (q.minimized == null) q.minimized = window.innerWidth < 860; // 手机默认收起面板只留标签条
    if (q.activeTab == null) q.activeTab = 'main';
    if (!q.hiddenRewarded) q.hiddenRewarded = {};
    if (!q.titles) q.titles = [];
    if (q.bountyStart == null) q.bountyStart = null;
    if (q.viewChapter === undefined) q.viewChapter = null; // null=自动跟随最新已解锁章节；可手动切回 'ch1' 回看
    // 旧存档迁移：原地图1 NPC 对话 flags 映射到李靖/殷氏拜访记录
    const f = g.flags || (g.flags = {});
    if (!q._legacyMigrated) {
      q._legacyMigrated = true;
      if (f['npc_story_1_9_16']) f.met_lijing = f.met_lijing || 1;
      if (f['npc_story_1_8_16']) f.met_yinshi = f.met_yinshi || 1;
    }
    return q;
  }

  function isHomeChestDone(g) {
    const f = g.flags || {};
    if (f.ch1_home_chest) return true;
    for (const k in f) if (k.indexOf('box_1_') === 0 && f[k]) return true;
    return false;
  }

  function computeStage(g) {
    const f = g.flags || {}, q = ensureQs(g);
    const s = [
      !!(f.met_lijing && f.met_yinshi && isHomeChestDone(g) && (q.bought > 0 || f.ch1_gear_ready)),
      !!f.boss_beihai_defeated,
      !!f.vortex_cleared,
      !!f.met_xiaolongnv_newmoon,
      !!f.boss_donghai_defeated,
      !!f.chapter1_complete && (!g.party || g.party.some(m => m.id === 'xiaolongnv'))
    ];
    const idx = s.findIndex(x => !x);
    return idx < 0 ? 6 : idx;
  }

  function makeBeacon(scene) {
    const grp = new THREE.Group();
    const mkMat = op => new THREE.MeshBasicMaterial({ color: 0xffd24a, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.8, 32), mkMat(0.85));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05; grp.add(ring);
    const pulse = new THREE.Mesh(new THREE.RingGeometry(0.85, 1.08, 32), mkMat(0.5));
    pulse.rotation.x = -Math.PI / 2; pulse.position.y = 0.04; grp.add(pulse);
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.52, 5.6, 16, 1, true), mkMat(0.18));
    pillar.position.y = 2.85; grp.add(pillar);
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.34), mkMat(0.95));
    gem.position.y = 3.0; grp.add(gem);
    grp.visible = false; scene.add(grp);
    return { grp, ring, pulse, pillar, gem };
  }

  function npcMatches(n, pred) {
    if (!n || n.storyHidden || !n.actor) return false;
    if (typeof pred === 'function') return pred(n);
    return (n.name || '').indexOf(pred) !== -1 || (n.eventKey || '') === pred;
  }

  function findNpc(g, pred) { return (g.npcs || []).find(n => npcMatches(n, pred)); }

  function guideToNpc(g, pred, targetMap, fbTx, fbTy, predName) {
    const q = ensureQs(g);
    if (g.mapId === targetMap) {
      const n = findNpc(g, pred);
      if (n) { FS.Quest.startAutoWalk(g, n.actor.group.position.x, n.actor.group.position.z, true); return; }
      FS.Quest.startAutoWalk(g, fbTx + 0.5 + g.world.ox, fbTy + 0.5 + g.world.oz, true);
    } else {
      q._autoAfterMap = { npcPred: typeof pred === 'string' ? pred : null, pred: typeof pred === 'function' ? pred : null, npcEventKey: typeof pred === 'function' ? (pred.eventKey || null) : null, fallbackTx: fbTx, fallbackTy: fbTy, autoInteract: true };
      if (pred && pred.eventKey) q._autoAfterMap.npcEventKey = pred.eventKey;
      g.teleportToMap(targetMap, fbTx, fbTy, 5, true);
    }
  }

  function guideToPoint(g, targetMap, tx, ty) {
    const q = ensureQs(g);
    if (g.mapId === targetMap && g.world) {
      FS.Quest.startAutoWalk(g, tx + 0.5 + g.world.ox, ty + 0.5 + g.world.oz, true);
    } else {
      q._autoAfterMap = { tx, ty, autoInteract: true };
      g.teleportToMap(targetMap, tx, ty, 5, true);
    }
  }

  function buildQuestInfo(g, q, stage) {
    const info = { stepIndex: stage, stepLabel: stage < 6 ? `1-${stage + 1} / 6` : '第一章完', title: '', objectiveShort: '', desc: '', targetMap: null, wx: null, wz: null, targetLabel: '', actionLabel: '', action: null, action2Label: '', action2: null };

    if (stage === 0) {
      info.title = '陈塘启程（拜见爹娘 · 搜箱备装）';
      info.objectiveShort = '1-1 陈塘启程：拜见爹娘、开箱与购装';
      const needL = !g.flags.met_lijing, needY = !g.flags.met_yinshi, needC = !isHomeChestDone(g), needB = !(q.bought > 0 || g.flags.ch1_gear_ready);
      const sub = [needL && '拜见李靖', needY && '拜见殷氏', needC && '开家中宝箱', needB && '陈塘村买件装备'].filter(Boolean).join('、');
      info.desc = `在地图1与陈塘村完成：${sub}。与 NPC 对话推进剧情，宝箱按空格开启，武器铺购买装备会计入引导。`;
      info.action2Label = '神行传送（自由选图）';
      info.action2 = () => g.ui.openTeleportMenu(g);
      if (needL) {
        info.targetMap = 1; info.targetLabel = '李靖';
        const n = g.mapId === 1 && findNpc(g, '李靖'); if (n) { info.wx = n.actor.group.position.x; info.wz = n.actor.group.position.z; } else { info.wx = 9.5; info.wz = 16.5; }
        info.actionLabel = g.mapId === 1 ? '自动寻路拜见李靖' : '回陈塘关拜见李靖';
        info.action = () => guideToNpc(g, '李靖', 1, 9, 21);
      } else if (needY) {
        info.targetMap = 1; info.targetLabel = '殷氏';
        const n = g.mapId === 1 && findNpc(g, '殷氏'); if (n) { info.wx = n.actor.group.position.x; info.wz = n.actor.group.position.z; } else { info.wx = 8.5; info.wz = 16.5; }
        info.actionLabel = g.mapId === 1 ? '自动寻路拜见殷氏' : '回陈塘关拜见殷氏';
        info.action = () => guideToNpc(g, '殷氏', 1, 9, 21);
      } else if (needC) {
        info.targetMap = 1; info.targetLabel = '宅内宝箱';
        const c = (g.chests || []).find(x => !(x.obj && x.obj.opened) && !g.flags[x.key]);
        if (g.mapId === 1 && c) { info.wx = c.x; info.wz = c.z; }
        info.actionLabel = '自动寻路开家中宝箱';
        info.action = () => {
          if (g.mapId !== 1) { q._autoAfterMap = { tx: 25, ty: 20, autoInteract: true }; g.teleportToMap(1, 9, 21, 5, true); }
          else { const ch = (g.chests || []).find(x => !(x.obj && x.obj.opened) && !g.flags[x.key]); if (ch) FS.Quest.startAutoWalk(g, ch.x, ch.z, true); }
        };
      } else {
        info.targetMap = 6; info.targetLabel = '陈塘村武器店';
        info.actionLabel = '去武器店购置装备';
        info.action = () => {
          if (g.mapId !== 2 && g.mapId !== 6) { guideToNpc(g, n => /老板|掌柜|商人/.test(n.name || '') || n === (g.npcs || [])[0], 6, 6, 12); }
          else if (g.mapId === 2) guideToNpc(g, n => /老板|掌柜/.test(n.name || ''), 6, 6, 12);
          else guideToNpc(g, n => /老板|掌柜|商人/.test(n.name || ''), 6, 6, 12);
        };
        info.action2Label = '神行去陈塘村广场';
        info.action2 = () => g.teleportToMap(2, 16, 24, 5, true);
      }
    } else if (stage === 1) {
      info.title = '初探龙宫 · 北海夺珠';
      info.objectiveShort = '1-2 北海夺珠：挑战北海龙王';
      info.desc = '前往北海龙宫二层，与【北海龙王】对话触发固定 Boss 战（不可逃跑），战胜获得关键秘宝【定海珠】。北海龙宫二层原地图宝箱 (2,3) 的定海珠拾取判定亦已兼容。';
      info.targetMap = 13; info.targetLabel = '北海龙王';
      info.actionLabel = '前往北海龙宫二层夺珠';
      info.action = () => guideToNpc(g, n => n.eventKey === 'beihai_king' || n.name === '北海龙王', 13, 11, 24);
      info.action2Label = '神行传送';
      info.action2 = () => g.ui.openTeleportMenu(g);
    } else if (stage === 2) {
      info.title = '定海破涡（开启新月岛与东海通路）';
      info.objectiveShort = g.inv[108] ? '1-3 定海破涡：使用定海珠镇漩涡' : '1-3 定海破涡：前往海底漩涡';
      info.desc = g.inv[108]
        ? '已持有【定海珠】：在海底漩涡前调查选择祭出定海珠，或直接点下方按钮从行囊使用定海珠，永久打通水路。'
        : '尚未持有【定海珠】，可先点下方前往海底查看漩涡，或回北海龙宫二层夺取定海珠。';
      info.targetMap = 245; info.targetLabel = '海底漩涡';
      const vp = FS.StoryEvents && FS.StoryEvents._vortexPos;
      if (vp && g.mapId === 245) { info.wx = vp.x; info.wz = vp.z; }
      info.actionLabel = g.inv[108] ? '使用定海珠镇平漩涡' : '神行前往海底漩涡';
      info.action = () => {
        if (g.inv[108]) FS.UI.useItemOnMember(g, D.items['108'], g.player, true);
        else guideToPoint(g, 245, 43, 20);
      };
      info.action2Label = g.inv[108] ? '寻路到漩涡前调查' : '先去北海夺珠';
      info.action2 = () => {
        if (g.inv[108]) guideToPoint(g, 245, vp ? vp.tx : 43, vp ? vp.ty : 20);
        else guideToNpc(g, n => n.eventKey === 'beihai_king' || n.name === '北海龙王', 13, 11, 24);
      };
    } else if (stage === 3) {
      info.title = '新月岛遇龙女（初遇与解围）';
      info.objectiveShort = '1-4 新月岛：初遇小龙女并助其解围';
      info.desc = '前往新月岛迷宫触发与【小龙女】的初遇剧情（进入地图或与她交谈触发），完成一场新月岛解围战后，她会指引你前往东海龙宫。';
      info.targetMap = 15; info.targetLabel = '小龙女';
      const n = g.mapId === 15 && findNpc(g, '小龙女'); if (n) { info.wx = n.actor.group.position.x; info.wz = n.actor.group.position.z; }
      info.actionLabel = g.mapId === 15 ? '寻路并与小龙女交谈' : '神行前往新月岛迷宫';
      info.action = () => {
        if (g.mapId === 15) { const xn = findNpc(g, '小龙女'); if (xn) FS.Quest.startAutoWalk(g, xn.actor.group.position.x, xn.actor.group.position.z, true); }
        else guideToNpc(g, '小龙女', 15, 31, 28);
      };
      info.action2Label = '神行传送';
      info.action2 = () => g.ui.openTeleportMenu(g);
    } else if (stage === 4) {
      info.title = '决战东海龙王（水幕护盾）';
      info.objectiveShort = g.inv[108] ? '1-5 决战东海：定海珠破水幕战龙王' : '1-5 决战东海：注意备定海珠';
      info.desc = '在东海龙宫深处找【东海龙王】（或直接点下方按钮自动前往挑战）。Boss 带水幕护盾，普通攻击大幅减伤；小龙女会在殿前助战。在战斗「道具」中使用定海珠破防，胜利后小龙女正式入队！';
      info.targetMap = 14; info.targetLabel = '东海龙王';
      const kn = g.mapId === 14 && findNpc(g, n => n.name && n.name.indexOf('东海龙王') !== -1);
      if (kn) { info.wx = kn.actor.group.position.x; info.wz = kn.actor.group.position.z; }
      info.actionLabel = '前往挑战东海龙王';
      info.action = () => guideToNpc(g, n => n.name && n.name.indexOf('东海龙王') !== -1, 14, 13, 27);
      info.action2Label = '神行传送';
      info.action2 = () => g.ui.openTeleportMenu(g);
    } else if (stage === 5) {
      info.title = '龙女入队 · 第一章完（收尾确认）';
      info.objectiveShort = '1-6 龙女入队：小龙女正式加入小队';
      info.desc = '东海龙王已被击败。确认小龙女加入 party[] 并开启后续章节预告。';
      info.targetMap = g.mapId; info.actionLabel = '确认小龙女入队';
      info.action = () => {
        g.addPartyMember('xiaolongnv'); g.flags.chapter1_complete = 1; g.flags.chapter2_preview = 1;
        g.updateHUD(); g.saveNow(); FS.Quest.updateObjectiveLine(g);
        g.ui.toast('第一章完成！小龙女已入队', 3200);
      };
      info.action2Label = '神行传送';
      info.action2 = () => g.ui.openTeleportMenu(g);
    } else {
      // 章节完结后的自由探索与赏金循环
      if (q.bountyStart == null) q.bountyStart = q.wins;
      const prog = Math.max(0, Math.min(3, q.wins - q.bountyStart));
      info.title = '后续章节预告：封神劫起';
      info.objectiveShort = '后续章节预告 · 自由探索 259 图';
      info.desc = `第一章「闹东海·收小龙女」已圆满通关！小龙女已在队中（可施放提神术/解毒术/扰魂术）。后续章节预告：西岐烽烟与更多秘宝破防机制即将展开。当前仍可自由探索全部 259 张地图或赏金刷怪（赏金进度 ${prog}/3 场，每 3 胜得银两 +100、药草 ×2）。`;
      info.targetMap = g.mapId;
      info.actionLabel = '立即赏金刷怪';
      info.action = () => { if (g.state === 'field' && !(g.battle && g.battle.active)) g.triggerEncounter(true); };
      info.action2Label = '搜索神行 259 图';
      info.action2 = () => g.ui.openTeleportMenu(g);
    }
    return info;
  }

  FS.Quest = {
    computeStage(g) { return computeStage(g); },
    inited: false, curInfo: null, questTargetWorld: null,
    shrineStillTime: 0, shrineTriggerCount: 0, shrineCooldown: 0,
    shrineState: { stillTime: 0, triggerCount: 0, inZone: false, mapId: null },

    init(g) {
      if (this.inited) return;
      this.inited = true;
      this.g = g;
      this.tAcc = 0;
      this.beacon = makeBeacon(g.scene);
      this._hiddenKeys = null;
      this._shrineSpotCache = {};
      this._prevHeroPos = null;

      const hud = document.getElementById('hud');
      const panel = document.createElement('div');
      panel.id = 'quest-panel';
      panel.innerHTML = `
        <div class="q-head">
          <button type="button" class="q-tab active" id="q-tab-main">主线</button>
          <button type="button" class="q-tab" id="q-tab-side">支线/探索</button>
          <span class="q-step" id="q-step">1-1</span>
          <button type="button" class="q-min" id="q-min" title="收起/展开任务面板">−</button>
        </div>
        <div class="q-body" id="q-body-main">
          <div class="q-ch-row" id="q-ch-row" style="display:none">
            <button type="button" class="q-ch-btn active" id="q-ch-btn-ch1">第一章</button>
            <button type="button" class="q-ch-btn" id="q-ch-btn-ch2">第二章</button>
            <button type="button" class="q-ch-btn" id="q-ch-btn-ch3">第三章</button>
          </div>
          <div class="q-chapter" id="q-chapter">${CHAPTER_TITLE}</div>
          <div class="q-title" id="q-title"></div>
          <div class="q-desc" id="q-desc"></div>
          <div class="q-dir" id="q-dir"><span class="q-arrow" id="q-arrow">➤</span><span class="q-dir-txt" id="q-dir-txt"></span></div>
          <div class="q-actions"><button class="q-btn primary" id="q-btn1" type="button"></button><button class="q-btn" id="q-btn2" type="button"></button></div>
        </div>
        <div class="q-body hidden" id="q-body-side">
          <div id="q-ch2-side" style="display:none">
            <div class="q-sec-title">第二章支线 · 幽冥委托与十殿磨炼</div>
            <div class="q-side-text" id="q-ch2-chain-text"></div>
            <div class="q-actions"><button class="q-btn" id="q-ch2-chain-btn" type="button">寻路鬼差铁链支线</button></div>
            <div class="q-side-text" id="q-ch2-kings-text"></div>
          </div>
          <div id="q-ch3-side" style="display:none">
            <div class="q-sec-title">第三章支线 · 仙缘守信与和乐秘藏</div>
            <div class="q-side-text" id="q-ch3-side1-text"></div>
            <div class="q-actions"><button class="q-btn" id="q-ch3-side1-btn" type="button">定风珠借还仙缘</button></div>
            <div class="q-side-text" id="q-ch3-side2-text"></div>
            <div class="q-actions"><button class="q-btn" id="q-ch3-side2-btn" type="button">寻路和乐村秘藏</button></div>
          </div>
          <div class="q-sec-title">当前地图隐藏发光点</div>
          <div class="q-side-text" id="q-hidden-text"></div>
          <div class="q-actions"><button class="q-btn primary" id="q-hidden-btn" type="button">寻路最近发光点</button></div>
          <div class="q-sec-title">支线 · 灵泉静立回血</div>
          <div class="q-side-text" id="q-shrine-text"></div>
          <div class="q-actions"><button class="q-btn" id="q-shrine-btn" type="button">神行石泉谷灵泉</button></div>
          <div class="q-sec-title">称号与赏金历练</div>
          <div class="q-side-text" id="q-title-text"></div>
          <div class="q-actions"><button class="q-btn" id="q-bounty-btn" type="button">立即赏金除魔</button></div>
        </div>`;
      (hud || document.body).appendChild(panel);
      this.panel = panel;
      this.dom = {
        mainTab: panel.querySelector('#q-tab-main'), sideTab: panel.querySelector('#q-tab-side'),
        step: panel.querySelector('#q-step'), min: panel.querySelector('#q-min'),
        bodyMain: panel.querySelector('#q-body-main'), bodySide: panel.querySelector('#q-body-side'),
        title: panel.querySelector('#q-title'), desc: panel.querySelector('#q-desc'),
        dir: panel.querySelector('#q-dir'), arrow: panel.querySelector('#q-arrow'), dirTxt: panel.querySelector('#q-dir-txt'),
        b1: panel.querySelector('#q-btn1'), b2: panel.querySelector('#q-btn2'),
        hiddenText: panel.querySelector('#q-hidden-text'), hiddenBtn: panel.querySelector('#q-hidden-btn'),
        shrineText: panel.querySelector('#q-shrine-text'), shrineBtn: panel.querySelector('#q-shrine-btn'),
        titleText: panel.querySelector('#q-title-text'), bountyBtn: panel.querySelector('#q-bounty-btn'),
        chapterEl: panel.querySelector('#q-chapter'),
        chRow: panel.querySelector('#q-ch-row'), ch1Btn: panel.querySelector('#q-ch-btn-ch1'), ch2Btn: panel.querySelector('#q-ch-btn-ch2'), ch3Btn: panel.querySelector('#q-ch-btn-ch3'),
        ch2Side: panel.querySelector('#q-ch2-side'), ch2ChainText: panel.querySelector('#q-ch2-chain-text'), ch2ChainBtn: panel.querySelector('#q-ch2-chain-btn'), ch2KingsText: panel.querySelector('#q-ch2-kings-text'),
        ch3Side: panel.querySelector('#q-ch3-side'), ch3Side1Text: panel.querySelector('#q-ch3-side1-text'), ch3Side1Btn: panel.querySelector('#q-ch3-side1-btn'), ch3Side2Text: panel.querySelector('#q-ch3-side2-text'), ch3Side2Btn: panel.querySelector('#q-ch3-side2-btn')
      };

      const setTab = (t) => {
        const q = ensureQs(g); q.activeTab = t;
        this.dom.mainTab.classList.toggle('active', t === 'main');
        this.dom.sideTab.classList.toggle('active', t === 'side');
        this.dom.bodyMain.classList.toggle('hidden', t !== 'main' || q.minimized);
        this.dom.bodySide.classList.toggle('hidden', t !== 'side' || q.minimized);
      };
      this._setTab = setTab;
      this.dom.mainTab.addEventListener('click', e => { e.stopPropagation(); setTab('main'); });
      this.dom.sideTab.addEventListener('click', e => { e.stopPropagation(); setTab('side'); });
      this.dom.min.addEventListener('click', e => {
        e.stopPropagation();
        const q = ensureQs(g); q.minimized = !q.minimized;
        this.dom.min.textContent = q.minimized ? '+' : '−';
        this.panel.classList.toggle('collapsed', q.minimized);
        setTab(q.activeTab);
      });
      this.dom.b1.addEventListener('click', e => { e.stopPropagation(); if (this.curInfo && this.curInfo.action) this.curInfo.action(); });
      this.dom.b2.addEventListener('click', e => { e.stopPropagation(); if (this.curInfo && this.curInfo.action2) this.curInfo.action2(); });
      this.dom.hiddenBtn.addEventListener('click', e => {
        e.stopPropagation();
        const h = this._nearestHidden(g);
        if (h) FS.Quest.startAutoWalk(g, h.x, h.z, true);
        else g.ui.toast('当前地图隐藏发光点已全部收集完毕！');
      });
      this.dom.shrineBtn.addEventListener('click', e => { e.stopPropagation(); const s = this.getShrineDef(44, g); g.teleportToMap(44, s.tx, s.ty, 5, true); });
      this.dom.bountyBtn.addEventListener('click', e => { e.stopPropagation(); if (g.state === 'field' && !g.battle.active) g.triggerEncounter(true); });
      this.dom.min.textContent = ensureQs(g).minimized ? '+' : '−';
      this.panel.classList.toggle('collapsed', ensureQs(g).minimized);
      setTab(ensureQs(g).activeTab);
      this.dom.ch1Btn.addEventListener('click', e => { e.stopPropagation(); this.setViewChapter('ch1'); });
      this.dom.ch2Btn.addEventListener('click', e => {
        e.stopPropagation();
        if (!g.flags.chapter1_complete) { g.ui.toast('完成第一章「闹东海·收小龙女」后即可开启第二章！'); return; }
        this.setViewChapter('ch2');
      });
      this.dom.ch3Btn.addEventListener('click', e => {
        e.stopPropagation();
        if (!g.flags.chapter2_complete) { g.ui.toast('完成第二章「幽冥炼心·群英结义」后即可开启第三章「伐纣灭商·封神终章」！'); return; }
        this.setViewChapter('ch3');
      });
      if (this.dom.ch3Side1Btn) this.dom.ch3Side1Btn.addEventListener('click', e => {
        e.stopPropagation();
        if (FS.Chapter3 && FS.Chapter3.doSide1Action) FS.Chapter3.doSide1Action(g, this._helpers(g));
      });
      if (this.dom.ch3Side2Btn) this.dom.ch3Side2Btn.addEventListener('click', e => {
        e.stopPropagation();
        if (FS.Chapter3 && FS.Chapter3.doSide2Action) FS.Chapter3.doSide2Action(g, this._helpers(g));
      });
      this.dom.ch2ChainBtn.addEventListener('click', e => {
        e.stopPropagation();
        if (g.flags.ch2_chain_done) { g.ui.toast('鬼差的铁链支线已经完成！'); return; }
        if ((g.inv[109] || 0) > 0) guideToNpc(g, n => n.eventKey === 'chain_guicha', 36, 10, 18);
        else guideToPoint(g, 36, 5, 17);
      });
      setTimeout(() => this.updateObjectiveLine(g), 120);
    },

    _helpers(g) {
      return { findNpc, guideToNpc, guideToPoint, startAutoWalk: (gg, x, z, ai) => this.startAutoWalk(gg, x, z, ai) };
    },

    _activeChDef(g, q) {
      if (q.viewChapter === 'ch1') return null; // 'ch1' 对应内置第一章定义（不在扩展注册表中）
      const defs = FS.QUEST_CHAPTER_DEFS || [];
      if (!defs.length) return null;
      const unlocked = defs.filter(d => !d.isUnlocked || d.isUnlocked(g));
      if (!unlocked.length) return null;
      if (q.viewChapter) {
        const found = unlocked.find(d => d.id === q.viewChapter);
        if (found) return found;
      }
      return unlocked[unlocked.length - 1];
    },

    setViewChapter(chId) {
      const g = this.g || window.Game;
      if (!g) return;
      const q = ensureQs(g);
      q.viewChapter = chId;
      q.lastStage = computeStage(g);
      q._chLastStages = q._chLastStages || {};
      const curDef = this._activeChDef(g, q);
      if (curDef) q._chLastStages[curDef.id] = curDef.computeStage(g);
      q.minimized = false;
      this._setTab('main');
      this.updateObjectiveLine(g);
      if (this.curInfo && this.dom.title) {
        this.dom.title.textContent = this.curInfo.title;
        this.dom.desc.textContent = this.curInfo.desc;
        this.dom.step.textContent = this.curInfo.stepLabel;
      }
      if (this.dom.chapterEl) this.dom.chapterEl.textContent = this._activeChDef(g, q) ? this._activeChDef(g, q).title : CHAPTER_TITLE;
    },

    updateObjectiveLine(g) {
      if (!g || !g.ui || !g.player) return;
      const q = ensureQs(g);
      const chDef = this._activeChDef(g, q);
      if (chDef) {
        const st = chDef.computeStage(g);
        this.curInfo = chDef.getInfo(g, q, st, this._helpers(g));
        g.ui.updateObjectiveLine(st, this.curInfo, Object.keys(q.visited || {}).length);
        return;
      }
      const stage = computeStage(g);
      this.curInfo = buildQuestInfo(g, q, stage);
      g.ui.updateObjectiveLine(stage, this.curInfo, Object.keys(q.visited || {}).length);
    },

    startAutoWalk(g, targetWx, targetWz, autoInteract) {
      const ws = g.world;
      if (!ws || !g.heroActor || !ws.walk) return false;
      const w = ws.w, h = ws.h, walk = ws.walk;
      const hp = g.heroActor.group.position;
      const sx = FS.clamp(Math.floor(hp.x - ws.ox), 0, w - 1), sy = FS.clamp(Math.floor(hp.z - ws.oz), 0, h - 1);
      const N = w * h, prev = new Int32Array(N).fill(-2), qArr = new Int32Array(N);
      let head = 0, tail = 0;
      const si = sy * w + sx; qArr[tail++] = si; prev[si] = -1;
      let goal = -1, goalD = 1e9;
      while (head < tail) {
        const cur = qArr[head++], cx = cur % w, cy = (cur / w) | 0;
        const wx = cx + 0.5 + ws.ox, wz = cy + 0.5 + ws.oz;
        const dGoal = Math.hypot(wx - targetWx, wz - targetWz);
        if (dGoal < goalD) { goalD = dGoal; goal = cur; }
        if (dGoal <= 1.25) { goal = cur; break; }
        if (head > 12000) break;
        const nx = [cx > 0 ? cur - 1 : -1, cx < w - 1 ? cur + 1 : -1, cy > 0 ? cur - w : -1, cy < h - 1 ? cur + w : -1];
        for (const ni of nx) if (ni >= 0 && walk[ni] && prev[ni] === -2) { prev[ni] = cur; qArr[tail++] = ni; }
      }
      if (goal < 0 || prev[goal] === -2) { g.ui.toast('目标附近暂时走不过去，请手动靠近试试', 2400); return false; }
      const rev = [];
      let cur = goal;
      while (cur >= 0 && cur !== si) { rev.push(cur); cur = prev[cur]; }
      rev.reverse();
      this.autoPath = rev.map(i => ({ x: (i % w) + 0.5 + ws.ox, z: ((i / w) | 0) + 0.5 + ws.oz }));
      this.autoInteract = !!autoInteract;
      g.ui.toast('开始自动寻路前往目标（按方向键可随时接管取消）', 2400);
      return true;
    },

    _nearestHidden(g) {
      if (!g.heroActor) return null;
      const p = g.heroActor.group.position;
      let best = null, bd = 1e9;
      for (const h of (g.hiddens || [])) {
        if (h.obj.taken || g.flags[h.key]) continue;
        const d = Math.hypot(h.x - p.x, h.z - p.z);
        if (d < bd) { bd = d; best = h; }
      }
      return best;
    },

    getHiddenProgress(g) {
      const q = ensureQs(g);
      if (!this._hiddenKeys) {
        this._hiddenKeys = new Set();
        let total = 0;
        for (const [mk, arr] of Object.entries(D.boxes || {})) {
          (arr || []).forEach((b, i) => {
            if (!b.chest) { this._hiddenKeys.add(`box_${mk}_${b.x}_${b.y}_${i}`); total++; }
          });
        }
        this._globalHiddenTotal = total;
      }
      let globalTaken = 0;
      for (const k of Object.keys(g.flags)) if (g.flags[k] && this._hiddenKeys.has(k)) globalTaken++;
      const total = (g.hiddens || []).length;
      const taken = (g.hiddens || []).filter(h => h.obj.taken || g.flags[h.key]).length;
      return { mapId: g.mapId, total, taken, rewarded: !!q.hiddenRewarded[g.mapId], globalTaken, globalTotal: this._globalHiddenTotal || globalTaken };
    },

    checkHiddenRewards(g) {
      const q = ensureQs(g);
      const p = this.getHiddenProgress(g);
      if (p.total > 0 && p.taken >= p.total && !q.hiddenRewarded[g.mapId]) {
        q.hiddenRewarded[g.mapId] = 1;
        g.player.money = (g.player.money || 0) + 60;
        const title = q.titles.length ? (q.titles.length >= 2 ? '探秘宗师' : '寻宝奇人') : '寻宝小行家';
        if (!q.titles.includes(title)) q.titles.push(title);
        g.player.title = q.titles[q.titles.length - 1];
        p.rewarded = true; p.newlyCompleted = true; p.rewardTitle = title; p.rewardMoney = 60;
        FS.Audio.sfx('victory');
        g.ui.toast(`隐藏搜刮全收集（${p.taken}/${p.total}）！银两 +60 两，获得称号「${title}」`, 4800);
        g.updateHUD(); g.saveNow();
        this.lastHiddenReward = { mapId: g.mapId, taken: p.taken, total: p.total, money: 60, title };
      }
      return p;
    },

    getShrineDef(mapId, g) {
      const def = SHRINE_DEFS.find(s => s.mapId === (+mapId || 44)) || SHRINE_DEFS[0];
      return { mapId: def.mapId, name: def.name, tx: def.prefTx, ty: def.prefTy, radius: def.radius };
    },

    _shrineCenter(g, def) {
      if (g.mapId === def.mapId && g.world) {
        const cached = this._shrineSpotCache[def.mapId];
        if (cached && cached._worldReady) return cached;
        const w = g.world;
        let tx = def.prefTx, ty = def.prefTy, bestScore = -1e9;
        for (let y = 3; y < w.h - 3; y++) for (let x = 3; x < w.w - 3; x++) {
          if (!w.walk[y * w.w + x]) continue;
          const wx = x + 0.5 + w.ox, wz = y + 0.5 + w.oz;
          if (g.warps.some(wp => Math.hypot(wp.x - wx, wp.z - wz) < 2.4)) continue;
          let open = 0;
          for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (w.walk[(y + dy) * w.w + x + dx]) open++;
          const score = open - Math.hypot(x - def.prefTx, y - def.prefTy) * 0.8;
          if (score > bestScore) { bestScore = score; tx = x; ty = y; }
        }
        const spot = { mapId: def.mapId, name: def.name, tx, ty, radius: def.radius, x: tx + 0.5 + w.ox, z: ty + 0.5 + w.oz, _worldReady: true };
        this._shrineSpotCache[def.mapId] = spot;
        return spot;
      }
      return null;
    },

    _ensureShrineVisual(g, spot) {
      if (this._shrineGroup && this._shrineGroup.parent && this._shrineVisualMap === g.mapId) return;
      if (this._shrineGroup) this._disposeShrineGroup();
      const grp = new THREE.Group();
      const rGeo = new THREE.RingGeometry(0.85, 1.12, 40); rGeo.rotateX(-Math.PI / 2);
      const rMat = new THREE.MeshBasicMaterial({ color: 0xffd98a, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
      const ring = new THREE.Mesh(rGeo, rMat); ring.position.y = 0.04; grp.add(ring);
      const cGeo = new THREE.CircleGeometry(0.85, 32); cGeo.rotateX(-Math.PI / 2);
      const cMat = new THREE.MeshBasicMaterial({ color: 0xffb85c, transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide });
      grp.add(new THREE.Mesh(cGeo, cMat));
      grp.position.set(spot.x, 0.05, spot.z);
      g.scene.add(grp);
      this._shrineGroup = grp; this._shrineVisualMap = g.mapId;
    },

    _disposeShrineGroup() {
      if (!this._shrineGroup) return;
      if (this._shrineGroup.parent) this._shrineGroup.parent.remove(this._shrineGroup);
      this._shrineGroup.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
      this._shrineGroup = null; this._shrineVisualMap = null;
    },

    update(g, dt) {
      if (!this.inited || !g || !g.player || !g.ui) return;
      const q = ensureQs(g);
      if (FS.StoryEvents && FS.StoryEvents.update) FS.StoryEvents.update(g, dt);

      if (g.mapId != null && g.state === 'field' && q.lastMapReady === g.mapId) {
        q.visited[g.mapId] = true;
        if (g.mapId !== 1) q.leftHome = true;
      }

      if (q._autoAfterMap && g.state === 'field' && q.lastMapReady === g.mapId && g.world) {
        const req = q._autoAfterMap; q._autoAfterMap = null;
        if (req.npcPred || req.npcEventKey || req.pred) {
          const n = findNpc(g, req.pred || (nn => (req.npcEventKey && nn.eventKey === req.npcEventKey) || (req.npcPred && (nn.name || '').indexOf(req.npcPred) !== -1)));
          if (n) this.startAutoWalk(g, n.actor.group.position.x, n.actor.group.position.z, req.autoInteract !== false);
          else if (req.fallbackTx != null) this.startAutoWalk(g, req.fallbackTx + 0.5 + g.world.ox, req.fallbackTy + 0.5 + g.world.oz, req.autoInteract !== false);
        } else {
          this.startAutoWalk(g, req.tx + 0.5 + g.world.ox, req.ty + 0.5 + g.world.oz, req.autoInteract !== false);
        }
      }

      if (this.autoPath) {
        if (g.state !== 'field') this.autoPath = null;
        else if (g.ui.dlg || g.ui.menu) this.autoPath = null;
        else if (FS.Input.down.left || FS.Input.down.right || FS.Input.down.up || FS.Input.down.down) { this.autoPath = null; g.ui.toast('已手动接管移动', 1500); }
        else if (!this.autoPath.length) {
          this.autoPath = null;
          if (this.autoInteract) { this.autoInteract = false; try { g.interact(); } catch (e) {} }
        } else {
          const hp = g.heroActor.group.position;
          let guard = 0;
          while (this.autoPath && this.autoPath.length && guard++ < 5) {
            const wp = this.autoPath[0], dx = wp.x - hp.x, dz = wp.z - hp.z, d = Math.hypot(dx, dz);
            if (d < 0.09) { this.autoPath.shift(); continue; }
            const step = Math.min(d, 5.4 * dt);
            const nx = hp.x + dx / d * step, nz = hp.z + dz / d * step;
            if (FS.World.isWalkable(g.world, nx, nz, 0.24)) { hp.x = nx; hp.z = nz; g.heroActor.userData.worldYaw = Math.atan2(dx, dz); }
            else this.autoPath.shift();
            break;
          }
          if (this.autoPath && !this.autoPath.length) {
            this.autoPath = null;
            if (this.autoInteract) { this.autoInteract = false; setTimeout(() => { try { g.interact(); } catch (e) {} }, 120); }
          }
        }
      }

      this._updateShrine(g, dt);
      if (!g.battle.active && g.state === 'field') this.checkHiddenRewards(g);

      if (q.bountyStart != null && q.wins - q.bountyStart >= 3) {
        q.bountyStart = q.wins;
        g.player.money += 100; g.addItem(93, 2);
        g.updateHUD(); FS.Audio.sfx('victory');
        g.ui.toast('赏金除魔达成：银两 +100 两、药草 ×2！', 4200);
        g.saveNow();
      }

      const chDef = this._activeChDef(g, q);
      let info, stage;
      if (chDef) {
        stage = chDef.computeStage(g);
        q._chLastStages = q._chLastStages || {};
        const chName = chDef.id === 'ch3' ? '第三章' : (chDef.toastName || '第二章');
        if (q._chLastStages[chDef.id] == null) q._chLastStages[chDef.id] = stage;
        else if (q._chLastStages[chDef.id] !== stage) {
          q._chLastStages[chDef.id] = stage;
          const stInfo = chDef.getInfo(g, q, stage, this._helpers(g));
          g.ui.toast(stage < (chDef.totalSteps || 8) ? `${chName}推进：${stInfo.title.split('（')[0]}` : (chDef.completeToast || `${chName}完成！`), 3400);
        }
        if (chDef.onUpdate) chDef.onUpdate(g, dt);
        info = chDef.getInfo(g, q, stage, this._helpers(g));
      } else {
        stage = computeStage(g);
        if (q.lastStage < 0) q.lastStage = stage;
        else if (q.lastStage !== stage) {
          q.lastStage = stage;
          g.ui.toast(stage < 6 ? `主线推进：${['陈塘启程', '北海夺珠', '定海破涡', '新月岛遇龙女', '决战东海龙王', '龙女入队'][stage]}` : '第一章「闹东海 · 收小龙女」完成！', 3200);
        }
        info = buildQuestInfo(g, q, stage);
      }
      this.curInfo = info;

      const onSameMap = info.targetMap == null || info.targetMap === g.mapId;
      let tx = null, tz = null;
      if (onSameMap) {
        if (info.wx != null && info.wz != null) { tx = info.wx; tz = info.wz; }
        else if (!chDef && info.targetMap === 1) { tx = 9.5 + (g.world ? g.world.ox : -17.5); tz = 16.5 + (g.world ? g.world.oz : -17.5); }
      }
      if (!chDef && onSameMap && info.targetMap === g.mapId) {
        let n = null;
        if (stage === 0) n = findNpc(g, !g.flags.met_lijing ? '李靖' : (!g.flags.met_yinshi ? '殷氏' : null));
        else if (stage === 1) n = findNpc(g, nn => nn.eventKey === 'beihai_king' || nn.name === '北海龙王');
        else if (stage === 3) n = findNpc(g, '小龙女');
        else if (stage === 4) n = findNpc(g, nn => nn.name && nn.name.indexOf('东海龙王') !== -1);
        if (n) { tx = n.actor.group.position.x; tz = n.actor.group.position.z; }
      }
      const showB = tx != null && g.state === 'field' && !g.battle.active;
      this.beacon.grp.visible = showB;
      if (showB) {
        this.questTargetWorld = { x: tx, z: tz };
        const t = performance.now() * 0.001;
        this.beacon.grp.position.set(tx, 0, tz);
        const ps = 0.9 + ((t * 1.4) % 1) * 0.9;
        this.beacon.pulse.scale.setScalar(ps);
        this.beacon.pulse.material.opacity = Math.max(0.05, 0.55 - ((t * 1.4) % 1) * 0.5);
        this.beacon.gem.position.y = 2.85 + Math.sin(t * 3) * 0.16;
        this.beacon.gem.rotation.y = t * 1.8;
      } else this.questTargetWorld = null;

      this.tAcc += dt;
      if (this.tAcc < 0.25) return;
      this.tAcc = 0;
      this.updateObjectiveLine(g);

      const ch2Unlocked = !!(g.flags && g.flags.chapter1_complete);
      const ch3Unlocked = !!(g.flags && g.flags.chapter2_complete);
      if (this.dom.chRow) {
        this.dom.chRow.style.display = ch2Unlocked ? 'flex' : 'none';
        this.dom.ch1Btn.classList.toggle('active', !chDef);
        this.dom.ch2Btn.classList.toggle('active', !!chDef && chDef.id === 'ch2');
        if (this.dom.ch3Btn) {
          this.dom.ch3Btn.classList.toggle('active', !!chDef && chDef.id === 'ch3');
          this.dom.ch3Btn.classList.toggle('locked', !ch3Unlocked);
          this.dom.ch3Btn.title = ch3Unlocked ? '查看第三章主线' : '完成第二章「幽冥炼心·群英结义」后开启';
        }
      }
      if (this.dom.chapterEl) {
        const cTitle = chDef ? chDef.title : CHAPTER_TITLE;
        if (this.dom.chapterEl.textContent !== cTitle) this.dom.chapterEl.textContent = cTitle;
      }
      if (this.dom.title.textContent !== info.title) this.dom.title.textContent = info.title;
      if (this.dom.desc.textContent !== info.desc) this.dom.desc.textContent = info.desc;
      if (this.dom.step.textContent !== info.stepLabel) this.dom.step.textContent = info.stepLabel;
      this.panel.classList.toggle('collapsed', q.minimized);
      this.dom.min.textContent = q.minimized ? '+' : '−';
      this._setTab(q.activeTab);
      if (g.ui && g.ui._syncQuestPosition) g.ui._syncQuestPosition();
      if (this.dom.ch2Side) {
        this.dom.ch2Side.style.display = ch2Unlocked ? '' : 'none';
        const ch2Def = FS.Chapter2 && FS.Chapter2.questDef;
        if (ch2Def && ch2Def.sideSummary) {
          const s = ch2Def.sideSummary(g);
          if (s && s.chainText != null) this.dom.ch2ChainText.textContent = s.chainText;
          if (s && s.kingsText != null) this.dom.ch2KingsText.textContent = s.kingsText;
        }
      }
      if (this.dom.ch3Side) {
        this.dom.ch3Side.style.display = ch3Unlocked ? '' : 'none';
        if (ch3Unlocked && FS.Chapter3 && FS.Chapter3.sideExtra) {
          const s3 = FS.Chapter3.sideExtra(g);
          if (this.dom.ch3Side1Text.textContent !== s3.side1Text) this.dom.ch3Side1Text.textContent = s3.side1Text;
          if (this.dom.ch3Side2Text.textContent !== s3.side2Text) this.dom.ch3Side2Text.textContent = s3.side2Text;
          if (this.dom.ch3Side1Btn) this.dom.ch3Side1Btn.textContent = g.flags.ch3_returned_dingfeng ? '定风珠仙缘已结' : (FS.Chapter3.hasDingfeng && FS.Chapter3.hasDingfeng(g) ? (g.flags.ch3_wind_calmed ? '去九鼎山归还定风珠' : '定风珠破青龙妖风') : '向灵霄真人求推荐信');
          if (this.dom.ch3Side2Btn) this.dom.ch3Side2Btn.textContent = g.flags.ch3_hele_rewarded ? '和乐秘藏已集齐' : '寻路和乐村秘藏';
        }
      }

      if (tx != null && g.heroActor) {
        const hp = g.heroActor.group.position;
        const dist = Math.hypot(tx - hp.x, tz - hp.z);
        const vA = new THREE.Vector3(hp.x, 0.6, hp.z).project(g.camera);
        const vB = new THREE.Vector3(tx, 0.6, tz).project(g.camera);
        const ang = Math.atan2(-(vB.y - vA.y) * window.innerHeight, (vB.x - vA.x) * window.innerWidth) * 180 / Math.PI;
        this.dom.arrow.style.transform = 'rotate(' + ang.toFixed(0) + 'deg)';
        this.dom.dir.style.visibility = 'visible';
        this.dom.dirTxt.textContent = dist < 1.3 ? '就在附近（' + info.targetLabel + '）' : '距 ' + info.targetLabel + ' 约 ' + Math.round(dist) + ' 米';
      } else if (info.targetMap != null && info.targetMap !== g.mapId) {
        const dm = D.maps[String(info.targetMap)] || {};
        this.dom.dir.style.visibility = 'visible';
        this.dom.arrow.style.transform = 'rotate(0deg)';
        this.dom.dirTxt.textContent = '目标在「' + (dm.desc || dm.name || info.targetLabel) + '」，可一键前往';
      } else this.dom.dir.style.visibility = 'hidden';

      if (info.actionLabel) { this.dom.b1.style.display = ''; this.dom.b1.textContent = info.actionLabel; this.dom.b1.disabled = g.battle.active; }
      else this.dom.b1.style.display = 'none';
      if (info.action2Label) { this.dom.b2.style.display = ''; this.dom.b2.textContent = info.action2Label; }
      else this.dom.b2.style.display = 'none';

      const hpProg = this.checkHiddenRewards(g);
      this.dom.hiddenText.textContent = `当前地图：${g.mapMeta ? g.mapMeta.name : ''} 隐藏发光点已搜 ${hpProg.taken}/${hpProg.total}${hpProg.rewarded && hpProg.total > 0 ? '（已领全收集奖励）' : ''}；全图累计 ${hpProg.globalTaken}/${hpProg.globalTotal}。`;
      this.dom.hiddenBtn.disabled = hpProg.taken >= hpProg.total || !this._nearestHidden(g);
      const shDef = SHRINE_DEFS.find(s => s.mapId === g.mapId);
      this.dom.shrineText.textContent = shDef
        ? `你正处于「${shDef.name}」区域：原地不动 ${this.shrineStillTime.toFixed(1)} / 3.0 秒即可回满全队 HP/MP 并解毒（已触发 ${this.shrineTriggerCount} 次，冷却 ${this.shrineCooldown.toFixed(0)}s）。`
        : '前往石泉谷（地图44）金色灵泉阵原地静立 3 秒，免费回满全队 HP/MP 并解除中毒。';
      this.dom.shrineBtn.disabled = g.battle.active;
      this.dom.titleText.textContent = `称号：${q.titles.length ? q.titles.join(' · ') : '（暂无，去搜刮隐藏发光点或完成主线）'}${g.player.title ? '｜当前佩戴：' + g.player.title : ''}`;
    },

    _updateShrine(g, dt) {
      const def = SHRINE_DEFS.find(s => s.mapId === g.mapId);
      if (!def || g.state !== 'field') {
        this.shrineStillTime = 0;
        this.shrineState = { stillTime: 0, triggerCount: this.shrineTriggerCount, inZone: false, mapId: g.mapId };
        if (this._shrineGroup && this._shrineVisualMap !== g.mapId) this._disposeShrineGroup();
        this._prevHeroPos = g.heroActor ? { x: g.heroActor.group.position.x, z: g.heroActor.group.position.z } : null;
        return;
      }
      const spot = this._shrineCenter(g, def);
      if (!spot) return;
      this._ensureShrineVisual(g, spot);
      this.shrineCooldown = Math.max(0, (this.shrineCooldown || 0) - dt);
      const p = g.heroActor.group.position;
      const prev = this._prevHeroPos || { x: p.x, z: p.z };
      const moveD = Math.hypot(p.x - prev.x, p.z - prev.z);
      this._prevHeroPos = { x: p.x, z: p.z };
      const inZone = Math.hypot(p.x - spot.x, p.z - spot.z) <= spot.radius;
      const busy = g.ui.isBlocking() || (g.battle && g.battle.active);
      if (inZone && !busy && this.shrineCooldown <= 0) {
        const speed = moveD / Math.max(dt, 0.001);
        if (speed < 0.3) this.shrineStillTime += dt;
        else this.shrineStillTime = Math.max(0, this.shrineStillTime - dt * 3);
      } else if (!inZone) this.shrineStillTime = 0;

      if (this.shrineStillTime >= 3.0 && this.shrineCooldown <= 0) {
        for (const m of g.party || [g.player]) {
          m.hp = m.maxHp; m.mp = m.maxMp;
          if (m.qi != null && m.qi < 6) m.qi = 6;
          m.poison = 0; m.poisoned = false;
        }
        const pos = p.clone();
        FS.UI.spawnBurst(g.scene, pos.clone().add(new THREE.Vector3(0, 0.6, 0)), 0xffd76b);
        FS.UI.spawnBurst(g.scene, pos.clone().add(new THREE.Vector3(0, 1.2, 0)), 0xfff1b8);
        for (let i = 0; i < 3; i++) FS.UI.rings2d.push({ wx: pos.x, wy: 0.3 + i * 0.2, wz: pos.z, r0: 8 + i * 8, r1: 120 + i * 25, color: i % 2 ? '#fff0a8' : '#ffbe5c', age: 0, life: 1.3, lw: 5 });
        this.shrineStillTime = 0;
        this.shrineCooldown = 12;
        this.shrineTriggerCount++;
        g.player.qs = g.player.qs || {};
        g.player.qs.shrineHeals = (g.player.qs.shrineHeals || 0) + 1;
        g.player.qs.lastShrineAt = Date.now();
        FS.Audio.sfx('heal');
        g.updateHUD(); g.saveNow();
        g.ui.toast('石泉灵韵：暖光笼罩，全队 HP/MP 回满、异常状态尽除！', 4000);
      }
      this.shrineState = { stillTime: +this.shrineStillTime.toFixed(2), triggerCount: this.shrineTriggerCount, cooldown: +this.shrineCooldown.toFixed(2), inZone, mapId: g.mapId, spot: { x: +spot.x.toFixed(2), z: +spot.z.toFixed(2), radius: spot.radius } };
    },

    getShrineSpot(g) {
      const def = SHRINE_DEFS.find(s => s.mapId === (g.mapId || 44)) || SHRINE_DEFS[0];
      return this._shrineCenter(g, def);
    }
  };
})();
