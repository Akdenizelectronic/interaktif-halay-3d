import * as THREE from 'three';
import { WINDOW_BAYS } from './roomBuilder.js';

/**
 * Volumetric sunlight god-rays streaming diagonally through the 5 tall windows of the 26x20x6m hall,
 * paired with drifting sunlit dust motes.
 */
export class AtmosphericEffects {
  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'AtmosphericEffects';

    this.shaftMeshes = [];
    this.shaftUniforms = {
      uColor: { value: new THREE.Color(0xfff6e0) },
      uOpacity: { value: 0.135 },
      uTime: { value: 0 },
    };

    this._buildGodRays();
    this._buildDustMotes();
  }

  _buildGodRays() {
    const shaftMat = new THREE.ShaderMaterial({
      uniforms: this.shaftUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      vertexShader: `
        varying vec3 vNormalW;
        varying vec3 vWorldPos;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          vec3 rawNorm = mat3(modelMatrix) * normal;
          vNormalW = rawNorm / max(length(rawNorm), 1e-5);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uOpacity;
        uniform float uTime;
        varying vec3 vNormalW;
        varying vec3 vWorldPos;
        varying vec2 vUv;

        void main() {
          vec3 toCam = cameraPosition - vWorldPos;
          vec3 viewDir = toCam / max(length(toCam), 1e-5);
          vec3 nrm = vNormalW / max(length(vNormalW), 1e-5);
          float facing = abs(dot(nrm, viewDir));
          float edgeSoft = pow(max(facing, 0.0001), 1.85);
          float along = smoothstep(0.0, 0.72, vUv.y) * smoothstep(1.0, 0.92, vUv.y);
          float stripe = 0.78 + 0.22 * sin(vUv.x * 18.8495);
          float shimmer = 0.90 + 0.10 * sin(vWorldPos.x * 0.8 + vWorldPos.y * 1.2 - uTime * 0.35);
          float floorFade = smoothstep(-0.05, 0.60, vWorldPos.y);

          float alpha = clamp(uOpacity * edgeSoft * along * stripe * shimmer * floorFade, 0.0, 1.0);
          if (alpha < 0.001) discard;
          gl_FragColor = vec4(max(uColor, vec3(0.0)), alpha);
        }
      `,
    });

    for (const bay of WINDOW_BAYS) {
      const len = 15.5;
      const geo = new THREE.CylinderGeometry(1.32, 2.65, len, 20, 1, true);
      geo.translate(0, -len / 2, 0);
      geo.scale(1.42, 1.0, 0.80);

      const mesh = new THREE.Mesh(geo, shaftMat);
      mesh.position.set(-12.85, 3.25, bay.z);
      mesh.renderOrder = 5;
      mesh.frustumCulled = false;
      this.group.add(mesh);
      this.shaftMeshes.push(mesh);
    }
  }

  _buildDustMotes() {
    // 80% fewer dust motes (150 ultra-fine specks) strictly visible only inside sunlit window god-rays!
    const count = 150;
    const positions = new Float32Array(count * 3);
    const phases = new Float32Array(count * 3);
    const sizes = new Float32Array(count);

    let seed = 4219;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    for (let i = 0; i < count; i++) {
      // Concentrated strictly along the left-window diagonal sunbeam corridor
      positions[i * 3] = -12.2 + Math.pow(rand(), 1.15) * 12.0;
      positions[i * 3 + 1] = 0.55 + rand() * 4.4;
      positions[i * 3 + 2] = -7.2 + rand() * 14.4;

      phases[i * 3] = rand() * Math.PI * 2;
      phases[i * 3 + 1] = 0.18 + rand() * 0.42;
      phases[i * 3 + 2] = rand() * Math.PI * 2;

      sizes[i] = 1.0 + Math.pow(rand(), 2.4) * 2.1;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));

    this.dustUniforms = {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(0xfff8e6) },
      uOpacity: { value: 0.16 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
    };

    const mat = new THREE.ShaderMaterial({
      uniforms: this.dustUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute vec3 aPhase;
        attribute float aSize;
        uniform float uTime;
        uniform float uPixelRatio;
        varying float vAlpha;

        void main() {
          vec3 pos = position;
          float t = uTime * aPhase.y;
          pos.x += sin(t * 0.55 + aPhase.x) * 0.22;
          pos.y += cos(t * 0.42 + aPhase.z) * 0.14;
          pos.z += cos(t * 0.48 + aPhase.x * 1.3) * 0.18;

          // Strictly illuminate motes ONLY when floating inside the sunlit window god-ray corridor!
          float beamHeight = clamp(4.6 - (pos.x + 12.5) * 0.32, 0.3, 5.2);
          float inBeam = smoothstep(-0.5, -9.8, pos.x) * smoothstep(beamHeight + 0.9, beamHeight - 0.6, pos.y) * smoothstep(7.8, 5.2, abs(pos.z));
          float twinkle = 0.45 + 0.55 * sin(uTime * (0.9 + aPhase.y * 1.6) + aPhase.z);

          vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
          float dist = max(1.2, -mvPosition.z);
          gl_PointSize = clamp((aSize * 14.0 * uPixelRatio) / dist, 1.0, 6.5);
          vAlpha = inBeam * twinkle * smoothstep(20.0, 2.5, dist);
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uOpacity;
        varying float vAlpha;

        void main() {
          vec2 c = gl_PointCoord - vec2(0.5);
          float r = length(c);
          if (r >= 0.5) discard;
          float soft = pow(max(1.0 - r * 2.0, 0.0001), 2.6);
          float a = clamp(soft * vAlpha * uOpacity, 0.0, 1.0);
          if (a < 0.002) discard;
          gl_FragColor = vec4(max(uColor, vec3(0.0)), a);
        }
      `,
    });

    this.dustPoints = new THREE.Points(geo, mat);
    this.dustPoints.renderOrder = 6;
    this.group.add(this.dustPoints);
  }

  applyLightingPreset(cfg, sunDirection) {
    this.shaftUniforms.uColor.value.setHex(cfg.shaftColor);
    this.shaftUniforms.uOpacity.value = cfg.shaftOpacity;
    this.dustUniforms.uColor.value.setHex(cfg.dustColor);
    this.dustUniforms.uOpacity.value = cfg.dustOpacity;

    const downAxis = new THREE.Vector3(0, -1, 0);
    const q = new THREE.Quaternion().setFromUnitVectors(downAxis, sunDirection.clone().normalize());
    for (const mesh of this.shaftMeshes) {
      mesh.quaternion.copy(q);
    }
  }

  update(elapsedTime) {
    this.shaftUniforms.uTime.value = elapsedTime;
    this.dustUniforms.uTime.value = elapsedTime;
  }
}
