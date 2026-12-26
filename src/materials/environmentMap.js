import * as THREE from 'three';

/**
 * Procedural Architectural Room Environment Map (IBL) via PMREMGenerator.
 * Matches the expanded 26m x 20m x 6m architectural hall with 5 illuminated window bays on -X.
 */
export class ProceduralRoomIBL {
  constructor(renderer) {
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.pmrem.compileEquirectangularShader();
    this.currentTarget = null;
  }

  generate(preset = 'daylight') {
    const envScene = new THREE.Scene();

    const configs = {
      daylight: {
        bg: 0x3b3833,
        wall: 0xbab3a6,
        floor: 0x7a593b,
        ceiling: 0xd4cfc6,
        windowColor: 0xfff8ee,
        windowIntensity: 7.8,
        sunPatchColor: 0xfff2d6,
        sunPatchIntensity: 2.6,
        fillLight: 0xdce8ff,
        fillIntensity: 1.4,
      },
      goldenHour: {
        bg: 0x2f2118,
        wall: 0x9f7f63,
        floor: 0x6b4527,
        ceiling: 0xb69579,
        windowColor: 0xffb366,
        windowIntensity: 9.2,
        sunPatchColor: 0xff9f45,
        sunPatchIntensity: 3.4,
        fillLight: 0x6f7ea8,
        fillIntensity: 0.9,
      },
      cinematicDim: {
        bg: 0x10131a,
        wall: 0x3a3f4a,
        floor: 0x2e231a,
        ceiling: 0x323742,
        windowColor: 0x99bae8,
        windowIntensity: 4.2,
        sunPatchColor: 0x6d93c8,
        sunPatchIntensity: 1.4,
        fillLight: 0x5c4838,
        fillIntensity: 0.72,
      },
    };

    const cfg = configs[preset] || configs.daylight;
    envScene.background = new THREE.Color(cfg.bg);

    // Room shell (26 x 6 x 20) rendered from inside
    const roomMat = new THREE.MeshStandardMaterial({
      color: cfg.wall,
      roughness: 0.9,
      metalness: 0.0,
      side: THREE.BackSide,
    });
    const roomBox = new THREE.Mesh(new THREE.BoxGeometry(26, 6, 20), roomMat);
    roomBox.position.set(0, 3.0, 0);
    envScene.add(roomBox);

    // Floor bounce plane
    const floorMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(26, 20),
      new THREE.MeshBasicMaterial({ color: cfg.floor })
    );
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.y = 0.02;
    envScene.add(floorMesh);

    // Ceiling bounce plane
    const ceilingMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(26, 20),
      new THREE.MeshBasicMaterial({ color: cfg.ceiling })
    );
    ceilingMesh.rotation.x = Math.PI / 2;
    ceilingMesh.position.y = 5.98;
    envScene.add(ceilingMesh);

    // 5 Tall Floor-to-Ceiling Window Emissive Light Panels on -X wall (x = -12.92)
    const winColor = new THREE.Color(cfg.windowColor).multiplyScalar(cfg.windowIntensity);
    const winMat = new THREE.MeshBasicMaterial({ color: winColor });
    const bayPositions = [-6.4, -3.2, 0.0, 3.2, 6.4];
    for (const bz of bayPositions) {
      const panel = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 4.95), winMat);
      panel.rotation.y = Math.PI / 2;
      panel.position.set(-12.92, 2.85, bz);
      envScene.add(panel);
    }

    // Bright sunlit bounce patch projected onto the parquet floor
    const patchColor = new THREE.Color(cfg.sunPatchColor).multiplyScalar(cfg.sunPatchIntensity);
    const sunPatch = new THREE.Mesh(
      new THREE.PlaneGeometry(10.5, 13.5),
      new THREE.MeshBasicMaterial({ color: patchColor })
    );
    sunPatch.rotation.x = -Math.PI / 2;
    sunPatch.position.set(-3.0, 0.04, 0.2);
    envScene.add(sunPatch);

    const hemi = new THREE.HemisphereLight(cfg.fillLight, cfg.floor, cfg.fillIntensity);
    envScene.add(hemi);

    const newTarget = this.pmrem.fromScene(envScene, 0.028);

    envScene.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) obj.material.dispose();
    });

    if (this.currentTarget) {
      this.currentTarget.dispose();
    }
    this.currentTarget = newTarget;
    return newTarget.texture;
  }

  dispose() {
    if (this.currentTarget) this.currentTarget.dispose();
    this.pmrem.dispose();
  }
}
