import * as THREE from 'three';

const _toTarget = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _poleVec = new THREE.Vector3();
const _bendDir = new THREE.Vector3();
const _yAxis = new THREE.Vector3();
const _zAxis = new THREE.Vector3();
const _xAxis = new THREE.Vector3();
const _basisMat = new THREE.Matrix4();

/**
 * Exact Analytical 2-Bone IK Solver (Law of Cosines) with guaranteed NaN-free reach clamping.
 * Computes world-space midJoint (elbow/knee) and endJoint (wrist/ankle) positions from
 * rootPos (shoulder/hip), targetPos, polePos (bend hint), and bone lengths L1, L2.
 */
export function solveTwoBoneIK(rootPos, targetPos, polePos, L1, L2, outMid, outEnd) {
  _toTarget.subVectors(targetPos, rootPos);
  let dist = _toTarget.length();

  const minReach = Math.abs(L1 - L2) + 0.015;
  const maxReach = (L1 + L2) * 0.992;

  if (dist < 1e-5) {
    _dir.set(0, -1, 0);
    dist = minReach;
  } else {
    _dir.copy(_toTarget).divideScalar(dist);
  }

  const clampedDist = Math.max(minReach, Math.min(maxReach, dist));

  // Project pole direction perpendicular to root->target axis
  _poleVec.subVectors(polePos, rootPos);
  const proj = _poleVec.dot(_dir);
  _bendDir.copy(_poleVec).addScaledVector(_dir, -proj);

  if (_bendDir.lengthSq() < 1e-6) {
    // Deterministic orthogonal fallback when pole aligns with limb axis
    if (Math.abs(_dir.z) < 0.9) {
      _bendDir.set(0, 0, 1).cross(_dir).normalize();
    } else {
      _bendDir.set(1, 0, 0).cross(_dir).normalize();
    }
  } else {
    _bendDir.normalize();
  }

  // Exact Law of Cosines for angle at root joint
  const cosAngle = THREE.MathUtils.clamp(
    (L1 * L1 + clampedDist * clampedDist - L2 * L2) / (2 * L1 * clampedDist),
    -1.0,
    1.0
  );
  const sinAngle = Math.sqrt(Math.max(0.0, 1.0 - cosAngle * cosAngle));

  outMid
    .copy(rootPos)
    .addScaledVector(_dir, L1 * cosAngle)
    .addScaledVector(_bendDir, L1 * sinAngle);

  outEnd.copy(rootPos).addScaledVector(_dir, clampedDist);
}

/**
 * Positions and orients a limb mesh whose geometry extends from local (0,0,0) down to (0,-length,0),
 * aligning -Y exactly along (startPos -> endPos) and keeping local +Z aligned with forwardHint.
 */
export function orientLimbSegment(limbObj, startPos, endPos, forwardHint) {
  limbObj.position.copy(startPos);

  // Local +Y points from endPos back to startPos (so -Y points down the bone)
  _yAxis.subVectors(startPos, endPos);
  const lenSq = _yAxis.lengthSq();
  if (lenSq < 1e-8) {
    _yAxis.set(0, 1, 0);
  } else {
    _yAxis.divideScalar(Math.sqrt(lenSq));
  }

  // Orthogonalize forwardHint against yAxis for clean twist-free +Z
  _zAxis.copy(forwardHint).addScaledVector(_yAxis, -forwardHint.dot(_yAxis));
  if (_zAxis.lengthSq() < 1e-6) {
    if (Math.abs(_yAxis.z) < 0.9) {
      _zAxis.set(0, 0, 1).addScaledVector(_yAxis, -_yAxis.z).normalize();
    } else {
      _zAxis.set(1, 0, 0).addScaledVector(_yAxis, -_yAxis.x).normalize();
    }
  } else {
    _zAxis.normalize();
  }

  // Right-handed basis: X = Y x Z
  _xAxis.crossVectors(_yAxis, _zAxis).normalize();
  _zAxis.crossVectors(_xAxis, _yAxis).normalize();

  _basisMat.makeBasis(_xAxis, _yAxis, _zAxis);
  limbObj.quaternion.setFromRotationMatrix(_basisMat);
}
