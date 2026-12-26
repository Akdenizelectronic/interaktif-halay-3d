import * as THREE from 'three';
import {
  createSculptedHeadGeometry,
  createSculptedNoseGeometry,
  createSculptedEarGeometry,
  createHairstyleGroup,
  createHeadscarfGroup,
  createEmbroideredCapGroup,
  createSunglassesGroup,
  createSculptedNeckGeometry,
  createSculptedTorsoGeometry,
  createVestGeometry,
  createOpenJacketGeometry,
  createThickCollarGroup,
  createHoodieDetailsGroup,
  createSculptedPelvisGeometry,
  createAnatomicalLimbGeometry,
  createSculptedHandGroup,
  createSculptedShoeGroup,
  createLoftedSurface,
} from './anatomyGeometry.js';
import {
  createFabricTextures,
  createLeatherTextures,
  createFaceAlbedoTexture,
} from '../materials/proceduralTextures.js';

/**
 * Physically based matte woven fabric material (ZERO plastic clearcoat shine!).
 */
function makeFabricMaterial(hexColor, style, repeat, anisotropy) {
  const tex = createFabricTextures(hexColor, style, repeat, anisotropy);
  const sheenTint = new THREE.Color(hexColor).lerp(new THREE.Color(0xffffff), 0.30);
  return new THREE.MeshPhysicalMaterial({
    map: tex.map,
    normalMap: tex.normalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughnessMap: tex.roughnessMap,
    roughness: 1.0,
    metalness: 0.0,
    clearcoat: 0.0,
    sheen: style === 'fleece' ? 0.58 : style === 'wool' ? 0.48 : style === 'scarf' ? 0.44 : 0.32,
    sheenRoughness: style === 'fleece' ? 0.86 : 0.78,
    sheenColor: sheenTint,
    envMapIntensity: 0.65,
  });
}

/**
 * Assembles one complete, articulated anatomical human rig with bespoke headwear/sunglasses/hoodies,
 * seamless neck-collar trapezius junction, matte woven PBR cloth, and crisp floor contact shadows.
 */
export function buildDancerRig(profile, sharedResources) {
  const { skinMicro, contactShadowTex, anisotropy } = sharedResources;
  const H = profile.height;
  const isHoodie = profile.outerLayer === 'hoodie' || profile.collarStyle === 'hoodie';
  const isRelaxed = Boolean(profile.relaxedFit || isHoodie);

  // --- Anthropometric Dimensions ---
  const dims = {
    height: H,
    ankleHeight: H * 0.052,
    shinLen: H * 0.236,
    thighLen: H * 0.244,
    pelvisToWaist: H * 0.068,
    torsoH: H * 0.242,
    neckLen: H * 0.039,    // ~22% shorter natural human neck proportion
    headRX: H * 0.0495,    // ~9% fuller anatomical head volume relative to shoulders
    headRY: H * 0.064,
    headRZ: H * 0.057,
    upperArmLen: H * 0.172,
    forearmLen: H * 0.152,
    handPivotToClasp: 0.088,
    shoulderHalfX: profile.shoulderWidth * 0.435,
    shoulderOffsetY: H * 0.194,
    hipHalfX: profile.hipWidth * 0.285,
    footLen: H * 0.148,
    footWidth: H * 0.056,
  };
  dims.standingHipY = dims.ankleHeight + dims.shinLen + dims.thighLen;

  // --- Materials ---
  const skinSheen = new THREE.Color(profile.skinColor).lerp(new THREE.Color(0xffb899), 0.28);
  const skinMat = new THREE.MeshPhysicalMaterial({
    color: profile.skinColor,
    normalMap: skinMicro.normalMap,
    normalScale: new THREE.Vector2(0.32, 0.32),
    roughnessMap: skinMicro.roughnessMap,
    roughness: 1.0,
    metalness: 0.0,
    sheen: 0.22,
    sheenRoughness: 0.70,
    sheenColor: skinSheen,
    clearcoat: 0.04,
    clearcoatRoughness: 0.65,
    envMapIntensity: 0.68,
  });

  const faceTex = createFaceAlbedoTexture(profile);
  const faceMat = new THREE.MeshPhysicalMaterial({
    map: faceTex,
    normalMap: skinMicro.normalMap,
    normalScale: new THREE.Vector2(0.28, 0.28),
    roughnessMap: skinMicro.roughnessMap,
    roughness: 1.0,
    metalness: 0.0,
    sheen: 0.22,
    sheenRoughness: 0.68,
    sheenColor: skinSheen,
    clearcoat: 0.04,
    clearcoatRoughness: 0.62,
    envMapIntensity: 0.68,
  });

  const hairMat = new THREE.MeshPhysicalMaterial({
    color: profile.hairColor,
    roughness: 0.72,
    metalness: 0.02,
    sheen: 0.35,
    sheenRoughness: 0.58,
    sheenColor: new THREE.Color(profile.hairColor).lerp(new THREE.Color(0xc9a98d), 0.20),
    envMapIntensity: 0.62,
  });

  const shirtRepeat = profile.shirtStyle === 'pinstripe' ? [2.2, 1.5] : [3.5, 3.5];
  const shirtMat = makeFabricMaterial(profile.shirtColor, profile.shirtStyle, shirtRepeat, anisotropy);
  const trouserMat = makeFabricMaterial(profile.trouserColor, profile.trouserStyle, [3, 4.5], anisotropy);

  let outerMat = null;
  if ((profile.outerLayer === 'vest' || profile.outerLayer === 'openJacket') && profile.outerColor) {
    outerMat = makeFabricMaterial(profile.outerColor, profile.outerStyle, [3.5, 3.5], anisotropy);
    outerMat.side = THREE.DoubleSide;
  }

  const isSneaker = profile.shoeStyle === 'sneaker';
  let shoeMat, soleMat;
  if (isSneaker) {
    shoeMat = makeFabricMaterial(profile.shoeColor || '#b5b8be', 'linen', [2, 2], anisotropy);
    soleMat = new THREE.MeshStandardMaterial({ color: 0xeeeae3, roughness: 0.68, metalness: 0.0 });
  } else {
    const shoeTex = createLeatherTextures(profile.shoeColor, anisotropy);
    shoeMat = new THREE.MeshPhysicalMaterial({
      map: shoeTex.map,
      normalMap: shoeTex.normalMap,
      normalScale: new THREE.Vector2(0.5, 0.5),
      roughnessMap: shoeTex.roughnessMap,
      roughness: 1.0,
      metalness: 0.03,
      clearcoat: 0.24,
      clearcoatRoughness: 0.38,
      envMapIntensity: 0.95,
    });
    soleMat = new THREE.MeshStandardMaterial({ color: 0x1a1512, roughness: 0.82, metalness: 0.04 });
  }

  const buttonMat = new THREE.MeshStandardMaterial({
    color: profile.outerLayer === 'vest' ? 0x201d1b : 0xeae5db,
    roughness: 0.42,
    metalness: 0.08,
  });

  // --- Root Container ---
  const rootGroup = new THREE.Group();
  rootGroup.name = `Dancer_${profile.id}`;

  // --- 1. Pelvis Group ---
  const pelvisGroup = new THREE.Group();
  pelvisGroup.name = 'Pelvis';
  rootGroup.add(pelvisGroup);

  const pelvisMesh = new THREE.Mesh(
    createSculptedPelvisGeometry(profile.hipWidth, profile.chestDepth * 0.90, isRelaxed),
    trouserMat
  );
  pelvisMesh.castShadow = true;
  pelvisMesh.receiveShadow = true;
  pelvisGroup.add(pelvisMesh);

  // Leather Waist Belt + Buckle (or clean Elastic Sweatpants Drawstring Waistband for Kişi 5!)
  if (profile.beltColor) {
    const beltTex = createLeatherTextures(profile.beltColor, anisotropy);
    const beltMat = new THREE.MeshStandardMaterial({
      map: beltTex.map,
      normalMap: beltTex.normalMap,
      roughnessMap: beltTex.roughnessMap,
      roughness: 0.85,
      metalness: 0.04,
    });
    const buckleMat = new THREE.MeshStandardMaterial({
      color: profile.buckleColor || '#c9a461',
      roughness: 0.26,
      metalness: 0.86,
      envMapIntensity: 1.25,
    });

    const beltGeo = createLoftedSurface(32, 4, (t, theta) => {
      const y = dims.pelvisToWaist - 0.015 + t * 0.036;
      const cos = Math.cos(theta);
      const sin = Math.sin(theta);
      const p = 2.25;
      const rx = profile.waistWidth * 0.515 + 0.007;
      const rz = profile.chestDepth * 0.445 + 0.007;
      return {
        x: Math.sign(cos) * Math.pow(Math.abs(cos), 2 / p) * rx,
        y,
        z: Math.sign(sin) * Math.pow(Math.abs(sin), 2 / p) * rz,
      };
    }, false, false);
    const beltMesh = new THREE.Mesh(beltGeo, beltMat);
    beltMesh.castShadow = true;
    pelvisGroup.add(beltMesh);

    const buckleGroup = new THREE.Group();
    buckleGroup.position.set(0, dims.pelvisToWaist + 0.003, profile.chestDepth * 0.445 + 0.011);
    const bTop = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.006, 0.007), buckleMat);
    bTop.position.y = 0.015;
    const bBot = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.006, 0.007), buckleMat);
    bBot.position.y = -0.015;
    const bL = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.036, 0.007), buckleMat);
    bL.position.x = -0.018;
    const bR = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.036, 0.007), buckleMat);
    bR.position.x = 0.018;
    buckleGroup.add(bTop, bBot, bL, bR);
    pelvisGroup.add(buckleGroup);
  } else if (isRelaxed) {
    // Sweatpants ribbed elastic waist + cream drawstring bow
    const waistCordMat = new THREE.MeshStandardMaterial({ color: 0xe8e4dc, roughness: 0.9 });
    for (const s of [-1, 1]) {
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.085, 6), waistCordMat);
      c.position.set(s * 0.018, dims.pelvisToWaist - 0.035, profile.chestDepth * 0.48 + 0.012);
      c.rotation.z = s * 0.14;
      pelvisGroup.add(c);
    }
  }

  const leftHipAnchor = new THREE.Object3D();
  leftHipAnchor.position.set(dims.hipHalfX, -0.012, 0.004);
  pelvisGroup.add(leftHipAnchor);

  const rightHipAnchor = new THREE.Object3D();
  rightHipAnchor.position.set(-dims.hipHalfX, -0.012, 0.004);
  pelvisGroup.add(rightHipAnchor);

  // --- 2. Torso Group ---
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, dims.pelvisToWaist, 0);
  pelvisGroup.add(torsoGroup);

  const torsoMesh = new THREE.Mesh(
    createSculptedTorsoGeometry(dims.torsoH, profile.shoulderWidth, profile.waistWidth, profile.chestDepth, isHoodie),
    shirtMat
  );
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  torsoGroup.add(torsoMesh);

  // Seamless Collar / Hoodie / Crewneck Attachment (ZERO hollow neck-bowl gap!)
  if (isHoodie) {
    const hoodieDetails = createHoodieDetailsGroup(0.064 * (H / 1.78), dims.torsoH, profile.chestDepth, shirtMat);
    torsoGroup.add(hoodieDetails);
  } else {
    const collarStyle = profile.collarStyle || 'shirt';
    const collarGrp = createThickCollarGroup(0.063 * (H / 1.78), shirtMat, collarStyle);
    collarGrp.position.set(0, dims.torsoH - 0.010, 0.003);
    torsoGroup.add(collarGrp);
  }

  // Front buttons (only on dress shirts / vests / polos, not hoodies or crewneck tees)
  if (!isHoodie && profile.collarStyle !== 'crewneck') {
    const btnGeo = new THREE.CylinderGeometry(0.0052, 0.0052, 0.003, 12);
    btnGeo.rotateX(Math.PI / 2);
    const maxButtons = profile.collarStyle === 'polo' ? 2 : profile.outerLayer === 'vest' ? 4 : 5;
    for (let b = 0; b < maxButtons; b++) {
      const t = profile.collarStyle === 'polo' ? (0.70 + b * 0.10) : (0.18 + b * 0.14);
      if (profile.outerLayer === 'vest' && t > 0.62) continue;
      const by = t * dims.torsoH;
      const bz = profile.chestDepth * 0.5 * (0.84 + 0.22 * Math.sin(t * Math.PI * 0.92)) + (profile.outerLayer === 'vest' ? 0.014 : 0.004);
      const btn = new THREE.Mesh(btnGeo, buttonMat);
      btn.position.set(0, by, bz - Math.sin(t * Math.PI) * 0.013 + (t - 0.5) * 0.007);
      torsoGroup.add(btn);
    }
  }

  // Layered Outerwear (Tailored Waistcoat or Unbuttoned Jacket)
  if (profile.outerLayer === 'vest' && outerMat) {
    const vestMesh = new THREE.Mesh(
      createVestGeometry(dims.torsoH, profile.shoulderWidth, profile.waistWidth, profile.chestDepth),
      outerMat
    );
    vestMesh.castShadow = true;
    vestMesh.receiveShadow = true;
    torsoGroup.add(vestMesh);
  } else if (profile.outerLayer === 'openJacket' && outerMat) {
    const jacketMesh = new THREE.Mesh(
      createOpenJacketGeometry(dims.torsoH, profile.shoulderWidth, profile.waistWidth, profile.chestDepth),
      outerMat
    );
    jacketMesh.castShadow = true;
    jacketMesh.receiveShadow = true;
    torsoGroup.add(jacketMesh);
  }

  const leftShoulderAnchor = new THREE.Object3D();
  leftShoulderAnchor.position.set(dims.shoulderHalfX, dims.shoulderOffsetY, -0.008);
  torsoGroup.add(leftShoulderAnchor);

  const rightShoulderAnchor = new THREE.Object3D();
  rightShoulderAnchor.position.set(-dims.shoulderHalfX, dims.shoulderOffsetY, -0.008);
  torsoGroup.add(rightShoulderAnchor);

  // --- 3. Seamless Trapezius Neck (~22% shorter, ~17% thicker) & 48x40 Sculpted Expressive Head ---
  const neckGroup = new THREE.Group();
  neckGroup.position.set(0, dims.torsoH - 0.012, 0.002);
  torsoGroup.add(neckGroup);

  const neckMesh = new THREE.Mesh(
    createSculptedNeckGeometry(dims.neckLen + 0.024, 0.0615 * (H / 1.78)),
    skinMat
  );
  neckMesh.castShadow = true;
  neckMesh.receiveShadow = true;
  neckGroup.add(neckMesh);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, dims.neckLen + dims.headRY * 0.68, 0.010);
  neckGroup.add(headGroup);

  const headMesh = new THREE.Mesh(
    createSculptedHeadGeometry(dims.headRX, dims.headRY, dims.headRZ, Boolean(profile.isPhotoFace)),
    faceMat
  );
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;
  headGroup.add(headMesh);

  const proceduralFaceFeatures = new THREE.Group();
  proceduralFaceFeatures.name = 'ProceduralFaceFeatures';
  headGroup.add(proceduralFaceFeatures);

  const noseMesh = new THREE.Mesh(createSculptedNoseGeometry(), skinMat);
  noseMesh.position.set(0, -dims.headRY * 0.08, dims.headRZ * 0.92);
  noseMesh.castShadow = true;
  noseMesh.receiveShadow = true;
  proceduralFaceFeatures.add(noseMesh);

  // Sculpted Ears (with Kişi 3's iconic 1.85x characteristic outward ears!)
  const earScale = profile.earScale || 1.0;
  // Hide ears under headscarf on Kişi 1 so they never clip through the fabric!
  if (profile.headwear !== 'headscarf') {
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(createSculptedEarGeometry(side, earScale), skinMat);
      ear.position.set(side * dims.headRX * 0.94, -dims.headRY * 0.04, -0.002);
      // Negative side sign flares the rear helix OUTWARD from the head (like real human ears!)
      ear.rotation.y = -side * (earScale > 1.3 ? 0.54 : 0.24);
      ear.castShadow = true;
      headGroup.add(ear);
    }
  }

  // Mouth anchor for Zurnacı mouthpiece alignment
  const mouthAnchor = new THREE.Object3D();
  mouthAnchor.position.set(0, -dims.headRY * 0.45, dims.headRZ * 0.95);
  headGroup.add(mouthAnchor);

  // Expressive Cheek Puff Nodes (used by Zurnacı while blowing!)
  const cheekL = new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 10), skinMat);
  cheekL.position.set(dims.headRX * 0.46, -dims.headRY * 0.28, dims.headRZ * 0.62);
  cheekL.visible = false;
  headGroup.add(cheekL);

  const cheekR = new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 10), skinMat);
  cheekR.position.set(-dims.headRX * 0.46, -dims.headRY * 0.28, dims.headRZ * 0.62);
  cheekR.visible = false;
  headGroup.add(cheekR);

  // Detailed Realistic Eyes, Eyebrows & Optional 3D Mustache (Davulcu, Zurnacı, Player)
  const scleraMat = new THREE.MeshPhysicalMaterial({ color: 0xe3dcd2, roughness: 0.22, clearcoat: 0.45, clearcoatRoughness: 0.14 });
  const irisMat = new THREE.MeshPhysicalMaterial({ color: profile.eyeColor || '#2f1c10', roughness: 0.14, clearcoat: 0.85, clearcoatRoughness: 0.06 });
  const pupilMat = new THREE.MeshBasicMaterial({ color: 0x070504 });

  const eyeSepX = dims.headRX * 0.37;
  const eyeY = dims.headRY * 0.085;
  const eyeZ = dims.headRZ * 0.83;

  for (const side of [-1, 1]) {
    const eyeGrp = new THREE.Group();
    eyeGrp.position.set(side * eyeSepX, eyeY, eyeZ);

    const eyeball = new THREE.Mesh(new THREE.SphereGeometry(0.0124, 16, 12), scleraMat);
    eyeball.scale.set(1.04, 0.92, 0.82); // Front Z = 0.01017
    eyeGrp.add(eyeball);

    // Iris protrudes cleanly in front of sclera (front Z = 0.0125)
    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.0074, 14, 10), irisMat);
    iris.position.z = 0.0085;
    iris.scale.set(1.0, 1.0, 0.54);
    eyeGrp.add(iris);

    // Crisp black pupil sits cleanly on iris front (front Z = 0.0131)
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.0040, 12, 8), pupilMat);
    pupil.position.z = 0.0114;
    pupil.scale.set(1.0, 1.0, 0.42);
    eyeGrp.add(pupil);

    const upperLid = new THREE.Mesh(new THREE.SphereGeometry(0.0134, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.42), skinMat);
    upperLid.rotation.x = 0.16;
    eyeGrp.add(upperLid);

    const browCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-side * 0.018, 0.017, 0.005),
      new THREE.Vector3(0, 0.022, 0.010),
      new THREE.Vector3(side * 0.019, 0.016, 0.002),
    ]);
    const browMesh = new THREE.Mesh(new THREE.TubeGeometry(browCurve, 8, 0.0042, 6, false), hairMat);
    browMesh.scale.set(1, 0.72, 0.72);
    eyeGrp.add(browMesh);

    proceduralFaceFeatures.add(eyeGrp);
  }

  // Sculpted 3D Anatolian mustache for procedural characters with mustache (Davulcu, Zurnacı)
  if (profile.mustache) {
    const musCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.029, -dims.headRY * 0.37, dims.headRZ * 0.80),
      new THREE.Vector3(-0.014, -dims.headRY * 0.32, dims.headRZ * 0.90),
      new THREE.Vector3(0, -dims.headRY * 0.31, dims.headRZ * 0.92),
      new THREE.Vector3(0.014, -dims.headRY * 0.32, dims.headRZ * 0.90),
      new THREE.Vector3(0.029, -dims.headRY * 0.37, dims.headRZ * 0.80),
    ]);
    const musMesh = new THREE.Mesh(new THREE.TubeGeometry(musCurve, 14, 0.0058, 8, false), hairMat);
    musMesh.scale.set(1.0, 0.85, 0.72);
    musMesh.castShadow = true;
    proceduralFaceFeatures.add(musMesh);
  }

  // Bespoke Hair, Headscarf (Puşi), Embroidered Cap (Takke) & Glossy 3D Sunglasses
  const headScale = [dims.headRX / 0.082, dims.headRY / 0.106, dims.headRZ / 0.094];
  const hairGroup = createHairstyleGroup(profile.hairStyle || 'shortNatural', hairMat, headScale);
  headGroup.add(hairGroup);

  if (profile.headwear === 'headscarf') {
    const scarfMat = makeFabricMaterial(profile.headwearColor || '#a68256', 'scarf', [3, 3], anisotropy);
    const scarfGrp = createHeadscarfGroup(scarfMat, headScale);
    headGroup.add(scarfGrp);
  } else if (profile.headwear === 'takke') {
    const capMat = makeFabricMaterial(profile.headwearColor || '#4a3a28', 'takke', [2.5, 1.5], anisotropy);
    const capGrp = createEmbroideredCapGroup(capMat, headScale);
    headGroup.add(capGrp);
  }

  if (profile.hasSunglasses) {
    const sunglasses = createSunglassesGroup(dims.headRX, dims.headRY, dims.headRZ);
    headGroup.add(sunglasses);
  }

  // --- 4. Articulated Arms ---
  const armSleeveMat = profile.outerLayer === 'openJacket' && outerMat ? outerMat : shirtMat;

  const buildArm = (side, handPose) => {
    const upperArmGroup = new THREE.Group();
    const uRad = isHoodie ? 0.060 : 0.053;
    const uGeo = createAnatomicalLimbGeometry(
      dims.upperArmLen,
      uRad * (H / 1.78),
      (uRad - 0.003) * (H / 1.78),
      (uRad - 0.010) * (H / 1.78),
      'upperArm'
    );
    const uMesh = new THREE.Mesh(uGeo, armSleeveMat);
    uMesh.castShadow = true;
    uMesh.receiveShadow = true;
    upperArmGroup.add(uMesh);
    rootGroup.add(upperArmGroup);

    const forearmGroup = new THREE.Group();
    if (profile.rolledSleeves) {
      const fGeo = createAnatomicalLimbGeometry(
        dims.forearmLen,
        0.040 * (H / 1.78),
        0.043 * (H / 1.78),
        0.029 * (H / 1.78),
        'forearm'
      );
      const fMesh = new THREE.Mesh(fGeo, skinMat);
      fMesh.castShadow = true;
      fMesh.receiveShadow = true;
      forearmGroup.add(fMesh);

      const wristCap = new THREE.Mesh(new THREE.SphereGeometry(0.027 * (H / 1.78), 14, 10), skinMat);
      wristCap.position.y = -dims.forearmLen;
      forearmGroup.add(wristCap);

      // Short sleeve / rolled cuff band
      const rollGeo = createAnatomicalLimbGeometry(
        dims.forearmLen * 0.24,
        0.047 * (H / 1.78),
        0.049 * (H / 1.78),
        0.046 * (H / 1.78),
        'forearm'
      );
      const rollMesh = new THREE.Mesh(rollGeo, armSleeveMat);
      rollMesh.castShadow = true;
      forearmGroup.add(rollMesh);
    } else {
      const fTop = isHoodie ? 0.052 : 0.045;
      const fGeo = createAnatomicalLimbGeometry(
        dims.forearmLen * 0.94,
        fTop * (H / 1.78),
        (fTop - 0.001) * (H / 1.78),
        (isHoodie ? 0.040 : 0.036) * (H / 1.78),
        'forearm'
      );
      const fMesh = new THREE.Mesh(fGeo, armSleeveMat);
      fMesh.castShadow = true;
      fMesh.receiveShadow = true;
      forearmGroup.add(fMesh);

      const cuffGeo = new THREE.CylinderGeometry(
        (isHoodie ? 0.039 : 0.037) * (H / 1.78),
        (isHoodie ? 0.036 : 0.034) * (H / 1.78),
        0.048,
        18
      );
      const cuffMesh = new THREE.Mesh(cuffGeo, isHoodie ? armSleeveMat : shirtMat);
      cuffMesh.position.y = -dims.forearmLen + 0.020;
      cuffMesh.castShadow = true;
      forearmGroup.add(cuffMesh);

      const wristCap = new THREE.Mesh(new THREE.SphereGeometry(0.028 * (H / 1.78), 14, 10), skinMat);
      wristCap.position.y = -dims.forearmLen;
      forearmGroup.add(wristCap);
    }
    rootGroup.add(forearmGroup);

    const handGroup = createSculptedHandGroup(side, skinMat, handPose);
    rootGroup.add(handGroup);

    const claspAnchor = new THREE.Object3D();
    claspAnchor.position.set(-side * 0.010, -dims.handPivotToClasp, 0.004);
    handGroup.add(claspAnchor);

    const mendilAnchor = new THREE.Object3D();
    mendilAnchor.position.set(-side * 0.016, -0.095, 0.024);
    handGroup.add(mendilAnchor);

    return { upperArmGroup, forearmGroup, handGroup, claspAnchor, mendilAnchor };
  };

  const rightHandPose = profile.role === 'leader' ? 'mendil' : 'clasp';
  const leftHandPose = profile.role === 'tail' ? 'relaxed' : 'clasp';
  const leftArm = buildArm(+1, leftHandPose);
  const rightArm = buildArm(-1, rightHandPose);

  // --- 5. Articulated Legs, Trousers/Sweatpants, Shoes & Grounded Contact Shadows ---
  const legBoost = isRelaxed ? 1.12 : 1.0;

  const buildLeg = () => {
    const thighGroup = new THREE.Group();
    const thighMesh = new THREE.Mesh(
      createAnatomicalLimbGeometry(
        dims.thighLen,
        0.106 * legBoost * (H / 1.78),
        0.096 * legBoost * (H / 1.78),
        0.074 * legBoost * (H / 1.78),
        'thigh'
      ),
      trouserMat
    );
    thighMesh.castShadow = true;
    thighMesh.receiveShadow = true;
    thighGroup.add(thighMesh);
    rootGroup.add(thighGroup);

    const shinGroup = new THREE.Group();
    const shinMesh = new THREE.Mesh(
      createAnatomicalLimbGeometry(
        dims.shinLen,
        0.074 * legBoost * (H / 1.78),
        0.069 * legBoost * (H / 1.78),
        0.058 * legBoost * (H / 1.78),
        'shin'
      ),
      trouserMat
    );
    shinMesh.castShadow = true;
    shinMesh.receiveShadow = true;
    shinGroup.add(shinMesh);
    rootGroup.add(shinGroup);

    const shoeBuilt = createSculptedShoeGroup(
      dims.footLen,
      dims.footWidth,
      dims.ankleHeight,
      shoeMat,
      soleMat,
      isSneaker
    );
    const footGroup = shoeBuilt.group;
    rootGroup.add(footGroup);

    // Rich grounded floor contact shadow AO decal directly beneath shoe sole (eliminates floating!)
    const shadowMat = new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      opacity: 0.86,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const contactShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(dims.footWidth * 2.55, dims.footLen * 1.55),
      shadowMat
    );
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.0022;
    contactShadow.renderOrder = 1;
    rootGroup.add(contactShadow);

    return {
      thighGroup,
      shinGroup,
      footGroup,
      contactShadow,
      zHeel: shoeBuilt.zHeel,
      zToe: shoeBuilt.zToe,
    };
  };

  const leftLeg = buildLeg();
  const rightLeg = buildLeg();

  return {
    profile,
    dims,
    rootGroup,
    pelvisGroup,
    torsoGroup,
    neckGroup,
    headGroup,
    headMesh,
    hairGroup,
    proceduralFaceFeatures,
    mouthAnchor,
    cheeks: { left: cheekL, right: cheekR },
    materials: {
      faceMat,
      skinMat,
      hairMat,
      shirtMat,
      trouserMat,
    },
    leftShoulderAnchor,
    rightShoulderAnchor,
    leftHipAnchor,
    rightHipAnchor,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
  };
}
