/* 圆柱朝向 2D 像素树（松树/柳树）InstancedMesh 合批渲染：仅绕 Y 轴朝向相机，castShadow/receiveShadow 开启，脚底圆影 */
(function () {
  'use strict';
  const FS = window.FS;

  function makeFlowerTexture() {
    const c = document.createElement('canvas');
    c.width = 32; c.height = 32;
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    const cols = ['#ef4a3c', '#ffd24a', '#f280c8'];
    for (let k = 0; k < 3; k++) {
      const bx = 6 + k * 8, by = 20 - (k % 2) * 4;
      g.fillStyle = '#3f9838'; g.fillRect(bx, by - 4, 2, 10);
      g.fillStyle = '#58b848'; g.fillRect(bx - 2, by + 1, 5, 2);
      g.fillStyle = cols[k]; g.fillRect(bx - 2, by - 8, 6, 5);
      g.fillStyle = '#fff2a8'; g.fillRect(bx, by - 6, 2, 2);
    }
    const t = new THREE.CanvasTexture(c);
    return FS.applyPixelTexSettings(t, true);
  }

  FS.buildBillboardTrees = function (treeSpots) {
    const group = new THREE.Group();
    group.name = 'pixelBillboardTrees';
    const disposables = [];
    const planes = [];

    // 共用一个底部对齐 y=0 的单位平面几何，圆柱广告牌仅旋转 Y
    const unitPlane = new THREE.PlaneGeometry(1, 1);
    unitPlane.translate(0, 0.5, 0);
    disposables.push(unitPlane);

    const treeList = (treeSpots || []).filter(t => !t.flower);
    const flowerList = (treeSpots || []).filter(t => t.flower);

    const pines = [], willows = [];
    treeList.forEach((t, idx) => {
      // 树高按 scale 缩放，密度高的树篱格略紧凑
      const h = 1.75 * (t.scale || 0.85);
      const rec = { x: t.x, z: t.z, w: h, h, kind: ((idx + Math.floor(t.x * 3)) % 4 === 0) ? 'willow' : 'pine' };
      (rec.kind === 'pine' ? pines : willows).push(rec);
    });

    const dummy = new THREE.Object3D();

    const makeLayer = (items, info) => {
      if (!items.length || !info) return null;
      const mat = new THREE.MeshStandardMaterial({
        map: info.tex,
        alphaTest: 0.5,
        transparent: false,
        side: THREE.DoubleSide,
        roughness: 0.85,
        metalness: 0.0
      });
      const depthMat = new THREE.MeshDepthMaterial({
        depthPacking: THREE.RGBADepthPacking, map: info.tex, alphaTest: 0.5, side: THREE.DoubleSide
      });
      const im = new THREE.InstancedMesh(unitPlane, mat, items.length);
      im.castShadow = true;
      im.receiveShadow = true;
      im.customDepthMaterial = depthMat;
      im.frustumCulled = false; // 矩阵随镜头方向旋转更新，避免包围球误剔除
      items.forEach((it, i) => {
        dummy.position.set(it.x, 0, it.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(it.w, it.h, 1);
        dummy.updateMatrix();
        im.setMatrixAt(i, dummy.matrix);
      });
      im.instanceMatrix.needsUpdate = true;
      group.add(im);
      disposables.push(mat, depthMat);
      planes.push({ mesh: im, items });
      return im;
    };

    makeLayer(pines, FS.PixelAtlas.getTreeInfo('pine'));
    makeLayer(willows, FS.PixelAtlas.getTreeInfo('willow'));

    // 所有树的脚底柔和圆形阴影合并为单个 InstancedMesh（静态矩阵，不随旋转更新）
    if (treeList.length) {
      const sg = new THREE.CircleGeometry(0.52, 14);
      sg.rotateX(-Math.PI / 2);
      disposables.push(sg);
      const sm = new THREE.MeshBasicMaterial({
        map: FS.Assets.glowTexture(), color: 0x000000, transparent: true, opacity: 0.34, depthWrite: false
      });
      const sim = new THREE.InstancedMesh(sg, sm, treeList.length);
      treeList.forEach((t, i) => {
        const s = (t.scale || 0.85) * 1.35;
        dummy.position.set(t.x, 0.018, t.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(s, 1, s);
        dummy.updateMatrix();
        sim.setMatrixAt(i, dummy.matrix);
      });
      sim.instanceMatrix.needsUpdate = true;
      group.add(sim);
      disposables.push(sm);
    }

    if (flowerList.length) {
      const fTex = makeFlowerTexture();
      disposables.push(fTex);
      const fMat = new THREE.MeshStandardMaterial({
        map: fTex, alphaTest: 0.5, transparent: false, side: THREE.DoubleSide, roughness: 0.85, metalness: 0.0
      });
      const fim = new THREE.InstancedMesh(unitPlane, fMat, flowerList.length);
      fim.castShadow = true; fim.receiveShadow = true;
      fim.frustumCulled = false;
      const fItems = flowerList.map(f => ({ x: f.x, z: f.z, w: 0.42, h: 0.36 }));
      fItems.forEach((it, i) => {
        dummy.position.set(it.x, 0, it.z); dummy.rotation.set(0, 0, 0); dummy.scale.set(it.w, it.h, 1);
        dummy.updateMatrix(); fim.setMatrixAt(i, dummy.matrix);
      });
      fim.instanceMatrix.needsUpdate = true;
      group.add(fim);
      disposables.push(fMat);
      planes.push({ mesh: fim, items: fItems });
    }

    let lastYaw = 1e9, lastCamX = 1e9, lastCamZ = 1e9;
    return {
      group,
      update(camPos) {
        if (!camPos || !planes.length) return;
        const first = planes[0] && planes[0].items[0];
        const refX = first ? first.x : 0, refZ = first ? first.z : 0;
        const yawCheck = Math.atan2(camPos.x - refX, camPos.z - refZ);
        if (Math.abs(yawCheck - lastYaw) < 0.002 && Math.abs(camPos.x - lastCamX) < 0.02 && Math.abs(camPos.z - lastCamZ) < 0.02) return;
        for (const layer of planes) {
          const im = layer.mesh, items = layer.items;
          for (let i = 0; i < items.length; i++) {
            const it = items[i];
            const yaw = Math.atan2(camPos.x - it.x, camPos.z - it.z);
            dummy.position.set(it.x, 0, it.z);
            dummy.rotation.set(0, yaw, 0);
            dummy.scale.set(it.w, it.h, 1);
            dummy.updateMatrix();
            im.setMatrixAt(i, dummy.matrix);
          }
          im.instanceMatrix.needsUpdate = true;
        }
        lastYaw = yawCheck; lastCamX = camPos.x; lastCamZ = camPos.z;
      },
      dispose() {
        for (const p of planes) {
          p.mesh.dispose();
          if (p.mesh.customDepthMaterial) p.mesh.customDepthMaterial.dispose();
        }
        disposables.forEach(d => d.dispose && d.dispose());
      }
    };
  };
})();
