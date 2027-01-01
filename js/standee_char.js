/* 圆柱朝向（Cylindrical Billboard）2D 像素纸片角色 / NPC / 怪物：
   PlaneGeometry + MeshStandardMaterial，仅绕 Y 轴面向相机；外部 PNG 优先，缺失回退程序化像素图集 */
(function () {
  'use strict';
  const FS = window.FS;
  const _tmpV = new THREE.Vector3();

  function contactShadow(radius, opacity) {
    const g = new THREE.PlaneGeometry(radius * 2, radius * 2);
    g.rotateX(-Math.PI / 2);
    const m = new THREE.MeshBasicMaterial({
      map: FS.Assets.glowTexture(), color: 0x000000, transparent: true, opacity: opacity || 0.55, depthWrite: false
    });
    const mesh = new THREE.Mesh(g, m);
    mesh.position.y = 0.016;
    return mesh;
  }

  class CylPaper {
    constructor(info, worldHeight) {
      this.frames = null;
      this.userData = {};
      this.worldHeight = worldHeight || 1.35;
      this.dirKey = 'down';
      this.animT = 0;
      this.flashT = 0;
      this.bobPhase = Math.random() * 6;
      this.geoCache = new Map();

      this.mat = new THREE.MeshStandardMaterial({
        map: info.tex,
        alphaTest: 0.5,
        transparent: false,
        side: THREE.DoubleSide,
        roughness: 0.85,
        metalness: 0.0,
        emissive: new THREE.Color(0xffffff),
        emissiveMap: info.tex,
        emissiveIntensity: 0.08
      });
      this.depthMat = new THREE.MeshDepthMaterial({
        depthPacking: THREE.RGBADepthPacking, map: info.tex, alphaTest: 0.5, side: THREE.DoubleSide
      });

      this.group = new THREE.Group();
      this.mesh = new THREE.Mesh(this.geoFor(info), this.mat);
      this.mesh.castShadow = true;
      this.mesh.receiveShadow = true;
      this.mesh.customDepthMaterial = this.depthMat;
      this.group.add(this.mesh);

      // 脚底柔和圆形阴影贴图
      this.shadow = contactShadow(0.46, 0.58);
      this.group.add(this.shadow);
      this._applyInfo(info);
    }

    geoFor(info) {
      const k = info.w + 'x' + info.h + ':' + (info.footPadPx || 0) + ':' + info.u0.toFixed(3) + ':' + info.u1.toFixed(3);
      if (this.geoCache.has(k)) return this.geoCache.get(k);
      const scale = this.worldHeight / Math.max(1, info.h);
      const w = Math.max(0.2, info.w * scale), h = Math.max(0.4, info.h * scale);
      const g = new THREE.PlaneGeometry(w, h);
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) {
        const u = uv.getX(i), v = uv.getY(i);
        uv.setXY(i, info.u0 + u * (info.u1 - info.u0), info.v0 + v * (info.v1 - info.v0));
      }
      // 法线微向镜头上方弯曲使人物在俯视下受光柔和，同时网格几何本身绝对竖直贴地
      const nor = g.attributes.normal;
      for (let i = 0; i < nor.count; i++) nor.setXYZ(i, 0, 0.42, 0.91);
      g.translate(0, h / 2, 0);
      this.geoCache.set(k, g);
      return g;
    }

    _applyInfo(info) {
      if (this._curInfo === info) return;
      this._curInfo = info;
      if (this.mat.map !== info.tex) {
        this.mat.map = info.tex;
        this.mat.emissiveMap = info.tex;
        this.mat.needsUpdate = true;
        this.depthMat.map = info.tex;
        this.depthMat.needsUpdate = true;
      }
      const nextGeo = this.geoFor(info);
      if (this.mesh.geometry !== nextGeo) this.mesh.geometry = nextGeo;
    }

    setInfo(info) { if (info) this._applyInfo(info); }

    faceCamera(camPos) {
      // 仅同步纸片网格的 Y 轴朝向（圆柱式广告牌），角色始终垂直立于地面
      this.group.getWorldPosition(_tmpV);
      const dx = camPos.x - _tmpV.x, dz = camPos.z - _tmpV.z;
      this.mesh.rotation.y = Math.atan2(dx, dz);
      this.mesh.rotation.x = 0;
      this.mesh.rotation.z = 0;
      this.group.rotation.y = 0;
    }

    // 120ms 白色 emissive 闪白脉冲（无红闪频闪）
    flash(dt) {
      const base = 0.08;
      if (this.flashT > 0) {
        this.flashT = Math.max(0, this.flashT - dt);
        const k = Math.min(1, this.flashT / 0.12);
        this.mat.emissive.setRGB(1, 1, 1);
        this.mat.emissiveIntensity = base + 1.65 * k;
        const cb = 1 + 0.65 * k;
        this.mat.color.setRGB(cb, cb, cb);
      } else {
        this.mat.emissiveIntensity = base;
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
  }

  FS.ROLE_MANIFEST = {"hero":{"down":[1,2],"left":[1,2],"right":[1,2],"up":[1,2]},"hero_fly":{"down":[1,2],"left":[1,2],"right":[1,2],"up":[1,2]},"hero_head":{"down":[1,2],"left":[1,2],"right":[1,2],"up":[1,2]},"npc001":{"down":[1,2],"left":[1,2],"right":[1,2],"up":[1,2]},"npc002":{"down":[1,2],"left":[1,2],"right":[1,2],"up":[1,2]},"npc003":{"down":[1,2],"left":[1,2],"right":[1,2],"up":[1,2]},"npc004":{"down":[1,2],"left":[1,2],"right":[1,2],"up":[1,2]},"npc005":{"down":[1,2],"left":[1,2],"right":[1,2],"up":[1,2]},"npc006":{"down":[1,2]},"npc007":{"down":[1,2],"left":[1,2],"right":[1,2],"up":[1,2]},"npc008":{"down":[1,2],"left":[1,2],"right":[1,2],"up":[1,2]},"npc009":{"down":[1,2]},"npc010":{"down":[1,2],"left":[1,2],"right":[1,2],"up":[1,2]},"npc011":{"down":[1,2],"left":[1,2],"right":[1,2],"up":[1,2]},"npc012":{"down":[1,2],"left":[1,2],"right":[1,2],"up":[1,2]},"npc013":{"down":[1,2],"left":[1,2],"right":[1,2],"up":[1,2]},"npc014":{"down":[1,2],"left":[1,2],"right":[1,2],"up":[1,2]},"npc015":{"down":[1,2],"left":[1,2],"right":[1,2],"up":[1,2]},"npc016":{"down":[1,2],"left":[1,2],"right":[1,2],"up":[1,2]},"npc017":{"down":[1],"left":[1,2]},"npc018":{"up":[1,2]},"npc019":{"down":[1,2],"left":[1,2],"right":[1,2],"up":[1,2]},"npc020":{"down":[1,2],"left":[1,2],"right":[1,2],"up":[1,2]},"npc021":{"down":[1,2],"left":[1,2],"right":[1,2],"up":[1,2]},"npc022":{"down":[1,2],"left":[1,2],"right":[1,2],"up":[1,2]},"npc023":{"down":[1,2],"left":[1,2],"right":[1,2],"up":[1,2]},"npc024":{"down":[1,2],"left":[1,2],"right":[1,2],"up":[1,2]},"npc025":{"down":[1,2],"left":[1,2],"right":[1,2],"up":[1,2]},"npc026":{"down":[1,2],"left":[1,2],"right":[1,2],"up":[1,2]},"npc027":{"down":[1,2]},"npc028":{"down":[1,2]},"npc029":{"down":[1,2],"left":[1,2],"right":[1,2],"up":[1,2]},"npc030":{"down":[1,2]},"npc031":{"down":[1,2],"left":[1,2],"right":[1,2],"up":[1,2]},"npc032":{"down":[1,2],"left":[1,2],"right":[1,2],"up":[1,2]},"npc033":{"down":[1,2],"left":[1,2],"right":[1,2],"up":[1,2]},"npc034":{"down":[1,2],"left":[1,2],"right":[1,2],"up":[1,2]},"npc035":{"down":[1,2],"left":[1,2],"right":[1,2],"up":[1,2]},"npc036":{"down":[1,2],"left":[1,2],"right":[1,2],"up":[1,2]},"npc037":{"down":[1,2],"left":[1,2],"right":[1,2],"up":[1,2]},"npc038":{"down":[1,2]},"npc039":{"down":[1,2]},"npc040":{"down":[1,2]},"npc041":{"down":[1],"right":[1,2]},"npc042":{"down":[1],"left":[1,2]},"npc043":{"down":[1,2]},"npc044":{"down":[1,2],"left":[1,2],"right":[1,2],"up":[1,2]},"npc045":{"down":[1,2],"left":[1,2],"right":[1,2],"up":[1,2]},"npc046":{"down":[1,2]},"npc047":{"down":[1,2]},"npc048":{"down":[1,2]},"npc049":{"down":[1,2],"left":[1,2],"right":[1,2],"up":[1,2]},"npc050":{"down":[1,2],"left":[1,2],"right":[1,2],"up":[1,2]},"npc051":{"down":[1],"left":[1,2]},"npc052":{"down":[1,2],"left":[1,2],"right":[1,2],"up":[1,2]},"npc053":{"down":[1,2],"up":[1,2]},"npc054":{"down":[1,2],"left":[1,2],"right":[1,2],"up":[1,2]},"npc055":{"down":[1,2],"left":[1,2],"right":[1,2],"up":[1,2]},"npc056":{"down":[1,2],"left":[1,2],"right":[1,2],"up":[1,2]},"npc057":{"down":[1],"left":[1,2]},"npc058":{"down":[1,2],"left":[1,2],"right":[1,2],"up":[1,2]},"npc061":{"down":[1],"right":[1,2]},"npc062":{"down":[1]},"npc063":{"down":[1,2]},"npc064":{"down":[1,2]},"npc065":{"down":[1,2],"left":[1,2],"right":[1,2],"up":[1,2]}};
  FS.createCharActor = async function (base, worldHeight) {
    // v40: 查表仅请求磁盘真实存在的角色方向帧（杜绝 116 张缺失帧 404），缺帧优先复用同角色已有帧
    const dirs = ['down', 'up', 'left', 'right'];
    const frames = { up: [], down: [], left: [], right: [] };
    let safeBase = base;
    let entry = FS.ROLE_MANIFEST && FS.ROLE_MANIFEST[safeBase];
    if (!entry && FS.ROLE_MANIFEST) {
      safeBase = FS.ROLE_MANIFEST.npc004 ? 'npc004' : 'npc001';
      entry = FS.ROLE_MANIFEST[safeBase];
    }
    const hasFile = (d, f) => !!(entry && entry[d] && entry[d].indexOf(f) !== -1);
    const loaded = {};
    for (const d of dirs) {
      for (let f = 1; f <= 2; f++) {
        if (hasFile(d, f)) {
          loaded[d + '_' + f] = await FS.PixelAtlas.getRoleFrameInfo(safeBase, d, f);
        }
      }
    }
    const anyLoaded = loaded.down_1 || loaded.down_2 || loaded.left_1 || loaded.right_1 || loaded.up_1 || Object.values(loaded)[0] || null;
    const altDir = { down: ['up', 'left', 'right'], up: ['down', 'left', 'right'], left: ['right', 'down', 'up'], right: ['left', 'down', 'up'] };
    for (const d of dirs) {
      for (let f = 1; f <= 2; f++) {
        let info = loaded[d + '_' + f] || loaded[d + '_1'] || loaded[d + '_2'];
        if (!info) {
          for (const ad of altDir[d]) {
            if (loaded[ad + '_' + f]) { info = loaded[ad + '_' + f]; break; }
            if (loaded[ad + '_1']) { info = loaded[ad + '_1']; break; }
          }
        }
        if (!info) info = anyLoaded || await FS.PixelAtlas.getRoleFrameInfo(safeBase, d, f);
        frames[d][f - 1] = info;
      }
    }
    const actor = new CylPaper(frames.down[0], worldHeight || 1.35);
    actor.frames = frames;
    actor.setDir = function (dOrKey) {
      const k = typeof dOrKey === 'number' ? (FS.DIR_KEY[dOrKey] || 'down') : (dOrKey || 'down');
      this.dirKey = this.frames[k] ? k : 'down';
      this.setInfo(this.frames[this.dirKey][0]);
    };
    actor.animate = function (dt, moving) {
      const fr = this.frames[this.dirKey] || this.frames.down;
      if (moving) {
        this.animT += dt;
        const idx = Math.floor(this.animT * 7.5) % 2;
        this.setInfo(fr[idx] || fr[0]);
        this.mesh.position.y = Math.abs(Math.sin(this.animT * 14)) * 0.035;
      } else {
        this.animT = 0;
        this.setInfo(fr[0]);
        this.mesh.position.y = Math.sin(performance.now() * 0.0025 + this.bobPhase) * 0.006;
      }
      this.mesh.rotation.x = 0;
      this.mesh.rotation.z = 0;
    };
    return actor;
  };

  // 战斗怪物同样使用圆柱朝向 2D 像素纸片
  FS.createVoxelMonster = async function (url, targetH) {
    const info = await FS.PixelAtlas.getMonsterInfo(url, url);
    const p = new CylPaper(info, targetH || 1.5);
    p.baseYaw = 0;
    p.faceCamera = function (camPos) {
      // 圆柱朝向：只绕 Y 轴转向镜头
      const dx = camPos.x - this.group.position.x, dz = camPos.z - this.group.position.z;
      this.mesh.rotation.y = Math.atan2(dx, dz);
      this.mesh.rotation.x = 0;
      this.mesh.rotation.z = 0;
    };
    return p;
  };
})();
