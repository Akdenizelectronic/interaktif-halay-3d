import * as THREE from 'three';
import './ui/hud.css';

import {
  createHerringboneParquetTextures,
  createPlasterWallTextures,
  createSkinMicroTextures,
  createMendilTextures,
  createContactShadowTexture,
  createWalnutWoodTextures,
  createDrumheadTexture,
} from './materials/proceduralTextures.js';
import { ProceduralRoomIBL } from './materials/environmentMap.js';
import { buildArchitecturalRoom } from './scene/roomBuilder.js';
import { LightingSystem } from './scene/lightingSystem.js';
import { AtmosphericEffects } from './scene/atmosphere.js';
import { CoffeeTableButton } from './scene/coffeeTableButton.js';
import { CameraDirector } from './scene/cameraDirector.js';
import { CinematicPostProcessor } from './scene/postProcessing.js';
import { DANCER_PROFILES } from './characters/dancerProfiles.js';
import { buildDancerRig } from './characters/dancerBuilder.js';
import { MendilClothSimulation } from './characters/mendilCloth.js';
import {
  loadDefaultDancerFaces,
  applyPhotoFaceToDancer,
  updateDancerFaceAdjustment,
} from './characters/faceTextureMapper.js';
import { GlbAvatarManager } from './characters/glbAvatarLoader.js';
import { MusiciansEnsemble } from './characters/musicians.js';
import { PlayerController } from './characters/playerController.js';
import { HalayChoreography } from './animation/halayChoreography.js';
import { HalayMusicEngine } from './audio/musicEngine.js';
import { HudController } from './ui/hud.js';

function initHalayScene() {
  const canvasRoot = document.getElementById('canvas-root');
  const hudRoot = document.getElementById('hud-root');

  // --- 1. WebGL2 Physically Based Renderer ---
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  canvasRoot.appendChild(renderer.domElement);

  const maxAnisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 16);

  // --- 2. Scene & Perspective Camera ---
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.12, 80);

  // --- 3. Procedural PBR Textures & Expanded Room IBL ---
  const roomTextures = {
    parquet: createHerringboneParquetTextures(maxAnisotropy),
    plaster: createPlasterWallTextures(maxAnisotropy),
  };
  const sharedDancerResources = {
    skinMicro: createSkinMicroTextures(Math.min(maxAnisotropy, 8)),
    contactShadowTex: createContactShadowTexture(),
    anisotropy: Math.min(maxAnisotropy, 8),
  };
  const mendilTextures = createMendilTextures(Math.min(maxAnisotropy, 8));
  const walnutTextures = createWalnutWoodTextures('#523420', [2, 2], Math.min(maxAnisotropy, 8));
  const drumheadTex = createDrumheadTexture();

  const roomIBL = new ProceduralRoomIBL(renderer);

  // --- 4. Expanded 26m x 20m x 6m Architectural Room, Lighting & Atmosphere ---
  const room = buildArchitecturalRoom(roomTextures);
  scene.add(room.group);

  const lighting = new LightingSystem(scene, renderer, roomIBL, room.skyUniforms, room.sconceGlowMat);
  const atmosphere = new AtmosphericEffects();
  scene.add(atmosphere.group);

  const initialPresetCfg = lighting.applyPreset('daylight');
  atmosphere.applyLightingPreset(initialPresetCfg, lighting.getSunDirection());

  // --- 5. Central Walnut Coffee Table & Interactive Red Start/Stop Button ---
  const coffeeTable = new CoffeeTableButton(
    walnutTextures,
    sharedDancerResources.contactShadowTex,
    new THREE.Vector3(0, 0, 3.05)
  );
  scene.add(coffeeTable.group);

  // --- 6. Five Photo-Personalized Bespoke Halay Dancers ---
  const dancersGroup = new THREE.Group();
  dancersGroup.name = 'HalayEnsemble';
  const dancers = DANCER_PROFILES.map((profile) => {
    const rig = buildDancerRig(profile, sharedDancerResources);
    dancersGroup.add(rig.rootGroup);
    return rig;
  });
  scene.add(dancersGroup);

  let faceLoadResults = [];
  loadDefaultDancerFaces(dancers).then((res) => {
    faceLoadResults = res;
  });

  // --- 7. Davulcu & Zurnacı Anatomical Musicians ---
  const musicians = new MusiciansEnsemble(sharedDancerResources, walnutTextures, drumheadTex);
  scene.add(musicians.group);

  // --- 8. Playable 6th Character ("Bizim İnsanımız") ---
  const player = new PlayerController(sharedDancerResources);
  scene.add(player.rig.rootGroup);

  // --- 9. Humanoid .GLB Avatar Retargeting Manager (Zero-404 manifest + live HUD upload) ---
  const slotRigMap = {
    kisi1: dancers[0],
    kisi2: dancers[1],
    kisi3: dancers[2],
    kisi4: dancers[3],
    kisi5: dancers[4],
    davulcu: musicians.davulcu,
    zurnaci: musicians.zurnaci,
    oyuncu: player.rig,
  };
  const glbManager = new GlbAvatarManager();
  glbManager.loadFromManifest(slotRigMap);

  // --- 10. Close Shoulder-to-Shoulder Halay Choreography (starts IDLE) & Silky Mendil ---
  const choreography = new HalayChoreography(dancers);
  choreography.update(0);

  const mendil = new MendilClothSimulation(mendilTextures);
  scene.add(mendil.mesh);
  const leaderMendilAnchor = dancers[0].rightArm.mendilAnchor;
  const initAnchorPos = new THREE.Vector3();
  leaderMendilAnchor.getWorldPosition(initAnchorPos);
  mendil.resetAtAnchor(initAnchorPos);

  // --- 11. Smart Music Engine (`halay.mp3` + Intro/Drop Spectral Flux Analyser) ---
  const musicEngine = new HalayMusicEngine();

  // --- 12. Camera Director & NaN-Safe Cinematic Post-Processing (MSAA + Sanitizer + Selective Bloom + ACES + Vignette) ---
  const cameraDirector = new CameraDirector(camera, renderer.domElement);
  const postProcessor = new CinematicPostProcessor(renderer, scene, camera, { enabled: true });

  let isHalaySessionActive = false;

  const toggleRedButtonSession = () => {
    isHalaySessionActive = !isHalaySessionActive;
    coffeeTable.triggerPress(isHalaySessionActive);
    musicEngine.playButtonClick(isHalaySessionActive);
    choreography.setActive(isHalaySessionActive);

    if (isHalaySessionActive) {
      musicEngine.start();
    } else {
      musicEngine.stop();
    }
    const st = musicEngine.getStatus();
    hud.setHalayStatus(isHalaySessionActive, st.musicPhase, st.trackName);
  };

  const hud = new HudController(hudRoot, {
    onCameraChange: (modeId) => cameraDirector.setMode(modeId),
    onBpmChange: (bpm) => choreography.setBPM(bpm),
    onLightingChange: (presetId) => {
      const cfg = lighting.applyPreset(presetId);
      atmosphere.applyLightingPreset(cfg, lighting.getSunDirection());
    },
    onJoinToggle: () => player.toggleHalayJoin(),
    onViewToggle: () => cameraDirector.togglePerspective(),
    onRedButtonTrigger: () => toggleRedButtonSession(),
    onInteractKey: () => {
      const dist = player.position.distanceTo(
        new THREE.Vector3(coffeeTable.buttonWorldPos.x, 0, coffeeTable.buttonWorldPos.z)
      );
      if ((player.state === 'FREE_WALK' && dist < 2.35) || coffeeTable.isHovered) {
        toggleRedButtonSession();
      }
    },
    onAudioFileSelected: (file) => musicEngine.loadCustomFile(file),
    onFaceFileSelected: (dancerIdx, file) => {
      const url = URL.createObjectURL(file);
      applyPhotoFaceToDancer(dancers[dancerIdx], url, null).catch(() => {});
    },
    getFaceAdjustment: (dancerIdx) => {
      const st = dancers[dancerIdx] && dancers[dancerIdx].facePhotoState;
      return st ? st.cfg : { offsetX: 0, offsetY: 0, zoom: 1 };
    },
    onFaceAdjust: (dancerIdx, patch) => {
      if (dancers[dancerIdx]) updateDancerFaceAdjustment(dancers[dancerIdx], patch);
    },
    onGlbFileSelected: async (slotKey, file) => {
      const rig = slotRigMap[slotKey];
      if (!rig) return;
      const url = URL.createObjectURL(file);
      await glbManager.attachGlbToRig(slotKey, rig, url);
    },
  });

  cameraDirector.onModeChanged = (modeId) => hud.setCameraMode(modeId);

  // --- 13. Raycaster for Hover & Click directly on 3D Red Button ---
  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();

  const updatePointerNdc = (e) => {
    const rect = renderer.domElement.getBoundingClientRect();
    pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  };

  renderer.domElement.addEventListener('pointermove', (e) => {
    updatePointerNdc(e);
    raycaster.setFromCamera(pointerNdc, camera);
    const hits = raycaster.intersectObjects(coffeeTable.interactiveMeshes, false);
    coffeeTable.isHovered = hits.length > 0;
    renderer.domElement.style.cursor = coffeeTable.isHovered ? 'pointer' : 'grab';
  });

  renderer.domElement.addEventListener('click', (e) => {
    if (cameraDirector.wasRecentDrag()) return;
    updatePointerNdc(e);
    raycaster.setFromCamera(pointerNdc, camera);
    const hits = raycaster.intersectObjects(coffeeTable.interactiveMeshes, false);
    if (hits.length > 0) {
      toggleRedButtonSession();
    }
  });

  // --- 14. Responsive Resize ---
  window.addEventListener('resize', () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    postProcessor.setSize(w, h);
    atmosphere.dustUniforms.uPixelRatio.value = Math.min(window.devicePixelRatio || 1, 2);
  });

  // --- 15. Diagnostics Hook ---
  window.__HALAY_DEBUG__ = {
    getStats: () => {
      let nanCount = 0;
      let meshCount = 0;
      scene.traverse((obj) => {
        if (obj.isMesh) meshCount++;
        const p = obj.position, q = obj.quaternion, s = obj.scale;
        if (
          !Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(p.z) ||
          !Number.isFinite(q.x) || !Number.isFinite(q.y) || !Number.isFinite(q.z) || !Number.isFinite(q.w) ||
          !Number.isFinite(s.x) || !Number.isFinite(s.y) || !Number.isFinite(s.z)
        ) {
          nanCount++;
        }
      });
      return {
        isWebGL2: renderer.capabilities.isWebGL2,
        meshCount,
        nanCount,
        halayActive: isHalaySessionActive,
        activityBlend: Number(choreography.activityBlend.toFixed(3)),
        prepBlend: Number(choreography.prepBlend.toFixed(3)),
        stepIntensity: Number(choreography.stepIntensity.toFixed(3)),
        maxFootLiftCm: choreography.metrics.maxFootLiftCm,
        playerState: player.state,
        maxClaspErrorCm: Number((choreography.metrics.maxClaspError * 100).toFixed(2)),
        playerClaspErrorCm: Number((choreography.metrics.playerClaspError * 100).toFixed(2)),
        minFootSoleMm: Number((choreography.metrics.minFootSoleY * 1000).toFixed(2)),
        facesLoaded: faceLoadResults.filter((r) => r.loaded).length,
        glbLoadedCount: glbManager.loadedCount,
        cameraPos: camera.position.toArray().map((n) => Number(n.toFixed(2))),
        audioStatus: musicEngine.getStatus(),
        postProcessing: { enabled: postProcessor.enabled, samples: postProcessor.samples },
      };
    },
    toggleRedButton: toggleRedButtonSession,
    toggleJoin: () => player.toggleHalayJoin(),
    setOrbitAngles: (yaw, pitch, dist) => cameraDirector.setOrbitAngles(yaw, pitch, dist),
    setPostProcessing: (enabled) => postProcessor.setEnabled(enabled),
  };

  // Optional opt-in GPU framebuffer black-block / luminance-collapse monitor (ONLY active when ?diag=1)
  const diagEnabled = new URLSearchParams(window.location.search).get('diag') === '1';
  let diagState = null;
  let diagBadge = null;
  let diagPxBuf = null;
  let diagFullRowBuf = null;

  if (diagEnabled) {
    diagState = {
      frames: 0,
      blackBlockFrames: 0,
      maxBlackRatio: 0,
      maxBlackCluster: 0,
      minMeanLum: 255,
      maxMeanLum: 0,
      maxLumDrop: 0,
      prevMeanLum: null,
      badClothNormals: 0,
    };
    diagPxBuf = new Uint8Array(4);
    diagBadge = document.createElement('div');
    diagBadge.id = 'diag-readout';
    diagBadge.style.cssText =
      'position:fixed;top:14px;left:50%;transform:translateX(-50%);z-index:9999;' +
      'padding:6px 12px;border-radius:10px;background:rgba(12,14,18,0.86);color:#e6f6e6;' +
      'font:600 11px/1.35 monospace;pointer-events:auto;border:1px solid rgba(120,255,160,0.35);';
    diagBadge.title = 'Click to reset frame stats';
    diagBadge.addEventListener('click', () => {
      diagState.frames = 0;
      diagState.blackBlockFrames = 0;
      diagState.maxBlackRatio = 0;
      diagState.maxBlackCluster = 0;
      diagState.minMeanLum = 255;
      diagState.maxMeanLum = 0;
      diagState.maxLumDrop = 0;
      diagState.prevMeanLum = null;
      diagState.badClothNormals = 0;
    });
    document.body.appendChild(diagBadge);
  }

  const sampleFramebufferForBlackBlocks = () => {
    if (!diagState) return;
    const gl = renderer.getContext();
    const w = gl.drawingBufferWidth;
    const h = gl.drawingBufferHeight;
    if (w < 32 || h < 32) return;

    // Sample a 16x10 spatial grid across the active viewport (avoiding bottom/top HUD edges slightly: y 12%..88%)
    const cols = 16;
    const rows = 10;
    const blackGrid = new Uint8Array(cols * rows);
    let blackCount = 0;
    let lumSum = 0;

    if (!diagFullRowBuf || diagFullRowBuf.length !== w * 4) {
      diagFullRowBuf = new Uint8Array(w * 4);
    }

    for (let ry = 0; ry < rows; ry++) {
      const py = Math.floor(h * (0.14 + (ry / (rows - 1)) * 0.72));
      gl.readPixels(0, py, w, 1, gl.RGBA, gl.UNSIGNED_BYTE, diagFullRowBuf);
      for (let cx = 0; cx < cols; cx++) {
        const px = Math.floor(w * (0.04 + (cx / (cols - 1)) * 0.92));
        const off = px * 4;
        const r = diagFullRowBuf[off];
        const g = diagFullRowBuf[off + 1];
        const b = diagFullRowBuf[off + 2];
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        lumSum += lum;
        if (r <= 3 && g <= 3 && b <= 3) {
          blackGrid[ry * cols + cx] = 1;
          blackCount++;
        }
      }
    }

    // Flood-fill largest contiguous pure-black block (detects rectangular NaN/bloom blackouts)
    const visited = new Uint8Array(cols * rows);
    let maxCluster = 0;
    const stack = [];
    for (let i = 0; i < cols * rows; i++) {
      if (!blackGrid[i] || visited[i]) continue;
      let cluster = 0;
      stack.length = 0;
      stack.push(i);
      visited[i] = 1;
      while (stack.length) {
        const cur = stack.pop();
        cluster++;
        const x = cur % cols;
        const y = (cur - x) / cols;
        if (x > 0 && blackGrid[cur - 1] && !visited[cur - 1]) { visited[cur - 1] = 1; stack.push(cur - 1); }
        if (x < cols - 1 && blackGrid[cur + 1] && !visited[cur + 1]) { visited[cur + 1] = 1; stack.push(cur + 1); }
        if (y > 0 && blackGrid[cur - cols] && !visited[cur - cols]) { visited[cur - cols] = 1; stack.push(cur - cols); }
        if (y < rows - 1 && blackGrid[cur + cols] && !visited[cur + cols]) { visited[cur + cols] = 1; stack.push(cur + cols); }
      }
      if (cluster > maxCluster) maxCluster = cluster;
    }

    const meanLum = lumSum / (cols * rows);
    const blackRatio = blackCount / (cols * rows);
    const lumDrop = diagState.prevMeanLum !== null ? Math.max(0, diagState.prevMeanLum - meanLum) : 0;
    diagState.prevMeanLum = meanLum;

    // Also inspect live mendil normal buffer
    const nArr = mendil.geometry.attributes.normal?.array;
    if (nArr) {
      for (let i = 0; i < nArr.length; i += 3) {
        const lsq = nArr[i] * nArr[i] + nArr[i + 1] * nArr[i + 1] + nArr[i + 2] * nArr[i + 2];
        if (!Number.isFinite(lsq) || lsq < 1e-8) diagState.badClothNormals++;
      }
    }

    diagState.frames++;
    if (blackRatio > diagState.maxBlackRatio) diagState.maxBlackRatio = blackRatio;
    if (maxCluster > diagState.maxBlackCluster) diagState.maxBlackCluster = maxCluster;
    if (meanLum < diagState.minMeanLum) diagState.minMeanLum = meanLum;
    if (meanLum > diagState.maxMeanLum) diagState.maxMeanLum = meanLum;
    if (lumDrop > diagState.maxLumDrop) diagState.maxLumDrop = lumDrop;
    if (maxCluster >= 6 || lumDrop >= 40) diagState.blackBlockFrames++;

    diagBadge.textContent =
      `GPU DIAG | frames:${diagState.frames} | blackFrames:${diagState.blackBlockFrames} | ` +
      `maxBlackCluster:${diagState.maxBlackCluster}/160 | maxBlack:${(diagState.maxBlackRatio * 100).toFixed(1)}% | ` +
      `lum:${diagState.minMeanLum.toFixed(0)}-${diagState.maxMeanLum.toFixed(0)} | maxDrop:${diagState.maxLumDrop.toFixed(1)} | ` +
      `badClothNorm:${diagState.badClothNormals} | msaa:${postProcessor.samples}x`;
  };

  // --- 16. Main Animation Loop ---
  const btnGroundPos = new THREE.Vector3(coffeeTable.buttonWorldPos.x, 0, coffeeTable.buttonWorldPos.z);
  let lastTime = performance.now();

  const animate = (now) => {
    requestAnimationFrame(animate);
    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;

    // 1. Real-time audio spectrum + intro vs Halay rhythm drop analysis
    const audioMetrics = musicEngine.update(dt, choreography.getBeatPhase(), choreography.activityBlend);

    // 2. Playable 6th Character (foot-locked WASD walking, smooth Join/Leave)
    const slotTarget = choreography.getPlayerSlotTarget();
    const circleColliders = [...musicians.colliders, ...choreography.getNpcColliders()];
    const playerInfo = player.update(
      dt,
      cameraDirector.getMovementYaw(),
      slotTarget,
      coffeeTable.collider,
      circleColliders
    );

    // 3. Close Shoulder-to-Shoulder 5+1 Halay Choreography & 2-Bone IK
    choreography.update(dt, audioMetrics, playerInfo);

    // 4. Davulcu & Zurnacı (3-stage sync: idle/storm -> buildup ready -> full Halay solo!)
    musicians.update(
      choreography.elapsedTime,
      choreography.getBeatPhase(),
      choreography.activityBlend,
      audioMetrics,
      choreography.prepBlend
    );

    // 5. Retarget any loaded .GLB humanoid skeletons cleanly to live IK joints
    glbManager.updateAll();

    // 6. Silky High-Res Mendil Verlet Cloth Physics
    mendil.update(
      dt,
      choreography.elapsedTime,
      leaderMendilAnchor,
      choreography.metrics.leaderTorsoCenter
    );

    // 7. Coffee Table Red Button spring press, glow & strict proximity/hover HUD prompt
    const distToBtn = player.position.distanceTo(btnGroundPos);
    coffeeTable.isPlayerNear = distToBtn < 2.35 && player.state === 'FREE_WALK';
    coffeeTable.update(dt, choreography.elapsedTime, audioMetrics.energy);

    hud.setButtonPromptVisible(coffeeTable.isPlayerNear || coffeeTable.isHovered);
    hud.setPlayerState(player.state);
    hud.setHalayStatus(isHalaySessionActive, audioMetrics.musicPhase, musicEngine.getStatus().trackName);
    hud.updateBeatPulse(choreography.getBeatPhase(), audioMetrics.musicPhase);

    // 8. Atmospheric god-rays, beam-masked dust & subtle drifting clouds outside windows
    atmosphere.update(choreography.elapsedTime);
    if (room.skyUniforms && room.skyUniforms.uTime) {
      room.skyUniforms.uTime.value = choreography.elapsedTime;
    }

    // 9. Smooth Camera Director
    cameraDirector.update(dt, player, dancers[0].pelvisGroup.position);

    // 10. Render through NaN-Safe Cinematic Post-Processor (MSAA + Sanitizer + Selective Bloom + ACES + Vignette)
    postProcessor.render();
    if (diagEnabled) sampleFramebufferForBlackBlocks();
  };

  requestAnimationFrame(animate);
}

initHalayScene();
