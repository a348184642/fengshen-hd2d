/* 标准 HD-2D EffectComposer 后处理：RenderPass → UnrealBloomPass → 竖向 Tilt-Shift + 暗角 ShaderPass（含 ACES 色彩映射） */
(function () {
  'use strict';
  const FS = window.FS;

  const TiltShiftShader = {
    uniforms: {
      tDiffuse: { value: null },
      uResolution: { value: new THREE.Vector2(1280, 720) },
      uBlurEnabled: { value: 1.0 },
      uBlurAmount: { value: 0.8 },
      uExposure: { value: 1.1 },
      uVignette: { value: 0.38 },
      uSaturation: { value: 1.0 },
      uShadowTint: { value: new THREE.Vector3(1, 1, 1) },
      uHighTint: { value: new THREE.Vector3(1, 1, 1) },
      uFlash: { value: 0.0 },
      uFlashColor: { value: new THREE.Color(1, 0.2, 0.1) }
    },
    vertexShader: `varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform sampler2D tDiffuse;
      uniform vec2 uResolution;
      uniform float uBlurEnabled, uBlurAmount, uExposure, uVignette, uSaturation, uFlash;
      uniform vec3 uShadowTint, uHighTint, uFlashColor;
      varying vec2 vUv;

      vec3 ACESFilm(vec3 x) {
        const float a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14;
        return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
      }
      vec3 linearToSRGB(vec3 c) {
        vec3 lo = c * 12.92;
        vec3 hi = 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055;
        return mix(lo, hi, step(vec3(0.0031308), c));
      }

      void main() {
        // 仅屏幕上下各 20% 区域做移轴模糊，中间 60% 完全锐利
        vec3 col;
        if (uBlurEnabled > 0.5 && uBlurAmount > 0.01) {
          float topMask = smoothstep(0.80, 0.86, vUv.y);
          float botMask = 1.0 - smoothstep(0.14, 0.20, vUv.y);
          float band = max(topMask, botMask);
          float r = uBlurAmount * band * 6.5;
          if (band > 0.002) {
            vec2 px = vec2(1.0) / uResolution * r;
            vec3 sum = texture2D(tDiffuse, vUv).rgb * 0.24;
            sum += texture2D(tDiffuse, vUv + vec2( 0.94,  0.34) * px).rgb * 0.095;
            sum += texture2D(tDiffuse, vUv + vec2(-0.94, -0.34) * px).rgb * 0.095;
            sum += texture2D(tDiffuse, vUv + vec2( 0.34, -0.94) * px).rgb * 0.095;
            sum += texture2D(tDiffuse, vUv + vec2(-0.34,  0.94) * px).rgb * 0.095;
            sum += texture2D(tDiffuse, vUv + vec2( 0.55,  0.83) * px * 1.4).rgb * 0.095;
            sum += texture2D(tDiffuse, vUv + vec2(-0.55, -0.83) * px * 1.4).rgb * 0.095;
            sum += texture2D(tDiffuse, vUv + vec2( 0.83, -0.55) * px * 1.4).rgb * 0.095;
            sum += texture2D(tDiffuse, vUv + vec2(-0.83,  0.55) * px * 1.4).rgb * 0.095;
            col = mix(texture2D(tDiffuse, vUv).rgb, sum, band);
          } else {
            col = texture2D(tDiffuse, vUv).rgb;
          }
        } else {
          col = texture2D(tDiffuse, vUv).rgb;
        }

        // 色调映射前做轻度饱和度与冷暖微调（线性空间）
        float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
        col = mix(vec3(luma), col, uSaturation);
        float hl = clamp(luma * 0.5, 0.0, 1.0);
        col *= mix(uShadowTint, uHighTint, hl);

        // 曝光与 ACES Filmic（toneMappingExposure ~1.1）
        col = ACESFilm(col * uExposure);
        col = linearToSRGB(col);

        // 暗角
        float d = length((vUv - 0.5) * vec2(1.15, 1.0));
        float vig = 1.0 - uVignette * smoothstep(0.34, 0.78, d);
        col *= vig;

        if (uFlash > 0.001) col = mix(col, uFlashColor, clamp(uFlash, 0.0, 1.0) * 0.65);
        gl_FragColor = vec4(col, 1.0);
      }`
  };

  const PostFX = FS.PostFX = class {
    constructor(renderer, opts) {
      this.renderer = renderer;
      this.isMobile = !!((window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || window.innerWidth < 860);
      this.quality = this.isMobile ? 'mid' : 'high';
      this.params = {
        bloomStrength: 0.45,
        bloomThreshold: 0.80,
        bloomRadius: 0.35,
        dofAmount: this.isMobile ? 0 : 0.4,        focusY: 0.52,
        focusWidth: 0.20,
        exposure: 1.1,
        saturation: 1.0,
        vignette: 0.38,
        shake: 0,
        flash: 0,
        flashColor: new THREE.Color(1, 0.2, 0.1),
        shadowTint: [1, 1, 1],
        highTint: [1, 1, 1]
      };

      // 渲染器侧统一设置：ACESFilmic、曝光 1.1、PCFSoftShadowMap、sRGB 输出
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.1;
      if (THREE.SRGBColorSpace !== undefined) renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;

      this.composer = new THREE.EffectComposer(renderer);
      this.renderPass = null;
      this.bloomPass = new THREE.UnrealBloomPass(
        new THREE.Vector2(window.innerWidth, window.innerHeight),
        0.45, 0.35, 0.80
      );
      this.bloomPass.threshold = 0.80;
      this.bloomPass.strength = 0.45;
      this.bloomPass.radius = 0.35;
      this.tiltPass = new THREE.ShaderPass(TiltShiftShader);
      this.tiltPass.uniforms.uBlurEnabled.value = this.isMobile ? 0 : 1;
      this.setQuality(this.quality);
      // 兼容旧设置菜单读写 post.bloomStrength / post.dofAmount（桥接到 params）
      Object.defineProperty(this, 'bloomStrength', { get: () => this.params.bloomStrength, set: v => { this.params.bloomStrength = v; } });
      Object.defineProperty(this, 'dofAmount', { get: () => this.params.dofAmount, set: v => { this.params.dofAmount = v; } });
    }

    ensurePasses(scene, camera) {
      if (!this.renderPass) {
        this.renderPass = new THREE.RenderPass(scene, camera);
        this.composer.addPass(this.renderPass);
        this.composer.addPass(this.bloomPass);
        this.composer.addPass(this.tiltPass);
      } else {
        this.renderPass.scene = scene;
        this.renderPass.camera = camera;
      }
    }

    setSize(w, h, ratioCap) {
      const cap = ratioCap !== undefined ? ratioCap : 1.5;
      const pr = Math.min(window.devicePixelRatio || 1, Math.min(1.5, cap));
      this.renderer.setPixelRatio(pr);
      this.renderer.setSize(w, h, false);
      this.composer.setPixelRatio(pr);
      this.composer.setSize(w, h);
      this.tiltPass.uniforms.uResolution.value.set(w * pr, h * pr);
    }

    setQuality(q) {
      this.quality = q;
      // 移动端自动降级关闭移轴模糊保帧率；低画质桌面也关模糊
      const blurOn = !this.isMobile && q !== 'low';
      this.tiltPass.uniforms.uBlurEnabled.value = blurOn ? 1 : 0;
      this.bloomPass.enabled = q !== 'low';
    }

    render(scene, camera, t) {
      this.ensurePasses(scene, camera);
      const p = this.params;
      const pr = this.renderer.getPixelRatio();
      this.bloomPass.threshold = p.bloomThreshold !== undefined ? p.bloomThreshold : 0.80;
      this.bloomPass.strength = p.bloomStrength !== undefined ? p.bloomStrength : 0.45;
      this.bloomPass.radius = p.bloomRadius !== undefined ? p.bloomRadius : 0.35;
      this.tiltPass.uniforms.uBlurAmount.value = p.dofAmount !== undefined ? p.dofAmount : 0.85;
      this.tiltPass.uniforms.uExposure.value = p.exposure !== undefined ? p.exposure : 1.1;
      this.renderer.toneMappingExposure = p.exposure !== undefined ? p.exposure : 1.1;
      this.tiltPass.uniforms.uVignette.value = p.vignette !== undefined ? p.vignette : 0.38;
      this.tiltPass.uniforms.uSaturation.value = p.saturation !== undefined ? p.saturation : 1.0;
      if (p.shadowTint) this.tiltPass.uniforms.uShadowTint.value.set(p.shadowTint[0], p.shadowTint[1], p.shadowTint[2]);
      if (p.highTint) this.tiltPass.uniforms.uHighTint.value.set(p.highTint[0], p.highTint[1], p.highTint[2]);
      this.tiltPass.uniforms.uFlash.value = p.flash || 0;
      if (p.flashColor) this.tiltPass.uniforms.uFlashColor.value.copy(p.flashColor);
      this.tiltPass.uniforms.uResolution.value.set(window.innerWidth * pr, window.innerHeight * pr);
      this.composer.render(0.016);
    }
  };
})();
