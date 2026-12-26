import * as THREE from 'three';

/**
 * High-Resolution Silky Cotton/Linen Verlet Cloth Simulation for Halay Başı's Mendil.
 * - 18x18 flexible vertex grid (361 particles) with scalloped oya/fringe alphaMap edges
 * - Soft bend constraints (0.14) and aerodynamic delayed wake drag so the handkerchief
 *   ripples fluidly like light woven silk-cotton rather than stiff cardboard.
 */
export class MendilClothSimulation {
  constructor(mendilTextures) {
    this.gridW = 18;
    this.gridH = 18;
    this.clothSize = 0.39;

    const cols = this.gridW + 1;
    const rows = this.gridH + 1;
    this.cols = cols;
    this.rows = rows;
    this.count = cols * rows;

    this.pos = new Float32Array(this.count * 3);
    this.prev = new Float32Array(this.count * 3);
    this.pinned = new Uint8Array(this.count);
    this.pinned[0] = 1; // Pin single held corner inside Halay Başı's thumb-index pinch

    this.constraints = [];
    const restStep = this.clothSize / this.gridW;
    const diagStep = restStep * Math.SQRT2;
    const bendStep = restStep * 2;

    const addConstraint = (a, b, restLen, stiffness) => {
      this.constraints.push({ a, b, restLen, stiffness });
    };

    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const idx = y * cols + x;
        if (x < cols - 1) addConstraint(idx, idx + 1, restStep, 0.96);
        if (y < rows - 1) addConstraint(idx, idx + cols, restStep, 0.96);
        if (x < cols - 1 && y < rows - 1) {
          addConstraint(idx, idx + cols + 1, diagStep, 0.62);
          addConstraint(idx + 1, idx + cols, diagStep, 0.62);
        }
        // Soft silky bend stiffness allows fluid S-curves and natural folds!
        if (x < cols - 2) addConstraint(idx, idx + 2, bendStep, 0.14);
        if (y < rows - 2) addConstraint(idx, idx + cols * 2, bendStep, 0.14);
      }
    }

    this.geometry = new THREE.PlaneGeometry(this.clothSize, this.clothSize, this.gridW, this.gridH);
    this.material = new THREE.MeshPhysicalMaterial({
      map: mendilTextures.map,
      normalMap: mendilTextures.normalMap,
      normalScale: new THREE.Vector2(0.75, 0.75),
      alphaMap: mendilTextures.alphaMap || null,
      alphaTest: mendilTextures.alphaMap ? 0.42 : 0.0,
      roughness: 0.85,
      metalness: 0.0,
      clearcoat: 0.0,
      sheen: 0.62,
      sheenRoughness: 0.66,
      sheenColor: new THREE.Color(0xffd6da),
      side: THREE.DoubleSide,
      envMapIntensity: 0.65,
    });

    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.name = 'HalayBasiMendil';

    this.initialized = false;
    this._pinOrigin = new THREE.Vector3();
    this._prevPinOrigin = new THREE.Vector3();
    this._pinVel = new THREE.Vector3();
    this._smoothVel = new THREE.Vector3();
  }

  resetAtAnchor(anchorWorldPos) {
    const restStep = this.clothSize / this.gridW;
    for (let y = 0; y < this.rows; y++) {
      for (let x = 0; x < this.cols; x++) {
        const i3 = (y * this.cols + x) * 3;
        const diagDown = (x + y) * restStep * 0.7071;
        const diagSide = (x - y) * restStep * 0.7071;
        // Gentle initial fold curvature so cloth looks organic even in still frame 0
        const softWave = Math.sin((x + y) * 0.42) * 0.012;
        this.pos[i3] = anchorWorldPos.x + diagSide * 0.76 - 0.02 + softWave;
        this.pos[i3 + 1] = Math.max(0.05, anchorWorldPos.y - diagDown);
        this.pos[i3 + 2] = anchorWorldPos.z + diagSide * 0.36 + 0.02 + softWave * 0.6;
        this.prev[i3] = this.pos[i3];
        this.prev[i3 + 1] = this.pos[i3 + 1];
        this.prev[i3 + 2] = this.pos[i3 + 2];
      }
    }
    this._prevPinOrigin.copy(anchorWorldPos);
    this.initialized = true;
    this._syncGeometry();
  }

  update(dt, elapsedTime, anchorObj, leaderTorsoCenter) {
    if (!anchorObj) return;
    anchorObj.getWorldPosition(this._pinOrigin);
    if (
      !Number.isFinite(this._pinOrigin.x) ||
      !Number.isFinite(this._pinOrigin.y) ||
      !Number.isFinite(this._pinOrigin.z)
    ) {
      return;
    }

    if (!this.initialized) {
      this.resetAtAnchor(this._pinOrigin);
      return;
    }

    const safeDt = Math.min(Math.max(dt, 0.001), 0.032);
    const substeps = 4;
    const subDt = safeDt / substeps;
    const dtSq = subDt * subDt;

    // Delayed hand velocity creates authentic trailing whip-waves down the light fabric!
    this._pinVel.subVectors(this._pinOrigin, this._prevPinOrigin).divideScalar(safeDt);
    this._pinVel.clampLength(0, 4.5);
    this._smoothVel.lerp(this._pinVel, 1 - Math.exp(-safeDt * 6.5));
    this._prevPinOrigin.copy(this._pinOrigin);

    const airDamping = 0.978; // Lighter silk-cotton aerodynamic drag
    const gravity = -9.6;

    for (let s = 0; s < substeps; s++) {
      this._setPin(0, this._pinOrigin.x, this._pinOrigin.y, this._pinOrigin.z);

      for (let i = 1; i < this.count; i++) {
        const i3 = i * 3;
        const x = this.pos[i3];
        const y = this.pos[i3 + 1];
        const z = this.pos[i3 + 2];

        const vx = (x - this.prev[i3]) * airDamping;
        const vy = (y - this.prev[i3 + 1]) * airDamping;
        const vz = (z - this.prev[i3 + 2]) * airDamping;

        this.prev[i3] = x;
        this.prev[i3 + 1] = y;
        this.prev[i3 + 2] = z;

        // Distance factor from held corner: lower trailing tip catches more fluid air wave
        const row = Math.floor(i / this.cols);
        const col = i % this.cols;
        const tailFactor = (row + col) / (this.gridW + this.gridH);

        const wave1 = Math.sin(elapsedTime * 5.6 - tailFactor * 5.2 + x * 7.0);
        const wave2 = Math.cos(elapsedTime * 3.9 - tailFactor * 3.8 + z * 8.5);
        const handMotion = this._smoothVel.length();
        const flutter = (0.35 + Math.min(2.2, handMotion * 0.95)) * (0.35 + 0.65 * tailFactor);

        // Soft delayed aerodynamic drag opposes hand motion and unfurls cloth smoothly away from shoulder
        const ax = -0.52 + wave1 * flutter - this._smoothVel.x * 0.42 * tailFactor;
        const ay = gravity + wave2 * (flutter * 0.35) + Math.min(2.2, handMotion * 0.55) * tailFactor;
        const az = 0.36 + wave2 * flutter - this._smoothVel.z * 0.42 * tailFactor;

        this.pos[i3] = x + vx + ax * dtSq;
        this.pos[i3 + 1] = y + vy + ay * dtSq;
        this.pos[i3 + 2] = z + vz + az * dtSq;
      }

      const iterations = 6;
      const numC = this.constraints.length;
      for (let iter = 0; iter < iterations; iter++) {
        for (let c = 0; c < numC; c++) {
          const con = this.constraints[c];
          const a3 = con.a * 3;
          const b3 = con.b * 3;

          const dx = this.pos[b3] - this.pos[a3];
          const dy = this.pos[b3 + 1] - this.pos[a3 + 1];
          const dz = this.pos[b3 + 2] - this.pos[a3 + 2];
          const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
          if (dist < 1e-6) continue;

          const diff = ((dist - con.restLen) / dist) * con.stiffness;
          const pinA = this.pinned[con.a];
          const pinB = this.pinned[con.b];

          if (pinA && pinB) continue;
          if (pinA) {
            this.pos[b3] -= dx * diff;
            this.pos[b3 + 1] -= dy * diff;
            this.pos[b3 + 2] -= dz * diff;
          } else if (pinB) {
            this.pos[a3] += dx * diff;
            this.pos[a3 + 1] += dy * diff;
            this.pos[a3 + 2] += dz * diff;
          } else {
            const half = diff * 0.5;
            this.pos[a3] += dx * half;
            this.pos[a3 + 1] += dy * half;
            this.pos[a3 + 2] += dz * half;
            this.pos[b3] -= dx * half;
            this.pos[b3 + 1] -= dy * half;
            this.pos[b3 + 2] -= dz * half;
          }
        }

        // Floor clearance + clean body collision cylinder
        for (let i = 1; i < this.count; i++) {
          const i3 = i * 3;
          if (this.pos[i3 + 1] < 0.025) this.pos[i3 + 1] = 0.025;
          if (leaderTorsoCenter) {
            const rx = this.pos[i3] - leaderTorsoCenter.x;
            const rz = this.pos[i3 + 2] - leaderTorsoCenter.z;
            const dXZ = Math.hypot(rx, rz);
            const minR = 0.34;
            if (dXZ < minR && dXZ > 1e-5 && this.pos[i3 + 1] < leaderTorsoCenter.y + 0.65) {
              const push = (minR - dXZ) / dXZ;
              this.pos[i3] += rx * push;
              this.pos[i3 + 2] += rz * push;
            }
          }
        }
      }
    }

    this._syncGeometry();
  }

  _setPin(idx, x, y, z) {
    const i3 = idx * 3;
    this.pos[i3] = x;
    this.pos[i3 + 1] = y;
    this.pos[i3 + 2] = z;
    this.prev[i3] = x;
    this.prev[i3 + 1] = y;
    this.prev[i3 + 2] = z;
  }

  _syncGeometry() {
    // 1. Validate every cloth vertex position so NaN / Infinity can NEVER reach GPU vertex buffers
    const px = Number.isFinite(this._pinOrigin.x) ? this._pinOrigin.x : 0;
    const py = Number.isFinite(this._pinOrigin.y) ? this._pinOrigin.y : 1.3;
    const pz = Number.isFinite(this._pinOrigin.z) ? this._pinOrigin.z : 0;
    for (let i = 0; i < this.count; i++) {
      const i3 = i * 3;
      const x = this.pos[i3];
      const y = this.pos[i3 + 1];
      const z = this.pos[i3 + 2];
      if (
        !Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z) ||
        Math.abs(x) > 100 || Math.abs(y) > 100 || Math.abs(z) > 100
      ) {
        this.pos[i3] = px;
        this.pos[i3 + 1] = py;
        this.pos[i3 + 2] = pz;
        this.prev[i3] = px;
        this.prev[i3 + 1] = py;
        this.prev[i3 + 2] = pz;
      }
    }

    const posAttr = this.geometry.attributes.position;
    posAttr.array.set(this.pos);
    posAttr.needsUpdate = true;

    // 2. Recompute vertex normals and strictly sanitize ANY degenerate/zero/NaN normals
    //    (Zero-area cloth fold triangles otherwise emit (0,0,0) -> NaN inside PBR normalize()!)
    this.geometry.computeVertexNormals();
    const normAttr = this.geometry.attributes.normal;
    if (normAttr) {
      const arr = normAttr.array;
      for (let i = 0; i < arr.length; i += 3) {
        const nx = arr[i];
        const ny = arr[i + 1];
        const nz = arr[i + 2];
        const lenSq = nx * nx + ny * ny + nz * nz;
        if (!Number.isFinite(lenSq) || lenSq < 1e-8) {
          arr[i] = 0;
          arr[i + 1] = 0;
          arr[i + 2] = 1;
        }
      }
      normAttr.needsUpdate = true;
    }
  }
}
