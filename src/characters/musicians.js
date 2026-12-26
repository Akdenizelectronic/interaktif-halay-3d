import * as THREE from 'three';
import { buildDancerRig } from './dancerBuilder.js';
import { solveTwoBoneIK, orientLimbSegment } from '../animation/ikSolver.js';

const DAVULCU_PROFILE = {
  id: 'davulcu',
  name: 'Davulcu',
  role: 'musician',
  isPhotoFace: false,
  height: 1.81,
  shoulderWidth: 0.455,
  waistWidth: 0.326,
  hipWidth: 0.354,
  chestDepth: 0.248,
  skinColor: '#d2a280',
  hairColor: '#1f1814',
  eyeColor: '#332014',
  hairStyle: 'naturalWavy',
  headwear: 'none',
  facialHair: 'mustache',
  shirtColor: '#f0eadc',
  shirtStyle: 'linen',
  collarStyle: 'shirt',
  rolledSleeves: true,
  outerLayer: 'vest',
  outerColor: '#7a252a',
  outerStyle: 'wool',
  trouserColor: '#2d3036',
  trouserStyle: 'wool',
  beltColor: '#3a2216',
  buckleColor: '#cfa963',
  shoeColor: '#2a1a12',
  shoeStyle: 'leather',
};

const ZURNACI_PROFILE = {
  id: 'zurnaci',
  name: 'Zurnacı',
  role: 'musician',
  isPhotoFace: false,
  height: 1.75,
  shoulderWidth: 0.415,
  waistWidth: 0.300,
  hipWidth: 0.335,
  chestDepth: 0.230,
  skinColor: '#cf9b74',
  hairColor: '#241a13',
  eyeColor: '#362214',
  hairStyle: 'naturalSidePart',
  headwear: 'none',
  facialHair: 'mustache',
  shirtColor: '#ebe3d3',
  shirtStyle: 'poplin',
  collarStyle: 'shirt',
  rolledSleeves: false,
  outerLayer: 'vest',
  outerColor: '#2c3d52',
  outerStyle: 'wool',
  trouserColor: '#483b30',
  trouserStyle: 'twill',
  beltColor: '#4a2b1a',
  buckleColor: '#c4a464',
  shoeColor: '#3d2417',
  shoeStyle: 'leather',
};

function smooth01(t) {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

/**
 * Builds the Traditional Anatolian Asma Davul with non-clipping contoured leather shoulder strap
 * routing cleanly outside Davulcu's waistcoat over his left shoulder!
 */
function buildAsmaDavul(walnutTex, drumheadTex, torsoDims) {
  const davulGroup = new THREE.Group();
  davulGroup.name = 'AsmaDavul';

  const radius = 0.26;
  const width = 0.32;

  const woodMat = new THREE.MeshPhysicalMaterial({
    map: walnutTex.map,
    normalMap: walnutTex.normalMap,
    roughnessMap: walnutTex.roughnessMap,
    roughness: 1.0,
    clearcoat: 0.22,
    clearcoatRoughness: 0.42,
  });

  const headMat = new THREE.MeshStandardMaterial({
    map: drumheadTex,
    roughness: 0.78,
    metalness: 0.0,
  });

  const hoopMat = new THREE.MeshStandardMaterial({ color: 0x3b2213, roughness: 0.55 });
  const ropeMat = new THREE.MeshStandardMaterial({ color: 0xdcccb0, roughness: 0.88 });

  const shell = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, width, 32, 1, true),
    woodMat
  );
  shell.rotation.z = Math.PI / 2;
  shell.castShadow = true;
  shell.receiveShadow = true;
  davulGroup.add(shell);

  const rightHead = new THREE.Mesh(new THREE.CircleGeometry(radius - 0.004, 32), headMat);
  rightHead.rotation.y = -Math.PI / 2;
  rightHead.position.x = -width / 2 - 0.002;
  rightHead.castShadow = true;
  rightHead.receiveShadow = true;
  davulGroup.add(rightHead);

  const leftHead = new THREE.Mesh(new THREE.CircleGeometry(radius - 0.004, 32), headMat);
  leftHead.rotation.y = Math.PI / 2;
  leftHead.position.x = width / 2 + 0.002;
  leftHead.castShadow = true;
  leftHead.receiveShadow = true;
  davulGroup.add(leftHead);

  for (const sx of [-1, 1]) {
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(radius + 0.004, 0.014, 10, 32), hoopMat);
    hoop.rotation.y = Math.PI / 2;
    hoop.position.x = sx * (width / 2 - 0.008);
    hoop.castShadow = true;
    davulGroup.add(hoop);
  }

  // Authentic zig-zag tension ropes
  const ropeCount = 20;
  const ropePts = [];
  for (let i = 0; i <= ropeCount; i++) {
    const a = (i / ropeCount) * Math.PI * 2;
    const x = (i % 2 === 0 ? -1 : 1) * (width / 2 - 0.012);
    ropePts.push(new THREE.Vector3(x, Math.cos(a) * (radius + 0.010), Math.sin(a) * (radius + 0.010)));
  }
  const ropeCurve = new THREE.CatmullRomCurve3(ropePts, true, 'catmullrom', 0.05);
  const ropeMesh = new THREE.Mesh(new THREE.TubeGeometry(ropeCurve, ropeCount * 3, 0.004, 6, true), ropeMat);
  ropeMesh.castShadow = true;
  davulGroup.add(ropeMesh);

  // Strike target anchors right on the center of each calfskin head
  const rightStrikeAnchor = new THREE.Object3D();
  rightStrikeAnchor.position.set(-width / 2 - 0.012, 0.01, 0.02);
  davulGroup.add(rightStrikeAnchor);

  const leftStrikeAnchor = new THREE.Object3D();
  leftStrikeAnchor.position.set(width / 2 + 0.012, 0.02, 0.02);
  davulGroup.add(leftStrikeAnchor);

  // Tailored flat leather shoulder strap resting strictly ON the trapezius inside the left shoulder joint
  // (x = 0.092 sits cleanly inside shoulderHalfX = 0.198 -> ZERO arm clipping & ZERO floating top ring!)
  const strapMat = new THREE.MeshStandardMaterial({ color: 0x3b2316, roughness: 0.72, side: THREE.DoubleSide });
  const tH = torsoDims.torsoH;
  const strapCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.05, 0.23, 0.34),         // Front lug on drum top
    new THREE.Vector3(0.085, tH * 0.62, 0.148),  // Flush diagonally across front vest chest
    new THREE.Vector3(0.092, tH * 0.89, 0.01),   // Sits right on trapezius top (NO floating loop!)
    new THREE.Vector3(0.092, tH * 0.62, -0.142), // Flush down upper back vest
    new THREE.Vector3(0.14, tH * 0.28, -0.115),  // Curves smoothly under left lower rib
    new THREE.Vector3(0.14, 0.14, 0.22),         // Attaches cleanly to inner drum lug
  ]);
  const strapMesh = new THREE.Mesh(new THREE.TubeGeometry(strapCurve, 36, 0.011, 8, false), strapMat);
  strapMesh.scale.set(1.25, 1.0, 0.86);
  strapMesh.castShadow = true;

  return { group: davulGroup, strapMesh, rightStrikeAnchor, leftStrikeAnchor };
}

function buildDrumSticks(walnutTex) {
  const darkWood = new THREE.MeshStandardMaterial({ map: walnutTex.map, roughness: 0.50 });
  const lightWood = new THREE.MeshStandardMaterial({ color: 0xd4b483, roughness: 0.58 });

  // Curved wooden Tokmak aligned along local -Y so orientLimbSegment(handGroup, wrist, drumPos)
  // points the curved beater head STRAIGHT onto the right calfskin drumhead!
  const tokmak = new THREE.Group();
  const handleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.02, 0.0),
    new THREE.Vector3(0, -0.10, 0.015),
    new THREE.Vector3(0, -0.22, 0.048),
    new THREE.Vector3(0, -0.30, 0.022),
  ]);
  const handle = new THREE.Mesh(new THREE.TubeGeometry(handleCurve, 14, 0.010, 10, false), darkWood);
  handle.castShadow = true;
  tokmak.add(handle);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.030, 16, 12), darkWood);
  head.scale.set(1.15, 1.32, 0.92);
  head.position.set(0, -0.315, 0.012);
  head.castShadow = true;
  tokmak.add(head);

  // Slender wooden Çubuk aligned along local -Y pointing directly onto the left calfskin drumhead!
  const cubuk = new THREE.Group();
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.0046, 0.0028, 0.36, 8), lightWood);
  stick.position.set(0, -0.18, 0);
  stick.castShadow = true;
  cubuk.add(stick);

  return { tokmak, cubuk };
}

function buildAnatolianZurna(walnutTex) {
  const zurnaGroup = new THREE.Group();
  zurnaGroup.name = 'AnatolianZurna';

  const woodMat = new THREE.MeshPhysicalMaterial({
    color: 0x4f2310, // Rich dark aged Anatolian walnut/plum wood standing out crisply!
    map: walnutTex.map,
    roughness: 0.34,
    clearcoat: 0.38,
    clearcoatRoughness: 0.26,
  });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xe6be68, roughness: 0.20, metalness: 0.92, envMapIntensity: 1.4 });
  const reedMat = new THREE.MeshStandardMaterial({ color: 0xd9c28a, roughness: 0.68 });
  const holeMat = new THREE.MeshBasicMaterial({ color: 0x120906 });

  const pts = [
    new THREE.Vector2(0.0055, 0.028),
    new THREE.Vector2(0.010, 0.062),
    new THREE.Vector2(0.0125, 0.17),
    new THREE.Vector2(0.016, 0.29),
    new THREE.Vector2(0.026, 0.36),
    new THREE.Vector2(0.048, 0.42),
    new THREE.Vector2(0.064, 0.46),
    new THREE.Vector2(0.055, 0.46),
    new THREE.Vector2(0.018, 0.35),
  ];
  const bodyGeo = new THREE.LatheGeometry(pts, 24);
  bodyGeo.rotateX(Math.PI / 2);
  const body = new THREE.Mesh(bodyGeo, woodMat);
  body.castShadow = true;
  zurnaGroup.add(body);

  const pirouette = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.005, 18), brassMat);
  pirouette.rotation.x = Math.PI / 2;
  pirouette.position.z = 0.022;
  zurnaGroup.add(pirouette);

  const reed = new THREE.Mesh(new THREE.CylinderGeometry(0.0036, 0.0044, 0.024, 10), reedMat);
  reed.rotation.x = Math.PI / 2;
  reed.position.z = 0.009;
  zurnaGroup.add(reed);

  // 4 gleaming polished brass barrel rings & bell trim!
  for (const [zf, r] of [[0.068, 0.0115], [0.185, 0.014], [0.335, 0.022], [0.452, 0.062]]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.0028, 8, 22), brassMat);
    ring.position.z = zf;
    zurnaGroup.add(ring);
  }

  const holeGeo = new THREE.CylinderGeometry(0.0028, 0.0028, 0.004, 10);
  for (let i = 0; i < 7; i++) {
    const hole = new THREE.Mesh(holeGeo, holeMat);
    hole.position.set(0, 0.0115 + i * 0.0005, 0.11 + i * 0.026);
    zurnaGroup.add(hole);
  }

  const leftGripAnchor = new THREE.Object3D();
  leftGripAnchor.position.set(0.018, -0.008, 0.145);
  zurnaGroup.add(leftGripAnchor);

  const rightGripAnchor = new THREE.Object3D();
  rightGripAnchor.position.set(-0.018, -0.010, 0.245);
  zurnaGroup.add(rightGripAnchor);

  return { group: zurnaGroup, leftGripAnchor, rightGripAnchor };
}

/**
 * Manages the Davulcu & Zurnacı ensemble with 3 smooth states:
 *   - IDLE (`activityBlend = 0`): relaxed standing rest
 *   - INTRO PREP (`activityBlend ~ 0.20, playAmt ~ 0`): instruments raised/poised waiting for rhythm drop
 *   - FULL PLAYING (`playAmt -> 1`): calibrated tokmak drumhead contact, cheek inflation & animated zurna fingers!
 */
export class MusiciansEnsemble {
  constructor(sharedDancerResources, walnutTex, drumheadTex) {
    this.group = new THREE.Group();
    this.group.name = 'MusiciansEnsemble';

    this.davulcuBase = { x: -5.85, z: -0.55, yaw: 1.05 };
    this.zurnaciBase = { x: -4.95, z: -2.45, yaw: 0.72 };

    // Build Davulcu
    this.davulcu = buildDancerRig(DAVULCU_PROFILE, sharedDancerResources);
    this.group.add(this.davulcu.rootGroup);

    this.asmaDavul = buildAsmaDavul(walnutTex, drumheadTex, this.davulcu.dims);
    // Natural ergonomic rest against left hip/ribcage with clean forward clearance (zero vest clipping!)
    this.asmaDavul.group.position.set(0.08, 0.01, 0.38);
    this.asmaDavul.group.rotation.set(0.06, -0.26, 0.08);
    this.davulcu.torsoGroup.add(this.asmaDavul.group);
    this.davulcu.torsoGroup.add(this.asmaDavul.strapMesh);

    this.sticks = buildDrumSticks(walnutTex);
    this.davulcu.rightArm.handGroup.add(this.sticks.tokmak);
    this.davulcu.leftArm.handGroup.add(this.sticks.cubuk);

    // Build Zurnacı
    this.zurnaci = buildDancerRig(ZURNACI_PROFILE, sharedDancerResources);
    this.group.add(this.zurnaci.rootGroup);
    if (this.zurnaci.cheeks) {
      this.zurnaci.cheeks.left.visible = true;
      this.zurnaci.cheeks.right.visible = true;
      this.zurnaci.cheeks.left.scale.setScalar(0.01);
      this.zurnaci.cheeks.right.scale.setScalar(0.01);
    }

    this.zurna = buildAnatolianZurna(walnutTex);
    this.group.add(this.zurna.group);

    this.colliders = [
      { x: this.davulcuBase.x, z: this.davulcuBase.z, radius: 0.62 },
      { x: this.zurnaciBase.x, z: this.zurnaciBase.z, radius: 0.50 },
    ];

    this._hipL = new THREE.Vector3();
    this._hipR = new THREE.Vector3();
    this._shL = new THREE.Vector3();
    this._shR = new THREE.Vector3();
    this._knee = new THREE.Vector3();
    this._ankle = new THREE.Vector3();
    this._elbow = new THREE.Vector3();
    this._wrist = new THREE.Vector3();
    this._pole = new THREE.Vector3();
    this._target = new THREE.Vector3();
    this._mouthPos = new THREE.Vector3();
    this._zurnaAim = new THREE.Vector3();
    this._tmpA = new THREE.Vector3();
    this._tmpB = new THREE.Vector3();
    this._tmpC = new THREE.Vector3();
  }

  _solveGroundedStandingLegs(rig, base, pelvisY, pelvisYaw, pelvisRoll, pelvisPitch) {
    const dims = rig.dims;
    const sinY = Math.sin(pelvisYaw);
    const cosY = Math.cos(pelvisYaw);
    const fwd = this._tmpA.set(sinY, 0, cosY);
    const right = this._tmpB.set(-cosY, 0, sinY);

    rig.pelvisGroup.position.set(base.x, pelvisY, base.z);
    rig.pelvisGroup.rotation.set(pelvisPitch, pelvisYaw, pelvisRoll, 'YXZ');
    rig.pelvisGroup.updateMatrixWorld(true);

    rig.leftHipAnchor.getWorldPosition(this._hipL);
    rig.rightHipAnchor.getWorldPosition(this._hipR);

    const footSpread = 0.14;
    const rFoot = this._target.set(
      base.x + right.x * footSpread + fwd.x * 0.03,
      dims.ankleHeight,
      base.z + right.z * footSpread + fwd.z * 0.03
    );
    this._pole.copy(this._hipR).lerp(rFoot, 0.5).addScaledVector(fwd, 0.55).addScaledVector(right, 0.12);
    solveTwoBoneIK(this._hipR, rFoot, this._pole, dims.thighLen, dims.shinLen, this._knee, this._ankle);
    orientLimbSegment(rig.rightLeg.thighGroup, this._hipR, this._knee, fwd);
    orientLimbSegment(rig.rightLeg.shinGroup, this._knee, this._ankle, fwd);
    rig.rightLeg.footGroup.position.copy(this._ankle);
    rig.rightLeg.footGroup.rotation.set(0, pelvisYaw - 0.12, 0, 'YXZ');
    rig.rightLeg.contactShadow.position.set(
      this._ankle.x + fwd.x * dims.footLen * 0.22,
      0.0022,
      this._ankle.z + fwd.z * dims.footLen * 0.22
    );
    rig.rightLeg.contactShadow.rotation.z = -(pelvisYaw - 0.12);

    const lFoot = this._target.set(
      base.x - right.x * footSpread - fwd.x * 0.03,
      dims.ankleHeight,
      base.z - right.z * footSpread - fwd.z * 0.03
    );
    this._pole.copy(this._hipL).lerp(lFoot, 0.5).addScaledVector(fwd, 0.55).addScaledVector(right, -0.12);
    solveTwoBoneIK(this._hipL, lFoot, this._pole, dims.thighLen, dims.shinLen, this._knee, this._ankle);
    orientLimbSegment(rig.leftLeg.thighGroup, this._hipL, this._knee, fwd);
    orientLimbSegment(rig.leftLeg.shinGroup, this._knee, this._ankle, fwd);
    rig.leftLeg.footGroup.position.copy(this._ankle);
    rig.leftLeg.footGroup.rotation.set(0, pelvisYaw + 0.12, 0, 'YXZ');
    rig.leftLeg.contactShadow.position.set(
      this._ankle.x + fwd.x * dims.footLen * 0.22,
      0.0022,
      this._ankle.z + fwd.z * dims.footLen * 0.22
    );
    rig.leftLeg.contactShadow.rotation.z = -(pelvisYaw + 0.12);

    return { fwd: fwd.clone(), right: right.clone() };
  }

  update(elapsedTime, beatPhase, activityBlend, audioMetrics, prepBlend = 0) {
    const bass = audioMetrics ? audioMetrics.bass : 0;
    const bassPulse = audioMetrics ? audioMetrics.bassPulse : 0;
    const zurnaEnergy = audioMetrics ? (audioMetrics.zurnaEnergy || audioMetrics.midHigh || 0) : 0;

    // 3-Stage Musician Sync:
    //  - Stage 1 (Idle/Storm):    readyAmt = 0, playAmt = 0 (calm waiting!)
    //  - Stage 2 (Buildup 10-15s): readyAmt -> 1, playAmt = 0 (Davulcu poised, Zurnacı brings zurna up to lips!)
    //  - Stage 3 (Halay 15.5s+):   readyAmt = 1, playAmt -> 1 (energetic tokmak/çubuk drumming & enthusiastic Zurna solo!)
    const readyAmt = smooth01(prepBlend);
    const playAmt = smooth01((activityBlend - 0.26) / 0.64);

    this._updateDavulcu(elapsedTime, beatPhase, readyAmt, playAmt, bass, bassPulse);
    this._updateZurnaci(elapsedTime, beatPhase, readyAmt, playAmt, zurnaEnergy);
  }

  _updateDavulcu(elapsedTime, beatPhase, readyAmt, playAmt, bass, bassPulse) {
    const rig = this.davulcu;
    const dims = rig.dims;
    const base = this.davulcuBase;

    const breath = Math.sin(elapsedTime * 1.9);
    const bounce = Math.pow(Math.cos(beatPhase * Math.PI), 2) * (0.040 + bass * 0.025) * playAmt;
    const pelvisY = dims.standingHipY - 0.022 - bounce;
    const swayYaw = base.yaw + Math.sin(beatPhase * Math.PI * 0.5) * 0.08 * playAmt + Math.sin(elapsedTime * 0.6) * 0.03 * (1 - playAmt);
    const swayRoll = Math.sin(beatPhase * Math.PI) * 0.045 * playAmt;
    const leanFwd = 0.03 + 0.035 * playAmt + bounce * 0.38;

    rig.torsoGroup.rotation.set(
      0.035 + Math.sin(beatPhase * Math.PI * 2) * 0.042 * playAmt,
      Math.sin(beatPhase * Math.PI) * 0.06 * playAmt,
      Math.cos(beatPhase * Math.PI) * 0.032 * playAmt,
      'YXZ'
    );
    rig.torsoGroup.position.y = dims.pelvisToWaist + breath * 0.004;
    rig.headGroup.rotation.set(
      -0.03 + Math.pow(Math.cos(beatPhase * Math.PI), 2) * 0.055 * playAmt,
      Math.sin(elapsedTime * 0.55) * 0.09 * (1 - playAmt) - 0.05 * playAmt,
      Math.sin(beatPhase * Math.PI) * 0.035 * playAmt,
      'YXZ'
    );

    const tokmakHitSnap = Math.pow(Math.max(0, Math.cos(beatPhase * Math.PI)), 6);
    const drumRecoil = (tokmakHitSnap * 0.011 + bassPulse * 0.014) * playAmt;
    this.asmaDavul.group.position.x = 0.08 + drumRecoil;

    const { fwd, right } = this._solveGroundedStandingLegs(rig, base, pelvisY, swayYaw, swayRoll, leanFwd);
    rig.leftShoulderAnchor.getWorldPosition(this._shL);
    rig.rightShoulderAnchor.getWorldPosition(this._shR);

    const rDrumPos = new THREE.Vector3();
    const lDrumPos = new THREE.Vector3();
    this.asmaDavul.rightStrikeAnchor.getWorldPosition(rDrumPos);
    this.asmaDavul.leftStrikeAnchor.getWorldPosition(lDrumPos);

    // --- RIGHT ARM (Tokmak) ---
    // 1. Idle: low at right side; 2. Intro ready: poised near drumhead; 3. Active: crisp strike contacting drumhead!
    const idleRightWrist = this._tmpC
      .copy(this._shR)
      .addScaledVector(right, 0.12)
      .addScaledVector(fwd, 0.14)
      .add(new THREE.Vector3(0, -0.44 + breath * 0.01, 0));

    const readyRightWrist = rDrumPos.clone()
      .addScaledVector(right, 0.24)
      .addScaledVector(fwd, -0.22)
      .add(new THREE.Vector3(0, 0.04 + Math.sin(elapsedTime * 2.4) * 0.015, 0));

    // Calibrated strike distance so the 0.31m wooden tokmak head kisses exact rDrumPos on hit!
    const backswing = Math.abs(Math.sin(beatPhase * Math.PI));
    const playRightWrist = rDrumPos.clone()
      .addScaledVector(right, 0.24 + backswing * 0.10 - tokmakHitSnap * 0.03)
      .addScaledVector(fwd, -0.14 + tokmakHitSnap * 0.04)
      .add(new THREE.Vector3(0, 0.05 + backswing * 0.14 - tokmakHitSnap * 0.05, 0));

    const rWristTarget = idleRightWrist.clone().lerp(readyRightWrist, readyAmt).lerp(playRightWrist, playAmt);
    this._pole.copy(this._shR).addScaledVector(right, 0.42).addScaledVector(fwd, -0.24).add(new THREE.Vector3(0, -0.38, 0));
    solveTwoBoneIK(this._shR, rWristTarget, this._pole, dims.upperArmLen, dims.forearmLen, this._elbow, this._wrist);
    orientLimbSegment(rig.rightArm.upperArmGroup, this._shR, this._elbow, fwd);
    orientLimbSegment(rig.rightArm.forearmGroup, this._elbow, this._wrist, fwd);

    // Aim tokmak straight at right drumhead on beat, lifting slightly outward/up during backswing!
    const tokmakTarget = rDrumPos.clone()
      .addScaledVector(right, (1 - tokmakHitSnap) * 0.18 * playAmt + (1 - playAmt) * 0.10)
      .add(new THREE.Vector3(0, (1 - tokmakHitSnap) * 0.16 * playAmt, 0));
    const tokmakAim = this._wrist.clone().add(new THREE.Vector3(0, -0.22, 0)).lerp(tokmakTarget, Math.max(readyAmt * 0.85, playAmt));
    orientLimbSegment(rig.rightArm.handGroup, this._wrist, tokmakAim, fwd);

    // --- LEFT ARM (Çubuk slender stick — natural ~95° bent elbow tapping left calfskin head!) ---
    const idleLeftWrist = this._tmpC
      .copy(this._shL)
      .addScaledVector(right, -0.14)
      .addScaledVector(fwd, 0.20)
      .add(new THREE.Vector3(0, -0.38 + breath * 0.008, 0));

    const readyLeftWrist = lDrumPos.clone()
      .addScaledVector(right, -0.26)
      .addScaledVector(fwd, -0.12)
      .add(new THREE.Vector3(0, 0.02, 0));

    const cubukSnap = Math.pow(Math.max(0, Math.sin(beatPhase * Math.PI * 2)), 4);
    const playLeftWrist = lDrumPos.clone()
      .addScaledVector(right, -0.24 - (1 - cubukSnap) * 0.05)
      .addScaledVector(fwd, -0.14 + cubukSnap * 0.04)
      .add(new THREE.Vector3(0, -0.02 + (1 - cubukSnap) * 0.06, 0));

    const lWristTarget = idleLeftWrist.clone().lerp(readyLeftWrist, readyAmt).lerp(playLeftWrist, playAmt);
    // Tucked natural elbow outward-left & down -> clean ~95° bend with zero strap/drum clipping!
    this._pole.copy(this._shL).addScaledVector(right, -0.44).addScaledVector(fwd, -0.14).add(new THREE.Vector3(0, -0.52, 0));
    solveTwoBoneIK(this._shL, lWristTarget, this._pole, dims.upperArmLen, dims.forearmLen, this._elbow, this._wrist);
    orientLimbSegment(rig.leftArm.upperArmGroup, this._shL, this._elbow, fwd);
    orientLimbSegment(rig.leftArm.forearmGroup, this._elbow, this._wrist, fwd);

    // Aim çubuk straight across left drumhead on tap, rebounding slightly outward between taps!
    const cubukTarget = lDrumPos.clone()
      .addScaledVector(right, -(1 - cubukSnap) * 0.11 * playAmt)
      .add(new THREE.Vector3(0, (1 - cubukSnap) * 0.09 * playAmt, 0));
    const cubukAim = this._wrist.clone().add(new THREE.Vector3(0, -0.20, 0)).lerp(cubukTarget, Math.max(readyAmt * 0.85, playAmt));
    orientLimbSegment(rig.leftArm.handGroup, this._wrist, cubukAim, fwd);
  }

  _updateZurnaci(elapsedTime, beatPhase, readyAmt, playAmt, zurnaEnergy) {
    const rig = this.zurnaci;
    const dims = rig.dims;
    const base = this.zurnaciBase;

    const breath = Math.sin(elapsedTime * 1.7 + 0.8);
    // Enthusiastic Zurna solo torso/knee sway & melodic bell lift!
    const melodySway = Math.sin(beatPhase * Math.PI * 0.5) * (0.19 + zurnaEnergy * 0.16) * playAmt;
    const melodyLift = Math.sin(beatPhase * Math.PI + 0.5) * (0.12 + zurnaEnergy * 0.14) * playAmt;
    const bounce = Math.pow(Math.cos(beatPhase * Math.PI), 2) * (0.044 + zurnaEnergy * 0.018) * playAmt;

    const pelvisY = dims.standingHipY - 0.020 - bounce;
    const pelvisYaw = base.yaw + melodySway * 0.78;
    const pelvisRoll = Math.sin(beatPhase * Math.PI * 0.5) * 0.058 * playAmt;

    rig.torsoGroup.rotation.set(
      0.02 - melodyLift * 0.52,
      melodySway * 0.72,
      Math.cos(beatPhase * Math.PI * 0.5) * 0.082 * playAmt,
      'YXZ'
    );
    rig.torsoGroup.position.y = dims.pelvisToWaist + breath * 0.004;

    rig.headGroup.rotation.set(
      THREE.MathUtils.lerp(0.05, -0.09 - melodyLift * 0.58, Math.max(readyAmt * 0.55, playAmt)),
      THREE.MathUtils.lerp(Math.sin(elapsedTime * 0.5) * 0.08, melodySway * 0.55, playAmt),
      Math.sin(beatPhase * Math.PI * 0.5) * 0.075 * playAmt,
      'YXZ'
    );

    if (rig.cheeks) {
      const puff = playAmt * (0.72 + zurnaEnergy * 0.55 + Math.sin(elapsedTime * 5.2) * 0.12);
      const s = Math.max(0.01, puff);
      rig.cheeks.left.scale.set(s * 1.05, s * 0.92, s * 0.90);
      rig.cheeks.right.scale.set(s * 1.05, s * 0.92, s * 0.90);
    }

    const { fwd, right } = this._solveGroundedStandingLegs(rig, base, pelvisY, pelvisYaw, pelvisRoll, 0.02);
    rig.leftShoulderAnchor.getWorldPosition(this._shL);
    rig.rightShoulderAnchor.getWorldPosition(this._shR);
    rig.mouthAnchor.getWorldPosition(this._mouthPos);

    // 3-Stage Zurna alignment:
    //  - Stage 1 (Idle/Storm):    Lowered calmly at waist
    //  - Stage 2 (Buildup 10-15s): Raises zurna straight up to lips ready to blow!
    //  - Stage 3 (Halay 15.5s+):   Locked millimeter-tight on lips swaying proudly with solo!
    const restOrigin = this._shL.clone().lerp(this._shR, 0.5).addScaledVector(fwd, 0.24).add(new THREE.Vector3(0, -0.32 + breath * 0.008, 0));
    const zurnaAtLips = Math.max(readyAmt * 0.94, playAmt);
    const zurnaOrigin = restOrigin.clone().lerp(this._mouthPos, zurnaAtLips);

    const restDir = fwd.clone().multiplyScalar(0.55).add(new THREE.Vector3(0, -0.82, 0)).normalize();
    const playDir = fwd
      .clone()
      .addScaledVector(right, Math.sin(beatPhase * Math.PI * 0.5) * 0.18 * playAmt)
      .add(new THREE.Vector3(0, -0.18 + melodyLift * 0.95, 0))
      .normalize();
    const zurnaDir = restDir.clone().lerp(playDir, zurnaAtLips).normalize();

    this.zurna.group.position.copy(zurnaOrigin);
    this._zurnaAim.copy(zurnaOrigin).add(zurnaDir);
    this.zurna.group.lookAt(this._zurnaAim);
    this.zurna.group.updateMatrixWorld(true);

    // Exact 2-Bone Arm IK locking BOTH hands onto Zurna tone-hole grips
    const leftGrip = new THREE.Vector3();
    const rightGrip = new THREE.Vector3();
    this.zurna.leftGripAnchor.getWorldPosition(leftGrip);
    this.zurna.rightGripAnchor.getWorldPosition(rightGrip);

    this._pole.copy(this._shL).addScaledVector(right, -0.45).addScaledVector(fwd, -0.10).add(new THREE.Vector3(0, -0.35, 0));
    const lWristTarget = leftGrip.clone().addScaledVector(right, -0.052).add(new THREE.Vector3(0, -0.036, 0));
    solveTwoBoneIK(this._shL, lWristTarget, this._pole, dims.upperArmLen, dims.forearmLen, this._elbow, this._wrist);
    orientLimbSegment(rig.leftArm.upperArmGroup, this._shL, this._elbow, fwd);
    orientLimbSegment(rig.leftArm.forearmGroup, this._elbow, this._wrist, fwd);
    orientLimbSegment(rig.leftArm.handGroup, this._wrist, leftGrip, fwd);

    this._pole.copy(this._shR).addScaledVector(right, 0.45).addScaledVector(fwd, -0.10).add(new THREE.Vector3(0, -0.35, 0));
    const rWristTarget = rightGrip.clone().addScaledVector(right, 0.052).add(new THREE.Vector3(0, -0.036, 0));
    solveTwoBoneIK(this._shR, rWristTarget, this._pole, dims.upperArmLen, dims.forearmLen, this._elbow, this._wrist);
    orientLimbSegment(rig.rightArm.upperArmGroup, this._shR, this._elbow, fwd);
    orientLimbSegment(rig.rightArm.forearmGroup, this._elbow, this._wrist, fwd);
    orientLimbSegment(rig.rightArm.handGroup, this._wrist, rightGrip, fwd);

    // Rhythmic animated finger flutter across the 7 zurna tone holes!
    const animateZurnaFingers = (handGrp, phaseOff) => {
      const joints = handGrp.userData && handGrp.userData.fingerJoints;
      if (!joints) return;
      joints.forEach((fj, idx) => {
        const trill = Math.sin(elapsedTime * (11.5 + idx * 2.4) + phaseOff + idx * 1.7) * 0.28 * playAmt * (0.65 + zurnaEnergy * 0.7);
        fj.knuckle.rotation.z = fj.inward * (fj.baseCurl1 + trill);
      });
    };
    animateZurnaFingers(rig.leftArm.handGroup, 0);
    animateZurnaFingers(rig.rightArm.handGroup, 1.9);
  }
}
