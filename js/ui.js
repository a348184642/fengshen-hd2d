/* HUD、对话、菜单、商店、小地图、飘字特效（对象池） */
(function () {
  'use strict';
  const FS = window.FS;
  const D = FS.DATA;
  const $ = id => document.getElementById(id);

  const UI = FS.UI = {
    game: null,
    menu: null, // {opts, items, sel, resolve, keyHandler}
    dlg: null,  // {queue, idx, typing, fullText, shown, resolve, onNode, timer, opts}
    toastTimers: [],

    init(game) {
      this.game = game;
      this.mmStatic = document.createElement('canvas');
      this.fxPool = [];
      const layer = $('fx-layer');
      for (let i = 0; i < 32; i++) {
        const el = document.createElement('div');
        el.className = 'dmg-num';
        el.style.display = 'none';
        layer.appendChild(el);
        this.fxPool.push({ el, active: false, t: 0, life: 1, wx: 0, wy: 0, wz: 0 });
      }
      $('dialog').addEventListener('click', () => this.advanceDialog());

      // 第二阶段：2D 发光粒子画布 + 折叠菜单与头像初始化
      this.p2 = [];
      this.rings2d = [];
      this.bolts2d = [];
      this.beams2d = [];
      this.fxSpeed = 1;
      this.hudFoldOpen = false;
      const fxCv = document.createElement('canvas');
      fxCv.id = 'battle-fx-2d';
      $('fx-layer').appendChild(fxCv);
      this.fx2d = fxCv;

      const bindClick = (id, fn) => { const el = $(id); if (el) el.addEventListener('click', e => { e.stopPropagation(); fn(); }); };
      bindClick('btn-bag-menu', () => { if (game.state === 'field') { this.toggleHudFold(false); this.openFieldMenu(game, 'main'); } });
      bindClick('btn-fold-quest', () => {
        if (game.state !== 'field') return;
        this.toggleHudFold(false);
        const qi = window.FS.Quest && FS.Quest.curInfo;
        if (qi && qi.action) qi.action();
        else this.toast(qi && qi.desc ? qi.desc : '当前没有可执行的引导目标', 2600);
      });
      bindClick('main-objective', () => {
        if (game.state !== 'field') return;
        const qi = window.FS.Quest && FS.Quest.curInfo;
        if (qi && qi.action) qi.action();
        else this.toast(qi && qi.desc ? qi.desc : '', 2600);
      });
      document.addEventListener('pointerdown', e => {
        if (!this.hudFoldOpen) return;
        const t = e.target;
        if (t && t.closest && (t.closest('#hud-fold-panel') || t.closest('#btn-menu'))) return;
        this.toggleHudFold(false);
      });
      this.drawPortrait();

      // 全局按键：菜单与对话框优先
      InputHook(game);
    },

    isBlocking() {
      return !!this.menu || !!this.dlg;
    },

    // ---------------- 小工具 ----------------
    toast(text, ms) {
      const box = $('toast');
      if (box.children.length > 4) box.removeChild(box.firstChild);
      const el = document.createElement('div');
      el.className = 'toast-item';
      el.textContent = text;
      box.appendChild(el);
      setTimeout(() => { el.style.opacity = '0'; el.style.transform = 'translateY(-10px)'; setTimeout(() => el.remove(), 400); }, ms || 2600);
    },

    bannerText(text, ms) {
      if ($('battle-ui') && $('battle-ui').classList.contains('hidden')) { this.toast(String(text || '').replace(/\s+/g, ' '), ms || 2400); return; }
      const el = $('battle-banner');
      el.textContent = text;
      el.classList.add('show');
      clearTimeout(this._bannerTimer);
      this._bannerTimer = setTimeout(() => el.classList.remove('show'), ms || 1600);
    },

    // ---------------- 第二阶段：折叠菜单、头像与主线目标行 ----------------
    toggleHudFold(force) {
      const panel = $('hud-fold-panel');
      if (!panel) return false;
      let open = force !== undefined ? !!force : !this.hudFoldOpen;
      if (open && this.game && this.game.state !== 'field') open = false;
      this.hudFoldOpen = open;
      panel.classList.toggle('hidden', !open);
      const rc = $('right-col');
      if (rc) rc.classList.toggle('fold-open', open);
      const btn = $('btn-menu');
      if (btn) { btn.classList.toggle('open', open); btn.setAttribute('aria-expanded', open ? 'true' : 'false'); }
      if (force === undefined && FS.Audio) FS.Audio.sfx('cursor');
      return open;
    },

    drawPortrait() {
      const c = $('hud-portrait');
      if (!c || this._portraitDrawn) return;
      const paint = img => {
        if (!img || !img.width) return;
        const g = c.getContext('2d');
        g.imageSmoothingEnabled = false;
        g.clearRect(0, 0, c.width, c.height);
        const sh = img.height * 0.62;
        g.drawImage(img, 0, 0, img.width, sh, 0, 0, c.width, c.height);
        this._portraitDrawn = true;
      };
      try { FS.Assets.image('assets/role/hero_down_01.png').then(paint).catch(() => {}); } catch (e) {}
    },

    _syncQuestPosition() {
      const qp = document.getElementById('quest-panel'), sc = document.getElementById('status-card');
      if (!qp || !sc) return;
      const hudEl = document.getElementById('hud');
      const hudTop = (hudEl ? hudEl.getBoundingClientRect().top : 0) || 0;
      let topPx = Math.max(48, Math.round(sc.getBoundingClientRect().bottom - hudTop + 6));
      // 触屏小屏收起态：若下方有方向盘，保证任务条收在状态卡与方向盘之间的空隙内
      if (window.innerWidth <= 900 || (window.matchMedia && window.matchMedia('(pointer: coarse)').matches)) {
        if (qp.classList.contains('collapsed')) {
          const dp = document.querySelector('.dpad');
          const head = qp.querySelector('.q-head');
          const headH = (head ? head.getBoundingClientRect().height : 28) || 28;
          if (dp) {
            const dpTopRel = dp.getBoundingClientRect().top - hudTop;
            const fitted = Math.floor(dpTopRel - headH - 4);
            if (fitted >= Math.round(sc.getBoundingClientRect().bottom - hudTop) + 2) topPx = Math.min(topPx, fitted);
          }
        }
      }
      if (qp.style.top !== topPx + 'px') qp.style.top = topPx + 'px';
      const body = qp.querySelector('.q-body:not(.hidden)');
      if (body) {
        const maxH = Math.max(110, Math.floor((window.innerHeight || 720) - topPx - 14));
        body.style.maxHeight = maxH + 'px'; body.style.overflowY = 'auto';
      }
    },

    _buildMemberBadges(m, unit, g, inBattle) {
      const out = [];
      if (m.hp <= 0) out.push('<span class="st-badge st-ko">力竭</span>');
      if (m.poison || m.poisoned) out.push('<span class="st-badge st-poison">毒</span>');
      if (inBattle && unit) {
        if (unit.atkBuff && unit.atkBuff.rounds > 0) out.push(`<span class="st-badge st-atk">攻×${unit.atkBuff.mult || 2} (${unit.atkBuff.rounds})</span>`);
        if (unit.defBuff && unit.defBuff.rounds > 0) out.push(`<span class="st-badge st-def">防×${unit.defBuff.mult || 2} (${unit.defBuff.rounds})</span>`);
        if (unit.guarding) out.push('<span class="st-badge st-guard">守</span>');
      }
      if (inBattle && g.battle && g.battle.bossConfig && g.battle.bossConfig.lockMagic) {
        out.push('<span class="st-badge st-lock">封法</span>');
      }
      if (g.flags && g.flags.ch3_blessing) out.push('<span class="st-badge st-bless">仙佑</span>');
      return out.join('');
    },

    renderPartyStatus(g) {
      const box = $('party-extra-list');
      if (!box) return;
      this._syncQuestPosition();
      let list, inBattle = !!(g.battle && g.battle.active);
      if (inBattle && g.battle.allies && g.battle.allies.length) {
        list = g.battle.allies.map(u => ({ m: u.m, u, active: g.battle.activeUnit === u }));
      } else {
        list = (g.party && g.party.length ? g.party : [g.player]).map(m => ({ m, u: null, active: false }));
      }

      const badge = $('hud-turn-badge');
      if (badge) {
        const au = inBattle && g.battle.activeUnit ? g.battle.activeUnit.m : null;
        badge.style.display = au ? '' : 'none';
        if (au) badge.textContent = au.name + '回合';
      }

      // 队长（哪吒）状态徽章与当前行动高亮
      const lead = list[0];
      const topRow = document.querySelector('#status-card .status-top-row');
      if (topRow) topRow.classList.toggle('active-turn', !!(inBattle && lead && lead.active));
      const mainBadgesEl = $('hud-main-badges');
      if (mainBadgesEl && lead) {
        const mHtml = this._buildMemberBadges(lead.m, lead.u, g, inBattle);
        if (mainBadgesEl.innerHTML !== mHtml) mainBadgesEl.innerHTML = mHtml;
      }

      const extra = list.slice(1);
      const sig = extra.map(({ m, u, active }) => {
        const ab = (u && u.atkBuff && u.atkBuff.rounds) || 0;
        const db = (u && u.defBuff && u.defBuff.rounds) || 0;
        const gd = (u && u.guarding) ? 1 : 0;
        const lk = (inBattle && g.battle && g.battle.bossConfig && g.battle.bossConfig.lockMagic) ? 1 : 0;
        const bl = (g.flags && g.flags.ch3_blessing) ? 1 : 0;
        return `${m.id}:${m.hp}/${m.maxHp}:${m.mp}/${m.maxMp}:${m.poison || 0}:${ab}:${db}:${gd}:${lk}:${bl}:${active}`;
      }).join('|');
      if (sig === this._partyRowSig) return;
      this._partyRowSig = sig;
      box.innerHTML = extra.map(({ m, u, active }) => {
        const hpP = FS.clamp(m.hp / Math.max(1, m.maxHp) * 100, 0, 100);
        const mpP = FS.clamp((m.mp || 0) / Math.max(1, m.maxMp || 1) * 100, 0, 100);
        const badgesHtml = this._buildMemberBadges(m, u, g, inBattle);
        return `<div class="p-row${active ? ' active-turn' : ''}" data-member-id="${m.id}">
          <div class="p-row-head"><span class="p-name">${m.name}</span><span class="p-nums">HP ${m.hp}/${m.maxHp} · MP ${m.mp || 0}/${m.maxMp || 0}</span></div>
          <div class="p-mini-bars"><div class="p-hp"><i style="width:${hpP}%"></i></div><div class="p-mp"><i style="width:${mpP}%"></i></div></div>
          ${badgesHtml ? `<div class="status-badges">${badgesHtml}</div>` : ''}
        </div>`;
      }).join('');
      const card = $('status-card');
      if (card) card.classList.toggle('in-party-battle', inBattle);
    },

    updateObjectiveLine(stage, info, visitedCount) {
      const el = $('main-objective');
      if (!el) return;
      const texts = [
        '探访陈塘关，查明东海异动',
        '开启宅内宝箱，备好行装',
        '离开家门，外出闯荡',
        '前往店铺，添置神兵利甲',
        '击败妖魔，初显身手',
        (info && info.stepLabel === '循环') ? '降妖除魔，积累赏金' : '云游四海，探秘山河'
      ];
      const txt = (info && info.objectiveShort) ? info.objectiveShort : (info && info.title ? info.title : (texts[Math.max(0, Math.min(5, stage | 0))] || texts[0]));
      if (el.textContent !== txt) el.textContent = txt;
      if (info) el.title = (info.desc || txt) + '\n（点击执行当前引导：自动寻路 / 前往目标）';
      const fe = $('fold-explore-info');
      if (fe && visitedCount != null) {
        const et = '已探索 ' + visitedCount + '/259';
        if (fe.textContent !== et) fe.textContent = et;
      }
    },

    mapTitleCard(name, desc) {
      const el = $('map-banner');
      $('map-banner-title').textContent = name || '';
      $('map-banner-desc').textContent = desc || '';
      const seal = $('map-banner-seal');
      if (seal) {
        const sname = (name || '封神').replace(/\s+/g, '');
        seal.textContent = sname.slice(0, 2) || '封神';
        seal.style.animation = 'none'; void seal.offsetWidth; seal.style.animation = '';
      }
      el.classList.remove('hidden');
      el.style.animation = 'none';
      void el.offsetWidth;
      el.style.animation = '';
      clearTimeout(this._mapBannerT);
      this._mapBannerT = setTimeout(() => el.classList.add('hidden'), 4200);
    },

    popDamage(worldPos, text, cls) {
      let slot = this.fxPool.find(s => !s.active);
      if (!slot) slot = this.fxPool[0];
      slot.active = true; slot.t = 0;
      const baseLife = (cls && cls.indexOf('info') >= 0) ? 1.0 : 0.82;
      slot.life = baseLife / (this.fxSpeed || 1);
      slot.wx = worldPos.x + FS.rand(-0.22, 0.22);
      slot.wy = (worldPos.y || 0) + 1.15;
      slot.wz = worldPos.z + FS.rand(-0.12, 0.12);
      slot.el.className = 'dmg-num ' + (cls || '');
      slot.el.textContent = text;
      slot.el.style.display = 'block';
    },

    spawnBurst(scene, pos, colorHex) {
      const n = 26;
      const posArr = new Float32Array(n * 3);
      const vel = [];
      for (let i = 0; i < n; i++) {
        posArr[i * 3] = pos.x; posArr[i * 3 + 1] = pos.y; posArr[i * 3 + 2] = pos.z;
        const a = Math.random() * Math.PI * 2, sp = FS.rand(1.5, 4.5);
        vel.push([Math.cos(a) * sp, FS.rand(1.5, 5), Math.sin(a) * sp]);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
      const m = new THREE.PointsMaterial({ size: 0.22, map: FS.Assets.glowTexture(), color: colorHex || 0xffd27a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
      const pts = new THREE.Points(g, m);
      scene.add(pts);
      let t = 0;
      const tick = () => {
        const dt = 0.03;
        t += dt;
        for (let i = 0; i < n; i++) {
          vel[i][1] -= 12 * dt;
          posArr[i * 3] += vel[i][0] * dt;
          posArr[i * 3 + 1] = Math.max(0.05, posArr[i * 3 + 1] + vel[i][1] * dt);
          posArr[i * 3 + 2] += vel[i][2] * dt;
        }
        g.attributes.position.needsUpdate = true;
        m.opacity = Math.max(0, 1 - t * 1.6);
        if (t < 0.65) requestAnimationFrame(tick);
        else { scene.remove(pts); g.dispose(); m.dispose(); }
      };
      tick();
    },

    // 2D 发光粒子与法宝光环（乾坤圈金环 / 混天绫红蓝流光）
    spawnSkillParticles2D(worldPos, kind, countOverride) {
      const palettes = {
        qianKun:     ['#fff6c8', '#ffd24a', '#ff9d2e', '#ffe680'],
        sweep:       ['#7fe0ff', '#ff5c42', '#ffd166', '#ff9478'],
        fire:        ['#fff2b2', '#ffaa2b', '#ff4f1f', '#ff2a18'],
        thunder:     ['#ffffff', '#b8ecff', '#5ec8ff', '#8f9bff'],
        poison:      ['#d6ff7a', '#70e842', '#9e4dff', '#3bb858'],
        holy:        ['#ffffff', '#fff0a6', '#e0b3ff', '#ffd24a'],
        water:       ['#e8fbff', '#7ee6ff', '#32a8f0', '#5c7cff'],
        heal:        ['#eafff2', '#7effb2', '#ffe885', '#42d68a'],
        buff:        ['#fff6c4', '#ffd052', '#78ccff', '#ffb838'],
        sleep:       ['#f0e6ff', '#b58cff', '#7c64e6', '#d8c8ff'],
        shieldBreak: ['#ffffff', '#8ff8ff', '#ffe98a', '#ff9a3c'],
        normal:      ['#ffffff', '#ffe28a', '#ffc24a']
      };
      const cols = palettes[kind] || palettes.normal;
      const n = countOverride || (kind === 'shieldBreak' ? 44 : kind === 'qianKun' ? 38 : kind === 'sweep' ? 32 : kind === 'normal' ? 14 : 26);
      const isUpward = (kind === 'fire' || kind === 'heal' || kind === 'buff' || kind === 'poison' || kind === 'sleep');
      for (let i = 0; i < n; i++) {
        const a = (Math.PI * 2 * i) / n + Math.random() * 0.35;
        const sp = FS.rand(kind === 'sleep' ? 28 : 60, kind === 'normal' ? 190 : (kind === 'shieldBreak' ? 380 : 310));
        const vx = isUpward ? FS.rand(-95, 95) : Math.cos(a) * sp;
        const vy = isUpward ? FS.rand(-240, -65) : Math.sin(a) * sp - 60;
        this.p2.push({
          wx: worldPos.x, wy: worldPos.y, wz: worldPos.z,
          ox: isUpward ? FS.rand(-34, 34) : 0, oy: isUpward ? FS.rand(-10, 26) : 0,
          vx, vy,
          size: (Math.random() < 0.5 ? 3 : 5) * (this.fxSpeed > 1 ? 1.1 : 1),
          color: cols[i % cols.length], age: 0,
          life: FS.rand(kind === 'sleep' ? 0.55 : 0.34, kind === 'sleep' ? 0.9 : 0.62),
          grav: isUpward ? (kind === 'fire' || kind === 'heal' ? -90 : 40) : 420
        });
      }
      if (!this.bolts2d) this.bolts2d = [];
      if (!this.beams2d) this.beams2d = [];

      if (kind === 'qianKun') {
        this.rings2d.push({ wx: worldPos.x, wy: worldPos.y, wz: worldPos.z, r0: 8, r1: 92, color: '#ffd24a', age: 0, life: 0.42, lw: 4 });
        this.rings2d.push({ wx: worldPos.x, wy: worldPos.y, wz: worldPos.z, r0: 4, r1: 60, color: '#fff4c2', age: 0, life: 0.32, lw: 2 });
      } else if (kind === 'sweep') {
        this.rings2d.push({ wx: worldPos.x, wy: worldPos.y, wz: worldPos.z, r0: 14, r1: 108, color: '#7fd8ff', age: 0, life: 0.38, lw: 3 });
      } else if (kind === 'fire') {
        this.beams2d.push({ wx: worldPos.x, wy: worldPos.y, wz: worldPos.z, w: 46, h: 210, color: '#ff6624', core: '#fff2b0', age: 0, life: 0.46 });
        this.rings2d.push({ wx: worldPos.x, wy: worldPos.y, wz: worldPos.z, r0: 10, r1: 112, color: '#ff6b2b', age: 0, life: 0.44, lw: 4.5 });
        this.rings2d.push({ wx: worldPos.x, wy: worldPos.y, wz: worldPos.z, r0: 6, r1: 72, color: '#ffd86b', age: 0, life: 0.34, lw: 2.5 });
      } else if (kind === 'thunder') {
        for (let b = 0; b < 3; b++) {
          const segs = [];
          let ox = FS.rand(-26, 26);
          for (let s = 0; s <= 7; s++) {
            const t = s / 7;
            segs.push({ x: ox * (1 - t) + (s === 7 ? 0 : FS.rand(-22, 22)), y: -270 * (1 - t) });
          }
          this.bolts2d.push({ wx: worldPos.x, wy: worldPos.y, wz: worldPos.z, segs, color: b === 0 ? '#ffffff' : '#6ed2ff', lw: b === 0 ? 3.5 : 2, age: 0, life: 0.38 + b * 0.06 });
        }
        this.rings2d.push({ wx: worldPos.x, wy: worldPos.y, wz: worldPos.z, r0: 10, r1: 118, color: '#78d8ff', age: 0, life: 0.42, lw: 4 });
      } else if (kind === 'poison') {
        this.rings2d.push({ wx: worldPos.x, wy: worldPos.y, wz: worldPos.z, r0: 10, r1: 96, color: '#76e848', age: 0, life: 0.52, lw: 3.5 });
        this.rings2d.push({ wx: worldPos.x, wy: worldPos.y, wz: worldPos.z, r0: 6, r1: 68, color: '#a855f7', age: 0, life: 0.42, lw: 2.5 });
      } else if (kind === 'holy') {
        this.beams2d.push({ wx: worldPos.x, wy: worldPos.y, wz: worldPos.z, w: 54, h: 280, color: '#d8b4ff', core: '#fffbe6', age: 0, life: 0.52 });
        this.rings2d.push({ wx: worldPos.x, wy: worldPos.y, wz: worldPos.z, r0: 8, r1: 118, color: '#ffe580', age: 0, life: 0.48, lw: 4 });
      } else if (kind === 'water') {
        this.rings2d.push({ wx: worldPos.x, wy: worldPos.y, wz: worldPos.z, r0: 12, r1: 115, color: '#5ed8ff', age: 0, life: 0.48, lw: 4 });
        this.rings2d.push({ wx: worldPos.x, wy: worldPos.y, wz: worldPos.z, r0: 4, r1: 78, color: '#c4f4ff', age: 0, life: 0.36, lw: 2 });
      } else if (kind === 'heal') {
        this.beams2d.push({ wx: worldPos.x, wy: worldPos.y, wz: worldPos.z, w: 38, h: 190, color: '#4ee896', core: '#f2fff7', age: 0, life: 0.55 });
        this.rings2d.push({ wx: worldPos.x, wy: worldPos.y, wz: worldPos.z, r0: 8, r1: 82, color: '#78ffba', age: 0, life: 0.5, lw: 3 });
      } else if (kind === 'buff') {
        this.beams2d.push({ wx: worldPos.x, wy: worldPos.y, wz: worldPos.z, w: 40, h: 185, color: '#ffcb47', core: '#fff9db', age: 0, life: 0.48 });
        this.rings2d.push({ wx: worldPos.x, wy: worldPos.y, wz: worldPos.z, r0: 6, r1: 88, color: '#ffe078', age: 0, life: 0.45, lw: 3.5 });
      } else if (kind === 'sleep') {
        this.rings2d.push({ wx: worldPos.x, wy: worldPos.y, wz: worldPos.z, r0: 10, r1: 92, color: '#b48cff', age: 0, life: 0.65, lw: 3 });
        this.rings2d.push({ wx: worldPos.x, wy: worldPos.y, wz: worldPos.z, r0: 24, r1: 60, color: '#e2d4ff', age: 0, life: 0.55, lw: 2 });
      } else if (kind === 'shieldBreak') {
        this.beams2d.push({ wx: worldPos.x, wy: worldPos.y, wz: worldPos.z, w: 72, h: 320, color: '#7ff4ff', core: '#fffbe6', age: 0, life: 0.68 });
        this.rings2d.push({ wx: worldPos.x, wy: worldPos.y, wz: worldPos.z, r0: 10, r1: 168, color: '#8ff8ff', age: 0, life: 0.72, lw: 6 });
        this.rings2d.push({ wx: worldPos.x, wy: worldPos.y, wz: worldPos.z, r0: 6, r1: 120, color: '#ffe98a', age: 0, life: 0.58, lw: 4.5 });
      }
    },

    updateFX(dt) {
      if (!this.game || !this.game.camera) return;
      const sp = this.fxSpeed || 1;
      const v = UI._v || (UI._v = new THREE.Vector3());
      for (const s of this.fxPool) {
        if (!s.active) continue;
        s.t += dt * sp;
        if (s.t >= s.life) { s.active = false; s.el.style.display = 'none'; continue; }
        const p = s.t / s.life;
        // 跳字曲线：快速弹起到顶点后缓落并淡出
        const rise = Math.sin(Math.min(1, p * 2.6) * Math.PI * 0.5) * 1.35;
        const fall = p > 0.38 ? Math.pow((p - 0.38) / 0.62, 2) * 0.55 : 0;
        v.set(s.wx, s.wy + rise - fall, s.wz).project(this.game.camera);
        const x = (v.x * 0.5 + 0.5) * window.innerWidth;
        const y = (-v.y * 0.5 + 0.5) * window.innerHeight;
        const scale = p < 0.12 ? 1.28 - (p / 0.12) * 0.28 : 1;
        s.el.style.left = x + 'px';
        s.el.style.top = y + 'px';
        s.el.style.transform = 'translate(-50%, -50%) scale(' + scale.toFixed(2) + ')';
        s.el.style.opacity = String(FS.clamp(2.4 - p * 2.5, 0, 1));
      }

      // 2D 发光粒子画布绘制
      const cv = this.fx2d;
      if (!cv) return;
      if (cv.width !== window.innerWidth || cv.height !== window.innerHeight) { cv.width = window.innerWidth; cv.height = window.innerHeight; }
      const ctx = cv.getContext('2d');
      ctx.clearRect(0, 0, cv.width, cv.height);
      const sdt = Math.min(0.05, dt * sp);
      ctx.globalCompositeOperation = 'lighter';
      for (let i = this.p2.length - 1; i >= 0; i--) {
        const pt = this.p2[i];
        pt.age += sdt;
        if (pt.age >= pt.life) { this.p2.splice(i, 1); continue; }
        pt.vy += pt.grav * sdt;
        pt.ox += pt.vx * sdt; pt.oy += pt.vy * sdt;
        const alpha = 1 - pt.age / pt.life;
        v.set(pt.wx, pt.wy, pt.wz).project(this.game.camera);
        const sx = (v.x * 0.5 + 0.5) * window.innerWidth + pt.ox;
        const sy = (-v.y * 0.5 + 0.5) * window.innerHeight + pt.oy;
        const sz = Math.max(2, Math.round(pt.size * alpha));
        ctx.globalAlpha = alpha * 0.42;
        ctx.fillStyle = pt.color;
        ctx.fillRect(Math.round(sx - sz), Math.round(sy - sz), sz * 2, sz * 2);
        ctx.globalAlpha = alpha;
        ctx.fillRect(Math.round(sx - sz / 2), Math.round(sy - sz / 2), sz, sz);
      }
      for (let i = this.rings2d.length - 1; i >= 0; i--) {
        const r = this.rings2d[i];
        r.age += sdt;
        if (r.age >= r.life) { this.rings2d.splice(i, 1); continue; }
        const p = r.age / r.life;
        v.set(r.wx, r.wy, r.wz).project(this.game.camera);
        const cx = (v.x * 0.5 + 0.5) * window.innerWidth;
        const cy = (-v.y * 0.5 + 0.5) * window.innerHeight;
        ctx.globalAlpha = (1 - p) * 0.85;
        ctx.strokeStyle = r.color;
        ctx.lineWidth = Math.max(1.5, r.lw * (1 - p * 0.6));
        ctx.beginPath(); ctx.arc(cx, cy, r.r0 + (r.r1 - r.r0) * Math.sqrt(p), 0, Math.PI * 2); ctx.stroke();
      }
      if (this.beams2d) {
        for (let i = this.beams2d.length - 1; i >= 0; i--) {
          const b = this.beams2d[i];
          b.age += sdt;
          if (b.age >= b.life) { this.beams2d.splice(i, 1); continue; }
          const p = b.age / b.life;
          v.set(b.wx, b.wy, b.wz).project(this.game.camera);
          const cx = (v.x * 0.5 + 0.5) * window.innerWidth;
          const cy = (-v.y * 0.5 + 0.5) * window.innerHeight;
          const w = b.w * (1 - p * 0.55);
          const a = Math.sin(Math.min(1, p * 1.15) * Math.PI);
          ctx.globalAlpha = a * 0.55;
          ctx.fillStyle = b.color;
          ctx.fillRect(Math.round(cx - w / 2), Math.round(cy - b.h), Math.round(w), Math.round(b.h + 18));
          ctx.globalAlpha = a * 0.88;
          ctx.fillStyle = b.core || '#ffffff';
          ctx.fillRect(Math.round(cx - w * 0.22), Math.round(cy - b.h), Math.max(2, Math.round(w * 0.44)), Math.round(b.h + 14));
        }
      }
      if (this.bolts2d) {
        for (let i = this.bolts2d.length - 1; i >= 0; i--) {
          const bt = this.bolts2d[i];
          bt.age += sdt;
          if (bt.age >= bt.life) { this.bolts2d.splice(i, 1); continue; }
          const p = bt.age / bt.life;
          v.set(bt.wx, bt.wy, bt.wz).project(this.game.camera);
          const cx = (v.x * 0.5 + 0.5) * window.innerWidth;
          const cy = (-v.y * 0.5 + 0.5) * window.innerHeight;
          ctx.globalAlpha = (1 - p) * (Math.random() < 0.25 ? 0.5 : 1);
          ctx.strokeStyle = bt.color;
          ctx.lineWidth = bt.lw;
          ctx.beginPath();
          bt.segs.forEach((pt, idx) => {
            const x = cx + pt.x, y = cy + pt.y;
            if (idx === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
          });
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    },

    // ---------------- 对话 ----------------
    showStory(storyId, opts) {
      opts = opts || {};
      const nodes = [];
      let cur = String(storyId || 0), guard = 0;
      while (cur !== '0' && cur && D.story[cur] && guard++ < 40) {
        const n = D.story[cur];
        if (!n.w) { if (!n.next) break; cur = String(n.next); continue; }
        nodes.push(n);
        cur = String(n.next || 0);
      }
      if (!nodes.length) return Promise.resolve(true);
      this.closeMenu();
      $('dialog').classList.remove('hidden');
      return new Promise(resolve => {
        this.dlg = { nodes, idx: 0, opts, resolve, shown: 0, typing: false, full: '', given: {} };
        this.renderDlgNode();
      });
    },

    // 自定义剧情台词（不依赖 FS.DATA.story id），支持字符串数组或 [{speaker, text}]
    say(lines, opts) {
      opts = opts || {};
      const arr = (Array.isArray(lines) ? lines : [lines]).map(l => {
        if (typeof l === 'string') return { id: 0, item: 0, w: l, _speaker: opts.speaker || '旁白' };
        return { id: 0, item: 0, w: l.text || l.w || '', _speaker: l.speaker || l.name || opts.speaker || '旁白' };
      }).filter(n => n.w && String(n.w).trim());
      if (!arr.length) return Promise.resolve(true);
      this.closeMenu();
      $('dialog').classList.remove('hidden');
      return new Promise(resolve => {
        this.dlg = { nodes: arr, idx: 0, opts, resolve, shown: 0, typing: false, full: '', given: {} };
        this.renderDlgNode();
      });
    },

    useItemOnMember(g, it, member, fieldUse) { return applyConsumable(g, it, fieldUse, member); },

    renderDlgNode() {
      const d = this.dlg;
      if (!d) return;
      const n = d.nodes[d.idx];
      d.full = (n.w || '').replace(/\s+/g, ' ');
      d.shown = 0; d.typing = true;
      const spName = n._speaker || D.speakers[String(n.sp)] || (n.type === 0 ? '旁白' : (d.opts.name || '哪吒'));
      $('dlg-name').textContent = spName;
      $('dlg-name').style.color = spName === '旁白' ? '#9fc7e8' : '#ffcf70';
      $('dlg-text').textContent = '';
      $('dlg-next').textContent = '打字中…（空格跳过）';
      clearInterval(d.timer);
      d.timer = setInterval(() => {
        if (!this.dlg) { clearInterval(d.timer); return; }
        d.shown = Math.min(d.full.length, d.shown + 1);
        $('dlg-text').textContent = d.full.slice(0, d.shown);
        if (d.shown % 2 === 0) FS.Audio.sfx('talk');
        if (d.shown >= d.full.length) {
          d.typing = false;
          clearInterval(d.timer);
          $('dlg-next').textContent = d.idx < d.nodes.length - 1 ? '▼ 空格/方向键/点屏幕继续' : '▼ 空格/方向键/点屏幕结束';
        }
      }, 22);
      // 首次展示节点奖励（每个 story 节点全局只发一次）
      const g = this.game;
      if (g && n.item && !g.flags['story_item_' + n.id]) {
        g.flags['story_item_' + n.id] = 1;
        const it = D.items[String(n.item)];
        g.addItem(n.item, n.num || 1);
        if (it && it.name === '银两') {
          this.toast(`获得银两 +${n.num || 100}（现共 ${g.player.money} 两）`);
          g.updateHUD();
        } else {
          this.toast(`获得 ${it ? it.name : '物品'} ×${n.num || 1}`);
        }
        FS.Audio.sfx('item');
      }
    },

    advanceDialog() {
      const d = this.dlg;
      if (!d) return;
      if (d.typing) {
        d.shown = d.full.length; d.typing = false;
        clearInterval(d.timer);
        $('dlg-text').textContent = d.full;
        $('dlg-next').textContent = d.idx < d.nodes.length - 1 ? '▼ 空格/方向键/点屏幕继续' : '▼ 空格/方向键/点屏幕结束';
        return;
      }
      d.idx++;
      if (d.idx < d.nodes.length) { FS.Audio.sfx('cursor'); this.renderDlgNode(); }
      else {
        clearInterval(d.timer);
        const resolve = d.resolve;
        const opts = d.opts;
        this.dlg = null;
        $('dialog').classList.add('hidden');
        resolve(true);
        if (opts.onDone) opts.onDone();
      }
    },

    hideDialog() {
      if (this.dlg) { clearInterval(this.dlg.timer); const r = this.dlg.resolve; this.dlg = null; r(false); }
      $('dialog').classList.add('hidden');
    },

    // ---------------- 通用菜单 ----------------
    openMenu(opts) {
      this.closeMenu();
      return new Promise(resolve => {
        const m = { opts, sel: 0, resolve };
        m.allItems = (opts.items || []).slice();
        m.items = m.allItems.slice();
        m.filterCat = opts.defaultCat || 'all';
        m.filterKw = '';
        const firstOk = m.items.findIndex(it => !it.disabled);
        m.sel = firstOk >= 0 ? firstOk : 0;
        this.menu = m;
        $('menu-title').innerHTML = '';
        $('menu-title').textContent = opts.title || '菜单';
        if (opts.hint) {
          const s = document.createElement('span');
          s.className = 'hint'; s.textContent = opts.hint;
          $('menu-title').appendChild(s);
        }
        const win = $('menu-win');
        win.classList.remove('hidden');
        win.classList.toggle('menu-low', !!opts.low);
        win.classList.toggle('menu-wide', !!opts.wide);
        if (opts.low && this.game && this.game.battle && this.game.battle.active) $('battle-ui').classList.remove('hidden');

        // 可搜索/分类筛选菜单（用于全 259 图神行传送）
        const listEl = $('menu-list');
        let fbar = $('menu-filter-bar');
        if (!fbar) { fbar = document.createElement('div'); fbar.id = 'menu-filter-bar'; listEl.parentNode.insertBefore(fbar, listEl); }
        if (opts.filterable) {
          fbar.style.display = '';
          fbar.innerHTML = '';
          const applyFilter = () => {
            const kw = m.filterKw;
            m.items = m.allItems.filter(it => {
              if (m.filterCat !== 'all' && it.cat !== m.filterCat) return false;
              if (kw && !((it.label || '') + ' ' + (it.sub || '')).includes(kw)) return false;
              return true;
            });
            const okIdx = m.items.findIndex(it => !it.disabled);
            m.sel = okIdx >= 0 ? okIdx : 0;
            this.renderMenuItems();
          };
          const row = document.createElement('div'); row.className = 'mf-cats';
          const cats = [{ k: 'all', t: '全部' }, { k: 'town', t: '村镇城镇' }, { k: 'world', t: '世界地图' }, { k: 'dungeon', t: '迷宫关卡' }, { k: 'room', t: '室内建筑' }];
          for (const c of cats) {
            const b = document.createElement('button'); b.type = 'button';
            b.className = 'mf-cat' + (c.k === m.filterCat ? ' on' : ''); b.textContent = c.t;
            b.addEventListener('click', (e) => {
              e.stopPropagation();
              m.filterCat = c.k;
              fbar.querySelectorAll('.mf-cat').forEach(x => x.classList.remove('on'));
              b.classList.add('on');
              applyFilter();
            });
            row.appendChild(b);
          }
          const inp = document.createElement('input');
          inp.className = 'mf-input'; inp.type = 'text';
          inp.placeholder = '输入地名搜索（龙宫 / 地狱 / 陈塘 / 玉泉 / 世界地图…）';
          inp.addEventListener('input', () => { m.filterKw = inp.value.trim(); applyFilter(); });
          fbar.appendChild(row); fbar.appendChild(inp);
        } else {
          fbar.style.display = 'none';
        }
        this.renderMenuItems();
      });
    },

    _svgBadge(bg, border, fg, svgBody) {
      return `<span class="menu-svg-badge" style="background:${bg};border-color:${border};color:${fg}"><svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">${svgBody}</svg></span>`;
    },

    getItemIconMeta(it) {
      if (!it) return {};
      if (it.icon && it.icon !== '0' && /^Icon_\d+$/i.test(String(it.icon))) {
        return { iconUrl: 'assets/icon/' + it.icon + '.png' };
      }
      const id = +it.id, name = it.name || '', desc = it.desc || '';
      if (it.type === 1) {
        if (/珠/.test(name)) return { iconHtml: this._svgBadge('linear-gradient(135deg,#125b78,#29b6d8)', '#8ef6ff', '#eaffff', '<circle cx="8" cy="8" r="5.5"/><circle cx="6" cy="6" r="1.6" fill="#fff" opacity=".8"/>') };
        if (/绳|鞭|椿|钉/.test(name)) return { iconHtml: this._svgBadge('linear-gradient(135deg,#784812,#d8962a)', '#ffe082', '#fff7d6', '<path d="M3 13L13 3M5 3h8v8" stroke="currentColor" stroke-width="2" fill="none"/>') };
        if (/葫芦|罩|图|镜/.test(name)) return { iconHtml: this._svgBadge('linear-gradient(135deg,#7a1d1d,#d4472a)', '#ffad7a', '#fff1db', '<path d="M8 2c2 0 3 1.5 2 3.2 2 .8 3 2.7 3 4.8a5 5 0 0 1-10 0c0-2.1 1-4 3-4.8-1-1.7 0-3.2 2-3.2z"/>') };
        return { iconHtml: this._svgBadge('linear-gradient(135deg,#5a3b14,#b9832c)', '#ffd97a', '#fff8dd', '<polygon points="8,1.5 10,6 14.5,6.5 11,9.5 12,14 8,11.6 4,14 5,9.5 1.5,6.5 6,6"/>') };
      }
      if (id === 143 || /复活/.test(desc)) return { iconHtml: this._svgBadge('linear-gradient(135deg,#7a4f0c,#e6b835)', '#fff0a6', '#ffffff', '<path d="M8 1.5l1.6 4.9h5.1l-4.1 3 1.6 4.9L8 11.3l-4.2 3 1.6-4.9-4.1-3h5.1z"/>') };
      if (id === 105 || /解毒|中毒/.test(desc)) return { iconHtml: this._svgBadge('linear-gradient(135deg,#1d5e2a,#4eb849)', '#9eff8a', '#ecffe6', '<circle cx="8" cy="8" r="5"/><path d="M5.5 8h5M8 5.5v5" stroke="#18421d" stroke-width="1.8"/>') };
      if (id === 100 || /不遇敌|净水/.test(name + desc)) return { iconHtml: this._svgBadge('linear-gradient(135deg,#144e78,#3ea2e0)', '#9de2ff', '#e8f9ff', '<path d="M8 2C8 2 3.5 7.2 3.5 10a4.5 4.5 0 0 0 9 0C12.5 7.2 8 2 8 2z"/>') };
      if (id === 97 || id === 98 || /恢复\s*mp/i.test(desc)) return { iconHtml: this._svgBadge('linear-gradient(135deg,#184e7d,#3898d8)', '#8cd8ff', '#e8f8ff', '<path d="M6 2h4v2.5l3 5.5a3.5 3.5 0 0 1-3 5H6a3.5 3.5 0 0 1-3-5l3-5.5V2z"/>') };
      return { iconHtml: this._svgBadge('linear-gradient(135deg,#7d1e1e,#d9483b)', '#ff9c8a', '#fff0ec', '<path d="M7 3h2v4h4v2H9v4H7V9H3V7h4V3z"/>') };
    },

    getSkillIconMeta(sk) {
      const id = typeof sk === 'string' ? sk : (sk && sk.id);
      const map = {
        sweep:       this._svgBadge('linear-gradient(135deg,#8c2018,#e65a28)', '#ffb470', '#fff4df', '<path d="M2 12c3-6 7-8 12-8-2 5-5 8-12 8z"/>'),
        qianKun:     this._svgBadge('linear-gradient(135deg,#94610c,#f0ba3c)', '#fff0a6', '#fffbe6', '<circle cx="8" cy="8" r="5.5" fill="none" stroke="currentColor" stroke-width="2.4"/>'),
        focus:       this._svgBadge('linear-gradient(135deg,#194d78,#38a0e6)', '#9ee4ff', '#eefaff', '<circle cx="8" cy="8" r="3"/><circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-width="1.4"/>'),
        huoJianQiang:this._svgBadge('linear-gradient(135deg,#9c1914,#ff6a22)', '#ffc870', '#fff6df', '<path d="M8 1.5c2 3 4.5 5 4.5 8a4.5 4.5 0 0 1-9 0c0-1.8.9-3.5 2-4.8-.1 1.4.6 2.3 1.3 2.3C7.2 5.2 7.4 3.2 8 1.5z"/>'),
        tiShen:      this._svgBadge('linear-gradient(135deg,#1c6b3d,#42c97a)', '#9effc4', '#f0fff5', '<path d="M7 2.5h2v4.5h4.5v2H9v4.5H7V9H2.5V7H7V2.5z"/>'),
        jieDu:       this._svgBadge('linear-gradient(135deg,#18634a,#38c49b)', '#9effe2', '#ebfff8', '<path d="M8 2C8 2 4 6.5 4 9.5a4 4 0 0 0 8 0C12 6.5 8 2 8 2z"/>'),
        raoHun:      this._svgBadge('linear-gradient(135deg,#522082,#a852e6)', '#dfb0ff', '#f8ebff', '<path d="M8 2a5 5 0 0 1 5 5c0 2.5-1.5 4-2 6H5c-.5-2-2-3.5-2-6a5 5 0 0 1 5-5z"/>'),
        huanZhuoJi:  this._svgBadge('linear-gradient(135deg,#8a5a10,#e8b030)', '#ffe58a', '#fffbe6', '<path d="M2 11l5-8 3 4 4-3-2 9H2z"/>'),
        huanDuGong:  this._svgBadge('linear-gradient(135deg,#2a6618,#76cc38)', '#bfff8a', '#f2ffe6', '<circle cx="5" cy="8" r="2.2"/><circle cx="8.5" cy="6.5" r="2.2"/><circle cx="11.5" cy="9.5" r="2.2"/>'),
        huanLeiGong: this._svgBadge('linear-gradient(135deg,#1a488a,#4da6ff)', '#b0e0ff', '#f0faff', '<polygon points="9.5,1.5 3.5,9 7.8,9 6.5,14.5 12.5,7 8.2,7"/>'),
        hunShui:     this._svgBadge('linear-gradient(135deg,#3b2478,#7c58d6)', '#cab5ff', '#f4eeff', '<path d="M11.5 10.5A5 5 0 0 1 6 3a5.5 5.5 0 1 0 7 8.5c-.5-.3-1-.6-1.5-1z"/>'),
        jiBing:      this._svgBadge('linear-gradient(135deg,#8c3412,#eb7228)', '#ffc07a', '#fff5e6', '<path d="M8 2l5 5H9.5v7h-3V7H3l5-5z"/>'),
        tianGang:    this._svgBadge('linear-gradient(135deg,#194d7d,#3c94d8)', '#9cd8ff', '#eef8ff', '<path d="M8 1.5l5.5 2.2v4.3c0 3.3-2.3 5.5-5.5 6.5-3.2-1-5.5-3.2-5.5-6.5V3.7L8 1.5z"/>'),
        xuanGuang:   this._svgBadge('linear-gradient(135deg,#663694,#c77dff)', '#ecd0ff', '#fdf5ff', '<polygon points="8,1 9.6,6.4 15,8 9.6,9.6 8,15 6.4,9.6 1,8 6.4,6.4"/>'),
        qiangShen:   this._svgBadge('linear-gradient(135deg,#1e7346,#54db8c)', '#b0ffd0', '#f2fff7', '<path d="M8 2.5c1.5-1.5 4.5-1 5 1.5.5 2.5-2 5-5 8.5-3-3.5-5.5-6-5-8.5.5-2.5 3.5-3 5-1.5z"/>'),
        sanMeiHuo:   this._svgBadge('linear-gradient(135deg,#a31810,#ff5d1f)', '#ffd070', '#fff8e0', '<path d="M8 1c2.4 3.4 5 5.4 5 8.6a5 5 0 0 1-10 0c0-2 1-4 2.3-5.4-.1 1.6.7 2.6 1.5 2.6.5-1.8.7-3.8 1.2-5.8z"/>'),
        fengHuoLun:  this._svgBadge('linear-gradient(135deg,#99220e,#f5821f)', '#ffe08a', '#fff9e6', '<circle cx="8" cy="8" r="5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 1v3M8 12v3M1 8h3M12 8h3" stroke="currentColor" stroke-width="1.8"/>'),
        bingPoJue:   this._svgBadge('linear-gradient(135deg,#12568a,#4ed4ff)', '#c4f5ff', '#f0fcff', '<path d="M8 1.5v13M2.4 4.7l11.2 6.6M13.6 4.7L2.4 11.3" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>'),
        ganLuShu:    this._svgBadge('linear-gradient(135deg,#157054,#4ce0b0)', '#b5ffea', '#f0fffb', '<path d="M8 2c0 0-4.5 5-4.5 8.2a4.5 4.5 0 0 0 9 0C12.5 7 8 2 8 2z"/><path d="M6.5 9.5h3M8 8v3" stroke="#157054" stroke-width="1.5"/>'),
        tianYanPo:   this._svgBadge('linear-gradient(135deg,#8a5a08,#ffd24a)', '#fff3ad', '#fffdf0', '<path d="M1.5 8s2.6-4 6.5-4 6.5 4 6.5 4-2.6 4-6.5 4-6.5-4-6.5-4z" fill="none" stroke="currentColor" stroke-width="1.7"/><circle cx="8" cy="8" r="2.2"/>'),
        baGuaHuTi:   this._svgBadge('linear-gradient(135deg,#1b4f82,#4aa3e8)', '#b5e2ff', '#f2faff', '<polygon points="8,1.5 13,4.2 14.5,9.5 11,14 5,14 1.5,9.5 3,4.2" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="8" cy="8" r="2.2"/>'),
        jiuTianLei:  this._svgBadge('linear-gradient(135deg,#1c2e8a,#54b8ff)', '#c2ecff', '#f2fbff', '<polygon points="10,1 3,9 7.8,9 6,15 13,7 8.2,7"/>'),
        fengShenGuang:this._svgBadge('linear-gradient(135deg,#7a4208,#f7c43e)', '#fff0a3', '#fffdf0', '<path d="M3 13L12.5 3.5M10 2.5l3.5 3.5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><circle cx="12" cy="4" r="1.8"/>')
      };
      return { iconHtml: map[id] || this._svgBadge('linear-gradient(135deg,#4f3b1e,#a37b3b)', '#ebd08a', '#fff8e2', '<circle cx="8" cy="8" r="4.5"/>') };
    },

    getCmdIconMeta(cmd) {
      const map = {
        attack: this._svgBadge('linear-gradient(135deg,#851f18,#d94832)', '#ffad8a', '#fff2e8', '<path d="M3 13l7.5-7.5L9 4l4-2-2 4-1.5-1.5L2 12l1 1z"/>'),
        skill:  this._svgBadge('linear-gradient(135deg,#49247a,#9654e0)', '#d5b0ff', '#f7eeff', '<polygon points="8,1.5 9.8,6.2 14.5,8 9.8,9.8 8,14.5 6.2,9.8 1.5,8 6.2,6.2"/>'),
        item:   this._svgBadge('linear-gradient(135deg,#784c14,#cf8f2e)', '#ffe08a', '#fff9e6', '<rect x="3" y="5" width="10" height="8" rx="1.5"/><path d="M6 5V3.5a2 2 0 0 1 4 0V5" fill="none" stroke="currentColor" stroke-width="1.6"/>'),
        guard:  this._svgBadge('linear-gradient(135deg,#214a70,#4a8cc4)', '#a3d4ff', '#eef7ff', '<path d="M8 2l5 2v4c0 3-2 5-5 6-3-1-5-3-5-6V4l5-2z"/>'),
        flee:   this._svgBadge('linear-gradient(135deg,#3a444d,#6e7f8d)', '#c2d0db', '#f2f7fa', '<path d="M2 8h9M8 4l4 4-4 4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>')
      };
      return map[cmd] ? { iconHtml: map[cmd] } : {};
    },

    renderMenuItems() {
      const m = this.menu;
      if (!m) return;
      const list = $('menu-list');
      list.innerHTML = '';
      m.items.forEach((it, i) => {
        const row = document.createElement('div');
        row.className = 'menu-item' + (i === m.sel ? ' sel' : '') + (it.disabled ? ' disabled' : '');
        const left = document.createElement('span');
        left.className = 'm-left';
        if (it.iconUrl) {
          const img = document.createElement('img');
          img.className = 'menu-item-icon';
          img.src = it.iconUrl;
          img.alt = '';
          img.onerror = () => { img.style.display = 'none'; };
          left.appendChild(img);
        } else if (it.iconHtml) {
          const wrap = document.createElement('span');
          wrap.innerHTML = it.iconHtml;
          if (wrap.firstChild) left.appendChild(wrap.firstChild);
        }
        const lbl = document.createElement('span');
        lbl.textContent = (it.label != null ? it.label : '');
        left.appendChild(lbl);
        if (it.sub) {
          const sub = document.createElement('span');
          sub.className = 'sub'; sub.textContent = it.sub;
          left.appendChild(sub);
        }
        row.appendChild(left);
        if (it.right) {
          const r = document.createElement('span');
          r.className = 'right'; r.textContent = it.right;
          row.appendChild(r);
        }
        row.addEventListener('mouseenter', () => { if (m.sel !== i) { m.sel = i; this.refreshSel(); } });
        row.addEventListener('click', () => { m.sel = i; this.confirmMenu(); });
        list.appendChild(row);
      });
      const selItem = m.items[m.sel];
      $('menu-foot').textContent = (selItem && selItem.desc) ? selItem.desc : (m.opts.foot || '↑↓ 选择 · 空格/回车 确认 · Esc 返回');
      const selEl = list.children[m.sel];
      if (selEl && selEl.scrollIntoView) selEl.scrollIntoView({ block: 'nearest' });
    },

    refreshSel() {
      const m = this.menu;
      const list = $('menu-list');
      for (let i = 0; i < list.children.length; i++) list.children[i].classList.toggle('sel', i === m.sel);
      const selItem = m.items[m.sel];
      $('menu-foot').textContent = (selItem && selItem.desc) ? selItem.desc : (m.opts.foot || '↑↓ 选择 · 空格/回车 确认 · Esc 返回');
    },

    moveMenu(d) {
      const m = this.menu;
      if (!m || !m.items.length) return;
      const n = m.items.length;
      let i = m.sel;
      for (let k = 0; k < n; k++) {
        i = (i + d + n) % n;
        if (!m.items[i].disabled) break;
      }
      m.sel = i;
      FS.Audio.sfx('cursor');
      this.refreshSel();
    },

    confirmMenu() {
      const m = this.menu;
      if (!m) return;
      const it = m.items[m.sel];
      if (!it || it.disabled) return;
      if (it.onClick) {
        FS.Audio.sfx('confirm');
        const res = it.onClick(it, m);
        if (res === false || res === 'refresh') { this.renderMenuItems(); return; }
      }
      if (this.menu === m) this._dismissMenu();
      FS.Audio.sfx('confirm');
      m.resolve(it.value !== undefined ? it.value : it.label);
    },

    cancelMenu() {
      const m = this.menu;
      if (!m || m.opts.cancellable === false) return;
      this._dismissMenu();
      m.resolve(m.opts.cancelValue);
    },

    _dismissMenu() {
      const m = this.menu;
      this.menu = null;
      $('menu-win').classList.add('hidden');
      const fb = $('menu-filter-bar'); if (fb) fb.style.display = 'none';
      return m;
    },

    closeMenu() {
      const m = this._dismissMenu();
      if (m && m.resolve) m.resolve(m.opts && m.opts.cancelValue !== undefined ? m.opts.cancelValue : undefined);
    },

    closeAllMenus() { this.closeMenu(); },

    onMenuKey(key) {
      const m = this.menu;
      if (!m) return;
      if (key === 'up') this.moveMenu(-1);
      else if (key === 'down') this.moveMenu(1);
      else if (key === 'space' || key === 'interact') this.confirmMenu();
      else if (key === 'esc') this.cancelMenu();
      else if (/^Digit[1-9]$/.test(key)) {
        const idx = +key.slice(5) - 1;
        if (m.items[idx] && !m.items[idx].disabled) { m.sel = idx; this.confirmMenu(); }
      }
    },

    // ---------------- 战斗菜单 ----------------
    battleCommand(memberOrQi, battle) {
      const legacy = typeof memberOrQi === 'number';
      const b = battle || (this.game && this.game.battle);
      const p = legacy ? this.game.player : (memberOrQi || this.game.player);
      const qi = legacy ? memberOrQi : (p.qi || 0);
      const mpTxt = !legacy && p.maxMp ? ` · MP ${p.mp || 0}/${p.maxMp}` : '';
      const noFlee = !!(b && b.cannotEscape);
      const hasMpSkills = !legacy && Array.isArray(p.skills) && p.skills.some(id => (FS.SKILL_LIBRARY[id] || {}).mpCost);
      return this.openMenu({
        title: `${p.name || '哪吒'} · 回合指令`, low: true, cancellable: false, battleCommand: true, memberId: p.id,
        hint: `气血 ${p.hp}/${p.maxHp} · 战气 ${qi}/10${mpTxt}`,
        items: [
          Object.assign({ label: '攻击', value: 'attack', desc: `用${p.id === 'xiaolongnv' ? '竹鞭兵刃' : p.id === 'yangjian' ? '三尖两刃刀' : p.id === 'jiangziya' ? '钓竿兵刃' : '火尖枪/兵刃'}攻击敌方` }, this.getCmdIconMeta('attack')),
          Object.assign({ label: hasMpSkills ? '法术' : '特技', sub: hasMpSkills ? `MP ${p.mp || 0}` : `战气 ${qi}`, value: 'skill', desc: hasMpSkills ? `施展${p.name || '角色'}的 MP 法术（攻击 / 治疗 / 辅助，查看招式列表）` : '施展横扫千军、乾坤一掷等绝技（消耗战气）' }, this.getCmdIconMeta('skill')),
          Object.assign({ label: '道具', value: 'item', desc: '使用药品，或对 Boss 使用秘宝破防（秘宝不消耗）' }, this.getCmdIconMeta('item')),
          Object.assign({ label: '防御', value: 'guard', desc: '本回合受到的伤害减半，战气+3' }, this.getCmdIconMeta('guard')),
          Object.assign({ label: noFlee ? '逃跑（不可）' : '逃跑', value: 'flee', disabled: noFlee, desc: noFlee ? '固定 Boss 战不可逃跑' : '尝试脱离战斗（成功率约七成）' }, this.getCmdIconMeta('flee'))
        ]
      });
    },

    skillMenu(memberOrQi, skills) {
      const legacy = typeof memberOrQi === 'number';
      const m = legacy ? null : memberOrQi;
      const qi = legacy ? memberOrQi : (m.qi || 0);
      const mp = m ? (m.mp || 0) : 0;
      const hasMp = skills.some(s => !!s.mpCost);
      return this.openMenu({
        title: (m ? m.name : '哪吒') + (hasMp ? ' · 法术/特技' : ' · 选择特技'), low: true,
        hint: hasMp ? `战气 ${qi}/10 · MP ${mp}/${(m && m.maxMp) || 0}` : `当前战气 ${qi}/10`,
        items: skills.map(s => {
          const mpCost = s.mpCost || 0;
          const qiCost = s.cost || 0;
          return Object.assign({
            label: s.name, right: mpCost > 0 ? `MP ${mpCost}` : (qiCost > 0 ? `战气 ${qiCost}` : '无消耗'),
            disabled: mpCost > 0 ? mp < mpCost : qi < qiCost, value: s, desc: s.desc
          }, this.getSkillIconMeta(s));
        }),
        cancelValue: null
      });
    },

    battleItemMenu(g, member, battle) {
      const m = member || g.player;
      const list = [];
      for (const [id, num] of Object.entries(g.inv)) {
        const it = D.items[id];
        if (!it || num <= 0) continue;
        if (it.type === 0 && isUsableInBattle(it)) {
          list.push(Object.assign({ label: it.name, right: `×${num}`, value: it, desc: it.desc }, this.getItemIconMeta(it)));
        } else if (it.type === 1) {
          list.push(Object.assign({ label: `【秘宝】${it.name}`, right: `×${num} · 不消耗`, value: it, desc: it.desc }, this.getItemIconMeta(it)));
        }
      }
      if (!list.length) list.push({ label: '（没有可用的战斗药品或秘宝）', disabled: true, value: null });
      list.push({ label: '返回', value: null });
      return this.openMenu({ title: `${m.name || '哪吒'} · 使用道具`, low: true, cancelValue: null, items: list }).then(async it => {
        if (!it) return false;
        const b = battle || g.battle;
        if (it.type === 1) {
          if (b && b.useKeyItemInBattle) return b.useKeyItemInBattle(it, m);
          if (FS.StoryEvents) return FS.StoryEvents.onUseKeyItem(it.id, { game: g, inBattle: true, member: m });
          return false;
        }
        let targetMember = m;
        if (b && b.allies && b.allies.filter(u => u.m.hp > 0).length > 1) {
          const ai = await b.chooseAllyTarget(`使用 ${it.name}：选择我方成员`);
          if (ai < 0) return false; // 取消选目标不消耗药品、不结束回合
          targetMember = b.allies[ai].m;
        }
        return applyConsumable(g, it, false, targetMember);
      });
    },

    // ---------------- 场景主菜单 ----------------
    openFieldMenu(g, mode) {
      mode = mode || 'main';
      if (mode === 'main') {
        return this.openMenu({
          title: '封神榜 · 行囊中', foot: `银两 ${g.player.money} 两 · 当前位置：${g.mapMeta ? g.mapMeta.name : ''}`,
          items: [
            { label: '状态与装备', value: 'equip', desc: '查看全队气血攻防，更换或卸下兵器与防具' },
            { label: '法术疗伤', value: 'magic', desc: '在野外施展提神术、解毒术或强神术为队友疗伤' },
            { label: '使用道具 / 秘宝', value: 'item', desc: '使用药草、参须、香草（支持选队友）或秘宝' },
            { label: '神行传送', value: 'tele', desc: '借助法术快速前往全部 259 张城镇与名山大川' },
            { label: '封神妖魔图鉴', value: 'bestiary', desc: '查阅已遭遇/击败的妖魔与 Boss 档案、数值及收集进度' },
            { label: '立即遭遇妖魔（试玩测试）', value: 'battle', desc: '原地触发一场遭遇战，体验回合制战斗' },
            { label: '画面与音效设置', value: 'settings', desc: '调节画风、画质、泛光、景深、音乐与音效开关' },
            { label: '保存进度（多槽位）', value: 'save', desc: '支持 3 个手动存档位 + 1 个自动存档位' },
            { label: '读取进度（多槽位）', value: 'load', desc: '从任意手动存档位或自动存档恢复旅程' },
            { label: '操作说明', value: 'help', desc: '查看快捷键与玩法说明' },
            { label: '返回游戏', value: 'back' }
          ]
        }).then(v => {
          if (v === 'equip') return this.openEquipMenu(g);
          if (v === 'magic') return this.openFieldMagicMenu(g);
          if (v === 'item') return this.openFieldItemMenu(g);
          if (v === 'tele') return this.openTeleportMenu(g);
          if (v === 'bestiary') return this.openBestiaryMenu(g, 'all');
          if (v === 'battle') { setTimeout(() => g.triggerEncounter(true), 120); return; }
          if (v === 'settings') return this.openSettings(g);
          if (v === 'save') return this.openSaveSlotMenu(g, 'save');
          if (v === 'load') return this.openSaveSlotMenu(g, 'load');
          if (v === 'help') { this.openHelp(); return; }
        });
      }
    },

    openEquipMenu(g, member) {
      if (!member && g.party && g.party.length > 1) {
        const items = g.party.map(m => ({ label: `${m.name}（Lv.${m.lv}）`, value: m.id, desc: `HP ${m.hp}/${m.maxHp} · MP ${m.mp}/${m.maxMp} · 攻 ${m.at} · 防 ${m.df}` }));
        items.push({ label: '返回', value: null });
        return this.openMenu({ title: '选择要查看/换装的队员', items }).then(id => {
          if (!id) return this.openFieldMenu(g);
          return this.openEquipMenu(g, g.party.find(m => m.id === id));
        });
      }
      const p = member || g.player;
      const items = [];
      const wpn = p.weaponLabel || (p.weapon ? (D.items[String(p.weapon)] || {}).name : '无');
      const wpnBonus = p.weaponBonus != null ? p.weaponBonus : (p.weapon && D.items[String(p.weapon)] ? D.items[String(p.weapon)].val : 0);
      const arm = p.armor ? (D.items[String(p.armor)] || {}).name : '无';
      items.push({ label: `当前状态：Lv.${p.lv}  HP ${p.hp}/${p.maxHp}  MP ${p.mp || 0}/${p.maxMp || 0}  攻 ${p.at}  防 ${p.df}`, disabled: true, desc: `兵器：${wpn}（攻+${wpnBonus}） ｜ 防具：${arm} ｜ 经验 ${p.exp}` });
      const equips = [];
      for (const [id, num] of Object.entries(g.inv)) {
        const it = D.items[id];
        if (!it || num <= 0) continue;
        // v40: 开放全量兵器(type=2)与防具(type=3)，不再因 eq=0 隐藏小龙女/杨戬/姜子牙专属装备
        if (it.type === 2 || it.type === 3) equips.push(it);
      }
      if (!equips.length) items.push({ label: '背包里还没有可装备的兵器防具（去武器店/防具店看看吧）', disabled: true });
      const curArmBonus = p.armor && D.items[String(p.armor)] ? (D.items[String(p.armor)].val || 0) : 0;
      equips.forEach(it => {
        const isW = it.type === 2;
        const cur = isW ? p.weapon === it.id : p.armor === it.id;
        const diff = (it.val || 0) - (isW ? wpnBonus : curArmBonus);
        const diffTxt = cur ? '已装备' : (diff > 0 ? `较当前 +${diff}` : (diff < 0 ? `较当前 ${diff}` : '与当前持平'));
        const other = (g.party || []).find(m => m.id !== p.id && (isW ? m.weapon === it.id : m.armor === it.id));
        const wearTag = other ? ` · ${other.name}佩戴中` : '';
        items.push(Object.assign({
          label: it.name + (cur ? '（已装备）' : ''),
          sub: (isW ? `攻 +${it.val}` : `防 +${it.val}`) + ` · ${diffTxt}${wearTag}`,
          value: it, desc: it.desc
        }, this.getItemIconMeta(it)));
      });
      if (p.weapon) items.push({ label: `卸下当前兵器（${wpn}）`, value: 'unequip_w', desc: '清空当前兵器栏' });
      if (p.armor) items.push({ label: `卸下当前防具（${arm}）`, value: 'unequip_a', desc: '清空当前防具栏' });
      items.push({ label: '返回', value: 'back' });
      return this.openMenu({ title: `${p.name} · 状态与装备`, items }).then(it => {
        if (it === 'unequip_w') {
          p.weapon = 0; p.weaponBonus = null; p.weaponLabel = null;
          FS.Audio.sfx('cursor'); g.updateHUD(); g.saveNow();
          this.toast(`${p.name} 已卸下兵器`);
          return this.openEquipMenu(g, p);
        }
        if (it === 'unequip_a') {
          p.armor = 0;
          FS.Audio.sfx('cursor'); g.updateHUD(); g.saveNow();
          this.toast(`${p.name} 已卸下防具`);
          return this.openEquipMenu(g, p);
        }
        if (it && it.id) {
          const isW = it.type === 2;
          const ownCnt = g.inv[String(it.id)] || 0;
          const allRoster = (g.party || []).concat(g.partyReserve || []);
          const otherWearers = allRoster.filter(m => m && m.id !== p.id && (isW ? m.weapon === it.id : m.armor === it.id));
          let swappedFrom = null;
          if (otherWearers.length >= ownCnt && otherWearers.length > 0) {
            swappedFrom = otherWearers[0];
            if (isW) { swappedFrom.weapon = 0; swappedFrom.weaponBonus = null; swappedFrom.weaponLabel = null; }
            else swappedFrom.armor = 0;
          }
          if (isW) { p.weapon = it.id; p.weaponBonus = null; p.weaponLabel = null; } else p.armor = it.id;
          FS.Audio.sfx('item');
          g.updateHUD(); g.saveNow();
          this.toast(swappedFrom ? `${p.name} 换上了 ${it.name}（已从 ${swappedFrom.name} 卸下）` : `${p.name} 已装备：${it.name}`);
          return this.openEquipMenu(g, p);
        }
        return this.openFieldMenu(g);
      });
    },

    openFieldMagicMenu(g) {
      const party = g.party || [g.player];
      const castables = [];
      const skLib = FS.SKILL_LIBRARY || {};
      const mpOf = (id, fb) => (skLib[id] && typeof skLib[id].mpCost === 'number') ? skLib[id].mpCost : fb;
      for (const m of party) {
        const skills = m.skills || [];
        if (skills.includes('tiShen')) { const c = mpOf('tiShen', 6); castables.push({ caster: m, id: 'tiShen', name: '提神术', mpCost: c, target: 'ally', desc: `${m.name} 施展：耗 ${c} MP，回复一名队友气血` }); }
        if (skills.includes('jieDu')) { const c = mpOf('jieDu', 3); castables.push({ caster: m, id: 'jieDu', name: '解毒术', mpCost: c, target: 'ally', desc: `${m.name} 施展：耗 ${c} MP，解除一名队友的中毒状态` }); }
        if (skills.includes('qiangShen')) { const c = mpOf('qiangShen', 18); castables.push({ caster: m, id: 'qiangShen', name: '强神术', mpCost: c, target: 'all', desc: `${m.name} 施展：耗 ${c} MP，为全队回复气血` }); }
        if (skills.includes('ganLuShu')) { const c = mpOf('ganLuShu', 14); castables.push({ caster: m, id: 'ganLuShu', name: '回春甘露', mpCost: c, target: 'all', curePoison: true, desc: `${m.name} 施展：耗 ${c} MP，全队回血并解除中毒` }); }
      }
      const items = castables.length ? castables.map(c => Object.assign({
        label: `${c.caster.name} · ${c.name}`,
        right: `MP ${c.mpCost}（余 ${c.caster.mp || 0}）`,
        disabled: (c.caster.mp || 0) < c.mpCost || c.caster.hp <= 0,
        value: c, desc: c.desc
      }, this.getSkillIconMeta(c.id))) : [{ label: '（当前队伍尚未习得野外疗伤法术，小龙女/姜子牙入队后解锁）', disabled: true, value: null }];
      items.push({ label: '返回', value: 'back' });
      return this.openMenu({ title: '野外法术疗伤', items }).then(async c => {
        if (!c || c === 'back') return this.openFieldMenu(g);
        if (c.target === 'all') {
          c.caster.mp = Math.max(0, (c.caster.mp || 0) - c.mpCost);
          const heal = Math.round((c.id === 'ganLuShu' ? 20 : 24) + (c.caster.lv || 10) * (c.id === 'ganLuShu' ? 2.6 : 3.4));
          for (const m of party) if (m.hp > 0) {
            m.hp = Math.min(m.maxHp, m.hp + heal);
            if (c.curePoison) { m.poison = 0; m.poisoned = false; }
          }
          FS.Audio.sfx('heal');
          if (g.heroActor) FS.UI.popDamage(g.heroActor.group.position.clone().add(new THREE.Vector3(0, 0.8, 0)), `全队+${heal}${c.curePoison ? ' 解毒' : ''}`, 'heal');
          g.updateHUD(); g.saveNow();
          this.toast(`${c.caster.name}施展${c.name}：全队气血 +${heal}${c.curePoison ? '并解除中毒' : ''}！`);
          return this.openFieldMagicMenu(g);
        }
        const tItems = party.map(m => ({
          label: `${m.name}（HP ${m.hp}/${m.maxHp}${m.poison || m.poisoned ? ' · 中毒' : ''}）`,
          right: `MP ${m.mp || 0}/${m.maxMp || 0}`,
          value: m
        }));
        tItems.push({ label: '取消', value: null });
        const target = await this.openMenu({ title: `${c.name} · 选择施法对象`, items: tItems });
        if (!target) return this.openFieldMagicMenu(g);
        if (c.id === 'tiShen') {
          if (target.hp >= target.maxHp) { this.toast(`${target.name} 气血已满，无需施法`); return this.openFieldMagicMenu(g); }
          c.caster.mp = Math.max(0, (c.caster.mp || 0) - c.mpCost);
          const heal = Math.round(24 + (c.caster.lv || 6) * 2.2);
          target.hp = Math.min(target.maxHp, target.hp + heal);
          FS.Audio.sfx('heal');
          if (g.heroActor) FS.UI.popDamage(g.heroActor.group.position.clone().add(new THREE.Vector3(0, 0.8, 0)), `+${heal}`, 'heal');
          g.updateHUD(); g.saveNow();
          this.toast(`${c.caster.name}对${target.name}施展提神术：气血 +${heal}！`);
        } else if (c.id === 'jieDu') {
          if (!target.poison && !target.poisoned) { this.toast(`${target.name} 并未中毒`); return this.openFieldMagicMenu(g); }
          c.caster.mp = Math.max(0, (c.caster.mp || 0) - c.mpCost);
          target.poison = 0; target.poisoned = false;
          FS.Audio.sfx('heal');
          g.updateHUD(); g.saveNow();
          this.toast(`${c.caster.name}为${target.name}解毒成功！`);
        }
        return this.openFieldMagicMenu(g);
      });
    },

    openSaveSlotMenu(g, mode) {
      const isSave = mode === 'save';
      const slots = FS.listSaveSlots ? FS.listSaveSlots() : [{ slot: 0, label: '自动存档', data: FS.loadGame(0) }];
      const fmtTime = ts => {
        if (!ts) return '';
        const d = new Date(ts);
        const pad = n => String(n).padStart(2, '0');
        return `${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
      };
      const items = slots.map(sl => {
        if (isSave && sl.slot === 0) return null;
        const d = sl.data;
        if (sl.corrupted) {
          return { label: `${sl.label}（数据损坏）`, right: isSave ? '覆盖修复' : '无法读取', disabled: !isSave, value: sl.slot, desc: isSave ? '点击用当前进度覆盖损坏的存档' : '存档数据已损坏，可在存档菜单中覆盖或清空' };
        }
        if (!d) {
          return { label: `${sl.label}（空）`, right: isSave ? '点击写入' : '无记录', disabled: !isSave, value: sl.slot, desc: isSave ? '将当前队伍、行囊与剧情进度保存到该槽位' : '此存档位为空' };
        }
        const partyArr = Array.isArray(d.party) && d.party.length ? d.party : (d.player ? [d.player] : []);
        const p0 = partyArr[0] || {};
        const names = partyArr.map(m => m.name).join('·') || '哪吒';
        const mName = d.mapName || (D.maps[String(d.mapId)] ? D.maps[String(d.mapId)].name : ('地图#' + d.mapId));
        return {
          label: `${sl.label} · ${mName}（Lv.${p0.lv || 1}）`,
          sub: `${d.chapterLabel || '主线冒险'} · ${names} · ${p0.money || 0}两`,
          right: fmtTime(d.savedAt) || '已存',
          value: sl.slot,
          desc: isSave ? '点击覆盖此存档位' : '点击读取此存档位'
        };
      }).filter(Boolean);
      const hasAnyFilled = slots.some(sl => sl.slot >= 1 && (sl.data || sl.corrupted));
      if (isSave && hasAnyFilled) {
        items.push({ label: '清空某个手动存档位…', right: '删除', value: 'delete_mode', desc: '选择一个手动存档位并清除其数据' });
      }
      items.push({ label: '返回', value: 'back' });
      return this.openMenu({
        title: isSave ? '保存进度 · 选择存档位' : '读取进度 · 选择存档位',
        foot: isSave ? '自动存档位在切图/战后自动更新，手动存档位可长期保留' : '包含自动存档与 3 个手动存档位',
        items
      }).then(slot => {
        if (slot === 'back' || slot == null) return this.openFieldMenu(g);
        if (slot === 'delete_mode') {
          const delItems = slots.filter(sl => sl.slot >= 1 && (sl.data || sl.corrupted)).map(sl => ({
            label: `删除 ${sl.label}` + (sl.corrupted ? '（损坏）' : ''), value: sl.slot, desc: '确认清空该存档位（不可撤销）'
          }));
          delItems.push({ label: '取消', value: 'back' });
          return this.openMenu({ title: '选择要清空的存档位', items: delItems }).then(ds => {
            if (ds && ds !== 'back' && FS.deleteSaveSlot) {
              FS.deleteSaveSlot(ds);
              this.toast(`已清空存档位 ${ds}`);
            }
            return this.openSaveSlotMenu(g, 'save');
          });
        }
        if (isSave) {
          g.saveNow(true, slot);
          return this.openSaveSlotMenu(g, 'save');
        }
        g.loadSaved(slot);
      });
    },

    openFieldItemMenu(g) {
      const list = [];
      for (const [id, num] of Object.entries(g.inv)) {
        const it = D.items[id];
        if (!it || num <= 0 || (it.type !== 0 && it.type !== 1)) continue;
        list.push(Object.assign({ label: it.type === 1 ? `【秘宝】${it.name}` : it.name, right: `×${num}`, value: it, desc: it.desc }, this.getItemIconMeta(it)));
      }
      list.push({ label: '返回', value: null });
      return this.openMenu({ title: '使用道具 / 秘宝', items: list }).then(async it => {
        if (it && it.id) {
          let targetMember = g.player;
          if (it.type === 0 && it.id !== 100 && g.party && g.party.length > 1) {
            const tItems = g.party.map(m => ({
              label: `${m.name}（HP ${m.hp}/${m.maxHp} · MP ${m.mp || 0}/${m.maxMp || 0}${m.poison || m.poisoned ? ' · 中毒' : ''}）`,
              value: m
            }));
            tItems.push({ label: '取消', value: null });
            targetMember = await this.openMenu({ title: `使用 ${it.name} · 选择队员`, items: tItems });
            if (!targetMember) return this.openFieldItemMenu(g);
          }
          await applyConsumable(g, it, true, targetMember);
          // 秘宝使用可能打开传送或对话流程，不再强行重开旧道具列表
          if (it.type === 1) { g.updateHUD(); return; }
          if (g.inv[it.id] > 0) return this.openFieldItemMenu(g);
        }
        if (it && !it.id) return this.openFieldMenu(g);
      });
    },

    openShop(g, stock, title) {
      const items = stock.filter(id => D.items[String(id)] && D.items[String(id)].price > 0).map(id => {
        const it = D.items[String(id)];
        const kind = it.type === 2 ? `攻+${it.val}` : it.type === 3 ? `防+${it.val}` : '道具';
        return Object.assign({ label: it.name, sub: kind, right: `${it.price} 两`, value: it, desc: it.desc }, this.getItemIconMeta(it));
      });
      items.push({ label: '买好了（离开）', value: 'leave' });
      return this.openMenu({
        title: title || '商店', foot: `持有银两：${g.player.money} 两`, cancellable: true,
        items
      }).then(v => {
        if (!v || v === 'leave') return;
        const it = v;
        if (!isFinite(g.player.money) || g.player.money < it.price) {
          FS.Audio.sfx('cursor');
          this.toast('银两不够了！');
        } else {
          g.player.money -= it.price;
          g.addItem(it.id, 1);
          // FC 原版购装即穿：更优兵器/防具自动装备给哪吒（兼容旧 eq 逻辑）
          let equippedNow = false;
          if (it.type === 2 && it.eq) {
          const curVal = g.player.weaponBonus != null ? g.player.weaponBonus : (g.player.weapon && D.items[String(g.player.weapon)] ? (D.items[String(g.player.weapon)].val || 0) : -1);
          if (it.val >= curVal) { g.player.weapon = it.id; g.player.weaponBonus = null; g.player.weaponLabel = null; equippedNow = true; }
          } else if (it.type === 3 && !/靴|鞋|履/.test(it.name || '')) {
            const curA = g.player.armor && D.items[String(g.player.armor)] ? (D.items[String(g.player.armor)].val || 0) : -1;
            if (it.val >= curA) { g.player.armor = it.id; equippedNow = true; }
          }
          g.player.qs = g.player.qs || { bought: 0, wins: 0 };
          g.player.qs.bought = (g.player.qs.bought || 0) + 1;
          FS.Audio.sfx('item');
          g.updateHUD();
          this.toast(equippedNow ? `买下并装备 ${it.name}！` : `买下 ${it.name}`);
          g.saveNow();
        }
        return this.openShop(g, stock, title);
      });
    },

    openTeleportMenu(g) {
      const GD = window.GAMEDATA || D;
      const maps = Object.values(D.maps);
      // 优先使用原版进门传送落点作为每个地图的默认落点，保证落在门口走道上
      const arrivals = {};
      const warpsAll = GD.warps || {};
      for (const cur in warpsAll) {
        for (const w of warpsAll[cur]) if (w.to && !arrivals[w.to]) arrivals[w.to] = [w.tx, w.ty];
      }
      const catOf = (m) => {
        const d = m.desc || '';
        if (m.type === 1 || /^世界地图/.test(d)) return ['world', '世界地图', 1];
        if (/村$|镇$/.test(d)) return ['town', '村镇城镇', 0];
        if (/民房|武器店|防具店|百货店|客栈|医馆|谷仓|内室|屋内/.test(d)) return ['room', '室内建筑', 3];
        return ['dungeon', '迷宫关卡', 2];
      };
      const items = maps.map(m => {
        const [cat, catName, prio] = catOf(m);
        const mp = (window.MAPDATA && window.MAPDATA[m.id]) || {};
        let tx, ty;
        if (arrivals[m.id]) { tx = arrivals[m.id][0]; ty = arrivals[m.id][1]; }
        else if (m.hx || m.hy) { tx = m.hx; ty = m.hy; }
        else { tx = Math.floor((mp.w || 32) / 2); ty = Math.floor((mp.h || 32) / 2); }
        return { label: m.desc || ('地图 ' + m.id), sub: `【${catName}】#${m.id}`, cat, prio, value: { map: m.id, tx, ty } };
      });
      const hot = ['陈塘村', '平安村', '捕鱼村', '九龙镇', '佳东镇', '世界地图15', '世界地图16'];
      items.sort((a, b) => {
        const ha = hot.indexOf(a.label), hb = hot.indexOf(b.label);
        return ((ha >= 0 ? ha : 100 + a.prio) - (hb >= 0 ? hb : 100 + b.prio)) || String(a.sub).localeCompare(String(b.sub), 'zh');
      });
      return this.openMenu({
        title: '神行术 · 全图传送',
        hint: '共 ' + maps.length + ' 张地图全开放',
        filterable: true, wide: true, defaultCat: 'all', items,
        foot: `可搜索地名或点上方分类筛选，共 ${maps.length} 张地图 · 点击目标即刻神行到达`
      }).then(v => {
        if (v && v.map) return g.teleportToMap(v.map, v.tx, v.ty, 5, true);
      });
    },

    openBestiaryMenu(g, filter) {
      filter = filter || 'all';
      const book = (g.bestiary && typeof g.bestiary === 'object') ? g.bestiary : {};
      const entries = Object.values(book);
      const totalDb = Object.keys(D.monsters || {}).length || 174;
      const seenCount = entries.length;
      const defeatedCount = entries.filter(r => (r.defeated || 0) > 0).length;
      const bossCount = entries.filter(r => r.isBoss).length;

      const items = [
        {
          label: `切换筛选：${filter === 'all' ? '已收录全部' : filter === 'boss' ? '仅妖王 Boss' : '未收录图鉴一览'}`,
          right: `已遇 ${seenCount}/${totalDb} · 击破 ${defeatedCount}`,
          value: '__toggle__',
          desc: `当前收录 ${seenCount} 种妖魔（含 ${bossCount} 位 Boss），点击切换筛选视图`
        }
      ];

      if (filter === 'missing') {
        const seenIds = new Set(entries.map(r => r.monsterId ? String(r.monsterId) : ''));
        const missing = Object.entries(D.monsters || {}).filter(([id]) => !seenIds.has(String(id))).slice(0, 60);
        if (!missing.length) {
          items.push({ label: '恭喜！全部原版妖魔均已收录完毕！', disabled: true });
        } else {
          missing.forEach(([id, md]) => {
            items.push({
              label: `??? · #${id} ${md.name}`,
              sub: `HP ${md.hp} · 攻 ${md.atk} · 防 ${md.def}`,
              right: '未遭遇',
              disabled: true,
              desc: `原版妖魔档案（尚未遭遇）：击败可获经验 ${md.exp}、银两 ${md.money} 两`
            });
          });
        }
      } else {
        const list = entries
          .filter(r => filter !== 'boss' || r.isBoss)
          .sort((a, b) => (b.isBoss ? 1 : 0) - (a.isBoss ? 1 : 0) || (b.hp || 0) - (a.hp || 0));
        if (!list.length) {
          items.push({ label: filter === 'boss' ? '（尚未遭遇任何妖王 Boss）' : '（图鉴暂空：进入战斗即可自动收录遭遇的妖魔）', disabled: true });
        } else {
          list.forEach(r => {
            const iconUrl = r.res ? ('assets/monster/' + r.res + '.png') : null;
            items.push(Object.assign({
              label: (r.isBoss ? '♛ ' : '') + r.name,
              sub: `HP ${r.hp} · 攻 ${r.atk} · 防 ${r.def} · 经验 ${r.exp} · 银两 ${r.money}`,
              right: `遇 ${r.seen || 0} / 破 ${r.defeated || 0}`,
              value: r,
              desc: `${r.isBoss ? '【妖王 Boss】' : '【妖魔】'}${r.name} ｜ 基础气血 ${r.hp}、攻击 ${r.atk}、防御 ${r.def} ｜ 累计遭遇 ${r.seen || 0} 次，击破 ${r.defeated || 0} 次`
            }, iconUrl ? { iconUrl } : {}));
          });
        }
      }
      items.push({ label: '返回', value: 'back' });
      return this.openMenu({
        title: '封神妖魔图鉴',
        foot: `总收录 ${seenCount}/${totalDb}（击破 ${defeatedCount} · Boss ${bossCount}）`,
        items
      }).then(v => {
        if (v === '__toggle__') {
          const next = filter === 'all' ? 'boss' : (filter === 'boss' ? 'missing' : 'all');
          return this.openBestiaryMenu(g, next);
        }
        if (v && v !== 'back') return this.openBestiaryMenu(g, filter);
        return this.openFieldMenu(g);
      });
    },

    openSettings(g) {
      const post = g.post.params;
      const curStyle = (FS.STYLE_PRESETS[FS.stylePresetId] || FS.STYLE_PRESETS.octopath).label;
      const fmtQ = { high: '高（MSAA+高分辨率）', mid: '中', low: '低（省电流畅）' }[g.quality] || '高';
      const bloomLv = post.bloomStrength < 0.05 ? '关闭' : post.bloomStrength < 0.45 ? '柔和' : post.bloomStrength < 0.8 ? '标准' : '绚烂';
      const dofLv = post.dofAmount < 0.05 ? '关闭' : post.dofAmount < 0.8 ? '柔和' : post.dofAmount < 1.4 ? '标准' : '强烈微缩感';
      const tpMode = { auto: '自动（手机显示）', on: '强制显示', off: '隐藏' }[FS.touchPadMode || 'auto'];
      return this.openMenu({
        title: '画面与音效设置',
        items: [
          { label: `画风预设：${curStyle}`, value: 'style', desc: '一键切换光照、调色、泛光、景深与氛围光柱的整体美术风格' },
          { label: `战斗难度：${(FS.getDifficulty && FS.getDifficulty().label) || '经典原味'}`, value: 'difficulty', desc: (FS.getDifficulty && FS.getDifficulty().desc) || '调整敌方属性与经验银两倍率（随时可切）' },
          { label: `画质档位：${fmtQ}`, value: 'quality' },
          { label: `泛光 Bloom：${bloomLv}`, value: 'bloom' },
          { label: `景深模糊 DOF：${dofLv}`, value: 'dof' },
          { label: `触屏虚拟按键：${tpMode}`, value: 'touchpad' },
          { label: `背景音乐：${FS.Audio.musicOn ? '开启' : '关闭'}`, value: 'music' },
          { label: `战斗与界面音效：${FS.Audio.sfxOn ? '开启' : '关闭'}`, value: 'sfx' },
          { label: '返回', value: 'back' }
        ]
      }).then(v => {
        if (v === 'style') {
          return this.openMenu({
            title: '选择画风预设', foot: '所有预设都保留像素顶面 + 3D 光影 + 景深泛光，只调整色调与氛围',
            items: Object.keys(FS.STYLE_PRESETS).map(k => ({
              label: FS.STYLE_PRESETS[k].label + (FS.stylePresetId === k ? '（当前）' : ''), value: k,
              desc: k === 'octopath' ? '暖金主光 + 冷青暗部 + 琥珀灯火与柔和泛光' : k === 'golden' ? '夕阳橙金斜照 + 暖尘光柱 + 浓郁暖色泛光' : k === 'mystic' ? '幽蓝月光 + 青色鬼火 + 强景深，适合龙宫与夜探' : '接近原版明亮配色，对比清晰、泛光柔和'
            }))
          }).then(pk => {
            if (pk) g.setStylePreset(pk);
            return this.openSettings(g);
          });
        }
        if (v === 'difficulty') {
          const curId = FS.getDifficultyId ? FS.getDifficultyId() : 'normal';
          const keys = Object.keys(FS.DIFFICULTY_PRESETS || {});
          return this.openMenu({
            title: '选择战斗难度',
            foot: '难度设置立即生效并自动保存，随时可切换',
            items: keys.map(k => {
              const d = FS.DIFFICULTY_PRESETS[k];
              return { label: d.label + (curId === k ? '（当前）' : ''), value: k, desc: d.desc };
            })
          }).then(dk => {
            if (dk && FS.setDifficulty) {
              const d = FS.setDifficulty(dk);
              this.toast(`战斗难度已切换为「${d.label}」`);
            }
            return this.openSettings(g);
          });
        }
                if (v === 'quality') g.cycleQuality();
        else if (v === 'bloom') {
          post.bloomStrength = post.bloomStrength < 0.05 ? 0.35 : post.bloomStrength < 0.45 ? 0.62 : post.bloomStrength < 0.8 ? 1.0 : 0;
          FS.userBloomStrength = post.bloomStrength;
          try { localStorage.setItem('fsb_bloom_strength', String(post.bloomStrength)); } catch (e) {}
        }
        else if (v === 'dof') {
          post.dofAmount = post.dofAmount < 0.05 ? 0.5 : post.dofAmount < 0.8 ? 1.0 : post.dofAmount < 1.4 ? 1.8 : 0;
          FS.userDofAmount = post.dofAmount;
          try { localStorage.setItem('fsb_dof_amount', String(post.dofAmount)); } catch (e) {}
        }
        else if (v === 'music') g.toggleMusic();
        else if (v === 'sfx') {
          const on = FS.Audio.toggleSfx();
          this.toast(on ? '音效已开启' : '音效已静音');
        }
        else if (v === 'touchpad') {
          const order = ['auto', 'on', 'off'];
          FS.touchPadMode = order[(order.indexOf(FS.touchPadMode || 'auto') + 1) % order.length];
          try { localStorage.setItem('fsb_touchpad_mode', FS.touchPadMode); } catch (e) {}
          if (FS.applyTouchPadVisibility) FS.applyTouchPadVisibility();
        }
        if (v && v !== 'back') return this.openSettings(g);
      });
    },

    openHelp() {
      return this.openMenu({
        title: '试玩版操作与玩法',
        items: [
          { label: '移动：WASD / 方向键（随镜头方向智能换算）', disabled: true },
          { label: '交谈·宝箱·瓦罐：空格 / 回车 / E', disabled: true },
          { label: '旋转视角：Q / R 键，或用鼠标左键/右键拖动画面', disabled: true },
          { label: '缩放镜头：鼠标滚轮 ｜ F 重置镜头', disabled: true },
          { label: '打怪：电脑按 B；或点右上「菜单 / 设置」展开后点「打怪」；手机可点右下红「战」按钮', disabled: true },
          { label: '战斗操作：点菜单按钮即可；「自动战斗」解放双手，旁边「2x 倍速」可加快动画与结算', disabled: true },
          { label: 'T 打开神行传送；C 切换镜头高度；Esc 或 H 展开/收起右上折叠菜单', disabled: true },
          { label: '剧情提示：开局去内堂找李靖与殷氏交谈，去右侧房间开宝箱拿小刀，从南门 (9,30) 离开陈塘关前往世界地图与陈塘村', disabled: true, desc: '商店街在陈塘村：进武器店/防具店/百货店找老板买东西；客栈可花 10 两住店回满气血' },
          { label: '返回', value: 'back' }
        ]
      });
    },

    // ---------------- 小地图 ----------------
    buildMinimapBase(world) {
      const c = this.mmStatic;
      const size = 168;
      c.width = size; c.height = size;
      const g = c.getContext('2d');
      g.fillStyle = '#0b0e14'; g.fillRect(0, 0, size, size);
      const scale = Math.min(size / world.w, size / world.h);
      const offX = (size - world.w * scale) / 2, offY = (size - world.h * scale) / 2;
      this.mmScale = scale; this.mmOffX = offX; this.mmOffY = offY;
      for (let y = 0; y < world.h; y++) {
        for (let x = 0; x < world.w; x++) {
          const i = y * world.w + x;
          if (world.walk[i]) {
            g.fillStyle = world.enc[i] ? '#3c4d32' : '#5b5340';
          } else if (world.wet[i]) {
            g.fillStyle = '#1d3f63';
          } else {
            g.fillStyle = '#211d24';
          }
          g.fillRect(offX + x * scale, offY + y * scale, Math.ceil(scale), Math.ceil(scale));
        }
      }
    },

    drawMinimap(g) {
      if (!g.world) return;
      const c = $('minimap');
      const ctx = c.getContext('2d');
      ctx.drawImage(this.mmStatic, 0, 0);
      const s = this.mmScale || 1, ox = this.mmOffX || 0, oy = this.mmOffY || 0;
      const toX = wx => ox + (wx - g.world.ox) * s;
      const toZ = wz => oy + (wz - g.world.oz) * s;
      // 传送点
      ctx.fillStyle = '#5bc8ff';
      for (const w of (D.warps[String(g.mapId)] || [])) {
        ctx.fillRect(toX(w.x + 0.5 + g.world.ox) - 2, toZ(w.y + 0.5 + g.world.oz) - 2, 4, 4);
      }
      // NPC
      ctx.fillStyle = '#ffe066';
      for (const n of g.npcs) {
        if (!n.actor) continue;
        ctx.fillRect(toX(n.actor.group.position.x) - 1.5, toZ(n.actor.group.position.z) - 1.5, 3, 3);
      }
      // 未开启宝箱（醒目橙红方块白边）与未拾取隐藏宝物（青色小点）
      ctx.strokeStyle = '#fff4d2'; ctx.lineWidth = 1;
      ctx.fillStyle = '#ff5f1f';
      for (const c of g.chests) {
        if (c.obj && c.obj.opened) continue;
        const cx = toX(c.x) - 3.5, cy = toZ(c.z) - 3.5;
        ctx.fillRect(cx, cy, 7, 7); ctx.strokeRect(cx, cy, 7, 7);
      }
      ctx.fillStyle = '#5ef2cf';
      for (const h of g.hiddens) {
        if (h.obj && h.obj.taken) continue;
        ctx.fillRect(toX(h.x) - 2, toZ(h.z) - 2, 4, 4);
      }
      // 任务目标点（金色圆环标记）
      if (window.FS && FS.Quest && FS.Quest.questTargetWorld) {
        const qx = toX(FS.Quest.questTargetWorld.x), qy = toZ(FS.Quest.questTargetWorld.z);
        ctx.strokeStyle = '#ffd24a'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(qx, qy, 6, 0, Math.PI * 2); ctx.stroke();
      }
      // 玩家
      if (g.heroActor) {
        const px = toX(g.heroActor.group.position.x), py = toZ(g.heroActor.group.position.z);
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(px, py, 3.2, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#ff4b3e'; ctx.lineWidth = 1.5; ctx.stroke();
      }
    }
  };

  function isUsableInBattle(it) {
    return /hp|恢复|提神|香草|龟龄/i.test(it.desc) || [93, 94, 95, 96, 97, 98, 99].includes(it.id);
  }

  function applyConsumable(g, it, fieldUse, targetMember) {
    // type=1 秘宝委托 StoryEvents（永不消耗秘宝本身）
    if (it.type === 1) {
      if (FS.StoryEvents && FS.StoryEvents.onUseKeyItem) return FS.StoryEvents.onUseKeyItem(it.id, { game: g, fieldUse: !!fieldUse, inBattle: !fieldUse, member: targetMember || g.player });
      g.ui.toast('秘宝此处无法使用（不会消耗）');
      return Promise.resolve(false);
    }
    const p = targetMember || g.player;
    const desc = it.desc || '';
    let used = false;
    const mHp = desc.match(/恢复\s*hp\s*加\s*(\d+)/i) || desc.match(/恢复\s*hp\s*(\d+)/i);
    const mMp = desc.match(/恢复\s*mp\s*(\d+)/i);
    let actorPos = g.heroActor ? g.heroActor.group.position : new THREE.Vector3();
    if (!fieldUse && g.battle && g.battle.active && g.battle.allies) {
      const bu = g.battle.allies.find(u => u && u.m === p);
      if (bu && bu.actor && bu.actor.group) actorPos = bu.actor.group.position;
    } else if (fieldUse && p !== g.player && g.partyFollowers) {
      const fl = g.partyFollowers.find(f => f && f.member === p && f.actor && f.actor.group);
      if (fl) actorPos = fl.actor.group.position;
    }

    if (it.id === 143 || (p.hp <= 0 && it.id === 143)) {
      p.hp = p.maxHp; p.mp = p.maxMp; p.qi = 10; used = true;
    } else if (p.hp <= 0) {
      g.ui.toast(`${p.name} 已力竭，普通药品无法恢复`, 2200);
      return Promise.resolve(false);
    } else if (/恢复满\s*hp/i.test(desc)) {
      p.hp = p.maxHp; p.qi = 10; used = true;
    } else if (mHp) {
      const heal = +mHp[1];
      p.hp = Math.min(p.maxHp, p.hp + heal); used = true;
      FS.UI.popDamage(actorPos, '+' + heal, 'heal');
    } else if (it.id === 96) {
      p.hp = fieldUse ? p.maxHp : Math.min(p.maxHp, p.hp + 2000); used = true;
      FS.UI.popDamage(actorPos, '回满!', 'heal');
    }

    if (mMp || it.id === 97 || it.id === 98) {
      const mpGain = mMp ? +mMp[1] : (it.id === 97 ? 30 : 100);
      p.mp = Math.min(p.maxMp || 0, (p.mp || 0) + mpGain);
      p.qi = Math.min(10, (p.qi || 0) + Math.round(mpGain / 15));
      used = true;
      FS.UI.popDamage(actorPos.clone().add(new THREE.Vector3(0, 0.4, 0)), `MP+${mpGain}`, 'heal');
    }
    if (it.id === 105 || /解毒|从中毒状态中康复/.test(desc)) {
      p.poison = 0; p.poisoned = false;
      used = true;
      FS.UI.popDamage(actorPos, '解毒', 'heal');
    }
    if (it.id === 100) {
      g.noEncUntil = performance.now() + 60000;
      g.ui.toast('净水护体：60 秒内不会遇敌');
      used = true;
    }
    if (!used) {
      g.ui.toast('现在使用这个没有效果');
      return Promise.resolve(false);
    }
    g.consumeItem(it.id, 1);
    FS.Audio.sfx('heal');
    g.updateHUD();
    g.saveNow();
    return Promise.resolve(true);
  }

  function InputHook(game) {
    FS.Input.onKey = function (key, ev) {
      // 搜索输入框聚焦时不拦截按键（空格/Esc 除外让输入框正常工作）
      if (document.activeElement && (document.activeElement.tagName === 'INPUT' || document.activeElement.tagName === 'TEXTAREA')) {
        if (key === 'esc' && document.activeElement.blur) document.activeElement.blur();
        return;
      }
      FS.Audio.unlock();
      const ui = FS.UI, b = game.battle;
      // 对话进行中
      if (ui.dlg) {
        const dirKey = key === 'up' || key === 'down' || key === 'left' || key === 'right';
        if (key === 'space' || key === 'interact' || (dirKey && (!ev || !ev.repeat))) {
          const now = performance.now();
          if (!dirKey || now - (ui._lastDirDlgT || 0) > 320) {
            ui._lastDirDlgT = now;
            ui.advanceDialog();
          }
        }
        return;
      }
      // 菜单进行中
      if (ui.menu) {
        ui.onMenuKey(key);
        return;
      }
      // 战斗
      if (game.state === 'battle') {
        if (b) b.onKey(key);
        return;
      }
      if (game.state !== 'field') return;
      if (ui.hudFoldOpen && (key === 'esc' || key === 'help')) {
        ui.toggleHudFold(false);
        return;
      }
      switch (key) {
        case 'space':
        case 'interact':
          game.interact(); break;
        case 'esc':
          ui.toggleHudFold(); break;
        case 'tele':
          game.ui.openTeleportMenu(game); break;
        case 'battle':
          game.triggerEncounter(true); break;
        case 'music':
          game.toggleMusic(); break;
        case 'help':
          game.ui.toggleHudFold(); break;
        case 'camHeight':
          game.cycleCamHeight(); break;
        case 'camReset':
          game.camYaw = Math.PI * 0.15; game.camDist = 23.5; game.camPitch = 0.61; break;
        case 'KeyC':
          game.cycleCamHeight(); break;
        default:
          if (key === 'Digit0') game.cycleCamHeight();
      }
    };
  }
})();
