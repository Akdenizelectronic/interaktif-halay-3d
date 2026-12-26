import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';

/**
 * Standard Humanoid GLB Avatar Loader & Real-Time IK Retargeting Adapter.
 * - Supports Mixamo, ReadyPlayerMe, and Avaturn standard humanoid rigs (`Hips`, `Spine`, `Head`,
 *   `LeftArm`/`LeftForeArm`, `RightArm`/`RightForeArm`, `LeftUpLeg`/`LeftLeg`, `RightUpLeg`/`RightLeg`).
 * - Reads `/models/manifest.json` on startup (zero 404 console errors when no .glb files are placed)
 *   and allows live .glb avatar loading from the HUD for kisi1..5, davulcu, zurnaci, or oyuncu!
 */

const BONE_PATTERNS = {
  hips: /^(mixamorig[:_]?)?hips$/i,
  spine: /^(mixamorig[:_]?)?spine2?$|^spine$/i,
  neck: /^(mixamorig[:_]?)?neck$/i,
  head: /^(mixamorig[:_]?)?head$/i,
  leftUpperArm: /^(mixamorig[:_]?)?leftarm$|^left_upper_arm$|^upperarm_l$/i,
  leftForeArm: /^(mixamorig[:_]?)?leftforearm$|^left_lower_arm$|^lowerarm_l$/i,
  leftHand: /^(mixamorig[:_]?)?lefthand$|^hand_l$/i,
  rightUpperArm: /^(mixamorig[:_]?)?rightarm$|^right_upper_arm$|^upperarm_r$/i,
  rightForeArm: /^(mixamorig[:_]?)?rightforearm$|^right_lower_arm$|^lowerarm_r$/i,
  rightHand: /^(mixamorig[:_]?)?righthand$|^hand_r$/i,
  leftThigh: /^(mixamorig[:_]?)?leftupleg$|^left_upper_leg$|^thigh_l$/i,
  leftShin: /^(mixamorig[:_]?)?leftleg$|^left_lower_leg$|^calf_l$/i,
  leftFoot: /^(mixamorig[:_]?)?leftfoot$|^foot_l$/i,
  rightThigh: /^(mixamorig[:_]?)?rightupleg$|^right_upper_leg$|^thigh_r$/i,
  rightShin: /^(mixamorig[:_]?)?rightleg$|^right_lower_leg$|^calf_r$/i,
  rightFoot: /^(mixamorig[:_]?)?rightfoot$|^foot_r$/i,
};

const _pA = new THREE.Vector3();
const _pB = new THREE.Vector3();
const _curDir = new THREE.Vector3();
const _tgtDir = new THREE.Vector3();
const _deltaQ = new THREE.Quaternion();
const _parentWorldQ = new THREE.Quaternion();
const _boneWorldQ = new THREE.Quaternion();
const _invParentQ = new THREE.Quaternion();
const _srcQuat = new THREE.Quaternion();

/**
 * Aligns a SkinnedMesh bone's direction (from bone -> childBone) cleanly to match our procedural
 * IK limb world direction (startWorld -> endWorld) every frame.
 */
function aimBoneToward(bone, childBone, targetStart, targetEnd) {
  if (!bone || !childBone || !bone.parent) return;
  bone.updateWorldMatrix(true, false);
  childBone.updateWorldMatrix(true, false);

  bone.getWorldPosition(_pA);
  childBone.getWorldPosition(_pB);
  _curDir.subVectors(_pB, _pA);
  if (_curDir.lengthSq() < 1e-6) return;
  _curDir.normalize();

  _tgtDir.subVectors(targetEnd, targetStart);
  if (_tgtDir.lengthSq() < 1e-6) return;
  _tgtDir.normalize();

  _deltaQ.setFromUnitVectors(_curDir, _tgtDir);
  bone.getWorldQuaternion(_boneWorldQ);
  bone.parent.getWorldQuaternion(_parentWorldQ);

  _boneWorldQ.premultiply(_deltaQ);
  _invParentQ.copy(_parentWorldQ).invert();
  bone.quaternion.copy(_invParentQ.multiply(_boneWorldQ));
  bone.updateMatrixWorld(true);
}

export class GlbAvatarManager {
  constructor() {
    this.loader = new GLTFLoader();
    this.activeAdapters = new Map(); // slotKey -> adapter
    this.loadedCount = 0;
  }

  /**
   * Quietly checks `/models/manifest.json` and auto-loads any configured .glb humanoid avatars
   * without triggering 404 console errors when the models folder is empty.
   */
  async loadFromManifest(slotRigMap) {
    try {
      const resp = await fetch('/models/manifest.json', { cache: 'no-store' });
      if (!resp.ok) return [];
      const data = await resp.json();
      const avatars = (data && data.avatars) || {};
      const results = [];

      for (const [slotKey, fileName] of Object.entries(avatars)) {
        const rig = slotRigMap[slotKey];
        if (!rig || !fileName) continue;
        try {
          await this.attachGlbToRig(slotKey, rig, `/models/${fileName}`);
          results.push({ slotKey, fileName, loaded: true });
        } catch (err) {
          results.push({ slotKey, fileName, loaded: false, error: String(err) });
        }
      }
      return results;
    } catch {
      return [];
    }
  }

  /**
   * Loads a `.glb` humanoid file (URL or local File via ObjectURL) and attaches it onto `rig`,
   * hiding procedural visual meshes while preserving all existing IK anchors and choreography!
   */
  async attachGlbToRig(slotKey, rig, url) {
    const gltf = await this.loader.loadAsync(url);
    const cloned = SkeletonUtils.clone(gltf.scene);

    // Measure raw bounding box & normalize height to match rig.dims.height
    const rawBox = new THREE.Box3().setFromObject(cloned);
    const rawSize = new THREE.Vector3();
    rawBox.getSize(rawSize);
    const scaleFactor = rawSize.y > 0.1 ? rig.dims.height / rawSize.y : 1.0;
    cloned.scale.setScalar(scaleFactor);
    cloned.updateMatrixWorld(true);

    // Re-enable crisp PBR shadows & find humanoid bones
    const bones = {};
    cloned.traverse((obj) => {
      if (obj.isMesh || obj.isSkinnedMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
        obj.frustumCulled = false;
      }
      if (obj.isBone) {
        for (const [key, regex] of Object.entries(BONE_PATTERNS)) {
          if (!bones[key] && regex.test(obj.name)) {
            bones[key] = obj;
          }
        }
      }
    });

    // Remove previous GLB avatar on this slot if replacing
    const prev = this.activeAdapters.get(slotKey);
    if (prev && prev.model.parent) {
      prev.model.parent.remove(prev.model);
    }

    // Hide procedural visible meshes on this rig (keep Object3D anchors & contactShadows active!)
    rig.rootGroup.traverse((child) => {
      if (child.isMesh && child !== rig.leftLeg.contactShadow && child !== rig.rightLeg.contactShadow) {
        child.visible = false;
      }
    });

    rig.rootGroup.add(cloned);

    const adapter = {
      slotKey,
      rig,
      model: cloned,
      bones,
      hipHeightOffset: 0,
    };

    // Calibrate root offset so feet rest cleanly at y = 0
    if (bones.hips) {
      cloned.updateMatrixWorld(true);
      const hipPos = new THREE.Vector3();
      bones.hips.getWorldPosition(hipPos);
      const normBox = new THREE.Box3().setFromObject(cloned);
      adapter.hipHeightOffset = hipPos.y - normBox.min.y;
    }

    this.activeAdapters.set(slotKey, adapter);
    this.loadedCount = this.activeAdapters.size;
    return adapter;
  }

  /**
   * Synchronizes every loaded `.glb` humanoid skeleton cleanly with our exact live 2-Bone IK rig!
   */
  updateAll() {
    if (this.activeAdapters.size === 0) return;

    const pStart = new THREE.Vector3();
    const pMid = new THREE.Vector3();
    const pEnd = new THREE.Vector3();

    for (const adapter of this.activeAdapters.values()) {
      const { rig, model, bones } = adapter;

      // 1. Align root model position & pelvis yaw cleanly with procedural pelvis
      rig.pelvisGroup.getWorldPosition(pStart);
      rig.pelvisGroup.getWorldQuaternion(_srcQuat);

      model.position.set(pStart.x, Math.max(0, pStart.y - adapter.hipHeightOffset), pStart.z);
      const euler = new THREE.Euler().setFromQuaternion(_srcQuat, 'YXZ');
      model.rotation.set(0, euler.y, 0);
      model.updateMatrixWorld(true);

      if (bones.spine) {
        bones.spine.rotation.set(
          rig.torsoGroup.rotation.x * 0.85,
          rig.torsoGroup.rotation.y * 0.85,
          rig.torsoGroup.rotation.z * 0.85
        );
      }
      if (bones.head) {
        bones.head.rotation.set(
          rig.headGroup.rotation.x * 0.8,
          rig.headGroup.rotation.y * 0.8,
          rig.headGroup.rotation.z * 0.8
        );
      }

      // 2. Retarget exact 2-Bone Arm IK (Shoulder -> Elbow -> Wrist)
      rig.leftArm.upperArmGroup.getWorldPosition(pStart);
      rig.leftArm.forearmGroup.getWorldPosition(pMid);
      rig.leftArm.handGroup.getWorldPosition(pEnd);
      aimBoneToward(bones.leftUpperArm, bones.leftForeArm, pStart, pMid);
      aimBoneToward(bones.leftForeArm, bones.leftHand, pMid, pEnd);

      rig.rightArm.upperArmGroup.getWorldPosition(pStart);
      rig.rightArm.forearmGroup.getWorldPosition(pMid);
      rig.rightArm.handGroup.getWorldPosition(pEnd);
      aimBoneToward(bones.rightUpperArm, bones.rightForeArm, pStart, pMid);
      aimBoneToward(bones.rightForeArm, bones.rightHand, pMid, pEnd);

      // 3. Retarget exact 2-Bone Leg IK (Hip -> Knee -> Ankle)
      rig.leftLeg.thighGroup.getWorldPosition(pStart);
      rig.leftLeg.shinGroup.getWorldPosition(pMid);
      rig.leftLeg.footGroup.getWorldPosition(pEnd);
      aimBoneToward(bones.leftThigh, bones.leftShin, pStart, pMid);
      aimBoneToward(bones.leftShin, bones.leftFoot, pMid, pEnd);

      rig.rightLeg.thighGroup.getWorldPosition(pStart);
      rig.rightLeg.shinGroup.getWorldPosition(pMid);
      rig.rightLeg.footGroup.getWorldPosition(pEnd);
      aimBoneToward(bones.rightThigh, bones.rightShin, pStart, pMid);
      aimBoneToward(bones.rightShin, bones.rightFoot, pMid, pEnd);
    }
  }
}
