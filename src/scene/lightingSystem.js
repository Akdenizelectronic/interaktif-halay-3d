import * as THREE from 'three';

export const LIGHTING_PRESETS = {
  daylight: {
    id: 'daylight',
    label: 'Öğle Gün Işığı',
    exposure: 1.08,
    bgColor: 0xdce4ee,
    fogColor: 0xe6e2d8,
    fogDensity: 0.0062,
    sunPos: new THREE.Vector3(-25.5, 13.8, -4.5),
    sunTarget: new THREE.Vector3(0.4, 0.6, 0.6),
    sunColor: 0xfff6e5,
    sunIntensity: 4.2,
    hemiSky: 0xdbe9ff,
    hemiGround: 0x8f6c48,
    hemiIntensity: 1.08,
    windowFillColor: 0xe5f0ff,
    windowFillIntensity: 1.55,
    bounceColor: 0xffddb6,
    bounceIntensity: 0.80,
    rimColor: 0xf4f7ff,
    rimIntensity: 0.48,
    skyTop: 0x72a6e3,
    skyHorizon: 0xfcf4e6,
    skyGround: 0xd2c4b0,
    skyGlow: 0xfff5d4,
    skyGlowStrength: 1.15,
    shaftColor: 0xfff6e0,
    shaftOpacity: 0.115,
    dustColor: 0xfff8e6,
    dustOpacity: 0.16,
    sconceIntensity: 0.45,
  },
  goldenHour: {
    id: 'goldenHour',
    label: 'Altın Saat',
    exposure: 1.12,
    bgColor: 0xc98b5b,
    fogColor: 0xd8a87e,
    fogDensity: 0.0085,
    sunPos: new THREE.Vector3(-27.0, 7.6, -5.2),
    sunTarget: new THREE.Vector3(1.2, 0.85, 0.8),
    sunColor: 0xffa756,
    sunIntensity: 4.9,
    hemiSky: 0xffcba0,
    hemiGround: 0x694225,
    hemiIntensity: 0.74,
    windowFillColor: 0xffb978,
    windowFillIntensity: 1.35,
    bounceColor: 0xff9d52,
    bounceIntensity: 1.02,
    rimColor: 0x7a8ec2,
    rimIntensity: 0.45,
    skyTop: 0x4b5c8a,
    skyHorizon: 0xffa659,
    skyGround: 0x8f5b3a,
    skyGlow: 0xffb866,
    skyGlowStrength: 1.85,
    shaftColor: 0xffb366,
    shaftOpacity: 0.165,
    dustColor: 0xffd099,
    dustOpacity: 0.21,
    sconceIntensity: 1.35,
  },
  cinematicDim: {
    id: 'cinematicDim',
    label: 'Loş Sinematik Salon',
    exposure: 1.04,
    bgColor: 0x10141d,
    fogColor: 0x181c26,
    fogDensity: 0.0105,
    sunPos: new THREE.Vector3(-25.0, 10.6, -3.8),
    sunTarget: new THREE.Vector3(0.4, 0.7, 0.4),
    sunColor: 0x99bce8,
    sunIntensity: 2.45,
    hemiSky: 0x44587a,
    hemiGround: 0x3b2a1c,
    hemiIntensity: 0.50,
    windowFillColor: 0x7ba5dc,
    windowFillIntensity: 1.05,
    bounceColor: 0xffb066,
    bounceIntensity: 1.45,
    rimColor: 0xffc688,
    rimIntensity: 0.98,
    skyTop: 0x131d33,
    skyHorizon: 0x385078,
    skyGround: 0x19202e,
    skyGlow: 0x8fb5e8,
    skyGlowStrength: 0.95,
    shaftColor: 0x9abbe8,
    shaftOpacity: 0.13,
    dustColor: 0xd0e2ff,
    dustOpacity: 0.15,
    sconceIntensity: 2.4,
  },
};

/**
 * Physically based architectural lighting rig calibrated for the 26m x 20m x 6m hall
 * with 4096x4096 crisp PCFSoftShadowMap and fine contact-shadow tuning.
 */
export class LightingSystem {
  constructor(scene, renderer, roomIBL, skyUniforms, sconceGlowMat = null) {
    this.scene = scene;
    this.renderer = renderer;
    this.roomIBL = roomIBL;
    this.skyUniforms = skyUniforms;
    this.sconceGlowMat = sconceGlowMat;
    this.currentPresetId = 'daylight';

    // 1. Primary Sun / Window Directional Key Light (4096px high-res PCFSoftShadowMap)
    this.sunLight = new THREE.DirectionalLight(0xfff6e5, 4.2);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(4096, 4096);
    this.sunLight.shadow.camera.near = 6;
    this.sunLight.shadow.camera.far = 52;
    const d = 11.8;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.00022;
    this.sunLight.shadow.normalBias = 0.018;
    this.sunLight.shadow.radius = 2.2;
    scene.add(this.sunLight);
    scene.add(this.sunLight.target);

    // 2. Hemisphere architectural bounce
    this.hemiLight = new THREE.HemisphereLight(0xdbe9ff, 0x8f6c48, 1.08);
    this.hemiLight.position.set(0, 6, 0);
    scene.add(this.hemiLight);

    // 3. Window aperture soft diffuse area fill
    this.windowFill = new THREE.PointLight(0xe5f0ff, 22, 32, 1.35);
    this.windowFill.position.set(-10.8, 3.2, 0.0);
    scene.add(this.windowFill);

    // 4. Warm central hall bounce light illuminating dancers, faces & coffee table
    this.bounceLight = new THREE.PointLight(0xffddb6, 8, 22, 1.45);
    this.bounceLight.position.set(0.2, 1.6, 3.2);
    scene.add(this.bounceLight);

    // 5. Subtle opposite-side architectural fill / silhouette rim light
    this.rimLight = new THREE.DirectionalLight(0xf4f7ff, 0.48);
    this.rimLight.position.set(10.5, 5.2, 7.5);
    this.rimLight.target.position.set(0, 1.1, -0.8);
    scene.add(this.rimLight);
    scene.add(this.rimLight.target);

    this.fog = new THREE.FogExp2(0xe6e2d8, 0.0062);
    scene.fog = this.fog;

    this.applyPreset('daylight');
  }

  applyPreset(presetId) {
    const cfg = LIGHTING_PRESETS[presetId] || LIGHTING_PRESETS.daylight;
    this.currentPresetId = cfg.id;

    this.renderer.toneMappingExposure = cfg.exposure;
    this.scene.background = new THREE.Color(cfg.bgColor);
    this.fog.color.setHex(cfg.fogColor);
    this.fog.density = cfg.fogDensity;

    this.sunLight.position.copy(cfg.sunPos);
    this.sunLight.target.position.copy(cfg.sunTarget);
    this.sunLight.target.updateMatrixWorld();
    this.sunLight.color.setHex(cfg.sunColor);
    this.sunLight.intensity = cfg.sunIntensity;

    this.hemiLight.color.setHex(cfg.hemiSky);
    this.hemiLight.groundColor.setHex(cfg.hemiGround);
    this.hemiLight.intensity = cfg.hemiIntensity;

    this.windowFill.color.setHex(cfg.windowFillColor);
    this.windowFill.intensity = cfg.windowFillIntensity * 18.0;

    this.bounceLight.color.setHex(cfg.bounceColor);
    this.bounceLight.intensity = cfg.bounceIntensity * 8.5;

    this.rimLight.color.setHex(cfg.rimColor);
    this.rimLight.intensity = cfg.rimIntensity;

    if (this.skyUniforms) {
      this.skyUniforms.uTopColor.value.setHex(cfg.skyTop);
      this.skyUniforms.uHorizonColor.value.setHex(cfg.skyHorizon);
      this.skyUniforms.uGroundColor.value.setHex(cfg.skyGround);
      this.skyUniforms.uSunGlowColor.value.setHex(cfg.skyGlow);
      this.skyUniforms.uSunGlowStrength.value = cfg.skyGlowStrength;
    }

    if (this.sconceGlowMat && cfg.sconceIntensity !== undefined) {
      this.sconceGlowMat.emissiveIntensity = cfg.sconceIntensity;
    }

    this.scene.environment = this.roomIBL.generate(cfg.id);
    return cfg;
  }

  getSunDirection() {
    return new THREE.Vector3()
      .subVectors(this.sunLight.target.position, this.sunLight.position)
      .normalize();
  }
}
