/* 真 3D 体素角色手办 & 体素树木（由原版像素贴图生成有厚度与实阴影的体素几何） */
(function () {
  'use strict';
  const FS = window.FS;

  const geoCache = new Map(); // key -> BufferGeometry（跨角色共享，地图切换时统一释放）
  // 非索引长方体六面顶点生成：每面独立配色（正面贴正面图、背面贴背面图，光照由引擎真实计算）
  function makeBoxPush(P, N, C) {
    const toLin = (c) => {
      const v = FS.clamp(c / 255, 0, 1);
      return Math.pow(v, 2.2);
    };
    return function (cx, cy, cz, sx, sy, sz, colFront, colBack) {
      const front = [toLin(colFront[0]), toLin(colFront[1]), toLin(colFront[2])];
      const backSrc = colBack || colFront;
      const back = [toLin(backSrc[0]), toLin(backSrc[1]), toLin(backSrc[2])];
      const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
      const x0 = cx - hx, x1 = cx + hx, y0 = cy - hy, y1 = cy + hy, z0 = cz - hz, z1 = cz + hz;
      const faces = [
        { n: [0, 0, 1], c: front, v: [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]] },
        { n: [0, 0, -1], c: back, v: [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]] },
        { n: [1, 0, 0], c: front, v: [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]] },
        { n: [-1, 0, 0], c: front, v: [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]] },
        { n: [0, 1, 0], c: front, v: [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]] },
        { n: [0, -1, 0], c: front, v: [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]] }
      ];
      // 校验绕序（外法线逆时针）：
      const orderByNormal = {
        '0,0,1': [0, 1, 2, 0, 2, 3],
        '0,0,-1': [0, 1, 2, 0, 2, 3],
        '1,0,0': [0, 1, 2, 0, 2, 3],
        '-1,0,0': [0, 1, 2, 0, 2, 3],
        '0,1,0': [0, 1, 2, 0, 2, 3],
        '0,-1,0': [0, 1, 2, 0, 2, 3]
      };
      for (const f of faces) {
        const r = f.c[0], g = f.c[1], b = f.c[2];
        for (const idx of orderByNormal[f.n.join(',')]) {
          const vv = f.v[idx];
          P.push(vv[0], vv[1], vv[2]);
          N.push(f.n[0], f.n[1], f.n[2]);
          C.push(r, g, b);
        }
      }
    };
  }

  function sampleGrid(data, iw, ih, gx, gy, cell) {
    let sr = 0, sg = 0, sb = 0, sa = 0, cnt = 0;
    for (let py = gy * cell; py < (gy + 1) * cell && py < ih; py++) {
      for (let px = gx * cell; px < (gx + 1) * cell && px < iw; px++) {
        const o = (py * iw + px) * 4;
        sr += data[o]; sg += data[o + 1]; sb += data[o + 2]; sa += data[o + 3]; cnt++;
      }
    }
    return cnt ? { col: [sr / cnt, sg / cnt, sb / cnt], alpha: sa / cnt } : { col: [0, 0, 0], alpha: 0 };
  }

  // 双面 3D 体素角色：+Z 面贴正面像素，-Z 面贴背面像素（后脑勺/后背），侧面与顶底真实受光
  function buildVoxelGeoFromImage(im, backIm, targetH, depth) {
    const iw = im.width, ih = im.height;
    const readData = (src) => {
      const c = document.createElement('canvas');
      c.width = src.width; c.height = src.height;
      const g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(src, 0, 0);
      return { d: g.getImageData(0, 0, src.width, src.height).data, w: src.width, h: src.height };
    };
    const F = readData(im), B = backIm ? readData(backIm) : null;
    const cell = 4;
    const gw = Math.floor(iw / cell), gh = Math.floor(ih / cell);
    const cells = [];
    let minGx = 1e9, maxGx = -1, minGy = 1e9, maxGy = -1;
    for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) {
      const s = sampleGrid(F.d, F.w, F.h, gx, gy, cell);
      if (s.alpha > 115) {
        let bcol = s.col;
        if (B) {
          // 背面图与正面图尺寸可能略不同，按相对位置采样
          const bCols = Math.max(1, Math.floor(B.w / cell));
          const bx = Math.min(bCols - 1, Math.floor((1 - (gx + 0.5) / gw) * bCols));
          const by = Math.min(Math.floor(B.h / cell) - 1, Math.floor(((gy + 0.5) / gh) * (B.h / cell)));
          const bs = sampleGrid(B.d, B.w, B.h, bx, by, cell);
          if (bs.alpha > 100) bcol = bs.col;
        }
        cells.push({ gx, gy, col: s.col, bcol });
        if (gx < minGx) minGx = gx; if (gx > maxGx) maxGx = gx;
        if (gy < minGy) minGy = gy; if (gy > maxGy) maxGy = gy;
      }
    }
    if (!cells.length) return new THREE.BoxGeometry(0.4, targetH, depth);
    const rows = maxGy - minGy + 1;
    const unit = targetH / rows;
    const xMid = (minGx + maxGx + 1) * 0.5;
    const P = [], N = [], C = [];
    const addBox = makeBoxPush(P, N, C);
    for (const b of cells) {
      const cx = (b.gx + 0.5 - xMid) * unit;
      const cy = (maxGy - b.gy + 0.5) * unit;
      addBox(cx, cy, 0, unit * 1.03, unit * 1.03, depth, b.col, b.bcol);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    geo.computeBoundingSphere();
    return geo;
  }



  const VoxelChar = FS.VoxelChar = class {
    constructor(geoInit, worldH, depth) {
      this.isVoxel = true;
      this.worldHeight = worldH || 1.1;
      this.depth = depth || 0.42;
      this.userData = {};
      this.mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.66, metalness: 0.04 });
      this.mesh = new THREE.Mesh(geoInit, this.mat);
      this.mesh.castShadow = true;
      this.mesh.receiveShadow = true;
      this.group = new THREE.Group();
      this.group.add(this.mesh);

      // 接触软阴影
      const sg = new THREE.PlaneGeometry(1, 1);
      sg.rotateX(-Math.PI / 2);
      this.shadow = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({
        map: FS.Assets.glowTexture(), color: 0x000000, transparent: true, opacity: 0.62, depthWrite: false
      }));
      this.shadow.scale.set(0.85, 1, 0.65);
      this.shadow.position.y = 0.015;
      this.group.add(this.shadow);

      this.dirGeos = {};   // dirKey -> [geo0, geo1]（共享缓存几何，不随实例 dispose）
      this.geoUrls = {};   // dirKey -> [url0, url1]
      this.dirKey = 'down';
      this.animT = 0;
      this.flashT = 0;
      this.curYaw = 0;
      this.targetYaw = 0;
      this._lastGeo = geoInit;
    }



    setInfoGeo(geo) {
      if (geo && geo !== this._lastGeo) { this.mesh.geometry = geo; this._lastGeo = geo; }
    }

    // 设置四方向体素几何与目标世界朝向（yaw 弧度：0=+Z(南/正脸), PI=北/背）
    setupVoxelFrames(dirsGeos, startDirKey, startYaw) {
      this.dirGeos = dirsGeos;
      this.dirKey = startDirKey || 'down';
      this.targetYaw = startYaw || 0;
      this.curYaw = this.targetYaw;
      this.mesh.rotation.y = this.curYaw;
      this.setInfoGeo(this.dirGeos[this.dirKey][0]);
      this.userData.worldYaw = this.targetYaw;
    }

    setDir(dOrKey) {
      const k = typeof dOrKey === 'number' ? (FS.DIR_KEY[dOrKey] || 'down') : dOrKey;
      this.dirKey = k;
      this.targetYaw = FS.DIR_YAW[k] || 0;
      if (this.dirGeos[k]) this.setInfoGeo(this.dirGeos[k][0]);
    }

    faceCamera() { /* 3D 体素角色在 3D 空间自转，不面向镜头旋转 */ }

    animate(dt, moving) {
      if (this.userData && this.userData.worldYaw != null) this.targetYaw = this.userData.worldYaw;
      let d = this.targetYaw - this.curYaw;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      this.curYaw += d * Math.min(1, dt * 13);
      this.mesh.rotation.y = this.curYaw;

      const gArr = this.dirGeos.walk;
      if (!gArr) return;
      if (moving) {
        this.animT += dt;
        const idx = Math.floor(this.animT * 7.5) % 2;
        this.setInfoGeo(gArr[idx] || gArr[0]);
        this.mesh.position.y = Math.abs(Math.sin(this.animT * 15)) * 0.04;
      } else {
        this.animT = 0;
        this.setInfoGeo(gArr[0]);
        this.mesh.position.y = 0;
      }
    }

    flash(dt) {
      if (this.flashT > 0) {
        this.flashT -= dt;
        const on = Math.floor(this.flashT * 20) % 2 === 0;
        this.mat.color.setRGB(on ? 2.6 : 1, on ? 0.65 : 1, on ? 0.5 : 1);
      } else {
        this.mat.color.setRGB(1, 1, 1);
      }
    }

    dispose() {
      this.mat.dispose();
      this.shadow.geometry.dispose();
      this.shadow.material.dispose();
    }
  };

  // 缓存读取辅助由 preGeo 直接处理（图片对象由 Assets.image 缓存于 promise._img）

  function preTwoSidedGeo(key, frontIm, backIm, targetH, depth) {
    if (!geoCache.has(key)) geoCache.set(key, buildVoxelGeoFromImage(frontIm, backIm, targetH, depth));
    return geoCache.get(key);
  }

  // 按候选列表依次尝试加载图片，全部失败返回 null（绝不 reject）
  async function tryImages(urls) {
    for (const u of urls) {
      try { const im = await FS.Assets.image(u); if (im && im.width) return im; } catch (e) { /* 试下一张 */ }
    }
    return null;
  }

  FS.createCharActor = async function (base, worldHeight) {
    const worldH = worldHeight || 1.12;
    const depth = worldH * 0.26;
    const jobs = [];
    const framesGeo = [];
    const keyBase = `${base}|${worldH.toFixed(3)}`;
    for (let f = 1; f <= 2; f++) {
      jobs.push((async () => {
        // 正面：本方向 -> 正面1帧 -> 左右侧图 -> 标准村民 npc001（如 npc017/042 只有侧图，npc059 无图）
        const fim = await tryImages([
          `assets/role/${base}_down_0${f}.png`,
          `assets/role/${base}_down_01.png`,
          `assets/role/${base}_left_0${f}.png`,
          `assets/role/${base}_left_01.png`,
          `assets/role/${base}_right_0${f}.png`,
          `assets/role/npc001_down_01.png`
        ]);
        // 背面：柜台老板（npc043 等十余种）只有正面图，缺背面时传 null 用正面配色构建立体面
        const bim = await tryImages([
          `assets/role/${base}_up_0${f}.png`,
          `assets/role/${base}_up_01.png`
        ]);
        if (!fim) {
          framesGeo[f - 1] = new THREE.BoxGeometry(0.5, worldH, depth);
          return;
        }
        framesGeo[f - 1] = preTwoSidedGeo(`${keyBase}|f${f}|${bim ? 1 : 0}`, fim, bim, worldH, depth);
      })());
    }
    await Promise.all(jobs);
    const actor = new VoxelChar(framesGeo[0], worldH, depth);
    actor.dirGeos = { walk: framesGeo };
    actor.userData.worldYaw = actor.targetYaw;
    return actor;
  };

  FS.createVoxelMonster = async function (url, targetH) {
    const im = await FS.Assets.image(url);
    const aspect = im.width / Math.max(1, im.height);
    const depth = Math.max(0.2, Math.min(0.62, targetH * 0.34 * Math.min(1.15, aspect)));
    const geo = preTwoSidedGeo(url + '|m|' + targetH.toFixed(3) + '|' + depth.toFixed(3), im, im, targetH, depth);
    const actor = new VoxelChar(geo, targetH, depth);
    actor.dirGeos = { walk: [geo, geo] };
    actor.animate = function (dt) {
      // 战斗中怪物保持面向镜头偏侧，并做呼吸起伏（体块真实转动）
      this.mesh.rotation.y = this.baseYaw != null ? this.baseYaw : this.mesh.rotation.y;
      this.mesh.position.y = Math.sin(performance.now() * 0.003 + this.worldHeight) * 0.04;
    };
    return actor;
  };

  // 3D 体素树：棕色树干 + 由树冠贴图采样的体素球形树冠（全部合并进一个大网格，1 draw call）
  FS.buildVoxelTrees = function (treeSpots) {
    // treeSpots: [{x, z, palette}] palette 为 8x8 RGB 数组
    if (!treeSpots || !treeSpots.length) return null;
    const P = [], N = [], C = [];
    const addBox = makeBoxPush(P, N, C);
      for (const t of treeSpots) {
        if (t.flower) {
          addBox(t.x, 0.09, t.z, 0.16, 0.18, 0.12, [52, 126, 38]);
          addBox(t.x, 0.08, t.z, 0.11, 0.16, 0.17, [64, 146, 44]);
          const flowerCols = [[232, 84, 78], [248, 204, 72], [240, 138, 190], [248, 240, 226]];
          const fc = flowerCols[Math.floor(FS.hash2(t.x * 13, t.z * 17) * 4) % 4];
          addBox(t.x, 0.20, t.z, 0.10, 0.08, 0.10, fc);
          continue;
        }
        const pal = t.palette;
      if (!pal) continue;
      // 只挑绿色叶片色作为树冠色板，过滤掉树干/泥土/红花杂色块，避免树冠顶冒红方块
      const greens = [];
      for (let k = 0; k < 64; k++) {
        const r = pal[k * 3], g = pal[k * 3 + 1], b = pal[k * 3 + 2];
        if (g > r * 1.12 && g > b * 1.15 && g > 45) greens.push([r, g, b]);
      }
      const sc = t.scale || 1.0;
      // 树干
      addBox(t.x, 0.24 * sc, t.z, 0.15 * sc, 0.5 * sc, 0.15 * sc, [96, 62, 32]);
      // 体素树冠球：5×4×5 体素椭球壳
      const n = 5, ny = 4, step = 0.19 * sc;
      const cy0 = 0.46 * sc;
      for (let iy = 0; iy < ny; iy++) {
        for (let ix = 0; ix < n; ix++) {
          for (let iz = 0; iz < n; iz++) {
            const dx = (ix - (n - 1) / 2) / (n / 2);
            const dz = (iz - (n - 1) / 2) / (n / 2);
            const dy = (iy - (ny - 1) * 0.42) / (ny * 0.62);
            const r2 = dx * dx + dz * dz + dy * dy * 0.9;
            if (r2 > 1.08 || r2 < 0.25) continue; // 空心壳减少面数
            const col = greens.length ? greens[(ix * 5 + iy * 3 + iz * 7) % greens.length] : [52, 122, 36];
            addBox(t.x + (ix - 2) * step, cy0 + iy * step, t.z + (iz - 2) * step, step * 1.04, step * 1.04, step * 1.04, col);
          }
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    geo.computeBoundingSphere();
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0.0 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return { mesh, dispose() { geo.dispose(); mat.dispose(); } };
  };

  FS.disposeVoxelGeoCache = function () {
    geoCache.forEach(g => g.dispose());
    geoCache.clear();
  };
})();
