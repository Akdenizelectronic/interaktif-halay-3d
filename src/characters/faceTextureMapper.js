import * as THREE from 'three';

/**
 * Calibrated facial crop & exposure/color normalization presets for kisi1.jpg .. kisi5.jpg.
 * Each config precisely aligns eyes, nose bridge & mouth with the sculpted 3D head topology,
 * lifts heavy backlighting shadows (kisi4.jpg), and neutralizes background color casts (kisi1.jpg).
 */
export const DEFAULT_FACE_CONFIGS = [
  {
    // kisi1.jpg (720x960) — warm beige headscarf + mustache (strong green wallpaper despill!)
    url: '/assets/faces/kisi1.jpg',
    cx: 0.445,
    cy: 0.505,
    rx: 0.215,
    ry: 0.212,
    offsetX: 0,
    offsetY: 0,
    zoom: 1.0,
    shadowLift: 0.24,
    targetLum: 0.60,
    castCorrection: 0.88,
    hairColorHex: '#9c784c', // Warm camel/beige headscarf harmony
  },
  {
    // kisi2.jpg (399x501) — open forehead, smiling dark mustache (centered tightly on nose bridge)
    url: '/assets/faces/kisi2.jpg',
    cx: 0.525,
    cy: 0.635,
    rx: 0.192,
    ry: 0.205,
    offsetX: 0,
    offsetY: 0,
    zoom: 1.0,
    shadowLift: 0.10,
    targetLum: 0.61,
    castCorrection: 0.35,
    hairColorHex: '#1d1815',
  },
  {
    // kisi3.jpg (447x447) — mature warm smiling face, embroidered cap, large ears
    url: '/assets/faces/kisi3.jpg',
    cx: 0.505,
    cy: 0.540,
    rx: 0.275,
    ry: 0.345,
    offsetX: 0,
    offsetY: 0,
    zoom: 1.0,
    shadowLift: 0.12,
    targetLum: 0.60,
    castCorrection: 0.35,
    hairColorHex: '#635c55', // Sparse salt-and-pepper hair beneath cap
  },
  {
    // kisi4.jpg (236x419) — backlit selfie with black sunglasses & crisp dark mustache
    url: '/assets/faces/kisi4.jpg',
    cx: 0.395,
    cy: 0.515,
    rx: 0.202,
    ry: 0.165,
    offsetX: 0,
    offsetY: 0,
    zoom: 1.0,
    shadowLift: 0.30,
    targetLum: 0.57,
    castCorrection: 0.52,
    contrast: 1.16,
    sharpen: 0.35,
    hairColorHex: '#201a16',
  },
  {
    // kisi5.jpg (474x780) — full-body park portrait; tight face crop with crisp unsharp-mask & contrast boost!
    url: '/assets/faces/kisi5.jpg',
    cx: 0.624,
    cy: 0.256,
    rx: 0.068,
    ry: 0.056,
    offsetX: 0,
    offsetY: 0,
    zoom: 1.0,
    shadowLift: 0.14,
    targetLum: 0.58,
    castCorrection: 0.44,
    contrast: 1.24,
    sharpen: 0.72,
    hairColorHex: '#4f463f',
  },
];

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

/**
 * Analyzes skin pixels inside the cropped face oval to compute:
 *  - Average skin RGB & luminance (excluding very dark sunglasses/mustache & blown white background)
 *  - Adaptive exposure gamma + white-balance gain multipliers to remove green/blue color casts & backlit darkness
 */
function analyzeFaceExposureAndCast(srcData, w, h, cxPx, cyPx, rxPx, ryPx, cfg) {
  let rSum = 0, gSum = 0, bSum = 0, wSum = 0;

  const y0 = Math.max(0, Math.floor(cyPx - ryPx * 0.85));
  const y1 = Math.min(h - 1, Math.ceil(cyPx + ryPx * 0.85));
  const x0 = Math.max(0, Math.floor(cxPx - rxPx * 0.85));
  const x1 = Math.min(w - 1, Math.ceil(cxPx + rxPx * 0.85));

  for (let y = y0; y <= y1; y += 2) {
    for (let x = x0; x <= x1; x += 2) {
      const dx = (x - cxPx) / Math.max(1, rxPx * 0.85);
      const dy = (y - cyPx) / Math.max(1, ryPx * 0.85);
      if (dx * dx + dy * dy > 1.0) continue;

      const idx = (y * w + x) * 4;
      const r = srcData[idx] / 255;
      const g = srcData[idx + 1] / 255;
      const b = srcData[idx + 2] / 255;
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;

      // Reject pure black sunglasses/mustaches and blown highlights
      if (lum < 0.14 || lum > 0.92) continue;
      // Favor cheek & forehead regions over central eye/mouth band
      const weight = Math.abs(dy) > 0.16 || Math.abs(dx) > 0.25 ? 1.6 : 0.65;
      rSum += r * weight;
      gSum += g * weight;
      bSum += b * weight;
      wSum += weight;
    }
  }

  if (wSum < 3) {
    return {
      gamma: 1.0,
      shadowLift: cfg.shadowLift || 0.15,
      gainR: 1.0,
      gainG: 1.0,
      gainB: 1.0,
      skinR: 208,
      skinG: 158,
      skinB: 126,
      skinColor: new THREE.Color().setRGB(208 / 255, 158 / 255, 126 / 255, THREE.SRGBColorSpace),
    };
  }

  const avgR = rSum / wSum;
  const avgG = gSum / wSum;
  const avgB = bSum / wSum;
  const avgLum = Math.max(0.16, 0.299 * avgR + 0.587 * avgG + 0.114 * avgB);

  // Adaptive luminance normalization so dark backlit photos (kisi4) match studio-lit skin brightness
  const targetLum = cfg.targetLum || 0.60;
  const rawGamma = Math.log(targetLum) / Math.log(avgLum);
  const gamma = THREE.MathUtils.clamp(rawGamma, 0.54, 1.15);
  const shadowLift = cfg.shadowLift !== undefined ? cfg.shadowLift : 0.18;

  // Apply exposure curve to average skin to see post-exposure chromaticity
  const applyTone = (v) => {
    const gVal = Math.pow(clamp01(v), gamma);
    return clamp01(gVal + (1 - gVal) * shadowLift * (1 - gVal));
  };

  const postR = applyTone(avgR);
  const postG = applyTone(avgG);
  const postB = applyTone(avgB);
  const postLum = Math.max(0.1, 0.299 * postR + 0.587 * postG + 0.114 * postB);

  // Natural warm Mediterranean skin reference chromaticity ratio (normalized to luminance 1.0)
  // Ref ratio roughly R:1.19, G:0.95, B:0.79 -> strips green wallpaper tint & cold blue casts!
  const castStrength = cfg.castCorrection !== undefined ? cfg.castCorrection : 0.45;
  const idealR = postLum * 1.18;
  const idealG = postLum * 0.94;
  const idealB = postLum * 0.77;

  const targetR = postR * (1 - castStrength) + idealR * castStrength;
  const targetG = postG * (1 - castStrength) + idealG * castStrength;
  const targetB = postB * (1 - castStrength) + idealB * castStrength;

  const gainR = THREE.MathUtils.clamp(targetR / Math.max(0.08, postR), 0.78, 1.32);
  const gainG = THREE.MathUtils.clamp(targetG / Math.max(0.08, postG), 0.76, 1.24);
  const gainB = THREE.MathUtils.clamp(targetB / Math.max(0.08, postB), 0.74, 1.24);

  const skinR = Math.round(clamp01(postR * gainR) * 255);
  const skinG = Math.round(clamp01(postG * gainG) * 255);
  const skinB = Math.round(clamp01(postB * gainB) * 255);

  const skinColor = new THREE.Color().setRGB(skinR / 255, skinG / 255, skinB / 255, THREE.SRGBColorSpace);

  return { gamma, shadowLift, gainR, gainG, gainB, skinR, skinG, skinB, skinColor };
}

/**
 * Generates an exposure-normalized, white-balanced, orthographic-frontal reprojected 512x512
 * head texture calibrated to our 48x40 organic sculpted head mesh.
 */
export function buildProjectedFaceTexture(img, cropCfg = null) {
  const base = cropCfg || {
    cx: 0.5,
    cy: 0.44,
    rx: 0.30,
    ry: 0.34,
    offsetX: 0,
    offsetY: 0,
    zoom: 1.0,
    shadowLift: 0.18,
    targetLum: 0.60,
    castCorrection: 0.45,
    hairColorHex: null,
  };

  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = img.naturalWidth || img.width;
  srcCanvas.height = img.naturalHeight || img.height;
  const srcCtx = srcCanvas.getContext('2d', { willReadFrequently: true });
  srcCtx.drawImage(img, 0, 0);
  const srcW = srcCanvas.width;
  const srcH = srcCanvas.height;
  const srcImgData = srcCtx.getImageData(0, 0, srcW, srcH).data;

  const zoom = Math.max(0.55, Math.min(1.8, base.zoom || 1.0));
  const cxPx = (base.cx + (base.offsetX || 0)) * srcW;
  const cyPx = (base.cy + (base.offsetY || 0)) * srcH;
  const rxPx = (cropCfg ? base.rx * srcW : Math.min(srcW, srcH) * 0.28) / zoom;
  const ryPx = (cropCfg ? base.ry * srcH : (Math.min(srcW, srcH) * 0.28) / 0.77) / zoom;

  // 1. Analyze skin luminance, shadows & background color cast
  const norm = analyzeFaceExposureAndCast(srcImgData, srcW, srcH, cxPx, cyPx, rxPx, ryPx, base);

  // 2. Hair color harmony in exact sRGB
  const hairColor = new THREE.Color(base.hairColorHex || '#261e18');
  const hRgb = { r: 0, g: 0, b: 0 };
  hairColor.getRGB(hRgb, THREE.SRGBColorSpace);
  const hairR = Math.round(hRgb.r * 255);
  const hairG = Math.round(hRgb.g * 255);
  const hairB = Math.round(hRgb.b * 255);

  // 3. Reproject source face pixels orthographically onto 512x512 SphereGeometry UV map
  const outW = 512;
  const outH = 512;
  const outCanvas = document.createElement('canvas');
  outCanvas.width = outW;
  outCanvas.height = outH;
  const outCtx = outCanvas.getContext('2d');
  const outImg = outCtx.createImageData(outW, outH);
  const outData = outImg.data;

  const faceSpanX = 0.82;
  const faceSpanY = 0.84;
  const faceCenterNy = -0.025;

  for (let py = 0; py < outH; py++) {
    const theta = ((py + 0.5) / outH) * Math.PI;
    const sinT = Math.sin(theta);
    const cosT = Math.cos(theta);

    for (let px = 0; px < outW; px++) {
      const u = (px + 0.5) / outW;
      const phi = u * Math.PI * 2;

      const nx = -Math.cos(phi) * sinT;
      const ny = cosT;
      const nz = Math.sin(phi) * sinT;

      // Exact matched sRGB skin base
      let r = norm.skinR;
      let g = norm.skinG;
      let b = norm.skinB;

      // Soft natural hairline/scalp shading on back & crown under 3D hair/headwear
      const scalpFactor =
        smoothstep(0.42, 0.72, ny) * 0.76 +
        smoothstep(-0.10, -0.48, nz) * smoothstep(-0.35, 0.15, ny) * 0.85;
      const clampedScalp = Math.min(0.88, scalpFactor);
      if (clampedScalp > 0.001) {
        r = r + (hairR - r) * clampedScalp;
        g = g + (hairG - g) * clampedScalp;
        b = b + (hairB - b) * clampedScalp;
      }

      // Soft under-jaw & lower-chin transition harmonizing smoothly into neck skin tone
      const chinShade = smoothstep(-0.62, -0.95, ny) * 0.12;
      r *= 1 - chinShade;
      g *= 1 - chinShade;
      b *= 1 - chinShade;

      // Front hemisphere orthographic face photo projection (nz > 0)
      if (nz > 0.06) {
        const fx = nx / faceSpanX;
        const fy = (ny - faceCenterNy) / faceSpanY;
        const ovalR = Math.hypot(fx, fy * 0.94);

        if (ovalR < 1.04) {
          // Generous silky feather + extra smooth lower-chin-to-neck blend (ny < -0.45)
          const jawNeckFeather = 1 - smoothstep(-0.48, -0.82, ny) * 0.55;
          const edgeAlpha = (1 - smoothstep(0.50, 1.0, ovalR)) * smoothstep(0.08, 0.32, nz) * jawNeckFeather;

          if (edgeAlpha > 0.002) {
            const sx = cxPx + fx * rxPx;
            const sy = cyPx - fy * ryPx;

            const x0 = Math.max(0, Math.min(srcW - 1, Math.floor(sx)));
            const y0 = Math.max(0, Math.min(srcH - 1, Math.floor(sy)));
            const x1 = Math.min(srcW - 1, x0 + 1);
            const y1 = Math.min(srcH - 1, y0 + 1);
            const tx = Math.max(0, Math.min(1, sx - x0));
            const ty = Math.max(0, Math.min(1, sy - y0));

            const i00 = (y0 * srcW + x0) * 4;
            const i10 = (y0 * srcW + x1) * 4;
            const i01 = (y1 * srcW + x0) * 4;
            const i11 = (y1 * srcW + x1) * 4;

            let pr =
              ((srcImgData[i00] * (1 - tx) + srcImgData[i10] * tx) * (1 - ty) +
                (srcImgData[i01] * (1 - tx) + srcImgData[i11] * tx) * ty) / 255;
            let pg =
              ((srcImgData[i00 + 1] * (1 - tx) + srcImgData[i10 + 1] * tx) * (1 - ty) +
                (srcImgData[i01 + 1] * (1 - tx) + srcImgData[i11 + 1] * tx) * ty) / 255;
            let pb =
              ((srcImgData[i00 + 2] * (1 - tx) + srcImgData[i10 + 2] * tx) * (1 - ty) +
                (srcImgData[i01 + 2] * (1 - tx) + srcImgData[i11 + 2] * tx) * ty) / 255;

            // Optional crisp unsharp-mask clarity boost for tightly cropped faces (kisi5.jpg & kisi4.jpg)
            const sharpenAmt = base.sharpen || 0;
            if (sharpenAmt > 0.01) {
              const xm = Math.max(0, x0 - 1);
              const xp = Math.min(srcW - 1, x0 + 1);
              const ym = Math.max(0, y0 - 1);
              const yp = Math.min(srcH - 1, y0 + 1);
              const nL = (y0 * srcW + xm) * 4;
              const nR = (y0 * srcW + xp) * 4;
              const nU = (ym * srcW + x0) * 4;
              const nD = (yp * srcW + x0) * 4;
              const blurR = (srcImgData[nL] + srcImgData[nR] + srcImgData[nU] + srcImgData[nD]) / (4 * 255);
              const blurG = (srcImgData[nL + 1] + srcImgData[nR + 1] + srcImgData[nU + 1] + srcImgData[nD + 1]) / (4 * 255);
              const blurB = (srcImgData[nL + 2] + srcImgData[nR + 2] + srcImgData[nU + 2] + srcImgData[nD + 2]) / (4 * 255);
              pr = clamp01(pr + (pr - blurR) * sharpenAmt);
              pg = clamp01(pg + (pg - blurG) * sharpenAmt);
              pb = clamp01(pb + (pb - blurB) * sharpenAmt);
            }

            // Apply adaptive exposure gamma + shadow lift + ambient cast neutralization
            pr = Math.pow(clamp01(pr), norm.gamma);
            pg = Math.pow(clamp01(pg), norm.gamma);
            pb = Math.pow(clamp01(pb), norm.gamma);

            pr = clamp01((pr + (1 - pr) * norm.shadowLift * (1 - pr)) * norm.gainR);
            pg = clamp01((pg + (1 - pg) * norm.shadowLift * (1 - pg)) * norm.gainG);
            pb = clamp01((pb + (1 - pb) * norm.shadowLift * (1 - pb)) * norm.gainB);

            // Gentle S-curve contrast boost removing paleness on kisi5 & sharpening features
            const contrast = base.contrast || 1.06;
            if (contrast !== 1.0) {
              pr = clamp01((pr - 0.48) * contrast + 0.48);
              pg = clamp01((pg - 0.48) * contrast + 0.48);
              pb = clamp01((pb - 0.48) * contrast + 0.48);
            }

            // Eliminate residual green ambient wallpaper reflection on skin (especially kisi1 cheek/brow!)
            if (base.castCorrection > 0.55 && pg > pr * 0.80) {
              pg = pr * 0.79 + (pg - pr * 0.80) * 0.18;
            }

            pr *= 255;
            pg *= 255;
            pb *= 255;

            r = r * (1 - edgeAlpha) + pr * edgeAlpha;
            g = g * (1 - edgeAlpha) + pg * edgeAlpha;
            b = b * (1 - edgeAlpha) + pb * edgeAlpha;
          }
        }
      }

      const outIdx = (py * outW + px) * 4;
      outData[outIdx] = Math.round(Math.max(0, Math.min(255, r)));
      outData[outIdx + 1] = Math.round(Math.max(0, Math.min(255, g)));
      outData[outIdx + 2] = Math.round(Math.max(0, Math.min(255, b)));
      outData[outIdx + 3] = 255;
    }
  }

  outCtx.putImageData(outImg, 0, 0);

  const texture = new THREE.CanvasTexture(outCanvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.needsUpdate = true;

  return { texture, skinColor: norm.skinColor, hairColor };
}

function applyBuiltFaceResult(dancerRig, { texture, skinColor, hairColor }) {
  if (dancerRig.materials) {
    const oldMap = dancerRig.materials.faceMat.map;
    dancerRig.materials.faceMat.map = texture;
    dancerRig.materials.faceMat.color.setHex(0xffffff);
    dancerRig.materials.faceMat.needsUpdate = true;
    if (oldMap && oldMap !== texture) oldMap.dispose();

    // Sync neck, upper chest skin, ears, and hands seamlessly with photo skin tone
    dancerRig.materials.skinMat.color.copy(skinColor);
    dancerRig.materials.skinMat.sheenColor.copy(skinColor).lerp(new THREE.Color(0xffbfa3), 0.28);

    // Only tint hairMat if character doesn't have custom headscarf overriding hair color
    if (!dancerRig.profile.preserveHairColor) {
      dancerRig.materials.hairMat.color.copy(hairColor);
      dancerRig.materials.hairMat.sheenColor.copy(hairColor).lerp(new THREE.Color(0xd6bca3), 0.18);
    }
  }

  if (dancerRig.proceduralFaceFeatures) {
    dancerRig.proceduralFaceFeatures.visible = false;
  }
}

/**
 * Applies a photo URL or uploaded File onto a dancer rig and caches the image + crop config
 * so live HUD fine-tune sliders (X / Y / Zoom) re-project instantaneously.
 */
export async function applyPhotoFaceToDancer(dancerRig, srcUrl, cropCfg = null) {
  const img = await loadImage(srcUrl);
  const resolvedCfg = cropCfg
    ? { ...cropCfg }
    : {
        cx: 0.5,
        cy: 0.44,
        rx: 0.30,
        ry: 0.34,
        offsetX: 0,
        offsetY: 0,
        zoom: 1.0,
        shadowLift: 0.18,
        targetLum: 0.60,
        castCorrection: 0.45,
        hairColorHex: dancerRig.profile.hairColor || '#261e18',
      };

  dancerRig.facePhotoState = { img, cfg: resolvedCfg, isCustom: !cropCfg };
  const result = buildProjectedFaceTexture(img, cropCfg ? resolvedCfg : null);
  applyBuiltFaceResult(dancerRig, result);
  return result;
}

/**
 * Live fine-tuning adjustment from HUD sliders (offsetX, offsetY, zoom) for any dancer!
 */
export function updateDancerFaceAdjustment(dancerRig, patch) {
  const st = dancerRig.facePhotoState;
  if (!st || !st.img) return false;
  Object.assign(st.cfg, patch);
  const result = buildProjectedFaceTexture(st.img, st.cfg);
  applyBuiltFaceResult(dancerRig, result);
  return true;
}

/**
 * Loads all 5 default calibrated photos (`public/assets/faces/kisi1.jpg` .. `kisi5.jpg`).
 */
export async function loadDefaultDancerFaces(dancers) {
  const results = [];
  const count = Math.min(dancers.length, DEFAULT_FACE_CONFIGS.length);
  await Promise.all(
    Array.from({ length: count }, async (_, i) => {
      const cfg = DEFAULT_FACE_CONFIGS[i];
      try {
        await applyPhotoFaceToDancer(dancers[i], cfg.url, cfg);
        results[i] = { index: i, url: cfg.url, loaded: true };
      } catch (err) {
        results[i] = { index: i, url: cfg.url, loaded: false, error: String(err) };
      }
    })
  );
  return results;
}
