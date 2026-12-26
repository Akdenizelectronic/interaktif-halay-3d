import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { ROOM_DIMS } from './roomBuilder.js';

export const CAMERA_MODES = [
  { id: 'follow3p', label: '3. Şahıs Takip' },
  { id: 'firstPerson', label: '1. Şahıs (V)' },
  { id: 'wide', label: 'Geniş Salon' },
  { id: 'leader', label: 'Halay Başı' },
  { id: 'musicians', label: 'Davul & Zurna' },
  { id: 'feet', label: 'Ayak Adımları' },
  { id: 'cinematic', label: 'Sinematik Pan' },
];

// Strict interior safe bounds (0.80m clearance inside 26m x 20m walls, 0.45m above floor, 0.55m below 6m ceiling)
const SAFE_MIN_X = -ROOM_DIMS.width * 0.5 + 0.80;   // -12.20
const SAFE_MAX_X = ROOM_DIMS.width * 0.5 - 0.80;    // +12.20
const SAFE_MIN_Z = -ROOM_DIMS.depth * 0.5 + 0.80;   // -9.20
const SAFE_MAX_Z = ROOM_DIMS.depth * 0.5 - 0.80;    // +9.20
const SAFE_MIN_Y = 0.45;
const SAFE_MAX_Y = ROOM_DIMS.height - 0.55;         // 5.45

/**
 * Exact ray-vs-AABB interior wall shortening:
 * Given an interior `origin` (target) and desired `camPos`, finds the largest t in (0, 1]
 * such that `origin + t * (camPos - origin)` stays strictly inside the room's safe bounds!
 * Prevents the camera from EVER crossing behind walls or producing a black outer-wall screen at any 360° angle.
 */
function shortenCameraRayInsideRoom(origin, camPos) {
  const dx = camPos.x - origin.x;
  const dy = camPos.y - origin.y;
  const dz = camPos.z - origin.z;

  let tMax = 1.0;

  if (dx > 1e-5 && camPos.x > SAFE_MAX_X) {
    tMax = Math.min(tMax, (SAFE_MAX_X - origin.x) / dx);
  } else if (dx < -1e-5 && camPos.x < SAFE_MIN_X) {
    tMax = Math.min(tMax, (SAFE_MIN_X - origin.x) / dx);
  }

  if (dz > 1e-5 && camPos.z > SAFE_MAX_Z) {
    tMax = Math.min(tMax, (SAFE_MAX_Z - origin.z) / dz);
  } else if (dz < -1e-5 && camPos.z < SAFE_MIN_Z) {
    tMax = Math.min(tMax, (SAFE_MIN_Z - origin.z) / dz);
  }

  if (dy > 1e-5 && camPos.y > SAFE_MAX_Y) {
    tMax = Math.min(tMax, (SAFE_MAX_Y - origin.y) / dy);
  } else if (dy < -1e-5 && camPos.y < SAFE_MIN_Y) {
    tMax = Math.min(tMax, (SAFE_MIN_Y - origin.y) / dy);
  }

  tMax = THREE.MathUtils.clamp(tMax, 0.12, 1.0);
  if (tMax < 1.0) {
    camPos.set(
      origin.x + dx * tMax,
      origin.y + dy * tMax,
      origin.z + dz * tMax
    );
  }

  // Final hard safety clamp guarantees zero wall penetration under any edge case
  camPos.x = THREE.MathUtils.clamp(camPos.x, SAFE_MIN_X, SAFE_MAX_X);
  camPos.y = THREE.MathUtils.clamp(camPos.y, SAFE_MIN_Y, SAFE_MAX_Y);
  camPos.z = THREE.MathUtils.clamp(camPos.z, SAFE_MIN_Z, SAFE_MAX_Z);
}

/**
 * Bulletproof 360° 3rd-Person, 1st-Person (V), and Orbit/Cinematic Camera Director.
 * Enforces ray-shortened interior room collision AFTER OrbitControls.update() on EVERY frame
 * so orbiting behind dancers or into any corner NEVER clips outside walls or shows a black screen.
 */
export class CameraDirector {
  constructor(camera, domElement) {
    this.camera = camera;
    this.domElement = domElement;

    this.controls = new OrbitControls(camera, domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.075;
    this.controls.minDistance = 1.35;
    this.controls.maxDistance = 11.2;
    this.controls.maxPolarAngle = Math.PI * 0.488;
    this.controls.minPolarAngle = 0.16;
    this.controls.enabled = false;

    this.lookYaw = 0.0;
    this.lookPitch = 0.16;
    this.followDistance = 3.2;

    this.mode = 'follow3p';
    this.cinematicTime = 0;
    this.isTransitioning = false;
    this.onModeChanged = null;

    // Immediate clean frame-0 initialization inside safe room bounds (zero spawn inside table/wall!)
    this._desiredPos = new THREE.Vector3(0.45, 2.15, 8.85);
    this._desiredTarget = new THREE.Vector3(0.45, 1.42, 4.0);
    this.camera.position.copy(this._desiredPos);
    this.controls.target.copy(this._desiredTarget);
    this.camera.lookAt(this._desiredTarget);

    this._playerEye = new THREE.Vector3();
    this._playerPelvis = new THREE.Vector3();
    this._safeOrigin = new THREE.Vector3();

    this._isDragging = false;
    this._dragDistance = 0;
    this._lastX = 0;
    this._lastY = 0;

    this._bindMouseLook();
  }

  _bindMouseLook() {
    this.domElement.addEventListener('pointerdown', (e) => {
      if (e.button === 0 || e.button === 2) {
        this._isDragging = true;
        this._dragDistance = 0;
        this._lastX = e.clientX;
        this._lastY = e.clientY;
      }
    });

    window.addEventListener('pointermove', (e) => {
      if (!this._isDragging) return;
      const dx = e.clientX - this._lastX;
      const dy = e.clientY - this._lastY;
      this._dragDistance += Math.hypot(dx, dy);
      this._lastX = e.clientX;
      this._lastY = e.clientY;

      if (this.mode === 'follow3p' || this.mode === 'firstPerson') {
        const sens = this.mode === 'firstPerson' ? 0.0042 : 0.0052;
        this.lookYaw -= dx * sens;
        this.lookPitch = THREE.MathUtils.clamp(
          this.lookPitch + dy * sens,
          this.mode === 'firstPerson' ? -0.85 : -0.25,
          this.mode === 'firstPerson' ? 0.80 : 0.88
        );
      }
    });

    window.addEventListener('pointerup', () => {
      this._isDragging = false;
    });

    this.domElement.addEventListener(
      'wheel',
      (e) => {
        if (this.mode === 'follow3p') {
          this.followDistance = THREE.MathUtils.clamp(this.followDistance + e.deltaY * 0.003, 1.9, 6.2);
        }
      },
      { passive: true }
    );
  }

  wasRecentDrag() {
    return this._dragDistance > 6;
  }

  getMovementYaw() {
    if (this.mode === 'follow3p' || this.mode === 'firstPerson') {
      return this.lookYaw;
    }
    const dir = new THREE.Vector3();
    this.camera.getWorldDirection(dir);
    return Math.atan2(-dir.x, -dir.z);
  }

  togglePerspective() {
    const next = this.mode === 'firstPerson' ? 'follow3p' : 'firstPerson';
    this.setMode(next);
    if (this.onModeChanged) this.onModeChanged(next);
    return next;
  }

  setMode(modeId) {
    this.mode = modeId;
    const usesOrbit = modeId !== 'follow3p' && modeId !== 'firstPerson';
    this.controls.enabled = usesOrbit;

    if (modeId === 'wide') {
      this._desiredPos.set(4.55, 2.50, 7.55);
      this._desiredTarget.set(-0.85, 1.12, -0.75);
      this.isTransitioning = true;
    } else if (modeId === 'musicians') {
      this._desiredPos.set(-2.25, 1.58, 1.45);
      this._desiredTarget.set(-5.45, 1.22, -1.45);
      this.isTransitioning = true;
    } else if (modeId === 'feet') {
      this._desiredPos.set(2.85, 0.50, 1.55);
      this._desiredTarget.set(-0.25, 0.32, -1.65);
      this.isTransitioning = true;
    } else if (modeId === 'leader' || modeId === 'cinematic') {
      this.isTransitioning = true;
    } else if (modeId === 'firstPerson') {
      this.lookPitch = THREE.MathUtils.clamp(this.lookPitch, -0.45, 0.45);
      this.isTransitioning = false;
    } else if (modeId === 'follow3p') {
      this.isTransitioning = false;
    }
  }

  /**
   * Programmatic 360-degree camera orbit helper for automated testing & inspection.
   */
  setOrbitAngles(yawRad, pitchRad = 0.18, dist = 4.2) {
    if (this.mode === 'follow3p' || this.mode === 'firstPerson') {
      this.lookYaw = yawRad;
      this.lookPitch = pitchRad;
      this.followDistance = dist;
    } else {
      this.isTransitioning = false;
      const t = this.controls.target;
      this.camera.position.set(
        t.x + Math.sin(yawRad) * Math.cos(pitchRad) * dist,
        t.y + Math.sin(pitchRad) * dist + 0.3,
        t.z + Math.cos(yawRad) * Math.cos(pitchRad) * dist
      );
      shortenCameraRayInsideRoom(t, this.camera.position);
      this.controls.update();
      shortenCameraRayInsideRoom(t, this.camera.position);
    }
  }

  _clampTargetInsideRoom(targetVec) {
    targetVec.x = THREE.MathUtils.clamp(targetVec.x, SAFE_MIN_X + 0.6, SAFE_MAX_X - 0.6);
    targetVec.y = THREE.MathUtils.clamp(targetVec.y, 0.25, SAFE_MAX_Y - 0.8);
    targetVec.z = THREE.MathUtils.clamp(targetVec.z, SAFE_MIN_Z + 0.6, SAFE_MAX_Z - 0.6);
  }

  update(dt, playerController, leaderPelvisPos) {
    const safeDt = Math.min(dt, 0.05);
    const blend = 1 - Math.exp(-safeDt * 6.8);

    playerController.setFirstPerson(this.mode === 'firstPerson');
    playerController.getEyeWorldPosition(this._playerEye);
    playerController.getPelvisWorldPosition(this._playerPelvis);

    if (this.mode === 'follow3p') {
      const anchorY = this._playerPelvis.y + 0.56;
      const dist = playerController.state === 'IN_HALAY' ? Math.max(this.followDistance, 3.6) : this.followDistance;

      const sinY = Math.sin(this.lookYaw);
      const cosY = Math.cos(this.lookYaw);
      const cosP = Math.cos(this.lookPitch);
      const sinP = Math.sin(this.lookPitch);

      const shoulderOff = playerController.state === 'IN_HALAY' ? 0.0 : 0.22;
      const targetX = this._playerPelvis.x + cosY * shoulderOff;
      const targetZ = this._playerPelvis.z - sinY * shoulderOff;

      this._desiredTarget.set(targetX, anchorY, targetZ);
      this._clampTargetInsideRoom(this._desiredTarget);

      this._desiredPos.set(
        this._desiredTarget.x + sinY * cosP * dist,
        this._desiredTarget.y + sinP * dist + 0.18,
        this._desiredTarget.z + cosY * cosP * dist
      );
      // Ray-shorten desired camera pos BEFORE & AFTER lerp so wall collision is smooth and 100% airtight!
      shortenCameraRayInsideRoom(this._desiredTarget, this._desiredPos);

      this.camera.position.lerp(this._desiredPos, blend);
      this.controls.target.lerp(this._desiredTarget, blend);
      shortenCameraRayInsideRoom(this.controls.target, this.camera.position);

      this.camera.lookAt(this.controls.target);
      return;
    }

    if (this.mode === 'firstPerson') {
      this.camera.position.lerp(this._playerEye, 1 - Math.exp(-safeDt * 18));
      this.camera.position.x = THREE.MathUtils.clamp(this.camera.position.x, SAFE_MIN_X, SAFE_MAX_X);
      this.camera.position.y = THREE.MathUtils.clamp(this.camera.position.y, SAFE_MIN_Y, SAFE_MAX_Y);
      this.camera.position.z = THREE.MathUtils.clamp(this.camera.position.z, SAFE_MIN_Z, SAFE_MAX_Z);

      const sinY = Math.sin(this.lookYaw);
      const cosY = Math.cos(this.lookYaw);
      const cosP = Math.cos(this.lookPitch);
      const sinP = Math.sin(this.lookPitch);

      this._desiredTarget.set(
        this.camera.position.x - sinY * cosP * 2.5,
        this.camera.position.y - sinP * 2.5,
        this.camera.position.z - cosY * cosP * 2.5
      );
      this.controls.target.copy(this._desiredTarget);
      this.camera.lookAt(this._desiredTarget);
      return;
    }

    // Orbit / Cinematic / Preset Views
    const presetBlend = 1 - Math.exp(-safeDt * 4.4);

    if (this.mode === 'leader' && leaderPelvisPos) {
      this._desiredPos.set(leaderPelvisPos.x + 0.52, 1.54, leaderPelvisPos.z + 2.38);
      this._desiredTarget.set(leaderPelvisPos.x + 0.68, 1.38, leaderPelvisPos.z + 0.04);
      this.camera.position.lerp(this._desiredPos, presetBlend);
      this.controls.target.lerp(this._desiredTarget, presetBlend);
    } else if (this.mode === 'cinematic') {
      this.cinematicTime += safeDt * 0.13;
      const angle = Math.sin(this.cinematicTime) * 0.85;
      const radius = 7.4 + Math.cos(this.cinematicTime * 1.3) * 0.75;
      const camY = 2.05 + Math.sin(this.cinematicTime * 0.85) * 0.45;

      this._desiredPos.set(
        -0.6 + Math.sin(angle) * radius,
        camY,
        -0.4 + Math.cos(angle) * radius
      );
      this._desiredTarget.set(-0.7 + Math.sin(this.cinematicTime * 0.6) * 0.7, 1.18, -0.9);
      this.camera.position.lerp(this._desiredPos, presetBlend);
      this.controls.target.lerp(this._desiredTarget, presetBlend);
    } else if (this.isTransitioning) {
      this.camera.position.lerp(this._desiredPos, presetBlend);
      this.controls.target.lerp(this._desiredTarget, presetBlend);
      if (
        this.camera.position.distanceTo(this._desiredPos) < 0.02 &&
        this.controls.target.distanceTo(this._desiredTarget) < 0.02
      ) {
        this.isTransitioning = false;
      }
    }

    if (this._isDragging && this._dragDistance > 6 && this.mode !== 'cinematic' && this.mode !== 'leader') {
      this.isTransitioning = false;
    }

    // CRITICAL ORDER: run controls.update() FIRST, THEN shorten & clamp camera strictly inside room walls!
    this._clampTargetInsideRoom(this.controls.target);
    this.controls.update();

    this._safeOrigin.copy(this.controls.target);
    shortenCameraRayInsideRoom(this._safeOrigin, this.camera.position);
    this.camera.lookAt(this.controls.target);
  }
}
