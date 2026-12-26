import * as THREE from 'three';
import { solveTwoBoneIK, orientLimbSegment } from './ikSolver.js';

function smooth01(t) {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

/**
 * Authentic Athletic 8-Beat Anatolian Halay Footwork Cycle:
 * - Visible 7.5-10.0 cm foot lift off the parquet floor on every step (ZERO static shuffling!)
 * - Clear right step -> left draw & stamp -> right diagonal forward step -> left forward touch
 *   -> decisive left/back pull -> right close -> settle, with lively hip weight transfer & yaylanma!
 */
function sampleHalayFootCycle(beat8, stepIntensity) {
  const b = ((beat8 % 8) + 8) % 8;
  const seg = Math.floor(b);
  const frac = b - seg;
  const e = smooth01(frac);
  // Crisp bell-curve lift peaking cleanly off the floor (sin^0.85 stays elevated through mid-stride!)
  const arcLift = Math.pow(Math.sin(frac * Math.PI), 0.85);

  let rR = 0.11, rF = 0.0, rLift = 0.0, rPitch = 0.0;
  let lR = -0.11, lF = 0.0, lLift = 0.0, lPitch = 0.0;
  let weightOnRight = 0.5;

  switch (seg) {
    case 0: // Beat 0->1: Sağa belirgin adım (lift 9.5cm, decisive lateral step right!)
      lR = -0.11; lF = 0.0;
      rR = lerp(0.11, 0.42, e);
      rF = lerp(0.0, 0.025, e);
      rLift = arcLift * 0.095;
      rPitch = Math.sin(frac * Math.PI * 2) * 0.18;
      weightOnRight = lerp(0.15, 0.85, e);
      break;

    case 1: // Beat 1->2: Sol ayağı yana çekip yere vurma (lift 8.5cm, crisp stamp beside right!)
      rR = 0.42; rF = 0.025;
      lR = lerp(-0.11, 0.17, e);
      lF = lerp(0.0, 0.025, e);
      lLift = arcLift * 0.085;
      lPitch = Math.sin(frac * Math.PI * 2) * 0.15;
      weightOnRight = lerp(0.86, 0.22, e);
      break;

    case 2: // Beat 2->3: Sağ ayak öne-çapraza adım (lift 10.0cm, strong forward-diagonal step!)
      lR = 0.17; lF = 0.025;
      rR = lerp(0.42, 0.50, e);
      rF = lerp(0.025, 0.27, e);
      rLift = arcLift * 0.100;
      rPitch = Math.sin(frac * Math.PI * 2) * 0.18;
      weightOnRight = lerp(0.20, 0.88, e);
      break;

    case 3: // Beat 3->4: Sol ayak öne çapraz dokunuş (lift 9.0cm then crisp toe-tap + omuz kırıp titretme!)
      rR = 0.50; rF = 0.27;
      lR = lerp(0.17, 0.27, e);
      lF = lerp(0.025, 0.34, e);
      lLift = Math.pow(Math.sin(Math.min(1, frac * 1.10) * Math.PI), 0.85) * 0.090;
      lPitch = lerp(0.05, 0.28, Math.sin(frac * Math.PI * 0.78));
      weightOnRight = lerp(0.88, 0.78, e);
      break;

    case 4: // Beat 4->5: Geri-sola güçlü çekiş adımı (lift 9.5cm back-left!)
      rR = 0.50; rF = 0.27;
      lR = lerp(0.27, -0.04, e);
      lF = lerp(0.34, 0.05, e);
      lLift = arcLift * 0.095;
      lPitch = lerp(0.28, 0.0, e) + Math.sin(frac * Math.PI * 2) * 0.14;
      weightOnRight = lerp(0.78, 0.18, e);
      break;

    case 5: // Beat 5->6: Sağ ayak geri çekiş + çift yaylanma (lift 8.5cm!)
      lR = -0.04; lF = 0.05;
      rR = lerp(0.50, 0.22, e);
      rF = lerp(0.27, 0.05, e);
      rLift = arcLift * 0.085;
      rPitch = Math.sin(frac * Math.PI * 2) * 0.15;
      weightOnRight = lerp(0.16, 0.84, e);
      break;

    case 6: // Beat 6->7: Sol kapanış (lift 7.8cm back to home!)
      rR = 0.22; rF = 0.05;
      lR = lerp(-0.04, -0.11, e);
      lF = lerp(0.05, 0.0, e);
      lLift = arcLift * 0.078;
      lPitch = Math.sin(frac * Math.PI * 2) * 0.14;
      weightOnRight = lerp(0.85, 0.20, e);
      break;

    case 7: // Beat 7->8: Sağ ayak ritmik basış & yeni tur hazırlığı (lift 8.5cm!)
    default:
      lR = -0.11; lF = 0.0;
      rR = lerp(0.22, 0.11, e);
      rF = lerp(0.05, 0.0, e);
      rLift = arcLift * 0.085;
      rPitch = Math.sin(frac * Math.PI) * 0.18;
      weightOnRight = lerp(0.20, 0.48, e);
      break;
  }

  const a = smooth01(stepIntensity);
  return {
    rR: lerp(0.11, rR, a),
    rF: lerp(0.0, rF, a),
    rLift: rLift * a,
    rPitch: rPitch * a,
    lR: lerp(-0.11, lR, a),
    lF: lerp(0.0, lF, a),
    lLift: lLift * a,
    lPitch: lPitch * a,
    weightOnRight: lerp(0.5, weightOnRight, a),
  };
}

/**
 * Authentic Close Shoulder-to-Shoulder 5+1 Halay Choreography Controller:
 *  - Stage 0 ('idle'):    Calm natural standing hand-in-hand
 *  - Stage 1 ('storm'):   Calm tense anticipation (0-10s thunder intro — NO dancing!)
 *  - Stage 2 ('buildup'): Hands raise to chest-rib Halay height, shoulders rhythmically prep (~10-15s)
 *  - Stage 3 ('halay'):   Explosive full Halay — 8-10cm lifting footsteps, 85-105° bent elbows well
 *                         above waist/thighs, fluid bent-elbow head-height Halay Başı mendil twirl!
 */
export class HalayChoreography {
  constructor(dancers) {
    this.dancers = dancers;
    this.bpm = 112;
    this.beatTime = 0;
    this.elapsedTime = 0;

    this.isActive = false;
    this.prepBlend = 0;       // 0 = idle/storm, 1 = buildup & full Halay raised-arms readiness
    this.activityBlend = 0;   // Overall activity [0..1]
    this.stepIntensity = 0;   // Full footwork step intensity (0 during idle/storm/buildup -> 1 on Halay drop!)

    const arcRadius = 6.8;
    const arcSpacing = 0.58;
    const centerZ = -1.75;

    this.homeSlots = Array.from({ length: 6 }, (_, i) => {
      const offsetIdx = i - 2.3;
      const arcAngle = (offsetIdx * arcSpacing) / arcRadius;
      const x = Math.sin(arcAngle) * arcRadius;
      const z = centerZ + (arcRadius - Math.cos(arcAngle) * arcRadius);
      const baseYaw = -arcAngle;

      const forward = new THREE.Vector3(Math.sin(baseYaw), 0, Math.cos(baseYaw)).normalize();
      const right = new THREE.Vector3(-Math.cos(baseYaw), 0, Math.sin(baseYaw)).normalize();
      return { baseX: x, baseZ: z, baseYaw, forward, right };
    });

    this._shoulderL = Array.from({ length: 6 }, () => new THREE.Vector3());
    this._shoulderR = Array.from({ length: 6 }, () => new THREE.Vector3());
    this._hipL = new THREE.Vector3();
    this._hipR = new THREE.Vector3();
    this._footTargetL = new THREE.Vector3();
    this._footTargetR = new THREE.Vector3();
    this._kneePos = new THREE.Vector3();
    this._anklePos = new THREE.Vector3();
    this._polePos = new THREE.Vector3();
    this._elbowPos = new THREE.Vector3();
    this._wristPos = new THREE.Vector3();
    this._claspPoint = new THREE.Vector3();
    this._wristTargetA = new THREE.Vector3();
    this._wristTargetB = new THREE.Vector3();
    this._handDir = new THREE.Vector3();
    this._handUp = new THREE.Vector3();
    this._tmpA = new THREE.Vector3();
    this._tmpB = new THREE.Vector3();
    this._tmpC = new THREE.Vector3();
    this._handMat = new THREE.Matrix4();

    this.metrics = {
      maxClaspError: 0,
      minFootSoleY: 0,
      maxFootLiftCm: 0,
      leaderTorsoCenter: new THREE.Vector3(),
      playerClaspError: 0,
    };
  }

  setActive(active) {
    this.isActive = Boolean(active);
  }

  setBPM(bpm) {
    this.bpm = THREE.MathUtils.clamp(bpm, 65, 160);
  }

  getBeatPhase() {
    return this.beatTime;
  }

  getPlayerSlotTarget() {
    const slot = this.homeSlots[5];
    const beatsPerSec = this.bpm / 60;
    const localBeat = this.beatTime - 0.044 * beatsPerSec;
    const beat8 = ((localBeat % 8) + 8) % 8;
    const step = sampleHalayFootCycle(beat8, this.stepIntensity);
    const comR = lerp(step.lR, step.rR, 0.30 + step.weightOnRight * 0.40);
    const comF = lerp(step.lF, step.rF, 0.5) - 0.012;

    return {
      x: slot.baseX + slot.right.x * comR + slot.forward.x * comF,
      z: slot.baseZ + slot.right.z * comR + slot.forward.z * comF,
      yaw: slot.baseYaw,
      forward: slot.forward,
      right: slot.right,
    };
  }

  getNpcColliders() {
    return this.dancers.map((d) => ({
      x: d.pelvisGroup.position.x,
      z: d.pelvisGroup.position.z,
      radius: 0.34,
    }));
  }

  _computeGroundedAnkleY(ankleH, zHeel, zToe, pitch) {
    const c = Math.cos(pitch);
    const s = Math.sin(pitch);
    const needHeel = ankleH * c + zHeel * s;
    const needToe = ankleH * c + zToe * s;
    return Math.max(needHeel, needToe, ankleH * 0.55);
  }

  update(dt, audioMetrics = null, playerInfo = null) {
    const safeDt = Math.min(Math.max(dt, 0), 0.05);
    this.elapsedTime += safeDt;

    // 3-Stage Blending: Idle/Storm -> Buildup (hands up + shoulder prep) -> Full Explosive Halay!
    let targetPrep = 0;
    let targetAct = 0;
    let targetSteps = 0;

    if (this.isActive) {
      if (audioMetrics && typeof audioMetrics.danceIntensity === 'number') {
        targetPrep = audioMetrics.prepBlend !== undefined ? audioMetrics.prepBlend : audioMetrics.danceIntensity;
        targetAct = audioMetrics.danceIntensity;
        targetSteps = smooth01((targetAct - 0.25) / 0.65);
      } else {
        targetPrep = 1.0;
        targetAct = 1.0;
        targetSteps = 1.0;
      }
    }

    this.prepBlend += (targetPrep - this.prepBlend) * (1 - Math.exp(-safeDt * 2.6));
    this.activityBlend += (targetAct - this.activityBlend) * (1 - Math.exp(-safeDt * (targetAct > this.activityBlend ? 3.2 : 1.9)));
    this.stepIntensity += (targetSteps - this.stepIntensity) * (1 - Math.exp(-safeDt * (targetSteps > this.stepIntensity ? 3.0 : 1.9)));

    if (!this.isActive && this.prepBlend < 0.002) this.prepBlend = 0;
    if (!this.isActive && this.activityBlend < 0.002) this.activityBlend = 0;
    if (!this.isActive && this.stepIntensity < 0.002) this.stepIntensity = 0;

    const bass = audioMetrics ? audioMetrics.bass : 0;
    const midHigh = audioMetrics ? audioMetrics.midHigh : 0;
    const energy = audioMetrics ? audioMetrics.energy : 0;
    const bassPulse = audioMetrics ? audioMetrics.bassPulse : 0;

    const reactiveTempoMult = this.stepIntensity > 0.3 ? 0.96 + energy * 0.12 : 1.0;
    if (this.prepBlend > 0.01 || this.activityBlend > 0.01) {
      const speedFactor = this.stepIntensity > 0.2 ? (0.45 + 0.55 * this.stepIntensity) : 0.65 * this.prepBlend;
      this.beatTime += safeDt * ((this.bpm * reactiveTempoMult) / 60) * speedFactor;
    }

    const beatsPerSec = this.bpm / 60;
    const prep = this.prepBlend;
    const act = this.activityBlend;
    const stepAmt = this.stepIntensity;
    const dancerStates = [];

    const playerJoinBlend = playerInfo && playerInfo.rig ? THREE.MathUtils.clamp(playerInfo.joinBlend, 0, 1) : 0;
    const activeDancers = playerJoinBlend > 0.001 ? [...this.dancers, playerInfo.rig] : this.dancers;

    let minSoleYThisFrame = Infinity;
    let maxLiftThisFrame = 0;

    // =========================================================================
    // PASS 1: Athletic Halay Footwork, Weight Transfer, Yaylanma & Leg IK
    // =========================================================================
    for (let i = 0; i < activeDancers.length; i++) {
      const d = activeDancers[i];
      const p = d.profile;
      const dims = d.dims;
      const slot = this.homeSlots[i];
      const isPlayer = i === 5;

      const phaseLag = p.phaseLagSec !== undefined ? p.phaseLagSec : 0.042;
      const bounceScale = p.bounceScale !== undefined ? p.bounceScale : 1.0;
      const shimmyScale = p.shimmyScale !== undefined ? p.shimmyScale : 1.0;
      const breathFreq = p.breathFreq !== undefined ? p.breathFreq : 0.30;
      const headYawBase = p.headYawBase !== undefined ? p.headYawBase : -0.10;
      const headPitchBase = p.headPitchBase !== undefined ? p.headPitchBase : 0.0;

      const localBeat = this.beatTime - phaseLag * beatsPerSec;
      const beat8 = ((localBeat % 8) + 8) % 8;
      const step = sampleHalayFootCycle(beat8, stepAmt);

      // Stage-specific body sway:
      //  - Idle/Storm: very subtle breathing & calm tension sway
      //  - Buildup:    lively rhythmic knee/shoulder prep bounce in place
      //  - Full Halay: energetic athletic yaylanma + strong bass-reactive bounce!
      const calmSway = Math.sin(this.elapsedTime * 0.85 + i * 1.3) * (this.isActive ? 0.015 : 0.009) * (1 - stepAmt);
      const buildupBounce = Math.pow(Math.cos(localBeat * Math.PI), 2) * 0.022 * prep * (1 - stepAmt);

      const primaryBounce = Math.pow(Math.cos(localBeat * Math.PI), 2);
      const halfBounce = Math.pow(Math.cos((localBeat - 0.5) * Math.PI), 4) * 0.42;
      const musicBounceBoost = 1.0 + bass * 0.30 + bassPulse * 0.24;
      const bounceDepth =
        0.020 +
        buildupBounce +
        (primaryBounce * 0.052 + halfBounce * 0.024) * bounceScale * musicBounceBoost * stepAmt;

      const rFootX = slot.baseX + slot.right.x * step.rR + slot.forward.x * step.rF;
      const rFootZ = slot.baseZ + slot.right.z * step.rR + slot.forward.z * step.rF;
      const lFootX = slot.baseX + slot.right.x * step.lR + slot.forward.x * step.lF;
      const lFootZ = slot.baseZ + slot.right.z * step.lR + slot.forward.z * step.lF;

      const rMinAnkleY = this._computeGroundedAnkleY(dims.ankleHeight, d.rightLeg.zHeel, d.rightLeg.zToe, step.rPitch);
      const lMinAnkleY = this._computeGroundedAnkleY(dims.ankleHeight, d.leftLeg.zHeel, d.leftLeg.zToe, step.lPitch);

      const rAnkleY = rMinAnkleY + Math.max(0, step.rLift);
      const lAnkleY = lMinAnkleY + Math.max(0, step.lLift);

      const rSoleY = rAnkleY - rMinAnkleY;
      const lSoleY = lAnkleY - lMinAnkleY;
      minSoleYThisFrame = Math.min(minSoleYThisFrame, rSoleY, lSoleY);
      maxLiftThisFrame = Math.max(maxLiftThisFrame, rSoleY, lSoleY);

      this._footTargetR.set(rFootX, rAnkleY, rFootZ);
      this._footTargetL.set(lFootX, lAnkleY, lFootZ);

      // Pronounced pelvic lateral weight shift onto stance leg!
      const comR = lerp(step.lR, step.rR, 0.22 + step.weightOnRight * 0.56) + calmSway;
      const comF = lerp(step.lF, step.rF, 0.5) - 0.012;
      const pelvisX = slot.baseX + slot.right.x * comR + slot.forward.x * comF;
      const pelvisZ = slot.baseZ + slot.right.z * comR + slot.forward.z * comF;
      const pelvisY = dims.standingHipY - bounceDepth;

      const pelvisYaw = slot.baseYaw + Math.sin((beat8 / 8) * Math.PI * 2) * 0.075 * stepAmt;
      const pelvisRoll = (step.weightOnRight - 0.5) * 0.088 * stepAmt + calmSway * 0.5;
      const pelvisPitch = 0.016 + (0.026 + primaryBounce * 0.036) * stepAmt;

      if (isPlayer && playerJoinBlend < 0.999) {
        d.pelvisGroup.position.lerp(this._tmpC.set(pelvisX, pelvisY, pelvisZ), playerJoinBlend);
        d.pelvisGroup.rotation.y = lerp(d.pelvisGroup.rotation.y, pelvisYaw, playerJoinBlend);
        d.pelvisGroup.rotation.x = lerp(d.pelvisGroup.rotation.x, pelvisPitch, playerJoinBlend);
        d.pelvisGroup.rotation.z = lerp(d.pelvisGroup.rotation.z, pelvisRoll, playerJoinBlend);
      } else {
        d.pelvisGroup.position.set(pelvisX, pelvisY, pelvisZ);
        d.pelvisGroup.rotation.set(pelvisPitch, pelvisYaw, pelvisRoll, 'YXZ');
      }

      // Expressive Anatolian shoulder breaking & shimmy ("omuz kırıp titretme")
      const breath = Math.sin(this.elapsedTime * Math.PI * 2 * breathFreq + i * 1.1);
      const shimmyEnvelope =
        Math.exp(-Math.pow((beat8 - 3.6) / 0.85, 2)) +
        Math.exp(-Math.pow((beat8 - 7.5) / 0.75, 2)) * 0.75 +
        0.34;
      const musicShimmyBoost = 1.0 + midHigh * 0.42 + bassPulse * 0.25;
      const activeShimmyAmt = Math.max(prep * 0.35, stepAmt);
      const shimmy = Math.sin(localBeat * Math.PI * 4) * 0.048 * shimmyEnvelope * shimmyScale * musicShimmyBoost * activeShimmyAmt;

      const leanCycle = Math.sin((beat8 / 8) * Math.PI * 2 - 0.55) * 0.072 * stepAmt;
      const torsoLeanFwd = 0.018 + leanCycle + primaryBounce * 0.032 * stepAmt;
      const torsoTwist = (Math.sin(localBeat * Math.PI * 2) * 0.045 + shimmy * 1.15) * activeShimmyAmt;
      const torsoSideLean =
        (0.5 - step.weightOnRight) * 0.068 * stepAmt +
        Math.sin(localBeat * Math.PI * 4) * 0.026 * shimmyEnvelope * activeShimmyAmt;

      d.torsoGroup.rotation.set(torsoLeanFwd, torsoTwist, torsoSideLean, 'YXZ');
      d.torsoGroup.position.y = dims.pelvisToWaist + breath * 0.004 + Math.abs(shimmy) * 0.16;
      d.torsoGroup.scale.set(1 + breath * 0.007, 1, 1 + breath * 0.012);

      const idleGlance = Math.sin(this.elapsedTime * 0.52 + i * 1.9) * 0.08 * (1 - stepAmt);
      const headNod = primaryBounce * 0.046 * activeShimmyAmt + Math.sin(this.elapsedTime * 1.2 + i * 1.7) * 0.016;
      const headLookYaw = headYawBase + idleGlance + Math.sin((beat8 / 8) * Math.PI * 2 + i * 0.55) * 0.09 * activeShimmyAmt;
      const headTilt = Math.sin(localBeat * Math.PI + i * 0.9) * 0.035 * activeShimmyAmt + Math.sin(this.elapsedTime * 0.7 + i) * 0.014 * (1 - activeShimmyAmt);
      d.headGroup.rotation.set(headPitchBase - torsoLeanFwd * 0.65 + headNod, headLookYaw - torsoTwist * 0.55, headTilt, 'YXZ');

      d.pelvisGroup.updateMatrixWorld(true);
      d.leftShoulderAnchor.getWorldPosition(this._shoulderL[i]);
      d.rightShoulderAnchor.getWorldPosition(this._shoulderR[i]);

      if (i === 0) {
        d.torsoGroup.getWorldPosition(this.metrics.leaderTorsoCenter);
      }

      if (!isPlayer || playerJoinBlend > 0.85) {
        d.leftHipAnchor.getWorldPosition(this._hipL);
        d.rightHipAnchor.getWorldPosition(this._hipR);

        const sinY = Math.sin(pelvisYaw);
        const cosY = Math.cos(pelvisYaw);
        const liveFwd = this._tmpA.set(sinY, 0, cosY);
        const liveRight = this._tmpB.set(-cosY, 0, sinY);

        // Right Leg IK
        this._polePos
          .copy(this._hipR)
          .lerp(this._footTargetR, 0.5)
          .addScaledVector(liveFwd, 0.60)
          .addScaledVector(liveRight, 0.12);
        solveTwoBoneIK(this._hipR, this._footTargetR, this._polePos, dims.thighLen, dims.shinLen, this._kneePos, this._anklePos);
        orientLimbSegment(d.rightLeg.thighGroup, this._hipR, this._kneePos, liveFwd);
        orientLimbSegment(d.rightLeg.shinGroup, this._kneePos, this._anklePos, liveFwd);
        d.rightLeg.footGroup.position.copy(this._anklePos);
        d.rightLeg.footGroup.rotation.set(step.rPitch, pelvisYaw - 0.08, 0, 'YXZ');

        const rShadowAlpha = THREE.MathUtils.clamp(1 - rSoleY / 0.11, 0.10, 1.0);
        d.rightLeg.contactShadow.position.set(
          this._anklePos.x + liveFwd.x * (dims.footLen * 0.22),
          0.0022,
          this._anklePos.z + liveFwd.z * (dims.footLen * 0.22)
        );
        d.rightLeg.contactShadow.rotation.z = -(pelvisYaw - 0.08);
        d.rightLeg.contactShadow.scale.setScalar(0.96 + rSoleY * 2.0);
        d.rightLeg.contactShadow.material.opacity = 0.86 * rShadowAlpha;

        // Left Leg IK
        this._polePos
          .copy(this._hipL)
          .lerp(this._footTargetL, 0.5)
          .addScaledVector(liveFwd, 0.60)
          .addScaledVector(liveRight, -0.12);
        solveTwoBoneIK(this._hipL, this._footTargetL, this._polePos, dims.thighLen, dims.shinLen, this._kneePos, this._anklePos);
        orientLimbSegment(d.leftLeg.thighGroup, this._hipL, this._kneePos, liveFwd);
        orientLimbSegment(d.leftLeg.shinGroup, this._kneePos, this._anklePos, liveFwd);
        d.leftLeg.footGroup.position.copy(this._anklePos);
        d.leftLeg.footGroup.rotation.set(step.lPitch, pelvisYaw + 0.08, 0, 'YXZ');

        const lShadowAlpha = THREE.MathUtils.clamp(1 - lSoleY / 0.11, 0.10, 1.0);
        d.leftLeg.contactShadow.position.set(
          this._anklePos.x + liveFwd.x * (dims.footLen * 0.22),
          0.0022,
          this._anklePos.z + liveFwd.z * (dims.footLen * 0.22)
        );
        d.leftLeg.contactShadow.rotation.z = -(pelvisYaw + 0.08);
        d.leftLeg.contactShadow.scale.setScalar(0.96 + lSoleY * 2.0);
        d.leftLeg.contactShadow.material.opacity = 0.86 * lShadowAlpha;
      }

      const sinY = Math.sin(pelvisYaw);
      const cosY = Math.cos(pelvisYaw);
      dancerStates.push({
        localBeat,
        beat8,
        pelvisYaw,
        fwd: new THREE.Vector3(sinY, 0, cosY),
        right: new THREE.Vector3(-cosY, 0, sinY),
        primaryBounce,
      });
    }

    this.metrics.minFootSoleY = minSoleYThisFrame;
    this.metrics.maxFootLiftCm = Number((maxLiftThisFrame * 100).toFixed(2));

    // =========================================================================
    // PASS 2: Raised 85-105° Bent-Elbow Chest-Rib Hand Clasps (NEVER near thighs!)
    // =========================================================================
    let maxClaspError = 0;

    for (let i = 0; i < 4; i++) {
      const err = this._solveHandClaspPair(
        this.dancers[i],
        this.dancers[i + 1],
        dancerStates[i],
        dancerStates[i + 1],
        this._shoulderL[i],
        this._shoulderR[i + 1],
        prep,
        stepAmt,
        1.0
      );
      maxClaspError = Math.max(maxClaspError, err);
    }

    if (playerJoinBlend > 0.001 && activeDancers.length === 6) {
      const playerErr = this._solveHandClaspPair(
        this.dancers[4],
        activeDancers[5],
        dancerStates[4],
        dancerStates[5],
        this._shoulderL[4],
        this._shoulderR[5],
        prep,
        stepAmt,
        playerJoinBlend
      );
      this.metrics.playerClaspError = playerErr;
      if (playerJoinBlend > 0.95) maxClaspError = Math.max(maxClaspError, playerErr);
      this._updateFreeTailArm(activeDancers[5], dancerStates[5], this._shoulderL[5], prep, stepAmt);
    } else {
      this.metrics.playerClaspError = 0;
      this._updateFreeTailArm(this.dancers[4], dancerStates[4], this._shoulderL[4], prep, stepAmt);
    }

    this.metrics.maxClaspError = maxClaspError;

    // =========================================================================
    // PASS 3: Fluid Bent-Elbow (~95-105°) Elevated Head-Height Halay Başı Mendil Arm
    // =========================================================================
    this._updateHalayBasiMendilArm(this.dancers[0], dancerStates[0], this._shoulderR[0], prep, stepAmt, bass);
  }

  _solveHandClaspPair(dA, dB, sA, sB, shA, shB, prep, stepAmt, pairBlend) {
    const pairFwd = this._tmpA.copy(sA.fwd).add(sB.fwd).normalize();
    const pairAtoB = this._tmpB.subVectors(shB, shA);
    const shoulderGap = pairAtoB.length();
    if (shoulderGap > 1e-4) pairAtoB.divideScalar(shoulderGap);
    else pairAtoB.set(1, 0, 0);

    const sharedBeat = (sA.localBeat + sB.localBeat) * 0.5;
    const sharedBeat8 = ((sharedBeat % 8) + 8) % 8;

    // Authentic Anatolian Halay forearm height:
    //  - Even in Idle/Storm: elbows naturally bent (~110°), hands above waist (baseDrop 0.28m, CLEAR of thighs!)
    //  - In Buildup:         hands raise to lower-chest height (baseDrop 0.22m, elbows ~95°!)
    //  - In Full Halay:      hands bounce dynamically at solar-plexus / mid-chest (baseDrop 0.19m, elbows ~85-100°!)
    const swingAmt = Math.max(prep * 0.32, stepAmt);
    const swingForward = (Math.sin(sharedBeat * Math.PI) * 0.065 + Math.sin((sharedBeat8 / 8) * Math.PI * 2) * 0.042) * swingAmt;
    const swingLift = (Math.cos(sharedBeat * Math.PI * 2) * 0.042 + Math.sin((sharedBeat8 / 8) * Math.PI * 2) * 0.048) * swingAmt;

    const baseDrop = lerp(lerp(0.31, 0.26, prep), 0.24, stepAmt);
    const baseFwd = lerp(lerp(0.31, 0.36, prep), 0.39, stepAmt);

    this._claspPoint
      .copy(shA)
      .lerp(shB, 0.5)
      .addScaledVector(pairFwd, baseFwd + swingForward);
    this._claspPoint.y -= baseDrop - swingLift;

    // Safety reach clamp
    const maxReachA = (dA.dims.upperArmLen + dA.dims.forearmLen) * 0.97;
    const maxReachB = (dB.dims.upperArmLen + dB.dims.forearmLen) * 0.97;
    const midSh = this._tmpC.copy(shA).lerp(shB, 0.5);
    const clampedDist = Math.min(maxReachA, maxReachB) - shoulderGap * 0.42;
    const offFromMid = this._claspPoint.clone().sub(midSh);
    if (offFromMid.length() > clampedDist && clampedDist > 0.1) {
      offFromMid.setLength(clampedDist);
      this._claspPoint.copy(midSh).add(offFromMid);
    }

    const handLenA = dA.dims.handPivotToClasp;
    const handLenB = dB.dims.handPivotToClasp;

    // Forearms angle gently forward & slightly upward -> straight, natural un-kinked wrists!
    const handUpSlope = lerp(0.05, 0.28, Math.max(prep * 0.6, stepAmt));
    const dirHandA = new THREE.Vector3()
      .copy(pairFwd).multiplyScalar(0.92)
      .addScaledVector(pairAtoB, 0.18)
      .add(new THREE.Vector3(0, handUpSlope, 0))
      .normalize();
    const dirHandB = new THREE.Vector3()
      .copy(pairFwd).multiplyScalar(0.92)
      .addScaledVector(pairAtoB, -0.18)
      .add(new THREE.Vector3(0, handUpSlope, 0))
      .normalize();

    this._wristTargetA
      .copy(this._claspPoint)
      .addScaledVector(pairAtoB, 0.010)
      .addScaledVector(dirHandA, -handLenA);

    this._wristTargetB
      .copy(this._claspPoint)
      .addScaledVector(pairAtoB, -0.010)
      .addScaledVector(dirHandB, -handLenB);

    if (pairBlend < 0.999) {
      const relaxedA = shA.clone().addScaledVector(sA.fwd, 0.16).addScaledVector(pairAtoB, 0.08).add(new THREE.Vector3(0, -0.34, 0));
      const relaxedB = shB.clone().addScaledVector(sB.fwd, 0.16).addScaledVector(pairAtoB, -0.08).add(new THREE.Vector3(0, -0.34, 0));
      this._wristTargetA.lerpVectors(relaxedA, this._wristTargetA, pairBlend);
      this._wristTargetB.lerpVectors(relaxedB, this._wristTargetB, pairBlend);
    }

    // Elbow pole cleanly DOWN and BACK close to lower ribs -> exact 85-105° natural bent Halay elbow!
    this._polePos
      .copy(shA)
      .addScaledVector(sA.fwd, -0.22)
      .addScaledVector(pairAtoB, -0.04)
      .add(new THREE.Vector3(0, -0.68, 0));
    solveTwoBoneIK(shA, this._wristTargetA, this._polePos, dA.dims.upperArmLen, dA.dims.forearmLen, this._elbowPos, this._wristPos);
    orientLimbSegment(dA.leftArm.upperArmGroup, shA, this._elbowPos, sA.fwd);
    orientLimbSegment(dA.leftArm.forearmGroup, this._elbowPos, this._wristPos, sA.fwd);
    this._orientClaspedHand(dA.leftArm.handGroup, this._wristPos, this._claspPoint, pairAtoB);

    this._polePos
      .copy(shB)
      .addScaledVector(sB.fwd, -0.22)
      .addScaledVector(pairAtoB, 0.04)
      .add(new THREE.Vector3(0, -0.68, 0));
    solveTwoBoneIK(shB, this._wristTargetB, this._polePos, dB.dims.upperArmLen, dB.dims.forearmLen, this._elbowPos, this._wristPos);
    orientLimbSegment(dB.rightArm.upperArmGroup, shB, this._elbowPos, sB.fwd);
    orientLimbSegment(dB.rightArm.forearmGroup, this._elbowPos, this._wristPos, sB.fwd);
    this._orientClaspedHand(dB.rightArm.handGroup, this._wristPos, this._claspPoint, pairAtoB);

    dA.leftArm.handGroup.updateMatrixWorld(true);
    dB.rightArm.handGroup.updateMatrixWorld(true);
    const anchorA = new THREE.Vector3();
    const anchorB = new THREE.Vector3();
    dA.leftArm.claspAnchor.getWorldPosition(anchorA);
    dB.rightArm.claspAnchor.getWorldPosition(anchorB);
    return anchorA.distanceTo(anchorB);
  }

  _orientClaspedHand(handGroup, wristPos, claspPos, pairAtoB) {
    handGroup.position.copy(wristPos);
    const yAxis = this._handDir.subVectors(wristPos, claspPos).normalize();
    const xDesired = this._handUp.copy(pairAtoB);
    xDesired.addScaledVector(yAxis, -xDesired.dot(yAxis));
    if (xDesired.lengthSq() < 1e-6) xDesired.set(1, 0, 0);
    else xDesired.normalize();

    const zAxis = new THREE.Vector3().crossVectors(xDesired, yAxis).normalize();
    const xAxis = new THREE.Vector3().crossVectors(yAxis, zAxis).normalize();
    this._handMat.makeBasis(xAxis, yAxis, zAxis);
    handGroup.quaternion.setFromRotationMatrix(this._handMat);
  }

  /**
   * Authentic Turkish Halay Başı Mendil Arm:
   * - NEVER straight sideways like a rod!
   * - Elbow stays organically bent (~95-105°) near shoulder-rib height while the forearm rises UPWARD
   *   so the right hand dances gracefully at HEAD / UPPER-SHOULDER HEIGHT in a circular figure-8 twirl!
   */
  _updateHalayBasiMendilArm(leader, state, shoulderR, prep, stepAmt, bass = 0) {
    const dims = leader.dims;
    const b = state.localBeat;

    // 1. Idle/Storm: naturally bent ~95° elbow, hand near lower rib holding mendil softly
    const idleX = 0.16;
    const idleY = -0.25 + Math.sin(this.elapsedTime * 1.4) * 0.01;
    const idleZ = 0.22;

    // 2. Buildup: raises forearm smoothly up to shoulder height poised for the drop!
    const readyX = 0.24 + Math.sin(b * Math.PI) * 0.03;
    const readyY = 0.09 + Math.cos(b * Math.PI * 2) * 0.025;
    const readyZ = 0.23;

    // 3. Full Halay: proud elevated head/ear-height circular & figure-8 wrist flourish (~95° bent elbow!)
    const twirlAmp = 1.0 + bass * 0.28;
    const playX = 0.25 + Math.cos(b * Math.PI) * 0.075 * twirlAmp;
    const playY = 0.21 + (Math.sin(b * Math.PI * 2) * 0.075 + Math.cos(b * Math.PI) * 0.03) * twirlAmp;
    const playZ = 0.22 + Math.sin(b * Math.PI - 0.6) * 0.075 * twirlAmp;

    const curX = lerp(lerp(idleX, readyX, prep), playX, stepAmt);
    const curY = lerp(lerp(idleY, readyY, prep), playY, stepAmt);
    const curZ = lerp(lerp(idleZ, readyZ, prep), playZ, stepAmt);

    const wristTarget = this._wristTargetA
      .copy(shoulderR)
      .addScaledVector(state.right, curX)
      .addScaledVector(state.fwd, curZ);
    wristTarget.y += curY;

    // Elbow pole pointing outward-right and clearly DOWNWARD -> keeps elbow naturally bent ~95-105°!
    this._polePos
      .copy(shoulderR)
      .addScaledVector(state.right, 0.34)
      .addScaledVector(state.fwd, -0.06)
      .add(new THREE.Vector3(0, -0.58, 0));

    solveTwoBoneIK(shoulderR, wristTarget, this._polePos, dims.upperArmLen, dims.forearmLen, this._elbowPos, this._wristPos);
    orientLimbSegment(leader.rightArm.upperArmGroup, shoulderR, this._elbowPos, state.fwd);
    orientLimbSegment(leader.rightArm.forearmGroup, this._elbowPos, this._wristPos, state.fwd);

    // Graceful circular wrist-flick whipping silky waves through the lacy mendil
    const forearmDir = this._tmpC.subVectors(this._wristPos, this._elbowPos).normalize();
    const flickRoll = Math.sin(b * Math.PI * 2) * 0.55 * stepAmt;
    const flickPitch = Math.cos(b * Math.PI * 2) * 0.42 * stepAmt;

    const handTip = this._tmpA
      .copy(this._wristPos)
      .addScaledVector(forearmDir, 0.085)
      .add(new THREE.Vector3(0, lerp(-0.02, 0.055 + Math.sin(b * Math.PI * 2) * 0.03, Math.max(prep * 0.5, stepAmt)), 0))
      .addScaledVector(state.right, Math.cos(b * Math.PI) * 0.03 * stepAmt);

    orientLimbSegment(leader.rightArm.handGroup, this._wristPos, handTip, state.fwd);
    leader.rightArm.handGroup.rotateY(flickRoll);
    leader.rightArm.handGroup.rotateZ(flickPitch * 0.55);
    leader.rightArm.handGroup.updateMatrixWorld(true);
  }

  _updateFreeTailArm(tailDancer, state, shoulderL, prep, stepAmt) {
    const dims = tailDancer.dims;
    const b = state.localBeat;
    const move = Math.max(prep * 0.35, stepAmt);

    // Raised bent-elbow free tail hand cleanly at lower-rib / waist height (well above thigh!)
    const outLeft = lerp(0.11, 0.14 + Math.sin(b * Math.PI) * 0.03, move);
    const fwdOff = lerp(0.20, 0.27 + Math.cos(b * Math.PI) * 0.04, move);
    const dropY = lerp(0.29, 0.21 - Math.cos(b * Math.PI * 2) * 0.03, move);

    const wristTarget = this._wristTargetB
      .copy(shoulderL)
      .addScaledVector(state.right, -outLeft)
      .addScaledVector(state.fwd, fwdOff);
    wristTarget.y -= dropY;

    this._polePos
      .copy(shoulderL)
      .addScaledVector(state.right, -0.26)
      .addScaledVector(state.fwd, -0.24)
      .add(new THREE.Vector3(0, -0.62, 0));

    solveTwoBoneIK(shoulderL, wristTarget, this._polePos, dims.upperArmLen, dims.forearmLen, this._elbowPos, this._wristPos);
    orientLimbSegment(tailDancer.leftArm.upperArmGroup, shoulderL, this._elbowPos, state.fwd);
    orientLimbSegment(tailDancer.leftArm.forearmGroup, this._elbowPos, this._wristPos, state.fwd);

    const handTip = this._tmpA.copy(this._wristPos).addScaledVector(state.fwd, 0.07).add(new THREE.Vector3(0, 0.015, 0));
    orientLimbSegment(tailDancer.leftArm.handGroup, this._wristPos, handTip, state.fwd);
    tailDancer.leftArm.handGroup.updateMatrixWorld(true);
  }
}
