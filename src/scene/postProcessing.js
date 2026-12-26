import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

/**
 * GPU NaN / Infinity Sanitizer Pass placed strictly between RenderPass and UnrealBloomPass.
 * Eliminates any corrupted float pixel before separable Gaussian bloom downsampling so a single
 * NaN/Inf texel can NEVER spread into a flashing black rectangle across the screen.
 */
const NaNSanitizeShader = {
  name: 'NaNSanitizeShader',
  uniforms: {
    tDiffuse: { value: null },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    varying vec2 vUv;
    void main() {
      vec4 texel = texture2D(tDiffuse, vUv);
      vec3 col = texel.rgb;
      float alpha = texel.a;

      #if __VERSION__ >= 300
        if (any(isnan(col)) || any(isinf(col))) {
          col = vec3(0.0);
        }
        if (isnan(alpha) || isinf(alpha)) {
          alpha = 1.0;
        }
      #else
        if (
          !(col.r >= -1e20 && col.r <= 1e20) ||
          !(col.g >= -1e20 && col.g <= 1e20) ||
          !(col.b >= -1e20 && col.b <= 1e20)
        ) {
          col = vec3(0.0);
        }
        if (!(alpha >= -1e20 && alpha <= 1e20)) {
          alpha = 1.0;
        }
      #endif

      col = clamp(col, vec3(0.0), vec3(12.0));
      alpha = clamp(alpha, 0.0, 1.0);
      gl_FragColor = vec4(col, alpha);
    }
  `,
};

const FilmicVignetteShader = {
  name: 'FilmicVignetteShader',
  uniforms: {
    tDiffuse: { value: null },
    uDarkness: { value: 0.18 },
    uOffset: { value: 1.15 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uDarkness;
    uniform float uOffset;
    varying vec2 vUv;
    void main() {
      vec4 texel = texture2D(tDiffuse, vUv);
      vec3 col = texel.rgb;
      #if __VERSION__ >= 300
        if (any(isnan(col)) || any(isinf(col))) {
          col = vec3(0.0);
        }
      #endif
      col = clamp(col, vec3(0.0), vec3(1.0));
      vec2 uv = (vUv - vec2(0.5)) * vec2(uOffset);
      float vig = clamp(1.0 - dot(uv, uv) * uDarkness, 0.76, 1.0);
      gl_FragColor = vec4(col * vig, 1.0);
    }
  `,
};

/**
 * Clean, NaN-proof Cinematic Post-Processing Pipeline (ZERO GTAOPass, ZERO SMAAPass):
 *  - WebGL2 HalfFloatType RenderTarget with hardware MSAA (samples: 4 when supported, else 0)
 *  - RenderPass -> NaNSanitizePass -> subtle UnrealBloomPass -> OutputPass -> FilmicVignettePass
 *  - Single-flag `enabled` switch to fall back directly to `renderer.render(scene, camera)`.
 */
export class CinematicPostProcessor {
  constructor(renderer, scene, camera, options = {}) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.enabled = options.enabled !== undefined ? Boolean(options.enabled) : true;

    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    const pr = Math.min(window.devicePixelRatio || 1, 2);

    const maxSupportedSamples =
      renderer.capabilities.isWebGL2 && typeof renderer.capabilities.maxSamples === 'number'
        ? renderer.capabilities.maxSamples
        : 0;
    this.samples = maxSupportedSamples >= 4 ? 4 : maxSupportedSamples >= 2 ? 2 : 0;

    const rt = new THREE.WebGLRenderTarget(Math.floor(w * pr), Math.floor(h * pr), {
      type: THREE.HalfFloatType,
      samples: this.samples,
    });

    this.composer = new EffectComposer(renderer, rt);
    this.composer.setPixelRatio(pr);
    this.composer.setSize(w, h);

    // 1. Scene render pass
    this.renderPass = new RenderPass(scene, camera);
    this.composer.addPass(this.renderPass);

    // 2. Mandatory NaN / Infinity sanitizer BEFORE bloom mip-pyramid downsampling
    this.sanitizePass = new ShaderPass(NaNSanitizeShader);
    this.composer.addPass(this.sanitizePass);

    // 3. Subtle, strictly thresholded bloom (window sun glow & red button LED ring only)
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.15, 0.38, 1.15);
    this.composer.addPass(this.bloomPass);

    // 4. ACESFilmic tone mapping + sRGB output conversion
    this.outputPass = new OutputPass();
    this.composer.addPass(this.outputPass);

    // 5. Gentle cinematic edge vignette
    this.vignettePass = new ShaderPass(FilmicVignetteShader);
    this.composer.addPass(this.vignettePass);
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
  }

  setSize(w, h) {
    const safeW = Math.max(1, w);
    const safeH = Math.max(1, h);
    const pr = Math.min(window.devicePixelRatio || 1, 2);
    this.composer.setPixelRatio(pr);
    this.composer.setSize(safeW, safeH);
    this.bloomPass.setSize(safeW, safeH);
  }

  render() {
    if (!this.enabled) {
      this.renderer.render(this.scene, this.camera);
      return;
    }
    this.composer.render();
  }
}
