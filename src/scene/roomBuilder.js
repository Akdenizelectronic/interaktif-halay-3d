import * as THREE from 'three';

export const ROOM_DIMS = {
  width: 26,   // X: -13 .. +13
  depth: 20,   // Z: -10 .. +10
  height: 6.0, // Y: 0 .. 6.0
};

// 5 monumental floor-to-ceiling architectural window bays along -X wall (x = -13)
export const WINDOW_BAYS = [
  { z: -6.4, width: 2.5, bottom: 0.26, top: 5.34 },
  { z: -3.2, width: 2.5, bottom: 0.26, top: 5.34 },
  { z: 0.0, width: 2.5, bottom: 0.26, top: 5.34 },
  { z: 3.2, width: 2.5, bottom: 0.26, top: 5.34 },
  { z: 6.4, width: 2.5, bottom: 0.26, top: 5.34 },
];

/**
 * Builds the spacious 26m x 20m x 6m architectural hall with herringbone oak parquet,
 * textured matte plaster walls, sculpted baseboards, stepped crown molding, pilasters,
 * structural ceiling beams, and 5 floor-to-ceiling windows with exterior sky backdrop.
 */
export function buildArchitecturalRoom(textures) {
  const roomGroup = new THREE.Group();
  roomGroup.name = 'ArchitecturalHall';

  const { width: W, depth: D, height: H } = ROOM_DIMS;
  const halfW = W / 2; // 13
  const halfD = D / 2; // 10

  // --- Materials ---
  const floorMat = new THREE.MeshPhysicalMaterial({
    map: textures.parquet.map,
    normalMap: textures.parquet.normalMap,
    normalScale: new THREE.Vector2(0.82, 0.82),
    roughnessMap: textures.parquet.roughnessMap,
    roughness: 1.0,
    metalness: 0.0,
    clearcoat: 0.14, // Natural satin-oiled wood instead of shiny plastic lacquer
    clearcoatRoughness: 0.44,
    reflectivity: 0.48,
    envMapIntensity: 0.85,
  });

  const plasterMat = new THREE.MeshStandardMaterial({
    map: textures.plaster.map,
    normalMap: textures.plaster.normalMap,
    normalScale: new THREE.Vector2(0.42, 0.42),
    roughnessMap: textures.plaster.roughnessMap,
    roughness: 1.0,
    metalness: 0.0,
    envMapIntensity: 0.65,
  });

  const ceilingMat = new THREE.MeshStandardMaterial({
    color: 0xeeeae1,
    normalMap: textures.plaster.normalMap,
    normalScale: new THREE.Vector2(0.2, 0.2),
    roughness: 0.92,
    metalness: 0.0,
    envMapIntensity: 0.55,
  });

  const trimMat = new THREE.MeshStandardMaterial({
    color: 0xebe6dc,
    roughness: 0.46,
    metalness: 0.02,
    envMapIntensity: 0.7,
  });

  const mullionMat = new THREE.MeshStandardMaterial({
    color: 0x262523,
    roughness: 0.38,
    metalness: 0.65,
    envMapIntensity: 1.0,
  });

  const sillMat = new THREE.MeshStandardMaterial({
    color: 0xd9d2c5,
    roughness: 0.45,
    metalness: 0.02,
    envMapIntensity: 0.75,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xdff0ff,
    transparent: true,
    opacity: 0.14,
    roughness: 0.05,
    metalness: 0.05,
    reflectivity: 0.9,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    depthWrite: false,
  });

  // --- 1. Herringbone Parquet Floor (y = 0) ---
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D, 1, 1), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0;
  floor.receiveShadow = true;
  floor.name = 'ParquetFloor';
  roomGroup.add(floor);

  // --- 2. Solid Walls (Back -Z, Right +X, Front +Z) ---
  const wallThickness = 0.46;

  const backWall = new THREE.Mesh(new THREE.BoxGeometry(W + wallThickness * 2, H, wallThickness), plasterMat);
  backWall.position.set(0, H / 2, -halfD - wallThickness / 2);
  backWall.receiveShadow = true;
  backWall.castShadow = true;
  roomGroup.add(backWall);

  // Architectural wall pilasters on back wall (-Z)
  for (const px of [-8.8, -4.4, 0, 4.4, 8.8]) {
    const pilaster = new THREE.Mesh(new THREE.BoxGeometry(0.36, H - 0.4, 0.08), plasterMat);
    pilaster.position.set(px, H / 2, -halfD + 0.04);
    pilaster.receiveShadow = true;
    pilaster.castShadow = true;
    roomGroup.add(pilaster);
  }

  const rightWall = new THREE.Mesh(new THREE.BoxGeometry(wallThickness, H, D), plasterMat);
  rightWall.position.set(halfW + wallThickness / 2, H / 2, 0);
  rightWall.receiveShadow = true;
  rightWall.castShadow = true;
  roomGroup.add(rightWall);

  for (const pz of [-6.0, -2.0, 2.0, 6.0]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.08, H - 0.4, 0.36), plasterMat);
    p.position.set(halfW - 0.04, H / 2, pz);
    p.receiveShadow = true;
    p.castShadow = true;
    roomGroup.add(p);
  }

  const frontWall = new THREE.Mesh(new THREE.BoxGeometry(W + wallThickness * 2, H, wallThickness), plasterMat);
  frontWall.position.set(0, H / 2, halfD + wallThickness / 2);
  frontWall.receiveShadow = true;
  roomGroup.add(frontWall);

  for (const px of [-8.8, -4.4, 0, 4.4, 8.8]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.36, H - 0.4, 0.08), plasterMat);
    p.position.set(px, H / 2, halfD - 0.04);
    p.receiveShadow = true;
    roomGroup.add(p);
  }

  // --- 3. Left Architectural Window Wall (x = -13) with 5 Tall Apertures ---
  const winDepth = 0.48;
  const winWallCenterX = -halfW - winDepth / 2;

  const lowSpandrel = new THREE.Mesh(new THREE.BoxGeometry(winDepth, 0.26, D), plasterMat);
  lowSpandrel.position.set(winWallCenterX, 0.13, 0);
  lowSpandrel.castShadow = true;
  lowSpandrel.receiveShadow = true;
  roomGroup.add(lowSpandrel);

  const lintelH = H - 5.34;
  const upperLintel = new THREE.Mesh(new THREE.BoxGeometry(winDepth, lintelH, D), plasterMat);
  upperLintel.position.set(winWallCenterX, 5.34 + lintelH / 2, 0);
  upperLintel.castShadow = true;
  upperLintel.receiveShadow = true;
  roomGroup.add(upperLintel);

  // Masonry piers separating the 5 bays (each bay width 2.5m centered at -6.4, -3.2, 0, 3.2, 6.4)
  const pierSegments = [
    { z0: -halfD, z1: -7.65 },
    { z0: -5.15, z1: -4.45 },
    { z0: -1.95, z1: -1.25 },
    { z0: 1.25, z1: 1.95 },
    { z0: 4.45, z1: 5.15 },
    { z0: 7.65, z1: halfD },
  ];
  const openingH = 5.34 - 0.26;
  const openingMidY = 0.26 + openingH / 2;

  for (const seg of pierSegments) {
    const len = seg.z1 - seg.z0;
    const pier = new THREE.Mesh(new THREE.BoxGeometry(winDepth, openingH, len), plasterMat);
    pier.position.set(winWallCenterX, openingMidY, (seg.z0 + seg.z1) / 2);
    pier.castShadow = true;
    pier.receiveShadow = true;
    roomGroup.add(pier);
  }

  // Window frames, mullions, transoms, stone sills & glass
  for (const bay of WINDOW_BAYS) {
    const bw = bay.width;
    const bh = bay.top - bay.bottom;
    const frameX = -halfW - 0.26;

    const sill = new THREE.Mesh(new THREE.BoxGeometry(winDepth + 0.10, 0.05, bw + 0.08), sillMat);
    sill.position.set(winWallCenterX + 0.04, bay.bottom + 0.025, bay.z);
    sill.receiveShadow = true;
    sill.castShadow = true;
    roomGroup.add(sill);

    const frameThick = 0.06;
    const frameDepth = 0.09;
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(frameDepth, frameThick, bw), mullionMat);
    topBar.position.set(frameX, bay.top - frameThick / 2, bay.z);
    topBar.castShadow = true;
    roomGroup.add(topBar);

    const botBar = new THREE.Mesh(new THREE.BoxGeometry(frameDepth, frameThick, bw), mullionMat);
    botBar.position.set(frameX, bay.bottom + 0.05 + frameThick / 2, bay.z);
    botBar.castShadow = true;
    roomGroup.add(botBar);

    const leftJamb = new THREE.Mesh(new THREE.BoxGeometry(frameDepth, bh, frameThick), mullionMat);
    leftJamb.position.set(frameX, openingMidY, bay.z - bw / 2 + frameThick / 2);
    leftJamb.castShadow = true;
    roomGroup.add(leftJamb);

    const rightJamb = new THREE.Mesh(new THREE.BoxGeometry(frameDepth, bh, frameThick), mullionMat);
    rightJamb.position.set(frameX, openingMidY, bay.z + bw / 2 - frameThick / 2);
    rightJamb.castShadow = true;
    roomGroup.add(rightJamb);

    const centerMullion = new THREE.Mesh(new THREE.BoxGeometry(0.055, bh, 0.04), mullionMat);
    centerMullion.position.set(frameX, openingMidY, bay.z);
    centerMullion.castShadow = true;
    roomGroup.add(centerMullion);

    for (const ty of [1.85, 3.72]) {
      const transom = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.038, bw), mullionMat);
      transom.position.set(frameX, ty, bay.z);
      transom.castShadow = true;
      roomGroup.add(transom);
    }

    const pane = new THREE.Mesh(new THREE.PlaneGeometry(bw - 0.06, bh - 0.08), glassMat);
    pane.rotation.y = Math.PI / 2;
    pane.position.set(frameX + 0.01, openingMidY, bay.z);
    roomGroup.add(pane);
  }

  // --- 4. Defocused Realistic Exterior Courtyard, Distant Skyline & Soft Cloud Sky Backdrop ---
  const skyUniforms = {
    uTopColor: { value: new THREE.Color(0x72a6e3) },
    uHorizonColor: { value: new THREE.Color(0xfcf4e6) },
    uGroundColor: { value: new THREE.Color(0xbdb4a4) },
    uSunGlowColor: { value: new THREE.Color(0xfff5d4) },
    uSunGlowStrength: { value: 1.15 },
    uTime: { value: 0 },
  };
  const skyBackdropMat = new THREE.ShaderMaterial({
    uniforms: skyUniforms,
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uGroundColor;
      uniform vec3 uSunGlowColor;
      uniform float uSunGlowStrength;
      uniform float uTime;
      varying vec3 vWorldPos;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      void main() {
        float y = vWorldPos.y;
        float z = vWorldPos.z;
        float h = clamp((y - 1.4) / 10.5, -0.25, 1.0);

        // Smooth atmospheric sky gradient (strictly guarded against pow(0, exp) NaN!)
        vec3 col = h >= 0.0
          ? mix(uHorizonColor, uTopColor, pow(max(h, 0.0001), 0.65))
          : mix(uHorizonColor, uGroundColor, clamp(-h * 3.0, 0.0, 1.0));

        // Soft wispy defocused clouds above horizon
        if (y > 2.2) {
          float c1 = vnoise(vec2(z * 0.14 + uTime * 0.012, y * 0.32));
          float c2 = vnoise(vec2(z * 0.30 - uTime * 0.008, y * 0.65));
          float cloud = smoothstep(0.52, 0.86, c1 * 0.65 + c2 * 0.35) * smoothstep(2.2, 4.5, y);
          col = mix(col, mix(uHorizonColor, vec3(1.0, 0.98, 0.95), 0.55), cloud * 0.38);
        }

        // Distant softly blurred hills / Anatolian horizon silhouette
        float hillH = 2.15 + sin(z * 0.19) * 0.55 + sin(z * 0.43 + 1.4) * 0.28 + vnoise(vec2(z * 0.5, 1.0)) * 0.22;
        float hillMask = 1.0 - smoothstep(hillH - 0.18, hillH + 0.24, y);
        vec3 hillCol = mix(uHorizonColor, uGroundColor * 0.52, 0.62);
        col = mix(col, hillCol, hillMask * 0.72);

        // Mid-ground soft defocused courtyard foliage / cypress canopy silhouettes along lower window
        float treeH = 1.35 + sin(z * 0.85 + 0.5) * 0.32 + vnoise(vec2(z * 1.4, 2.3)) * 0.42;
        float treeMask = 1.0 - smoothstep(treeH - 0.16, treeH + 0.22, y);
        vec3 treeCol = mix(uGroundColor * 0.32, vec3(0.16, 0.21, 0.15), 0.55);
        col = mix(col, treeCol, treeMask * 0.82);

        // Soft golden/daylight solar halo outside windows
        vec2 sunPos = vec2(-2.6, 6.4);
        float d = length(vec2(z, y) - sunPos);
        float halo = exp(-d * 0.22) * uSunGlowStrength;
        col += uSunGlowColor * halo;
        col = clamp(col, vec3(0.0), vec3(8.0));

        gl_FragColor = vec4(col, 1.0);
      }
    `,
    side: THREE.DoubleSide,
  });
  const skyPlane = new THREE.Mesh(new THREE.PlaneGeometry(52, 24), skyBackdropMat);
  skyPlane.rotation.y = Math.PI / 2;
  skyPlane.position.set(-halfW - 6.5, 5.2, 0);
  roomGroup.add(skyPlane);

  // --- 5. Ceiling + Structural Architectural Plaster Beams + Recessed Downlights ---
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(W, D), ceilingMat);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = H;
  ceiling.receiveShadow = true;
  roomGroup.add(ceiling);

  for (const bz of [-6.0, -2.0, 2.0, 6.0]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(W, 0.20, 0.32), ceilingMat);
    beam.position.set(0, H - 0.10, bz);
    beam.receiveShadow = true;
    roomGroup.add(beam);
  }

  // Minimalist Architectural Brushed-Brass Wall Sconces (Duvar Aplikleri) & Recessed Ceiling Spots
  const brassFixtureMat = new THREE.MeshStandardMaterial({
    color: 0xc5a264,
    roughness: 0.30,
    metalness: 0.86,
    envMapIntensity: 1.1,
  });
  const sconceGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfff1d6,
    emissive: 0xffd296,
    emissiveIntensity: 0.65,
    roughness: 0.35,
  });

  const addWallSconce = (x, y, z, rotY) => {
    const grp = new THREE.Group();
    grp.position.set(x, y, z);
    grp.rotation.y = rotY;
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.02, 16), brassFixtureMat);
    plate.rotation.x = Math.PI / 2;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.025, 0.09), brassFixtureMat);
    arm.position.z = 0.045;
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.36, 16), sconceGlowMat);
    tube.position.z = 0.095;
    const capTop = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.04, 16), brassFixtureMat);
    capTop.position.set(0, 0.17, 0.095);
    const capBot = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.04, 16), brassFixtureMat);
    capBot.position.set(0, -0.17, 0.095);
    grp.add(plate, arm, tube, capTop, capBot);
    roomGroup.add(grp);
  };

  // Mount architectural sconces symmetrically along back wall pilasters & right wall pilasters
  for (const sx of [-4.4, 0, 4.4]) {
    addWallSconce(sx, 2.75, -halfD + 0.08, 0);
  }
  for (const sz of [-2.0, 2.0]) {
    addWallSconce(halfW - 0.08, 2.75, sz, -Math.PI / 2);
  }

  // Subtle recessed architectural ceiling downlight trim rings
  const spotTrimGeo = new THREE.TorusGeometry(0.095, 0.016, 10, 24);
  const spotLensGeo = new THREE.CircleGeometry(0.085, 20);
  for (const sx of [-6.5, 0, 6.5]) {
    for (const sz of [-4.0, 0, 4.0]) {
      const trim = new THREE.Mesh(spotTrimGeo, brassFixtureMat);
      trim.rotation.x = Math.PI / 2;
      trim.position.set(sx, H - 0.008, sz);
      const lens = new THREE.Mesh(spotLensGeo, sconceGlowMat);
      lens.rotation.x = Math.PI / 2;
      lens.position.set(sx, H - 0.012, sz);
      roomGroup.add(trim, lens);
    }
  }

  // --- 6. Sculpted Stepped Baseboards (Süpürgelik) ---
  const addBaseboard = (len, x, z, rotY) => {
    const grp = new THREE.Group();
    const lower = new THREE.Mesh(new THREE.BoxGeometry(len, 0.14, 0.028), trimMat);
    lower.position.set(0, 0.07, 0.014);
    lower.receiveShadow = true;
    lower.castShadow = true;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(len, 0.025, 0.036), trimMat);
    cap.position.set(0, 0.148, 0.018);
    cap.receiveShadow = true;
    grp.add(lower, cap);
    grp.position.set(x, 0, z);
    grp.rotation.y = rotY;
    roomGroup.add(grp);
  };

  addBaseboard(W, 0, -halfD, 0);
  addBaseboard(W, 0, halfD, Math.PI);
  addBaseboard(D, halfW, 0, -Math.PI / 2);
  addBaseboard(D, -halfW, 0, Math.PI / 2);

  // --- 7. Stepped Ceiling Crown Molding (Kartonpiyer) ---
  const addCornice = (len, x, z, rotY) => {
    const grp = new THREE.Group();
    const step1 = new THREE.Mesh(new THREE.BoxGeometry(len, 0.22, 0.055), trimMat);
    step1.position.set(0, H - 0.11, 0.028);
    const step2 = new THREE.Mesh(new THREE.BoxGeometry(len, 0.10, 0.135), trimMat);
    step2.position.set(0, H - 0.05, 0.068);
    const step3 = new THREE.Mesh(new THREE.BoxGeometry(len, 0.042, 0.21), trimMat);
    step3.position.set(0, H - 0.021, 0.105);
    grp.add(step1, step2, step3);
    grp.position.set(x, 0, z);
    grp.rotation.y = rotY;
    roomGroup.add(grp);
  };

  addCornice(W, 0, -halfD, 0);
  addCornice(W, 0, halfD, Math.PI);
  addCornice(D, halfW, 0, -Math.PI / 2);
  addCornice(D, -halfW, 0, Math.PI / 2);

  return {
    group: roomGroup,
    skyUniforms,
    sconceGlowMat,
    floorMat,
    plasterMat,
  };
}
