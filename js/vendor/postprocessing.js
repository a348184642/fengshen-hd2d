/* 本地自包含 Three r160 UMD 后处理组件：EffectComposer / RenderPass / ShaderPass / UnrealBloomPass（零外部链接） */
(function () {
  'use strict';
  const THREE = window.THREE;
  if (!THREE || THREE.EffectComposer) return;

  class FullScreenQuad {
    constructor(material) {
      this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      this.geometry = new THREE.PlaneGeometry(2, 2);
      this.mesh = new THREE.Mesh(this.geometry, material);
      this.mesh.frustumCulled = false;
      this.scene = new THREE.Scene();
      this.scene.add(this.mesh);
    }
    get material() { return this.mesh.material; }
    set material(v) { this.mesh.material = v; }
    render(renderer) { renderer.render(this.scene, this.camera); }
    dispose() { this.geometry.dispose(); }
  }

  const VERT = 'varying vec2 vUv;\nvoid main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';

  function detectRTType(renderer) {
    if (renderer.capabilities.isWebGL2 && (renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float'))) {
      return THREE.HalfFloatType;
    }
    return THREE.UnsignedByteType;
  }

  class ShaderPass {
    constructor(shader, textureID) {
      this.shader = shader;
      this.textureID = textureID || 'tDiffuse';
      this.uniforms = THREE.UniformsUtils.clone(shader.uniforms || {});
      this.material = new THREE.ShaderMaterial({
        uniforms: this.uniforms,
        vertexShader: shader.vertexShader || VERT,
        fragmentShader: shader.fragmentShader,
        depthTest: false, depthWrite: false
      });
      this.enabled = true;
      this.needsSwap = true;
      this.clear = false;
      this.renderToScreen = false;
      this.fsQuad = new FullScreenQuad(this.material);
    }
    setSize() {}
    render(renderer, writeBuffer, readBuffer) {
      if (this.uniforms[this.textureID]) this.uniforms[this.textureID].value = readBuffer.texture;
      this.fsQuad.material = this.material;
      renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
      if (this.clear && !this.renderToScreen) renderer.clear();
      this.fsQuad.render(renderer);
    }
    dispose() { this.material.dispose(); this.fsQuad.dispose(); }
  }

  class RenderPass {
    constructor(scene, camera, overrideMaterial, clearColor, clearAlpha) {
      this.scene = scene;
      this.camera = camera;
      this.overrideMaterial = overrideMaterial || null;
      this.clearColor = clearColor !== undefined ? clearColor : null;
      this.clearAlpha = clearAlpha !== undefined ? clearAlpha : null;
      this.clear = true;
      this.clearDepth = false;
      this.enabled = true;
      this.needsSwap = false;
      this.renderToScreen = false;
    }
    setSize() {}
    render(renderer, writeBuffer, readBuffer) {
      const oldAutoClear = renderer.autoClear;
      const oldOverride = this.scene.overrideMaterial;
      const oldClearColor = renderer.getClearColor(new THREE.Color());
      const oldClearAlpha = renderer.getClearAlpha();
      renderer.autoClear = false;
      this.scene.overrideMaterial = this.overrideMaterial;
      if (this.clearColor !== null) renderer.setClearColor(this.clearColor, this.clearAlpha !== null ? this.clearAlpha : 1);
      renderer.setRenderTarget(this.renderToScreen ? null : readBuffer);
      if (this.clear) renderer.clear(renderer.autoClearColor, renderer.autoClearDepth, renderer.autoClearStencil);
      renderer.render(this.scene, this.camera);
      if (this.clearDepth) renderer.clearDepth();
      this.scene.overrideMaterial = oldOverride;
      if (this.clearColor !== null) renderer.setClearColor(oldClearColor, oldClearAlpha);
      renderer.autoClear = oldAutoClear;
    }
    dispose() {}
  }

  class UnrealBloomPass {
    constructor(resolution, strength, radius, threshold) {
      this.resolution = resolution ? resolution.clone() : new THREE.Vector2(256, 256);
      this.strength = strength !== undefined ? strength : 0.45;
      this.radius = radius !== undefined ? radius : 0.35;
      this.threshold = threshold !== undefined ? threshold : 0.8;
      this.smoothWidth = 0.12;
      this.nMips = 5;
      this.enabled = true;
      this.needsSwap = false;
      this.renderToScreen = false;
      this.bloomFactors = [1.0, 0.8, 0.6, 0.4, 0.2];
      this.bloomTintColors = [new THREE.Vector3(1, 1, 1), new THREE.Vector3(1, 1, 1), new THREE.Vector3(1, 1, 1), new THREE.Vector3(1, 1, 1), new THREE.Vector3(1, 1, 1)];
      this._inited = false;
      this._targets = null;
    }

    _init(renderer) {
      const type = detectRTType(renderer);
      const mk = (w, h) => {
        const rt = new THREE.WebGLRenderTarget(Math.max(1, Math.round(w)), Math.max(1, Math.round(h)), {
          type, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
          depthBuffer: false, stencilBuffer: false, generateMipmaps: false
        });
        if (rt.texture && rt.texture.colorSpace !== undefined && THREE.LinearSRGBColorSpace !== undefined) rt.texture.colorSpace = THREE.LinearSRGBColorSpace;
        return rt;
      };
      const hw = Math.round(this.resolution.x / 2), hh = Math.round(this.resolution.y / 2);
      this.renderTargetBright = mk(hw, hh);
      this.renderTargetsHorizontal = [];
      this.renderTargetsVertical = [];
      let w = hw, h = hh;
      for (let i = 0; i < this.nMips; i++) {
        this.renderTargetsHorizontal.push(mk(w, h));
        this.renderTargetsVertical.push(mk(w, h));
        w = Math.round(w / 2); h = Math.round(h / 2);
      }
      this.renderTargetComposite = mk(hw, hh);

      this.highPassMat = new THREE.ShaderMaterial({
        uniforms: { tDiffuse: { value: null }, luminosityThreshold: { value: this.threshold }, smoothWidth: { value: this.smoothWidth } },
        vertexShader: VERT,
        fragmentShader: `uniform sampler2D tDiffuse; uniform float luminosityThreshold; uniform float smoothWidth; varying vec2 vUv;
          void main(){ vec4 texel = texture2D(tDiffuse, vUv); float luma = dot(texel.rgb, vec3(0.2126, 0.7152, 0.0722)); float a = smoothstep(luminosityThreshold, luminosityThreshold + smoothWidth, luma); gl_FragColor = vec4(texel.rgb * a, 1.0); }`,
        depthTest: false, depthWrite: false
      });
      this.sepBlurMat = new THREE.ShaderMaterial({
        uniforms: { tDiffuse: { value: null }, direction: { value: new THREE.Vector2(1, 0) }, texelSize: { value: new THREE.Vector2(1 / hw, 1 / hh) } },
        vertexShader: VERT,
        fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 direction; uniform vec2 texelSize; varying vec2 vUv;
          void main(){
            float w[5]; w[0]=0.2270270270; w[1]=0.1945945946; w[2]=0.1216216216; w[3]=0.0540540541; w[4]=0.0162162162;
            vec3 sum = texture2D(tDiffuse, vUv).rgb * w[0];
            for (int i = 1; i < 5; i++) {
              vec2 off = direction * texelSize * float(i) * 1.38;
              sum += texture2D(tDiffuse, vUv + off).rgb * w[i];
              sum += texture2D(tDiffuse, vUv - off).rgb * w[i];
            }
            gl_FragColor = vec4(sum, 1.0);
          }`,
        depthTest: false, depthWrite: false
      });
      this.compositeMat = new THREE.ShaderMaterial({
        uniforms: {
          blurTexture1: { value: null }, blurTexture2: { value: null }, blurTexture3: { value: null }, blurTexture4: { value: null }, blurTexture5: { value: null },
          bloomStrength: { value: 1.0 },
          factor0: { value: 1.0 }, factor1: { value: 0.8 }, factor2: { value: 0.6 }, factor3: { value: 0.4 }, factor4: { value: 0.2 }
        },
        vertexShader: VERT,
        fragmentShader: `uniform sampler2D blurTexture1, blurTexture2, blurTexture3, blurTexture4, blurTexture5;
          uniform float factor0, factor1, factor2, factor3, factor4, bloomStrength; varying vec2 vUv;
          void main(){
            vec3 sum = texture2D(blurTexture1, vUv).rgb * factor0 + texture2D(blurTexture2, vUv).rgb * factor1 + texture2D(blurTexture3, vUv).rgb * factor2 + texture2D(blurTexture4, vUv).rgb * factor3 + texture2D(blurTexture5, vUv).rgb * factor4;
            gl_FragColor = vec4(sum * bloomStrength, 1.0);
          }`,
        depthTest: false, depthWrite: false
      });
      this.blendMat = new THREE.ShaderMaterial({
        uniforms: { tDiffuse: { value: this.renderTargetComposite.texture }, uStrength: { value: this.strength } },
        vertexShader: VERT,
        fragmentShader: `uniform sampler2D tDiffuse; uniform float uStrength; varying vec2 vUv;
          void main(){ vec3 c = texture2D(tDiffuse, vUv).rgb; gl_FragColor = vec4(c * uStrength, 1.0); }`,
        transparent: true, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false
      });
      this.fsQuad = new FullScreenQuad(this.highPassMat);
      this._inited = true;
    }

    setSize(width, height) {
      const w = Math.max(1, Math.round(width)), h = Math.max(1, Math.round(height));
      this.resolution.set(w, h);
      if (!this._inited) return;
      this.renderTargetBright.setSize(Math.max(1, Math.round(w / 2)), Math.max(1, Math.round(h / 2)));
      this.renderTargetComposite.setSize(Math.max(1, Math.round(w / 2)), Math.max(1, Math.round(h / 2)));
      let mw = w, mh = h;
      for (let i = 0; i < this.nMips; i++) {
        mw = Math.max(1, Math.round(mw / 2)); mh = Math.max(1, Math.round(mh / 2));
        this.renderTargetsHorizontal[i].setSize(mw, mh);
        this.renderTargetsVertical[i].setSize(mw, mh);
      }
    }

    render(renderer, writeBuffer, readBuffer) {
      if (!this.enabled) return;
      if (!this._inited) { this._init(renderer); this.setSize(this.resolution.x, this.resolution.y); }
      const oldAutoClear = renderer.autoClear;
      renderer.autoClear = false;

      // 1. 高通过滤只取亮度超过 threshold 的像素
      this.highPassMat.uniforms.luminosityThreshold.value = this.threshold;
      this.highPassMat.uniforms.smoothWidth.value = this.smoothWidth;
      this.highPassMat.uniforms.tDiffuse.value = readBuffer.texture;
      this.fsQuad.material = this.highPassMat;
      renderer.setRenderTarget(this.renderTargetBright);
      renderer.clear();
      this.fsQuad.render(renderer);

      // 2. 逐级下采样 + 横竖可分离高斯模糊
      let inputTex = this.renderTargetBright.texture;
      for (let i = 0; i < this.nMips; i++) {
        const rtH = this.renderTargetsHorizontal[i], rtV = this.renderTargetsVertical[i];
        this.fsQuad.material = this.sepBlurMat;
        this.sepBlurMat.uniforms.tDiffuse.value = inputTex;
        this.sepBlurMat.uniforms.direction.value.set(1, 0);
        this.sepBlurMat.uniforms.texelSize.value.set(1 / rtH.width, 1 / rtH.height);
        renderer.setRenderTarget(rtH);
        renderer.clear();
        this.fsQuad.render(renderer);

        this.sepBlurMat.uniforms.tDiffuse.value = rtH.texture;
        this.sepBlurMat.uniforms.direction.value.set(0, 1);
        renderer.setRenderTarget(rtV);
        renderer.clear();
        this.fsQuad.render(renderer);
        inputTex = rtV.texture;
      }

      // 3. 合并多级模糊
      const cu = this.compositeMat.uniforms;
      cu.blurTexture1.value = this.renderTargetsVertical[0].texture;
      cu.blurTexture2.value = this.renderTargetsVertical[1].texture;
      cu.blurTexture3.value = this.renderTargetsVertical[2].texture;
      cu.blurTexture4.value = this.renderTargetsVertical[3].texture;
      cu.blurTexture5.value = this.renderTargetsVertical[4].texture;
      const rad = this.radius;
      cu.factor0.value = this.bloomFactors[0] * (1.0 + rad * 0.5);
      cu.factor1.value = this.bloomFactors[1] * (1.0 + rad * 1.2);
      cu.factor2.value = this.bloomFactors[2] * (1.0 + rad * 2.0);
      cu.factor3.value = this.bloomFactors[3] * (1.0 + rad * 3.0);
      cu.factor4.value = this.bloomFactors[4] * (1.0 + rad * 4.0);
      cu.bloomStrength.value = 1.0;
      this.fsQuad.material = this.compositeMat;
      renderer.setRenderTarget(this.renderTargetComposite);
      renderer.clear();
      this.fsQuad.render(renderer);

      // 4. 加色叠加回原画面（needsSwap=false，直接写 readBuffer）
      this.blendMat.uniforms.uStrength.value = this.strength;
      this.fsQuad.material = this.blendMat;
      renderer.setRenderTarget(this.renderToScreen ? null : readBuffer);
      this.fsQuad.render(renderer);

      renderer.autoClear = oldAutoClear;
    }

    dispose() {
      if (!this._inited) return;
      this.renderTargetBright.dispose();
      this.renderTargetComposite.dispose();
      this.renderTargetsHorizontal.forEach(rt => rt.dispose());
      this.renderTargetsVertical.forEach(rt => rt.dispose());
      [this.highPassMat, this.sepBlurMat, this.compositeMat, this.blendMat].forEach(m => m.dispose());
      this.fsQuad.dispose();
      this._inited = false;
    }
  }

  class EffectComposer {
    constructor(renderer, renderTarget) {
      this.renderer = renderer;
      this._pixelRatio = renderer.getPixelRatio();
      const size = renderer.getSize(new THREE.Vector2());
      this._width = size.width;
      this._height = size.height;
      if (!renderTarget) {
        const type = detectRTType(renderer);
        const pr = this._pixelRatio;
        renderTarget = new THREE.WebGLRenderTarget(Math.max(1, Math.floor(this._width * pr)), Math.max(1, Math.floor(this._height * pr)), {
          type, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
          depthBuffer: true, stencilBuffer: false, generateMipmaps: false
        });
        if (renderTarget.texture.colorSpace !== undefined) renderTarget.texture.colorSpace = THREE.LinearSRGBColorSpace;
      }
      this.renderTarget1 = renderTarget;
      this.renderTarget2 = renderTarget.clone();
      this.writeBuffer = this.renderTarget1;
      this.readBuffer = this.renderTarget2;
      this.passes = [];
      this.renderToScreen = true;
    }

    addPass(pass) {
      this.passes.push(pass);
      pass.setSize(Math.round(this._width * this._pixelRatio), Math.round(this._height * this._pixelRatio));
    }

    insertPass(pass, index) {
      this.passes.splice(index, 0, pass);
      pass.setSize(Math.round(this._width * this._pixelRatio), Math.round(this._height * this._pixelRatio));
    }

    removePass(pass) {
      const i = this.passes.indexOf(pass);
      if (i !== -1) this.passes.splice(i, 1);
    }

    isLastEnabledPass(index) {
      for (let i = index + 1; i < this.passes.length; i++) if (this.passes[i].enabled) return false;
      return true;
    }

    render(deltaTime) {
      const maskActive = false;
      let currentRenderTarget = this.renderer.getRenderTarget();
      for (let i = 0; i < this.passes.length; i++) {
        const pass = this.passes[i];
        if (!pass.enabled) continue;
        pass.renderToScreen = (this.renderToScreen && this.isLastEnabledPass(i));
        pass.render(this.renderer, this.writeBuffer, this.readBuffer, deltaTime, maskActive);
        if (pass.needsSwap) {
          const tmp = this.readBuffer; this.readBuffer = this.writeBuffer; this.writeBuffer = tmp;
        }
      }
      this.renderer.setRenderTarget(currentRenderTarget);
    }

    setSize(width, height) {
      this._width = width; this._height = height;
      const pw = Math.max(1, Math.round(width * this._pixelRatio));
      const ph = Math.max(1, Math.round(height * this._pixelRatio));
      this.renderTarget1.setSize(pw, ph);
      this.renderTarget2.setSize(pw, ph);
      for (const pass of this.passes) pass.setSize(pw, ph);
    }

    setPixelRatio(pixelRatio) {
      this._pixelRatio = pixelRatio;
      this.setSize(this._width, this._height);
    }

    dispose() {
      this.renderTarget1.dispose();
      this.renderTarget2.dispose();
      for (const p of this.passes) if (p.dispose) p.dispose();
    }
  }

  Object.assign(THREE, { EffectComposer, RenderPass, ShaderPass, UnrealBloomPass, FullScreenQuad });
})();
