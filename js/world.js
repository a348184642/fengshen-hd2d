/* HD-2D 立体场景构建（干净重写版）：
   - 像素顶面 + 土岩截面侧壁 + 统一簇高
   - 水位恒低于陆地、岸边齐平
   - 室内薄墙（垂直墙板 + 细木梁顶，静态几何绝不变形）与家具独立顶面
   - 3D 体素树木（原树冠色彩采样，合并批渲染）
*/
(function () {
  'use strict';
  const FS = window.FS;

  FS.STYLE_PRESETS = {
    octopath: {
      label: '八方原味 · 冷暖微缩',
      sunColor: 0xffd8a4, sunInt: [2.5, 3.0], sunPos: [0.26, 32, 0.24],
      hemiSky: 0x9fc0f0, hemiGround: 0x4c3628, hemiInt: [1.0, 0.95],
      fogIn: 0x17121e, fogOut: 0x1b2634, fogDensity: [0.026, 0.012],
      bloom: 0.52, threshold: 0.8, exposure: 1.12, sat: 0.96, vignette: 0.46, dof: 0.9, focusW: 0.22,
      plColor: 0xff9f48, plInt: 1.7, beamOpacity: 0.11, beamColor: 0xffd89c, dustColor: 0xffd58a,
      shadowTint: [0.91, 0.99, 1.09], highTint: [1.07, 1.01, 0.91]
    },
    golden: {
      label: '暖金黄昏 · 暮色乡野',
      sunColor: 0xffb666, sunInt: [2.6, 3.4], sunPos: [0.34, 24, 0.12],
      hemiSky: 0xd8b4a0, hemiGround: 0x4a2e1e, hemiInt: [0.95, 0.85],
      fogIn: 0x231614, fogOut: 0x2e2118, fogDensity: [0.026, 0.014],
      bloom: 0.6, threshold: 0.76, exposure: 1.1, sat: 1.04, vignette: 0.46, dof: 1.0, focusW: 0.2,
      plColor: 0xff8833, plInt: 2.0, beamOpacity: 0.13, beamColor: 0xffb469, dustColor: 0xffc46e,
      shadowTint: [0.96, 0.94, 1.06], highTint: [1.1, 0.99, 0.86]
    },
    mystic: {
      label: '清冷仙侠 · 幽蓝月夜',
      sunColor: 0xa8c8ff, sunInt: [2.2, 2.4], sunPos: [-0.24, 30, 0.2],
      hemiSky: 0x7b9cff, hemiGround: 0x222a44, hemiInt: [0.85, 0.85],
      fogIn: 0x0f1628, fogOut: 0x101a30, fogDensity: [0.03, 0.016],
      bloom: 0.68, threshold: 0.72, exposure: 1.14, sat: 0.92, vignette: 0.52, dof: 1.1, focusW: 0.19,
      plColor: 0x6ee8ff, plInt: 2.2, beamOpacity: 0.12, beamColor: 0x9cd8ff, dustColor: 0x9ff2ff,
      shadowTint: [0.88, 0.97, 1.16], highTint: [1.0, 1.02, 1.04]
    },
    vivid: {
      label: '明快原色 · 高亮清晰',
      sunColor: 0xffe6ba, sunInt: [2.5, 3.0], sunPos: [0.22, 32, 0.24],
      hemiSky: 0xc8deff, hemiGround: 0x584432, hemiInt: [1.15, 1.25],
      fogIn: 0x16121a, fogOut: 0x142028, fogDensity: [0.018, 0.01],
      bloom: 0.38, threshold: 0.85, exposure: 1.2, sat: 1.06, vignette: 0.36, dof: 0.65, focusW: 0.26,
      plColor: 0xffa552, plInt: 1.3, beamOpacity: 0.05, beamColor: 0xffe4b8, dustColor: 0xffe0a0,
      shadowTint: [0.98, 1.0, 1.02], highTint: [1.02, 1.0, 0.97]
    }
  };
  try { FS.stylePresetId = localStorage.getItem('fsb_style_preset') || 'octopath'; } catch (e) { FS.stylePresetId = 'octopath'; }

  function resolveGid(md, gid) {
    for (let s = 0; s < md.ts.length; s++) {
      const t = md.ts[s];
      if (gid >= t.first && gid < t.first + t.count) return { s, tid: gid - t.first };
    }
    return null;
  }

  function buildAtlas(md, sheets, cellKeys) {
    const N = Math.max(1, cellKeys.length);
    // 图集边长硬性受限（手机 <=1024，桌面 <=2048）：格子按 top/side/cap 三槽横向紧凑排列，自适应缩小格像素
    const isSmall = (window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    const maxDim = isSmall ? 1024 : 2048;
    let cellPx = 64, cols = 12;
    for (; cellPx >= 14; cellPx -= 2) {
      cols = Math.max(3, Math.floor(maxDim / cellPx));
      if (Math.ceil((N * 3) / cols) * cellPx <= maxDim) break;
    }
    cols = Math.max(3, Math.floor(maxDim / cellPx));
    const totalRows = Math.ceil((N * 3) / cols);
    const canvas = document.createElement('canvas');
    canvas.width = cols * cellPx;
    canvas.height = totalRows * cellPx;
    const g = canvas.getContext('2d');
    g.fillStyle = '#2b241e';
    g.fillRect(0, 0, canvas.width, canvas.height);

    const tmpC = document.createElement('canvas');
    tmpC.width = 80; tmpC.height = 80;
    const tg = tmpC.getContext('2d', { willReadFrequently: true });
    const sideC = document.createElement('canvas');
    sideC.width = 80; sideC.height = 80;
    const sg = sideC.getContext('2d');
    const sideImg = sg.createImageData(80, 80);
    const info = new Map();

    cellKeys.forEach((key, idx) => {
      const gids = key.split(',').filter(Boolean).map(Number);
      tg.clearRect(0, 0, 80, 80);
      for (const gid of gids) {
        const r = resolveGid(md, gid);
        if (!r) continue;
        const t = md.ts[r.s];
        const sx = (r.tid % t.cols) * 80, sy = Math.floor(r.tid / t.cols) * 80;
        tg.drawImage(sheets[r.s], sx, sy, 80, 80, 0, 0, 80, 80);
      }

      const s8 = tg.getImageData(0, 0, 80, 80).data;
      let rr = 0, gg = 0, bb = 0, blueCnt = 0, greenCnt = 0, yellowCnt = 0, sr = 0, sg2 = 0, sb = 0, sc = 0;
      const lums = [];
      for (let pi = 0; pi < 6400; pi++) {
        const p = pi * 4;
        const r0 = s8[p], g0 = s8[p + 1], b0 = s8[p + 2];
        rr += r0; gg += g0; bb += b0;
        if (b0 > r0 * 1.35 && b0 > g0 * 1.12 && b0 > 90) blueCnt++;
        if (g0 > r0 * 1.08 && g0 > b0 * 1.2) greenCnt++;
        if (r0 > 140 && g0 > 100 && b0 < r0 * 0.7 && r0 > b0 + 45) yellowCnt++;
        if (r0 + g0 + b0 > 95 && s8[p + 3] > 150) { sr += r0; sg2 += g0; sb += b0; sc++; lums.push(r0 * 0.299 + g0 * 0.587 + b0 * 0.114); }
      }
      const avg = [rr / 6400, gg / 6400, bb / 6400];
      const base = sc > 40 ? [sr / sc, sg2 / sc, sb / sc] : avg;
      const blueRatio = blueCnt / 6400, greenRatio = greenCnt / 6400, yellowRatio = yellowCnt / 6400;
      let meanL = 0; for (const l of lums) meanL += l; meanL = lums.length ? meanL / lums.length : 0;
      let varL = 0; for (const l of lums) varL += (l - meanL) * (l - meanL);
      const lumStd = lums.length ? Math.sqrt(varL / lums.length) : 0;
      // 树冠叶片贴图特征：绿色占比高且明暗斑块起伏大（普通草皮 lumStd 通常 < 15）
      const foliage = greenRatio >= 0.45 && greenRatio <= 0.82 && lumStd >= 15 && lumStd <= 25 && blueRatio < 0.1;
      const isGrass = greenRatio > 0.4 && lumStd <= 14;

      // 8x8 树冠色板（供 3D 体素树冠取色）
      const palette8 = new Float32Array(8 * 8 * 3);
      const cnt8 = new Uint16Array(64);
      for (let y = 0; y < 80; y += 2) {
        for (let x = 0; x < 80; x += 2) {
          const o = (y * 80 + x) * 4, b8 = Math.floor(y / 10) * 8 + Math.floor(x / 10);
          palette8[b8 * 3] += s8[o]; palette8[b8 * 3 + 1] += s8[o + 1]; palette8[b8 * 3 + 2] += s8[o + 2]; cnt8[b8]++;
        }
      }
      for (let b8 = 0; b8 < 64; b8++) {
        const c = Math.max(1, cnt8[b8]);
        palette8[b8 * 3] /= c; palette8[b8 * 3 + 1] /= c; palette8[b8 * 3 + 2] /= c;
      }

      const topSlot = idx * 3, sideSlot = topSlot + 1, capSlot = topSlot + 2;
      const pxOf = (slot) => ({ c: slot % cols, r: Math.floor(slot / cols) });
      const tPos = pxOf(topSlot), sPos = pxOf(sideSlot), cPos = pxOf(capSlot);
      g.drawImage(tmpC, 0, 0, 80, 80, tPos.c * cellPx, tPos.r * cellPx, cellPx, cellPx);

      // 侧壁：草皮垂边泥土截面 / 主材色截面
      const sd = sideImg.data;
      const seed = (idx * 37 + 11) % 997;
      for (let y = 0; y < 80; y++) {
        for (let x = 0; x < 80; x++) {
          const n = FS.hash2(x + seed, y * 3 - seed) - 0.5;
          const strata = Math.sin(y * 0.33 + n * 3) * 0.04;
          const grad = 0.95 - (y / 80) * 0.3;
          const shade = (0.88 + n * 0.28 + strata) * grad;
          let R, G, B;
          if (isGrass || foliage) {
            const capDepth = 12 + Math.floor(FS.hash2(x + seed, 3) * 7);
            if (y < capDepth) {
              R = base[0] * 0.62; G = base[1] * 0.68; B = base[2] * 0.58;
            } else {
              R = 82 * (shade / 0.7); G = 58 * (shade / 0.7); B = 40 * (shade / 0.7);
            }
          } else {
            R = base[0] * shade; G = base[1] * shade; B = base[2] * shade;
          }
          const o = (y * 80 + x) * 4;
          sd[o] = FS.clamp(Math.round(R), 8, 255); sd[o + 1] = FS.clamp(Math.round(G), 6, 255); sd[o + 2] = FS.clamp(Math.round(B), 5, 255); sd[o + 3] = 255;
        }
      }
      sg.putImageData(sideImg, 0, 0);
      g.drawImage(sideC, 0, 0, 80, 80, sPos.c * cellPx, sPos.r * cellPx, cellPx, cellPx);

      // 木梁压顶纹理（暖棕实木纹，无四边亮框，相邻墙顶无缝连成整体）
      for (let y = 0; y < 80; y++) {
        for (let x = 0; x < 80; x++) {
          const n = FS.hash2(x * 2 + seed, y) - 0.5;
          const grain = Math.sin(y * 0.9 + n * 2.5) * 7 + Math.sin(y * 0.23 + seed) * 5;
          let R = 118 + n * 16 + grain, G = 78 + n * 12 + grain * 0.7, B = 46 + n * 8 + grain * 0.5;
          const o = (y * 80 + x) * 4;
          sd[o] = FS.clamp(Math.round(R), 40, 200); sd[o + 1] = FS.clamp(Math.round(G), 30, 150); sd[o + 2] = FS.clamp(Math.round(B), 20, 110); sd[o + 3] = 255;
        }
      }
      sg.putImageData(sideImg, 0, 0);
      g.drawImage(sideC, 0, 0, 80, 80, cPos.c * cellPx, cPos.r * cellPx, cellPx, cellPx);

      const pad = Math.max(0.5, cellPx * 0.019), W = canvas.width, H = canvas.height;
      const rect = (slot) => {
        const col = slot % cols, row = Math.floor(slot / cols);
        return {
          u0: (col * cellPx + pad) / W, u1: ((col + 1) * cellPx - pad) / W,
          v0: 1 - (row * cellPx + cellPx - pad) / H, v1: 1 - (row * cellPx + pad) / H
        };
      };
      const sideR = rect(sideSlot), capR = rect(capSlot);
      info.set(key, {
        top: rect(topSlot), side: sideR, cap: capR,
        rim: { u0: sideR.u0, u1: sideR.u1, v0: sideR.v1 - (sideR.v1 - sideR.v0) * 0.14, v1: sideR.v1 },
        capRim: { u0: capR.u0, u1: capR.u1, v0: capR.v1 - (capR.v1 - capR.v0) * 0.16, v1: capR.v1 },
        avg, base, blueRatio, greenRatio, yellowRatio, lumStd, foliage, palette8
      });
    });

    const tex = new THREE.CanvasTexture(canvas);
    if (FS.applyPixelTexSettings) FS.applyPixelTexSettings(tex, true);
    const normal = FS.Assets.makeNormalFromCanvas(canvas, 1.8);
    return { tex, normal, info, canvas };
  }

  function makeTerrainMaterial(atlas) {
    const mat = new THREE.MeshStandardMaterial({
      map: atlas.tex, normalMap: atlas.normal, normalScale: new THREE.Vector2(0.34, 0.34),
      roughness: 0.84, metalness: 0.04, vertexColors: true
    });
    mat.customProgramCacheKey = () => 'fs_terrain_water_v6';
    mat.onBeforeCompile = function (shader) {
      shader.uniforms.uTime = { value: 0 };
      mat.userData.shader = shader;
      shader.vertexShader = 'attribute float aWet;\nvarying float vWet;\nvarying vec2 vWPos;\n' + shader.vertexShader
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n vWet = aWet;\n vWPos = (modelMatrix * vec4(transformed, 1.0)).xz;');
      shader.fragmentShader = 'uniform float uTime;\nvarying float vWet;\nvarying vec2 vWPos;\n' + shader.fragmentShader
        .replace('#include <color_fragment>', `#include <color_fragment>
          float waterMask = step(0.5, vWet);
          float isShore = step(1.5, vWet);
          vec2 q = floor(vWPos * 8.0) / 8.0;
          float w1 = sin(q.x * 2.4 + uTime * 1.2) * 0.5 + cos(q.y * 2.9 - uTime * 1.05) * 0.5;
          float wave = clamp(w1 * 0.5 + 0.5, 0.0, 1.0);
          vec3 waterCol = mix(vec3(0.018, 0.155, 0.215), vec3(0.036, 0.31, 0.39), wave);
          waterCol = mix(waterCol, vec3(0.06, 0.38, 0.45), isShore * 0.45);
          diffuseColor.rgb = mix(diffuseColor.rgb, waterCol, waterMask);
          float waveBand = pow(max(0.0, sin(q.x * 3.2 + q.y * 2.1 + uTime * 1.5)), 16.0) * 0.6 + pow(max(0.0, sin(q.x * 1.7 - q.y * 3.6 - uTime * 1.1)), 20.0) * 0.4;
          vec2 tf = fract(vWPos);
          float tileEdge = min(min(tf.x, 1.0 - tf.x), min(tf.y, 1.0 - tf.y));
          float foamBand = isShore * smoothstep(0.16, 0.05, tileEdge) * (0.55 + 0.45 * sin(uTime * 2.4 + vWPos.x * 9.0 + vWPos.y * 7.0));
        `)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          if (vWet > 0.5) {
            float rx = sin(vWPos.x * 4.0 + uTime * 1.5) * 0.045 + cos(vWPos.y * 5.0 - uTime * 1.2) * 0.035;
            float rz = cos(vWPos.x * 3.8 - uTime * 1.3) * 0.045 + sin(vWPos.y * 4.6 + uTime * 1.4) * 0.035;
            normal = normalize((viewMatrix * vec4(rx, 1.0, rz, 0.0)).xyz);
          }
        `)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          roughnessFactor = mix(roughnessFactor, 0.30, waterMask);
        `)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          totalEmissiveRadiance += waterMask * (vec3(0.18, 0.40, 0.46) * waveBand * 0.22 + vec3(0.42, 0.72, 0.78) * foamBand * 0.55);
        `);
    };
    return mat;
  }

  // 体块拼装（顶面 + 四条侧壁，已验证绕序）
  function MeshBuilder() {
    this.pos = []; this.nor = []; this.uv = []; this.col = []; this.wet = []; this.idx = []; this.count = 0;
  }
  MeshBuilder.prototype.quad = function (p0, p1, p2, p3, n, r) {
    const b = this.count, vs = [p0, p1, p2, p3], uvs = [[r.u0, r.v0], [r.u1, r.v0], [r.u1, r.v1], [r.u0, r.v1]];
    for (let i = 0; i < 4; i++) {
      this.pos.push(vs[i][0], vs[i][1], vs[i][2]);
      this.nor.push(n[0], n[1], n[2]);
      this.uv.push(uvs[i][0], uvs[i][1]);
      this.col.push(vs[i][3], vs[i][3], vs[i][3]);
      this.wet.push(vs[i][4] || 0);
    }
    this.idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    this.count += 4;
  };
  MeshBuilder.prototype.top = function (x0, z0, x1, z1, y, r, ao, wet) {
    this.quad([x0, y, z1, ao, wet], [x1, y, z1, ao, wet], [x1, y, z0, ao, wet], [x0, y, z0, ao, wet], [0, 1, 0], r);
  };
  MeshBuilder.prototype.side = function (x0, z0, x1, z1, yBot, yTop, dir, r, aoBot, aoTop) {
    switch (dir) {
      case 0: this.quad([x1, yBot, z1, aoBot, 0], [x1, yBot, z0, aoBot, 0], [x1, yTop, z0, aoTop, 0], [x1, yTop, z1, aoTop, 0], [1, 0, 0], r); break;
      case 1: this.quad([x0, yBot, z0, aoBot, 0], [x0, yBot, z1, aoBot, 0], [x0, yTop, z1, aoTop, 0], [x0, yTop, z0, aoTop, 0], [-1, 0, 0], r); break;
      case 2: this.quad([x0, yBot, z1, aoBot, 0], [x1, yBot, z1, aoBot, 0], [x1, yTop, z1, aoTop, 0], [x0, yTop, z1, aoTop, 0], [0, 0, 1], r); break;
      case 3: this.quad([x1, yBot, z0, aoBot, 0], [x0, yBot, z0, aoBot, 0], [x0, yTop, z0, aoTop, 0], [x1, yTop, z0, aoTop, 0], [0, 0, -1], r); break;
    }
  };
  // 指定竖直平面上的矩形面（px/pz 定位线，orient: 'x' 表示 x=常量平面沿 z 延伸，'z' 表示 z=常量平面沿 x 延伸）
  MeshBuilder.prototype.planeFace = function (pos, a0, a1, y0, y1, orient, outwardSign, r, aoB, aoT) {
    if (orient === 'z') {
      // z = pos 常量平面；outwardSign +1 朝 +Z，-1 朝 -Z
      if (outwardSign > 0) this.quad([a0, y0, pos, aoB], [a1, y0, pos, aoB], [a1, y1, pos, aoT], [a0, y1, pos, aoT], [0, 0, 1], r);
      else this.quad([a1, y0, pos, aoB], [a0, y0, pos, aoB], [a0, y1, pos, aoT], [a1, y1, pos, aoT], [0, 0, -1], r);
    } else {
      // x = pos 常量平面；outwardSign +1 朝 +X，-1 朝 -X
      if (outwardSign > 0) this.quad([pos, y0, a1, aoB], [pos, y0, a0, aoB], [pos, y1, a0, aoT], [pos, y1, a1, aoT], [1, 0, 0], r);
      else this.quad([pos, y0, a0, aoB], [pos, y0, a1, aoB], [pos, y1, a1, aoT], [pos, y1, a0, aoT], [-1, 0, 0], r);
    }
  };
  MeshBuilder.prototype.toGeometry = function () {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('aWet', new THREE.Float32BufferAttribute(this.wet, 1));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return g;
  };

  function bevelTexture() {
    if (FS._beamTex) return FS._beamTex;
    const c = document.createElement('canvas');
    c.width = 128; c.height = 256;
    const g = c.getContext('2d');
    const img = g.createImageData(128, 256);
    for (let y = 0; y < 256; y++) for (let x = 0; x < 128; x++) {
      const u = (x / 127 - 0.5) * 2, v = y / 255;
      const a = Math.round(Math.exp(-u * u * 3.4) * Math.sin(Math.min(1, v * 4) * Math.PI * 0.5) * Math.pow(1 - v, 1.3) * 255);
      const o = (y * 128 + x) * 4; img.data[o] = 255; img.data[o + 1] = 255; img.data[o + 2] = 255; img.data[o + 3] = a;
    }
    g.putImageData(img, 0, 0);
    FS._beamTex = new THREE.CanvasTexture(c);
    return FS._beamTex;
  }

  FS.World = {
    async build(scene, md, meta) {
      const w = md.w, h = md.h;
      const uniqueImgs = [];
      for (const t of md.ts) if (!uniqueImgs.includes(t.img)) uniqueImgs.push(t.img);
      const imgs = await Promise.all(uniqueImgs.map(n => FS.Assets.image('assets/map/' + n)));
      const sheets = md.ts.map(t => imgs[uniqueImgs.indexOf(t.img)]);
      // TMX 图层顺序不固定：统一按 map/map01(1) -> map2/map02(2) -> map3(3) 从底到顶叠放
      const layerNum = (l) => { const s = l.n || l.name || ''; const m = s.match(/(\d+)$/); return m ? parseInt(m[1], 10) : 1; };
      const layerList = md.layers.slice().sort((a, b) => layerNum(a) - layerNum(b));
      const layers = layerList.map(l => FS.b64ToU16(l.d));
      const flags = FS.b64ToBytes(md.flags);
      const walk = new Uint8Array(w * h), enc = new Uint8Array(w * h), tvals = new Uint8Array(w * h);
      for (let i = 0; i < w * h; i++) {
        walk[i] = flags[i] & 1;
        enc[i] = (flags[i] & 2) ? 1 : 0;
        tvals[i] = (flags[i] >> 4) & 15;
      }

      const cellKeys = new Array(w * h), keySet = new Map();
      for (let i = 0; i < w * h; i++) {
        const parts = [];
        for (let l = 0; l < layers.length; l++) if (layers[l][i]) parts.push(layers[l][i]);
        const key = parts.join(',');
        cellKeys[i] = key;
        if (key && !keySet.has(key)) keySet.set(key, true);
      }
      const keyArr = Array.from(keySet.keys());
      const atlas = buildAtlas(md, sheets, keyArr);
      const cellInfo = new Array(w * h);
      for (let i = 0; i < w * h; i++) cellInfo[i] = cellKeys[i] ? (atlas.info.get(cellKeys[i]) || null) : null;

      // 用于树下地面的普通草皮贴图（选最常见的非树冠草地组合）
      const kFreq = new Map();
      for (let i = 0; i < w * h; i++) {
        const inf = cellInfo[i];
        if (!cellKeys[i] || !walk[i] || (inf && inf.foliage)) continue;
        kFreq.set(cellKeys[i], (kFreq.get(cellKeys[i]) || 0) + 1);
      }
      let grassKey = '', bestF = -1;
      for (const [kk, c2] of kFreq) if (c2 > bestF) { bestF = c2; grassKey = kk; }
      const fallbackInfo = atlas.info.get(grassKey) || (keyArr.length ? atlas.info.get(keyArr[0]) : null);

      const descTxt = meta.desc || '', name = meta.name || '';
      const isIndoor = meta.type === 0 && md.id !== 1 && /民房|店|客栈|医馆|谷仓|龙宫|地狱|内殿|道观|殿|洞|宅|府/.test(descTxt);
      const indoorRoomMode = isIndoor || md.id === 1;
      const isWorld = meta.type === 1 || md.id === 255 || md.id === 256;

      // ---- 水位与实心簇高度（统一簇高，不随机抖动） ----
      const topH = new Float32Array(w * h), wetArr = new Uint8Array(w * h);
      for (let i = 0; i < w * h; i++) {
        if ((!walk[i] || !indoorRoomMode) && cellInfo[i] && cellInfo[i].blueRatio >= 0.2) {
          wetArr[i] = 1; topH[i] = -0.18;
        }
      }
      // 非水实心簇（仅室内房间做墙/家具高度区分；室外保留完整原版顶视贴图平铺地面）
      const visited = new Uint8Array(w * h), q = new Int32Array(w * h);
      const clusterSize = new Int32Array(w * h), clusterH = new Float32Array(w * h);
      if (indoorRoomMode) {
        for (let sy = 0; sy < h; sy++) for (let sx = 0; sx < w; sx++) {
          const si = sy * w + sx;
          if (walk[si] || wetArr[si] || visited[si]) continue;
          let head = 0, tail = 0;
          q[tail++] = si; visited[si] = 1;
          while (head < tail) {
            const cur = q[head++], cx = cur % w, cy = (cur / w) | 0;
            const nb = [cx > 0 ? cur - 1 : -1, cx < w - 1 ? cur + 1 : -1, cy > 0 ? cur - w : -1, cy < h - 1 ? cur + w : -1];
            for (const ni of nb) if (ni >= 0 && !walk[ni] && !wetArr[ni] && !visited[ni]) { visited[ni] = 1; q[tail++] = ni; }
          }
          const cnt = tail;
          for (let k = 0; k < tail; k++) { clusterSize[q[k]] = cnt; clusterH[q[k]] = 0.62; }
        }
      }
      for (let i = 0; i < w * h; i++) {
        topH[i] = wetArr[i] ? -0.18 : (indoorRoomMode && !walk[i] ? clusterH[i] : 0.0);
      }

      // 室内直线墙判定（横/纵连续非走长度 >=4 视为墙，小簇为家具）
      const runX = new Int32Array(w * h), runY = new Int32Array(w * h), isWallCell = new Uint8Array(w * h);
      if (indoorRoomMode) {
        for (let y = 0; y < h; y++) {
          let x = 0;
          while (x < w) {
            if (walk[y * w + x] || wetArr[y * w + x]) { x++; continue; }
            let x2 = x; while (x2 < w && !walk[y * w + x2] && !wetArr[y * w + x2]) x2++;
            for (let k = x; k < x2; k++) runX[y * w + k] = x2 - x;
            x = x2;
          }
        }
        for (let x = 0; x < w; x++) {
          let y = 0;
          while (y < h) {
            if (walk[y * w + x] || wetArr[y * w + x]) { y++; continue; }
            let y2 = y; while (y2 < h && !walk[y2 * w + x] && !wetArr[y2 * w + x]) y2++;
            for (let k = y; k < y2; k++) runY[k * w + x] = y2 - y;
            y = y2;
          }
        }
        for (let i = 0; i < w * h; i++) {
          if (walk[i] || wetArr[i]) continue;
          isWallCell[i] = (runX[i] >= 4 || runY[i] >= 4 || clusterSize[i] >= 14) ? 1 : 0;
        }
      }

      const mat = makeTerrainMaterial(atlas);
      const group = new THREE.Group();
      group.name = 'diorama';
      const chunks = [], extraDisposables = [];
      const treeSpots = [];
      const fallbackPalette = (inf) => {
        if (inf && inf.palette8) return inf.palette8;
        return fallbackInfo.palette8;
      };
      const ox = -w / 2, oz = -h / 2;
      const CH = 16, WALL_H = 1.32;

      // ---- 室外房屋 3D 建模锚点识别：仅在室外村镇（非室内、非世界地图）生效，防止世界地图把桥/山脉/洞口误拉成房屋 ----
      const inHouse = new Uint8Array(w * h);
      const houseList = [];
      if (!indoorRoomMode && !isWorld) {
        const GD = window.GAMEDATA || FS.DATA;
        const warpsAll = (GD && GD.warps && GD.warps[String(md.id)]) || [];
        // 颜色无关的屋顶带格：非行走碰撞、低绿占比（非草地/树篱）、非水面——黄瓦灰瓦均适用
        const isRoofRowCell = (x, y) => {
          if (x < 0 || y < 0 || x >= w || y >= h) return false;
          const i = y * w + x, inf = cellInfo[i];
          return !walk[i] && inf && inf.greenRatio < 0.35 && inf.blueRatio < 0.15 && !inHouse[i];
        };
        for (const wp of warpsAll) {
          const metaTo = GD && GD.maps && GD.maps[String(wp.to)];
          if (!metaTo || metaTo.type !== 0) continue; // 仅通往室内的门房，排除出村去世界地图的出口
          const wx = wp.x, wy = wp.y;
          let rEnd = -1;
          for (let dy = 1; dy <= 3; dy++) {
            const yy = wy - dy;
            let yc = 0;
            for (let dx = -2; dx <= 2; dx++) if (isRoofRowCell(wx + dx, yy)) yc++;
            if (yc >= 3) { rEnd = yy; break; }
          }
          if (rEnd < 0) continue;
          let rStart = rEnd;
          for (let yy = rEnd - 1; yy >= Math.max(rEnd - 2, 0); yy--) {
            let yc = 0;
            for (let dx = -2; dx <= 2; dx++) if (isRoofRowCell(wx + dx, yy)) yc++;
            if (yc >= 4) rStart = yy; else break;
          }
          let x0 = wx, x1 = wx;
          while (x0 - 1 >= 0 && x0 - 1 > wx - 12 && isRoofRowCell(x0 - 1, rStart) && isRoofRowCell(x0 - 1, rEnd)) x0--;
          while (x1 + 1 < w && x1 + 1 < wx + 12 && isRoofRowCell(x1 + 1, rStart) && isRoofRowCell(x1 + 1, rEnd)) x1++;
          const wallY = (wy === rEnd + 1 || wy === rEnd + 2) ? wy : (rEnd + 1);
          if (inHouse[wallY * w + wx]) continue;
          const hw = x1 - x0 + 1, hh = wallY - rStart + 1;
          if (hw < 2 || hw > 10 || hh < 2 || hh > 5 || wetArr[wallY * w + wx]) continue;
          houseList.push({ x0, x1, y0: rStart, y1: wallY, rEnd, wx, wy: wallY, h: 1.85 });
          for (let yy = rStart; yy <= wallY; yy++) for (let xx = x0; xx <= x1; xx++) inHouse[yy * w + xx] = 1;
        }
      }

      // 室外立体植物格（树篱/灌木，含不可走格）：地面铺草皮、上面放 3D 体素树/灌木，不再画平面像素植物
      const plantSpots = [];
      if (!indoorRoomMode) {
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
          const i = y * w + x, info = cellInfo[i];
          if (inHouse[i] || !info || wetArr[i] || info.blueRatio >= 0.1) continue;
          const hedge = info.greenRatio >= 0.5 && info.greenRatio <= 0.88 && info.base[0] < 82 && info.lumStd >= 14;
          if (info.foliage || hedge) {
            const isWalk = !!walk[i];
            if (!isWalk || info.foliage) {
              const jx = (FS.hash2(x, y) - 0.5) * 0.18, jz = (FS.hash2(y, x) - 0.5) * 0.18;
              const sc = isWalk ? (0.76 + FS.hash2(x + 7, y) * 0.22) : (0.82 + FS.hash2(x + 5, y) * 0.08);
              plantSpots.push({ i, isWalk, spot: { x: x + ox + 0.5 + jx, z: y + oz + 0.5 + jz, palette: info.palette8, scale: sc } });
            }
          }
        }
      }
      const isPlantCell = new Uint8Array(w * h);
      for (const p of plantSpots) { isPlantCell[p.i] = 1; treeSpots.push(p.spot); }
      // 花圃/农田立体小花苗（仅室外村镇，保留花坛土贴图，上面点缀 3D 绿叶与花苞；覆盖红土绿苗格）
      const isFlowerCell = new Uint8Array(w * h);
      if (!indoorRoomMode && !isWorld) {
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
          const i = y * w + x, info = cellInfo[i];
          if (inHouse[i] || isPlantCell[i] || wetArr[i] || !info) continue;
          const isRedCrop = info.greenRatio >= 0.06 && info.greenRatio <= 0.52 && info.base[0] > 95 && info.base[0] > info.base[2] + 35;
          if (isRedCrop) {
            isFlowerCell[i] = 1;
            treeSpots.push({ flower: true, x: x + ox + 0.30, z: y + oz + 0.34, palette: info.palette8, scale: 1.15 });
            treeSpots.push({ flower: true, x: x + ox + 0.70, z: y + oz + 0.68, palette: info.palette8, scale: 1.05 });
          }
        }
      }

      // v38: 计算室外村镇围墙/栅栏与世界地图山脉的合理立体高度（桥/平地/传送格恒为 0，绝不误凸）
      const GDw = window.GAMEDATA || FS.DATA || {};
      const warpSet = new Uint8Array(w * h);
      for (const wp of ((GDw.warps && GDw.warps[String(md.id)]) || [])) {
        if (wp.x >= 0 && wp.y >= 0 && wp.x < w && wp.y < h) warpSet[wp.y * w + wp.x] = 1;
      }
      // v39: 世界地图城镇/神庙/洞口 3D 微缩地标识别（合并同目的地相邻传送格，底面铺草地防止双重贴图）
      const worldLandmarkCell = new Uint8Array(w * h);
      const worldLandmarks = [];
      if (isWorld) {
        const wWarps = ((GDw.warps && GDw.warps[String(md.id)]) || []).filter(wp => {
          const toM = GDw.maps && GDw.maps[String(wp.to)];
          return toM && toM.type === 0 && wp.x >= 0 && wp.y >= 0 && wp.x < w && wp.y < h;
        });
        const used = new Uint8Array(wWarps.length);
        for (let a = 0; a < wWarps.length; a++) {
          if (used[a]) continue;
          used[a] = 1;
          const base = wWarps[a];
          const toM = GDw.maps[String(base.to)];
          const cluster = [base];
          for (let b = a + 1; b < wWarps.length; b++) {
            if (used[b] || wWarps[b].to !== base.to) continue;
            if (cluster.some(c => Math.abs(c.x - wWarps[b].x) + Math.abs(c.y - wWarps[b].y) <= 2)) {
              used[b] = 1;
              cluster.push(wWarps[b]);
            }
          }
          let sx = 0, sy = 0, minX = 1e9, maxX = -1, minY = 1e9, maxY = -1;
          for (const c of cluster) {
            worldLandmarkCell[c.y * w + c.x] = 1;
            sx += c.x; sy += c.y;
            if (c.x < minX) minX = c.x; if (c.x > maxX) maxX = c.x;
            if (c.y < minY) minY = c.y; if (c.y > maxY) maxY = c.y;
          }
          const label = (toM.name || '') + ' ' + (toM.desc || '');
          const kind = /洞|坟|墓|穴|地狱|迷宫/.test(label) ? 'cave'
            : (/山|庙|观|寺|塔|坛/.test(label) ? 'shrine' : 'town');
          worldLandmarks.push({
            cx: sx / cluster.length + 0.5 + ox,
            cz: sy / cluster.length + 0.5 + oz,
            spanX: Math.max(1, maxX - minX + 1),
            spanZ: Math.max(1, maxY - minY + 1),
            kind,
            name: toM.name || ''
          });
        }
      }

      const extH = new Float32Array(w * h);
      if (!indoorRoomMode) {
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
          const i = y * w + x;
          if (walk[i] || wetArr[i] || inHouse[i] || isPlantCell[i] || isFlowerCell[i] || warpSet[i]) continue;
          if (isWorld) {
            // 世界地图不可走山脉/岩壁：温和微缩山脊高度（边缘 0.38、内陆山脊 0.64），绝不拉成 1.85 豆腐块
            let solidN = 0;
            for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
              const xx = x + dx, yy = y + dy;
              if (xx < 0 || yy < 0 || xx >= w || yy >= h) { solidN++; continue; }
              const ni = yy * w + xx;
              if (!walk[ni] && !wetArr[ni] && !isPlantCell[ni]) solidN++;
            }
            extH[i] = solidN >= 4 ? 0.64 : 0.38;
          } else {
            // 室外村镇围墙/栅栏/石壁/无门装饰屋：清晰低矮立体墙（0.56），告别平面贴纸感且不遮挡人物
            extH[i] = 0.56;
          }
        }
      }

      for (let cy0 = 0; cy0 < h; cy0 += CH) for (let cx0 = 0; cx0 < w; cx0 += CH) {
        const mb = new MeshBuilder();
        for (let y = cy0; y < Math.min(h, cy0 + CH); y++) for (let x = cx0; x < Math.min(w, cx0 + CH); x++) {
          const i = y * w + x;
          const info = cellInfo[i] || fallbackInfo;
          if (!info || inHouse[i]) continue;
          const th = topH[i], x0 = x + ox, z0 = y + oz, x1 = x0 + 1, z1 = z0 + 1;
          const yBot = -1.2;

          if (isPlantCell[i]) {
            // 植物格地面统一铺草皮（3D 体素树/灌木已在上面 treeSpots 中放置）
            mb.top(x0, z0, x1, z1, 0, fallbackInfo.top, 0.96, 0);
            continue;
          }

          if (walk[i]) {
            // 走地：树冠格与林间过渡格地面统一铺草皮，上面放 3D 体素树/灌木（消除像素地毯条）
            let forestEdge = false;
            if (!indoorRoomMode && !info.foliage && info.greenRatio > 0.35) {
              let nF = 0;
              for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
                const xx = x + dx, yy = y + dy;
                if (xx >= 0 && yy >= 0 && xx < w && yy < h) {
                  const ii = yy * w + xx, ni = cellInfo[ii];
                  if (walk[ii] && ni && ni.foliage) nF++;
                }
              }
              forestEdge = nF >= 2;
            }
            if (!indoorRoomMode && (info.foliage || forestEdge)) {
              mb.top(x0, z0, x1, z1, 0, fallbackInfo.top, 0.96, 0);
              const jx = (FS.hash2(x, y) - 0.5) * 0.22, jz = (FS.hash2(y, x) - 0.5) * 0.22;
              const sc = (info.foliage ? 0.72 + FS.hash2(x + 7, y) * 0.26 : 0.48 + FS.hash2(x + 3, y) * 0.14);
              treeSpots.push({ x: x0 + 0.5 + jx, z: z0 + 0.5 + jz, palette: info.foliage ? info.palette8 : fallbackPalette(info), scale: sc });
            } else {
              let darkN = 0;
              for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
                const xx = x + dx, yy = y + dy;
                if (xx < 0 || yy < 0 || xx >= w || yy >= h) { darkN += 0.3; continue; }
                if (!walk[yy * w + xx] && !wetArr[yy * w + xx]) darkN += 0.25;
              }
              const ao = Math.max(0.72, 1 - darkN * 0.04);
              mb.top(x0, z0, x1, z1, 0, (isWorld && worldLandmarkCell[i] && fallbackInfo) ? fallbackInfo.top : info.top, ao, 0);
              // 岸边到水面的矮侧沿
              for (const [dx, dy, d] of [[1, 0, 0], [-1, 0, 1], [0, 1, 2], [0, -1, 3]]) {
                const xx = x + dx, yy = y + dy;
                if (xx >= 0 && yy >= 0 && xx < w && yy < h && wetArr[yy * w + xx]) {
                  mb.side(x0, z0, x1, z1, -0.22, 0, d, info.side, 0.62, 0.95);
                }
              }
            }
            continue;
          }

          if (wetArr[i]) {
            let nearLand = 0;
            for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
              const xx = x + dx, yy = y + dy;
              if (xx >= 0 && yy >= 0 && xx < w && yy < h && !wetArr[yy * w + xx]) nearLand = 1;
            }
            mb.top(x0, z0, x1, z1, th, info.top, 1, nearLand ? 2 : 1);
            continue;
          }

          // 非走非水
          if (indoorRoomMode && isWallCell[i]) {
            // 连续静态墙体块：顶为浅木梁压顶盖、侧面为干净墙面截面，整片墙区同高 1.32，绝不变形、无地沟
            const b = 0.045, thW = WALL_H;
            let ix0 = x0, ix1 = x1, iz0 = z0, iz1 = z1;
            for (const [dx, dy, d] of [[1, 0, 0], [-1, 0, 1], [0, 1, 2], [0, -1, 3]]) {
              const xx = x + dx, yy = y + dy;
              let fromY = yBot;
              if (xx >= 0 && yy >= 0 && xx < w && yy < h) fromY = wetArr[yy * w + xx] ? -0.5 : (walk[yy * w + xx] ? 0 : thW);
              if (fromY < thW - b * 1.3) {
                const yR = thW - b * 0.9;
                mb.side(x0, z0, x1, z1, fromY, yR, d, info.side, 0.7, 0.95);
                const rr = info.rim || info.side;
                if (d === 0) { ix1 = x1 - b; mb.quad([x1, yR, z1, 0.95], [x1, yR, z0, 0.95], [ix1, thW, z0, 1.05], [ix1, thW, z1, 1.05], [0.707, 0.707, 0], rr); }
                else if (d === 1) { ix0 = x0 + b; mb.quad([x0, yR, z0, 0.95], [x0, yR, z1, 0.95], [ix0, thW, z1, 1.05], [ix0, thW, z0, 1.05], [-0.707, 0.707, 0], rr); }
                else if (d === 2) { iz1 = z1 - b; mb.quad([x0, yR, z1, 0.95], [x1, yR, z1, 0.95], [ix1, thW, iz1, 1.05], [ix0, thW, iz1, 1.05], [0, 0.707, 0.707], rr); }
                else { iz0 = z0 + b; mb.quad([x1, yR, z0, 0.95], [x0, yR, z0, 0.95], [ix0, thW, iz0, 1.05], [ix1, thW, iz0, 1.05], [0, 0.707, -0.707], rr); }
              }
            }
            mb.top(ix0, iz0, ix1, iz1, thW, info.cap, 1, 0);
          } else if (!indoorRoomMode) {
            // v38: 室外村镇围墙/栅栏与世界地图山脉使用温和倒角立体体块（extH[i]），花圃/传送格保持平整
            const eh = extH[i] || 0;
            if (eh > 0.05) {
              const b = 0.05;
              let ix0 = x0, ix1 = x1, iz0 = z0, iz1 = z1;
              for (const [dx, dy, d] of [[1, 0, 0], [-1, 0, 1], [0, 1, 2], [0, -1, 3]]) {
                const xx = x + dx, yy = y + dy;
                let fromY = yBot;
                if (xx >= 0 && yy >= 0 && xx < w && yy < h) {
                  const ni = yy * w + xx;
                  fromY = wetArr[ni] ? -0.22 : (inHouse[ni] ? 1.5 : (extH[ni] || 0));
                }
                if (fromY < eh - b * 1.2) {
                  const yR = eh - b * 0.9;
                  mb.side(x0, z0, x1, z1, fromY, yR, d, info.side, 0.66, 0.94);
                  const rr = info.rim || info.side;
                  if (d === 0) { ix1 = x1 - b; mb.quad([x1, yR, z1, 0.94], [x1, yR, z0, 0.94], [ix1, eh, z0, 1.04], [ix1, eh, z1, 1.04], [0.707, 0.707, 0], rr); }
                  else if (d === 1) { ix0 = x0 + b; mb.quad([x0, yR, z0, 0.94], [x0, yR, z1, 0.94], [ix0, eh, z1, 1.04], [ix0, eh, z0, 1.04], [-0.707, 0.707, 0], rr); }
                  else if (d === 2) { iz1 = z1 - b; mb.quad([x0, yR, z1, 0.94], [x1, yR, z1, 0.94], [ix1, eh, iz1, 1.04], [ix0, eh, iz1, 1.04], [0, 0.707, 0.707], rr); }
                  else { iz0 = z0 + b; mb.quad([x1, yR, z0, 0.94], [x0, yR, z0, 0.94], [ix0, eh, iz0, 1.04], [ix1, eh, iz0, 1.04], [0, 0.707, -0.707], rr); }
                }
              }
              mb.top(ix0, iz0, ix1, iz1, eh, info.top, 0.98, 0);
            } else {
              mb.top(x0, z0, x1, z1, 0, info.top, 0.96, 0);
              for (const [dx, dy, d] of [[1, 0, 0], [-1, 0, 1], [0, 1, 2], [0, -1, 3]]) {
                const xx = x + dx, yy = y + dy;
                if (xx >= 0 && yy >= 0 && xx < w && yy < h && wetArr[yy * w + xx]) {
                  mb.side(x0, z0, x1, z1, -0.22, 0, d, info.side, 0.62, 0.95);
                }
              }
            }
          } else {
            // 室内家具体块（保留自身顶面贴图、高度 0.62、45°倒角）
            const b = 0.045;
            const topR = info.top, sideR = info.side;
            let ix0 = x0, ix1 = x1, iz0 = z0, iz1 = z1;
            for (const [dx, dy, d] of [[1, 0, 0], [-1, 0, 1], [0, 1, 2], [0, -1, 3]]) {
              const xx = x + dx, yy = y + dy;
              let fromY = yBot;
              if (xx >= 0 && yy >= 0 && xx < w && yy < h) fromY = wetArr[yy * w + xx] ? -0.5 : topH[yy * w + xx];
              if (fromY < th - b * 1.3) {
                const yR = th - b * 0.9;
                mb.side(x0, z0, x1, z1, fromY, yR, d, sideR, 0.62, 0.92);
                const rr = info.rim || sideR;
                if (d === 0) { ix1 = x1 - b; mb.quad([x1, yR, z1, 0.95], [x1, yR, z0, 0.95], [ix1, th, z0, 1.05], [ix1, th, z1, 1.05], [0.707, 0.707, 0], rr); }
                else if (d === 1) { ix0 = x0 + b; mb.quad([x0, yR, z0, 0.95], [x0, yR, z1, 0.95], [ix0, th, z1, 1.05], [ix0, th, z0, 1.05], [-0.707, 0.707, 0], rr); }
                else if (d === 2) { iz1 = z1 - b; mb.quad([x0, yR, z1, 0.95], [x1, yR, z1, 0.95], [ix1, th, iz1, 1.05], [ix0, th, iz1, 1.05], [0, 0.707, 0.707], rr); }
                else { iz0 = z0 + b; mb.quad([x1, yR, z0, 0.95], [x0, yR, z0, 0.95], [ix0, th, iz0, 1.05], [ix1, th, iz0, 1.05], [0, 0.707, -0.707], rr); }
              }
            }
            mb.top(ix0, iz0, ix1, iz1, th, topR, 1, 0);
          }
        }
        if (mb.count > 0) {
          const m = new THREE.Mesh(mb.toGeometry(), mat);
          m.castShadow = true; m.receiveShadow = true;
          group.add(m); chunks.push(m);
        }
      }

      // 生成 3D 房屋：下部墙身(0..1.5) + 悬挑屋顶盖板(1.5..1.85)，屋檐贴招牌贴图、顶面纯瓦片
      const WALL_TOP = 1.5, ROOF_TOP = 1.85, EAVE = 0.14;
      for (const H of houseList) {
        const hb = new MeshBuilder();
        const x0w = H.x0 + ox, x1w = H.x1 + 1 + ox, z0w = H.y0 + oz, z1w = H.y1 + 1 + oz;
        // 1. 墙身侧立面（0..WALL_TOP）
        for (let x = H.x0; x <= H.x1; x++) {
          const frontInf = cellInfo[H.y1 * w + x] || fallbackInfo;
          hb.side(x + ox, z0w, x + 1 + ox, z1w, -0.05, WALL_TOP, 2, frontInf.top, 0.84, 1.0);
          const backInf = cellInfo[H.y1 * w + H.x0] || frontInf;
          hb.side(x + ox, z0w, x + 1 + ox, z1w, -0.05, WALL_TOP, 3, backInf.side, 0.65, 0.95);
        }
        const plasterInf = cellInfo[H.y1 * w + H.x0] || cellInfo[H.y1 * w + H.wx] || fallbackInfo;
        for (let z = H.y0; z <= H.y1; z++) {
          hb.side(x1w, z + oz, x1w, z + 1 + oz, -0.05, WALL_TOP, 0, plasterInf.side, 0.62, 0.95);
          hb.side(x0w, z + oz, x0w, z + 1 + oz, -0.05, WALL_TOP, 1, plasterInf.side, 0.62, 0.95);
        }
        // 2. 屋顶盖板四周一圈檐口立面（用 rEnd 屋檐行贴图，正南檐口正好带招牌）
        const ex0 = x0w - EAVE, ex1 = x1w + EAVE, ez0 = z0w - EAVE, ez1 = z1w + EAVE;
        // 檐口四边切片绘制，正南按列对齐方便招牌居中在门上
        const southCols = H.x1 - H.x0 + 1;
        for (let k = 0; k < southCols; k++) {
          const segW = (ex1 - ex0) / southCols;
          const sx0 = ex0 + k * segW, sx1 = sx0 + segW;
          const colX = Math.min(H.x1, H.x0 + Math.floor((k + 0.5) / southCols * southCols));
          const eInf = cellInfo[H.rEnd * w + colX] || fallbackInfo;
          hb.side(sx0, ez0, sx1, ez1, WALL_TOP, ROOF_TOP, 2, eInf.top, 0.85, 1.0);
        }
        const eAvg = cellInfo[H.rEnd * w + H.wx] || cellInfo[H.rEnd * w + H.x0] || fallbackInfo;
        for (let z = H.y0; z <= H.y1; z++) {
          const segD = (ez1 - ez0) / (H.y1 - H.y0 + 1);
          const sz0 = ez0 + (z - H.y0) * segD, sz1 = sz0 + segD;
          hb.side(ex1, sz0, ex1, sz1, WALL_TOP, ROOF_TOP, 0, eAvg.side, 0.7, 0.95);
          hb.side(ex0, sz0, ex0, sz1, WALL_TOP, ROOF_TOP, 1, eAvg.side, 0.7, 0.95);
        }
        for (let x = H.x0; x <= H.x1; x++) {
          const segW = (ex1 - ex0) / southCols;
          const sx0 = ex0 + (x - H.x0) * segW, sx1 = sx0 + segW;
          hb.side(sx0, ez0, sx1, ez0, WALL_TOP, ROOF_TOP, 3, eAvg.side, 0.7, 0.95);
        }
        // 3. 屋顶盖板顶面（纯屋顶瓦片 rStart 行贴图，外圈外扩到悬挑檐口边界）
        for (let y = H.y0; y <= H.y1; y++) {
          for (let x = H.x0; x <= H.x1; x++) {
            const inf = cellInfo[H.y0 * w + x] || cellInfo[Math.min(y, H.rEnd) * w + x] || fallbackInfo;
            const tx0 = x + ox - (x === H.x0 ? EAVE : 0), tx1 = x + 1 + ox + (x === H.x1 ? EAVE : 0);
            const tz0 = y + oz - (y === H.y0 ? EAVE : 0), tz1 = y + 1 + oz + (y === H.y1 ? EAVE : 0);
            hb.top(tx0, tz0, tx1, tz1, ROOF_TOP, inf.top, 1, 0);
          }
        }
        if (hb.count > 0) {
          const m = new THREE.Mesh(hb.toGeometry(), mat);
          m.castShadow = true; m.receiveShadow = true;
          group.add(m); chunks.push(m);
        }
      }


      // v39: 生成世界地图 3D 微缩地标（城镇飞檐楼阁 / 仙山亭台 / 岩石洞窟）
      if (isWorld && worldLandmarks.length) {
        const lmGroup = new THREE.Group();
        const lmDisposables = [];
        const mkMat = (hex, rough, metal, em) => {
          const m = new THREE.MeshStandardMaterial({ color: hex, roughness: rough != null ? rough : 0.78, metalness: metal || 0, emissive: em || 0x000000 });
          lmDisposables.push(m);
          return m;
        };
        const mStone = mkMat(0x8a8275, 0.88);
        const mWall  = mkMat(0xe5d6b8, 0.82);
        const mRed   = mkMat(0x9e2b20, 0.72);
        const mRoofR = mkMat(0xb83624, 0.65);
        const mRoofT = mkMat(0x286b68, 0.65);
        const mGold  = mkMat(0xdca93c, 0.42, 0.45, 0x261804);
        const mDoor  = mkMat(0x221610, 0.92);
        const mRock  = mkMat(0x6e4736, 0.90);
        const mCave  = mkMat(0x160e0c, 0.95);

        const addBox = (parent, bw, bh, bd, mat, px, py, pz) => {
          const g = new THREE.BoxGeometry(bw, bh, bd);
          lmDisposables.push(g);
          const m = new THREE.Mesh(g, mat);
          m.position.set(px, py, pz);
          m.castShadow = true; m.receiveShadow = true;
          parent.add(m);
          return m;
        };
        const addCone = (parent, r, h, seg, mat, px, py, pz, ry) => {
          const g = new THREE.ConeGeometry(r, h, seg);
          lmDisposables.push(g);
          const m = new THREE.Mesh(g, mat);
          m.position.set(px, py, pz);
          if (ry) m.rotation.y = ry;
          m.castShadow = true; m.receiveShadow = true;
          parent.add(m);
          return m;
        };

        for (const lm of worldLandmarks) {
          const node = new THREE.Group();
          node.position.set(lm.cx, 0, lm.cz);
          const sx = Math.min(1.65, 0.86 * lm.spanX);
          const sz = Math.min(1.2, 0.84 * lm.spanZ);
          if (lm.kind === 'cave') {
            // 岩石山洞拱门
            addBox(node, sx * 0.95, 0.12, sz * 0.85, mStone, 0, 0.06, 0);
            addBox(node, sx * 0.86, 0.56, sz * 0.72, mRock, 0, 0.36, -0.04);
            addCone(node, sx * 0.54, 0.38, 5, mRock, 0, 0.80, -0.04, 0.3);
            addBox(node, sx * 0.42, 0.42, 0.12, mCave, 0, 0.27, sz * 0.33);
          } else if (lm.kind === 'shrine') {
            // 仙山神庙双层飞檐宝塔
            addBox(node, sx * 0.94, 0.14, sz * 0.94, mStone, 0, 0.07, 0);
            addBox(node, sx * 0.64, 0.40, sz * 0.64, mWall, 0, 0.34, 0);
            addBox(node, sx * 0.22, 0.26, 0.08, mDoor, 0, 0.25, sz * 0.33);
            addCone(node, sx * 0.64, 0.32, 4, mRoofT, 0, 0.68, 0, Math.PI / 4);
            addBox(node, sx * 0.40, 0.24, sz * 0.40, mRed, 0, 0.90, 0);
            addCone(node, sx * 0.46, 0.30, 4, mRoofT, 0, 1.14, 0, Math.PI / 4);
            addBox(node, 0.10, 0.14, 0.10, mGold, 0, 1.32, 0);
          } else {
            // 微缩中国古城镇（石台 + 城墙 + 朱红飞檐大殿 + 金脊）
            addBox(node, sx * 0.98, 0.12, sz * 0.96, mStone, 0, 0.06, 0);
            addBox(node, sx * 0.84, 0.40, sz * 0.72, mWall, 0, 0.32, -0.02);
            addBox(node, sx * 0.88, 0.10, sz * 0.76, mRed, 0, 0.54, -0.02);
            addBox(node, sx * 0.24, 0.28, 0.10, mDoor, 0, 0.26, sz * 0.34);
            // 城垛/红柱点缀
            addBox(node, 0.12, 0.44, 0.12, mRed, -sx * 0.38, 0.34, sz * 0.32);
            addBox(node, 0.12, 0.44, 0.12, mRed,  sx * 0.38, 0.34, sz * 0.32);
            // 四坡飞檐朱红瓦顶 + 金色屋脊
            addCone(node, Math.max(sx, sz) * 0.66, 0.44, 4, mRoofR, 0, 0.80, -0.02, Math.PI / 4);
            addBox(node, sx * 0.32, 0.08, 0.08, mGold, 0, 1.03, -0.02);
          }
          lmGroup.add(node);
        }
        group.add(lmGroup);
        extraDisposables.push(() => { for (const d of lmDisposables) d.dispose(); });
      }

      // 2D 圆柱朝向像素树（松树/柳树）InstancedMesh 合批，替代 3D 体素方块树
      let treeBills = null, treeMeshRef = null, lastCamPos = null;
      if (treeSpots.length && FS.buildBillboardTrees) {
        const tr = FS.buildBillboardTrees(treeSpots);
        if (tr) { treeBills = tr; treeMeshRef = tr.group; group.add(tr.group); extraDisposables.push(() => tr.dispose()); }
      }

      // 底座
      const plinthMat = new THREE.MeshStandardMaterial({ color: 0x1c1612, roughness: 0.7, metalness: 0.2 });
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 1.6, 0.55, h + 1.6), plinthMat);
      plinth.position.set(0, -0.505, 0); plinth.receiveShadow = true; group.add(plinth);
      const trimMat = new THREE.MeshStandardMaterial({ color: 0x8a6a2c, roughness: 0.4, metalness: 0.7, emissive: 0x241804 });
      const trim = new THREE.Mesh(new THREE.BoxGeometry(w + 1.72, 0.06, h + 1.72), trimMat);
      trim.position.set(0, -0.24, 0); group.add(trim);

      scene.add(group);

      // 灯光与氛围
      const lightsGroup = new THREE.Group();
      scene.add(lightsGroup);
      const hemi = new THREE.HemisphereLight(0xb6d4ff, 0x54433a, 0.95);
      lightsGroup.add(hemi);
      const sun = new THREE.DirectionalLight(0xfff1d6, 1.75);
      sun.position.set(w * 0.26, 32, h * 0.24);
      sun.target.position.set(0, 0, 0);
      const shadowRes = FS.qualityPreset === 'low' ? 1024 : 2048;
      sun.shadow.mapSize.set(shadowRes, shadowRes);
      const ext = Math.max(w, h) * 0.62;
      sun.shadow.camera.left = -ext; sun.shadow.camera.right = ext;
      sun.shadow.camera.top = ext; sun.shadow.camera.bottom = -ext;
      sun.shadow.camera.near = 1; sun.shadow.camera.far = 120;
      sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.025;
      sun.castShadow = true;
      lightsGroup.add(sun); lightsGroup.add(sun.target);

      // v38: 柔和不可见局部暖光源（彻底移除半空可见发光球与浮空木框；世界地图纯日光无乱飘橙光点）
      const pointLights = [];
      let lanternGeo = null, lanternMat = null, lanternIM = null, frameGeo = null, frameMat = null, frameIM = null;
      if (!isWorld) {
        const GDl = window.GAMEDATA || FS.DATA || {};
        const warpListL = (GDl.warps && GDl.warps[String(md.id)]) || [];
        const candSpots = [];
        for (const wr of warpListL.slice(0, 2)) {
          const wx = wr.x + 0.5 - w / 2, wz = wr.y + 0.5 - h / 2;
          if (!candSpots.some(s => Math.hypot(s[0] - wx, s[1] - wz) < 6)) candSpots.push([wx, wz]);
        }
        const quads = [[0.24, 0.24], [0.76, 0.24], [0.24, 0.76], [0.76, 0.76]];
        for (const [qx, qy] of quads) {
          const tx0 = Math.round(qx * w), ty0 = Math.round(qy * h);
          let bestC = null, bestScore = 1e9;
          for (let r = 0; r <= 10 && !bestC; r += 1) {
            for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
              const xx = tx0 + dx, yy = ty0 + dy;
              if (xx < 1 || yy < 1 || xx >= w - 1 || yy >= h - 1) continue;
              const ii = yy * w + xx;
              if (!walk[ii] || wetArr[ii]) continue;
              let nearWall = 0;
              for (const [dx2, dy2] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!walk[(yy + dy2) * w + (xx + dx2)]) nearWall++;
              if (!nearWall) continue;
              const wx = xx + 0.5 - w / 2, wz = yy + 0.5 - h / 2;
              if (candSpots.some(s => Math.hypot(s[0] - wx, s[1] - wz) < 6)) continue;
              const sc = Math.hypot(dx, dy);
              if (sc < bestScore) { bestScore = sc; bestC = [wx, wz]; }
            }
          }
          if (bestC && candSpots.length < 4) candSpots.push(bestC);
        }
        for (const [wx, wz] of candSpots.slice(0, 4)) {
          const pl = new THREE.PointLight(0xffa64d, isIndoor ? 1.35 : 0.95, 10, 2);
          pl.position.set(wx, 2.35, wz);
          lightsGroup.add(pl); pointLights.push(pl);
        }
      }
      let plBase = isIndoor ? 1.35 : 0.95;

      scene.fog = new THREE.FogExp2(0x17121e, 0.02);
      scene.background = new THREE.Color(0x0b0d14);

      const dustN = 260, dpos = new Float32Array(dustN * 3), dphase = new Float32Array(dustN);
      for (let i = 0; i < dustN; i++) { dpos[i * 3] = FS.rand(-w / 2, w / 2); dpos[i * 3 + 1] = FS.rand(0.3, 6); dpos[i * 3 + 2] = FS.rand(-h / 2, h / 2); dphase[i] = FS.rand(0, 6.28); }
      const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dpos, 3));
      const dm = new THREE.PointsMaterial({ size: 0.14, map: FS.Assets.glowTexture(), color: 0xffd58a, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending });
      const dust = new THREE.Points(dg, dm); lightsGroup.add(dust);

      const beamMat = new THREE.MeshBasicMaterial({ map: bevelTexture(), color: 0xffd89c, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
      const beamGroup = new THREE.Group(), beamGeos = [];
      for (let b = 0; b < (isIndoor ? 10 : 6); b++) {
        const bw = FS.rand(1.6, 3.4), bh = FS.rand(12, 16);
        const g1 = new THREE.PlaneGeometry(bw, bh), g2 = new THREE.PlaneGeometry(bw, bh); g2.rotateY(Math.PI / 2);
        const holder = new THREE.Group(); holder.add(new THREE.Mesh(g1, beamMat)); holder.add(new THREE.Mesh(g2, beamMat));
        holder.position.set(FS.rand(-w * 0.42, w * 0.42), 6.2, FS.rand(-h * 0.42, h * 0.42));
        holder.rotation.z = -0.28; holder.rotation.x = 0.22;
        beamGroup.add(holder); beamGeos.push(g1, g2);
      }
      lightsGroup.add(beamGroup);
      let beamBaseOpacity = 0.1;

      let rain = null;
      if (md.id === 255 || md.id === 256 || md.id === 2) {
        const drops = 900, rpos = new Float32Array(drops * 6);
        for (let i = 0; i < drops; i++) {
          const x = FS.rand(-w / 2, w / 2), y = FS.rand(1, 14), z = FS.rand(-h / 2, h / 2);
          rpos[i * 6] = x; rpos[i * 6 + 1] = y; rpos[i * 6 + 2] = z;
          rpos[i * 6 + 3] = x + 0.06; rpos[i * 6 + 4] = y - 0.55; rpos[i * 6 + 5] = z;
        }
        const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(rpos, 3));
        rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0xb8d8ff, transparent: true, opacity: 0.15, depthWrite: false }));
        lightsGroup.add(rain);
      }

      const worldObj = {
        group, mat, treeMesh: treeMeshRef, houses: houseList, plantCount: plantSpots.length, lightsGroup, sun, hemi, pointLights, dust, rain, dphase, beamMat, beamGroup,
        w, h, ox, oz, walk, enc, topH, isIndoor, isWorld, wet: wetArr,
        applyPreset(presetId) {
          const p = FS.STYLE_PRESETS[presetId] || FS.STYLE_PRESETS.octopath;
          FS.stylePresetId = FS.STYLE_PRESETS[presetId] ? presetId : 'octopath';
          sun.color.setHex(p.sunColor);
          sun.intensity = indoorRoomMode ? Math.min(1.6, p.sunInt[0]) : Math.min(1.75, p.sunInt[1]);
          sun.position.set(w * p.sunPos[0], p.sunPos[1], h * p.sunPos[2]);
          hemi.color.setHex(p.hemiSky); hemi.groundColor.setHex(p.hemiGround);
          hemi.intensity = indoorRoomMode ? p.hemiInt[0] : p.hemiInt[1];
          plBase = indoorRoomMode ? 1.9 : 1.6;
          pointLights.forEach(pl => { pl.color.setHex(0xff9a3c); pl.intensity = plBase; });
          const fogHex = indoorRoomMode ? p.fogIn : p.fogOut;
          scene.fog.color.setHex(fogHex); scene.fog.density = indoorRoomMode ? p.fogDensity[0] : p.fogDensity[1];
          scene.background.setHex(fogHex).multiplyScalar(0.42);
          beamMat.color.setHex(p.beamColor);
          beamBaseOpacity = indoorRoomMode ? p.beamOpacity : p.beamOpacity * 0.5;
          beamMat.opacity = beamBaseOpacity;
          beamGroup.visible = p.beamOpacity > 0.02;
          dm.color.setHex(p.dustColor);
          FS.dofBase = p.dof; FS.focusWBase = p.focusW;
          const gp = window.Game && Game.post ? Game.post.params : null;
          if (gp) {
            gp.bloomStrength = (FS.userBloomStrength != null) ? FS.userBloomStrength : 0.45;
            gp.bloomThreshold = 0.80; gp.bloomRadius = 0.35;
            gp.exposure = 1.1; // 保持 ACES 曝光 1.05–1.15 与 Bloom 阈值 0.80 参数标准
            gp.saturation = p.sat; gp.vignette = p.vignette;
            gp.dofAmount = (FS.userDofAmount != null) ? FS.userDofAmount : p.dof;
            gp.focusWidth = p.focusW;
            gp.shadowTint = p.shadowTint; gp.highTint = p.highTint;
          }
        },
        dispose() {
          scene.remove(group); scene.remove(lightsGroup);
          chunks.forEach(c => c.geometry.dispose());
          extraDisposables.forEach(fn => fn());
          plinth.geometry.dispose(); trim.geometry.dispose();
          mat.dispose(); plinthMat.dispose(); trimMat.dispose();
          if (lanternIM) { lanternIM.dispose(); lanternGeo.dispose(); lanternMat.dispose(); }
          if (frameIM) { frameIM.dispose(); frameGeo.dispose(); frameMat.dispose(); }
          atlas.tex.dispose(); atlas.normal.dispose();
          dust.geometry.dispose(); dm.dispose();
          beamMat.dispose(); beamGeos.forEach(gg => gg.dispose());
          if (rain) { rain.geometry.dispose(); rain.material.dispose(); }
        },
        update(t, dt, camPos) {
          if (mat.userData.shader) mat.userData.shader.uniforms.uTime.value = t;
          if (treeBills) { if (camPos) lastCamPos = camPos; treeBills.update(lastCamPos); }
          for (let i = 0; i < pointLights.length; i++) pointLights[i].intensity = plBase * (1 + Math.sin(t * 5.4 + i * 2.1) * 0.14 + Math.sin(t * 11.3 + i) * 0.05);
          if (beamGroup.visible) beamMat.opacity = beamBaseOpacity * (0.86 + 0.14 * Math.sin(t * 0.55));
          const pos = dust.geometry.attributes.position.array;
          for (let i = 0; i < dustN; i++) {
            pos[i * 3 + 1] += Math.sin(t * 0.6 + dphase[i]) * dt * 0.18;
            pos[i * 3] += Math.cos(t * 0.4 + dphase[i]) * dt * 0.1;
            if (pos[i * 3 + 1] > 6.5) pos[i * 3 + 1] = 0.3;
          }
          dust.geometry.attributes.position.needsUpdate = true;
          if (rain) {
            const rp = rain.geometry.attributes.position.array;
            for (let i = 0; i < rp.length; i += 6) {
              rp[i + 1] -= dt * 18; rp[i + 4] -= dt * 18;
              if (rp[i + 1] < 0) {
                const nx = FS.rand(-w / 2, w / 2), nz = FS.rand(-h / 2, h / 2);
                rp[i] = nx; rp[i + 1] = 14; rp[i + 2] = nz; rp[i + 3] = nx + 0.06; rp[i + 4] = 13.45; rp[i + 5] = nz;
              }
            }
            rain.geometry.attributes.position.needsUpdate = true;
          }
        }
      };
      worldObj.applyPreset(FS.stylePresetId || 'octopath');
      return worldObj;
    },

    isWalkable(world, wx, wz, radius) {
      radius = radius || 0.26;
      const pts = [[0, 0], [radius, 0], [-radius, 0], [0, radius], [0, -radius], [radius * 0.7, radius * 0.7], [-radius * 0.7, radius * 0.7], [radius * 0.7, -radius * 0.7], [-radius * 0.7, -radius * 0.7]];
      for (const [dx, dz] of pts) {
        const tx = Math.floor(wx + dx - world.ox), ty = Math.floor(wz + dz - world.oz);
        if (tx < 0 || ty < 0 || tx >= world.w || ty >= world.h) return false;
        if (!world.walk[ty * world.w + tx]) return false;
      }
      return true;
    },

    tileCenter(wx, wz, world) {
      return [Math.floor(wx - world.ox), Math.floor(wz - world.oz)];
    }
  };
})();
