/* 核心工具：命名空间、数学、输入、音频、存档 */
(function () {
  'use strict';
  const FS = window.FS = {};
  FS.DATA = window.GAMEDATA;
  FS.MAPDATA = window.MAPDATA = window.MAPDATA || {};
  FS.clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  FS.lerp = (a, b, t) => a + (b - a) * t;
  FS.damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
  FS.rand = (a, b) => a + Math.random() * (b - a);
  FS.randInt = (a, b) => Math.floor(FS.rand(a, b + 1));
  FS.pick = arr => arr[Math.floor(Math.random() * arr.length)];
  FS.hash2 = function (x, y) {
    let h = (x * 374761393 + y * 668265263) ^ 0x5bf03635;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  };

  // base64 -> Uint8Array
  FS.b64ToBytes = function (b64) {
    const bin = atob(b64);
    const n = bin.length;
    const u = new Uint8Array(n);
    for (let i = 0; i < n; i++) u[i] = bin.charCodeAt(i);
    return u;
  };
  FS.b64ToU16 = function (b64) {
    const u = FS.b64ToBytes(b64);
    return new Uint16Array(u.buffer, u.byteOffset, u.length >> 1);
  };

  // 方向: 5=up, 6=down, 7=left, 8=right
  FS.DIR_KEY = { 5: 'up', 6: 'down', 7: 'left', 8: 'right' };
  FS.DIR_VEC = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
  FS.KEY_TO_DIR = { up: 5, down: 6, left: 7, right: 8 };

  // ---------------- 输入 ----------------
  const Input = FS.Input = {
    down: {},
    pressed: {},
    axisX: 0,
    axisY: 0,
    onAction: null,
    onMenu: null,
    init() {
      window.addEventListener('keydown', e => {
        if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) {
          if (e.key === 'Escape' && this.onKey) this.onKey('esc', e);
          return;
        }
        if (e.repeat) return;
        const code = e.code || e.key || '';
        const k = this.norm(code === ' ' ? 'Space' : code);
        this.down[k] = true;
        this.pressed[k] = true;
        if (['up', 'down', 'left', 'right', 'space'].includes(k)) e.preventDefault();
        if (this.onKey) this.onKey(k, e);
      });
      window.addEventListener('keyup', e => {
        const code = e.code || e.key || '';
        this.down[this.norm(code === ' ' ? 'Space' : code)] = false;
      });
      window.addEventListener('blur', () => { this.down = {}; });
      // 触屏
      try { FS.touchPadMode = localStorage.getItem('fsb_touchpad_mode') || 'auto'; } catch (e) { FS.touchPadMode = 'auto'; }
      FS.applyTouchPadVisibility = function (forceVisible) {
        const tp = document.getElementById('touch-pad');
        if (!tp) return;
        const mode = FS.touchPadMode || 'auto';
        const coarse = (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || 'ontouchstart' in window;
        const autoShow = coarse || window.innerWidth < 860;
        const show = forceVisible !== undefined ? forceVisible : (mode === 'on' || (mode === 'auto' && autoShow));
        tp.classList.toggle('hidden', !show);
      };
      FS.applyTouchPadVisibility();
      window.addEventListener('touchstart', () => {
        this.unlock();
        if (AudioSys.bgm && AudioSys.musicOn && AudioSys.bgm.paused) AudioSys.bgm.play().catch(() => {});
      }, { passive: true });
      const tb = document.getElementById('touch-battle');
      if (tb) {
        tb.addEventListener('touchstart', e => { e.preventDefault(); AudioSys.unlock(); if (window.Game) window.Game.triggerEncounter(true); }, { passive: false });
        tb.addEventListener('click', e => { e.stopPropagation(); AudioSys.unlock(); if (window.Game) window.Game.triggerEncounter(true); });
      }
      document.querySelectorAll('#touch-pad .dpad button').forEach(b => {
        const map = { up: 'up', down: 'down', left: 'left', right: 'right' };
        const k = map[b.dataset.k];
        const st = e => {
          e.preventDefault();
          // 对话开着时按虚拟十字键直接推进对话，不缓存移动方向（避免关完对话突然冲出）
          if (window.FS && FS.UI && FS.UI.dlg && this.onKey) { this.onKey(k, { repeat: false }); return; }
          this.down[k] = true;
        };
        const en = e => { e.preventDefault(); this.down[k] = false; };
        b.addEventListener('touchstart', st, { passive: false });
        b.addEventListener('touchend', en, { passive: false });
        b.addEventListener('touchcancel', en, { passive: false });
        b.addEventListener('mousedown', st);
        b.addEventListener('mouseup', en);
        b.addEventListener('mouseleave', en);
      });
      const ta = document.getElementById('touch-act');
      ta.addEventListener('touchstart', e => { e.preventDefault(); if (this.onKey) this.onKey('space'); }, { passive: false });
      ta.addEventListener('click', () => { if (this.onKey) this.onKey('space'); });
    },
    norm(code) {
      const m = {
        KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down',
        KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
        Space: 'space', Enter: 'space', NumpadEnter: 'space',
        Escape: 'esc', KeyE: 'interact',
        KeyQ: 'rotL', KeyR: 'rotR', KeyC: 'camHeight',
        KeyB: 'battle', KeyT: 'tele', KeyM: 'music', KeyH: 'help', KeyF: 'camReset'
      };
      const alt = { ' ': 'space', Spacebar: 'space', Esc: 'esc', Up: 'up', Down: 'down', Left: 'left', Right: 'right' };
      return m[code] || alt[code] || (alt[code] === undefined ? code : alt[code]);
    },
    getAxis() {
      let x = 0, y = 0;
      if (this.down.left) x -= 1;
      if (this.down.right) x += 1;
      if (this.down.up) y -= 1;
      if (this.down.down) y += 1;
      this.axisX = x; this.axisY = y;
      return [x, y];
    },
    clearPressed() { this.pressed = {}; }
  };

  // ---------------- 音频 ----------------
  const AudioSys = FS.Audio = {
    bgm: null, curBgm: null, curBgmId: null, savedMapBgmId: null,
    musicOn: (function () { try { return localStorage.getItem('fsb_music_on') !== '0'; } catch (e) { return true; } })(),
    sfxOn: (function () { try { return localStorage.getItem('fsb_sfx_on') !== '0'; } catch (e) { return true; } })(),
    unlocked: false, ctx: null,
    unlock() {
      if (!this.ctx) {
        try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {}
      }
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
      if (this.bgm && this.musicOn && this.bgm.paused && this.curBgm) this.bgm.play().catch(() => {});
      this.unlocked = true;
    },
    tone(freq, dur, type, vol, delay, slideTo) {
      if (!this.ctx) return;
      const t0 = this.ctx.currentTime + (delay || 0);
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = type || 'square';
      osc.frequency.setValueAtTime(freq, t0);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol || 0.08, t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g); g.connect(this.ctx.destination);
      osc.start(t0); osc.stop(t0 + dur + 0.02);
    },
    noise(dur, vol, cutoff) {
      if (!this.ctx) return;
      const sr = this.ctx.sampleRate;
      const len = Math.floor(sr * dur);
      const buf = this.ctx.createBuffer(1, len, sr);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = this.ctx.createBufferSource(); src.buffer = buf;
      const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cutoff || 1800;
      const g = this.ctx.createGain(); g.gain.value = vol || 0.14;
      src.connect(f); f.connect(g); g.connect(this.ctx.destination);
      src.start();
    },
    sfx(name) {
      if (!this.sfxOn || !this.unlocked || !this.ctx) return;
      switch (name) {
        case 'cursor': this.tone(880, 0.05, 'square', 0.035); break;
        case 'confirm':
          this.tone(660, 0.07, 'square', 0.05); this.tone(990, 0.1, 'square', 0.05, 0.06); break;
        case 'talk': this.tone(FS.rand(520, 700), 0.03, 'square', 0.018); break;
        case 'hit': this.noise(0.18, 0.2, 2200); this.tone(240, 0.15, 'sawtooth', 0.08, 0, 70); break;
        case 'crit': this.noise(0.26, 0.24, 3200); this.tone(520, 0.25, 'sawtooth', 0.1, 0, 90); break;
        case 'slash': this.noise(0.12, 0.1, 4500); break;
        case 'magic':
          [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.18, 'triangle', 0.09, i * 0.06));
          break;
        case 'heal':
          [523, 659, 784, 1046, 1318].forEach((f, i) => this.tone(f, 0.22, 'sine', 0.12, i * 0.07));
          break;
        case 'item':
          [659, 880, 1175].forEach((f, i) => this.tone(f, 0.16, 'square', 0.06, i * 0.08));
          break;
        case 'levelup':
          [523, 587, 659, 784, 1046, 1318].forEach((f, i) => this.tone(f, 0.22, 'square', 0.07, i * 0.09));
          break;
        case 'warp':
          this.tone(300, 0.5, 'sine', 0.1, 0, 1200); break;
        case 'battle':
          this.noise(0.35, 0.22, 1200); this.tone(160, 0.4, 'sawtooth', 0.12, 0, 55); break;
        case 'victory':
          [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) => this.tone(f, i === 6 ? 0.45 : 0.14, 'square', 0.075, i * 0.12));
          break;
        case 'flee': this.noise(0.2, 0.12, 900); break;
      }
    },
    playBgm(id, force) {
      if (!id) return;
      const name = 'bgm_' + String(id).padStart(3, '0') + '.mp3';
      if (this.curBgm === name && !force) return;
      this.curBgm = name;
      this.curBgmId = +id;
      if (!this.bgm) {
        this.bgm = new Audio();
        this.bgm.loop = true;
        this.bgm.volume = 0.32;
      }
      this.bgm.src = 'assets/audio/' + name;
      if (this.musicOn) this.bgm.play().catch(() => {});
    },
    playBattleBgm(isBoss) {
      if (this.curBgmId && this.curBgmId !== 20 && this.curBgmId !== 21) {
        this.savedMapBgmId = this.curBgmId;
      }
      this.playBgm(isBoss ? 21 : 20);
    },
    restoreMapBgm(fallbackId) {
      const target = this.savedMapBgmId || fallbackId || 2;
      this.savedMapBgmId = null;
      this.playBgm(target);
    },
    toggleMusic() {
      this.musicOn = !this.musicOn;
      try { localStorage.setItem('fsb_music_on', this.musicOn ? '1' : '0'); } catch (e) {}
      if (!this.bgm) return this.musicOn;
      if (this.musicOn) this.bgm.play().catch(() => {}); else this.bgm.pause();
      return this.musicOn;
    },
    toggleSfx() {
      this.sfxOn = !this.sfxOn;
      try { localStorage.setItem('fsb_sfx_on', this.sfxOn ? '1' : '0'); } catch (e) {}
      return this.sfxOn;
    }
  };

  // ---------------- 本地存档（自动槽 0 + 手动槽 1~3，兼容旧版单槽） ----------------
  FS.SAVE_KEY = 'fsb_hd2d_demo_save_v1';
  FS.SAVE_SLOT_KEYS = [
    FS.SAVE_KEY,
    'fsb_hd2d_save_slot_1',
    'fsb_hd2d_save_slot_2',
    'fsb_hd2d_save_slot_3'
  ];
  FS.saveGame = function (state, slot) {
    const idx = (slot >= 1 && slot <= 3) ? slot : 0;
    const payload = Object.assign({}, state, { savedAt: Date.now(), slot: idx });
    try { localStorage.setItem(FS.SAVE_SLOT_KEYS[idx], JSON.stringify(payload)); return true; }
    catch (e) { return false; }
  };
  FS.loadGame = function (slot) {
    if (slot === 'latest') {
      let best = null, bestT = -1;
      for (let i = 0; i < FS.SAVE_SLOT_KEYS.length; i++) {
        const s = FS.loadGame(i);
        if (!s) continue;
        const t = s.savedAt || 0;
        if (t >= bestT) { bestT = t; best = s; }
      }
      return best;
    }
    const idx = (slot >= 1 && slot <= 3) ? slot : 0;
    try { const s = localStorage.getItem(FS.SAVE_SLOT_KEYS[idx]); return s ? JSON.parse(s) : null; }
    catch (e) { return null; }
  };
  FS.deleteSaveSlot = function (slot) {
    const idx = (slot >= 0 && slot <= 3) ? slot : 0;
    try { localStorage.removeItem(FS.SAVE_SLOT_KEYS[idx]); return true; }
    catch (e) { return false; }
  };
  FS.listSaveSlots = function () {
    return FS.SAVE_SLOT_KEYS.map((key, idx) => {
      let raw = null, corrupted = false, s = null;
      try { raw = localStorage.getItem(key); } catch (e) { raw = null; }
      if (raw) {
        try { s = JSON.parse(raw); } catch (e) { corrupted = true; s = null; }
      }
      return { slot: idx, label: idx === 0 ? '自动存档' : ('存档位 ' + idx), data: s, corrupted };
    });
  };

  // v37: 战斗难度档位（持久化于 localStorage，随时可在设置菜单切换）
  FS.DIFFICULTY_PRESETS = {
    story:  { id: 'story',  label: '轻松叙事', desc: '敌方气血×0.75、攻击×0.78，经验与银两×1.25，适合轻松体验全三章剧情', enemyHp: 0.75, enemyAtk: 0.78, enemyDef: 0.90, expMult: 1.25, moneyMult: 1.25 },
    normal: { id: 'normal', label: '经典原味', desc: '贴近原版数值节奏（全倍率 1.0），推荐默认体验', enemyHp: 1.0,  enemyAtk: 1.0,  enemyDef: 1.0,  expMult: 1.0,  moneyMult: 1.0  },
    hard:   { id: 'hard',   label: '封神修罗', desc: '敌方气血×1.35、攻击×1.25、防御×1.15，经验×1.35、银两×1.30，适合硬核策略挑战', enemyHp: 1.35, enemyAtk: 1.25, enemyDef: 1.15, expMult: 1.35, moneyMult: 1.30 }
  };
  FS.getDifficultyId = function () {
    try {
      const id = localStorage.getItem('fsb_difficulty');
      if (id && FS.DIFFICULTY_PRESETS[id]) return id;
    } catch (e) {}
    return FS._difficultyId || 'normal';
  };
  FS.getDifficulty = function () {
    return FS.DIFFICULTY_PRESETS[FS.getDifficultyId()] || FS.DIFFICULTY_PRESETS.normal;
  };
  FS.setDifficulty = function (id) {
    if (!FS.DIFFICULTY_PRESETS[id]) id = 'normal';
    FS._difficultyId = id;
    try { localStorage.setItem('fsb_difficulty', id); } catch (e) {}
    return FS.DIFFICULTY_PRESETS[id];
  };

  FS.hasSave = function () {
    for (let i = 0; i < FS.SAVE_SLOT_KEYS.length; i++) {
      if (FS.loadGame(i)) return true;
    }
    return false;
  };
})();
