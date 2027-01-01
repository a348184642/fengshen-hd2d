/* 圆润光滑 3D Q 版关节角色（球头+弧形发际发帽+球面五官贴花+胶囊圆身圆手圆靴）与 3D 弧形立体摆件 */
(function () {
  'use strict';
  const FS = window.FS;

  async function tryIm(urls) {
    for (const u of urls) {
      try { const im = await FS.Assets.image(u); if (im && im.width) return im; } catch (e) {}
    }
    return null;
  }

  const styleCache = new Map(); // base -> colors + decalTex

  function colorHexStr(c) {
    return 'rgb(' + Math.round(c[0]) + ',' + Math.round(c[1]) + ',' + Math.round(c[2]) + ')';
  }

  function extractStyle(base, im) {
    if (styleCache.has(base)) return styleCache.get(base);
    const c = document.createElement('canvas');
    c.width = im.width; c.height = im.height;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(im, 0, 0);
    const d = g.getImageData(0, 0, im.width, im.height).data;
    let minX = im.width, maxX = -1, minY = im.height, maxY = -1;
    for (let y = 0; y < im.height; y++) for (let x = 0; x < im.width; x++) {
      if (d[(y * im.width + x) * 4 + 3] > 120) {
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
      }
    }
    if (maxX < 0) { minX = 0; minY = 0; maxX = im.width - 1; maxY = im.height - 1; }
    const bw = maxX - minX + 1, bh = maxY - minY + 1;

    function bandColor(f0, f1, minBright, preferSat) {
      const y0 = Math.max(minY, Math.floor(minY + bh * f0));
      const y1 = Math.min(maxY, Math.ceil(minY + bh * f1));
      const buckets = new Map();
      for (let y = y0; y <= y1; y++) for (let x = minX; x <= maxX; x++) {
        const o = (y * im.width + x) * 4;
        if (d[o + 3] < 160) continue;
        const r = d[o], gg = d[o + 1], b = d[o + 2];
        const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b);
        if (r + gg + b < minBright) continue;
        if (preferSat && (mx - mn) < mx * 0.12 && mx < 200) continue;
        const k = Math.floor(r / 26) * 10000 + Math.floor(gg / 26) * 100 + Math.floor(b / 26);
        const e = buckets.get(k) || { n: 0, r: 0, g: 0, b: 0 };
        e.n++; e.r += r; e.g += gg; e.b += b;
        buckets.set(k, e);
      }
      let best = null;
      for (const e of buckets.values()) if (!best || e.n > best.n) best = e;
      if (!best) return [170, 110, 80];
      return [best.r / best.n, best.g / best.n, best.b / best.n];
    }

    // 原版像素比例：发冠 y≈5..20，脸 y≈20..50，衣服躯干 y≈50..72（80 高）
    let hair = bandColor(0.04, 0.17, 90, true);
    const skin = bandColor(0.24, 0.50, 200, false);
    const shirt = bandColor(0.62, 0.88, 95, true);
    const diff = Math.abs(hair[0] - shirt[0]) + Math.abs(hair[1] - shirt[1]) + Math.abs(hair[2] - shirt[2]);
    if (diff < 70) hair = [64, 42, 30];
    else hair = hair.map(v => v * 0.86);
    const pants = shirt.map(v => Math.max(24, v * 0.32));
    const boots = [58, 40, 30];

    // 矢量 Q 版五官贴花（透明底，贴球面无变形）：高光圆眼 + 淡腮红 + 微笑
    const fc = document.createElement('canvas');
    fc.width = 128; fc.height = 128;
    const fg = fc.getContext('2d');
    fg.clearRect(0, 0, 128, 128);
    // 腮红
    fg.fillStyle = 'rgba(255,118,130,0.30)';
    fg.beginPath(); fg.ellipse(35, 76, 10, 6, 0, 0, Math.PI * 2); fg.fill();
    fg.beginPath(); fg.ellipse(93, 76, 10, 6, 0, 0, Math.PI * 2); fg.fill();
    // 眼睛：柔和深棕黑椭圆 + 大高光 + 小高光
    const drawEye = (ex) => {
      fg.fillStyle = '#26212b';
      fg.beginPath(); fg.ellipse(ex, 62, 8.5, 12.5, 0, 0, Math.PI * 2); fg.fill();
      fg.fillStyle = 'rgba(90,110,150,0.85)';
      fg.beginPath(); fg.ellipse(ex, 67, 5, 5.5, 0, 0, Math.PI * 2); fg.fill();
      fg.fillStyle = '#ffffff';
      fg.beginPath(); fg.ellipse(ex - 2.5, 56, 3.2, 3.8, 0, 0, Math.PI * 2); fg.fill();
      fg.beginPath(); fg.ellipse(ex + 2.8, 64, 1.5, 1.8, 0, 0, Math.PI * 2); fg.fill();
      // 上睫毛细线
      fg.strokeStyle = '#1b171f'; fg.lineWidth = 2.5; fg.lineCap = 'round';
      fg.beginPath(); fg.moveTo(ex - 8, 57); fg.quadraticCurveTo(ex, 49, ex + 8, 57); fg.stroke();
    };
    drawEye(44); drawEye(84);
    // 微笑小嘴
    fg.strokeStyle = '#6a3a34'; fg.lineWidth = 2.6; fg.lineCap = 'round';
    fg.beginPath(); fg.arc(64, 79, 7, Math.PI * 0.18, Math.PI * 0.82); fg.stroke();
    const decalTex = new THREE.CanvasTexture(fc);
    decalTex.magFilter = THREE.LinearFilter;
    decalTex.minFilter = THREE.LinearMipmapLinearFilter;
    if (THREE.sRGBEncoding !== undefined) decalTex.encoding = THREE.sRGBEncoding;
    decalTex.needsUpdate = true;

    const st = { hair, skin, shirt, pants, boots, decalTex };
    styleCache.set(base, st);
    return st;
  }

  function makeMat(colArr, opts) {
    const m = new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.58, metalness: 0.02 }, opts || {}));
    if (!opts || !opts.map) m.color.setRGB(Math.pow(colArr[0] / 255, 2.2), Math.pow(colArr[1] / 255, 2.2), Math.pow(colArr[2] / 255, 2.2));
    else m.color.setRGB(1, 1, 1);
    return m;
  }

  // 单位球面（R=1）的正脸球面弧形网格：贴合圆球表面，不产生平面拉伸感
  function makeSphericalFaceGeo() {
    const geo = new THREE.PlaneGeometry(1.36, 1.22, 24, 20); // x∈[-0.68,0.68] 弧度，y∈[-0.61,0.61] 纬度弧度
    const pos = geo.attributes.position, nor = geo.attributes.normal;
    for (let i = 0; i < pos.count; i++) {
      const ax = pos.getX(i), ay = pos.getY(i);
      const r = 1.012;
      const vx = r * Math.sin(ax) * Math.cos(ay);
      const vy = r * Math.sin(ay);
      const vz = r * Math.cos(ax) * Math.cos(ay);
      pos.setXYZ(i, vx, vy, vz);
      const len = Math.hypot(vx, vy, vz) || 1;
      nor.setXYZ(i, vx / len, vy / len, vz / len);
    }
    pos.needsUpdate = true; nor.needsUpdate = true;
    return geo;
  }

  let _sharedGeos = null;
  function sharedGeos() {
    if (!_sharedGeos) {
      _sharedGeos = {
        sphere: new THREE.SphereGeometry(1, 28, 22),
        torso: new THREE.CapsuleGeometry(1, 1.05, 10, 24), // 单位胶囊（按 s 缩放）
        limb: new THREE.CapsuleGeometry(1, 1.6, 8, 16),
        facePatch: makeSphericalFaceGeo(),
        belt: new THREE.TorusGeometry(1, 0.11, 12, 28)
      };
    }
    return _sharedGeos;
  }

  class Chibi3DChar {
    constructor(st, worldH) {
      this.isVoxel = true;
      this.isChibi3D = true;
      this.worldHeight = worldH || 1.16;
      this.userData = {};
      this.dirKey = 'down';
      this.flashT = 0;
      this.animT = 0;
      this.idleT = Math.random() * 6;
      this.curYaw = 0;
      this.targetYaw = 0;

      const s = this.worldHeight / 1.22;
      this.s = s;
      const G = sharedGeos();
      this.group = new THREE.Group();
      this.mats = [];

      this.shadowMat = new THREE.MeshBasicMaterial({ map: FS.Assets.glowTexture(), color: 0x000000, transparent: true, opacity: 0.52, depthWrite: false });
      const sg = new THREE.PlaneGeometry(1, 1); sg.rotateX(-Math.PI / 2);
      this.shadowGeo = sg;
      this.shadow = new THREE.Mesh(sg, this.shadowMat);
      this.shadow.scale.set(0.9 * s, 1, 0.78 * s);
      this.shadow.position.y = 0.016;
      this.group.add(this.shadow);

      this.mesh = new THREE.Group();
      this.group.add(this.mesh);

      const mat = (col, opts) => { const m = makeMat(col, opts); this.mats.push(m); return m; };
      const mSkin = mat(st.skin, { roughness: 0.55 });
      const mShirt = mat(st.shirt, { roughness: 0.62 });
      const mPants = mat(st.pants, { roughness: 0.65 });
      const mBoots = mat(st.boots, { roughness: 0.5 });
      const mHair = mat(st.hair, { roughness: 0.62 });
      const mHairDark = mat(st.hair.map(v => v * 0.8), { roughness: 0.66 });
      const mBelt = mat(st.boots.map(v => v * 0.85), { roughness: 0.45 });

      const add = (parent, geo, material, sx, sy, sz, x, y, z) => {
        const m = new THREE.Mesh(geo, material);
        m.scale.set(sx, sy, sz); m.position.set(x, y, z);
        m.castShadow = true; m.receiveShadow = true;
        parent.add(m);
        return m;
      };

      // 圆润胶囊躯干（统一圆角，无方块棱）
      add(this.mesh, G.torso, mShirt, 0.195 * s, 0.16 * s, 0.175 * s, 0, 0.52 * s, 0);
      // 圆环腰带
      const belt = add(this.mesh, G.belt, mBelt, 0.194 * s, 0.194 * s, 0.165 * s, 0, 0.39 * s, 0);
      belt.rotation.x = Math.PI / 2;

      // 左右圆润腿 + 圆头小靴（胶囊肢体）
      this.legL = new THREE.Group(); this.legL.position.set(-0.098 * s, 0.31 * s, 0); this.mesh.add(this.legL);
      this.legR = new THREE.Group(); this.legR.position.set(0.098 * s, 0.31 * s, 0); this.mesh.add(this.legR);
      for (const leg of [this.legL, this.legR]) {
        add(leg, G.limb, mPants, 0.068 * s, 0.085 * s, 0.068 * s, 0, -0.075 * s, 0);
        add(leg, G.sphere, mBoots, 0.082 * s, 0.06 * s, 0.108 * s, 0, -0.20 * s, 0.018 * s);
      }

      // 左右圆润手臂（胶囊袖 + 圆球手）
      this.armL = new THREE.Group(); this.armL.position.set(-0.245 * s, 0.65 * s, 0); this.armL.rotation.z = 0.16; this.mesh.add(this.armL);
      this.armR = new THREE.Group(); this.armR.position.set(0.245 * s, 0.65 * s, 0); this.armR.rotation.z = -0.16; this.mesh.add(this.armR);
      for (const arm of [this.armL, this.armR]) {
        add(arm, G.limb, mShirt, 0.062 * s, 0.085 * s, 0.062 * s, 0, -0.08 * s, 0);
        add(arm, G.sphere, mSkin, 0.068 * s, 0.068 * s, 0.068 * s, 0, -0.205 * s, 0);
      }

      // 圆润球头 + 错位弧形发帽 + 球面五官贴花
      this.head = new THREE.Group(); this.head.position.set(0, 0.70 * s, 0); this.mesh.add(this.head);
      const R = 0.25 * s;
      add(this.head, G.sphere, mSkin, R, R * 0.95, R * 0.97, 0, 0.23 * s, 0.008 * s); // 光滑圆头皮肤球
      // 后发蓬松球（偏后下，托出圆润后脑发型）
      add(this.head, G.sphere, mHairDark, R * 0.92, R * 0.86, R * 0.86, 0, 0.16 * s, -0.085 * s);
      // 主发帽球（偏上偏后，自然露出前下方脸部发际线）
      add(this.head, G.sphere, mHair, R * 1.055, R * 1.03, R * 1.05, 0, 0.265 * s, -0.022 * s);
      // 球面五官贴花（贴合 R 球面）
      const decalMat = mat(st.skin, { map: st.decalTex, transparent: true, depthWrite: false, roughness: 0.62, metalness: 0 });
      decalMat.polygonOffset = true; decalMat.polygonOffsetFactor = -4;
      const face = new THREE.Mesh(G.facePatch, decalMat);
      face.scale.setScalar(R);
      face.position.set(0, 0.23 * s, 0.008 * s); // 与皮肤球同心
      face.renderOrder = 2;
      this.head.add(face);
    }

    setDir(dOrKey) {
      const k = typeof dOrKey === 'number' ? (FS.DIR_KEY[dOrKey] || 'down') : dOrKey;
      this.dirKey = k || 'down';
      this.targetYaw = FS.DIR_YAW[this.dirKey] || 0;
      this.userData.worldYaw = this.targetYaw;
    }

    faceCamera() {}

    animate(dt, moving) {
      if (this.userData && this.userData.worldYaw != null) this.targetYaw = this.userData.worldYaw;
      let d = this.targetYaw - this.curYaw;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      this.curYaw += d * Math.min(1, dt * 13);
      this.mesh.rotation.y = this.curYaw;

      const k = Math.min(1, dt * 14);
      if (moving) {
        this.animT += dt;
        const sw = Math.sin(this.animT * 13) * 0.62;
        this.legL.rotation.x += (sw - this.legL.rotation.x) * k;
        this.legR.rotation.x += (-sw - this.legR.rotation.x) * k;
        this.armL.rotation.x += (-sw * 0.9 - this.armL.rotation.x) * k;
        this.armR.rotation.x += (sw * 0.9 - this.armR.rotation.x) * k;
        this.mesh.position.y = Math.abs(Math.sin(this.animT * 13)) * 0.035 * this.s;
        this.head.rotation.x = 0.03;
      } else {
        this.legL.rotation.x *= (1 - k); this.legR.rotation.x *= (1 - k);
        this.armL.rotation.x *= (1 - k); this.armR.rotation.x *= (1 - k);
        this.idleT += dt;
        this.mesh.position.y = Math.sin(this.idleT * 2.4) * 0.008;
        this.head.rotation.x = 0;
      }
    }

    flash(dt) {
      if (this.flashT > 0) {
        this.flashT -= dt;
        const on = Math.floor(this.flashT * 20) % 2 === 0;
        for (const m of this.mats) if (m.emissive) m.emissive.setRGB(on ? 0.8 : 0.1, on ? 0.12 : 0, on ? 0.1 : 0);
      } else {
        for (const m of this.mats) if (m.emissive) m.emissive.setRGB(0, 0, 0);
      }
    }

    dispose() {
      for (const m of this.mats) m.dispose();
      this.shadowGeo.dispose();
      this.shadowMat.dispose();
      // G 内几何体与 decalTex 为共享缓存，不在实例释放中销毁
    }
  }

  FS.createCharActor = async function (base, worldHeight) {
    const fim = await tryIm([
      `assets/role/${base}_down_01.png`,
      `assets/role/${base}_down_02.png`,
      `assets/role/${base}_left_01.png`,
      `assets/role/${base}_right_01.png`,
      `assets/role/npc001_down_01.png`
    ]);
    const st = fim ? extractStyle(base, fim) : { hair: [90, 70, 50], skin: [230, 190, 150], shirt: [70, 120, 200], pants: [40, 45, 60], boots: [58, 40, 30], decalTex: new THREE.Texture() };
    return new Chibi3DChar(st, worldHeight || 1.16);
  };

  // 3D 弧形立体摆件：按横向位置挤出中间鼓边缘薄的截面
  FS.createProp3D = async function (url) {
    const im = await tryIm([url, 'assets/role/npc001_down_01.png']);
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
      geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
      geo.computeBoundingSphere();
    } else {
      geo = new THREE.BoxGeometry(0.5, targetH, 0.5);
    }
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.05 });
    const group = new THREE.Group();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true; mesh.receiveShadow = true;
    group.add(mesh);
    return { group, mesh, isVoxel: true, worldHeight: targetH, faceCamera() {}, flash() {}, dispose() { geo.dispose(); mat.dispose(); } };
  };
})();
