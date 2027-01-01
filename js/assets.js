/* 资源加载、自动裁剪立牌、像素法线生成、图集构建 */
(function () {
  'use strict';
  const FS = window.FS;
  const A = FS.Assets = {
    texCache: new Map(),
    imgCache: new Map(),
    spriteCache: new Map(),
    loader: new THREE.TextureLoader(),
    maxAniso: 4,

    setAniso(n) { this.maxAniso = n; },

    tex(url, opts) {
      opts = opts || {};
      const key = url + (opts.nearest ? '#n' : '');
      if (this.texCache.has(key)) return this.texCache.get(key);
      const t = this.loader.load(url);
      if (THREE.SRGBColorSpace !== undefined) t.colorSpace = THREE.SRGBColorSpace;
      t.magFilter = THREE.NearestFilter;
      t.minFilter = THREE.NearestFilter;
      t.generateMipmaps = false;
      t.needsUpdate = true;
      this.texCache.set(key, t);
      return t;
    },

    image(url) {
      if (this.imgCache.has(url)) return this.imgCache.get(url);
      let p;
      const raw = new Promise((resolve, reject) => {
        const im = new Image();
        im.onload = () => resolve(im);
        im.onerror = () => reject(new Error('image load failed: ' + url));
        im.src = url;
      });
      p = raw.then(im => { p._img = im; return im; });
      this.imgCache.set(url, p);
      return p;
    },

    // 立牌信息：{tex, u0,v0,u1,v1, sw,sh, footPad, wPx,hPx}
    spriteInfo(url) {
      if (this.spriteCache.has(url)) return this.spriteCache.get(url);
      const p = (async () => {
        const t = this.tex(url);
        let im;
        try { im = await this.image(url); } catch (e) { im = null; }
        let x0 = 0, y0 = 0, w = im ? im.width : 80, h = im ? im.height : 80;
        if (im && w && h) {
          const c = document.createElement('canvas');
          c.width = w; c.height = h;
          const g = c.getContext('2d', { willReadFrequently: true });
          g.drawImage(im, 0, 0);
          try {
            const d = g.getImageData(0, 0, w, h).data;
            let minX = w, minY = h, maxX = -1, maxY = -1;
            for (let y = 0; y < h; y++) {
              for (let x = 0; x < w; x++) {
                if (d[(y * w + x) * 4 + 3] > 40) {
                  if (x < minX) minX = x;
                  if (x > maxX) maxX = x;
                  if (y < minY) minY = y;
                  if (y > maxY) maxY = y;
                }
              }
            }
            if (maxX >= minX) {
              x0 = Math.max(0, minX - 1); y0 = Math.max(0, minY - 1);
              w = Math.min(w, maxX + 2) - x0;
              h = Math.min(h, maxY + 2) - y0;
            }
          } catch (e) { /* file:// 下 canvas 受污染则退回整图 */ }
        }
        const iw = im ? im.width : w, ih = im ? im.height : h;
        const footPadPx = Math.max(0, ih - y0 - h); // 图像底部透明留白
        return {
          tex: t, url,
          u0: x0 / iw, v0: 1 - (y0 + h) / ih,
          u1: (x0 + w) / iw, v1: 1 - y0 / ih,
          w, h, footPadPx, iw, ih
        };
      })();
      this.spriteCache.set(url, p);
      return p;
    },

    roleFrames(base) {
      const dirs = ['up', 'down', 'left', 'right'];
      const jobs = [];
      const out = {};
      for (const d of dirs) {
        out[d] = [];
        for (let i = 1; i <= 2; i++) {
          jobs.push(this.spriteInfo(`assets/role/${base}_${d}_0${i}.png`).then(s => { out[d][i - 1] = s; }));
        }
      }
      // 有的特殊角色只有 _down 静态? 回退处理在调用处
      return Promise.all(jobs).then(() => {
        for (const d of dirs) {
          for (let i = 0; i < 2; i++) {
            if (!out[d][i] || !out[d][i].tex) out[d][i] = out.down[0];
          }
        }
        return out;
      });
    },

    // 由画布生成 Sobel 法线贴图纹理
    makeNormalFromCanvas(srcCanvas, strength) {
      const w = srcCanvas.width, h = srcCanvas.height;
      const sctx = srcCanvas.getContext('2d');
      const src = sctx.getImageData(0, 0, w, h).data;
      const nPix = w * h;
      const height = new Float32Array(nPix);
      for (let i = 0; i < nPix; i++) {
        const o = i * 4;
        height[i] = src[o + 3] < 20 ? 0 : (src[o] * 0.299 + src[o + 1] * 0.587 + src[o + 2] * 0.114) / 255;
      }
      // 可分离滑动窗口模糊：O(1) 每像素替代 5x5 双重循环，避免大地图法线计算卡死主线程
      const blur1D = (srcA, dstA) => {
        const tmp = new Float32Array(nPix);
        const wx1 = Math.max(0, w - 1), hy1 = Math.max(0, h - 1);
        for (let y = 0; y < h; y++) {
          const base = y * w;
          let sum = 0;
          for (let k = -2; k <= 2; k++) sum += srcA[base + Math.min(wx1, Math.max(0, k))];
          for (let x = 0; x < w; x++) {
            tmp[base + x] = sum * 0.2;
            const inX = Math.min(wx1, Math.max(0, x + 3)), outX = Math.min(wx1, Math.max(0, x - 2));
            sum += srcA[base + inX] - srcA[base + outX];
          }
        }
        for (let x = 0; x < w; x++) {
          let sum = 0;
          for (let k = -2; k <= 2; k++) sum += tmp[Math.min(hy1, Math.max(0, k)) * w + x];
          for (let y = 0; y < h; y++) {
            dstA[y * w + x] = sum * 0.2;
            const inY = Math.min(hy1, Math.max(0, y + 3)), outY = Math.min(hy1, Math.max(0, y - 2));
            sum += tmp[inY * w + x] - tmp[outY * w + x];
          }
        }
      };
      const tmpH = new Float32Array(nPix), sm = new Float32Array(nPix);
      blur1D(height, tmpH);
      blur1D(tmpH, sm);
      for (let i = 0; i < nPix; i++) sm[i] = height[i] * 0.22 + sm[i] * 0.78;
      const out = document.createElement('canvas');
      out.width = w; out.height = h;
      const octx = out.getContext('2d');
      const img = octx.createImageData(w, h);
      const od = img.data;
      const st = strength || 2.6;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const xm = Math.max(0, x - 1), xp = Math.min(w - 1, x + 1);
          const ym = Math.max(0, y - 1), yp = Math.min(h - 1, y + 1);
          const dx = (sm[y * w + xp] - sm[y * w + xm]) * st;
          const dy = (sm[yp * w + x] - sm[ym * w + x]) * st;
          const inv = 1 / Math.sqrt(dx * dx + dy * dy + 1);
          const i = (y * w + x) * 4;
          od[i] = Math.round((-dx * inv * 0.5 + 0.5) * 255);
          od[i + 1] = Math.round((dy * inv * 0.5 + 0.5) * 255);
          od[i + 2] = Math.round((inv * 0.5 + 0.5) * 255);
          od[i + 3] = 255;
        }
      }
      octx.putImageData(img, 0, 0);
      const t = new THREE.CanvasTexture(out);
      if (THREE.LinearSRGBColorSpace !== undefined) t.colorSpace = THREE.LinearSRGBColorSpace;
      t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
      t.minFilter = THREE.LinearMipmapLinearFilter;
      t.magFilter = THREE.LinearFilter;
      t.anisotropy = this.maxAniso;
      return t;
    },

    glowTexture() {
      if (this._glow) return this._glow;
      const c = document.createElement('canvas');
      c.width = c.height = 64;
      const g = c.getContext('2d');
      const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, 'rgba(255,255,255,1)');
      gr.addColorStop(0.3, 'rgba(255,240,200,0.65)');
      gr.addColorStop(1, 'rgba(255,220,150,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, 64, 64);
      this._glow = new THREE.CanvasTexture(c);
      return this._glow;
    }
  };
})();
