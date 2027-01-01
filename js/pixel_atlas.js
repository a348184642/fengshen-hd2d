/* 像素贴图统一过滤 + 程序化像素素材库 + 外部 PNG 图集替换接口（FS.PixelAtlas / window.FS_PIXEL_OVERRIDES） */
(function () {
  'use strict';
  const FS = window.FS;

  // 所有像素风格贴图统一设置：Nearest 锐化、不生成 mipmap、sRGB 色彩空间
  FS.applyPixelTexSettings = function (tex, srgb) {
    if (!tex) return tex;
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    if (srgb !== false) {
      if (THREE.SRGBColorSpace !== undefined) tex.colorSpace = THREE.SRGBColorSpace;
    } else if (THREE.NoColorSpace !== undefined) {
      tex.colorSpace = THREE.NoColorSpace;
    }
    tex.needsUpdate = true;
    return tex;
  };

  // ---------------- 外部图集替换接口说明 ----------------
  // 方式一（启动前配置）：在加载 pixel_atlas.js 前定义 window.FS_PIXEL_OVERRIDES = { 'role:hero:down:1': 'assets/my/nezha1.png', ... }
  //   支持键：
  //     role:<res>:<dir>:<1|2>   （res 如 hero / npc001，dir 为 up/down/left/right）
  //     monster:<variant>        （variant 为 default 或怪物编号/文件名）
  //     tree:pine / tree:willow
  //   值支持：PNG 路径字符串，或精灵表矩形 { url: 'atlas.png', x, y, w, h }（像素坐标）
  // 方式二（运行时调用）：FS.PixelAtlas.setExternal('role:hero:down:1', 'assets/xxx.png') 或传入 HTMLCanvasElement
  // -------------------------------------------------------------------------
  const overrides = Object.assign({}, window.FS_PIXEL_OVERRIDES || {});
  const texCache = new Map();
  const failedUrls = new Set(); // 404 / 加载失败 URL 缓存，避免重复发起 404 请求
  const loader = new THREE.TextureLoader();

  function textureFromCanvas(canvas) {
    const t = new THREE.CanvasTexture(canvas);
    return FS.applyPixelTexSettings(t, true);
  }

  function textureFromUrl(url, rect) {
    const key = 'url:' + url + (rect ? `|${rect.x},${rect.y},${rect.w},${rect.h}` : '');
    if (texCache.has(key)) return texCache.get(key);
    if (!rect) {
      const t = loader.load(url, undefined, undefined, () => {});
      FS.applyPixelTexSettings(t, true);
      texCache.set(key, t);
      return t;
    }
    // 精灵表子矩形：先画到独立离屏画布保持整图 UV 简单且 Nearest 锐化不串色
    const out = document.createElement('canvas');
    out.width = rect.w; out.height = rect.h;
    const g = out.getContext('2d');
    g.imageSmoothingEnabled = false;
    const t = textureFromCanvas(out);
    const im = new Image();
    im.onload = () => {
      g.clearRect(0, 0, rect.w, rect.h);
      g.drawImage(im, rect.x, rect.y, rect.w, rect.h, 0, 0, rect.w, rect.h);
      t.needsUpdate = true;
    };
    im.src = url;
    texCache.set(key, t);
    return t;
  }

  // ---------------- 32×32 程序化像素绘制工具 ----------------
  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    return { c, g };
  }

  function px(g, x, y, w, h, col) {
    g.fillStyle = col;
    g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }

  // 角色躯干与头部（4 方向 + 2 步行帧），opts 控制配色与是否哪吒
  function drawHumanoid(g, isNezha, pal, dir, frame) {
    const legA = frame === 0 ? 1 : -1;
    const skin = pal.skin || '#f6c8a4', hair = pal.hair || '#282028';
    const cloth = pal.cloth, trim = pal.trim || '#ffd35a', pants = pal.pants || '#2c2c3c', shoe = pal.shoe || '#382820';
    const ribbon = '#f22e26', ribbonHi = '#ff7a52';

    // 混天绫飘带（身后环绕的红绫，走路帧轻微飘动）
    if (isNezha) {
      const wave = frame === 0 ? 0 : 2;
      if (dir === 'down' || dir === 'up') {
        px(g, 3, 13 + wave, 3, 10, ribbon);
        px(g, 26, 12 + wave, 3, 11, ribbon);
        px(g, 2, 20 + wave, 4, 3, ribbonHi);
        px(g, 26, 21 + wave, 4, 3, ribbonHi);
        if (dir === 'up') { px(g, 8, 13, 16, 3, ribbon); px(g, 6, 15, 4, 3, ribbonHi); px(g, 22, 15, 4, 3, ribbonHi); }
      } else {
        px(g, 7, 12 + wave, 3, 12, ribbon);
        px(g, 4, 20 + wave, 5, 3, ribbonHi);
      }
    }

    // 双脚（两帧交替迈步）
    const yL = 27 + (legA > 0 ? 0 : -2), yR = 27 + (legA > 0 ? -2 : 0);
    px(g, 11, yL - 3, 4, 4, pants); px(g, 17, yR - 3, 4, 4, pants);
    px(g, 10, yL + 1, 5, 2, shoe); px(g, 17, yR + 1, 5, 2, shoe);

    // 手臂
    if (dir === 'down' || dir === 'up') {
      px(g, 8, 18, 3, 7, isNezha ? skin : cloth);
      px(g, 21, 18, 3, 7, isNezha ? skin : cloth);
      px(g, 8, 24, 3, 2, skin);
      px(g, 21, 24, 3, 2, skin);
    }

    // 身体 / 衣服（哪吒红肚兜 + 金边）
    if (isNezha) {
      px(g, 10, 16, 12, 10, skin); // 肩背肤色底
      px(g, 11, 16, 10, 10, cloth); // 红肚兜
      px(g, 13, 15, 6, 3, cloth);
      px(g, 13, 16, 6, 1, trim); // 金色领口
      px(g, 11, 24, 10, 2, trim); // 腰间金边
    } else {
      px(g, 10, 16, 12, 11, cloth);
      px(g, 12, 16, 8, 2, trim);
      px(g, 10, 25, 12, 2, trim);
    }

    // 头部 14×12
    if (dir === 'up') {
      px(g, 9, 6, 14, 12, hair); // 后脑头发
      if (isNezha) { px(g, 9, 5, 4, 3, hair); px(g, 19, 5, 4, 3, hair); px(g, 9, 7, 4, 1, ribbon); px(g, 19, 7, 4, 1, ribbon); }
      px(g, 12, 18, 8, 2, trim);
    } else if (dir === 'down') {
      px(g, 9, 6, 14, 12, skin);
      px(g, 9, 5, 14, 5, hair); // 刘海/头发
      px(g, 8, 8, 2, 5, hair); px(g, 22, 8, 2, 5, hair);
      // 眼睛与嘴
      px(g, 12, 11, 2, 3, '#262028'); px(g, 18, 11, 2, 3, '#262028');
      px(g, 15, 15, 2, 1, '#c85040');
      if (isNezha) {
        // 双丸子头 + 红头绳
        px(g, 6, 3, 5, 5, hair); px(g, 21, 3, 5, 5, hair);
        px(g, 7, 2, 3, 2, hair); px(g, 22, 2, 3, 2, hair);
        px(g, 8, 7, 3, 1, ribbon); px(g, 21, 7, 3, 1, ribbon);
        px(g, 10, 9, 12, 1, '#e85038'); // 红头带
      } else if (pal.hat) {
        px(g, 8, 4, 16, 4, pal.hat);
      }
    } else {
      // 侧脸（right 绘制原型，left 由调用方镜像）
      px(g, 10, 6, 13, 12, skin);
      px(g, 10, 5, 12, 5, hair);
      px(g, 10, 7, 4, 9, hair); // 后侧头发
      px(g, 19, 11, 2, 3, '#262028'); // 侧面眼睛
      px(g, 22, 13, 1, 2, skin); // 鼻尖
      if (isNezha) { px(g, 9, 3, 5, 5, hair); px(g, 10, 7, 4, 1, ribbon); px(g, 12, 9, 9, 1, '#e85038'); }
    }
  }

  function mirrorCanvas(srcC) {
    const { c, g } = makeCanvas(srcC.width, srcC.height);
    g.translate(srcC.width, 0); g.scale(-1, 1);
    g.drawImage(srcC, 0, 0);
    return c;
  }

  const NPC_PALS = [
    { cloth: '#3f78e0', trim: '#ffd35a', hair: '#24202a', hat: '#3f78e0' },   // 蓝袍文士
    { cloth: '#3ec868', trim: '#ffe8a0', hair: '#332828' },                    // 绿裙姑娘
    { cloth: '#b8703c', trim: '#f0d0a0', hair: '#302820' },                    // 褐衣客商
    { cloth: '#8c94a8', trim: '#e8e8f0', hair: '#d8dce8' },                    // 灰白袍老者
    { cloth: '#8a50d8', trim: '#ffd35a', hair: '#2a2030' },                    // 紫衣道士
    { cloth: '#28a8a8', trim: '#e0f0f0', hair: '#402820' }                     // 青衫村民
  ];

  function procRoleCanvas(res, dir, frame) {
    const { c, g } = makeCanvas(32, 32);
    if (res === 'hero') {
      drawHumanoid(g, true, { cloth: '#e83022', trim: '#ffd048', pants: '#2e2430', hair: '#262026' }, dir === 'left' ? 'right' : dir, frame);
      if (dir === 'left') return mirrorCanvas(c);
      return c;
    }
    let n = 0;
    const m = /npc(\d+)/.exec(res || '');
    if (m) n = parseInt(m[1], 10) || 0;
    const pal = NPC_PALS[n % NPC_PALS.length];
    drawHumanoid(g, false, pal, dir === 'left' ? 'right' : dir, frame);
    if (dir === 'left') return mirrorCanvas(c);
    return c;
  }

  function procMonsterCanvas(variant) {
    const { c, g } = makeCanvas(32, 32);
    const v = parseInt(String(variant).replace(/\D/g, '') || '1', 10) % 4;
    if (v === 0) {
      // 螳螂小妖（绿色持镰）
      px(g, 11, 5, 10, 8, '#58c848'); px(g, 13, 7, 3, 3, '#ff3838'); px(g, 19, 7, 2, 2, '#202020');
      px(g, 10, 13, 12, 11, '#389838'); px(g, 4, 10, 5, 3, '#b8f0a0'); px(g, 23, 10, 5, 3, '#b8f0a0');
      px(g, 3, 6, 2, 6, '#e0f8d0'); px(g, 27, 6, 2, 6, '#e0f8d0');
      px(g, 11, 24, 4, 6, '#286828'); px(g, 17, 24, 4, 6, '#286828');
    } else if (v === 1) {
      // 赤角兽妖
      px(g, 8, 4, 3, 6, '#e8dcc0'); px(g, 21, 4, 3, 6, '#e8dcc0');
      px(g, 7, 8, 18, 13, '#c83c30'); px(g, 10, 12, 4, 3, '#ffe040'); px(g, 18, 12, 4, 3, '#ffe040');
      px(g, 11, 17, 10, 2, '#381818'); px(g, 8, 21, 16, 5, '#982820');
      px(g, 8, 26, 5, 4, '#481818'); px(g, 19, 26, 5, 4, '#481818');
    } else if (v === 2) {
      // 海胆水妖
      px(g, 14, 2, 4, 5, '#4088e8'); px(g, 5, 7, 4, 4, '#4088e8'); px(g, 23, 7, 4, 4, '#4088e8');
      px(g, 9, 7, 14, 16, '#58a8ff'); px(g, 12, 12, 3, 3, '#102848'); px(g, 18, 12, 3, 3, '#102848');
      px(g, 12, 23, 3, 6, '#2860b0'); px(g, 18, 23, 3, 6, '#2860b0');
    } else {
      // 山石精怪
      px(g, 8, 7, 16, 18, '#8a8868'); px(g, 6, 12, 4, 10, '#6c6a50'); px(g, 22, 12, 4, 10, '#6c6a50');
      px(g, 11, 11, 3, 3, '#ff9838'); px(g, 18, 11, 3, 3, '#ff9838');
      px(g, 12, 18, 8, 2, '#3c3a28'); px(g, 8, 25, 6, 5, '#5a5840'); px(g, 18, 25, 6, 5, '#5a5840');
    }
    return c;
  }

  function procTreeCanvas(kind) {
    const { c, g } = makeCanvas(64, 64);
    if (kind === 'willow') {
      // 柳树：褐色树干 + 浅绿伞冠 + 垂下的柳条像素缕
      px(g, 28, 34, 8, 28, '#6e4828'); px(g, 30, 34, 3, 28, '#8c6038');
      px(g, 20, 30, 6, 10, '#6e4828'); px(g, 38, 28, 6, 12, '#6e4828');
      const greens = ['#4e9838', '#68b848', '#8ad05c', '#b0e078'];
      // 伞冠椭圆簇
      for (let y = 8; y < 34; y += 2) {
        for (let x = 6; x < 58; x += 2) {
          const dx = (x - 32) / 26, dy = (y - 20) / 13;
          if (dx * dx + dy * dy < 1) {
            const k = ((x * 7 + y * 13) % 11 < 3) ? 0 : ((y < 16) ? 2 : 1);
            px(g, x, y, 2, 2, greens[k]);
          }
        }
      }
      // 下垂柳枝
      for (let x = 6; x <= 56; x += 3) {
        const edge = Math.abs(x - 32) / 26;
        const len = Math.round(12 + (1 - edge * 0.5) * 18 + ((x * 5) % 5));
        const startY = 24 + Math.round(edge * 5);
        for (let y = startY; y < startY + len; y += 2) {
          px(g, x, y, 2, 2, greens[((x + y) % 4)]);
        }
      }
      return c;
    }
    // 松树：分层三角针叶塔
    px(g, 28, 44, 8, 19, '#6a4424'); px(g, 30, 44, 2, 19, '#8c6038');
    const tiers = [
      { yTop: 4, yBot: 18, halfW: 11 },
      { yTop: 13, yBot: 29, halfW: 17 },
      { yTop: 23, yBot: 43, halfW: 23 }
    ];
    tiers.forEach((tr, ti) => {
      for (let y = tr.yTop; y <= tr.yBot; y++) {
        const f = (y - tr.yTop) / (tr.yBot - tr.yTop);
        const hw = Math.max(1, Math.round(f * tr.halfW));
        for (let x = 32 - hw; x < 32 + hw; x += 1) {
          const hsh = ((x * 13 + y * 7) % 9);
          const col = hsh < 2 ? '#58a848' : (x < 32 - hw * 0.3 ? '#2c7430' : (hsh > 7 ? '#1d5222' : '#3c8c3a'));
          px(g, x, y, 1, 1, col);
        }
      }
    });
    return c;
  }

  const FS_PixelAtlas = {
    // 外部图集替换入口：key 支持 'role:hero:down:1'、'monster:default'、'tree:pine' 等
    setExternal(key, source) {
      overrides[key] = source;
      this._invalidateKey(key);
    },
    clearExternal(key) {
      delete overrides[key];
      this._invalidateKey(key);
    },
    _invalidateKey(key) {
      for (const k of Array.from(texCache.keys())) if (k.indexOf('key:' + key) === 0) texCache.delete(k);
      if (key.indexOf('tree:') === 0) {
        texCache.delete('treeInfo:' + key.slice(5));
      }
      for (const k of Array.from(standeeCache.keys())) if (k.indexOf(key) === 0) standeeCache.delete(k);
    },
    getOverrides() { return Object.assign({}, overrides); },
    getFailedUrls() { return Array.from(failedUrls); },

    // 获取单个贴图纹理（自动处理 override -> 外部 PNG -> 程序化兜底）
    getCanvasOrTexture(key, makeProcCanvas) {
      if (overrides[key]) {
        const o = overrides[key];
        if (typeof o === 'string') return { kind: 'url', url: o };
        if (o instanceof HTMLCanvasElement) return { kind: 'canvas', canvas: o };
        if (o && o.url) return { kind: 'url', url: o.url, rect: o };
      }
      return { kind: 'proc', canvas: makeProcCanvas() };
    },

    // 角色/怪物用 Standee 兼容的像素贴图信息 {tex, u0,v0,u1,v1, w,h, footPadPx}
    getRoleFrameInfo(res, dir, frame, externalUrl) {
      const key = `role:${res}:${dir}:${frame}`;
      const procKey = 'key:' + key;
      const o = overrides[key];
      if (o && o.url) return this.getExternalStandeeInfo(o.url, o, procRoleCanvas(res, dir, frame - 1), key);
      if (o instanceof HTMLCanvasElement) {
        if (!texCache.has(procKey)) texCache.set(procKey, { tex: textureFromCanvas(o), u0: 0, v0: 0, u1: 1, v1: 1, w: o.width, h: o.height, footPadPx: 0 });
        return texCache.get(procKey);
      }
      if (o && typeof o === 'string') return this.getExternalStandeeInfo(o, null, procRoleCanvas(res, dir, frame - 1), key);
      // 默认外部 PNG（若可用） -> 程序化兜底
      return this.getExternalStandeeInfo(externalUrl || `assets/role/${res}_${dir}_0${frame}.png`, null, procRoleCanvas(res, dir, frame - 1), key);
    },

    getMonsterInfo(url, variantKey) {
      const key = variantKey || url || 'default';
      const o = overrides['monster:' + key] || overrides['monster:default'];
      const procC = procMonsterCanvas(key);
      return this.getExternalStandeeInfo(o && typeof o === 'string' ? o : (o && o.url ? o.url : url), o && o.w ? o : null, procC, 'monster:' + key);
    },

    getTreeInfo(kind) {
      const key = 'tree:' + kind;
      if (!texCache.has('treeInfo:' + kind)) {
        const o = overrides[key];
        const makeP = () => {
          const tex = textureFromCanvas(procTreeCanvas(kind));
          return { tex, u0: 0, v0: 0, u1: 1, v1: 1, w: 64, h: 64, footPadPx: 0 };
        };
        let infoP;
        if (o && (typeof o === 'string' || o.url)) {
          const url = typeof o === 'string' ? o : o.url;
          const rect = (typeof o === 'object' && o.w) ? o : null;
          const tex = textureFromUrl(url, rect);
          infoP = { tex, u0: 0, v0: 0, u1: 1, v1: 1, w: rect ? rect.w : 64, h: rect ? rect.h : 64, footPadPx: 0, externalUrl: url };
        } else infoP = makeP();
        texCache.set('treeInfo:' + kind, infoP);
      }
      return texCache.get('treeInfo:' + kind);
    },

    // 异步验证外部 PNG 是否存在，存在用 PNG（并计算 alpha 裁剪包围盒），不存在或加载失败用程序化 canvas
    async getExternalStandeeInfo(url, rect, procCanvas, cacheId, syncReturn) {
      const makeProcInfo = () => {
        const tex = textureFromCanvas(procCanvas);
        return { tex, u0: 0, v0: 0, u1: 1, v1: 1, w: procCanvas.width, h: procCanvas.height, footPadPx: 0, isProcedural: true };
      };
      if (url && failedUrls.has(url)) return makeProcInfo();
      if (url && !overrides['forceProc:' + cacheId]) {
        // 先尝试加载原图确认存在，再拿 spriteInfo（它会共享 texture 缓存并计算裁剪）；404 失败 URL 记入 failedUrls Set 防重复请求
        let imgOk = false;
        try { await FS.Assets.image(url); imgOk = true; } catch (e) { imgOk = false; if (url) failedUrls.add(url); }
        if (imgOk && url && !rect) {
          const info = await FS.Assets.spriteInfo(url);
          if (info && info.tex && info.w > 0 && info.h > 0) {
            FS.applyPixelTexSettings(info.tex, true);
            return info;
          }
        } else if (imgOk && rect) {
          const tex = textureFromUrl(url, rect);
          return { tex, u0: 0, v0: 0, u1: 1, v1: 1, w: rect.w, h: rect.h, footPadPx: 0 };
        }
      }
      if (syncReturn) return makeProcInfo();
      return makeProcInfo();
    }
  };

  const standeeCache = new Map();
  FS.PixelAtlas = FS_PixelAtlas;
  window.FS_PIXEL_OVERRIDES = overrides;
})();
