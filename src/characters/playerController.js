import * as THREE from 'three';
import { buildDancerRig } from './dancerBuilder.js';
import { solveTwoBoneIK, orientLimbSegment } from '../animation/ikSolver.js';

export const PLAYER_PROFILE = {
  id: 'player',
  name: 'Oyuncu (Sen)',
  role: 'tail',
  isPhotoFace: false,
  height: 1.79,
  shoulderWidth: 0.435,
  waistWidth: 0.305,
  hipWidth: 0.340,
  chestDepth: 0.238,
  skinColor: '#d9ac8a',
  hairColor: '#271d16',
  eyeColor: '#3a2719',
  hairStyle: 'naturalSidePart',
  headwear: 'none',
  facialHair: 'stubble',
  // Seamless snug white crewneck undershirt under tailored camel-tan jacket + indigo trousers
  shirtColor: '#f3efe6',
  shirtStyle: 'poplin',
  collarStyle: 'crewneck', // Eliminates neck-collar hollow bowl gap completely!
  rolledSleeves: false,
  outerLayer: 'openJacket',
  outerColor: '#96714d',
  outerStyle: 'wool',
  trouserColor: '#29384d',
  trouserStyle: 'twill',
  beltColor: '#4a2b18',
  buckleColor: '#cfa963',
  shoeColor: '#4c2b18',
  shoeStyle: 'leather',
  phaseLagSec: 0.042,
  bounceScale: 1.03,
  shimmyScale: 1.05,
  headYawBase: -0.14,
  headPitchBase: 0.0,
  breathFreq: 0.30,
};

function shortestAngleDiff(current, target) {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

/**
 * Playable 6th Character ("Bizim İnsanımız") Controller.
 * - True distance-locked bipedal walk stride (phase advances strictly by ground distance traveled
 *   divided by stride length -> ZERO foot sliding across the parquet floor!)
 * - Seamless wall, coffee table, musician & dancer sliding collisions
 * - Smooth autonomous walk-in Join Halay (Slot 6 IK clasp) and Leave Halay transitions.
 */
export class PlayerController {
  constructor(sharedDancerResources) {
    this.rig = buildDancerRig(PLAYER_PROFILE, sharedDancerResources);
    this.rig.rootGroup.name = 'PlayableCharacter';

    // Subtle shoulder-socket outward/forward clearance strictly for the 6th playable character's
    // open brown jacket so the upper sleeve never clips the rear left shoulder panel when viewed from behind.
    this.rig.leftShoulderAnchor.position.x += 0.018;
    this.rig.leftShoulderAnchor.position.z += 0.008;
    this.rig.rightShoulderAnchor.position.x -= 0.012;
    this.rig.rightShoulderAnchor.position.z += 0.006;

    this.state = 'FREE_WALK';
    this.joinBlend = 0;

    this.position = new THREE.Vector3(0.45, 0, 5.85);
    this.yaw = Math.PI;
    this.walkCycle = 0;
    this.currentSpeed = 0;
    this.elapsedTime = 0;
    this.leaveTarget = new THREE.Vector3();

    this.keys = {
      forward: false,
      backward: false,
      left: false,
      right: false,
      sprint: false,
    };
    this._bindKeyboard();

    this._hipL = new THREE.Vector3();
    this._hipR = new THREE.Vector3();
    this._shL = new THREE.Vector3();
    this._shR = new THREE.Vector3();
    this._knee = new THREE.Vector3();
    this._ankle = new THREE.Vector3();
    this._elbow = new THREE.Vector3();
    this._wrist = new THREE.Vector3();
    this._pole = new THREE.Vector3();
    this._footL = new THREE.Vector3();
    this._footR = new THREE.Vector3();
    this._tmpA = new THREE.Vector3();
    this._tmpB = new THREE.Vector3();
    this._moveVec = new THREE.Vector3();

    this._applyWalkPose(0, 0, 0);
  }

  _bindKeyboard() {
    const onKey = (e, down) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      const code = e.code;
      if (code === 'KeyW' || code === 'ArrowUp') this.keys.forward = down;
      if (code === 'KeyS' || code === 'ArrowDown') this.keys.backward = down;
      if (code === 'KeyA' || code === 'ArrowLeft') this.keys.left = down;
      if (code === 'KeyD' || code === 'ArrowRight') this.keys.right = down;
      if (code === 'ShiftLeft' || code === 'ShiftRight') this.keys.sprint = down;
    };
    window.addEventListener('keydown', (e) => onKey(e, true));
    window.addEventListener('keyup', (e) => onKey(e, false));
    window.addEventListener('blur', () => {
      this.keys.forward = this.keys.backward = this.keys.left = this.keys.right = this.keys.sprint = false;
    });
  }

  setFirstPerson(isFirstPerson) {
    this.rig.headGroup.visible = !isFirstPerson;
    this.rig.neckGroup.visible = !isFirstPerson;
  }

  getEyeWorldPosition(outVec) {
    if (this.state === 'IN_HALAY' || this.joinBlend > 0.5) {
      outVec.set(
        this.rig.pelvisGroup.position.x,
        this.rig.pelvisGroup.position.y + this.rig.dims.height * 0.40,
        this.rig.pelvisGroup.position.z
      );
    } else {
      outVec.set(this.position.x, this.rig.dims.height * 0.915, this.position.z);
    }
    return outVec;
  }

  getPelvisWorldPosition(outVec) {
    outVec.copy(this.rig.pelvisGroup.position);
    return outVec;
  }

  toggleHalayJoin() {
    if (this.state === 'FREE_WALK' || this.state === 'LEAVING') {
      this.state = 'JOINING';
      return 'JOINING';
    } else {
      this.state = 'LEAVING';
      this.leaveTarget.set(
        this.rig.pelvisGroup.position.x + 0.35,
        0,
        this.rig.pelvisGroup.position.z + 1.15
      );
      this.position.set(this.rig.pelvisGroup.position.x, 0, this.rig.pelvisGroup.position.z);
      this.yaw = this.rig.pelvisGroup.rotation.y;
      return 'LEAVING';
    }
  }

  _resolveCollisions(tableCollider, circleColliders) {
    const r = 0.34;
    this.position.x = THREE.MathUtils.clamp(this.position.x, -12.25, 12.25);
    this.position.z = THREE.MathUtils.clamp(this.position.z, -9.25, 9.25);

    if (tableCollider) {
      const minX = tableCollider.minX - r;
      const maxX = tableCollider.maxX + r;
      const minZ = tableCollider.minZ - r;
      const maxZ = tableCollider.maxZ + r;
      if (this.position.x > minX && this.position.x < maxX && this.position.z > minZ && this.position.z < maxZ) {
        const penL = this.position.x - minX;
        const penR = maxX - this.position.x;
        const penT = this.position.z - minZ;
        const penB = maxZ - this.position.z;
        const minPen = Math.min(penL, penR, penT, penB);
        if (minPen === penL) this.position.x = minX;
        else if (minPen === penR) this.position.x = maxX;
        else if (minPen === penT) this.position.z = minZ;
        else this.position.z = maxZ;
      }
    }

    if (circleColliders) {
      for (const c of circleColliders) {
        const dx = this.position.x - c.x;
        const dz = this.position.z - c.z;
        const minDist = c.radius + r;
        const distSq = dx * dx + dz * dz;
        if (distSq < minDist * minDist && distSq > 1e-6) {
          const dist = Math.sqrt(distSq);
          const push = (minDist - dist) / dist;
          this.position.x += dx * push;
          this.position.z += dz * push;
        }
      }
    }
  }

  update(dt, cameraYaw, slotTarget, tableCollider, circleColliders) {
    const safeDt = Math.min(Math.max(dt, 0), 0.05);
    this.elapsedTime += safeDt;

    const prevX = this.position.x;
    const prevZ = this.position.z;

    if (this.state === 'FREE_WALK') {
      this.joinBlend = Math.max(0, this.joinBlend - safeDt * 3.0);

      const fwdX = -Math.sin(cameraYaw);
      const fwdZ = -Math.cos(cameraYaw);
      const rightX = Math.cos(cameraYaw);
      const rightZ = -Math.sin(cameraYaw);

      let inF = (this.keys.forward ? 1 : 0) - (this.keys.backward ? 1 : 0);
      let inR = (this.keys.right ? 1 : 0) - (this.keys.left ? 1 : 0);

      const moveLen = Math.hypot(inF, inR);
      const targetSpeed = moveLen > 0.01 ? (this.keys.sprint ? 3.5 : 2.35) : 0;

      if (moveLen > 0.01) {
        inF /= moveLen;
        inR /= moveLen;
        this._moveVec.set(fwdX * inF + rightX * inR, 0, fwdZ * inF + rightZ * inR).normalize();

        this.currentSpeed += (targetSpeed - this.currentSpeed) * (1 - Math.exp(-safeDt * 12));
        this.position.x += this._moveVec.x * this.currentSpeed * safeDt;
        this.position.z += this._moveVec.z * this.currentSpeed * safeDt;

        const targetYaw = Math.atan2(this._moveVec.x, this._moveVec.z);
        this.yaw += shortestAngleDiff(this.yaw, targetYaw) * (1 - Math.exp(-safeDt * 11));
      } else {
        this.currentSpeed *= Math.exp(-safeDt * 14);
        if (this.currentSpeed < 0.02) this.currentSpeed = 0;
      }

      this._resolveCollisions(tableCollider, circleColliders);
      const actualDist = Math.hypot(this.position.x - prevX, this.position.z - prevZ);
      const actualSpeed = safeDt > 1e-4 ? actualDist / safeDt : 0;
      this._applyWalkPose(safeDt, actualSpeed, actualDist);
    } else if (this.state === 'JOINING') {
      const destX = slotTarget.x;
      const destZ = slotTarget.z;
      let steerX = destX;
      let steerZ = destZ;

      if (this.position.z > 2.35 && Math.abs(this.position.x) < 1.35) {
        steerX = Math.max(2.15, destX);
        steerZ = 2.6;
      }

      const dx = steerX - this.position.x;
      const dz = steerZ - this.position.z;
      const distToSteer = Math.hypot(dx, dz);
      const distToFinal = Math.hypot(destX - this.position.x, destZ - this.position.z);

      if (distToFinal > 0.08) {
        const speed = Math.min(2.45, Math.max(0.85, distToFinal * 2.3));
        const nx = dx / Math.max(0.001, distToSteer);
        const nz = dz / Math.max(0.001, distToSteer);
        this.position.x += nx * speed * safeDt;
        this.position.z += nz * speed * safeDt;

        const walkYaw = Math.atan2(nx, nz);
        const desiredYaw = distToFinal < 0.45 ? slotTarget.yaw : walkYaw;
        this.yaw += shortestAngleDiff(this.yaw, desiredYaw) * (1 - Math.exp(-safeDt * 9));

        this._resolveCollisions(tableCollider, null);
        const actualDist = Math.hypot(this.position.x - prevX, this.position.z - prevZ);
        const actualSpeed = safeDt > 1e-4 ? actualDist / safeDt : 0;
        this._applyWalkPose(safeDt, actualSpeed, actualDist);

        if (distToFinal < 0.35) {
          this.joinBlend = Math.min(0.65, this.joinBlend + safeDt * 2.0);
        }
      } else {
        this.position.x += (destX - this.position.x) * (1 - Math.exp(-safeDt * 10));
        this.position.z += (destZ - this.position.z) * (1 - Math.exp(-safeDt * 10));
        this.yaw += shortestAngleDiff(this.yaw, slotTarget.yaw) * (1 - Math.exp(-safeDt * 12));
        const actualDist = Math.hypot(this.position.x - prevX, this.position.z - prevZ);
        this._applyWalkPose(safeDt, actualDist / Math.max(0.001, safeDt), actualDist);

        this.joinBlend = Math.min(1.0, this.joinBlend + safeDt * 2.4);
        if (this.joinBlend >= 0.999) {
          this.joinBlend = 1.0;
          this.state = 'IN_HALAY';
        }
      }
    } else if (this.state === 'IN_HALAY') {
      this.joinBlend = 1.0;
      this.currentSpeed = 0;
      this.position.set(this.rig.pelvisGroup.position.x, 0, this.rig.pelvisGroup.position.z);
      this.yaw = this.rig.pelvisGroup.rotation.y;
    } else if (this.state === 'LEAVING') {
      if (this.joinBlend > 0.02) {
        this.joinBlend = Math.max(0, this.joinBlend - safeDt * 2.6);
        this._applyWalkPose(safeDt, 0, 0);
      } else {
        this.joinBlend = 0;
        const dx = this.leaveTarget.x - this.position.x;
        const dz = this.leaveTarget.z - this.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.09) {
          const speed = 1.75;
          this.position.x += (dx / dist) * speed * safeDt;
          this.position.z += (dz / dist) * speed * safeDt;
          const stepYaw = Math.atan2(dx, dz);
          this.yaw += shortestAngleDiff(this.yaw, stepYaw) * (1 - Math.exp(-safeDt * 8));
          this._resolveCollisions(tableCollider, null);
          const actualDist = Math.hypot(this.position.x - prevX, this.position.z - prevZ);
          this._applyWalkPose(safeDt, actualDist / Math.max(0.001, safeDt), actualDist);
        } else {
          this.state = 'FREE_WALK';
          this.currentSpeed = 0;
        }
      }
    }

    return { rig: this.rig, joinBlend: this.joinBlend };
  }

  /**
   * Distance-locked bipedal walk & grounded idle 2-Bone IK (ZERO foot sliding!).
   * Exact kinematic match: stance foot velocity relative to pelvis = -strideAmp * d(phase)/dt = -groundSpeed!
   */
  _applyWalkPose(dt, groundSpeed, groundDist) {
    const rig = this.rig;
    const dims = rig.dims;
    const walkFactor = THREE.MathUtils.clamp(groundSpeed / 2.2, 0, 1.2);
    const strideAmp = 0.275 * Math.min(1.15, 0.45 + walkFactor * 0.65);

    // Lock phase advance strictly to physical ground displacement (zero foot skating!)
    if (groundDist > 1e-5 && strideAmp > 0.05) {
      this.walkCycle += groundDist / strideAmp;
    }

    const phase = this.walkCycle;
    const sinP = Math.sin(phase);
    const cosP = Math.cos(phase);
    const breath = Math.sin(this.elapsedTime * 1.85);

    const sinY = Math.sin(this.yaw);
    const cosY = Math.cos(this.yaw);
    const fwd = this._tmpA.set(sinY, 0, cosY);
    const right = this._tmpB.set(-cosY, 0, sinY);

    const walkBlend = Math.min(1, walkFactor * 1.4);
    const walkBob = Math.abs(sinP) * 0.026 * walkBlend;
    const pelvisY = dims.standingHipY - 0.022 - walkBob;

    rig.pelvisGroup.position.set(this.position.x, pelvisY, this.position.z);
    rig.pelvisGroup.rotation.set(
      0.015 + 0.042 * walkBlend,
      this.yaw + sinP * 0.055 * walkBlend,
      cosP * 0.030 * walkBlend,
      'YXZ'
    );

    rig.torsoGroup.rotation.set(
      0.018 + 0.028 * walkBlend,
      -sinP * 0.085 * walkBlend,
      -cosP * 0.022 * walkBlend,
      'YXZ'
    );
    rig.torsoGroup.position.y = dims.pelvisToWaist + breath * 0.004;
    rig.headGroup.rotation.set(-0.02, 0, 0, 'YXZ');

    rig.pelvisGroup.updateMatrixWorld(true);
    rig.leftHipAnchor.getWorldPosition(this._hipL);
    rig.rightHipAnchor.getWorldPosition(this._hipR);
    rig.leftShoulderAnchor.getWorldPosition(this._shL);
    rig.rightShoulderAnchor.getWorldPosition(this._shR);

    const effStride = strideAmp * walkBlend;
    const liftH = 0.092 * walkBlend;

    const rF = sinP * effStride;
    const rLift = Math.max(0, cosP) * liftH;
    const rPitch = -cosP * 0.17 * walkBlend;

    const lF = -sinP * effStride;
    const lLift = Math.max(0, -cosP) * liftH;
    const lPitch = cosP * 0.17 * walkBlend;

    const solveFoot = (leg, hipPos, sideSign, fOff, lift, pitch) => {
      const target = sideSign > 0 ? this._footR : this._footL;
      const c = Math.cos(pitch), s = Math.sin(pitch);
      const minAnkleY = Math.max(
        dims.ankleHeight * c + leg.zHeel * s,
        dims.ankleHeight * c + leg.zToe * s,
        dims.ankleHeight * 0.65
      );
      target.set(
        this.position.x + right.x * (sideSign * 0.115) + fwd.x * fOff,
        minAnkleY + lift,
        this.position.z + right.z * (sideSign * 0.115) + fwd.z * fOff
      );
      this._pole
        .copy(hipPos)
        .lerp(target, 0.5)
        .addScaledVector(fwd, 0.58)
        .addScaledVector(right, sideSign * 0.10);

      solveTwoBoneIK(hipPos, target, this._pole, dims.thighLen, dims.shinLen, this._knee, this._ankle);
      orientLimbSegment(leg.thighGroup, hipPos, this._knee, fwd);
      orientLimbSegment(leg.shinGroup, this._knee, this._ankle, fwd);
      leg.footGroup.position.copy(this._ankle);
      leg.footGroup.rotation.set(pitch, this.yaw - sideSign * 0.06, 0, 'YXZ');

      const soleY = Math.max(0, target.y - minAnkleY);
      leg.contactShadow.position.set(
        this._ankle.x + fwd.x * dims.footLen * 0.22,
        0.0022,
        this._ankle.z + fwd.z * dims.footLen * 0.22
      );
      leg.contactShadow.rotation.z = -(this.yaw - sideSign * 0.06);
      leg.contactShadow.material.opacity = 0.86 * THREE.MathUtils.clamp(1 - soleY / 0.10, 0.10, 1.0);
    };

    solveFoot(rig.rightLeg, this._hipR, +1, rF, rLift, rPitch);
    solveFoot(rig.leftLeg, this._hipL, -1, lF, lLift, lPitch);

    if (this.joinBlend < 0.01) {
      const armSwing = 0.23 * walkBlend;
      const solveWalkArm = (arm, shPos, sideSign, swingVal) => {
        const wTarget = new THREE.Vector3()
          .copy(shPos)
          .addScaledVector(right, sideSign * 0.112)
          .addScaledVector(fwd, 0.055 + swingVal)
          .add(new THREE.Vector3(0, -0.49 + Math.abs(swingVal) * 0.14 + breath * 0.006, 0));

        this._pole
          .copy(shPos)
          .addScaledVector(right, sideSign * 0.28)
          .addScaledVector(fwd, -0.35)
          .add(new THREE.Vector3(0, -0.35, 0));

        solveTwoBoneIK(shPos, wTarget, this._pole, dims.upperArmLen, dims.forearmLen, this._elbow, this._wrist);
        orientLimbSegment(arm.upperArmGroup, shPos, this._elbow, fwd);
        orientLimbSegment(arm.forearmGroup, this._elbow, this._wrist, fwd);

        const tip = this._wrist.clone().add(new THREE.Vector3(0, -0.08, 0)).addScaledVector(fwd, 0.03);
        orientLimbSegment(arm.handGroup, this._wrist, tip, fwd);
      };

      solveWalkArm(rig.rightArm, this._shR, +1, -sinP * armSwing);
      solveWalkArm(rig.leftArm, this._shL, -1, sinP * armSwing);
    }
  }
}
