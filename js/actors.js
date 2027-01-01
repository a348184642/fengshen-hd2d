/* 立牌角色、3D 宝箱、场景摆件与特效 */
(function () {
  'use strict';
  const FS = window.FS;

  function shadowMatFor(tex) {
    return new THREE.MeshDepthMaterial({
      depthPacking: THREE.RGBADepthPacking,
      map: tex, alphaTest: 0.4
    });
  }

  function makeContactShadow(radius, opacity) {
    const g = new THREE.PlaneGeometry(radius * 2, radius * 2);
    g.rotateX(-Math.PI / 2);
    const m = new THREE.MeshBasicMaterial({
      map: FS.Assets.glowTexture(), color: 0x000000,
      transparent: true, opacity: opacity || 0.5, depthWrite: false
    });
    const mesh = new THREE.Mesh(g, m);
    mesh.position.y = 0.015;
    return mesh;
  }

  const _tmpV = new THREE.Vector3();
  const Standee = FS.Standee = class {
    constructor(info, worldHeight) {
      this.frames = [];
      this.userData = {};
      this.worldHeight = worldHeight || 1.4;
      this.geoCache = new Map();
      this.mat = new THREE.MeshStandardMaterial({
        map: info.tex, alphaTest: 0.4, roughness: 0.9, metalness: 0.0, side: THREE.DoubleSide,
        emissive: new THREE.Color(0xffffff), emissiveMap: info.tex, emissiveIntensity: 0.12
      });
      this.depthMat = shadowMatFor(info.tex);
      this.mesh = new THREE.Mesh(this.geoFor(info), this.mat);
      this.mesh.castShadow = true;
      this.mesh.receiveShadow = false;
      this.mesh.customDepthMaterial = this.depthMat;
      this.group = new THREE.Group();
      this.group.add(this.mesh);
      this.shadow = makeContactShadow(0.48, 0.7);
      this.group.add(this.shadow);
      this.animT = 0;
      this.bobPhase = Math.random() * 6;
      this.flashT = 0;
    }

    geoFor(info) {
      const k = info.w + 'x' + info.h + ':' + (info.footPadPx || 0);
      if (this.geoCache.has(k)) return this.geoCache.get(k);
      const scale = this.worldHeight / Math.max(1, info.h);
      const w = info.w * scale, h = info.h * scale;
      const g = new THREE.PlaneGeometry(w, h);
      // PlaneGeometry uv: 左上 (0,1), 右上 (1,1), 右下 (1,0), 左下 (0,0)
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) {
        const u = uv.getX(i), v = uv.getY(i);
        uv.setXY(i, info.u0 + u * (info.u1 - info.u0), info.v0 + v * (info.v1 - info.v0));
      }
      // 法线向上弯曲（类圆柱体受光），让 2D 立牌融入地面与天空光照而非像发光贴纸
      const nor = g.attributes.normal;
      for (let i = 0; i < nor.count; i++) nor.setXYZ(i, 0, 0.78, 0.62);
      g.translate(0, h / 2, 0);
      this.geoCache.set(k, g);
      return g;
    }

    setInfo(info) {
      if (!info) return;
      this.mat.map = info.tex;
      this.mat.emissiveMap = info.tex;
      this.depthMat.map = info.tex;
      this.mesh.geometry = this.geoFor(info);
      this.mat.needsUpdate = true;
    }

    faceCamera(camPos) {
      // Y 轴广告牌：水平面向相机
      this.group.getWorldPosition(_tmpV);
      const dx = camPos.x - _tmpV.x, dz = camPos.z - _tmpV.z;
      this.mesh.rotation.y = Math.atan2(dx, dz);
    }

    flash(dt) {
      if (this.flashT > 0) {
        this.flashT -= dt;
        const on = Math.floor(this.flashT * 20) % 2 === 0;
        this.mat.color.setRGB(on ? 3.5 : 1, on ? 0.8 : 1, on ? 0.6 : 1);
      } else {
        this.mat.color.setRGB(1, 1, 1);
      }
    }

    dispose() {
      this.geoCache.forEach(g => g.dispose());
      this.mat.dispose();
      this.depthMat.dispose();
      this.shadow.geometry.dispose();
      this.shadow.material.dispose();
    }
  };

  // 世界朝向 -> 相对镜头的立牌方向（带滞回防抖）：绕到角色背后看到的是后脑勺而非正脸贴纸
  FS.DIR_YAW = { up: Math.PI, down: 0, left: Math.PI * 0.5, right: -Math.PI * 0.5 };
  FS.updateCharFacing = function (actor, camPos) {
    if (!actor || actor.isVoxel) return;
    if (!actor.frames || !actor.frames.down) return;
    if (actor.userData.worldYaw == null) actor.userData.worldYaw = FS.DIR_YAW[actor.dirKey] || 0;
    const dx = camPos.x - actor.group.position.x, dz = camPos.z - actor.group.position.z;
    const camAz = Math.atan2(dx, dz);
    let d = camAz - actor.userData.worldYaw;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    const cur = actor.dirKey || 'down';
    const frontTh = cur === 'down' ? 0.66 : 0.88;
    const backTh = cur === 'up' ? 2.48 : 2.24;
    let key;
    if (Math.abs(d) < frontTh) key = 'down';
    else if (Math.abs(d) > backTh) key = 'up';
    else key = d > 0 ? 'left' : 'right';
    if (key !== cur) actor.setDir(key);
  };

  // 角色四方向动画立牌
  FS.createCharActor = async function (base, worldHeight) {
    const frames = await FS.Assets.roleFrames(base);
    const actor = new FS.Standee(frames.down[0], worldHeight || 1.42);
    actor.frames = frames;
    actor.dirKey = 'down';
    actor.userData.worldYaw = 0;
    actor.setDir = function (dOrKey) {
      const k = typeof dOrKey === 'number' ? (FS.DIR_KEY[dOrKey] || 'down') : dOrKey;
      this.dirKey = k;
      this.setInfo(this.frames[k][0]);
    };
    actor.animate = function (dt, moving) {
      if (moving) {
        this.animT += dt;
        const idx = Math.floor(this.animT * 7.5) % 2;
        this.setInfo(this.frames[this.dirKey][idx]);
        this.mesh.position.y = Math.abs(Math.sin(this.animT * 15)) * 0.05;
        this.mesh.rotation.z = Math.sin(this.animT * 15) * 0.03;
      } else {
        this.animT = 0;
        this.setInfo(this.frames[this.dirKey][0]);
        this.mesh.position.y = Math.sin(performance.now() * 0.0025 + this.bobPhase) * 0.008;
        this.mesh.rotation.z = 0;
      }
    };
    return actor;
  };

  // 3D 宝箱
  FS.createChest = function (opened) {
    const g = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ color: 0xb06226, roughness: 0.7 });
    const gold = new THREE.MeshStandardMaterial({ color: 0xf2c14e, roughness: 0.26, metalness: 0.78, emissive: 0x4a3200 });
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.32, 0.44), wood);
    base.position.y = 0.16;
    base.castShadow = true; base.receiveShadow = true;
    g.add(base);
    for (const bx of [-0.2, 0.2]) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.33, 0.46), gold);
      band.position.set(bx, 0.16, 0);
      g.add(band);
    }
    const lidPivot = new THREE.Group();
    lidPivot.position.set(0, 0.32, -0.22);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.16, 0.46), wood);
    lid.position.set(0, 0.08, 0.22);
    lid.castShadow = true;
    lidPivot.add(lid);
    const latch = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.03), gold);
    latch.position.set(0, 0.05, 0.45);
    lidPivot.add(latch);
    if (opened) lidPivot.rotation.x = -1.25;
    g.add(lidPivot);
    g.add(makeContactShadow(0.45, 0.5));
    g.scale.setScalar(1.35); // 放大箱体，不再淹没在家具里

    // 未开启提示：柔光 + 金色冲天光柱 + 悬浮旋转金星（远超家具高度，隔房间也能一眼看到）
    let glow = null, beam = null, star = null;
    if (!opened) {
      const sm = new THREE.SpriteMaterial({ map: FS.Assets.glowTexture(), color: 0xffd36b, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
      glow = new THREE.Sprite(sm);
      glow.scale.set(1.15, 1.15, 1);
      glow.position.y = 0.66;
      g.add(glow);
      const bm = new THREE.MeshBasicMaterial({ color: 0xffc947, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
      beam = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.24, 4.8, 12, 1, true), bm);
      beam.position.y = 2.9; beam.castShadow = false;
      g.add(beam);
      star = new THREE.Mesh(new THREE.OctahedronGeometry(0.2), new THREE.MeshBasicMaterial({ color: 0xffe066 }));
      star.position.y = 1.42;
      g.add(star);
    }
    return {
      group: g, lidPivot, glow, beam, star, opened: !!opened, openT: 0,
      open() {
        if (this.opened) return;
        this.opened = true;
        if (this.glow) this.glow.visible = false;
        if (this.beam) this.beam.visible = false;
        if (this.star) this.star.visible = false;
        this.animating = true;
      },
      update(dt) {
        if (this.animating) {
          this.openT += dt * 3;
          this.lidPivot.rotation.x = -FS.clamp(this.openT, 0, 1) * 1.25;
          if (this.openT >= 1) this.animating = false;
        }
        if (this.glow && !this.opened) {
          const s = 1.05 + Math.sin(performance.now() * 0.004) * 0.18;
          this.glow.scale.set(s, s, 1);
        }
        if (this.star && !this.opened) {
          const t = performance.now() * 0.001;
          this.star.rotation.y = t * 2.2;
          this.star.position.y = 1.42 + Math.sin(t * 3.2) * 0.12;
        }
      },
      dispose() {
        const mats = new Set(), geos = new Set();
        g.traverse(o => {
          if (o.geometry) geos.add(o.geometry);
          if (o.material) {
            if (Array.isArray(o.material)) o.material.forEach(m => mats.add(m));
            else mats.add(o.material);
          }
        });
        geos.forEach(geo => geo.dispose());
        mats.forEach(mat => mat.dispose());
      }
    };
  };

  // 隐藏宝物地面微光
  FS.createHiddenGlow = function (taken) {
    const g = new THREE.Group();
    const ringG = new THREE.RingGeometry(0.16, 0.26, 24);
    ringG.rotateX(-Math.PI / 2);
    const ringM = new THREE.MeshBasicMaterial({ color: 0x7ef0c0, transparent: true, opacity: taken ? 0 : 0.65, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(ringG, ringM);
    ring.position.y = 0.03;
    g.add(ring);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: FS.Assets.glowTexture(), color: 0x9fffd8, transparent: true, opacity: taken ? 0 : 0.8, blending: THREE.AdditiveBlending, depthWrite: false }));
    sp.position.y = 0.25;
    sp.scale.set(0.5, 0.5, 1);
    g.add(sp);
    return {
      group: g, taken: !!taken,
      update(t) { if (!this.taken) { const s = 0.8 + Math.sin(t * 4) * 0.25; ring.scale.set(s, 1, s); sp.position.y = 0.22 + Math.sin(t * 3) * 0.06; } },
      dispose() { ringG.dispose(); ringM.dispose(); sp.material.dispose(); }
    };
  };

  // 立体传送法阵（共享几何体与材质，切图零显存泄漏）
  let _sharedWarpGeo = null, _sharedWarpMat = null;
  FS.createWarpMarker = function () {
    if (!_sharedWarpGeo) {
      _sharedWarpGeo = new THREE.PlaneGeometry(0.7, 0.7);
      _sharedWarpGeo.rotateX(-Math.PI / 2);
    }
    if (!_sharedWarpMat) {
      _sharedWarpMat = new THREE.MeshBasicMaterial({ map: FS.Assets.glowTexture(), color: 0x6ab8ff, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false });
    }
    const mesh = new THREE.Mesh(_sharedWarpGeo, _sharedWarpMat);
    mesh.position.y = 0.03;
    return mesh;
  };

  // 3D 弧形立体摆件（自 chibi3d.js 抽离迁入独立的摆件模块，保持现有外观不变）
  async function loadPropImage(urls) {
    for (const u of urls) {
      try { const im = await FS.Assets.image(u); if (im && im.width) return im; } catch (e) {}
    }
    return null;
  }


  // v39: 水平平铺地景道具（用于架空桥、码头、荷叶、瀑布等，绝不竖起成 3D 立柜方块）
  FS.createFlatTileProp = async function (url, yOffset) {
    const im = await loadPropImage([url]);
    if (!im) return null;
    const tex = new THREE.Texture(im);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    const geo = new THREE.PlaneGeometry(1.04, 1.04);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshStandardMaterial({
      map: tex, transparent: true, alphaTest: 0.15, roughness: 0.85, metalness: 0.0,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = yOffset != null ? yOffset : 0.035;
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    const group = new THREE.Group();
    group.add(mesh);
    return {
      group, mesh,
      faceCamera() {},
      dispose() { geo.dispose(); mat.dispose(); tex.dispose(); }
    };
  };

  FS.createProp3D = async function (url) {
    const im = await loadPropImage([url, 'assets/role/npc001_down_01.png']);
    const iw = im ? im.width : 32, ih = im ? im.height : 32;
    const targetH = Math.min(1.35, Math.max(0.6, ih / 62));
    let geo;
    if (im) {
      const c = document.createElement('canvas'); c.width = iw; c.height = ih;
      const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0);
      const data = g.getImageData(0, 0, iw, ih).data;
      const cell = 4, gw = Math.floor(iw / cell), gh = Math.floor(ih / cell);
      const cells = [];
      let minGx = 1e9, maxGx = -1, minGy = 1e9, maxGy = -1;
      for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) {
        let sr = 0, sg = 0, sb = 0, sa = 0, cnt = 0;
        for (let py = gy * cell; py < (gy + 1) * cell && py < ih; py++) {
          for (let px = gx * cell; px < (gx + 1) * cell && px < iw; px++) {
            const o = (py * iw + px) * 4;
            sr += data[o]; sg += data[o + 1]; sb += data[o + 2]; sa += data[o + 3]; cnt++;
          }
        }
        if (cnt && sa / cnt > 115) {
          cells.push({ gx, gy, col: [sr / cnt, sg / cnt, sb / cnt] });
          if (gx < minGx) minGx = gx; if (gx > maxGx) maxGx = gx;
          if (gy < minGy) minGy = gy; if (gy > maxGy) maxGy = gy;
        }
      }
      const P = [], N = [], C = [];
      if (cells.length) {
        const toLin = v => Math.pow(FS.clamp(v / 255, 0, 1), 2.2);
        const rows = maxGy - minGy + 1, cols = maxGx - minGx + 1;
        const unit = targetH / rows, xMid = (minGx + maxGx + 1) * 0.5;
        for (const b of cells) {
          const nx = ((b.gx + 0.5) - xMid) / Math.max(1, cols * 0.5);
          const bulge = 0.55 + 0.45 * Math.sqrt(Math.max(0, 1 - nx * nx));
          const sz = targetH * 0.68 * bulge;
          const cx = (b.gx + 0.5 - xMid) * unit, cy = (maxGy - b.gy + 0.5) * unit;
          const hx = unit * 0.52, hy = unit * 0.52, hz = sz * 0.5;
          const x0 = cx - hx, x1 = cx + hx, y0 = cy - hy, y1 = cy + hy, z0 = -hz, z1 = hz;
          const r = toLin(b.col[0]), gg = toLin(b.col[1]), bb = toLin(b.col[2]);
          const faces = [
            [[0, 0, 1], [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]],
            [[0, 0, -1], [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]]],
            [[1, 0, 0], [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]]],
            [[-1, 0, 0], [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]]],
            [[0, 1, 0], [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]]],
            [[0, -1, 0], [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]]]
          ];
          for (const f of faces) for (const idx of [0, 1, 2, 0, 2, 3]) {
            const v = f[1][idx]; P.push(v[0], v[1], v[2]); N.push(f[0][0], f[0][1], f[0][2]); C.push(r, gg, bb);
          }
        }
      }
      if (P.length) {
        geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
        geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
        geo.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
        geo.computeBoundingSphere();
      } else {
        return null; // v40: 全透明图直接跳过，不生成无顶点色黑盒
      }
    } else {
      return null;
    }
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.05 });
    const group = new THREE.Group();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true; mesh.receiveShadow = true;
    group.add(mesh);
    return { group, mesh, isVoxel: true, worldHeight: targetH, faceCamera() {}, flash() {}, dispose() { geo.dispose(); mat.dispose(); } };
  };
})();
