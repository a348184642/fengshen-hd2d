/* 主控：场景、角色、交互、传送、遇敌、镜头与主循环 */
(function () {
  'use strict';
  const FS = window.FS;
  const D = FS.DATA;
  const $ = id => document.getElementById(id);

  // 队员模板：统一包含 id/name/spriteKey/lv/exp/hp/maxHp/mp/maxMp/qi/at/df/spd/weapon/armor/skills
  FS.PARTY_TEMPLATES = {
    nezha: { id: 'nezha', name: '哪吒', spriteKey: 'hero', lv: 5, exp: 200, hp: 35, maxHp: 35, mp: 39, maxMp: 39, qi: 6, at: 16, df: 8, spd: 12, weapon: 1, armor: 20, skills: ['sweep', 'qianKun', 'focus'], money: 100 },
    xiaolongnv: { id: 'xiaolongnv', name: '小龙女', spriteKey: 'npc049', lv: 6, exp: 0, hp: 48, maxHp: 48, mp: 36, maxMp: 36, qi: 4, at: 18, df: 11, spd: 16, weapon: 29, armor: 19, skills: ['tiShen', 'jieDu', 'raoHun'] },
    yangjian: { id: 'yangjian', name: '杨戬', spriteKey: 'npc052', lv: 8, exp: 0, hp: 66, maxHp: 66, mp: 46, maxMp: 46, qi: 6, at: 26, df: 14, spd: 15, weapon: 5, armor: 21, skills: ['huanZhuoJi', 'huanDuGong', 'sweep'] },
    jiangziya: { id: 'jiangziya', name: '姜子牙', spriteKey: 'npc004', lv: 10, exp: 0, hp: 58, maxHp: 58, mp: 78, maxMp: 78, qi: 6, at: 21, df: 13, spd: 12, weapon: 68, weaponBonus: 18, weaponLabel: '姜太公钓竿', armor: 20, skills: ['hunShui', 'jiBing', 'tianGang', 'xuanGuang', 'qiangShen'] }
  };


  // v37: 四主角等级成长习得法术表（老存档升级或读档时自动补齐）
  FS.SKILL_UNLOCKS = {
    nezha:      [{ lv: 10, id: 'sanMeiHuo' }, { lv: 14, id: 'fengHuoLun' }],
    xiaolongnv: [{ lv: 9,  id: 'bingPoJue' }, { lv: 13, id: 'ganLuShu' }],
    yangjian:   [{ lv: 11, id: 'tianYanPo' }, { lv: 15, id: 'baGuaHuTi' }],
    jiangziya:  [{ lv: 14, id: 'jiuTianLei' }, { lv: 17, id: 'fengShenGuang' }]
  };

  FS.qualityPreset = 'high';

  const Game = {
    state: 'title',
    mapId: null, mapMeta: null, mapData: null, world: null,
    npcs: [], chests: [], hiddens: [], props: [], warps: [],
    camYaw: 0.32, camPitch: 0.61, camDist: 23.5,
    camPos: new THREE.Vector3(), camTarget: new THREE.Vector3(),
    camInit: false,
    flags: {},
    inv: {},
    bestiary: {},
    player: { lv: 5, exp: 292, hp: 35, maxHp: 35, at: 16, df: 8, money: 100, qi: 6, weapon: 1, armor: 20 },
    party: null, partyActors: [], heroPath: [], storyInteractables: [], storyBlockers: [], _pendingStoryNpcJobs: [],
    battleCooldown: 2.5, encGauge: 0, noEncUntil: 0,
    quality: 'high', fpsFrames: 0, fpsTime: 0, lowFpsStreak: 0,

    async init() {
      this.ensureParty();
      FS.UI.init(this);
      FS.Input.init();
      const canvas = $('gl');
      // 初始化渲染器前检测 WebGL2 / WebGL1；若上下文创建失败，取消超时定时器、停进度动画、禁用开始并给出硬件加速提示
      const glAttrs = { alpha: false, antialias: false, depth: true, stencil: false, powerPreference: 'high-performance' };
      let glContext = null, glErrDetail = '';
      try { glContext = canvas.getContext('webgl2', glAttrs); } catch (e) { glErrDetail += 'webgl2 异常: ' + ((e && e.message) || e) + '; '; }
      if (!glContext) { try { glContext = canvas.getContext('webgl', glAttrs) || canvas.getContext('experimental-webgl', glAttrs); } catch (e) { glErrDetail += 'webgl 异常: ' + ((e && e.message) || e) + '; '; } }
      if (!glContext) {
        if (window.FS_REPORT_WEBGL_FAIL) window.FS_REPORT_WEBGL_FAIL(glErrDetail || 'webgl2 与 webgl 上下文均返回 null（硬件加速未开启或显卡驱动不支持）');
        return;
      }
      try {
        this.renderer = new THREE.WebGLRenderer(Object.assign({ canvas: canvas, context: glContext }, glAttrs));
      } catch (err) {
        if (window.FS_REPORT_WEBGL_FAIL) window.FS_REPORT_WEBGL_FAIL((err && err.message) || 'Error creating WebGL context.');
        return;
      }
      canvas.addEventListener('webglcontextlost', (e) => {
        e.preventDefault();
        if (this._ctxLostReloading) return;
        this._ctxLostReloading = true;
        try { if (this.player && this.saveNow) this.saveNow(); } catch (_) {}
        if (this.ui && this.ui.toast) this.ui.toast('显卡上下文暂时丢失，正在保存进度并自动恢复…', 5000);
        setTimeout(() => { try { location.reload(); } catch (_) {} }, 1600);
      }, false);
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      if (THREE.SRGBColorSpace !== undefined) this.renderer.outputColorSpace = THREE.SRGBColorSpace;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.1;
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      this.post = new FS.PostFX(this.renderer, { msaa: 4 });
      this.post.setSize(window.innerWidth, window.innerHeight, 1.5);
      try {
        const sb = localStorage.getItem('fsb_bloom_strength');
        if (sb !== null && !isNaN(+sb)) { FS.userBloomStrength = +sb; this.post.params.bloomStrength = +sb; }
        const sd = localStorage.getItem('fsb_dof_amount');
        if (sd !== null && !isNaN(+sd)) { FS.userDofAmount = +sd; this.post.params.dofAmount = +sd; }
      } catch (e) {}

      this.scene = new THREE.Scene();
      this.camera = new THREE.PerspectiveCamera(25, window.innerWidth / window.innerHeight, 0.3, 260);
      this.actorsGroup = new THREE.Group();
      this.scene.add(this.actorsGroup);

      // 主角灯笼光
      this.heroLight = new THREE.PointLight(0xffbe74, 1.0, 8.5, 2);
      this.scene.add(this.heroLight);

      this.battle = new FS.Battle(this);

      window.addEventListener('resize', () => this.onResize());
      // 鼠标右键拖动旋转 + 左键拖动旋转
      let dragging = false, lastX = 0, lastY = 0;
      canvas.addEventListener('contextmenu', e => e.preventDefault());
      canvas.addEventListener('mousedown', e => { dragging = true; lastX = e.clientX; lastY = e.clientY; FS.Audio.unlock(); });
      window.addEventListener('mouseup', () => { dragging = false; });
      window.addEventListener('mousemove', e => {
        if (!dragging || this.state !== 'field') return;
        this.camYaw -= (e.clientX - lastX) * 0.0055;
        this.camPitch = FS.clamp(this.camPitch + (e.clientY - lastY) * 0.004, 0.56, 0.66);
        lastX = e.clientX; lastY = e.clientY;
      });
      canvas.addEventListener('wheel', e => {
        if (this.state !== 'field') return;
        this.camDist = FS.clamp(this.camDist + e.deltaY * 0.012, 16, 56);
      }, { passive: true });

      // 触屏手势：单指拖动转镜头、双指缩放、轻点两下调查
      let tDrag = null, tPinch = 0, tMoved = 0, lastTap = 0;
      canvas.addEventListener('touchstart', e => {
        FS.Audio.unlock();
        if (e.touches.length === 1) {
          tDrag = { x: e.touches[0].clientX, y: e.touches[0].clientY };
          tMoved = 0;
        } else if (e.touches.length === 2) {
          tDrag = null;
          tPinch = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
        }
      }, { passive: true });
      canvas.addEventListener('touchmove', e => {
        if (this.state !== 'field' || this.ui.isBlocking()) return;
        e.preventDefault();
        if (e.touches.length === 1 && tDrag) {
          const dx = e.touches[0].clientX - tDrag.x, dy = e.touches[0].clientY - tDrag.y;
          tMoved += Math.abs(dx) + Math.abs(dy);
          tDrag = { x: e.touches[0].clientX, y: e.touches[0].clientY };
          this.camYaw -= dx * 0.0065;
          this.camPitch = FS.clamp(this.camPitch + dy * 0.004, 0.56, 0.66);
        } else if (e.touches.length === 2) {
          const nd = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
          if (tPinch > 10 && nd > 10) this.camDist = FS.clamp(this.camDist * (tPinch / nd), 16, 60);
          tPinch = nd;
        }
      }, { passive: false });
      const endTouch = () => {
        if (tDrag && tMoved < 14 && this.state === 'field' && !this.ui.isBlocking()) {
          const now = performance.now();
          if (now - lastTap < 320) { this.interact(); lastTap = 0; }
          else lastTap = now;
        }
        tDrag = null; tPinch = 0;
      };
      canvas.addEventListener('touchend', endTouch);
      canvas.addEventListener('touchcancel', () => { tDrag = null; tPinch = 0; });

      // 手机默认中档画质，保证流畅
      this.isMobile = (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || window.innerWidth < 860;
      if (this.isMobile) {
        this.quality = 'mid';
        this.applyQuality(true);
      }

      this.bindButtons();

      // 初始先建陈塘村作为标题背景
      this.setProgress(0.15, '正在加载地图与光影…');
      this.state = 'title';
      await this.loadMap(2, 20, 31, 5, { silent: true, skipBgm: true, titleMode: true });
      this.setProgress(1, '准备完毕');
      if (window.FS_CLEAR_LOAD_TIMERS) window.FS_CLEAR_LOAD_TIMERS();
      $('btn-continue').disabled = !FS.hasSave();
      setTimeout(() => {
        $('title-screen').style.opacity = '1';
        $('title-screen').style.transition = 'opacity .5s';
      }, 100);

      if (FS.Quest) FS.Quest.init(this);
      this.lastT = performance.now();
      this.loopHandle = requestAnimationFrame(t => this.loop(t));
    },

    setProgress(p, txt) {
      $('load-fill').style.width = Math.round(p * 100) + '%';
      if (txt) $('load-text').textContent = txt;
    },

    bindButtons() {
      const hideTitle = (cb) => {
        FS.Audio.unlock();
        const ts = $('title-screen');
        ts.style.opacity = '0';
        setTimeout(() => { ts.classList.add('hidden'); cb(); }, 420);
      };
      $('btn-start').addEventListener('click', () => hideTitle(async () => {
        this.newGame();
      }));
      $('btn-continue').addEventListener('click', () => hideTitle(async () => {
        if (!this.loadSaved('latest')) this.newGame();
      }));
      $('btn-menu').addEventListener('click', () => { if (this.state === 'field') this.ui.toggleHudFold(); });
      $('btn-teleport').addEventListener('click', () => { if (this.state === 'field') this.ui.openTeleportMenu(this); });
      $('btn-battle-test').addEventListener('click', () => { if (this.state === 'field') this.triggerEncounter(true); });
      $('btn-auto-battle').addEventListener('click', e => { e.stopPropagation(); if (this.battle.active) this.battle.toggleAuto(); });
      $('btn-battle-speed').addEventListener('click', e => { e.stopPropagation(); if (this.battle.active) this.battle.toggleSpeed(); });
      $('btn-music').textContent = FS.Audio.musicOn ? '音乐：开' : '音乐：关';
      $('btn-music').addEventListener('click', () => this.toggleMusic());
      $('btn-help').addEventListener('click', () => { if (this.state === 'field') this.ui.openHelp(); });
      $('fader').addEventListener('transitionend', () => {});
    },

    get ui() { return FS.UI; },

    onResize() {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.post.setSize(window.innerWidth, window.innerHeight, 1.5);
      this.isMobile = (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || window.innerWidth < 860;
      if (this.post) { this.post.isMobile = this.isMobile; this.post.setQuality(this.quality); }
      if (FS.applyTouchPadVisibility) FS.applyTouchPadVisibility();
    },

    cycleQuality() {
      const order = ['high', 'mid', 'low'];
      this.quality = order[(order.indexOf(this.quality) + 1) % order.length];
      this.applyQuality();
    },

    applyQuality(silent) {
      FS.qualityPreset = this.quality;
      this.post.setQuality(this.quality);
      this.renderer.shadowMap.enabled = this.quality !== 'low';
      if (this.world && this.world.sun) this.world.sun.castShadow = this.quality !== 'low';
      if (!silent) this.ui.toast('画质切换为：' + { high: '高', mid: '中', low: '低' }[this.quality]);
    },

    setStylePreset(id) {
      FS.stylePresetId = id;
      FS.userBloomStrength = null;
      FS.userDofAmount = null;
      try {
        localStorage.setItem('fsb_style_preset', id);
        localStorage.removeItem('fsb_bloom_strength');
        localStorage.removeItem('fsb_dof_amount');
      } catch (e) {}
      if (this.world && this.world.applyPreset) this.world.applyPreset(id);
      const lbl = FS.STYLE_PRESETS[id] ? FS.STYLE_PRESETS[id].label : id;
      this.ui.toast('画风已切换：' + lbl);
    },

    toggleMusic() {
      const on = FS.Audio.toggleMusic();
      $('btn-music').textContent = on ? '音乐：开' : '音乐：关';
      this.ui.toast(on ? '音乐已开启' : '音乐已静音');
    },

    cycleCamHeight() {
      const presets = [[0.58, 25], [0.61, 23.5], [0.64, 26], [0.57, 27]];
      this._camIdx = ((this._camIdx || 1) + 1) % presets.length;
      this.camPitch = presets[this._camIdx][0];
      this.camDist = presets[this._camIdx][1];
    },

    // ---------------- party[] 小队通用方法（this.player 恒为 party[0] 引用） ----------------
    createMemberFromTemplate(id) {
      const t = FS.PARTY_TEMPLATES[id] || FS.PARTY_TEMPLATES.nezha;
      const m = {
        id: t.id, name: t.name, spriteKey: t.spriteKey,
        lv: t.lv, exp: t.exp || 0, hp: t.hp, maxHp: t.maxHp,
        mp: t.mp, maxMp: t.maxMp, qi: t.qi, at: t.at, df: t.df, spd: t.spd,
        weapon: t.weapon || 0, armor: t.armor || 0, skills: (t.skills || []).slice(), poison: 0, money: t.money || 0
      };
      if (t.weaponBonus != null) m.weaponBonus = t.weaponBonus;
      if (t.weaponLabel) m.weaponLabel = t.weaponLabel;
      return m;
    },

    normalizeMember(m) {
      const id = (m && m.id) || 'nezha';
      const t = FS.PARTY_TEMPLATES[id] || FS.PARTY_TEMPLATES.nezha;
      m.id = t.id;
      const fields = ['name', 'spriteKey', 'lv', 'exp', 'hp', 'maxHp', 'mp', 'maxMp', 'qi', 'at', 'df', 'spd', 'weapon', 'armor', 'weaponBonus', 'weaponLabel'];
      for (const k of fields) if (m[k] == null && t[k] != null) m[k] = t[k];
      if (!Array.isArray(m.skills) || !m.skills.length) m.skills = (t.skills || []).slice();
      if (m.poison == null) m.poison = 0;
      if (m.maxMp > 0 && m.mp > m.maxMp) m.mp = m.maxMp;
      if (m.maxHp > 0 && m.hp > m.maxHp) m.hp = m.maxHp;
      return m;
    },

    ensureParty() {
      if (!this.party || !Array.isArray(this.party) || !this.party.length) {
        const p0 = this.normalizeMember(this.player || this.createMemberFromTemplate('nezha'));
        this.party = [p0];
      } else {
        for (let i = 0; i < this.party.length; i++) { this.party[i] = this.normalizeMember(this.party[i]); this.syncMemberSkills(this.party[i], false); }
      }
      this.player = this.party[0];
      return this.party;
    },

    _maxPartyLevel() {
      this.ensureParty();
      let lv = 1;
      for (const m of this.party) if ((m.lv || 1) > lv) lv = m.lv;
      return lv;
    },

    addPartyMember(id, opts) {
      opts = opts || {};
      this.ensureParty();
      const existing = this.party.find(m => m.id === id);
      if (existing) return existing;
      if ((this.partyReserve || []).some(m => m.id === id)) return this.restorePartyMember(id, opts);
      const m = this.createMemberFromTemplate(id);
      if (opts.levelSync) {
        m.lv = Math.max(m.lv || 1, this._maxPartyLevel(), opts.minLv || 1);
        this.refreshLevelStats(m);
        m.hp = m.maxHp; m.mp = m.maxMp;
      }
      this.party.push(m);
      if (this.heroActor && this.actorsGroup) { this.syncPartyActors(); this.resetHeroPath(); }
      this.updateHUD();
      this.saveNow();
      return m;
    },

    // 剧情暂时离队（如小龙女被掳、杨戬中毒）：保留等级/经验/装备/招式快照存入 partyReserve 并随存档持久化
    removePartyMember(id, opts) {
      opts = opts || {};
      this.ensureParty();
      if (!this.partyReserve) this.partyReserve = [];
      const idx = this.party.findIndex(m => m.id === id);
      if (idx < 0) return null;
      if (idx === 0 && this.party.length === 1) return null; // 至少保留队长
      const removed = this.party.splice(idx, 1)[0];
      this.partyReserve = this.partyReserve.filter(m => m.id !== id);
      this.partyReserve.push(JSON.parse(JSON.stringify(removed)));
      this.player = this.party[0];
      if (this.heroActor && this.actorsGroup) { this.syncPartyActors(); this.resetHeroPath(); }
      this.updateHUD();
      if (!opts.noSave) this.saveNow();
      return removed;
    },

    // 归队：优先从 partyReserve 恢复离队前完整数值，并回满 HP/MP、清除异常
    restorePartyMember(id, opts) {
      opts = opts || {};
      this.ensureParty();
      if (!this.partyReserve) this.partyReserve = [];
      const existing = this.party.find(m => m.id === id);
      if (existing) return existing;
      const rIdx = this.partyReserve.findIndex(m => m.id === id);
      let m = null;
      if (rIdx >= 0) {
        m = this.normalizeMember(JSON.parse(JSON.stringify(this.partyReserve[rIdx])));
        this.partyReserve.splice(rIdx, 1);
      } else {
        m = this.createMemberFromTemplate(id);
        if (opts.levelSync !== false) {
          m.lv = Math.max(m.lv || 1, this._maxPartyLevel());
          this.refreshLevelStats(m);
        }
      }
      m.hp = m.maxHp; m.mp = m.maxMp; m.poison = 0; m.poisoned = false;
      this.party.push(m);
      this.player = this.party[0];
      if (this.heroActor && this.actorsGroup) { this.syncPartyActors(); this.resetHeroPath(); }
      this.updateHUD();
      if (!opts.noSave) this.saveNow();
      return m;
    },

    disposePartyActors() {
      this._partyGen = (this._partyGen || 0) + 1;
      this._partyPendingIds = new Set();
      for (const rec of (this.partyActors || [])) {
        if (rec.actor) {
          if (rec.actor.group && rec.actor.group.parent) rec.actor.group.parent.remove(rec.actor.group);
          if (rec.actor.dispose) rec.actor.dispose();
        }
      }
      this.partyActors = [];
    },

    syncPartyActors() {
      this.ensureParty();
      if (!this.actorsGroup || !this.heroActor) return Promise.resolve();
      const gen = this._partyGen || (this._partyGen = 1);
      const want = this.party.slice(1);
      const wantIds = new Set(want.map(m => m.id));
      // 移除已离队/多余的立牌
      this.partyActors = (this.partyActors || []).filter(rec => {
        if (!wantIds.has(rec.memberId)) {
          if (rec.actor) { if (rec.actor.group && rec.actor.group.parent) rec.actor.group.parent.remove(rec.actor.group); rec.actor.dispose(); }
          return false;
        }
        return true;
      });
      const haveIds = new Set(this.partyActors.map(r => r.memberId));
      const pending = this._partyPendingIds || (this._partyPendingIds = new Set());
      const jobs = [];
      const hp = this.heroActor.group.position;
      for (let k = 0; k < want.length; k++) {
        const m = want[k];
        if (haveIds.has(m.id) || pending.has(m.id)) continue;
        pending.add(m.id);
        jobs.push(FS.createCharActor(m.spriteKey || 'npc049', 1.12).then(actor => {
          pending.delete(m.id);
          if (gen !== this._partyGen || !this.world || !this.actorsGroup) { actor.dispose(); return; }
          const rec = { memberId: m.id, actor };
          const pathPt = this.heroPath && this.heroPath[Math.min((k + 1) * 2, (this.heroPath.length || 1) - 1)];
          if (pathPt) actor.group.position.set(pathPt.x, 0, pathPt.z);
          else actor.group.position.set(hp.x, 0, hp.z);
          actor.setDir(6);
          actor.faceCamera(this.camera.position);
          this.actorsGroup.add(actor.group);
          this.partyActors.push(rec);
        }).catch(() => { pending.delete(m.id); }));
      }
      return Promise.all(jobs);
    },

    resetHeroPath() {
      this.heroPath = [];
      if (!this.heroActor) return;
      const p = this.heroActor.group.position;
      const yaw = (this.heroActor.userData && this.heroActor.userData.worldYaw) || 0;
      const fx = Math.sin(yaw), fz = Math.cos(yaw);
      for (let i = 0; i < 16; i++) {
        const d = i * 0.55, side = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.45;
        const cand = [
          { x: p.x - fx * d, z: p.z - fz * d },
          { x: p.x - fx * d - fz * side, z: p.z - fz * d + fx * side },
          { x: p.x + fz * side * 2, z: p.z - fx * side * 2 }
        ];
        let chosen = { x: p.x, z: p.z };
        if (this.world) {
          for (const c of cand) if (FS.World.isWalkable(this.world, c.x, c.z, 0.2)) { chosen = c; break; }
        }
        this.heroPath.push(chosen);
      }
    },

    recordHeroPath() {
      if (!this.heroActor || !this.heroActor.group) return;
      const p = this.heroActor.group.position;
      if (!this.heroPath) this.heroPath = [];
      const top = this.heroPath[0];
      if (!top || Math.hypot(p.x - top.x, p.z - top.z) >= 0.42) {
        this.heroPath.unshift({ x: p.x, z: p.z });
        if (this.heroPath.length > 16) this.heroPath.length = 16;
      }
    },

    updatePartyFollowers(dt) {
      const inField = this.state === 'field' && !(this.battle && this.battle.active);
      for (let k = 0; k < (this.partyActors || []).length; k++) {
        const rec = this.partyActors[k];
        const a = rec && rec.actor;
        if (!a || !a.group) continue;
        a.group.visible = inField;
        if (!inField || !this.world) continue;
        const target = (this.heroPath && this.heroPath[Math.min((k + 1) * 3, this.heroPath.length - 1)]) || this.heroActor.group.position;
        const pos = a.group.position;
        const dx = target.x - pos.x, dz = target.z - pos.z, d = Math.hypot(dx, dz);
        let moving = false;
        if (d > 0.28) {
          const step = Math.min(d, 5.6 * dt);
          const nx = pos.x + dx / d * step, nz = pos.z + dz / d * step;
          if (FS.World.isWalkable(this.world, nx, nz, 0.2)) { pos.x = nx; pos.z = nz; moving = true; }
          else if (FS.World.isWalkable(this.world, nx, pos.z, 0.2)) { pos.x = nx; moving = true; }
          else if (FS.World.isWalkable(this.world, pos.x, nz, 0.2)) { pos.z = nz; moving = true; }
          a.userData.worldYaw = Math.atan2(dx, dz);
        }
        FS.updateCharFacing(a, this.camera.position);
        a.animate(dt, moving);
      }
    },

    newGame() {
      this.flags = {};
      this.bestiary = {};
      this.partyReserve = [];
      this.inv = { 93: 5, 97: 2 };
      this.disposePartyActors();
      this.heroPath = [];
      this.party = [];
      this.player = this.createMemberFromTemplate('nezha');
      this.player.money = 100;
      this.player.exp = 200;
      this.player.qs = { bought: 0, wins: 0, leftHome: false, visited: { 1: true }, rewarded: {} };
      this.party = [this.player];
      this.refreshLevelStats(this.player);
      this.player.hp = this.player.maxHp; this.player.mp = this.player.maxMp;
      this.camYaw = 0.25; this.camDist = 23.5; this.camPitch = 0.61;
      $('hud').classList.remove('hidden');
      this.state = 'field';
      this.loadMap(1, 9, 21, 5, { onReady: () => {
        this.ui.toast('打怪：按 B 或展开右上「菜单 / 设置」点「打怪」；也可去野外草地自动遇敌', 5200);
        setTimeout(() => {
          if (this.state === 'field' && !this.ui.dlg) this.ui.showStory(1, { name: '哪吒' });
        }, 650);
      } });
    },

    syncMemberSkills(m, announce) {
      if (!m || !m.id) return [];
      const table = FS.SKILL_UNLOCKS && FS.SKILL_UNLOCKS[m.id];
      if (!table) return [];
      if (!Array.isArray(m.skills)) m.skills = (FS.PARTY_TEMPLATES[m.id] && FS.PARTY_TEMPLATES[m.id].skills || []).slice();
      const learned = [];
      for (const rule of table) {
        if ((m.lv || 1) >= rule.lv && m.skills.indexOf(rule.id) === -1) {
          m.skills.push(rule.id);
          const sk = FS.SKILL_LIBRARY && FS.SKILL_LIBRARY[rule.id];
          learned.push(sk ? sk.name : rule.id);
        }
      }
      if (announce && learned.length && this.ui && this.ui.toast) {
        this.ui.toast(`${m.name}领悟新法术：${learned.join('、')}！`, 4200);
      }
      return learned;
    },

    recordBestiary(enemy, defeated) {
      if (!enemy) return;
      if (!this.bestiary || typeof this.bestiary !== 'object') this.bestiary = {};
      const md = enemy.md || enemy;
      const key = enemy.monsterId ? String(enemy.monsterId) : ('boss_' + (enemy.bossId || md.name || enemy.name || 'unknown'));
      let rec = this.bestiary[key];
      if (!rec) {
        rec = {
          key,
          monsterId: enemy.monsterId || null,
          name: md.name || enemy.name || '未知妖魔',
          res: md.res || '',
          hp: enemy.baseMaxHp || enemy.maxHp || md.hp || 0,
          atk: enemy.baseAtk || md.atk || 0,
          def: enemy.baseDef || md.def || 0,
          exp: enemy.exp != null ? enemy.exp : (md.exp || 0),
          money: enemy.money != null ? enemy.money : (md.money || 0),
          isBoss: !!enemy.isMainBoss,
          seen: 0,
          defeated: 0,
          firstSeenAt: Date.now()
        };
        this.bestiary[key] = rec;
      }
      if (defeated) rec.defeated = (rec.defeated || 0) + 1;
      else rec.seen = (rec.seen || 0) + 1;
      if (enemy.isMainBoss) rec.isBoss = true;
    },

    refreshLevelStats(target) {
      const p = target || this.player || (this.party && this.party[0]);
      if (!p) return;
      if (p.id && p.id !== 'nezha') {
        const t = FS.PARTY_TEMPLATES[p.id] || FS.PARTY_TEMPLATES.xiaolongnv;
        const baseLv = t.lv || 6;
        const lvFromExp = Math.floor(Math.sqrt(Math.max(0, (p.exp || 0) - (t.exp || 0)) / 95));
        // v40: 经验驱动成长（上限 Lv.41），中后期按 D.levels 曲线比例同步成长，消除队友后期数值落后 5~8 倍断层
        p.lv = Math.max(1, Math.min(41, Math.max(p.lv || baseLv, baseLv + lvFromExp)));
        const refRow = D.levels.find(r => r[0] === p.lv) || D.levels[D.levels.length - 1];
        const ratio = p.id === 'yangjian' ? { hp: 0.84, at: 0.92, df: 0.85, mp: 1.05 }
          : (p.id === 'jiangziya' ? { hp: 0.72, at: 0.74, df: 0.76, mp: 1.35 }
            : { hp: 0.78, at: 0.78, df: 0.80, mp: 1.25 });
        p.maxHp = Math.max(t.maxHp + (p.lv - baseLv) * 8, Math.round(refRow[1] * ratio.hp));
        p.maxMp = Math.max(t.maxMp + (p.lv - baseLv) * 4, Math.round((24 + p.lv * 3.5) * ratio.mp));
        p.at = Math.max(t.at + (p.lv - baseLv) * 3, Math.round(refRow[3] * ratio.at));
        p.df = Math.max(t.df + (p.lv - baseLv) * 2, Math.round(refRow[4] * ratio.df));
        p.spd = (t.spd || 14) + Math.max(0, p.lv - baseLv);
      } else {
        let lv = 1, row = D.levels[0];
        for (const r of D.levels) {
          if (r[0] <= 40 && (p.exp || 0) >= r[5]) { lv = r[0] + 1; row = r; }
        }
        lv = Math.min(lv, 41);
        const r2 = D.levels.find(r => r[0] === Math.min(lv, 249)) || row;
        p.lv = r2[0];
        p.maxHp = r2[1];
        p.at = r2[3];
        p.df = r2[4];
        p.spd = 12 + Math.floor((p.lv - 1) * 0.75);
        p.maxMp = 24 + p.lv * 3;
      }
      p.mp = FS.clamp(p.mp == null ? p.maxMp : p.mp, 0, p.maxMp);
      if (p.hp > p.maxHp) p.hp = p.maxHp;
      if (p.hp < 0) p.hp = 0;
      this.syncMemberSkills(p, false);
    },

    grantExp(exp, money) {
      this.ensureParty();
      this.player.money = (this.player.money || 0) + money;
      const leveled = [];
      for (const m of this.party) {
        const oldLv = m.lv;
        m.exp = (m.exp || 0) + exp;
        this.refreshLevelStats(m);
        if (m.lv > oldLv) {
          m.hp = m.maxHp; m.mp = m.maxMp;
          const newly = this.syncMemberSkills(m, false);
          leveled.push(m.name + ' 升至 Lv.' + m.lv + (newly.length ? `（习得${newly.join('、')}）` : ''));
        }
      }
      if (leveled.length) {
        FS.Audio.sfx('levelup');
        this.ui.toast('升级！' + leveled.join('、') + '（HP/MP 回满）', 4200);
        if (this.heroActor) FS.UI.spawnBurst(this.scene, this.heroActor.group.position.clone().add(new THREE.Vector3(0, 0.6, 0)), 0xffe075);
      }
      this.updateHUD();
    },

    equipWeaponBonus(m) {
      const p = m || this.player;
      if (!p || !p.weapon) return 0;
      if (p.weaponBonus != null) return p.weaponBonus;
      const it = D.items[String(p.weapon)];
      return it ? (it.val || 0) : 0;
    },
    equipArmorBonus(m) {
      const p = m || this.player;
      if (!p || !p.armor) return 0;
      const it = D.items[String(p.armor)];
      return it ? (it.val || 0) : 0;
    },

    addItem(id, num) {
      if (!id) return;
      const it = D.items[String(id)];
      num = num || 1;
      if (it && (it.name === '银两' || it.name === '钱')) {
        this.player.money += num;
        this.updateHUD();
        return;
      }
      this.inv[id] = (this.inv[id] || 0) + num;
      this.updateHUD();
    },
    consumeItem(id, num) {
      this.inv[id] = Math.max(0, (this.inv[id] || 0) - (num || 1));
      this.updateHUD();
    },

    updateHUD() {
      const p = this.player;
      $('hud-lv').textContent = 'Lv.' + p.lv;
      $('hud-hp').textContent = `${p.hp}/${p.maxHp}`;
      $('hud-hp-bar').style.width = FS.clamp(p.hp / Math.max(1, p.maxHp) * 100, 0, 100) + '%';
      $('hud-money').textContent = p.money + ' 两';
      const qi = p.qi || 0;
      $('hud-qi').textContent = qi + '/10';
      const qBar = $('hud-qi-bar');
      if (qBar) qBar.style.width = FS.clamp(qi * 10, 0, 100) + '%';
      if (this.ui) this.ui.drawPortrait && this.ui.drawPortrait();
      if (window.FS.Quest && FS.Quest.updateObjectiveLine) FS.Quest.updateObjectiveLine(this);
      const wn = p.weaponLabel || (p.weapon ? (D.items[String(p.weapon)] || {}).name : '无');
      const an = p.armor ? (D.items[String(p.armor)] || {}).name : '无';
      $('hud-equip').textContent = `兵器：${wn}　防具：${an}`;
      if (this.ui && this.ui.renderPartyStatus) this.ui.renderPartyStatus(this);
      if (this.mapMeta) {
        $('hud-mapname').textContent = this.mapMeta.name;
        $('hud-loc').textContent = '';
      }
    },

    async loadMapData(mid) {
      mid = +mid;
      if (!D.maps[String(mid)]) throw new Error('未知地图 ' + mid);
      if (!FS.MAPDATA[mid] && window.MAPDATA && window.MAPDATA[mid]) FS.MAPDATA[mid] = window.MAPDATA[mid];
      if (!FS.MAPDATA[mid]) {
        await new Promise((resolve, reject) => {
          const s = document.createElement('script');
          s.src = 'maps/m' + String(mid).padStart(3, '0') + '.js';
          s.onload = () => resolve();
          s.onerror = () => reject(new Error('地图文件缺失 ' + mid));
          document.head.appendChild(s);
        });
      }
      return FS.MAPDATA[mid];
    },

    clearMapEntities() {
      this.disposePartyActors();
      this.storyInteractables = []; this.storyBlockers = []; this.storyWarpGuards = []; this.heroPath = []; this._ch3SceneSig = null;
      if (window.FS.StoryEvents && FS.StoryEvents.clearSceneObjects) FS.StoryEvents.clearSceneObjects();
      if (this.world) { this.world.dispose(); this.world = null; }
      if (this.heroActor) { this.actorsGroup.remove(this.heroActor.group); this.heroActor.dispose(); this.heroActor = null; }
      if (FS.disposeVoxelGeoCache) FS.disposeVoxelGeoCache();
      for (const n of this.npcs) if (n.actor) { this.actorsGroup.remove(n.actor.group); n.actor.dispose(); }
      this.npcs = [];
      for (const c of this.chests) { this.actorsGroup.remove(c.obj.group); if (c.obj && c.obj.dispose) c.obj.dispose(); }
      this.chests = [];
      for (const h of this.hiddens) { this.actorsGroup.remove(h.obj.group); if (h.obj && h.obj.dispose) h.obj.dispose(); }
      this.hiddens = [];
      for (const pr of this.props) { this.actorsGroup.remove(pr.group); if (pr.actor && pr.actor.dispose) pr.actor.dispose(); }
      this.props = [];
      for (const w of this.warps) this.scene.remove(w.marker);
      this.warps = [];
    },

    // 找到离目标近、但距离地图上所有传送格都至少 1.35 格的可行走落点（杜绝进门即踩门垫回弹）
    findSafeArrival(world, tx, ty, warps) {
      const w = world.w, h = world.h, walk = world.walk;
      const farEnough = (x, y, minD) => {
        const cx = x + 0.5, cy = y + 0.5;
        for (const wp of (warps || [])) {
          if (Math.hypot(cx - (wp.x + 0.5), cy - (wp.y + 0.5)) < minD) return false;
        }
        return true;
      };
      const isOk = (x, y) => x >= 0 && y >= 0 && x < w && y < h && walk[y * w + x];
      for (const minD of [1.35, 1.15, 1.02]) {
        let best = null, bestScore = 1e9;
        for (let dy = -6; dy <= 6; dy++) for (let dx = -6; dx <= 6; dx++) {
          const x = tx + dx, y = ty + dy;
          if (!isOk(x, y) || !farEnough(x, y, minD)) continue;
          // 偏好离目标近、朝南（街道一侧/屋内纵深处）的格子
          const score = Math.hypot(dx, dy) - dy * 0.04;
          if (score < bestScore) { bestScore = score; best = [x, y]; }
        }
        if (best) return best;
      }
      return this.findNearestWalkable(world, tx, ty);
    },

    findNearestWalkable(world, tx, ty) {
      const ok = (x, y) => x >= 0 && y >= 0 && x < world.w && y < world.h && world.walk[y * world.w + x];
      if (ok(tx, ty)) return [tx, ty];
      for (let r = 1; r <= 12; r++) {
        for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
          if (ok(tx + dx, ty + dy)) return [tx + dx, ty + dy];
        }
      }
      return [Math.floor(world.w / 2), Math.floor(world.h / 2)];
    },

    // 地图加载严格串行排队，杜绝标题预加载与新游戏/传送同时建图互相覆盖状态
    loadMap(mid, tx, ty, dir, opts) {
      opts = opts || {};
      const prevQueue = this.loadQueue || Promise.resolve();
      const p = prevQueue.catch(() => {}).then(() => this._doLoadMap(mid, tx, ty, dir, opts));
      this.loadQueue = p.catch((e) => { const f = $('fader'); if (f) f.classList.remove('on'); if (this.state === 'loading') this.state = opts.titleMode ? 'title' : 'field'; });
      this.loadingPromise = this.loadQueue;
      return p;
    },

    async _doLoadMap(mid, tx, ty, dir, opts) {
      const fader = $('fader');
      if (!opts.silent) {
        fader.classList.add('on');
        await new Promise(r => setTimeout(r, 460));
      }
      const prevState = this.state;
      this.state = 'loading';
      const md = await this.loadMapData(mid);
      this.clearMapEntities();

      const meta = D.maps[String(mid)] || { name: '未知', desc: '', type: 0, bgm: 2 };
      const world = await FS.World.build(this.scene, md, meta);
      this.world = world;
      this.mapData = md;
      this.mapId = mid;
      this.mapMeta = meta;
      this.battleCooldown = 3.0;
      this.encGauge = 0;

      // 出生点（进门传送时避开所有传送门格，落在屋内走道/门外街道上）
      const warps = D.warps[String(mid)] || [];
      const tx0 = tx != null ? tx : 18, ty0 = ty != null ? ty : 23;
      const [stx, sty] = opts.avoidWarp ? this.findSafeArrival(world, tx0, ty0, warps) : this.findNearestWalkable(world, tx0, ty0);
      if (!this.heroActor) {
        this.heroActor = await FS.createCharActor('hero', 1.12);
      }
      if (!this.heroRing) {
        this.heroRing = new THREE.Mesh(
          new THREE.RingGeometry(0.34, 0.45, 40),
          new THREE.MeshBasicMaterial({ color: 0xffd25a, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false })
        );
        this.heroRing.rotation.x = -Math.PI / 2;
        this.heroRing.position.y = 0.03;
      }
      this.actorsGroup.add(this.heroActor.group);
      this.heroActor.group.add(this.heroRing);
      this.heroActor.group.position.set(stx + 0.5 + world.ox, 0, sty + 0.5 + world.oz);
      this.heroActor.setDir(dir || 5);
      this.heroActor.userData.worldYaw = FS.DIR_YAW[this.heroActor.dirKey] || 0;
      this.heroActor.animate(0, false);
      this.heroActor.faceCamera(this.camera.position);

      // 宝箱与隐藏道具
      const boxes = D.boxes[String(mid)] || [];
      boxes.forEach((b, i) => {
        if (!b.obj || b.obj <= 0) return;
        const key = `box_${mid}_${b.x}_${b.y}_${i}`;
        const opened = !!this.flags[key];
        const obj = b.chest ? FS.createChest(opened) : FS.createHiddenGlow(opened);
        obj.group.position.set(b.x + 0.5 + world.ox, 0, b.y + 0.5 + world.oz);
        this.actorsGroup.add(obj.group);
        const entry = { key, b, obj, x: b.x + 0.5 + world.ox, z: b.y + 0.5 + world.oz };
        if (b.chest) this.chests.push(entry); else this.hiddens.push(entry);
      });

      // 传送法阵提示（warps 已在出生点前声明）
      for (const w of warps) {
        const marker = FS.createWarpMarker();
        marker.position.set(w.x + 0.5 + world.ox, 0.04, w.y + 0.5 + world.oz);
        this.scene.add(marker);
        this.warps.push({ w, marker, x: w.x + 0.5 + world.ox, z: w.y + 0.5 + world.oz });
      }

      // v39: 摆件物件分类渲染：架空桥/瀑布/荷叶水平平铺，透明占位跳过，仅真实立式摆件使用 3D 体素
      const mobjs = D.mobj[String(mid)] || [];
      await Promise.all(mobjs.slice(0, 40).map(m => {
        const note = m.note || '';
        const isTransparentSlot = m.img === 'object_003.png'; // v40: object_003.png 实测全透明(alpha=0)，全部跳过防漏网船只生成黑盒
        if (isTransparentSlot) return Promise.resolve();
        const isFlatGroundObj = (m.type === 2 || m.type === 3 || m.type === 8 || /桥|码头|瀑布|荷叶/.test(note));
        const makeP = isFlatGroundObj
          ? (FS.createFlatTileProp ? FS.createFlatTileProp('assets/object/' + m.img, m.type === 2 ? 0.035 : 0.02) : Promise.resolve(null))
          : (FS.createProp3D ? FS.createProp3D('assets/object/' + m.img) : Promise.resolve(null));
        return makeP.then(st => {
          if (!st) return;
          st.group.position.set(m.x + 0.5 + world.ox, 0, m.y + 0.5 + world.oz);
          this.actorsGroup.add(st.group);
          this.props.push({ group: st.group, actor: st, m, x: m.x + 0.5 + world.ox, z: m.y + 0.5 + world.oz });
        }).catch(() => {});
      })).catch(() => {});

      // NPC
      const npcs = D.npcs[String(mid)] || [];
      await Promise.all(npcs.map(n => {
        // 避免 NPC 压在玩家出生点
        let nx = n.x, ny = n.y;
        if (nx === stx && ny === sty) nx += 1;
        if (!world.walk[ny * world.w + nx]) { const p2 = this.findNearestWalkable(world, nx, ny); nx = p2[0]; ny = p2[1]; }
        return FS.createCharActor(n.res, n.res === 'npc065' ? 0.9 : 1.06).then(actor => {
          actor.group.position.set(nx + 0.5 + world.ox, 0, ny + 0.5 + world.oz);
          actor.setDir(n.dir || 6);
          actor.userData.worldYaw = FS.DIR_YAW[actor.dirKey] || 0;
          this.actorsGroup.add(actor.group);
          const rec = {
            data: n, actor, name: n.name, story: n.story, altStory: n.altStory,
            minx: n.minx, maxx: n.maxx, miny: n.miny, maxy: n.maxy,
            baseX: nx, baseY: ny, moveT: FS.rand(1, 4), moving: false, mvDx: 0, mvDz: 0, mvTime: 0,
            talked: false
          };
          this.npcs.push(rec);
        });
      }));

      // 注入剧情事件 NPC / 漩涡障碍 / 传送门，并同步队员立牌与 16 步路径队列
      this._pendingStoryNpcJobs = [];
      if (window.FS.StoryEvents && FS.StoryEvents.onLoadMap) FS.StoryEvents.onLoadMap(this, mid, opts);
      if (this._pendingStoryNpcJobs && this._pendingStoryNpcJobs.length) await Promise.all(this._pendingStoryNpcJobs);
      this._pendingStoryNpcJobs = [];
      await this.syncPartyActors();
      this.resetHeroPath();

      // 小地图
      this.ui.buildMinimapBase(world);

      if (!opts.skipBgm) {
        const bgm = meta.bgm || 2;
        FS.Audio.playBgm(bgm);
      }
      this.updateHUD();
      if (!opts.silent) this.ui.mapTitleCard(meta.name || '', meta.desc || '');
      fader.classList.remove('on');
      this.state = opts.titleMode ? 'title' : 'field';
      if (!opts.titleMode) {
        this.player.qs = this.player.qs || { bought: 0, wins: 0 };
        this.player.qs.lastMapReady = mid;
      }
      if (this.state === 'field') this.saveNow();
      if (this.state === 'field' && window.FS.StoryEvents) {
        setTimeout(() => { if (Game.mapId === mid && Game.state === 'field' && !(Game.battle && Game.battle.active)) FS.StoryEvents.onEnterMap(mid, { game: Game }); }, 420);
      }
      if (opts.onReady) opts.onReady();
    },

    async teleportToMap(mid, tx, ty, dir, withFade) {
      await this.loadMap(mid, tx, ty, dir, { silent: !withFade, avoidWarp: true });
      this.state = 'field';
      this.camInit = false;
      this.warpCooldown = 1.6;
      FS.Audio.sfx('warp');
    },

    saveNow(showToast, slot) {
      if (!this.heroActor || this.mapId == null) return false;
      const p = this.heroActor.group.position;
      const [tx, ty] = FS.World.tileCenter(p.x, p.z, this.world);
      this.ensureParty();
      const chLabel = (this.flags.chapter3_complete || this.flags.ch3_complete) ? '全三章通关'
        : (this.flags.chapter2_complete ? '第三章·伐纣封神'
          : (this.flags.chapter1_complete ? '第二章·幽冥炼心' : '第一章·闹东海'));
      const mapName = (this.mapMeta && (this.mapMeta.name || this.mapMeta.desc)) || ('地图 ' + this.mapId);
      const ok = FS.saveGame({
        saveVersion: 4, player: this.player, party: this.party, partyReserve: this.partyReserve || [],
        inv: this.inv, flags: this.flags, bestiary: this.bestiary || {}, mapId: this.mapId, mapName, chapterLabel: chLabel,
        difficultyId: FS.getDifficultyId ? FS.getDifficultyId() : 'normal',
        tx, ty, dir: this.heroActor.dirKey, camYaw: this.camYaw
      }, slot || 0);
      if (showToast) {
        const slotName = (slot >= 1 && slot <= 3) ? ('存档位 ' + slot) : '自动存档';
        this.ui.toast(ok ? `进度已保存到「${slotName}」` : '存档失败（存储空间已满或被浏览器禁用）');
      } else if (!ok && !this._saveQuotaWarned) {
        this._saveQuotaWarned = true;
        this.ui.toast('自动存档失败：本地存储空间不足或已禁用');
      }
      $('btn-continue').disabled = !FS.hasSave();
      return ok;
    },

    loadSaved(slot) {
      const s = FS.loadGame(slot !== undefined ? slot : 0);
      if (!s) { this.ui.toast('该槽位还没有存档'); return false; }
      this.inv = s.inv || {}; this.flags = s.flags || {};
      if (s.difficultyId && FS.setDifficulty) FS.setDifficulty(s.difficultyId);
      this.bestiary = (s.bestiary && typeof s.bestiary === 'object') ? s.bestiary : {};
      this.partyReserve = Array.isArray(s.partyReserve) ? s.partyReserve : [];
      const rawParty = Array.isArray(s.party) && s.party.length ? s.party : [s.player || this.player];
      this.party = rawParty.map(m => this.normalizeMember(m));
      this.player = this.party[0];
      this.ensureParty();
      this.disposePartyActors(); this.heroPath = [];
      const dirMap = { up: 5, down: 6, left: 7, right: 8 };
      this.camYaw = s.camYaw != null ? s.camYaw : 0.25;
      $('hud').classList.remove('hidden');
      this.state = 'field';
      const slotName = (s.slot >= 1 && s.slot <= 3) ? ('存档位 ' + s.slot) : '自动存档';
      this.loadMap(s.mapId, s.tx, s.ty, dirMap[s.dir] || 5, { onReady: () => { this.ui.toast(`已读取「${slotName}」（队伍 ${this.party.length} 人）`); } });
      return true;
    },

    // ---------------- 移动与碰撞 ----------------
    posFree(wx, wz) {
      const w = this.world;
      if (!FS.World.isWalkable(w, wx, wz, 0.25)) return false;
      // 剧情障碍（如未破的海底漩涡）
      for (const b of (this.storyBlockers || [])) {
        if ((!b.isActive || b.isActive()) && Math.hypot(wx - b.x, wz - b.z) < (b.r || 1.2)) return false;
      }
      // 宝箱碰撞
      for (const c of this.chests) {
        if (Math.hypot(wx - c.x, wz - c.z) < 0.42) return false;
      }
      // NPC 阻挡（靠近可轻推挤，不完全锁死）
      for (const n of this.npcs) {
        if (n.storyHidden || !n.actor.group.visible) continue;
        const nx = n.actor.group.position.x, nz = n.actor.group.position.z;
        if (Math.hypot(wx - nx, wz - nz) < 0.46) return false;
      }
      return true;
    },

    faceHeroWorld(dx, dz) {
      // 记录世界朝向，立牌方向由角色世界朝向与镜头相对角度共同决定
      if (!dx && !dz) return;
      this.heroActor.userData.worldYaw = Math.atan2(dx, dz);
      FS.updateCharFacing(this.heroActor, this.camera.position);
    },

    updateField(dt) {
      const p = this.player, h = this.heroActor;
      this.battleCooldown = Math.max(0, this.battleCooldown - dt);
      this.warpCooldown = Math.max(0, (this.warpCooldown || 0) - dt);

      const busy = this.ui.isBlocking() || this.state !== 'field';
      const [ax, ay] = busy ? [0, 0] : FS.Input.getAxis();
      let moved = false, moveVx = 0, moveVz = 0;
      if (!busy) {
        if (ax || ay) {
          const yaw = this.camYaw;
          const rx = Math.cos(yaw), rz = -Math.sin(yaw);
          const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
          let vx = rx * ax + fx * (-ay), vz = rz * ax + fz * (-ay);
          const len = Math.hypot(vx, vz) || 1;
          vx /= len; vz /= len;
          moveVx = vx; moveVz = vz;
          const speed = 4.9;
          const pos = h.group.position;
          const nx = pos.x + vx * speed * dt;
          const nz = pos.z + vz * speed * dt;
          if (this.posFree(nx, pos.z)) pos.x = nx;
          else if (this.checkEdgeJump(nx, pos.z)) return;
          if (this.posFree(pos.x, nz)) pos.z = nz;
          else if (this.checkEdgeJump(pos.x, nz)) return;
          this.faceHeroWorld(vx, vz);
          moved = true;

          // 野外遇敌计步
          const [tx, ty] = FS.World.tileCenter(pos.x, pos.z, this.world);
          if (tx >= 0 && ty >= 0 && tx < this.world.w && ty < this.world.h && this.world.enc[ty * this.world.w + tx] && this.mapData.enc && this.mapData.enc.length) {
            this.encGauge += Math.hypot(vx * speed * dt, vz * speed * dt);
            if (this.encGauge > this.nextEncDist && this.battleCooldown <= 0 && performance.now() > this.noEncUntil) {
              this.encGauge = 0;
              this.nextEncDist = FS.rand(7, 15);
              this.triggerEncounter(false);
            }
          }
        }
      }
      FS.updateCharFacing(h, this.camera.position);
      h.animate(dt, moved);
      if (moved) this.recordHeroPath();
      this.updatePartyFollowers(dt);

      // 玩家交互提示
      if (!busy) this.updateInteractTip();
      else $('interact-tip').classList.add('hidden');

      // 传送点检测（必须玩家主动推方向移动时才触发；站着不动绝不自动传送；墙体门洞要求朝门推方向，防平行路过误触）
      if (!busy && (ax || ay) && this.warpCooldown <= 0) {
        const px = h.group.position.x, pz = h.group.position.z;
        for (const wr of this.warps) {
          const srcBlocked = this.world && !FS.World.isWalkable(this.world, wr.x, wr.z, 0.05);
          const dx = wr.x - px, dz = wr.z - pz;
          const dist = Math.hypot(dx, dz);
          if (srcBlocked) {
            const dot = dist > 1e-4 ? (dx * moveVx + dz * moveVz) / dist : 1;
            if (dist < 0.85 && (dist < 0.35 || dot > 0.35)) {
              this.triggerWarp(wr.w);
              break;
            }
          } else {
            const rad = wr.w.type === 2 ? 0.82 : 0.55;
            if (dist < rad) {
              this.triggerWarp(wr.w);
              break;
            }
          }
        }
      }
    },

    checkEdgeJump(nx, nz) {
      const w = this.world;
      const outside = nx < w.ox + 0.3 || nz < w.oz + 0.3 || nx > -w.ox - 0.3 || nz > -w.oz - 0.3;
      if (outside && this.mapMeta && this.mapMeta.jump && this.mapMeta.jump[0]) {
        const j = this.mapMeta.jump;
        this.loadMap(j[0], j[1], j[2], 5, {});
        return true;
      }
      return false;
    },

    triggerWarp(w) {
      if (this.warpCooldown > 0 || this.state !== 'field') return;
      for (const gd of (this.storyWarpGuards || [])) {
        if (!gd || (gd.tx != null && (+w.x !== +gd.tx || +w.y !== +gd.ty))) continue;
        if (gd.test) {
          const msg = gd.test(this, w);
          if (msg) { this.ui.toast(msg, 3600); if (gd.onBlock) { try { gd.onBlock(this, w); } catch (e) {} } return; }
        }
      }
      this.warpCooldown = 2.5;
      FS.Audio.sfx('warp');
      this.ui.toast('前往 ' + (D.maps[String(w.to)] ? D.maps[String(w.to)].desc : w.note || '下一地图'), 2400);
      this.loadMap(w.to, w.tx, w.ty, w.dir || 5, { avoidWarp: true }).then(() => {
        if (this.state === 'field') this.warpCooldown = 2.2;
      }).catch(() => {});
    },

    triggerEncounter(manual) {
      if (this.state !== 'field' || this.battle.active || this._inkBusy) return;
      if (!manual && this.battleCooldown > 0) return;
      this.ui.closeAllMenus();
      if (this.ui.toggleHudFold) this.ui.toggleHudFold(false);
      const groups = (this.mapData && this.mapData.enc && this.mapData.enc.length) ? this.mapData.enc : [[1, 2, 3], [1, 2], [2, 3]];
      // 挑选与当前实力较接近的一组
      const p = this.player;
      const viable = groups.filter(g => {
        const maxHp = Math.max(...g.map(id => (D.monsters[String(id)] || { hp: 10 }).hp));
        return maxHp <= Math.max(26, p.maxHp * 1.5);
      });
      const pool = viable.length ? viable : groups.slice(0, 1);
      const grp = FS.pick(pool).slice();
      // 随机 1~3 只（从组里抽）
      const count = FS.randInt(1, Math.min(3, Math.max(1, grp.length + 1)));
      const chosen = [];
      for (let i = 0; i < count; i++) chosen.push(FS.pick(grp));

      // 0.35s 径向水墨切屏转场：150ms 水墨最浓时切入战斗布阵，350ms 完成散墨淡入
      const ink = $('ink-wipe');
      this._inkBusy = true;
      const finishInk = () => { this._inkBusy = false; if (ink) ink.style.opacity = ''; };
      if (ink && ink.animate) {
        ink.style.opacity = '0';
        const anim = ink.animate([
          { opacity: 0, transform: 'scale(0.32)', filter: 'blur(8px)' },
          { opacity: 1, transform: 'scale(1)', filter: 'blur(0px)', offset: 0.42 },
          { opacity: 1, transform: 'scale(1.05)', filter: 'blur(0px)', offset: 0.56 },
          { opacity: 0, transform: 'scale(1.55)', filter: 'blur(12px)' }
        ], { duration: 350, easing: 'ease-in-out' });
        setTimeout(() => { if (this.state === 'field') this.battle.start(chosen); }, 150);
        anim.onfinish = finishInk;
        anim.oncancel = finishInk;
      } else {
        setTimeout(() => { if (this.state === 'field') this.battle.start(chosen); }, 160);
        setTimeout(finishInk, 350);
      }
    },

    // ---------------- 交互 ----------------
    findInteractable() {
      if (!this.heroActor || !this.world) return null;
      const px = this.heroActor.group.position.x, pz = this.heroActor.group.position.z;
      let best = null, bestD = 1.6;
      for (const n of this.npcs) {
        if (n.storyHidden || !n.actor.group.visible) continue;
        const d = Math.hypot(px - n.actor.group.position.x, pz - n.actor.group.position.z);
        if (d < bestD) { bestD = d; best = { kind: 'npc', obj: n, label: `与 ${n.name} 交谈` }; }
      }
      for (const c of this.chests) {
        if (c.obj.opened) continue;
        const d = Math.hypot(px - c.x, pz - c.z);
        if (d < bestD + 0.25) { bestD = d; best = { kind: 'chest', obj: c, label: '开启宝箱' }; }
      }
      for (const h of this.hiddens) {
        if (h.obj.taken) continue;
        const d = Math.hypot(px - h.x, pz - h.z);
        if (d < 1.2 && d < bestD) { bestD = d; best = { kind: 'hidden', obj: h, label: '查看发光处' }; }
      }
      for (const pr of this.props) {
        if (pr.m.type !== 4) continue; // 恢复瓦罐
        const d = Math.hypot(px - pr.x, pz - pr.z);
        if (d < 1.5 && d < bestD) { bestD = d; best = { kind: 'pot', obj: pr, label: '使用恢复瓦罐（全队回满气血/MP）' }; }
      }
      for (const s of (this.storyInteractables || [])) {
        if (s.enabled && !s.enabled()) continue;
        const d = Math.hypot(px - s.x, pz - s.z);
        if (d < 2.2 && (!best || d < bestD)) { bestD = d; best = { kind: 'storyObj', obj: s, label: s.label || '剧情调查' }; }
      }
      return best;
    },

    updateInteractTip() {
      const it = this.findInteractable();
      const el = $('interact-tip');
      if (it) { el.textContent = `[空格 / E] ${it.label}`; el.classList.remove('hidden'); }
      else el.classList.add('hidden');
    },

    interact() {
      if (this.state !== 'field') return;
      const it = this.findInteractable();
      if (!it) return;
      if (it.kind === 'npc') this.talkToNpc(it.obj);
      else if (it.kind === 'storyObj') { try { it.obj.onInteract(); } catch (e) { console.error(e); } }
      else if (it.kind === 'chest') this.openChest(it.obj);
      else if (it.kind === 'hidden') this.takeHidden(it.obj);
      else if (it.kind === 'pot') {
        for (const m of (this.party || [this.player])) {
          m.hp = m.maxHp; m.mp = m.maxMp; m.poison = 0; m.poisoned = false; m.qi = 10;
        }
        const potKey = `pot_used_${this.mapId}_${it.obj.m.x}_${it.obj.m.y}`;
        this.flags[potKey] = 1;
        this.updateHUD();
        FS.Audio.sfx('heal');
        if (this.heroActor) FS.UI.spawnBurst(this.scene, this.heroActor.group.position.clone().add(new THREE.Vector3(0, 0.5, 0)), 0x8affc0);
        this.ui.toast('恢复瓦罐涌出灵泉：全队 HP/MP/战气全满、毒素尽除！');
        this.saveNow();
      }
    },

    talkToNpc(n) {
      // 面向 NPC，NPC 也转身面向玩家
      const hp = this.heroActor.group.position, np = n.actor.group.position;
      this.faceHeroWorld(np.x - hp.x, np.z - hp.z);
      n.actor.userData.worldYaw = Math.atan2(hp.x - np.x, hp.z - np.z);
      FS.updateCharFacing(n.actor, this.camera.position);
      n.talked = true;
      this.player.qs = this.player.qs || { bought: 0, wins: 0 };
      if (n.name === '殷氏' || n.name === '李靖') this.player.qs.metParent = 1;
      if (/仆人|管家/.test(n.name || '')) this.player.qs.servantTalk = 1;
      const storyId = this.flags['npc_story_' + this.mapId + '_' + n.baseX + '_' + n.baseY] ? (n.altStory || n.story) : n.story;
      const flagKey = 'npc_story_' + this.mapId + '_' + n.baseX + '_' + n.baseY;
      const self = this;
      if (window.FS.StoryEvents && FS.StoryEvents.hasExclusiveTalkEvent && FS.StoryEvents.hasExclusiveTalkEvent(this.mapId, n, { game: this })) {
        Promise.resolve(FS.StoryEvents.onTalk(this.mapId, n.eventKey || n.name, { game: this, npc: n })).then(() => {
          self.flags[flagKey] = 1; self.updateHUD(); self.saveNow();
        }).catch(err => { console.error('exclusive story talk error', err); });
        return;
      }
      const after = function () {
        self.flags[flagKey] = 1;
        const mname = self.mapMeta ? self.mapMeta.name : '';
        const desc = self.mapMeta ? self.mapMeta.desc : '';
        // 商店老板
        if (/老板|掌柜|商人/.test(n.name) || /武器店|防具店|百货店/.test(mname)) {
          const mapIdStr = String(self.mapId);
          let stock = (D.shopsByMap[mapIdStr] || []).filter(id => D.items[String(id)] && D.items[String(id)].price > 0);
          if (/武器/.test(mname + desc)) stock = stock.filter(id => D.items[String(id)].type === 2);
          else if (/防具/.test(mname + desc)) stock = stock.filter(id => D.items[String(id)].type === 3);
          else if (/百货/.test(mname + desc)) stock = stock.filter(id => D.items[String(id)].type === 0);
          if (stock.length) {
            self.ui.openShop(self, stock, mname || '商铺');
            return;
          }
        }
        if (/客栈/.test(mname + desc)) {
          self.ui.openMenu({
            title: '客栈 · 歇息', items: [
              { label: '住店一晚（10 两，全队回满气血/MP并解毒）', value: 'rest', desc: '旅途劳顿一扫而空，所有伙伴气血、法力、战气全满且异常尽除' },
              { label: '暂不休息', value: 'no' }
            ]
          }).then(v => {
            if (v === 'rest') {
              if (self.player.money < 10) self.ui.toast('银两不足十两！');
              else {
                self.player.money -= 10;
                for (const m of (self.party || [self.player])) {
                  m.hp = m.maxHp; m.mp = m.maxMp; m.qi = 10; m.poison = 0; m.poisoned = false;
                }
                self.updateHUD(); FS.Audio.sfx('heal'); self.ui.toast('一觉到天亮，全队气血与法力充沛、毒素尽除！');
                self.saveNow();
              }
            }
          });
        }
      };
      this.ui.showStory(storyId, { name: n.name }).then(done => {
        if (done) {
          after();
          if (window.FS.StoryEvents && FS.StoryEvents.onTalk) FS.StoryEvents.onTalk(self.mapId, n.eventKey || n.name, { game: self, npc: n });
        }
      });
    },

    openChest(c) {
      c.obj.open();
      const k = c.key;
      this.flags[k] = 1;
      const it = D.items[String(c.b.obj)];
      this.addItem(c.b.obj, c.b.num || 1);
      if (c.b.obj) this.flags['got_item_' + c.b.obj] = 1;
      if (c.b.obj === 108 || (it && it.name === '定海珠')) { this.flags.got_dinghaizhu = 1; this.flags.got_item_108 = 1; }
      FS.Audio.sfx('item');
      FS.UI.spawnBurst(this.scene, new THREE.Vector3(c.x, 0.4, c.z), 0xffd86b);
      this.ui.toast(`宝箱开启：获得 ${it ? it.name : '宝物'} ×${c.b.num || 1}`, 3600);
      if (it && it.desc) this.ui.toast(it.desc.slice(0, 34) + '…', 4800);
      this.saveNow();
    },

    takeHidden(h) {
      h.obj.taken = true;
      this.flags[h.key] = 1;
      h.obj.group.visible = false;
      const it = D.items[String(h.b.obj)];
      this.addItem(h.b.obj, h.b.num || 1);
      if (h.b.obj) this.flags['got_item_' + h.b.obj] = 1;
      FS.Audio.sfx('item');
      this.ui.toast(`在暗处找到了 ${it ? it.name : '宝物'} ×${h.b.num || 1}`, 3600);
      if (window.FS.Quest && FS.Quest.checkHiddenRewards) FS.Quest.checkHiddenRewards(this);
      this.saveNow();
    },

    // ---------------- 镜头 ----------------
    updateCamera(dt, t) {
      const post = this.post;
      if (this.state === 'title') {
        // 标题缓慢环绕村庄
        const yaw = t * 0.07;
        const target = new THREE.Vector3(0, 0.8, 0);
        this.camera.position.set(Math.sin(yaw) * 32, 19.5, Math.cos(yaw) * 32);
        this.camera.lookAt(target);
        post.params.focusY = 0.52; post.params.dofAmount = this.isMobile ? 0 : 0.42;
        return;
      }
      if (this.battle && this.battle.active && this.battle.heroBase) {
        const b = this.battle;
        b.update(dt);
        // 相机固定在主角背后略向 cr 偏移，注视点略靠近主角并降低高度，使哪吒立牌落在底部战斗栏上方不被遮挡
        const c = (b.allyBaseCenter ? b.allyBaseCenter.clone() : b.heroBase.clone()).addScaledVector(b.cf, 1.55);
        c.y = 0.46;
        const portraitK = this.camera.aspect < 1 ? Math.min(2.0, Math.pow(1 / this.camera.aspect, 0.7)) : 1;
        const dist = 14.6 * portraitK; // 适度拉远，保证大型 Boss 立牌与多人小队同框不顶边
        const pitch = 0.64;
        const sideOff = 0.24 + Math.sin(t * 0.22) * 0.04;
        const horiz = dist * Math.cos(pitch);
        const desired = new THREE.Vector3(
          c.x + (-b.cf.x + b.cr.x * sideOff) * horiz,
          c.y + Math.sin(pitch) * dist,
          c.z + (-b.cf.z + b.cr.z * sideOff) * horiz
        );
        this.camera.position.lerp(desired, 1 - Math.exp(-4.5 * dt));
        this.camTarget.lerp(c, 1 - Math.exp(-6 * dt));
        this.camera.lookAt(this.camTarget);
        post.params.focusY = FS.damp(post.params.focusY, 0.62, 5, dt);
        post.params.focusWidth = FS.damp(post.params.focusWidth, 0.32, 5, dt);
        const targetDofB = (FS.userDofAmount != null) ? FS.userDofAmount : (this.isMobile ? 0 : 0.4);
        post.params.dofAmount = FS.damp(post.params.dofAmount, targetDofB, 5, dt);
      } else if (this.heroActor) {
        const hp = this.heroActor.group.position;
        const desT = new THREE.Vector3(hp.x, hp.y + 0.9, hp.z);
        this.camTarget.lerp(desT, this.camInit ? (1 - Math.exp(-7 * dt)) : 1);
        const cp = Math.cos(this.camPitch), sp = Math.sin(this.camPitch);
        const portraitK = this.camera.aspect < 1 ? Math.min(2.0, Math.pow(1 / this.camera.aspect, 0.7)) : 1;
        const effDist = this.camDist * portraitK;
        const off = new THREE.Vector3(
          Math.sin(this.camYaw) * cp * effDist,
          sp * effDist,
          Math.cos(this.camYaw) * cp * effDist
        );
        // Q/R 旋转在 loop 顶部处理
        const desired = this.camTarget.clone().add(off);
        this.camera.position.lerp(desired, this.camInit ? (1 - Math.exp(-8 * dt)) : 1);
        this.camInit = true;
        // 主角屏幕位置驱动景深焦点
        const proj = hp.clone().add(new THREE.Vector3(0, 0.7, 0)).project(this.camera);
        const sy = -proj.y * 0.5 + 0.5;
        post.params.focusY = FS.damp(post.params.focusY, sy, 5, dt);
        post.params.focusWidth = FS.damp(post.params.focusWidth, FS.focusWBase || 0.21, 5, dt);
      }

      // 震屏（探索与战斗均生效）
      const shake = post.params.shake || 0;
      if (shake > 0) {
        this.camera.position.x += (Math.random() - 0.5) * shake;
        this.camera.position.y += (Math.random() - 0.5) * shake * 0.65;
        this.camera.position.z += (Math.random() - 0.5) * shake;
      }
      this.camera.lookAt(this.camTarget);

      // 衰减闪光与震动
      post.params.shake = Math.max(0, (post.params.shake || 0) - dt * 2.4);
      post.params.flash = Math.max(0, (post.params.flash || 0) - dt * 3.2);
      if (!this.battle || !this.battle.active) {
        const targetDofF = (FS.userDofAmount != null) ? FS.userDofAmount : (this.isMobile ? 0 : 0.4);
        post.params.dofAmount = FS.damp(post.params.dofAmount, targetDofF, 2, dt);
      }
    },

    // ---------------- 主循环 ----------------
    loop(now) {
      this.loopHandle = requestAnimationFrame(t => this.loop(t));
      let dt = (now - this.lastT) / 1000;
      this.lastT = now;
      if (dt > 0.08) dt = 0.08;
      const t = now / 1000;

      // Q/R 旋转视角
      if (this.state === 'field' && !this.ui.isBlocking()) {
        if (FS.Input.down.rotL) this.camYaw += dt * 1.5;
        if (FS.Input.down.rotR) this.camYaw -= dt * 1.5;
      }

      if (this.world && this.state !== 'loading') {
        this.world.update(t, dt, this.camera.position);
        this.updateField(dt);
      }
      if (this.heroActor) {
        this.heroLight.position.set(this.heroActor.group.position.x, 1.6, this.heroActor.group.position.z);
        this.heroActor.faceCamera(this.camera.position);
        if (this.state === 'battle') {
          if (!this.heroActor.isVoxel) {
            const a = this.heroActor;
            a.mesh.rotation.y = Math.atan2(this.camera.position.x - a.group.position.x, this.camera.position.z - a.group.position.z);
          }
        }
      }
      for (const n of this.npcs) {
        this.updateNpc(n, dt);
        n.actor.faceCamera(this.camera.position);
        n.actor.flash(dt);
      }
      for (const c of this.chests) c.obj.update(dt);
      for (const h of this.hiddens) h.obj.update(t);
      for (const pr of this.props) pr.actor.faceCamera(this.camera.position);

      this.updateCamera(dt, t);
      const battleVis = !!(this.battle && this.battle.active);
      if (this.world && this.world.treeMesh) this.world.treeMesh.visible = !battleVis;
      for (const n of (this.npcs || [])) {
        if (n.actor && n.actor.group) n.actor.group.visible = !battleVis && !n.storyHidden;
      }
      const mw = document.getElementById('menu-win');
      if (mw) mw.classList.toggle('battle-dock', !!(this.battle && this.battle.active));
      this.ui.updateFX(dt);
      if (FS.Quest) FS.Quest.update(this, dt);

      this.post.render(this.scene, this.camera, t, dt);

      // 小地图 10Hz
      this._mmT = (this._mmT || 0) + dt;
      if (this._mmT > 0.1) {
        this._mmT = 0;
        if (this.state === 'field') this.ui.drawMinimap(this);
        const hudEl = $('hud');
        if (hudEl) {
          const inBattle = this.state === 'battle' || !!(this.battle && this.battle.active);
          hudEl.classList.toggle('battle-mode', inBattle);
          if (inBattle && this.ui.hudFoldOpen) this.ui.toggleHudFold(false);
        }
      }

      // FPS 与自适应画质
      this.fpsFrames++; this.fpsTime += dt;
      if (this.fpsTime >= 0.6) {
        const fps = Math.round(this.fpsFrames / this.fpsTime);
        $('fps-label').textContent = fps + ' FPS';
        if (this.state === 'field') {
          if (fps < 38 && this.quality !== 'low') {
            this.lowFpsStreak++;
            if (this.lowFpsStreak >= 5) {
              this.quality = this.quality === 'high' ? 'mid' : 'low';
              this.applyQuality();
              this.lowFpsStreak = 0;
            }
          } else this.lowFpsStreak = 0;
        }
        this.fpsFrames = 0; this.fpsTime = 0;
      }
      FS.Input.clearPressed();
    },

    updateNpc(n, dt) {
      const actor = n.actor;
      FS.updateCharFacing(actor, this.camera.position);
      if (this.state !== 'field' || n.data.move === 0 || this.ui.dlg) { actor.animate(dt, false); return; }
      const w = this.world;
      n.moveT -= dt;
      const pos = actor.group.position;
      if (!n.moving && n.moveT <= 0) {
        // 在巡逻范围内挑一个相邻格
        const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
        const [dx, dz] = FS.pick(dirs);
        const tx = Math.floor(pos.x + dx - w.ox), ty = Math.floor(pos.z + dz - w.oz);
        const inRange = tx >= n.minx - 2 && tx <= n.maxx + 2 && ty >= n.miny - 2 && ty <= n.maxy + 2;
        if (inRange && tx >= 0 && ty >= 0 && tx < w.w && ty < w.h && w.walk[ty * w.w + tx]) {
          n.moving = true; n.mvDx = dx; n.mvDz = dz; n.mvTime = 0.42;
          actor.userData.worldYaw = Math.atan2(dx, dz);
        } else {
          n.moveT = FS.rand(2, 5);
        }
      }
      if (n.moving) {
        n.mvTime -= dt;
        const px = pos.x + n.mvDx * dt * 1.7, pz = pos.z + n.mvDz * dt * 1.7;
        if (FS.World.isWalkable(w, px, pz, 0.24)) { pos.x = px; pos.z = pz; }
        else n.mvTime = 0;
        if (n.mvTime <= 0) { n.moving = false; n.moveT = FS.rand(2, 5); }
      }
      actor.animate(dt, n.moving);
    }
  };

  window.Game = Game;
  window.addEventListener('DOMContentLoaded', () => {
    Game.init().catch(err => {
      console.error(err);
      if (window.FS_REPORT_LOAD_FAIL) window.FS_REPORT_LOAD_FAIL('加载失败：' + ((err && err.message) || '初始化异常'));
      else if ($('load-text')) $('load-text').textContent = '加载失败，请刷新页面或更换浏览器重试';
    });
  });
})();
