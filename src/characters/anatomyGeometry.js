import * as THREE from 'three';

/**
 * Core parametric lofting engine for organic anatomical forms.
 * Builds a closed, smooth high-segment BufferGeometry from ring cross-sections along Y.
 */
export function createLoftedSurface(radialSegs, heightSegs, ringFn, capTop = true, capBottom = true) {
  const rings = heightSegs + 1;
  const stride = radialSegs + 1;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let iy = 0; iy < rings; iy++) {
    const t = iy / heightSegs;
    for (let ix = 0; ix < stride; ix++) {
      const u = ix / radialSegs;
      const theta = u * Math.PI * 2;
      const p = ringFn(t, theta);
      positions.push(p.x, p.y, p.z);
      uvs.push(u, t);
    }
  }

  for (let iy = 0; iy < heightSegs; iy++) {
    for (let ix = 0; ix < radialSegs; ix++) {
      const a = iy * stride + ix;
      const b = a + 1;
      const c = (iy + 1) * stride + ix;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  if (capBottom) {
    let cx = 0, cy = 0, cz = 0;
    for (let ix = 0; ix < radialSegs; ix++) {
      cx += positions[ix * 3];
      cy += positions[ix * 3 + 1];
      cz += positions[ix * 3 + 2];
    }
    const centerIdx = positions.length / 3;
    positions.push(cx / radialSegs, cy / radialSegs, cz / radialSegs);
    uvs.push(0.5, 0.0);
    for (let ix = 0; ix < radialSegs; ix++) {
      indices.push(centerIdx, ix, ix + 1);
    }
  }

  if (capTop) {
    const topStart = heightSegs * stride;
    let cx = 0, cy = 0, cz = 0;
    for (let ix = 0; ix < radialSegs; ix++) {
      cx += positions[(topStart + ix) * 3];
      cy += positions[(topStart + ix) * 3 + 1];
      cz += positions[(topStart + ix) * 3 + 2];
    }
    const centerIdx = positions.length / 3;
    positions.push(cx / radialSegs, cy / radialSegs, cz / radialSegs);
    uvs.push(0.5, 1.0);
    for (let ix = 0; ix < radialSegs; ix++) {
      indices.push(centerIdx, topStart + ix + 1, topStart + ix);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  // Guard collapsed loft pole vertices against zero-length / NaN normals in PBR shaders
  const normAttr = geo.attributes.normal;
  if (normAttr) {
    const arr = normAttr.array;
    for (let i = 0; i < arr.length; i += 3) {
      const nx = arr[i], ny = arr[i + 1], nz = arr[i + 2];
      const lenSq = nx * nx + ny * ny + nz * nz;
      if (!Number.isFinite(lenSq) || lenSq < 1e-8) {
        arr[i] = 0;
        arr[i + 1] = 1;
        arr[i + 2] = 0;
      }
    }
    normAttr.needsUpdate = true;
  }
  return geo;
}

/**
 * 1. High-Resolution 48x40 Organic Sculpted Human Head
 * Calibrated for distortion-free frontal face photo projection: smooth brow ridge, gentle
 * orbital sockets, natural zygomatic cheekbones, soft integrated nose-bridge relief (no sharp
 * tearing cone!), tapered jawline, and sculpted chin. Front faces +Z.
 */
export function createSculptedHeadGeometry(rx = 0.082, ry = 0.106, rz = 0.094, isPhotoFace = false) {
  const geo = new THREE.SphereGeometry(1, 48, 40);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const nx = v.x;
    const ny = v.y;
    const nz = v.z;

    let x = nx * rx;
    let y = ny * ry;
    let z = nz * rz;

    // Natural cranial fullness at occiput (-Z, +Y)
    if (ny > 0.08 && nz < 0) {
      const occ = Math.exp(-Math.pow((ny - 0.32) / 0.48, 2)) * (-nz);
      z -= occ * 0.011;
    }

    // Subtle temple plane flattening
    const temple = Math.exp(-Math.pow((ny - 0.16) / 0.28, 2)) * Math.exp(-Math.pow((nz - 0.25) / 0.4, 2));
    x *= 1 - temple * 0.068;

    // Jaw taper & defined chin
    if (ny < 0.0) {
      const lower = Math.min(1, -ny);
      const jawTaper = 1 - Math.pow(lower, 1.48) * 0.30;
      x *= jawTaper;
      const jawAngle = Math.exp(-Math.pow((ny + 0.40) / 0.22, 2)) * Math.exp(-Math.pow((nz + 0.06) / 0.35, 2));
      x *= 1 + jawAngle * 0.075;
      if (nz > 0) {
        const chin = Math.exp(-Math.pow(nx / 0.28, 2)) * Math.exp(-Math.pow((ny + 0.78) / 0.22, 2)) * nz;
        z += chin * 0.012;
        y -= chin * 0.006;
      }
    }

    // Soft organic front facial relief (+Z)
    if (nz > 0.12) {
      const brow = Math.exp(-Math.pow((ny - 0.24) / 0.12, 2)) * Math.exp(-Math.pow(nx / 0.56, 2)) * nz;
      z += brow * 0.0065;

      // Gentle orbital concavity
      const leftEye = Math.exp(-Math.pow((nx + 0.31) / 0.19, 2)) * Math.exp(-Math.pow((ny - 0.06) / 0.13, 2));
      const rightEye = Math.exp(-Math.pow((nx - 0.31) / 0.19, 2)) * Math.exp(-Math.pow((ny - 0.06) / 0.13, 2));
      z -= (leftEye + rightEye) * (isPhotoFace ? 0.0052 : 0.0095) * nz;

      // Smooth cheekbone fullness
      const cheekL = Math.exp(-Math.pow((nx + 0.46) / 0.24, 2)) * Math.exp(-Math.pow((ny + 0.10) / 0.20, 2));
      const cheekR = Math.exp(-Math.pow((nx - 0.46) / 0.24, 2)) * Math.exp(-Math.pow((ny + 0.10) / 0.20, 2));
      z += (cheekL + cheekR) * 0.0055 * nz;
      x *= 1 + (cheekL + cheekR) * 0.038;

      // Smooth integrated organic nasal bridge & tip contour (gives realistic 3D nose volume
      // on photo-mapped heads WITHOUT tearing UV texture or creating a double-nose!)
      if (isPhotoFace) {
        const noseBridge =
          Math.exp(-Math.pow(nx / 0.125, 2)) *
          Math.exp(-Math.pow((ny + 0.09) / 0.18, 2)) *
          nz;
        const noseTip =
          Math.exp(-Math.pow(nx / 0.14, 2)) *
          Math.exp(-Math.pow((ny + 0.18) / 0.09, 2)) *
          nz;
        z += noseBridge * 0.0085 + noseTip * 0.0085;
      }

      // Soft lip mound
      const upperLip = Math.exp(-Math.pow(nx / 0.24, 2)) * Math.exp(-Math.pow((ny + 0.40) / 0.08, 2)) * nz;
      const lowerLip = Math.exp(-Math.pow(nx / 0.21, 2)) * Math.exp(-Math.pow((ny + 0.51) / 0.08, 2)) * nz;
      z += upperLip * 0.0048 + lowerLip * 0.0042;
    }

    pos.setXYZ(i, x, y, z);
  }

  geo.computeVertexNormals();
  // Guard collapsed loft pole vertices against zero-length / NaN normals in PBR shaders
  const normAttr = geo.attributes.normal;
  if (normAttr) {
    const arr = normAttr.array;
    for (let i = 0; i < arr.length; i += 3) {
      const nx = arr[i], ny = arr[i + 1], nz = arr[i + 2];
      const lenSq = nx * nx + ny * ny + nz * nz;
      if (!Number.isFinite(lenSq) || lenSq < 1e-8) {
        arr[i] = 0;
        arr[i + 1] = 1;
        arr[i + 2] = 0;
      }
    }
    normAttr.needsUpdate = true;
  }
  return geo;
}

/**
 * 2. Sculpted Nose Geometry (for procedural non-photo faces: Davulcu, Zurnacı, Player)
 */
export function createSculptedNoseGeometry() {
  return createLoftedSurface(14, 10, (t, theta) => {
    const y = (t - 0.5) * 0.046;
    const widthBase = 0.0135 * Math.pow(1 - t, 0.55) + 0.0055;
    const nostrilFlare = Math.exp(-Math.pow((t - 0.16) / 0.14, 2)) * 0.0042;
    const rx = widthBase + nostrilFlare;
    const depth = (0.020 * Math.sin(Math.pow(1 - t, 0.7) * Math.PI * 0.85) + 0.004) * (0.5 + 0.5 * Math.sin(t * Math.PI * 0.92 + 0.2));
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);
    const z = sin > 0 ? sin * depth : sin * 0.004;
    return { x: cos * rx, y, z };
  });
}

/**
 * 3. Anatomically Cupped Sculpted Outer Ear (smooth C-shaped auricle + helix rim + earlobe)
 * Looks genuinely organic & sculptural even at Kişi 3's prominent 1.85x characteristic scale!
 */
export function createSculptedEarGeometry(side = 1, flareScale = 1.0) {
  const geo = new THREE.SphereGeometry(1, 20, 16);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();

  const hRad = 0.029 * (0.82 + 0.18 * flareScale);
  const wRad = 0.018 * flareScale;
  const thick = 0.0052 * (0.85 + 0.15 * flareScale);

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const nx = v.x;
    const ny = v.y;
    const nz = v.z;

    // Taper slightly narrower at bottom earlobe, wider rounded upper helix
    const lobeTaper = ny < 0 ? 1.0 - (-ny) * 0.26 : 1.0 + ny * 0.08;
    let x = nx * thick;
    let y = ny * hRad;
    let z = nz * wRad * lobeTaper;

    // Carve subtle inner concha cup on front-outer face & curl helix rim gently forward
    const edgeRing = Math.hypot(ny, nz);
    const cup = (1.0 - Math.min(1, edgeRing)) * 0.0045 * flareScale;
    const flare = Math.max(0, -nz) * 0.009 * flareScale;
    x += side * (flare - cup * (nx * side > 0 ? 1 : 0));

    // Slightly sweep ear backward (-Z) from attachment root
    z -= 0.006 * flareScale;

    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  // Guard collapsed loft pole vertices against zero-length / NaN normals in PBR shaders
  const normAttr = geo.attributes.normal;
  if (normAttr) {
    const arr = normAttr.array;
    for (let i = 0; i < arr.length; i += 3) {
      const nx = arr[i], ny = arr[i + 1], nz = arr[i + 2];
      const lenSq = nx * nx + ny * ny + nz * nz;
      if (!Number.isFinite(lenSq) || lenSq < 1e-8) {
        arr[i] = 0;
        arr[i + 1] = 1;
        arr[i + 2] = 0;
      }
    }
    normAttr.needsUpdate = true;
  }
  return geo;
}

/**
 * 4. Skin-Tight Natural Refined Hairstyles (matches head temple flattening — ZERO floating gap!)
 */
export function createHairstyleGroup(style, hairMat, headScale = [1, 1, 1]) {
  const grp = new THREE.Group();
  if (style === 'none') return grp;

  const [sx, sy, sz] = headScale;
  const maxTheta = style === 'sparseCapFringe' ? Math.PI * 0.56 : Math.PI * 0.58;
  const capGeo = new THREE.SphereGeometry(1, 36, 26, 0, Math.PI * 2, 0, maxTheta);
  const pos = capGeo.attributes.position;
  const v = new THREE.Vector3();

  // Tight natural fit right against the cranium & flattened temples — rim tucks flush into skin (ZERO temple sliver!)
  const vol =
    style === 'naturalWavy' ? 1.032 :
    style === 'naturalSidePart' ? 1.024 :
    style === 'sparseCapFringe' ? 1.012 : 1.016;

  const foreheadLift =
    style === 'recedingShort' ? 0.072 :
    style === 'shortOpenForehead' ? 0.066 :
    style === 'shortNatural' ? 0.062 :
    style === 'sparseCapFringe' ? 0.074 : 0.060;

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const nx = v.x;
    const ny = v.y;
    const nz = v.z;

    // Taper hair thickness smoothly to slightly INSIDE the skull surface along the bottom/front hairline rim
    // so there is NEVER any thin bright gap peeking between hair cap and skin!
    const theta = Math.acos(Math.max(-1, Math.min(1, ny)));
    const edgeFrac = Math.max(0, Math.min(1, (theta - maxTheta * 0.72) / (maxTheta * 0.28)));
    const localVol = vol * (1 - edgeFrac) + 0.985 * edgeFrac;

    let x = nx * 0.082 * sx * localVol;
    let y = ny * 0.106 * sy * localVol;
    let z = nz * 0.094 * sz * localVol;

    // Match the exact cranial occiput & temple flattening of createSculptedHeadGeometry!
    if (ny > 0.08 && nz < 0) {
      const occ = Math.exp(-Math.pow((ny - 0.32) / 0.48, 2)) * (-nz);
      z -= occ * 0.011;
    }
    const temple = Math.exp(-Math.pow((ny - 0.16) / 0.28, 2)) * Math.exp(-Math.pow((nz - 0.25) / 0.4, 2));
    x *= 1 - temple * 0.082;

    // Smooth open forehead hairline that hugs the curved forehead surface inward (never sticks out!)
    if (nz > -0.10) {
      const frontW = Math.max(0, (nz + 0.10) / 1.10);
      const templeRecede = (style === 'recedingShort' || style === 'shortOpenForehead')
        ? Math.exp(-Math.pow((Math.abs(nx) - 0.52) / 0.25, 2)) * 0.010
        : 0;
      const minFrontY = (foreheadLift + Math.max(0, nz) * 0.014 + templeRecede) * sy;
      if (y < minFrontY) {
        const liftFactor = Math.min(1, frontW * 1.45);
        const newY = y + (minFrontY - y) * liftFactor;
        // Scale X/Z inward proportionally to the narrower curved forehead radius at newY!
        const oldR = Math.sqrt(Math.max(0.05, 1 - Math.pow(Math.min(0.98, y / (0.106 * sy)), 2)));
        const newR = Math.sqrt(Math.max(0.05, 1 - Math.pow(Math.min(0.98, newY / (0.106 * sy)), 2)));
        const shrink = Math.min(1.0, (newR / oldR) * 0.99);
        x *= shrink;
        z *= shrink;
        y = newY;
      }
      // Pull hairline edge flush onto forehead skin
      z -= frontW * Math.max(0, 0.56 - ny) * 0.008;
    }

    if (nz < -0.15) {
      const backDrop = (-nz) * Math.max(0, 0.36 - ny);
      const napeExt = style === 'naturalWavy' ? 0.028 : 0.016;
      y -= backDrop * napeExt;
      z += backDrop * 0.006;
    }

    const strand = Math.sin(nx * 26 + nz * 14) * Math.cos(ny * 16) * 0.0010;
    x += nx * strand;
    y += ny * strand;
    z += nz * strand;

    pos.setXYZ(i, x, y, z);
  }
  capGeo.computeVertexNormals();
  const capMesh = new THREE.Mesh(capGeo, hairMat);
  capMesh.position.y = 0.0;
  capMesh.castShadow = true;
  capMesh.receiveShadow = true;
  grp.add(capMesh);

  // For naturalWavy & naturalSidePart (Davulcu, Zurnacı, Player): add subtle sleek combed crown fullness
  if (style === 'naturalWavy' || style === 'naturalSidePart') {
    const crownGeo = new THREE.SphereGeometry(1, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.42);
    const cPos = crownGeo.attributes.position;
    for (let i = 0; i < cPos.count; i++) {
      v.fromBufferAttribute(cPos, i);
      const wave = Math.sin(v.x * 16 + v.z * 10) * 0.0022;
      cPos.setXYZ(
        i,
        v.x * 0.080 * sx + (style === 'naturalSidePart' ? 0.006 : 0),
        v.y * 0.048 * sy + 0.072 * sy + wave,
        v.z * 0.086 * sz - 0.008
      );
    }
    crownGeo.computeVertexNormals();
    const crown = new THREE.Mesh(crownGeo, hairMat);
    crown.castShadow = true;
    grp.add(crown);
  }

  return grp;
}

/**
 * 4b. Bespoke 3D Sculpted Beige/Tan Headscarf / Puşi (Kişi 1 — Halay Başı!)
 * Wraps softly around the crown, frames both cheeks organically without covering the face,
 * folds naturally under the chin/neck, and drapes over the upper collar/chest.
 */
export function createHeadscarfGroup(scarfMat, headScale = [1, 1, 1]) {
  const grp = new THREE.Group();
  grp.name = 'HeadscarfPusi';
  const [sx, sy, sz] = headScale;

  // 1. Main draped headscarf hood wrapping crown, cheeks & neck (open oval in front +Z!)
  const radialSegs = 40;
  const heightSegs = 26;
  const positions = [];
  const uvs = [];
  const indices = [];

  // Sweep around back from left cheek (+Z, +X) around -Z back to right cheek (+Z, -X)
  // Leaves clean smooth face opening in front (+Z)
  const stride = radialSegs + 1;
  for (let iy = 0; iy <= heightSegs; iy++) {
    const t = iy / heightSegs; // 0 = lower neck drape (-0.17m), 1 = crown top (+0.118m)
    const y = (-0.165 + t * 0.285) * sy;

    // Smooth rounded face opening closing cleanly across forehead (zero triangular crown notch!)
    const inFaceBand = (t > 0.25 && t < 0.78) ? Math.sin(((t - 0.25) / 0.53) * Math.PI) : 0;
    const halfGap = Math.pow(Math.max(0, inFaceBand), 0.72) * 0.76;
    const startTheta = Math.PI / 2 + halfGap;
    const sweep = Math.PI * 2 - halfGap * 2;

    // Radius profile: flares softly over shoulders at bottom, hugs neck under chin, domes cleanly over crown
    let radX, radZ;
    if (t < 0.22) {
      // Soft shoulder/collar drape flare
      const u = 1 - t / 0.22;
      radX = (0.082 + u * 0.048) * sx;
      radZ = (0.088 + u * 0.036) * sz;
    } else if (t < 0.85) {
      // Cheek & head wrap
      const dome = Math.sin(((t - 0.14) / 0.86) * Math.PI * 0.88);
      radX = (0.072 + dome * 0.025) * sx;
      radZ = (0.084 + dome * 0.026) * sz;
    } else {
      // Smooth rounded crown dome closure
      const u = (t - 0.85) / 0.15;
      const cap = Math.cos(u * Math.PI * 0.48);
      radX = Math.max(0.008, 0.086 * cap) * sx;
      radZ = Math.max(0.008, 0.096 * cap) * sz;
    }

    for (let ix = 0; ix < stride; ix++) {
      const u = ix / radialSegs;
      const theta = startTheta + u * sweep;
      const cos = Math.cos(theta);
      const sin = Math.sin(theta);

      // Natural diagonal cloth folds & gathers around cheeks & neck
      const fold =
        Math.sin(t * 22 + theta * 3.0) * 0.0032 +
        Math.cos(t * 11 - theta * 2.0) * 0.0024;
      const rimThickness = Math.min(u, 1 - u) < 0.08 ? 0.004 : 0;

      const x = cos * (radX + fold + rimThickness);
      const z = sin * (radZ + fold + rimThickness) - (t > 0.3 && t < 0.8 ? 0.004 : 0);
      positions.push(x, y, z);
      uvs.push(u * 2, t * 2);
    }
  }

  for (let iy = 0; iy < heightSegs; iy++) {
    for (let ix = 0; ix < radialSegs; ix++) {
      const a = iy * stride + ix;
      const b = a + 1;
      const c = (iy + 1) * stride + ix;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const hoodGeo = new THREE.BufferGeometry();
  hoodGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  hoodGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  hoodGeo.setIndex(indices);
  hoodGeo.computeVertexNormals();

  const matDouble = scarfMat.clone();
  matDouble.side = THREE.DoubleSide;
  const hoodMesh = new THREE.Mesh(hoodGeo, matDouble);
  hoodMesh.castShadow = true;
  hoodMesh.receiveShadow = true;
  grp.add(hoodMesh);

  // 2. Folded chin-wrap knot & soft draped front scarf fold sitting snugly over throat/collar
  const wrapGeo = createLoftedSurface(24, 10, (t, theta) => {
    const y = (-0.168 + t * 0.072) * sy;
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);
    const fold = Math.sin(t * 16 + theta * 2) * 0.0035;
    const rx = (0.078 + (1 - t) * 0.022 + fold) * sx;
    const rz = (0.078 + (1 - t) * 0.020 + fold) * sz;
    return { x: cos * rx, y, z: sin * rz + 0.008 };
  }, false, false);
  const wrapMesh = new THREE.Mesh(wrapGeo, matDouble);
  wrapMesh.castShadow = true;
  grp.add(wrapMesh);

  // Subtle folded scarf knot tucked gently at throat front (+Z)
  const knotGeo = new THREE.SphereGeometry(0.032, 16, 12);
  knotGeo.scale(1.35, 0.82, 0.72);
  const knot = new THREE.Mesh(knotGeo, matDouble);
  knot.position.set(0.0, -0.145 * sy, 0.076 * sz);
  knot.castShadow = true;
  grp.add(knot);

  return grp;
}

/**
 * 4c. Bespoke Embroidered Anatolian Skullcap / Takke (Kişi 3!)
 */
export function createEmbroideredCapGroup(capMat, headScale = [1, 1, 1]) {
  const grp = new THREE.Group();
  const [sx, sy, sz] = headScale;

  // Dome cap sitting cleanly tilted slightly back on crown (showing high forehead just like kisi3.jpg!)
  const capGeo = new THREE.SphereGeometry(1, 32, 18, 0, Math.PI * 2, 0, Math.PI * 0.44);
  const pos = capGeo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    pos.setXYZ(i, v.x * 0.086 * sx, v.y * 0.106 * sy, v.z * 0.098 * sz);
  }
  capGeo.computeVertexNormals();
  const cap = new THREE.Mesh(capGeo, capMat);
  cap.position.set(0, 0.012 * sy, -0.006 * sz);
  cap.rotation.x = -0.16; // Classic slight back tilt revealing forehead!
  cap.castShadow = true;
  cap.receiveShadow = true;
  grp.add(cap);

  // Subtle rolled embroidered brim band around base of cap
  const brim = new THREE.Mesh(new THREE.TorusGeometry(0.086 * sx, 0.006, 10, 32), capMat);
  brim.rotation.x = Math.PI / 2 - 0.16;
  brim.scale.set(1.0, 1.12, 1.0);
  brim.position.set(0, 0.034 * sy, -0.008 * sz);
  grp.add(brim);

  return grp;
}

/**
 * 4d. Sleek Modern Thin-Frame Reflective Black Sunglasses (Kişi 4!)
 * Ultra-slim dark gunmetal/acetate rims seated precisely at eye height & resting on the nose bridge
 * with wide dark-tinted curved lenses reflecting sunlit room windows.
 */
export function createSunglassesGroup(headRX, headRY, headRZ) {
  const grp = new THREE.Group();
  grp.name = 'ReflectiveSunglasses';

  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x1a1c20,
    roughness: 0.24,
    metalness: 0.78,
    envMapIntensity: 1.4,
  });

  const lensMat = new THREE.MeshPhysicalMaterial({
    color: 0x0a0d12,
    roughness: 0.04,
    metalness: 0.16,
    reflectivity: 1.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    envMapIntensity: 2.3,
  });

  const eyeY = headRY * 0.052;
  const frontZ = headRZ * 0.935;

  // Rounded-rectangle modern wrap lens profile (wider & sleeker than chunky ovals!)
  const makeLensShape = (w, h, r) => {
    const s = new THREE.Shape();
    const hw = w / 2, hh = h / 2;
    s.moveTo(-hw + r, hh);
    s.lineTo(hw - r, hh);
    s.quadraticCurveTo(hw, hh, hw, hh - r);
    s.lineTo(hw * 0.92, -hh + r);
    s.quadraticCurveTo(hw * 0.88, -hh, hw * 0.72 - r, -hh);
    s.lineTo(-hw * 0.72 + r, -hh);
    s.quadraticCurveTo(-hw * 0.88, -hh, -hw * 0.92, -hh + r);
    s.lineTo(-hw, hh - r);
    s.quadraticCurveTo(-hw, hh, -hw + r, hh);
    return s;
  };

  const lensW = headRX * 0.66;
  const lensH = headRY * 0.285;
  const lensShape = makeLensShape(lensW, lensH, 0.007);
  const lensGeo = new THREE.ExtrudeGeometry(lensShape, {
    depth: 0.0022,
    bevelEnabled: true,
    bevelThickness: 0.0008,
    bevelSize: 0.0008,
    bevelSegments: 2,
    curveSegments: 14,
  });

  // Thin contour rim derived directly from lens shape perimeter
  const rimPts = lensShape.getPoints(28).map((p) => new THREE.Vector3(p.x, p.y, 0.0014));
  const rimCurve = new THREE.CatmullRomCurve3(rimPts, true);
  const rimGeo = new THREE.TubeGeometry(rimCurve, 36, 0.00135, 6, true);

  for (const side of [-1, 1]) {
    const lensGrp = new THREE.Group();
    lensGrp.position.set(side * headRX * 0.425, eyeY, frontZ);
    lensGrp.rotation.y = side * 0.24;

    const lens = new THREE.Mesh(lensGeo, lensMat);
    const rim = new THREE.Mesh(rimGeo, frameMat);
    lensGrp.add(lens, rim);
    grp.add(lensGrp);

    // Ultra-slim temple arm hugging temple flush back over ear
    const templeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * headRX * 0.75, eyeY + lensH * 0.25, frontZ - 0.006),
      new THREE.Vector3(side * headRX * 0.95, eyeY + lensH * 0.20, frontZ * 0.30),
      new THREE.Vector3(side * headRX * 0.97, eyeY + lensH * 0.04, -0.008),
      new THREE.Vector3(side * headRX * 0.94, eyeY - 0.016, -0.022),
    ]);
    const temple = new THREE.Mesh(new THREE.TubeGeometry(templeCurve, 12, 0.0016, 6, false), frameMat);
    grp.add(temple);
  }

  // Sleek slim nose bridge resting cleanly on nasal bridge
  const bridgeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-headRX * 0.14, eyeY + lensH * 0.20, frontZ + 0.004),
    new THREE.Vector3(0, eyeY + lensH * 0.28, frontZ + 0.0085),
    new THREE.Vector3(headRX * 0.14, eyeY + lensH * 0.20, frontZ + 0.004),
  ]);
  const bridge = new THREE.Mesh(new THREE.TubeGeometry(bridgeCurve, 8, 0.0016, 6, false), frameMat);
  grp.add(bridge);

  return grp;
}

/**
 * 5. Seamless Sculpted Neck + Upper-Chest Trapezius Base (ELIMINATES ALL NECK-COLLAR GAPS!)
 * Extends cleanly down (-0.055m) inside upper chest so looking into ANY open collar, V-neck,
 * polo, or sweater always shows solid organic collarbone/trapezius skin!
 */
export function createSculptedNeckGeometry(length = 0.095, radius = 0.053) {
  return createLoftedSurface(24, 14, (t, theta) => {
    // t=0 sits -0.055m inside upper torso chest; t=1 meets base of skull cleanly
    const y = -0.052 + t * (length + 0.058);
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);

    // Wide organic trapezius & upper-chest clavicle base below t=0.45 -> tapered anatomical neck above!
    const chestFlare = t < 0.45 ? Math.pow(1 - t / 0.45, 1.65) : 0;
    const rx = radius * (1.02 - t * 0.06) + chestFlare * 0.064;
    const rz = radius * (1.05 - t * 0.05) + chestFlare * 0.036;

    const throat = Math.exp(-Math.pow((t - 0.68) / 0.18, 2)) * Math.max(0, sin) * 0.0028;
    return {
      x: cos * rx,
      y,
      z: sin * rz + throat - (1 - t) * 0.004,
    };
  });
}

/**
 * 6. Sculpted Anatomical Torso (smooth upper shoulder closure, realistic chest/ribcage/waist)
 */
export function createSculptedTorsoGeometry(torsoH, shoulderW, waistW, chestD, isLooseHoodie = false) {
  return createLoftedSurface(36, 26, (t, theta) => {
    const y = t * torsoH;
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);

    const looseExtra = isLooseHoodie ? 0.016 : 0.0;
    let halfW;
    if (t < 0.80) {
      const u = t / 0.80;
      const taper = isLooseHoodie ? Math.pow(u, 0.55) : Math.pow(u, 0.82);
      halfW = waistW * 0.5 + looseExtra + (shoulderW * 0.5 - waistW * 0.5) * taper;
    } else {
      const u = (t - 0.80) / 0.20;
      const dome = Math.cos(u * Math.PI * 0.48);
      halfW = 0.062 + (shoulderW * 0.5 + looseExtra - 0.062) * dome;
    }

    let halfD = (chestD * 0.5 + looseExtra * 0.85) * (0.84 + 0.22 * Math.sin(t * Math.PI * 0.92));
    if (t > 0.84) {
      const u = (t - 0.84) / 0.16;
      halfD *= 1 - u * 0.40;
    }

    const p = 2.25;
    let x = Math.sign(cos) * Math.pow(Math.abs(cos), 2 / p) * halfW;
    let z = Math.sign(sin) * Math.pow(Math.abs(sin), 2 / p) * halfD;

    if (sin > 0.15) {
      const pecHeight = Math.exp(-Math.pow((t - 0.68) / 0.16, 2));
      const pecBilateral = Math.exp(-Math.pow((Math.abs(cos) - 0.45) / 0.35, 2));
      z += pecHeight * pecBilateral * sin * (isLooseHoodie ? 0.008 : 0.013);
      const drape = Math.sin(theta * 5.0 + t * 5.0) * Math.exp(-Math.pow((t - 0.22) / 0.22, 2)) * (isLooseHoodie ? 0.0045 : 0.0026);
      z += drape;
    }

    if (sin < -0.15) {
      const backHeight = Math.exp(-Math.pow((t - 0.70) / 0.20, 2));
      const spineDip = Math.exp(-Math.pow(cos / 0.22, 2));
      z += backHeight * spineDip * (isLooseHoodie ? 0.005 : 0.010);
    }

    const spineZ = -Math.sin(t * Math.PI) * 0.013 + (t - 0.5) * 0.007;
    return { x, y, z: z + spineZ };
  });
}

/**
 * 7. Tailored Waistcoat / V-Neck Vest Shell (uniform clearance + crisp V-neck)
 */
export function createVestGeometry(torsoH, shoulderW, waistW, chestD) {
  const offset = 0.011;
  return createLoftedSurface(48, 24, (t, theta) => {
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);

    const frontCenter = sin > 0 ? Math.max(0, 1 - Math.abs(cos) * 1.65) * sin : 0;
    const topY = torsoH * 0.92 - frontCenter * torsoH * 0.33;
    const hemPoint = sin > 0.25 ? Math.exp(-Math.pow((Math.abs(cos) - 0.22) / 0.22, 2)) * 0.022 : 0;
    const botY = -0.026 - hemPoint;

    const y = botY + t * (topY - botY);
    const tn = Math.max(0, Math.min(1, y / torsoH));

    let halfW;
    if (tn < 0.80) {
      halfW = waistW * 0.5 + (shoulderW * 0.5 - waistW * 0.5) * Math.pow(tn / 0.80, 0.82);
    } else {
      const u = (tn - 0.80) / 0.20;
      halfW = 0.062 + (shoulderW * 0.5 - 0.062) * Math.cos(u * Math.PI * 0.48);
    }
    let halfD = chestD * 0.5 * (0.84 + 0.22 * Math.sin(tn * Math.PI * 0.92));
    if (tn > 0.84) halfD *= 1 - ((tn - 0.84) / 0.16) * 0.40;

    const p = 2.25;
    let x = Math.sign(cos) * Math.pow(Math.abs(cos), 2 / p) * (halfW + offset);
    let z = Math.sign(sin) * Math.pow(Math.abs(sin), 2 / p) * (halfD + offset);

    if (sin > 0.15) {
      const pecHeight = Math.exp(-Math.pow((tn - 0.68) / 0.16, 2));
      const pecBilateral = Math.exp(-Math.pow((Math.abs(cos) - 0.45) / 0.35, 2));
      z += pecHeight * pecBilateral * sin * 0.014;
    }
    if (sin < -0.15) {
      const backHeight = Math.exp(-Math.pow((tn - 0.70) / 0.20, 2));
      const spineDip = Math.exp(-Math.pow(cos / 0.22, 2));
      z += backHeight * spineDip * 0.010;
    }

    const spineZ = -Math.sin(tn * Math.PI) * 0.013 + (tn - 0.5) * 0.007;
    return { x, y, z: z + spineZ };
  }, false, false);
}

/**
 * 8. Unbuttoned Blazer / Jacket Shell (generous clearance over belt & snug shoulder wrap)
 */
export function createOpenJacketGeometry(torsoH, shoulderW, waistW, chestD) {
  const radialSegs = 34;
  const heightSegs = 22;
  const positions = [];
  const uvs = [];
  const indices = [];

  const gap = 0.34;
  const startTheta = Math.PI / 2 + gap;
  const sweep = Math.PI * 2 - gap * 2;
  const stride = radialSegs + 1;

  for (let iy = 0; iy <= heightSegs; iy++) {
    const t = iy / heightSegs;
    const y = -0.155 + t * (torsoH * 0.97 + 0.155);
    const tn = Math.max(0, Math.min(1, y / torsoH));

    let halfW;
    if (y < 0) {
      halfW = waistW * 0.5 + (-y) * 0.18;
    } else if (tn < 0.80) {
      halfW = waistW * 0.5 + (shoulderW * 0.5 - waistW * 0.5) * Math.pow(tn / 0.80, 0.80);
    } else {
      const u = (tn - 0.80) / 0.20;
      halfW = 0.068 + (shoulderW * 0.5 - 0.068) * Math.cos(u * Math.PI * 0.44);
    }

    let halfD = chestD * 0.5 * (0.86 + 0.24 * Math.sin(Math.max(0.05, tn) * Math.PI * 0.92));
    if (tn > 0.84) halfD *= 1 - ((tn - 0.84) / 0.16) * 0.34;

    const offset = 0.020 + (1 - t) * 0.013;

    for (let ix = 0; ix < stride; ix++) {
      const u = ix / radialSegs;
      const extraOpen = Math.max(0, t - 0.55) * 0.22;
      const theta = (startTheta + extraOpen) + u * (sweep - extraOpen * 2);
      const cos = Math.cos(theta);
      const sin = Math.sin(theta);

      const p = 2.2;
      let x = Math.sign(cos) * Math.pow(Math.abs(cos), 2 / p) * (halfW + offset);
      let z = Math.sign(sin) * Math.pow(Math.abs(sin), 2 / p) * (halfD + offset);

      const edgeDist = Math.min(u, 1 - u);
      if (edgeDist < 0.08 && t > 0.48) {
        const lapelPop = (1 - edgeDist / 0.08) * Math.sin(((t - 0.48) / 0.52) * Math.PI) * 0.011;
        z += lapelPop;
      }

      const spineZ = -Math.sin(tn * Math.PI) * 0.013 + (tn - 0.5) * 0.007;
      positions.push(x, y, z + spineZ);
      uvs.push(u, t);
    }
  }

  for (let iy = 0; iy < heightSegs; iy++) {
    for (let ix = 0; ix < radialSegs; ix++) {
      const a = iy * stride + ix;
      const b = a + 1;
      const c = (iy + 1) * stride + ix;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  // Guard collapsed loft pole vertices against zero-length / NaN normals in PBR shaders
  const normAttr = geo.attributes.normal;
  if (normAttr) {
    const arr = normAttr.array;
    for (let i = 0; i < arr.length; i += 3) {
      const nx = arr[i], ny = arr[i + 1], nz = arr[i + 2];
      const lenSq = nx * nx + ny * ny + nz * nz;
      if (!Number.isFinite(lenSq) || lenSq < 1e-8) {
        arr[i] = 0;
        arr[i + 1] = 1;
        arr[i + 2] = 0;
      }
    }
    normAttr.needsUpdate = true;
  }
  return geo;
}

/**
 * 9. Solid Thick-Walled Shirt / Polo Collar + Snug Inner Crewneck Band
 * Eliminates the hollow dark bowl gap completely by hugging the neck & upper shoulder slope!
 */
export function createThickCollarGroup(neckRadius, collarMat, style = 'shirt') {
  const grp = new THREE.Group();

  // Snug base collar band tightly wrapping neck-torso junction
  const bandGeo = createLoftedSurface(28, 6, (t, theta) => {
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);
    const r = neckRadius * (1.03 + (1 - t) * 0.14);
    const y = -0.014 + t * 0.036;
    return { x: cos * r, y, z: sin * r * 1.04 };
  }, false, false);
  const matDouble = collarMat.clone();
  matDouble.side = THREE.DoubleSide;
  const band = new THREE.Mesh(bandGeo, matDouble);
  band.castShadow = true;
  grp.add(band);

  if (style === 'crewneck') {
    // Soft ribbed crewneck ring (for player's undershirt / casual tee — 100% closed, zero gap!)
    const rib = new THREE.Mesh(new THREE.TorusGeometry(neckRadius * 1.04, 0.010, 10, 28), collarMat);
    rib.rotation.x = Math.PI / 2;
    rib.position.y = 0.012;
    rib.castShadow = true;
    grp.add(rib);
    return grp;
  }

  // Folded outer shirt / polo collar flaps sitting snugly over shoulders with realistic folded lip
  const radialSegs = 28;
  const heightSegs = 8;
  const positions = [];
  const uvs = [];
  const indices = [];
  const gap = style === 'polo' ? 0.24 : 0.28;
  const startTheta = Math.PI / 2 + gap;
  const sweep = Math.PI * 2 - gap * 2;
  const stride = radialSegs + 1;

  for (let iy = 0; iy <= heightSegs; iy++) {
    const t = iy / heightSegs; // 0 = inner base, 0.5 = folded ridge top, 1.0 = outer folded collar tip resting on shoulder!
    for (let ix = 0; ix < stride; ix++) {
      const u = ix / radialSegs;
      const theta = startTheta + u * sweep;
      const cos = Math.cos(theta);
      const sin = Math.sin(theta);

      const backHeight = (1 - sin) * 0.008;
      let r, y;
      if (t <= 0.5) {
        // Rise up hugging neck
        const a = t / 0.5;
        r = neckRadius * (1.02 + a * 0.06);
        y = -0.005 + a * (0.036 + backHeight);
      } else {
        // Fold outward and downward cleanly onto upper chest/shoulders!
        const a = (t - 0.5) / 0.5;
        const pointExtra = sin > 0.25 ? (sin - 0.25) * 0.022 * a : 0;
        r = neckRadius * (1.08 + a * 0.34);
        y = (0.031 + backHeight) - a * (0.034 + pointExtra);
      }

      positions.push(cos * r, y, sin * r * 1.03);
      uvs.push(u, t);
    }
  }

  for (let iy = 0; iy < heightSegs; iy++) {
    for (let ix = 0; ix < radialSegs; ix++) {
      const a = iy * stride + ix;
      const b = a + 1;
      const c = (iy + 1) * stride + ix;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const foldGeo = new THREE.BufferGeometry();
  foldGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  foldGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  foldGeo.setIndex(indices);
  foldGeo.computeVertexNormals();

  const foldMesh = new THREE.Mesh(foldGeo, matDouble);
  foldMesh.castShadow = true;
  foldMesh.receiveShadow = true;
  grp.add(foldMesh);

  return grp;
}

/**
 * 9b. Bespoke 3D Hoodie Hood, Ribbed Collar & Front Drawstrings (Kişi 5 — Rose-Pink Hoodie!)
 */
export function createHoodieDetailsGroup(neckRadius, torsoH, chestD, hoodieMat) {
  const grp = new THREE.Group();
  const matDouble = hoodieMat.clone();
  matDouble.side = THREE.DoubleSide;

  // 1. Thick soft hoodie collar wrapping smoothly around the neck base (zero gap!)
  const collarRing = new THREE.Mesh(new THREE.TorusGeometry(neckRadius * 1.18, 0.020, 14, 32), hoodieMat);
  collarRing.rotation.x = Math.PI / 2;
  collarRing.scale.set(1.04, 1.12, 0.92);
  collarRing.position.set(0, torsoH - 0.008, -0.004);
  collarRing.castShadow = true;
  grp.add(collarRing);

  // 2. Sculpted 3D folded fabric hood resting naturally behind the neck & upper back!
  const hoodGeo = createLoftedSurface(24, 14, (t, theta) => {
    // Draped hood pouch resting from upper back (y = torsoH - 0.14) up to collar rim (y = torsoH + 0.03)
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);
    const y = (torsoH - 0.135) + t * 0.165;
    const widthProfile = Math.sin(t * Math.PI * 0.88) * 0.115 + 0.032;
    const depthProfile = Math.sin(t * Math.PI * 0.85) * 0.056 + 0.016;
    const fold = Math.sin(t * 14 + theta * 2) * 0.004;
    const x = cos * (widthProfile + fold);
    const z = -chestD * 0.44 - Math.max(0, -sin) * depthProfile - 0.012 + (1 - t) * 0.015;
    return { x, y, z };
  });
  const hoodMesh = new THREE.Mesh(hoodGeo, matDouble);
  hoodMesh.castShadow = true;
  hoodMesh.receiveShadow = true;
  grp.add(hoodMesh);

  // 3. Twin cream cotton hoodie drawstrings with brushed silver aglets hanging in front (+Z)
  const cordMat = new THREE.MeshStandardMaterial({ color: 0xf4f0e8, roughness: 0.88 });
  const agletMat = new THREE.MeshStandardMaterial({ color: 0xc8ccd2, roughness: 0.25, metalness: 0.85 });

  for (const side of [-1, 1]) {
    const startZ = chestD * 0.46 + 0.024;
    const cordCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.028, torsoH - 0.016, startZ - 0.010),
      new THREE.Vector3(side * 0.034, torsoH - 0.078, startZ + 0.008),
      new THREE.Vector3(side * 0.030, torsoH - 0.145, startZ + 0.006),
      new THREE.Vector3(side * 0.032, torsoH - 0.195, startZ + 0.004),
    ]);
    const cord = new THREE.Mesh(new THREE.TubeGeometry(cordCurve, 10, 0.0034, 6, false), cordMat);
    cord.castShadow = true;
    grp.add(cord);

    const aglet = new THREE.Mesh(new THREE.CylinderGeometry(0.0042, 0.0042, 0.016, 8), agletMat);
    aglet.position.set(side * 0.032, torsoH - 0.203, startZ + 0.004);
    grp.add(aglet);
  }

  // 4. Subtle front kangaroo pocket contour on lower abdomen of hoodie
  const pocketGeo = new THREE.BoxGeometry(0.21, 0.11, 0.022);
  const pocket = new THREE.Mesh(pocketGeo, hoodieMat);
  pocket.position.set(0, torsoH * 0.22, chestD * 0.46 + 0.014);
  pocket.castShadow = true;
  grp.add(pocket);

  return grp;
}

/**
 * 10. Sculpted Pelvis & Upper Trouser/Sweatpant Seat
 */
export function createSculptedPelvisGeometry(hipW, hipD, isRelaxed = false) {
  const extra = isRelaxed ? 1.07 : 1.0;
  return createLoftedSurface(32, 16, (t, theta) => {
    const y = -0.115 + t * 0.255;
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);

    const bottomCap = t < 0.10 ? Math.sin((t / 0.10) * Math.PI * 0.5) : 1.0;
    const waistTaper = t > 0.62 ? 1 - ((t - 0.62) / 0.38) * 0.11 : 1.0;
    const rx = hipW * 0.545 * extra * bottomCap * waistTaper;
    const rz = hipD * 0.565 * extra * bottomCap * (0.95 + 0.08 * Math.sin(t * Math.PI));

    const p = 2.35;
    let x = Math.sign(cos) * Math.pow(Math.abs(cos), 2 / p) * rx;
    let z = Math.sign(sin) * Math.pow(Math.abs(sin), 2 / p) * rz;

    if (sin < -0.15) {
      const glute = Math.exp(-Math.pow((t - 0.38) / 0.26, 2)) * (-sin) * 0.015;
      z -= glute;
    }

    return { x, y, z };
  });
}

/**
 * 11. Anatomical Tapered Limb Segment with organic muscle/cloth drape (non-tubular!)
 */
export function createAnatomicalLimbGeometry(length, rTop, rMid, rBot, profileType = 'arm') {
  const capTopLen = profileType === 'upperArm' ? rTop * 0.44 : profileType === 'thigh' ? rTop * 0.52 : rTop * 0.64;
  const capBotLen = profileType === 'thigh' || profileType === 'shin' ? rBot * 0.62 : rBot * 0.58;
  const totalLen = length + capTopLen + capBotLen;

  return createLoftedSurface(24, 20, (t, theta) => {
    const y = -length - capBotLen + t * totalLen;
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);
    const u = -y / length;

    let r;
    if (u < 0) {
      const capFrac = Math.min(1, (-y) / (-capTopLen));
      r = rTop * Math.sqrt(Math.max(0.001, 1 - capFrac * capFrac));
    } else if (u > 1) {
      const capFrac = Math.min(1, (y + length) / (-capBotLen));
      r = rBot * Math.sqrt(Math.max(0.001, 1 - capFrac * capFrac));
    } else {
      const baseLinear = rTop * (1 - u) + rBot * u;
      let swell = 0;
      if (profileType === 'upperArm') {
        swell = Math.exp(-Math.pow((u - 0.18) / 0.22, 2)) * (rMid - baseLinear) * 0.65
          + Math.exp(-Math.pow((u - 0.48) / 0.28, 2)) * (rMid - baseLinear);
      } else if (profileType === 'forearm') {
        swell = Math.exp(-Math.pow((u - 0.26) / 0.26, 2)) * (rMid - baseLinear);
      } else if (profileType === 'thigh') {
        swell = Math.exp(-Math.pow((u - 0.34) / 0.34, 2)) * (rMid - baseLinear);
      } else if (profileType === 'shin') {
        swell = Math.exp(-Math.pow((u - 0.30) / 0.26, 2)) * (rMid - baseLinear);
      }
      r = baseLinear + swell;
    }

    let rx = r;
    let rz = r;
    if (profileType === 'forearm' && u > 0.65 && u <= 1.0) {
      rx *= 1.12;
      rz *= 0.84;
    } else if (profileType === 'thigh' || profileType === 'shin') {
      rz *= 1.06;
      const crease = Math.pow(Math.abs(sin), 10) * 0.0038 * (u > 0.08 && u < 0.94 ? 1 : 0);
      rz += crease;
    }

    // Soft organic fabric wrinkles around elbow/knee bends
    const fold = (u > 0.12 && u < 0.88)
      ? (Math.sin(u * 16.0 + theta * 2.0) * 0.0016 + Math.cos(u * 9.0 - theta * 3.0) * 0.0012)
      : 0;

    return {
      x: cos * (rx + fold),
      y,
      z: sin * (rz + fold),
    };
  });
}

/**
 * 12. Sculpted Anatomical Hand (palm + 5 articulated multi-phalanx curved fingers)
 */
export function createSculptedHandGroup(side, skinMat, pose = 'clasp') {
  const hand = new THREE.Group();

  const palmGeo = createLoftedSurface(18, 10, (t, theta) => {
    const y = -0.088 + t * 0.094;
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);
    const u = 1 - t;
    const endCap = t < 0.1 ? Math.sin((t / 0.1) * Math.PI * 0.5) : t > 0.92 ? Math.sin(((1 - t) / 0.08) * Math.PI * 0.5) : 1.0;
    const width = (0.028 + Math.sin(u * Math.PI * 0.82) * 0.015) * endCap;
    const thick = (0.0145 + Math.exp(-Math.pow((u - 0.35) / 0.3, 2)) * 0.004) * endCap;
    return { x: cos * thick, y, z: sin * width };
  });
  const palm = new THREE.Mesh(palmGeo, skinMat);
  palm.castShadow = true;
  palm.receiveShadow = true;
  hand.add(palm);

  const inward = -side;
  const fingerSpecs = [
    { name: 'index', z: 0.028, len: 0.068, r: 0.0084 },
    { name: 'middle', z: 0.010, len: 0.075, r: 0.0086 },
    { name: 'ring', z: -0.009, len: 0.070, r: 0.0081 },
    { name: 'pinky', z: -0.026, len: 0.056, r: 0.0072 },
  ];

  const makeFingerSeg = (len, rTop, rBot) =>
    createAnatomicalLimbGeometry(len, rTop, (rTop + rBot) * 0.52, rBot, 'arm');

  const fingerJoints = [];

  fingerSpecs.forEach((f, idx) => {
    const knuckle = new THREE.Group();
    knuckle.position.set(0, -0.084, f.z);

    let curl1 = 0.28, curl2 = 0.36, splay = 0;
    if (pose === 'clasp') {
      curl1 = idx >= 2 ? 0.88 : 0.68;
      curl2 = idx >= 2 ? 1.05 : 0.82;
    } else if (pose === 'mendil') {
      if (idx === 0) { curl1 = 0.92; curl2 = 0.88; }
      else if (idx === 1) { curl1 = 0.72; curl2 = 0.74; }
      else { curl1 = 0.25 + idx * 0.05; curl2 = 0.32; splay = -0.14 * (idx - 1); }
    } else {
      curl1 = 0.32 + idx * 0.06;
      curl2 = 0.42 + idx * 0.05;
    }

    knuckle.rotation.z = inward * curl1;
    knuckle.rotation.x = splay;

    const seg1Len = f.len * 0.56;
    const seg2Len = f.len * 0.44;
    const seg1 = new THREE.Mesh(makeFingerSeg(seg1Len, f.r, f.r * 0.88), skinMat);
    seg1.castShadow = true;
    knuckle.add(seg1);

    const midJoint = new THREE.Group();
    midJoint.position.y = -seg1Len;
    midJoint.rotation.z = inward * curl2;
    const seg2 = new THREE.Mesh(makeFingerSeg(seg2Len, f.r * 0.86, f.r * 0.68), skinMat);
    seg2.castShadow = true;
    midJoint.add(seg2);
    knuckle.add(midJoint);

    hand.add(knuckle);
    fingerJoints.push({ knuckle, midJoint, baseCurl1: curl1, inward });
  });

  const thumbRoot = new THREE.Group();
  thumbRoot.position.set(inward * 0.008, -0.036, 0.033);
  if (pose === 'mendil') thumbRoot.rotation.set(0.32, inward * 0.42, inward * 0.72);
  else if (pose === 'clasp') thumbRoot.rotation.set(0.24, inward * 0.55, inward * 0.62);
  else thumbRoot.rotation.set(0.36, inward * 0.25, inward * 0.35);

  const tSeg1 = new THREE.Mesh(makeFingerSeg(0.034, 0.0105, 0.0092), skinMat);
  tSeg1.castShadow = true;
  thumbRoot.add(tSeg1);
  const tTip = new THREE.Group();
  tTip.position.y = -0.034;
  tTip.rotation.z = inward * (pose === 'mendil' ? 0.55 : 0.42);
  const tSeg2 = new THREE.Mesh(makeFingerSeg(0.026, 0.0090, 0.0074), skinMat);
  tSeg2.castShadow = true;
  tTip.add(tSeg2);
  thumbRoot.add(tTip);
  hand.add(thumbRoot);

  hand.userData.fingerJoints = fingerJoints;
  return hand;
}

/**
 * 13. Sculpted Leather Dress Shoe OR Athletic Sneaker (exact sole bottom at y = -ankleHeight)
 */
export function createSculptedShoeGroup(footLen, footWidth, ankleHeight, upperMat, soleMat, isSneaker = false) {
  const grp = new THREE.Group();
  const soleH = isSneaker ? 0.028 : 0.022;
  const zBack = -footLen * 0.26;
  const zFront = footLen * 0.74;

  const upperGeo = createLoftedSurface(22, 16, (t, theta) => {
    const z = zBack + t * (zFront - zBack);
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);

    let halfW;
    if (t < 0.14) halfW = footWidth * 0.40 * Math.sin((t / 0.14) * Math.PI * 0.5);
    else if (t < 0.65) {
      const u = (t - 0.14) / 0.51;
      halfW = footWidth * (0.40 + 0.14 * Math.sin(u * Math.PI * 0.85));
    } else {
      const u = (t - 0.65) / 0.35;
      halfW = footWidth * (isSneaker ? 0.51 : 0.48) * Math.pow(Math.max(0.002, Math.cos(u * Math.PI * 0.5)), 0.72);
    }

    let topY;
    if (t < 0.34) topY = -ankleHeight * 0.06;
    else {
      const u = (t - 0.34) / 0.66;
      topY = -ankleHeight + soleH + (isSneaker ? 0.022 : 0.016) + Math.pow(1 - u, 1.35) * (ankleHeight - soleH - 0.024);
    }

    const botY = -ankleHeight + soleH * 0.78;
    const midY = (topY + botY) * 0.5;
    const halfH = Math.max(0.004, (topY - botY) * 0.5);
    let y = midY + (sin >= 0 ? Math.pow(sin, 0.85) * halfH : -Math.pow(-sin, 0.55) * halfH);
    if (t > 0.96) y = botY + 0.015;

    return { x: -cos * halfW, y, z };
  });
  const upperMesh = new THREE.Mesh(upperGeo, upperMat);
  upperMesh.castShadow = true;
  upperMesh.receiveShadow = true;
  grp.add(upperMesh);

  const soleGeo = createLoftedSurface(20, 14, (t, theta) => {
    const z = (zBack - 0.005) + t * (footLen + 0.012);
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);

    let halfW;
    if (t < 0.12) halfW = footWidth * 0.42 * Math.sin((t / 0.12) * Math.PI * 0.5);
    else if (t < 0.66) {
      const u = (t - 0.12) / 0.54;
      halfW = footWidth * (0.42 + 0.13 * Math.sin(u * Math.PI * 0.85));
    } else {
      const u = (t - 0.66) / 0.34;
      halfW = footWidth * 0.51 * Math.pow(Math.max(0.002, Math.cos(u * Math.PI * 0.5)), 0.72);
    }

    const isArch = !isSneaker && t > 0.28 && t < 0.46;
    const archLift = isArch ? Math.sin(((t - 0.28) / 0.18) * Math.PI) * 0.007 : 0;
    const botY = -ankleHeight + archLift;
    const topY = -ankleHeight + soleH;
    const y = sin >= 0 ? topY : botY;

    return { x: -cos * halfW, y, z };
  });
  const soleMesh = new THREE.Mesh(soleGeo, soleMat);
  soleMesh.castShadow = true;
  soleMesh.receiveShadow = true;
  grp.add(soleMesh);

  return { group: grp, zHeel: zBack, zToe: zFront, soleBottomY: -ankleHeight };
}
