/* 回合制战斗：支持 party[] 多角色回合、固定 Boss 战、秘宝破防护盾、法术（MP）与战气技能，直接发生在 HD-2D 立体场景中 */
(function () {
  'use strict';
  const FS = window.FS;
  const D = FS.DATA;

  const sleep = ms => new Promise(r => setTimeout(r, ms));

  const SKILL_LIBRARY = FS.SKILL_LIBRARY = {
    sweep: { id: 'sweep', name: '横扫千军', cost: 3, mpCost: 0, target: 'allEnemies', kind: 'sweep', fx: 'sweep', desc: '挥舞混天绫席卷全场，消耗3战气对敌方全体造成物理一击（受护盾减伤）' },
    qianKun: { id: 'qianKun', name: '乾坤一掷', cost: 4, mpCost: 0, target: 'enemy', kind: 'qianKun', fx: 'qianKun', desc: '祭出乾坤圈重创单体（2.35倍伤害），消耗4战气，取消目标不扣战气' },
    focus: { id: 'focus', name: '凝神聚气', cost: 0, mpCost: 0, target: 'self', kind: 'focus', fx: 'buff', desc: '不耗战气，凝神回气 +4，并恢复少量气血' },
    tiShen: { id: 'tiShen', name: '提神术', cost: 0, mpCost: 6, target: 'ally', kind: 'tiShen', fx: 'heal', desc: '小龙女法术：耗6 MP，回复我方单体气血（随等级提升）' },
    jieDu: { id: 'jieDu', name: '解毒术', cost: 0, mpCost: 3, target: 'ally', kind: 'jieDu', fx: 'heal', desc: '小龙女法术：耗3 MP，解除我方单体中毒状态' },
    raoHun: { id: 'raoHun', name: '扰魂术', cost: 0, mpCost: 10, target: 'enemy', kind: 'raoHun', fx: 'water', desc: '小龙女法术：耗10 MP，对敌方单体造成法术伤害（可穿透物理水幕）' },
    // 第二章通用招式库（v40 平衡校准：对齐蓝耗与高阶法术收益）
    huoJianQiang: { id: 'huoJianQiang', name: '火尖枪·莲华破', generic: true, kind: 'physSingle', mult: 2.6, cost: 0, mpCost: 12, target: 'enemy', fx: 'fire', desc: '莲花化身绝技：耗12 MP，火尖枪烈火爆击单体（2.6倍物理伤害，受邪阵减伤）' },
    huanZhuoJi: { id: 'huanZhuoJi', name: '幻啄鸡', generic: true, kind: 'magicSingle', base: 32, perLv: 2.8, atkScale: 0.90, cost: 0, mpCost: 7, target: 'enemy', color: '#ffe28a', fx: 'holy', desc: '杨戬法术：耗7 MP，幻化神禽啄击敌单体' },
    huanDuGong: { id: 'huanDuGong', name: '幻毒蚣', generic: true, kind: 'magicSingle', base: 38, perLv: 3.2, atkScale: 0.90, poisonChance: 0.65, poisonRounds: 3, cost: 0, mpCost: 10, target: 'enemy', color: '#a8ff7a', fx: 'poison', desc: '杨戬法术：耗10 MP，幻毒蚣噬敌（强力法术伤害，65%概率使敌中毒3回合）' },
    huanLeiGong: { id: 'huanLeiGong', name: '幻雷公', generic: true, kind: 'magicAll', base: 38, perLv: 3.2, atkScale: 0.95, cost: 0, mpCost: 16, target: 'allEnemies', color: '#8fd8ff', fx: 'thunder', desc: '杨戬法术：耗16 MP，雷公震击敌方全体' },
    hunShui: { id: 'hunShui', name: '昏睡术', generic: true, kind: 'sleepEnemy', rounds: 2, cost: 0, mpCost: 4, target: 'enemy', fx: 'sleep', desc: '姜子牙法术：耗4 MP，使敌昏睡2回合无法行动（对妖王Boss无效且不耗蓝）' },
    jiBing: { id: 'jiBing', name: '疾兵术', generic: true, kind: 'buffAtk', mult: 2, rounds: 2, cost: 0, mpCost: 10, target: 'ally', fx: 'buff', desc: '姜子牙法术：耗10 MP，使我方一名队友接下来攻击伤害翻倍（持续约2轮）' },
    tianGang: { id: 'tianGang', name: '天罡术', generic: true, kind: 'buffDef', mult: 2, rounds: 2, cost: 0, mpCost: 5, target: 'ally', fx: 'buff', desc: '姜子牙法术：耗5 MP，使我方一名队友防御翻倍（持续约2轮）' },
    xuanGuang: { id: 'xuanGuang', name: '炫光术', generic: true, kind: 'magicAll', base: 42, perLv: 3.5, atkScale: 1.05, cost: 0, mpCost: 16, target: 'allEnemies', color: '#c9b3ff', fx: 'holy', desc: '姜子牙法术：耗16 MP，炫目神光灼烧敌方全体' },
    qiangShen: { id: 'qiangShen', name: '强神术', generic: true, kind: 'healAll', base: 32, perLv: 4.0, cost: 0, mpCost: 18, target: 'allAllies', fx: 'heal', desc: '姜子牙法术：耗18 MP，神光沐浴我方全体，恢复全队气血' },
    // v37/v40: 四主角进阶法术与绝技（随等级自动领悟）
    sanMeiHuo: { id: 'sanMeiHuo', name: '三昧真火', generic: true, kind: 'magicAll', base: 34, perLv: 3.0, atkScale: 0.90, cost: 0, mpCost: 12, target: 'allEnemies', color: '#ff7847', fx: 'fire', desc: '哪吒法术（Lv.10）：耗12 MP，口吐三昧真火焚烧敌方全体' },
    fengHuoLun: { id: 'fengHuoLun', name: '风火轮·破阵', generic: true, kind: 'physSingle', mult: 2.95, cost: 5, mpCost: 0, target: 'enemy', fx: 'fire', desc: '哪吒绝技（Lv.14）：耗5战气，脚踏风火轮极速破阵重创单体（2.95倍物理伤害）' },
    bingPoJue: { id: 'bingPoJue', name: '冰魄诀', generic: true, kind: 'magicAll', base: 32, perLv: 2.8, atkScale: 0.88, cost: 0, mpCost: 10, target: 'allEnemies', color: '#7ee6ff', fx: 'water', desc: '小龙女法术（Lv.9）：耗10 MP，唤起东海寒潮席卷敌方全体（可穿透物理水幕）' },
    ganLuShu: { id: 'ganLuShu', name: '回春甘露', generic: true, kind: 'healAll', base: 28, perLv: 3.4, curePoison: true, cost: 0, mpCost: 14, target: 'allAllies', fx: 'heal', desc: '小龙女法术（Lv.13）：耗14 MP，龙宫甘露普降，全队回血并解除中毒' },
    tianYanPo: { id: 'tianYanPo', name: '天眼破妄', generic: true, kind: 'magicSingle', base: 52, perLv: 4.0, atkScale: 1.15, cost: 0, mpCost: 11, target: 'enemy', color: '#ffe57f', fx: 'holy', desc: '杨戬法术（Lv.11）：耗11 MP，额间天眼射出破邪神光重创敌单体' },
    baGuaHuTi: { id: 'baGuaHuTi', name: '玄功护体', generic: true, kind: 'buffDefAll', mult: 2, rounds: 2, cost: 0, mpCost: 12, target: 'allAllies', fx: 'buff', desc: '杨戬法术（Lv.15）：耗12 MP，八九玄功护持全队，全体防御翻倍（持续2轮）' },
    jiuTianLei: { id: 'jiuTianLei', name: '九天雷劫', generic: true, kind: 'magicAll', base: 50, perLv: 4.0, atkScale: 1.15, cost: 0, mpCost: 20, target: 'allEnemies', color: '#78d4ff', fx: 'thunder', desc: '姜子牙法术（Lv.14）：耗20 MP，引动九天玄雷轰击敌方全体' },
    fengShenGuang: { id: 'fengShenGuang', name: '打神鞭·镇魂', generic: true, kind: 'magicSingle', base: 68, perLv: 4.6, atkScale: 1.25, cost: 0, mpCost: 14, target: 'enemy', color: '#ffd97a', fx: 'holy', desc: '姜子牙绝技（Lv.17）：耗14 MP，祭起打神鞭神光重击敌单体，强力斩杀' }
  };

  const Battle = FS.Battle = class {
    constructor(game) {
      this.game = game;
      this.active = false;
      this.ended = false;
      this.enemies = [];
      this.allies = [];
      this.partyAllyActors = [];
      this.tags = [];
      this.slashPool = [];
      this.activeFx = [];
      this._fxTimeouts = [];
      this.keyHandler = null;
      this.targetResolve = null;
      this.targetIdx = 0;
      this.speedMult = 1;
      this.heroKnock = null;
      this.heroOffset = null;
      this.bossConfig = null;
      this.isBossBattle = false;
      this.cannotEscape = false;
      this.shield = null;
      this.shieldGroup = null;
      this.activeUnit = null;
      this.lastStrikeResult = null;
      this.lastSkillCast = null;
      this.shieldBreakHistory = [];
      this.poisonLog = [];
      this._resolveBattle = null;
      this._battlePromise = null;
    }

    _sleep(ms) { return sleep(ms / (this.speedMult || 1)); }

    _resetAutoTimer() {
      clearInterval(this.autoTimer);
      this.autoTimer = null;
      if (this.active && !this.ended) {
        this.autoTimer = setInterval(() => this.autoTick(), Math.max(180, Math.round(650 / (this.speedMult || 1))));
      }
    }

    setSpeed(mult) {
      this.speedMult = mult === 2 ? 2 : 1;
      FS.UI.fxSpeed = this.speedMult;
      const b = document.getElementById('btn-battle-speed');
      if (b) {
        b.textContent = this.speedMult === 2 ? '2x 倍速：开' : '2x 倍速：关';
        b.classList.toggle('on', this.speedMult === 2);
      }
      this._resetAutoTimer();
    }

    toggleSpeed() {
      this.setSpeed(this.speedMult === 2 ? 1 : 2);
      FS.Audio.sfx('cursor');
    }

    startBoss(bossConfig) { return this.start(null, bossConfig || {}); }

    _memberWeaponBonus(m) { return this.game.equipWeaponBonus ? this.game.equipWeaponBonus(m) : 0; }
    _memberArmorBonus(m) { return this.game.equipArmorBonus ? this.game.equipArmorBonus(m) : 0; }

    _skillsForMember(m) {
      const ids = (m && Array.isArray(m.skills) && m.skills.length) ? m.skills : ['sweep', 'qianKun', 'focus'];
      return ids.map(id => SKILL_LIBRARY[id] || (typeof id === 'object' ? id : null)).filter(Boolean);
    }

    start(groupIds, bossConfig) {
      if (this.active) return this._battlePromise || Promise.resolve({ win: false });
      const g = this.game;
      if (g.ensureParty) g.ensureParty();
      this.bossConfig = bossConfig || null;
      this.isBossBattle = !!bossConfig;
      this.cannotEscape = !!(bossConfig && bossConfig.cannotEscape !== false);
      this._battlePromise = new Promise(resolve => { this._resolveBattle = resolve; });

      this.active = true; this.ended = false;
      this.enemies = []; this.allies = []; this.partyAllyActors = []; this.tags = [];
      this.shield = null; this.shieldBreakHistory = []; this.lastStrikeResult = null; this.activeUnit = null; this.lastOutcome = null;
      this.phase2TriggeredCount = 0;

      g.state = 'battle';
      g.ui.closeAllMenus();
      g.ui.hideDialog();
      for (const n of (g.npcs || [])) if (n.actor && n.actor.group) n.actor.group.visible = false;
      if (g.ui.toggleHudFold) g.ui.toggleHudFold(false);
      const hudEl = document.getElementById('hud');
      if (hudEl) hudEl.classList.add('battle-mode');
      FS.Audio.sfx('battle');
      if (FS.Audio.playBattleBgm) FS.Audio.playBattleBgm(this.isBossBattle);
      g.ui.bannerText(bossConfig && bossConfig.bannerText ? bossConfig.bannerText : '遭 遇 妖 魔', 1600);

      this.guarding = false; this.heroOffset = null; this.heroKnock = null;
      this.clearActiveFx();

      const fieldParty = (g.party && g.party.length) ? g.party : [g.player];
      const memberList = fieldParty.slice();
      if (bossConfig && bossConfig.guestMemberId && !memberList.some(m => m.id === bossConfig.guestMemberId) && g.createMemberFromTemplate) {
        this._guestMember = g.createMemberFromTemplate(bossConfig.guestMemberId);
        memberList.push(this._guestMember);
      } else this._guestMember = null;
      for (const m of fieldParty) if (m.qi != null) m.qi = FS.clamp(m.qi, 0, 10);

      const baseYaw = g.camYaw;
      const tryAngles = [0, 0.5, -0.5, 1.0, -1.0, 2.0, -2.0, Math.PI];
      const rawEnemies = this._buildEnemySpecs(groupIds, bossConfig);
      const hp = g.heroActor.group.position.clone();
      this.fieldHeroPos = hp.clone();
      let bestYaw = baseYaw, bestScore = -1e9;
      for (const off of tryAngles) {
        const a = baseYaw + off;
        const fx = Math.sin(a), fz = Math.cos(a);
        const rx = -fz, rz = fx;
        let score = 0;
        for (let i = 0; i < Math.max(1, rawEnemies.length); i++) {
          const o = (i - (Math.max(1, rawEnemies.length) - 1) / 2) * 2.1;
          score += (g.posFree(hp.x + fx * 3.3 + rx * o, hp.z + fz * 3.3 + rz * o) ? 3 : -2);
        }
        for (let i = 0; i < memberList.length; i++) {
          const ao = (i - (memberList.length - 1) / 2) * 1.65;
          score += (g.posFree(hp.x - fx * 0.5 + rx * ao, hp.z - fz * 0.5 + rz * ao) ? 2 : -3);
        }
        if (score > bestScore) { bestScore = score; bestYaw = a; }
      }
      this.cf = new THREE.Vector3(Math.sin(bestYaw), 0, Math.cos(bestYaw)).normalize();
      this.cr = new THREE.Vector3(-this.cf.z, 0, this.cf.x);
      this.heroBase = hp.clone();
      g.faceHeroWorld(this.cf.x, this.cf.z);

      const nA = memberList.length;
      this.allies = memberList.map((m, i) => {
        const off = (i - (nA - 1) / 2) * 1.65;
        const bx = hp.x + this.cr.x * off, bz = hp.z + this.cr.z * off;
        return { m, index: i, x: bx, z: bz, base: new THREE.Vector3(bx, 0, bz), actor: i === 0 ? g.heroActor : null, offset: { x: 0, z: 0 }, knock: { x: 0, z: 0 }, lunge: 0, guarding: false, isGuest: m === this._guestMember };
      });
      this.allyBaseCenter = this.allies.reduce((acc, u) => acc.add(u.base), new THREE.Vector3()).multiplyScalar(1 / Math.max(1, this.allies.length));
      if (this.allies[0]) {
        this.heroOffset = this.allies[0].offset;
        this.heroKnock = this.allies[0].knock;
      }

      const sharedShield = bossConfig && bossConfig.shield ? Object.assign({ active: true, damageScale: 0.15 }, bossConfig.shield) : null;
      this.shield = sharedShield;
      const nE = Math.min(4, rawEnemies.length);
      this.enemies = rawEnemies.slice(0, 4).map((spec, i) => {
        const off = (i - (nE - 1) / 2) * 2.15;
        const p = hp.clone().addScaledVector(this.cf, 3.3).addScaledVector(this.cr, off);
        const sh = spec.shield === false ? null : (spec.shield ? (sharedShield || Object.assign({}, spec.shield)) : (sharedShield || null));
        if (spec.isMainBoss && sh) this.shield = sh;
        const diff = (FS.getDifficulty && FS.getDifficulty()) || { enemyHp: 1, enemyAtk: 1, enemyDef: 1 };
        const sHp = Math.max(1, Math.round(spec.hp * (diff.enemyHp || 1)));
        const sAtk = Math.max(1, Math.round(spec.atk * (diff.enemyAtk || 1)));
        const sDef = Math.max(0, Math.round((spec.def || 0) * (diff.enemyDef || 1)));
        const md = { name: spec.name, res: spec.res, hp: sHp, atk: sAtk, def: sDef, agi: spec.agi || 10, exp: spec.exp || 0, money: spec.money || 0 };
        const enemyObj = {
          id: spec.monsterId || i + 1, monsterId: spec.monsterId, md, url: spec.url,
          name: spec.name, isMainBoss: !!spec.isMainBoss,
          bossId: spec.bossId || (bossConfig && bossConfig.id) || null,
          baseMaxHp: spec.hp, baseAtk: spec.atk, baseDef: spec.def || 0,
          hp: sHp, maxHp: sHp, exp: spec.exp, money: spec.money,
          x: p.x, z: p.z, lunge: 0, knock: 0, dying: 0, flashT: 0, actor: null,
          shield: sh, poisonOnHitChance: spec.poisonOnHitChance || 0
        };
        if (g.recordBestiary) g.recordBestiary(enemyObj, false);
        return enemyObj;
      });
      if (this.isBossBattle && !this.enemies.some(e => e.isMainBoss) && this.enemies.length) this.enemies[0].isMainBoss = true;
      if (this.shield) for (const e of this.enemies) if (e.isMainBoss) { e.shield = this.shield; break; }

      const jobs = [];
      this.enemies.forEach((e, i) => {
        const url = e.url || ('assets/monster/' + e.md.res + '.png');
        const baseWh = FS.clamp(1.45 + e.maxHp * 0.008, 1.5, 2.3);
        const wh = this.isBossBattle ? Math.min(2.95, baseWh * 1.18) : baseWh;
        jobs.push(FS.createVoxelMonster(url, wh).then(actor => {
          if (!this.active) { actor.dispose(); return; }
          actor.group.position.set(e.x, 0, e.z);
          actor.flashT = 0;
          actor.baseYaw = Math.atan2(hp.x - e.x, hp.z - e.z);
          actor.mesh.rotation.y = actor.baseYaw;
          g.actorsGroup.add(actor.group);
          e.actor = actor;
          const div = document.createElement('div');
          div.className = 'enemy-tag' + (e.isMainBoss ? ' is-boss' : '') + (e.shield && e.shield.active ? ' shielded' : '');
          div.innerHTML = `<div class="e-cursor">▼</div><div class="e-name"></div><div class="e-hp"><div class="e-hp-trail"></div><div class="e-hp-fill"></div></div><div class="e-hp-txt"></div><div class="e-badges"></div>`;
          div.addEventListener('click', () => this.pickTarget(i));
          document.getElementById('battle-targets').appendChild(div);
          this.tags.push({ el: div, e: e, lastBadgeSig: '', lastNameSig: '' });
        }).catch(err => { console.error('enemy actor load failed', err); }));
      });

      this.allies.forEach((u, i) => {
        if (i === 0) return;
        jobs.push(FS.createCharActor(u.m.spriteKey || 'npc049', 1.12).then(actor => {
          if (!this.active) { actor.dispose(); return; }
          actor.group.position.set(u.base.x, 0, u.base.z);
          u.actor = actor;
          this.partyAllyActors.push(actor);
          g.actorsGroup.add(actor.group);
          actor.setDir(6);
          actor.faceCamera(g.camera.position);
        }).catch(err => { console.error('ally actor load failed', err); }));
      });

      document.getElementById('battle-ui').classList.remove('hidden');
      if (FS.applyTouchPadVisibility) FS.applyTouchPadVisibility(false);
      this.autoOn = false;
      const abBtn = document.getElementById('btn-auto-battle');
      if (abBtn) abBtn.textContent = '自动战斗：关';
      this.setSpeed(this.speedMult || 1);
      g.battleCam = { t: 0, center: this.allyBaseCenter.clone().addScaledVector(this.cf, 1.7) };
      g.updateHUD();

      Promise.all(jobs).then(() => {
        if (!this.active) return;
        this._ensureShieldVisual();
        this.runBattle();
      });
      return this._battlePromise;
    }

    _buildEnemySpecs(groupIds, bossConfig) {
      if (bossConfig) {
        const list = Array.isArray(bossConfig.enemies) && bossConfig.enemies.length ? bossConfig.enemies : [bossConfig];
        return list.slice(0, 4).map((ec, idx) => {
          const mid = ec.monsterId || (ec.id && D.monsters[String(ec.id)] ? ec.id : null);
          const base = (mid && D.monsters[String(mid)]) ? D.monsters[String(mid)] : (D.monsters['1'] || {});
          return {
            monsterId: mid || base.id, id: ec.id || (bossConfig.id || 'boss'), bossId: bossConfig.id || null,
            name: ec.name || bossConfig.name || base.name || '妖魔',
            res: ec.res || base.res || 'Monster_001', url: ec.url || null,
            hp: Math.max(1, ec.hp || bossConfig.hp || base.hp || 100),
            atk: Math.max(1, ec.atk || bossConfig.atk || base.atk || 10),
            def: ec.def != null ? ec.def : (bossConfig.def != null ? bossConfig.def : (base.def || 5)),
            agi: ec.agi || base.agi || 10,
            exp: ec.exp != null ? ec.exp : (bossConfig.exp != null ? bossConfig.exp : (base.exp || 50)),
            money: ec.money != null ? ec.money : (bossConfig.money != null ? bossConfig.money : (base.money || 50)),
            isMainBoss: ec.isMainBoss !== undefined ? !!ec.isMainBoss : (idx === 0),
            shield: ec.shield || (idx === 0 ? bossConfig.shield : null),
            poisonOnHitChance: ec.poisonOnHitChance != null ? ec.poisonOnHitChance : (bossConfig.poisonOnHitChance || 0)
          };
        });
      }
      const ids = (groupIds || [1, 2]).filter(id => D.monsters[String(id)]);
      return ids.slice(0, 4).map(id => {
        const md = D.monsters[String(id)];
        return { monsterId: id, name: md.name, res: md.res, hp: md.hp, atk: md.atk, def: md.def, agi: md.agi, exp: md.exp, money: md.money, isMainBoss: false, shield: null, poisonOnHitChance: 0 };
      });
    }

    _ensureShieldVisual() {
      this._disposeShieldVisual();
      if (!this.shield || !this.shield.active) return;
      const boss = this.enemies.find(e => e.isMainBoss && e.shield && e.shield.active) || this.enemies.find(e => e.shield && e.shield.active);
      if (!boss) return;
      const grp = new THREE.Group();
      const r = Math.max(1.2, (boss.actor ? boss.actor.worldHeight : 2) * 0.66);
      const shellGeo = new THREE.SphereGeometry(r, 24, 16);
      const shellMat = new THREE.MeshBasicMaterial({ color: 0x4fd8ff, transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide });
      const shell = new THREE.Mesh(shellGeo, shellMat);
      shell.position.set(0, r * 0.85, 0);
      grp.add(shell);
      const ringGeo = new THREE.RingGeometry(r * 0.92, r * 1.14, 48);
      ringGeo.rotateX(-Math.PI / 2);
      const ringMat = new THREE.MeshBasicMaterial({ color: 0x9ff4ff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.y = 0.12;
      grp.add(ring);
      grp.position.set(boss.x, 0, boss.z);
      this.game.scene.add(grp);
      this.shieldGroup = grp;
      this._shieldGroupMeshes = [shell, ring];
      this._shieldGroupOwner = boss;
    }

    _disposeShieldVisual() {
      if (this.shieldGroup) {
        if (this.shieldGroup.parent) this.shieldGroup.parent.remove(this.shieldGroup);
        for (const m of (this._shieldGroupMeshes || [])) { if (m.geometry) m.geometry.dispose(); if (m.material) m.material.dispose(); }
      }
      this.shieldGroup = null;
      this._shieldGroupMeshes = null;
      this._shieldGroupOwner = null;
    }

    updateTags(camPos) {
      const g = this.game;
      const v = new THREE.Vector3();
      const now = performance.now();
      const selectingMenu = !!(FS.UI.menu && (FS.UI.menu.opts.isTargetMenu || FS.UI.menu.opts.isAllyTargetMenu));
      for (let i = 0; i < this.tags.length; i++) {
        const tag = this.tags[i];
        const { el, e } = tag;
        if (!e.actor || e.hp <= 0) { el.style.display = 'none'; continue; }
        el.style.display = '';
        e.actor.group.getWorldPosition(v);
        v.y += e.actor.worldHeight + 0.28;
        v.project(g.camera);
        const sx = (v.x * 0.5 + 0.5) * window.innerWidth;
        const sy = (-v.y * 0.5 + 0.5) * window.innerHeight;
        el.style.left = sx + 'px';
        el.style.top = sy + 'px';
        const hpRatio = Math.max(0, e.hp / Math.max(1, e.maxHp));
        const pct = (hpRatio * 100).toFixed(1) + '%';
        const fillEl = el.querySelector('.e-hp-fill');
        const trailEl = el.querySelector('.e-hp-trail');
        if (fillEl) {
          fillEl.style.width = pct;
          fillEl.classList.toggle('hp-mid', hpRatio <= 0.5 && hpRatio > 0.25);
          fillEl.classList.toggle('hp-low', hpRatio <= 0.25);
        }
        if (trailEl) trailEl.style.width = pct;
        const hpTxtEl = el.querySelector('.e-hp-txt');
        const hpTxt = `${e.hp}/${e.maxHp}`;
        if (hpTxtEl && hpTxtEl.textContent !== hpTxt) hpTxtEl.textContent = hpTxt;
        el.classList.toggle('sel', !!(selectingMenu && FS.UI.menu.opts.isTargetMenu && i === this.targetIdx));
        const shOn = !!(e.shield && e.shield.active);
        el.classList.toggle('shielded', shOn);
        const nameSig = (e.isMainBoss ? 'B:' : 'N:') + e.md.name;
        if (tag.lastNameSig !== nameSig) {
          tag.lastNameSig = nameSig;
          const nameEl = el.querySelector('.e-name');
          if (nameEl) nameEl.innerHTML = (e.isMainBoss ? '<span class="e-boss-crown">♛</span>' : '') + e.md.name;
        }
        const badgeSig = `${shOn ? (e.shield.tagLabel || '水幕') : (e.shield ? 'BRK' : '')}|P${e.poisonRounds || 0}|S${e.sleepRounds || 0}|R${e._phase2Triggered ? 1 : 0}`;
        if (tag.lastBadgeSig !== badgeSig) {
          tag.lastBadgeSig = badgeSig;
          const badges = [];
          if (shOn) badges.push(`<span class="eb-pill eb-shield">🛡 ${e.shield.tagLabel || '护体水幕'}</span>`);
          else if (e.shield && !e.shield.active) badges.push('<span class="eb-pill eb-broken">✦ 已破防</span>');
          if (e.poisonRounds > 0) badges.push(`<span class="eb-pill eb-poison">毒×${e.poisonRounds}</span>`);
          if (e.sleepRounds > 0) badges.push(`<span class="eb-pill eb-sleep">眠×${e.sleepRounds}</span>`);
          if (e._phase2Triggered) badges.push('<span class="eb-pill eb-rage">狂暴</span>');
          const bEl = el.querySelector('.e-badges');
          if (bEl) bEl.innerHTML = badges.join('');
        }
      }
      if (this.shieldGroup && this._shieldGroupOwner) {
        this.shieldGroup.position.set(this._shieldGroupOwner.x, 0, this._shieldGroupOwner.z);
        this.shieldGroup.rotation.y = now * 0.0012;
      }
      for (const e of this.enemies) {
        if (!e.actor) continue;
        e.actor.faceCamera(camPos);
        const off = e.lunge || 0;
        if (e.knock) e.knock = Math.max(0, e.knock - dtLast() * 3.4);
        const kb = e.knock || 0;
        e.actor.group.position.set(
          e.x - this.cf.x * off + this.cf.x * kb,
          (e.actor.isVoxel ? 0 : Math.sin(now * 0.003 + e.x) * 0.03),
          e.z - this.cf.z * off + this.cf.z * kb
        );
        if (e.hp <= 0 && !e.deadDone) { e.deadDone = true; e.actor.group.visible = false; }
        e.actor.flash(dtLast());
      }
      for (const u of this.allies) {
        const a = u.actor;
        if (!a) continue;
        if (u.m.hp <= 0) { a.group.visible = false; continue; }
        a.group.visible = true;
        if (!u.knock) u.knock = { x: 0, z: 0 };
        u.knock.x *= 0.86; u.knock.z *= 0.86;
        if (Math.abs(u.knock.x) < 0.001) u.knock.x = 0;
        if (Math.abs(u.knock.z) < 0.001) u.knock.z = 0;
        const ho = u.offset || { x: 0, z: 0 };
        a.group.position.set(u.base.x + ho.x + u.knock.x, 0, u.base.z + ho.z + u.knock.z);
        if (!a.isVoxel) a.mesh.rotation.y = Math.atan2(camPos.x - a.group.position.x, camPos.z - a.group.position.z);
        if (a.flash) a.flash(dtLast());
      }
    }

    onKey(key) {
      if (this.targetResolve) {
        if (key === 'left' || key === 'up') this.moveTarget(-1);
        else if (key === 'right' || key === 'down') this.moveTarget(1);
        else if (key === 'space' || key === 'interact') { const r = this.targetResolve; this.targetResolve = null; r(this.targetIdx); }
        else if (key === 'esc') { const r = this.targetResolve; this.targetResolve = null; r(-1); }
      }
    }

    moveTarget(d) {
      const alive = this.enemies.map((e, i) => e.hp > 0 ? i : -1).filter(i => i >= 0);
      if (!alive.length) return;
      const pos = alive.indexOf(this.targetIdx);
      this.targetIdx = alive[(pos + d + alive.length * 5) % alive.length];
      FS.Audio.sfx('cursor');
    }

    pickTarget(i) {
      const um = FS.UI.menu;
      if (um && um.opts && (um.opts.isTargetMenu || um.opts.isAllyTargetMenu)) {
        const idx = um.items.findIndex(it => it.value === i && !it.disabled);
        if (idx >= 0) { um.sel = idx; FS.UI.confirmMenu(); }
      }
    }

    toggleAuto() {
      this.autoOn = !this.autoOn;
      const b = document.getElementById('btn-auto-battle');
      if (b) b.textContent = this.autoOn ? '自动战斗：开' : '自动战斗：关';
      if (this.autoOn) this.autoTick();
    }

    autoTick() {
      if (!this.autoOn || this.ended || this.game.state !== 'battle') return;
      const um = FS.UI.menu;
      if (!um) return;
      if (um.opts && um.opts.isAllyTargetMenu) {
        // 选择气血比例最低的我方成员
        let bestIdx = 0, bestRatio = 1e9;
        um.items.forEach((it, i) => {
          if (it.disabled || typeof it.value !== 'number') return;
          const u = this.allies[it.value];
          if (u) { const r = u.m.hp / Math.max(1, u.m.maxHp); if (r < bestRatio) { bestRatio = r; bestIdx = i; } }
        });
        um.sel = bestIdx; FS.UI.confirmMenu();
        return;
      }
      if (um.opts && um.opts.isTargetMenu) {
        const idx = um.items.findIndex(it => !it.disabled);
        if (idx >= 0) { um.sel = idx; FS.UI.confirmMenu(); }
        return;
      }
      // 战斗道具菜单：若护盾未破且持有对应秘宝则自动祭出，否则关闭道具菜单回指令层
      if (um.items.some(it => it.value && typeof it.value === 'object' && it.value.type === 1) || (um.items.length && um.items[0].value == null && um.items.some(it => /秘宝/.test(it.label)))) {
        const sh = this.shield && this.shield.active ? this.shield : null;
        let pick = null;
        if (sh) pick = um.items.find(it => it.value && ((sh.breakItemId && it.value.id === sh.breakItemId) || (sh.breakItemName && it.value.name === sh.breakItemName)));
        if (pick) { um.sel = um.items.indexOf(pick); FS.UI.confirmMenu(); }
        else { um.sel = um.items.length - 1; FS.UI.cancelMenu(); }
        return;
      }
      // 法术菜单（技能对象为 SKILL_LIBRARY 条目）
      if (um.items.some(it => it.value && typeof it.value === 'object' && FS.SKILL_LIBRARY[it.value.id])) {
        const m = (this.activeUnit && this.activeUnit.m) || this.game.player;
        const injured = this.allies.some(u => u.m.hp > 0 && u.m.hp / Math.max(1, u.m.maxHp) < 0.62);
        const findId = id => um.items.find(it => it.value && it.value.id === id && !it.disabled);
        let pickIt = null;
        const aliveEnemies = this.enemies.filter(e => e.hp > 0).length;
        const poisonedAlly = this.allies.some(u => u.m.hp > 0 && (u.m.poison || u.m.poisoned));
        if (injured || poisonedAlly) {
          const healOrder = poisonedAlly ? ['ganLuShu', 'jieDu', 'qiangShen', 'tiShen'] : ['ganLuShu', 'qiangShen', 'tiShen'];
          for (const id of healOrder) { const f = findId(id); if (f) { pickIt = f; break; } }
        }
        if (!pickIt && !injured) {
          const atkOrder = aliveEnemies >= 2
            ? ['jiuTianLei', 'xuanGuang', 'huanLeiGong', 'sanMeiHuo', 'bingPoJue', 'fengHuoLun', 'fengShenGuang', 'tianYanPo', 'huanDuGong', 'huoJianQiang', 'raoHun', 'huanZhuoJi']
            : ['fengHuoLun', 'fengShenGuang', 'tianYanPo', 'huoJianQiang', 'huanDuGong', 'raoHun', 'huanZhuoJi', 'jiuTianLei', 'sanMeiHuo', 'bingPoJue', 'xuanGuang', 'huanLeiGong'];
          for (const id of atkOrder) { const f = findId(id); if (f) { pickIt = f; break; } }
        }
        if (!pickIt) {
          for (const id of ['ganLuShu', 'qiangShen', 'tiShen']) { const f = findId(id); if (f && m.mp >= 14) { pickIt = f; break; } }
        }
        if (!pickIt) {
          const anyEnabled = um.items.find(it => it.value && !it.disabled && it.value.kind !== 'buffDef' && it.value.kind !== 'buffAtk' && it.value.kind !== 'sleepEnemy');
          if (anyEnabled) pickIt = anyEnabled;
        }
        if (!pickIt) { um.sel = um.items.length - 1; FS.UI.cancelMenu(); return; }
        um.sel = um.items.indexOf(pickIt); FS.UI.confirmMenu();
        return;
      }
      if (um.opts && um.opts.battleCommand) {
        const m = (this.activeUnit && this.activeUnit.m) || this.game.player;
        const minRatio = this.allies.filter(u => u.m.hp > 0).reduce((r, u) => Math.min(r, u.m.hp / Math.max(1, u.m.maxHp)), 1);
        let healMpCost = 999;
        for (const sid of ['tiShen', 'ganLuShu', 'qiangShen']) {
          if (m.skills && m.skills.indexOf(sid) !== -1 && FS.SKILL_LIBRARY[sid]) {
            healMpCost = Math.min(healMpCost, FS.SKILL_LIBRARY[sid].mpCost || 999);
          }
        }
        const canHeal = healMpCost < 999 && (m.mp || 0) >= healMpCost;
        const sh = this.shield && this.shield.active ? this.shield : null;
        const hasBreakItem = sh && ((sh.breakItemId && (this.game.inv[sh.breakItemId] || 0) > 0) || (sh.breakItemName && Object.keys(this.game.inv).some(id => this.game.inv[id] > 0 && D.items[id] && D.items[id].name === sh.breakItemName)));
        let val = 'attack';
        if (hasBreakItem) val = 'item';
        else if (canHeal && minRatio < 0.62) val = 'skill';
        else if (minRatio > 0.85 && m.skills) {
          const mpCosts = m.skills.map(s => { const sk = FS.SKILL_LIBRARY[s]; return sk && (sk.kind === 'magicSingle' || sk.kind === 'magicAll' || s === 'raoHun') ? (sk.mpCost || 999) : 999; });
          const minAtkMp = mpCosts.length ? Math.min.apply(null, mpCosts) : 999;
          if (minAtkMp < 900 && (m.mp || 0) >= minAtkMp) val = 'skill';
        }
        else if (minRatio < 0.2 && !canHeal) val = 'guard';
        const idx = um.items.findIndex(it => it.value === val && !it.disabled);
        um.sel = idx >= 0 ? idx : 0;
        FS.UI.confirmMenu();
      }
    }

    chooseTarget(infoText) {
      const alive = this.enemies.map((e, i) => e.hp > 0 ? i : -1).filter(i => i >= 0);
      if (!alive.length) return Promise.resolve(-1);
      if (alive.length === 1) { this.targetIdx = alive[0]; return Promise.resolve(alive[0]); }
      document.getElementById('battle-info').textContent = infoText + '（点击列表按钮，或点怪物头顶名字选择）';
      const items = alive.map(i => {
        const e = this.enemies[i];
        const st = [];
        if (e.shield && e.shield.active) st.push('🛡' + (e.shield.tagLabel || '护体'));
        if (e.poisonRounds > 0) st.push('毒' + e.poisonRounds);
        if (e.sleepRounds > 0) st.push('眠' + e.sleepRounds);
        if (e._phase2Triggered) st.push('狂暴');
        return { label: (e.isMainBoss ? '♛ ' : '') + e.md.name, sub: st.join(' · '), right: `HP ${e.hp}/${e.maxHp}`, value: i, desc: '选择目标：' + e.md.name + (st.length ? '（' + st.join('、') + '）' : '') };
      });
      return FS.UI.openMenu({ title: infoText, low: true, cancellable: true, cancelValue: -1, isTargetMenu: true, items })
        .then(v => { const r = (v === undefined || v === null || v < 0) ? -1 : v; if (r >= 0) this.targetIdx = r; return r; });
    }

    chooseAllyTarget(infoText) {
      const alive = this.allies.map((u, i) => u.m.hp > 0 ? i : -1).filter(i => i >= 0);
      if (!alive.length) return Promise.resolve(-1);
      if (alive.length === 1) return Promise.resolve(alive[0]);
      const items = alive.map(i => {
        const m = this.allies[i].m;
        return { label: m.name, right: `HP ${m.hp}/${m.maxHp} · MP ${m.mp || 0}/${m.maxMp || 0}`, value: i, desc: (m.poison ? '【中毒中】' : '') + '选择 ' + m.name };
      });
      return FS.UI.openMenu({ title: infoText, low: true, cancellable: true, cancelValue: -1, isAllyTargetMenu: true, items })
        .then(v => (v === undefined || v === null || v < 0) ? -1 : v);
    }

    _allEnemiesDefeated() { return this.enemies.every(e => e.hp <= 0); }
    _allAlliesDefeated() { return this.allies.every(u => u.m.hp <= 0); }

    async _checkBossPhase() {
      const bc = this.bossConfig;
      if (!bc || this.ended || !this.active) return;
      const boss = this.enemies.find(e => e.isMainBoss) || this.enemies[0];
      if (!boss || boss.hp <= 0) return;
      const threshold = bc.phase2Threshold || 0.5;
      if (boss.hp / Math.max(1, boss.maxHp) <= threshold && !boss._phase2Triggered) {
        boss._phase2Triggered = true;
        this.phase2TriggeredCount++;
        FS.Audio.sfx('battle');
        this.fxRing('#ff9652', new THREE.Vector3(boss.x, 0.25, boss.z), 1.5);
        if (bc.phase2AtkBuff) boss.md.atk = Math.round(boss.md.atk * bc.phase2AtkBuff);
        document.getElementById('battle-info').textContent = `${boss.md.name} 进入狂暴阶段！`;
        if (Array.isArray(bc.phase2Lines) && bc.phase2Lines.length) await FS.UI.say(bc.phase2Lines);
      }
    }

    async runBattle() {
      const g = this.game;
      try {
        if (this.bossConfig && Array.isArray(this.bossConfig.introLines) && this.bossConfig.introLines.length) {
          await FS.UI.say(this.bossConfig.introLines);
          if (this.ended || !this.active) return;
        }
        await this._sleep(350);
        while (!this.ended && this.active) {
          // v40: 按速度(spd/agi)+小幅随机浮动排定本轮行动顺序（玩家享有先手小幅加权）
          const queue = [];
          for (const u of this.allies) {
            if (u && u.m.hp > 0) queue.push({ side: 'ally', unit: u, init: (u.m.spd || 14) + 4 + Math.random() * 4 });
          }
          for (const e of this.enemies) {
            if (e && e.hp > 0) queue.push({ side: 'enemy', unit: e, init: ((e.md && e.md.agi) || 12) + Math.random() * 4 });
          }
          queue.sort((a, b) => b.init - a.init);

          for (const entry of queue) {
            if (this.ended || !this.active) return;
            if (entry.side === 'ally') {
              const u = entry.unit;
              if (!u || u.m.hp <= 0) continue;
              this.activeUnit = u;
              this.guarding = false;
              u.guarding = false;
              u.m.qi = Math.min(10, (u.m.qi || 0) + 2);
              g.updateHUD();
              document.getElementById('battle-info').textContent = `${u.m.name} 的回合：请选择指令`;
              let acted = false;
              while (!acted && !this.ended && this.active) {
                const cmd = await FS.UI.battleCommand(u.m, this);
                if (this.ended || !this.active) return;
                if (cmd === 'attack') {
                  const ti = await this.chooseTarget(`${u.m.name} 攻击：选择目标`);
                  if (this.ended || !this.active) return;
                  if (ti < 0) continue;
                  await this.heroStrike(this.enemies[ti], 1.0, 'normal', false, u);
                  acted = true;
                } else if (cmd === 'skill') {
                  const sk = await FS.UI.skillMenu(u.m, this._skillsForMember(u.m));
                  if (this.ended || !this.active) return;
                  if (!sk) continue;
                  const ok = await this.castMemberSkill(u, sk);
                  if (ok) acted = true;
                } else if (cmd === 'item') {
                  const used = await FS.UI.battleItemMenu(g, u.m, this);
                  if (this.ended || !this.active) return;
                  if (used) acted = true;
                } else if (cmd === 'guard') {
                  u.guarding = true; this.guarding = true;
                  u.m.qi = Math.min(10, (u.m.qi || 0) + 3);
                  g.updateHUD();
                  document.getElementById('battle-info').textContent = `${u.m.name}摆出守势，本回合受伤减半，战气+3`;
                  await this._sleep(600);
                  acted = true;
                } else if (cmd === 'flee') {
                  acted = await this.tryFlee(u);
                }
                if (this.ended || !this.active) return;
                if (this._allEnemiesDefeated()) return this.victory();
              }
              if (this.ended || !this.active) return;
              if (this._allEnemiesDefeated()) return this.victory();
              await this._checkBossPhase();
              if (this.ended || !this.active) return;
            } else {
              const e = entry.unit;
              if (!e || e.hp <= 0 || this.ended || !this.active) continue;
              if (e.sleepRounds > 0) {
                e.sleepRounds--;
                document.getElementById('battle-info').textContent = `${e.md.name} 陷入昏睡，本回合无法行动！（剩余 ${e.sleepRounds} 回合）`;
                FS.UI.popDamage(new THREE.Vector3(e.x, 1.6, e.z), '昏睡中', 'magic');
                await this._sleep(420);
                continue;
              }
              await this.enemyStrike(e);
              if (this.ended || !this.active) return;
              if (this._allAlliesDefeated()) return this.defeat();
              await this._sleep(160);
            }
          }

          if (this._allEnemiesDefeated()) return this.victory();
          for (const e of this.enemies) {
            if (e.hp <= 0 || e.poisonRounds <= 0 || this.ended || !this.active) continue;
            e.poisonRounds--;
            const pdmg = Math.max(4, Math.round(e.maxHp * 0.04) + 6);
            e.hp = Math.max(0, e.hp - pdmg);
            FS.UI.popDamage(new THREE.Vector3(e.x, 1.7, e.z), `毒-${pdmg}`, 'poison');
            if (e.hp <= 0 && e.actor) e.actor.group.visible = false;
          }
          // v40: 我方中毒回合末结算（每回合损失 4% 最大气血，至少保留 1 HP，使解毒术/牛黄丸/甘露具备实战价值）
          for (const u of this.allies) {
            if (u.m.hp > 1 && (u.m.poison || u.m.poisoned) && !this.ended && this.active) {
              const pdmg = Math.max(2, Math.round(u.m.maxHp * 0.04));
              u.m.hp = Math.max(1, u.m.hp - pdmg);
              FS.UI.popDamage(this._unitPos(u), `毒-${pdmg}`, 'poison');
            }
            if (u.atkBuff && u.atkBuff.rounds > 0) u.atkBuff.rounds--;
            if (u.defBuff && u.defBuff.rounds > 0) u.defBuff.rounds--;
          }
          g.updateHUD();
          if (this._allEnemiesDefeated()) return this.victory();
        }
      } catch (err) {
        console.error('battle error', err);
        this.finish(false, true);
      }
    }

    async tryFlee(u) {
      const infoEl = document.getElementById('battle-info');
      if (this.cannotEscape) {
        infoEl.textContent = '宿命对决，魔障锁海——无法逃跑！';
        this.game.ui.toast('固定 Boss 战不可逃跑！');
        await this._sleep(500);
        return false;
      }
      if (Math.random() < 0.68) {
        FS.Audio.sfx('flee');
        this.game.ui.bannerText('成功脱战！', 1200);
        await this._sleep(700);
        this.finish(false, true);
        return true;
      } else {
        infoEl.textContent = '逃跑失败！妖魔拦住了去路';
        await this._sleep(600);
        return true;
      }
    }

    // 计算护盾减伤倍率：lockMagic=true 时法术也受秘宝邪阵压制（原版遁龙椿/钻心钉锁伤害）
    _shieldScaleFor(e, isMagic) {
      const sh = (e && e.shield && e.shield.active) ? e.shield : ((this.shield && this.shield.active && e && e.isMainBoss) ? this.shield : null);
      if (!sh || !sh.active) return { sh: null, scale: 1 };
      if (isMagic && !sh.lockMagic) return { sh, scale: 1 };
      return { sh, scale: sh.damageScale != null ? sh.damageScale : 0.15 };
    }

    async castGenericSkill(u, sk) {
      const g = this.game;
      const infoEl = document.getElementById('battle-info');
      const mpCost = sk.mpCost || 0;
      if ((u.m.mp || 0) < mpCost) { infoEl.textContent = '法力不足，无法施放 ' + sk.name; return false; }

      if (sk.kind === 'buffAtk' || sk.kind === 'buffDef') {
        const ai = await this.chooseAllyTarget(`${u.m.name}施放${sk.name}：选择我方队友`);
        if (this.ended || !this.active) return false;
        if (ai < 0) { infoEl.textContent = `已取消${sk.name}（未消耗 MP）`; return false; }
        u.m.mp = Math.max(0, (u.m.mp || 0) - mpCost);
        const t = this.allies[ai];
        if (sk.kind === 'buffAtk') t.atkBuff = { mult: sk.mult || 2, rounds: sk.rounds || 2 };
        else t.defBuff = { mult: sk.mult || 2, rounds: sk.rounds || 2 };
        FS.Audio.sfx('magic');
        FS.UI.popDamage(this._unitPos(t), sk.kind === 'buffAtk' ? '攻击↑' : '防御↑', 'heal');
        FS.UI.spawnSkillParticles2D(this._unitPos(t), sk.fx || 'buff', 20);
        infoEl.textContent = `${u.m.name}施放【${sk.name}】，${t.m.name}${sk.kind === 'buffAtk' ? '攻击大增！' : '铜墙铁壁，防御大增！'}`;
        this.lastSkillCast = { skillId: sk.id, caster: u.m.id, target: t.m.id, kind: sk.kind, mpAfter: u.m.mp };
        g.updateHUD();
        await this._sleep(520);
        return true;
      }

      if (sk.kind === 'buffDefAll') {
        u.m.mp = Math.max(0, (u.m.mp || 0) - mpCost);
        FS.Audio.sfx('heal');
        for (const t of this.allies) {
          if (t.m.hp <= 0) continue;
          t.defBuff = { mult: sk.mult || 2, rounds: sk.rounds || 2 };
          FS.UI.popDamage(this._unitPos(t), '防×' + (sk.mult || 2), 'heal');
          FS.UI.spawnSkillParticles2D(this._unitPos(t), sk.fx || 'buff', 20);
        }
        infoEl.textContent = `${u.m.name}施放【${sk.name}】，全队玄功护体，防御大增！`;
        this.lastSkillCast = { skillId: sk.id, caster: u.m.id, kind: 'buffDefAll', mpAfter: u.m.mp };
        g.updateHUD();
        await this._sleep(560);
        return true;
      }

      if (sk.kind === 'sleepEnemy') {
        const ti = await this.chooseTarget(`${u.m.name}施放昏睡术：选择目标`);
        if (this.ended || !this.active) return false;
        if (ti < 0) { infoEl.textContent = '已取消昏睡术（未消耗 MP）'; return false; }
        const e = this.enemies[ti];
        if (this.isBossBattle || e.isMainBoss) {
          infoEl.textContent = `${e.md.name}心神稳固，昏睡术对其无效（未消耗 MP）！`;
          FS.UI.popDamage(new THREE.Vector3(e.x, 1.6, e.z), '免疫昏睡', 'shield');
          await this._sleep(520);
          return false;
        }
        u.m.mp = Math.max(0, (u.m.mp || 0) - mpCost);
        e.sleepRounds = sk.rounds || 2;
        FS.Audio.sfx('magic');
        FS.UI.popDamage(new THREE.Vector3(e.x, 1.6, e.z), '昏睡', 'magic');
        FS.UI.spawnSkillParticles2D(new THREE.Vector3(e.x, 1.3, e.z), sk.fx || 'sleep', 22);
        infoEl.textContent = `${u.m.name}施放【昏睡术】，${e.md.name}昏睡过去！`;
        this.lastSkillCast = { skillId: sk.id, caster: u.m.id, targetIndex: ti, sleepRounds: e.sleepRounds, mpAfter: u.m.mp };
        g.updateHUD();
        await this._sleep(480);
        return true;
      }

      if (sk.kind === 'magicSingle') {
        const ti = await this.chooseTarget(`${u.m.name}施放${sk.name}：选择目标`);
        if (this.ended || !this.active) return false;
        if (ti < 0) { infoEl.textContent = `已取消${sk.name}（未消耗 MP）`; return false; }
        u.m.mp = Math.max(0, (u.m.mp || 0) - mpCost);
        const e = this.enemies[ti];
        let raw = (sk.base || 20) + u.m.lv * (sk.perLv || 2.5) + (u.m.at || 20) * (sk.atkScale || 0.8) - (e.md.def || 0) * 0.2;
        raw = Math.round(raw * FS.rand(0.94, 1.08) * (g.flags && g.flags.ch3_blessing ? 1.15 : 1));
        const sc = this._shieldScaleFor(e, true);
        const dmg = Math.max(1, Math.round(raw * sc.scale));
        e.hp = Math.max(0, e.hp - dmg);
        if (e.actor) {
          e.actor.flashT = 0.12;
          if (e.hp <= 0) e.actor.group.visible = false;
        }
        e.knock = 0.42;
        FS.Audio.sfx('magic');
        infoEl.textContent = `${u.m.name}施放【${sk.name}】，${e.md.name}受 ${dmg} 点法术伤害！` + (sc.sh && sc.scale < 1 ? '（邪阵压制，秘宝未破防！）' : '');
        FS.UI.popDamage(new THREE.Vector3(e.x, 1.5, e.z), String(dmg), 'magic');
        FS.UI.spawnSkillParticles2D(new THREE.Vector3(e.x, 1.3, e.z), sk.fx || 'holy', 28);
        if (sk.poisonChance && e.hp > 0 && (!sc.sh || sc.scale >= 1) && Math.random() < sk.poisonChance) {
          e.poisonRounds = sk.poisonRounds || 3;
          FS.UI.popDamage(new THREE.Vector3(e.x, 2.1, e.z), '敌中毒', 'poison');
          infoEl.textContent += ` ${e.md.name}中毒了！`;
        }
        if (e.hp <= 0 && e.actor) e.actor.group.visible = false;
        this.lastSkillCast = { skillId: sk.id, caster: u.m.id, targetIndex: ti, dmg, shieldScaled: !!(sc.sh && sc.scale < 1), poisonRounds: e.poisonRounds || 0, mpAfter: u.m.mp };
        g.updateHUD();
        await this._sleep(540);
        return true;
      }

      if (sk.kind === 'magicAll') {
        u.m.mp = Math.max(0, (u.m.mp || 0) - mpCost);
        FS.Audio.sfx('magic');
        const targets = this.enemies.filter(e => e.hp > 0);
        const summary = [];
        for (const e of targets) {
          let raw = (sk.base || 20) + u.m.lv * (sk.perLv || 2.4) + (u.m.at || 20) * (sk.atkScale || 0.8) - (e.md.def || 0) * 0.18;
          raw = Math.round(raw * FS.rand(0.92, 1.08) * (g.flags && g.flags.ch3_blessing ? 1.15 : 1));
          const sc = this._shieldScaleFor(e, true);
          const dmg = Math.max(1, Math.round(raw * sc.scale));
          e.hp = Math.max(0, e.hp - dmg);
          if (e.actor) e.actor.flashT = 0.12;
          e.knock = 0.45;
          FS.UI.popDamage(new THREE.Vector3(e.x, 1.5, e.z), String(dmg), 'magic');
          FS.UI.spawnSkillParticles2D(new THREE.Vector3(e.x, 1.3, e.z), sk.fx || 'thunder', 24);
          if (e.hp <= 0 && e.actor) e.actor.group.visible = false;
          summary.push(`${e.md.name}-${dmg}`);
        }
        infoEl.textContent = `${u.m.name}施放【${sk.name}】！` + summary.join('，');
        this.lastSkillCast = { skillId: sk.id, caster: u.m.id, kind: 'magicAll', mpAfter: u.m.mp, count: targets.length };
        g.updateHUD();
        await this._sleep(650);
        return true;
      }

      if (sk.kind === 'healAll') {
        u.m.mp = Math.max(0, (u.m.mp || 0) - mpCost);
        FS.Audio.sfx('heal');
        for (const t of this.allies) {
          if (t.m.hp <= 0) continue;
          const heal = Math.round((sk.base || 20) + u.m.lv * (sk.perLv || 3));
          t.m.hp = Math.min(t.m.maxHp, t.m.hp + heal);
          if (sk.curePoison) { t.m.poison = 0; t.m.poisoned = false; }
          FS.UI.popDamage(this._unitPos(t), '+' + heal + (sk.curePoison ? ' 解毒' : ''), 'heal');
          FS.UI.spawnSkillParticles2D(this._unitPos(t), sk.fx || 'heal', 22);
        }
        infoEl.textContent = `${u.m.name}施放【${sk.name}】，全队沐浴神光恢复气血${sk.curePoison ? '并解除中毒' : ''}！`;
        this.lastSkillCast = { skillId: sk.id, caster: u.m.id, kind: 'healAll', mpAfter: u.m.mp };
        g.updateHUD();
        await this._sleep(580);
        return true;
      }

      if (sk.kind === 'physSingle') {
        const ti = await this.chooseTarget(`${u.m.name}施展${sk.name}：选择目标`);
        if (this.ended || !this.active) return false;
        if (ti < 0) { infoEl.textContent = `已取消${sk.name}（未消耗 MP）`; return false; }
        if (mpCost > 0) u.m.mp = Math.max(0, (u.m.mp || 0) - mpCost);
        else if (sk.cost) u.m.qi = Math.max(0, (u.m.qi || 0) - sk.cost);
        FS.Audio.sfx('magic');
        u.skillLabel = sk.name;
        try { await this.heroStrike(this.enemies[ti], sk.mult || 2.5, sk.fx || 'fire', false, u); }
        finally { u.skillLabel = null; }
        this.lastSkillCast = { skillId: sk.id, caster: u.m.id, kind: 'physSingle', mpAfter: u.m.mp };
        return true;
      }
      return false;
    }

    async castMemberSkill(u, sk) {
      const g = this.game;
      const infoEl = document.getElementById('battle-info');
      const isMp = !!sk.mpCost;
      const cost = isMp ? sk.mpCost : (sk.cost || 0);
      const cur = isMp ? (u.m.mp || 0) : (u.m.qi || 0);
      if (cur < cost) { infoEl.textContent = (isMp ? '法力不足，无法施放 ' : '战气不足，无法施展 ') + sk.name; return false; }
      if (sk.generic) return this.castGenericSkill(u, sk);

      if (sk.id === 'focus') {
        FS.Audio.sfx('magic');
        u.m.qi = Math.min(10, (u.m.qi || 0) + 4);
        const heal = 8 + u.m.lv * 2;
        u.m.hp = Math.min(u.m.maxHp, u.m.hp + heal);
        g.updateHUD();
        FS.UI.popDamage(this._unitPos(u), '+' + heal, 'heal');
        if (u.actor) FS.UI.spawnBurst(g.scene, u.actor.group.position.clone().add(new THREE.Vector3(0, 1, 0)), 0x8affb0);
        infoEl.textContent = `${u.m.name}凝神聚气，战气提升！`;
        await this._sleep(650);
        return true;
      }

      if (sk.id === 'sweep') {
        u.m.qi = Math.max(0, (u.m.qi || 0) - sk.cost);
        g.updateHUD();
        FS.Audio.sfx('magic');
        infoEl.textContent = `${u.m.name}施展特技「横扫千军」！`;
        await this.fxRing('#7fd0ff');
        if (this.ended || !this.active) return false;
        const targets = this.enemies.filter(e => e.hp > 0);
        for (const t of targets) {
          await this.heroStrike(t, 0.92, 'sweep', true, u);
          if (this.ended || !this.active) return false;
        }
        return true;
      }

      if (sk.id === 'qianKun') {
        const ti = await this.chooseTarget('乾坤一掷：选择目标');
        if (this.ended || !this.active) return false;
        if (ti < 0) { infoEl.textContent = '已取消乾坤一掷（未消耗战气）'; return false; }
        u.m.qi = Math.max(0, (u.m.qi || 0) - sk.cost);
        g.updateHUD();
        FS.Audio.sfx('magic');
        await this.heroStrike(this.enemies[ti], 2.35, 'qianKun', false, u);
        return true;
      }

      if (sk.id === 'tiShen') {
        const ai = await this.chooseAllyTarget(`${u.m.name}施放提神术：选择回复气血的队友`);
        if (this.ended || !this.active) return false;
        if (ai < 0) { infoEl.textContent = '已取消提神术（未消耗 MP）'; return false; }
        u.m.mp = Math.max(0, (u.m.mp || 0) - sk.mpCost);
        g.updateHUD();
        const t = this.allies[ai];
        const heal = 18 + u.m.lv * 3 + Math.round((u.m.mp || 0) * 0.2);
        t.m.hp = Math.min(t.m.maxHp, t.m.hp + heal);
        FS.Audio.sfx('heal');
        infoEl.textContent = `${u.m.name}施放【提神术】，${t.m.name}气血恢复 ${heal}！`;
        FS.UI.popDamage(this._unitPos(t), '+' + heal, 'heal');
        FS.UI.spawnSkillParticles2D(this._unitPos(t), 'heal', 20);
        const _tp = this._unitPos(t);
        FS.UI.rings2d.push({ wx: _tp.x, wy: 0.3, wz: _tp.z, r0: 10, r1: 84, color: '#7dffa4', age: 0, life: 0.65, lw: 4 });
        g.updateHUD();
        this.lastSkillCast = { skillId: sk.id, caster: u.m.id, target: t.m.id, heal, mpAfter: u.m.mp, hpAfter: t.m.hp };
        await this._sleep(520);
        return true;
      }

      if (sk.id === 'jieDu') {
        const ai = await this.chooseAllyTarget(`${u.m.name}施放解毒术：选择要解毒的队友`);
        if (this.ended || !this.active) return false;
        if (ai < 0) { infoEl.textContent = '已取消解毒术（未消耗 MP）'; return false; }
        u.m.mp = Math.max(0, (u.m.mp || 0) - sk.mpCost);
        const t = this.allies[ai];
        t.m.poison = 0; t.m.poisoned = false;
        g.updateHUD();
        FS.Audio.sfx('heal');
        FS.UI.popDamage(this._unitPos(t), '解毒', 'heal');
        FS.UI.spawnSkillParticles2D(this._unitPos(t), 'heal', 14);
        infoEl.textContent = `${u.m.name}施放【解毒术】，${t.m.name}毒素尽去！`;
        this.lastSkillCast = { skillId: sk.id, caster: u.m.id, target: t.m.id, mpAfter: u.m.mp, curedPoison: true };
        await this._sleep(450);
        return true;
      }

      if (sk.id === 'raoHun') {
        const ti = await this.chooseTarget(`${u.m.name}施放扰魂术：选择目标`);
        if (this.ended || !this.active) return false;
        if (ti < 0) { infoEl.textContent = '已取消扰魂术（未消耗 MP）'; return false; }
        u.m.mp = Math.max(0, (u.m.mp || 0) - sk.mpCost);
        g.updateHUD();
        const e = this.enemies[ti];
        FS.Audio.sfx('magic');
        const raw = Math.round(((u.m.at || 16) * 1.3 + u.m.lv * 4.5 - (e.md.def || 0) * 0.25) * FS.rand(0.95, 1.08));
        const sc = this._shieldScaleFor(e, true);
        const dmg = sc.scale < 1 ? Math.max(1, Math.round(raw * sc.scale)) : Math.max(6, raw);
        e.hp = Math.max(0, e.hp - dmg);
        if (e.hp <= 0 && e.actor) e.actor.group.visible = false;
        else if (e.actor) e.actor.flashT = 0.12;
        e.knock = 0.42;
        infoEl.textContent = `${u.m.name}施放【扰魂术】，${e.md.name}受 ${dmg} 点法术伤害！` + (sc.scale < 1 ? '（邪阵压制，需先用秘宝破阵）' : '');
        FS.UI.popDamage(new THREE.Vector3(e.x, 1.5, e.z), String(dmg), 'magic');
        FS.UI.spawnSkillParticles2D(new THREE.Vector3(e.x, 1.3, e.z), 'qianKun', 26);
        this.lastSkillCast = { skillId: sk.id, caster: u.m.id, targetIndex: ti, dmg, mpAfter: u.m.mp };
        await this._sleep(520);
        return true;
      }
      return false;
    }

    _unitPos(u) {
      if (u && u.actor) return u.actor.group.position.clone().add(new THREE.Vector3(0, 0.6, 0));
      return new THREE.Vector3(this.heroBase ? this.heroBase.x : 0, 0.6, this.heroBase ? this.heroBase.z : 0);
    }

    async heroStrike(e, mult, kind, skipLunge, attackerUnit) {
      const g = this.game;
      if (!e || e.hp <= 0 || !this.active || this.ended) return 0;
      const u = attackerUnit || this.activeUnit || this.allies[0] || { m: g.player, base: this.heroBase, offset: { x: 0, z: 0 }, index: 0 };
      const p = u.m;
      const isMagic = kind === 'raoHun';
      const kindLabel = u.skillLabel ? `${p.name || '哪吒'}施展【${u.skillLabel}】！` : (kind === 'sweep' ? '横扫千军！' : kind === 'qianKun' ? '乾坤一掷！！' : `${p.name || '哪吒'}发起攻击！`);
      document.getElementById('battle-info').textContent = kindLabel;
      if (!u.offset) u.offset = { x: 0, z: 0 };
      if (u.index === 0) this.heroOffset = u.offset;
      const ubase = u.base || this.heroBase;

      const dist = Math.hypot(e.x - ubase.x, e.z - ubase.z) - 1.3;
      const dx = (e.x - ubase.x) / Math.max(0.01, dist + 1.3);
      const dz = (e.z - ubase.z) / Math.max(0.01, dist + 1.3);
      if (!skipLunge) {
        for (let t = 0; t <= 1; t += 0.18) {
          if (!this.active || this.ended || !u.offset) return 0;
          const m = Math.sin(t * Math.PI * 0.5) * dist * 0.9;
          u.offset.x = dx * m; u.offset.z = dz * m;
          await this._sleep(14);
        }
      }
      if (!this.active || this.ended || !u.offset) return 0;

      const wpn = this._memberWeaponBonus(p);
      const atkMul = (u.atkBuff && u.atkBuff.rounds > 0) ? (u.atkBuff.mult || 2) : 1;
      const at = Math.round(((p.at || 10) + wpn) * atkMul);
      const crit = Math.random() < 0.14;
      let rawDmg = Math.max(1, Math.round((at * 1.85 - e.md.def * 0.75) * mult * FS.rand(0.92, 1.12)));
      if (crit) rawDmg = Math.round(rawDmg * 1.65);
      if (g.flags && g.flags.ch3_blessing) rawDmg = Math.round(rawDmg * 1.15); // 第三章群仙祝福永久增益

      let dmg = rawDmg, shieldScaled = false, hintText = '';
      const scInfo = this._shieldScaleFor(e, isMagic);
      const sh = scInfo.sh;
      if (sh && scInfo.scale < 1) {
        dmg = Math.max(1, Math.round(rawDmg * scInfo.scale));
        shieldScaled = true;
        hintText = sh.hintText || `敌人护盾护体，需以${sh.breakItemName || '秘宝'}破法！`;
      }

      e.hp = Math.max(0, e.hp - dmg);
      if (e.actor) e.actor.flashT = 0.12;
      e.knock = kind === 'normal' ? 0.34 : 0.56;
      FS.Audio.sfx(crit ? 'crit' : 'hit');
      this.spawnSlash(e, crit || kind !== 'normal', isMagic ? 0xd69bff : null);
      const wp = new THREE.Vector3(e.x, 1.5, e.z);
      FS.UI.popDamage(wp, String(dmg), crit || kind !== 'normal' ? 'crit' : '');
      if (shieldScaled) {
        FS.UI.popDamage(new THREE.Vector3(e.x + 0.5, 2.2, e.z), (sh && sh.scaleLabel) || '水幕减伤', 'shield');
        document.getElementById('battle-info').textContent = `${kindLabel} ${hintText}`;
        if (g.ui && g.ui.toast) g.ui.toast(hintText, 3200);
      } else {
        document.getElementById('battle-info').textContent = `${e.md.name} 受到 ${dmg} 点伤害` + (crit ? '（暴击！）' : '');
      }
      g.post.params.shake = crit || kind !== 'normal' ? 0.44 : 0.26;
      if (kind !== 'normal') FS.UI.spawnSkillParticles2D(new THREE.Vector3(e.x, 1.25, e.z), kind === 'raoHun' ? 'qianKun' : kind);
      else if (crit) FS.UI.spawnSkillParticles2D(new THREE.Vector3(e.x, 1.25, e.z), 'normal', 14);
      if (e.hp <= 0) {
        const timerId = setTimeout(() => {
          if (this.active && !this.ended && e.actor) {
            FS.UI.spawnBurst(g.scene, new THREE.Vector3(e.x, 1, e.z), 0xffb454);
            e.actor.group.visible = false;
          }
        }, 220 / (this.speedMult || 1));
        this._fxTimeouts.push(timerId);
      }

      this.lastStrikeResult = { attackerId: p.id, targetName: e.md.name, kind, rawDmg, dmg, shieldScaled, hintText };
      await this._sleep(110);
      if (!skipLunge) {
        for (let t = 0; t <= 1; t += 0.22) {
          if (!this.active || this.ended || !u.offset) return dmg;
          const m = (1 - t) * Math.sin(0.82 * Math.PI * 0.5) * dist * 0.9;
          u.offset.x = dx * m; u.offset.z = dz * m;
          await this._sleep(14);
        }
      }
      if (u.offset && this.active && !this.ended) { u.offset.x = 0; u.offset.z = 0; }
      return dmg;
    }

    async enemyStrike(e) {
      const g = this.game;
      const aliveAllies = this.allies.filter(u => u.m.hp > 0);
      if (!aliveAllies.length) return;
      const u = aliveAllies[Math.floor(Math.random() * aliveAllies.length)];
      for (let t = 0; t <= 1; t += 0.25) {
        if (!this.active || this.ended) { e.lunge = 0; return; }
        e.lunge = Math.sin(t * Math.PI) * (Math.hypot(u.base.x - e.x, u.base.z - e.z) - 1.2) * 0.45;
        await this._sleep(16);
      }
      e.lunge = 0;
      if (!this.active || this.ended || u.m.hp <= 0) return;
      const targetName = u.m.name || '哪吒';
      const defMul = (u.defBuff && u.defBuff.rounds > 0) ? (u.defBuff.mult || 2) : 1;
      let dmg = Math.max(1, Math.round(e.md.atk * 1.15 - ((u.m.df || 5) + this._memberArmorBonus(u.m)) * defMul * 0.55 + FS.rand(-1, 1.5)));
      if (u.guarding) dmg = Math.max(1, Math.floor(dmg * 0.5));
      if (g.flags && g.flags.ch3_blessing) dmg = Math.max(1, Math.round(dmg * 0.88)); // 群仙祝福减伤
      u.m.hp = Math.max(0, u.m.hp - dmg);
      FS.Audio.sfx('hit');
      if (u.actor) u.actor.flashT = 0.12;
      if (!u.knock) u.knock = { x: 0, z: 0 };
      u.knock.x = -this.cf.x * 0.34; u.knock.z = -this.cf.z * 0.34;
      g.post.params.flash = 0.42;
      g.post.params.shake = 0.28;
      FS.UI.popDamage(this._unitPos(u), '-' + dmg, 'hurt');
      let info = `${e.md.name} 袭击 ${targetName}，造成 ${dmg} 伤害`;
      if (e.poisonOnHitChance > 0 && Math.random() < e.poisonOnHitChance && u.m.hp > 0) {
        u.m.poison = 1; u.m.poisoned = true;
        info += '（中毒！可用解毒术或牛黄丸）';
        this.poisonLog.push({ memberId: u.m.id, applied: true });
        FS.UI.popDamage(this._unitPos(u).add(new THREE.Vector3(0, 0.5, 0)), '中毒', 'poison');
      }
      document.getElementById('battle-info').textContent = info;
      g.updateHUD();
      await this._sleep(240);
    }

    async useKeyItemInBattle(it, member) {
      const u = this.allies.find(x => x.m === member) || this.activeUnit || this.allies[0];
      const m = member || (u && u.m) || this.game.player;
      const sh = this.shield && this.shield.active ? this.shield : (this.enemies.find(e => e.shield && e.shield.active) || {}).shield;
      const breakName = sh && sh.breakItemName;
      const matchByName = breakName && it.name && (it.name === breakName || it.name.indexOf(breakName) !== -1 || breakName.indexOf(it.name) !== -1);
      const matchById = sh && sh.breakItemId && it.id === sh.breakItemId;

      if (sh && sh.active && (matchByName || matchById)) {
        sh.active = false;
        for (const e of this.enemies) if (e.shield === sh) e.shield.active = false;
        this._disposeShieldVisual();
        const pos = new THREE.Vector3();
        const boss = this.enemies.find(e => e.isMainBoss) || this.enemies[0];
        if (boss) pos.set(boss.x, 0.3, boss.z); else pos.copy(u && u.actor ? u.actor.group.position : this.game.heroActor.group.position);
        FS.Audio.sfx('victory');
        FS.UI.spawnBurst(this.game.scene, pos.clone().add(new THREE.Vector3(0, 0.8, 0)), 0x7ff4ff);
        FS.UI.spawnSkillParticles2D(pos, 'shieldBreak', 44);
        if (this.game && this.game.triggerShake) this.game.triggerShake(0.32, 0.28);
        FS.UI.rings2d.push({ wx: pos.x, wy: 0.4, wz: pos.z, r0: 10, r1: 150, color: '#8ff8ff', age: 0, life: 1.0, lw: 6 });
        FS.UI.rings2d.push({ wx: pos.x, wy: 0.4, wz: pos.z, r0: 6, r1: 110, color: '#ffe98a', age: 0, life: 0.85, lw: 5 });
        const ringPromise = this.fxRing('#7ff4ff', pos, 2.4);
        if (FS.UI && FS.UI.bannerText) FS.UI.bannerText(sh.breakBannerText || '定 海 破 防', 2200);
        const fmtInfo = s => s.replace(/\{item\}/g, it.name).replace(/\{name\}/g, m.name);
        document.getElementById('battle-info').textContent = sh.breakInfoText ? fmtInfo(sh.breakInfoText) : `【${it.name}】宝光镇海！${m.name} 破除了护体水幕，伤害恢复全额！`;
        this.game.ui.toast(sh.breakToastText || `秘宝【${it.name}】破除护体水幕（秘宝未消耗）！`, 4200);
        this.shieldBreakHistory.push({ itemId: it.id, itemName: it.name, breakItemName: sh.breakItemName, shieldActiveAfter: sh.active, itemLeftInBag: this.game.inv[it.id] || 0, ts: Date.now() });
        this.game.updateHUD();
        this.lastSkillCast = { skillId: 'breakShield', caster: m.id, itemId: it.id, itemName: it.name };
        await ringPromise;
        await this._sleep(700);
        return true;
      }

      if (FS.StoryEvents && FS.StoryEvents.battleKeyItemCustom) {
        const handled = await FS.StoryEvents.battleKeyItemCustom(it, { game: this.game, battle: this, member: m });
        if (handled) return true;
      }
      document.getElementById('battle-info').textContent = `「${it.name}」此刻无法破除此护体法术，未消耗秘宝（本回合可继续行动）`;
      this.game.ui.toast(`「${it.name}」在这里使不上劲，未消耗本回合`, 2600);
      return false;
    }

    _cleanupFx(entry) {
      if (!entry || entry.disposed) return;
      entry.done = true; entry.disposed = true;
      if (entry.rafId !== null && entry.rafId !== undefined) cancelAnimationFrame(entry.rafId);
      entry.rafId = null;
      if (entry.safetyTimer) { clearTimeout(entry.safetyTimer); entry.safetyTimer = null; }
      if (entry.mesh) {
        if (entry.mesh.parent) entry.mesh.parent.remove(entry.mesh);
        else if (this.game && this.game.scene) this.game.scene.remove(entry.mesh);
      }
      if (entry.geo) entry.geo.dispose();
      if (entry.mat) entry.mat.dispose();
      const idx = this.activeFx.indexOf(entry);
      if (idx >= 0) this.activeFx.splice(idx, 1);
      if (entry.resolve) { const r = entry.resolve; entry.resolve = null; r(); }
    }

    clearActiveFx() {
      for (const id of this._fxTimeouts) clearTimeout(id);
      this._fxTimeouts.length = 0;
      const snapshot = this.activeFx.slice();
      for (const entry of snapshot) this._cleanupFx(entry);
      this.activeFx.length = 0;
      this.slashPool.length = 0;
      if (FS.UI) {
        if (FS.UI.p2) FS.UI.p2.length = 0;
        if (FS.UI.rings2d) FS.UI.rings2d.length = 0;
        if (FS.UI.bolts2d) FS.UI.bolts2d.length = 0;
        if (FS.UI.beams2d) FS.UI.beams2d.length = 0;
      }
    }

    spawnSlash(e, heavy, colorHex) {
      const g = this.game;
      if (!this.active || !e) return;
      const geo = new THREE.PlaneGeometry(heavy ? 2.8 : 1.8, heavy ? 0.32 : 0.2);
      const mat = new THREE.MeshBasicMaterial({ color: colorHex != null ? colorHex : (heavy ? 0xffe28a : 0xffffff), transparent: true, opacity: 0.95, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
      const m = new THREE.Mesh(geo, mat);
      m.position.set(e.x, 1.15, e.z);
      m.rotation.z = 0.6;
      m.lookAt(g.camera.position);
      m.rotateZ(FS.rand(-0.9, 0.9));
      g.scene.add(m);
      const entry = { mesh: m, geo, mat, rafId: null, t: 0, done: false, disposed: false, resolve: null };
      this.activeFx.push(entry);
      const tick = () => {
        if (entry.done || !this.active) { this._cleanupFx(entry); return; }
        entry.t += 0.06 * (this.speedMult || 1);
        m.scale.x = 1 + entry.t * 1.4;
        mat.opacity = Math.max(0, 0.95 - entry.t);
        m.rotateZ(0.08);
        if (entry.t < 1 && !entry.done) entry.rafId = requestAnimationFrame(tick);
        else this._cleanupFx(entry);
      };
      entry.rafId = requestAnimationFrame(tick);
    }

    fxRing(colorHex, worldPos, durScale) {
      const g = this.game;
      const geo = new THREE.RingGeometry(0.5, 0.7, 48);
      geo.rotateX(-Math.PI / 2);
      const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.9, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
      const m = new THREE.Mesh(geo, mat);
      if (worldPos) m.position.set(worldPos.x, worldPos.y != null ? worldPos.y : 0.2, worldPos.z);
      else if (this.allyBaseCenter) m.position.set(this.allyBaseCenter.x + this.cf.x * 2.2, 0.2, this.allyBaseCenter.z + this.cf.z * 2.2);
      else m.position.set(this.heroBase.x, 0.2, this.heroBase.z);
      g.scene.add(m);
      const dur = Math.max(0.5, durScale || 1);
      return new Promise(resolve => {
        const entry = { mesh: m, geo, mat, rafId: null, t: 0, done: false, disposed: false, resolve, safetyTimer: null };
        this.activeFx.push(entry);
        // 兜底安全定时器：即使 rAF 被截图/节流暂停，特效 Promise 也必定结算，绝不卡死回合流程
        entry.safetyTimer = setTimeout(() => this._cleanupFx(entry), Math.round(dur * 400 + 900));
        const tick = () => {
          if (entry.done || !this.active) { this._cleanupFx(entry); return; }
          entry.t += (0.06 * (this.speedMult || 1)) / dur;
          m.scale.setScalar(1 + entry.t * 7);
          m.position.y = 0.2 + entry.t * 0.6;
          mat.opacity = Math.max(0, 0.9 - entry.t);
          if (entry.t < 1 && !entry.done) entry.rafId = requestAnimationFrame(tick);
          else this._cleanupFx(entry);
        };
        entry.rafId = requestAnimationFrame(tick);
      });
    }

    victory() {
      if (this.ended || !this.active) return;
      this.ended = true;
      const g = this.game;
      let exp = 0, money = 0;
      for (const e of this.enemies) { exp += (e.exp != null ? e.exp : e.md.exp); money += (e.money != null ? e.money : e.md.money); }
      exp = Math.max(exp, this.enemies.length);
      if (this.bossConfig) {
        if (this.bossConfig.exp != null) exp = this.bossConfig.exp;
        if (this.bossConfig.money != null) money = this.bossConfig.money;
      }
      const diff = (FS.getDifficulty && FS.getDifficulty()) || { expMult: 1, moneyMult: 1 };
      exp = Math.max(1, Math.round(exp * (diff.expMult || 1)));
      money = Math.max(0, Math.round(money * (diff.moneyMult || 1)));
      for (const e of this.enemies) { if (g.recordBestiary) g.recordBestiary(e, true); }
      FS.Audio.sfx('victory');
      g.ui.bannerText('大 获 全 胜', 1800);
      document.getElementById('battle-info').textContent = `获得经验 ${exp} · 银两 ${money} 两`;
      g.grantExp(exp, money);
      if (g.party) for (const m of g.party) if (m.hp <= 0) m.hp = 1;
      g.player.qs = g.player.qs || { bought: 0, wins: 0 };
      g.player.qs.wins = (g.player.qs.wins || 0) + 1;
      if (!this.isBossBattle && Math.random() < 0.35) {
        g.addItem(93, 1);
        g.ui.toast('拾取战利品：药草 ×1');
      }
      g.updateHUD();
      const timerId = setTimeout(() => { this.finish(true, false); }, 1200 / (this.speedMult || 1));
      this._fxTimeouts.push(timerId);
    }

    async defeat() {
      if (this.ended || !this.active) return;
      this.ended = true;
      const g = this.game;
      g.ui.bannerText('哪 吒 力 竭', 2000);
      document.getElementById('battle-info').textContent = '眼前一黑……';
      await this._sleep(1400);
      const bc = this.bossConfig;
      const lr = (bc && bc.loseRespawn) || null;
      if (g.party) for (const m of g.party) { m.hp = m.maxHp; m.mp = m.maxMp; m.qi = 6; m.poison = 0; m.poisoned = false; }
      g.player.money = Number.isFinite(g.player.money) ? Math.max(0, Math.floor(g.player.money * 0.85)) : 0;
      this.finish(false, false);
      g.updateHUD();
      await g.teleportToMap(lr ? lr.map : 1, lr ? lr.tx : 18, lr ? lr.ty : 23, 6, true);
      g.saveNow();
      g.ui.toast(lr ? (lr.toast || '战败后被救回最近的安全营地休整（损失少量银两，Boss 可再次挑战）') : '被家人救回了陈塘关（损失少量银两）');
    }

    finish(win, fled) {
      const g = this.game;
      if (!this.active && !this._resolveBattle) return;
      this.ended = true;
      this.active = false;
      this.lastOutcome = { win: !!win, fled: !!fled, bossId: (this.bossConfig && this.bossConfig.id) || null, ts: Date.now() };
      clearInterval(this.autoTimer); this.autoTimer = null;
      this.clearActiveFx();
      this._disposeShieldVisual();
      for (const n of (g.npcs || [])) if (n.actor && n.actor.group) n.actor.group.visible = !n.storyHidden;
      this.autoOn = false;
      this.targetResolve = null;
      for (const e of this.enemies) if (e.actor) { if (e.actor.group.parent) e.actor.group.parent.remove(e.actor.group); e.actor.dispose(); }
      this.enemies = [];
      for (const a of this.partyAllyActors) { if (a.group && a.group.parent) a.group.parent.remove(a.group); a.dispose(); }
      this.partyAllyActors = [];
      this.allies = [];
      this.activeUnit = null;
      this.shield = null;
      for (const t of this.tags) t.el.remove();
      this.tags = [];
      this.heroOffset = null; this.heroKnock = null;
      if (FS.UI) FS.UI.fxSpeed = 1;
      const hudEl = document.getElementById('hud');
      if (hudEl) hudEl.classList.remove('battle-mode');
      if (g.heroActor && (this.fieldHeroPos || this.heroBase)) g.heroActor.group.position.copy(this.fieldHeroPos || this.heroBase);
      document.getElementById('battle-ui').classList.add('hidden');
      if (FS.applyTouchPadVisibility) FS.applyTouchPadVisibility();
      document.getElementById('battle-targets').innerHTML = '';
      g.ui.closeMenu();
      g.state = 'field';
      g.battleCam = null;
      g.battleCooldown = 4.0;
      g.encGauge = 0;
      if (FS.Audio.restoreMapBgm) FS.Audio.restoreMapBgm(g.mapMeta && g.mapMeta.bgm);
      if (g.syncPartyActors) g.syncPartyActors();
      g.updateHUD();
      g.saveNow();
      if (this._resolveBattle) {
        const r = this._resolveBattle; this._resolveBattle = null;
        r({ win: !!win, fled: !!fled });
      }
    }

    update(dt) {
      if (!this.active) return;
      dtLast(dt);
      this.updateTags(this.game.camera.position);
    }
  };

  let _dt = 0.016;
  function dtLast(v) { if (v !== undefined) _dt = v; return _dt; }
})();
