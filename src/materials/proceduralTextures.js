import * as THREE from 'three';

/**
 * Deterministic hash & periodic 2D value noise utilities
 * Guarantees seamlessly tileable procedural PBR textures with zero external assets.
 */
function hash2(ix, iy, seed = 0) {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function smoothstep(t) {
  return t * t * (3 - 2 * t);
}

function periodicNoise(x, y, periodX, periodY, seed = 0) {
  const gx = x * periodX;
  const gy = y * periodY;
  const x0 = Math.floor(gx);
  const y0 = Math.floor(gy);
  const fx = smoothstep(gx - x0);
  const fy = smoothstep(gy - y0);

  const ix0 = ((x0 % periodX) + periodX) % periodX;
  const iy0 = ((y0 % periodY) + periodY) % periodY;
  const ix1 = (ix0 + 1) % periodX;
  const iy1 = (iy0 + 1) % periodY;

  const v00 = hash2(ix0, iy0, seed);
  const v10 = hash2(ix1, iy0, seed);
  const v01 = hash2(ix0, iy1, seed);
  const v11 = hash2(ix1, iy1, seed);

  const a = v00 + (v10 - v00) * fx;
  const b = v01 + (v11 - v01) * fx;
  return a + (b - a) * fy;
}

function periodicFbm(u, v, basePeriod, octaves = 4, seed = 0) {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let period = basePeriod;
  for (let o = 0; o < octaves; o++) {
    sum += amp * periodicNoise(u, v, period, period, seed + o * 31);
    norm += amp;
    amp *= 0.5;
    period *= 2;
  }
  return sum / norm;
}

/**
 * Converts a scalar heightfield Float32Array (size x size) into a seamlessly wrapping
 * tangent-space normal map CanvasTexture.
 */
function heightfieldToNormalTexture(height, size, strength = 2.0, repeat = [1, 1]) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  const d = img.data;

  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;

      const tl = height[ym * size + xm];
      const t = height[ym * size + x];
      const tr = height[ym * size + xp];
      const l = height[y * size + xm];
      const r = height[y * size + xp];
      const bl = height[yp * size + xm];
      const b = height[yp * size + x];
      const br = height[yp * size + xp];

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;

      let nx = -dx;
      let ny = -dy;
      let nz = 1.0;
      const invLen = 1.0 / Math.sqrt(nx * nx + ny * ny + nz * nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const idx = (y * size + x) * 4;
      d[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      d[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      d[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat[0], repeat[1]);
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function configureTexture(tex, isColor, repeatX = 1, repeatY = 1, anisotropy = 8) {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * 1. Seamless Herringbone Oak Parquet (Albedo, Normal, Roughness)
 * Uses exact 4:1 interlocking herringbone periodicity on a 16x16 cell grid (2x2 periods of 8x8).
 * Rotated 45 degrees in UV space for classic palace-style diagonal herringbone.
 */
export function createHerringboneParquetTextures(anisotropy = 8) {
  const size = 1024;
  const gridCells = 16; // 2 full 8x8 herringbone periods for rich board variety
  const plankLen = 4;

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const albedoCtx = albedoCanvas.getContext('2d');
  const albedoImg = albedoCtx.createImageData(size, size);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const roughCtx = roughCanvas.getContext('2d');
  const roughImg = roughCtx.createImageData(size, size);

  const height = new Float32Array(size * size);

  const aData = albedoImg.data;
  const rData = roughImg.data;

  // Warm European natural oak palette bounds
  for (let py = 0; py < size; py++) {
    const gy = (py / size) * gridCells;
    const iy = Math.floor(gy);
    const fy = gy - iy;

    for (let px = 0; px < size; px++) {
      const gx = (px / size) * gridCells;
      const ix = Math.floor(gx);
      const fx = gx - ix;

      // Exact herringbone decomposition (period 8)
      const diff = ix - iy;
      const s = ((diff % 8) + 8) % 8;
      const band = ((Math.floor(diff / 8) % 2) + 2) % 2;

      let uAlong, vAcross, plankHash1, plankHash2, plankHash3;
      if (s < plankLen) {
        // Horizontal plank in grid space
        uAlong = (s + fx) / plankLen;
        vAcross = fy;
        const pidY = ((iy % gridCells) + gridCells) % gridCells;
        plankHash1 = hash2(pidY, band * 7 + 1, 101);
        plankHash2 = hash2(pidY, band * 7 + 1, 211);
        plankHash3 = hash2(pidY, band * 7 + 1, 307);
      } else {
        // Vertical plank in grid space
        uAlong = (7 - s + fy) / plankLen;
        vAcross = fx;
        const pidX = ((ix % gridCells) + gridCells) % gridCells;
        plankHash1 = hash2(pidX, band * 11 + 5, 409);
        plankHash2 = hash2(pidX, band * 11 + 5, 521);
        plankHash3 = hash2(pidX, band * 11 + 5, 613);
      }

      // Micro-bevel distance from plank edges
      const edgeU = Math.min(uAlong, 1 - uAlong) * plankLen; // in cell units
      const edgeV = Math.min(vAcross, 1 - vAcross);          // in cell units
      const edgeDist = Math.min(edgeU, edgeV);

      const bevelWidth = 0.055;
      let bevelFactor = 1.0;
      if (edgeDist < bevelWidth) {
        bevelFactor = smoothstep(edgeDist / bevelWidth);
      }

      // Authentic wood grain lines along uAlong with subtle cathedral arch modulation
      const archCenter = 0.2 + plankHash2 * 0.6;
      const warp = Math.sin(uAlong * Math.PI * (1.2 + plankHash3 * 1.4) + plankHash1 * 6.28) * 0.16;
      const ringCoord = (vAcross - archCenter + warp) * (13 + plankHash2 * 10);
      const fineNoise = periodicNoise(
        (uAlong * 0.35 + plankHash1) % 1,
        (vAcross * 2.5 + plankHash2) % 1,
        16,
        16,
        77
      );
      const grain = Math.sin(ringCoord * 2.1 + fineNoise * 3.4) * 0.5 + 0.5;
      const sharpGrain = Math.pow(grain, 0.72);
      const microFibers = Math.sin((vAcross * 62 + plankHash3 * 19 + fineNoise * 2.4) * Math.PI) * 0.5 + 0.5;
      const pore = Math.pow(microFibers, 6.0) * 0.14;

      // Per-plank natural oak color (warm honey to muted walnut-oak range)
      const tone = 0.84 + plankHash1 * 0.28;
      const warmth = (plankHash2 - 0.5) * 16;
      const grainShade = 0.86 + sharpGrain * 0.22 - pore;

      let r = (158 * tone + warmth) * grainShade;
      let g = (118 * tone + warmth * 0.55) * grainShade;
      let b = (78 * tone - warmth * 0.25) * grainShade;

      // Darken micro-bevel seam slightly for realistic ambient occlusion between planks
      const grooveAO = 0.42 + 0.58 * bevelFactor;
      r = Math.max(0, Math.min(255, r * grooveAO));
      g = Math.max(0, Math.min(255, g * grooveAO));
      b = Math.max(0, Math.min(255, b * grooveAO));

      // Heightfield: plank elevation + subtle wood pore relief + sharp bevel drop
      const boardHeightOffset = (plankHash3 - 0.5) * 0.08;
      const h = (0.78 + boardHeightOffset + sharpGrain * 0.06 - pore * 0.35) * (0.28 + 0.72 * bevelFactor);
      height[py * size + px] = h;

      // Satin-oiled European oak hardwood roughness: natural satin (0.28-0.44), matte seams (0.88)
      const plankGloss = 0.28 + plankHash2 * 0.13 + (1 - sharpGrain) * 0.06 + pore * 0.16;
      const rough = plankGloss * bevelFactor + 0.88 * (1 - bevelFactor);
      const roughByte = Math.round(Math.max(0, Math.min(1, rough)) * 255);

      const idx = (py * size + px) * 4;
      aData[idx] = Math.round(r);
      aData[idx + 1] = Math.round(g);
      aData[idx + 2] = Math.round(b);
      aData[idx + 3] = 255;

      rData[idx] = roughByte;
      rData[idx + 1] = roughByte;
      rData[idx + 2] = roughByte;
      rData[idx + 3] = 255;
    }
  }

  albedoCtx.putImageData(albedoImg, 0, 0);
  roughCtx.putImageData(roughImg, 0, 0);

  // Room is 26m x 20m; refined smaller plank scale (~11cm x 44cm realistic European herringbone)
  const repeatX = 14.2;
  const repeatY = 11.0;

  const map = configureTexture(new THREE.CanvasTexture(albedoCanvas), true, repeatX, repeatY, anisotropy);
  const roughnessMap = configureTexture(new THREE.CanvasTexture(roughCanvas), false, repeatX, repeatY, anisotropy);
  const normalMap = heightfieldToNormalTexture(height, size, 2.2, [repeatX, repeatY]);
  normalMap.anisotropy = anisotropy;

  // Classic diagonal 45-degree herringbone alignment
  const angle = Math.PI / 4;
  map.rotation = angle;
  roughnessMap.rotation = angle;
  normalMap.rotation = angle;

  return { map, normalMap, roughnessMap };
}

/**
 * 2. Architectural Matte Plaster / Lime-Wash Walls (Albedo, Normal, Roughness)
 */
export function createPlasterWallTextures(anisotropy = 8) {
  const size = 512;
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const albedoCtx = albedoCanvas.getContext('2d');
  const albedoImg = albedoCtx.createImageData(size, size);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const roughCtx = roughCanvas.getContext('2d');
  const roughImg = roughCtx.createImageData(size, size);

  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const broad = periodicFbm(u, v, 4, 4, 17);
      const trowel = periodicFbm(u * 1.0, v * 1.0, 12, 3, 53);
      const sand = periodicNoise(u, v, 64, 64, 89);

      // Warm gallery plaster tone (#e6e0d5 with delicate tonal clouding)
      const shade = 0.92 + broad * 0.1 + (trowel - 0.5) * 0.055 + (sand - 0.5) * 0.02;
      const idx = (y * size + x) * 4;
      albedoImg.data[idx] = Math.round(Math.min(255, 229 * shade));
      albedoImg.data[idx + 1] = Math.round(Math.min(255, 223 * shade));
      albedoImg.data[idx + 2] = Math.round(Math.min(255, 213 * shade));
      albedoImg.data[idx + 3] = 255;

      height[y * size + x] = broad * 0.45 + trowel * 0.35 + sand * 0.2;

      const rough = Math.round((0.80 + (1 - broad) * 0.1 + sand * 0.06) * 255);
      roughImg.data[idx] = rough;
      roughImg.data[idx + 1] = rough;
      roughImg.data[idx + 2] = rough;
      roughImg.data[idx + 3] = 255;
    }
  }

  albedoCtx.putImageData(albedoImg, 0, 0);
  roughCtx.putImageData(roughImg, 0, 0);

  const map = configureTexture(new THREE.CanvasTexture(albedoCanvas), true, 4, 1.8, anisotropy);
  const roughnessMap = configureTexture(new THREE.CanvasTexture(roughCanvas), false, 4, 1.8, anisotropy);
  const normalMap = heightfieldToNormalTexture(height, size, 1.15, [4, 1.8]);
  normalMap.anisotropy = anisotropy;

  return { map, normalMap, roughnessMap };
}

/**
 * 3. Woven Cloth Fabric PBR Set (linen, wool, poplin, twill, fleece, pinstripe, scarf, takke)
 * High matte woven roughness (0.82-0.96) + fold normal detail completely removes any plastic sheen.
 */
export function createFabricTextures(hexColor, style = 'linen', repeat = [4, 4], anisotropy = 4) {
  const size = 256;
  const baseColor = new THREE.Color(hexColor);
  const br = baseColor.r * 255;
  const bg = baseColor.g * 255;
  const bb = baseColor.b * 255;

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const albedoCtx = albedoCanvas.getContext('2d');
  const albedoImg = albedoCtx.createImageData(size, size);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const roughCtx = roughCanvas.getContext('2d');
  const roughImg = roughCtx.createImageData(size, size);

  const height = new Float32Array(size * size);

  const threadFreq =
    style === 'poplin' || style === 'pinstripe' ? 68 :
    style === 'twill' ? 62 :
    style === 'fleece' ? 42 :
    style === 'scarf' ? 54 : 58;

  const baseRough =
    style === 'fleece' ? 0.94 :
    style === 'wool' ? 0.91 :
    style === 'scarf' ? 0.88 :
    style === 'linen' ? 0.87 :
    style === 'twill' ? 0.85 : 0.82;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      let weave = 0.5;
      let rPix = br, gPix = bg, bPix = bb;

      if (style === 'twill') {
        const diag = Math.sin((u * threadFreq + v * threadFreq) * Math.PI * 2) * 0.5 + 0.5;
        const cross = Math.sin((u * threadFreq - v * threadFreq * 0.5) * Math.PI * 2) * 0.5 + 0.5;
        weave = diag * 0.7 + cross * 0.3;
      } else if (style === 'wool' || style === 'fleece') {
        const warp = Math.sin(u * threadFreq * Math.PI * 2) * 0.5 + 0.5;
        const weft = Math.sin(v * threadFreq * Math.PI * 2) * 0.5 + 0.5;
        const heather = periodicFbm(u, v, 18, 3, 29);
        weave = (warp * 0.35 + weft * 0.35) + heather * 0.42;
      } else if (style === 'pinstripe') {
        // Crisp white polo fabric with authentic vertical dark double pinstripes (Kişi 4!)
        const warp = Math.sin(u * threadFreq * Math.PI * 2) * 0.5 + 0.5;
        const weft = Math.sin(v * threadFreq * Math.PI * 2) * 0.5 + 0.5;
        weave = (warp + weft) * 0.48;
        const stripePhase = (u * 5.0) % 1.0;
        const isStripe =
          (stripePhase > 0.10 && stripePhase < 0.16) ||
          (stripePhase > 0.21 && stripePhase < 0.25);
        if (isStripe) {
          rPix = 44; gPix = 40; bPix = 38;
        }
      } else if (style === 'takke') {
        // Traditional subtle dark-brown & warm gold-olive Anatolian embroidered skullcap pattern (Kişi 3!)
        const warp = Math.sin(u * 40 * Math.PI * 2) * 0.5 + 0.5;
        const weft = Math.sin(v * 40 * Math.PI * 2) * 0.5 + 0.5;
        weave = (warp + weft) * 0.5;
        const motif = Math.sin(u * 24 * Math.PI) * Math.cos(v * 10 * Math.PI);
        if (motif > 0.48) {
          rPix = Math.min(255, br * 1.65 + 32);
          gPix = Math.min(255, bg * 1.55 + 24);
          bPix = Math.min(255, bb * 1.2 + 8);
        }
      } else {
        const warp = Math.sin(u * threadFreq * Math.PI * 2) * 0.5 + 0.5;
        const weft = Math.sin(v * threadFreq * Math.PI * 2) * 0.5 + 0.5;
        const slub = (style === 'linen' || style === 'scarf') ? periodicNoise(u, v, 8, 32, 41) * 0.22 : 0;
        weave = (warp + weft) * 0.45 + slub;
      }

      // Soft multi-scale cloth drape crease micro-modulation
      const foldMottle = periodicFbm(u, v, 4, 3, 73);
      const softFold = Math.sin(v * Math.PI * 6 + foldMottle * 3.5) * 0.04;
      const shade = 0.89 + weave * 0.14 + (foldMottle - 0.5) * 0.08 + softFold;

      const idx = (y * size + x) * 4;
      albedoImg.data[idx] = Math.round(Math.max(0, Math.min(255, rPix * shade)));
      albedoImg.data[idx + 1] = Math.round(Math.max(0, Math.min(255, gPix * shade)));
      albedoImg.data[idx + 2] = Math.round(Math.max(0, Math.min(255, bPix * shade)));
      albedoImg.data[idx + 3] = 255;

      height[y * size + x] = weave * 0.65 + foldMottle * 0.25 + softFold * 2.5;

      const rough = Math.round(Math.max(0.68, Math.min(0.98, baseRough + (0.5 - weave) * 0.08)) * 255);
      roughImg.data[idx] = rough;
      roughImg.data[idx + 1] = rough;
      roughImg.data[idx + 2] = rough;
      roughImg.data[idx + 3] = 255;
    }
  }

  albedoCtx.putImageData(albedoImg, 0, 0);
  roughCtx.putImageData(roughImg, 0, 0);

  const map = configureTexture(new THREE.CanvasTexture(albedoCanvas), true, repeat[0], repeat[1], anisotropy);
  const roughnessMap = configureTexture(new THREE.CanvasTexture(roughCanvas), false, repeat[0], repeat[1], anisotropy);
  const normalMap = heightfieldToNormalTexture(height, size, style === 'poplin' || style === 'pinstripe' ? 0.35 : 0.62, repeat);
  normalMap.anisotropy = anisotropy;

  return { map, normalMap, roughnessMap };
}

/**
 * 4. Full-Grain Leather Texture for Shoes & Belts
 */
export function createLeatherTextures(hexColor, anisotropy = 4) {
  const size = 256;
  const baseColor = new THREE.Color(hexColor);
  const br = baseColor.r * 255;
  const bg = baseColor.g * 255;
  const bb = baseColor.b * 255;

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const albedoCtx = albedoCanvas.getContext('2d');
  const albedoImg = albedoCtx.createImageData(size, size);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const roughCtx = roughCanvas.getContext('2d');
  const roughImg = roughCtx.createImageData(size, size);

  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const pebble = periodicNoise(u, v, 40, 40, 123);
      const patina = periodicFbm(u, v, 6, 3, 91);
      const shade = 0.88 + patina * 0.18 + (pebble - 0.5) * 0.06;

      const idx = (y * size + x) * 4;
      albedoImg.data[idx] = Math.round(Math.min(255, br * shade));
      albedoImg.data[idx + 1] = Math.round(Math.min(255, bg * shade));
      albedoImg.data[idx + 2] = Math.round(Math.min(255, bb * shade));
      albedoImg.data[idx + 3] = 255;

      height[y * size + x] = pebble * 0.65 + patina * 0.35;

      const rough = Math.round((0.30 + (1 - patina) * 0.14 + pebble * 0.08) * 255);
      roughImg.data[idx] = rough;
      roughImg.data[idx + 1] = rough;
      roughImg.data[idx + 2] = rough;
      roughImg.data[idx + 3] = 255;
    }
  }

  albedoCtx.putImageData(albedoImg, 0, 0);
  roughCtx.putImageData(roughImg, 0, 0);

  const map = configureTexture(new THREE.CanvasTexture(albedoCanvas), true, 2, 2, anisotropy);
  const roughnessMap = configureTexture(new THREE.CanvasTexture(roughCanvas), false, 2, 2, anisotropy);
  const normalMap = heightfieldToNormalTexture(height, size, 0.9, [2, 2]);
  return { map, normalMap, roughnessMap };
}

/**
 * 5. Human Skin Micro-Pore Normal & Roughness Maps (shared across hands/neck/face)
 */
export function createSkinMicroTextures(anisotropy = 4) {
  const size = 256;
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const roughCtx = roughCanvas.getContext('2d');
  const roughImg = roughCtx.createImageData(size, size);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const pore = periodicNoise(u, v, 56, 56, 313);
      const sub = periodicFbm(u, v, 10, 3, 219);
      height[y * size + x] = pore * 0.55 + sub * 0.45;

      const rough = Math.round((0.46 + sub * 0.14 + (1 - pore) * 0.06) * 255);
      const idx = (y * size + x) * 4;
      roughImg.data[idx] = rough;
      roughImg.data[idx + 1] = rough;
      roughImg.data[idx + 2] = rough;
      roughImg.data[idx + 3] = 255;
    }
  }

  roughCtx.putImageData(roughImg, 0, 0);
  const roughnessMap = configureTexture(new THREE.CanvasTexture(roughCanvas), false, 3, 3, anisotropy);
  const normalMap = heightfieldToNormalTexture(height, size, 0.45, [3, 3]);
  return { normalMap, roughnessMap };
}

/**
 * 6. Per-Dancer Sculpted Head Albedo Texture (UV mapped to SphereGeometry facing +Z)
 * In Three.js SphereGeometry:
 *   phi = u * 2*PI, theta = (1 - v) * PI
 *   x = -cos(phi)*sin(theta), z = sin(phi)*sin(theta)
 *   So front face (+Z, x=0) sits right at u = 0.25!
 *   v = 0.5 is equator (eye/nose bridge level), v = 1.0 is top of head, v = 0.0 is bottom/chin.
 */
export function createFaceAlbedoTexture(profile) {
  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // Fill with base skin color
  ctx.fillStyle = profile.skinColor;
  ctx.fillRect(0, 0, w, h);

  // Subtle organic skin tone variation across face/neck
  const skinBase = new THREE.Color(profile.skinColor);
  const warmBlush = skinBase.clone().lerp(new THREE.Color('#c86d5a'), 0.26);
  const shadowTone = skinBase.clone().multiplyScalar(0.84);
  const lipColor = skinBase.clone().lerp(new THREE.Color('#9e534a'), 0.48);

  const cx = w * 0.25; // Front center (+Z) in Three.js SphereGeometry UV

  // Helper to paint soft radial warmth/shading
  const radialSpot = (x, y, rx, ry, colorHex, alpha) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(rx, ry);
    const grad = ctx.createRadialGradient(0, 0, 0.05, 0, 0, 1);
    const c = new THREE.Color(colorHex);
    const rgb = `${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)}`;
    grad.addColorStop(0, `rgba(${rgb},${alpha})`);
    grad.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, 1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  // Warm cheek undertones, nose bridge & natural Mediterranean shading (prevents pale mannequin look!)
  radialSpot(cx - 34, h * 0.54, 26, 20, '#' + warmBlush.getHexString(), 0.38);
  radialSpot(cx + 34, h * 0.54, 26, 20, '#' + warmBlush.getHexString(), 0.38);
  radialSpot(cx, h * 0.56, 13, 18, '#' + warmBlush.getHexString(), 0.32);

  // Expressive orbital depth & subtle lash/eyebrow shadow
  radialSpot(cx - 24, h * 0.47, 19, 13, '#' + shadowTone.getHexString(), 0.44);
  radialSpot(cx + 24, h * 0.47, 19, 13, '#' + shadowTone.getHexString(), 0.44);

  // Crisp painted eyebrow definition complementing 3D sculpted brows
  const hairCol = new THREE.Color(profile.hairColor);
  const hairRgb = `${Math.round(hairCol.r * 255)},${Math.round(hairCol.g * 255)},${Math.round(hairCol.b * 255)}`;
  ctx.save();
  ctx.strokeStyle = `rgba(${hairRgb}, 0.72)`;
  ctx.lineCap = 'round';
  ctx.lineWidth = 5.5;
  ctx.beginPath();
  ctx.moveTo(cx - 38, h * 0.435);
  ctx.quadraticCurveTo(cx - 24, h * 0.415, cx - 10, h * 0.430);
  ctx.moveTo(cx + 10, h * 0.430);
  ctx.quadraticCurveTo(cx + 24, h * 0.415, cx + 38, h * 0.435);
  ctx.stroke();
  ctx.restore();

  // Subtle nasolabial & jaw contour shade
  radialSpot(cx, h * 0.80, 64, 34, '#' + shadowTone.getHexString(), 0.34);

  if (profile.facialHair === 'beard' || profile.facialHair === 'stubble') {
    const density = profile.facialHair === 'beard' ? 0.58 : 0.28;
    ctx.save();
    radialSpot(cx, h * 0.72, 46, 26, profile.hairColor, density * 0.85);
    radialSpot(cx - 34, h * 0.66, 20, 24, profile.hairColor, density * 0.7);
    radialSpot(cx + 34, h * 0.66, 20, 24, profile.hairColor, density * 0.7);
    for (let i = 0; i < 650; i++) {
      const rx = (hash2(i, 1, 91) - 0.5) * 92;
      const ry = hash2(i, 2, 91) * 52;
      const px = cx + rx;
      const py = h * 0.62 + ry;
      const dist = Math.hypot(rx / 46, (ry - 24) / 28);
      if (dist < 1.0 && !(Math.abs(rx) < 16 && ry < 14 && ry > 4)) {
        ctx.fillStyle = `rgba(${hairRgb},${density * (1 - dist * 0.55) * 0.72})`;
        ctx.fillRect(px, py, 1.5, 2.2);
      }
    }
    ctx.restore();
  }

  if (profile.facialHair === 'mustache' || profile.facialHair === 'beard') {
    const mAlpha = profile.facialHair === 'mustache' ? 0.84 : 0.68;
    ctx.save();
    ctx.strokeStyle = `rgba(${hairRgb},${mAlpha})`;
    ctx.lineCap = 'round';
    ctx.lineWidth = 8.5;
    ctx.beginPath();
    ctx.moveTo(cx - 21, h * 0.635);
    ctx.quadraticCurveTo(cx, h * 0.614, cx + 21, h * 0.635);
    ctx.stroke();
    ctx.restore();
  }

  // Rich warm natural lips
  ctx.save();
  const lipHex = '#' + lipColor.getHexString();
  radialSpot(cx, h * 0.654, 17, 6.2, lipHex, 0.72);
  ctx.strokeStyle = `rgba(62, 28, 24, 0.54)`;
  ctx.lineWidth = 1.9;
  ctx.beginPath();
  ctx.moveTo(cx - 14, h * 0.655);
  ctx.quadraticCurveTo(cx, h * 0.660, cx + 14, h * 0.655);
  ctx.stroke();
  ctx.restore();

  // Subtle scalp hairline shading on top/back so scalp blends seamlessly under sculpted hair
  radialSpot(w * 0.75, h * 0.35, 190, 145, profile.hairColor, 0.55);
  radialSpot(cx, h * 0.16, 130, 80, profile.hairColor, 0.45);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * 7. Traditional Anatolian Red & White Patterned Mendil (Handkerchief)
 * Crimson-red woven linen base with geometric white motifs, inner border frame, and corner stars.
 */
export function createMendilTextures(anisotropy = 4) {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  // Rich crimson red base with crisp traditional contrast
  ctx.fillStyle = '#ba1824';
  ctx.fillRect(0, 0, size, size);

  // Subtle woven linen tonal modulation
  const img = ctx.getImageData(0, 0, size, size);
  const height = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const warp = Math.sin((x / size) * 90 * Math.PI * 2) * 0.5 + 0.5;
      const weft = Math.sin((y / size) * 90 * Math.PI * 2) * 0.5 + 0.5;
      const wv = (warp + weft) * 0.5;
      height[y * size + x] = wv;
      const shade = 0.91 + wv * 0.14;
      const idx = (y * size + x) * 4;
      img.data[idx] = Math.min(255, Math.round(img.data[idx] * shade));
      img.data[idx + 1] = Math.min(255, Math.round(img.data[idx + 1] * shade));
      img.data[idx + 2] = Math.min(255, Math.round(img.data[idx + 2] * shade));
    }
  }
  ctx.putImageData(img, 0, 0);

  // White woven embroidery borders & traditional geometric Anatolian motifs
  ctx.strokeStyle = '#f7f2ea';
  ctx.fillStyle = '#f7f2ea';

  // Outer delicate lace-like dotted hem border
  ctx.lineWidth = 4;
  ctx.strokeRect(12, 12, size - 24, size - 24);
  ctx.lineWidth = 2.5;
  ctx.strokeRect(24, 24, size - 48, size - 48);

  // Inner geometric diamond band along all 4 sides
  const drawDiamond = (cx, cy, r) => {
    ctx.beginPath();
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx + r, cy);
    ctx.lineTo(cx, cy + r);
    ctx.lineTo(cx - r, cy);
    ctx.closePath();
    ctx.fill();
  };

  const step = 28;
  for (let p = 46; p <= size - 46; p += step) {
    drawDiamond(p, 42, 6);
    drawDiamond(p, size - 42, 6);
    drawDiamond(42, p, 6);
    drawDiamond(size - 42, p, 6);
  }

  // Secondary inner crimson-white frame
  ctx.lineWidth = 3;
  ctx.strokeRect(62, 62, size - 124, size - 124);

  // Traditional 8-point Anatolian star medallions in corners and center
  const drawStar = (cx, cy, rOuter, rInner) => {
    ctx.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI) / 8;
      const r = i % 2 === 0 ? rOuter : rInner;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    // Red core dot
    ctx.save();
    ctx.fillStyle = '#a81822';
    ctx.beginPath();
    ctx.arc(cx, cy, rInner * 0.55, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  drawStar(105, 105, 22, 10);
  drawStar(size - 105, 105, 22, 10);
  drawStar(105, size - 105, 22, 10);
  drawStar(size - 105, size - 105, 22, 10);
  drawStar(size / 2, size / 2, 46, 20);

  // Fine white lattice accents in center field
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(247, 242, 234, 0.55)';
  ctx.beginPath();
  ctx.moveTo(size / 2, 76);
  ctx.lineTo(size - 76, size / 2);
  ctx.lineTo(size / 2, size - 76);
  ctx.lineTo(76, size / 2);
  ctx.closePath();
  ctx.stroke();

  // Delicate corner tassels/scallops along outer edge
  ctx.fillStyle = '#faf5ed';
  for (let p = 8; p < size; p += 16) {
    ctx.beginPath();
    ctx.arc(p, 5, 3.5, 0, Math.PI * 2);
    ctx.arc(p, size - 5, 3.5, 0, Math.PI * 2);
    ctx.arc(5, p, 3.5, 0, Math.PI * 2);
    ctx.arc(size - 5, p, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Delicate lace / fringed needlework (oya / saçak) scalloped alpha mask around all 4 edges!
  const alphaCanvas = document.createElement('canvas');
  alphaCanvas.width = size;
  alphaCanvas.height = size;
  const aCtx = alphaCanvas.getContext('2d');
  aCtx.fillStyle = '#000000';
  aCtx.fillRect(0, 0, size, size);
  aCtx.fillStyle = '#ffffff';
  aCtx.fillRect(10, 10, size - 20, size - 20);

  // Scalloped oya lace edge beads & fine fringe tassels around perimeter
  for (let p = 10; p <= size - 10; p += 14) {
    aCtx.beginPath();
    aCtx.arc(p, 9, 6.5, 0, Math.PI * 2);
    aCtx.arc(p, size - 9, 6.5, 0, Math.PI * 2);
    aCtx.arc(9, p, 6.5, 0, Math.PI * 2);
    aCtx.arc(size - 9, p, 6.5, 0, Math.PI * 2);
    aCtx.fill();
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = anisotropy;
  map.needsUpdate = true;

  const alphaMap = new THREE.CanvasTexture(alphaCanvas);
  alphaMap.colorSpace = THREE.NoColorSpace;
  alphaMap.needsUpdate = true;

  const normalMap = heightfieldToNormalTexture(height, size, 1.05, [1, 1]);
  normalMap.anisotropy = anisotropy;

  return { map, normalMap, alphaMap };
}

/**
 * 8. Soft Radial Contact Shadow Blob Texture for Grounded Foot Contact
 */
export function createContactShadowTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0.0, 'rgba(18, 12, 8, 0.62)');
  grad.addColorStop(0.45, 'rgba(22, 15, 10, 0.28)');
  grad.addColorStop(0.78, 'rgba(22, 15, 10, 0.08)');
  grad.addColorStop(1.0, 'rgba(22, 15, 10, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * 9. Rich Dark Walnut Wood Grain Texture (for Coffee Table, Asma Davul shell, Zurna)
 */
export function createWalnutWoodTextures(baseHex = '#523420', repeat = [2, 2], anisotropy = 8) {
  const size = 512;
  const baseCol = new THREE.Color(baseHex);
  const br = baseCol.r * 255;
  const bg = baseCol.g * 255;
  const bb = baseCol.b * 255;

  const aCanvas = document.createElement('canvas');
  aCanvas.width = size;
  aCanvas.height = size;
  const aCtx = aCanvas.getContext('2d');
  const aImg = aCtx.createImageData(size, size);

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d');
  const rImg = rCtx.createImageData(size, size);

  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const n1 = periodicFbm(u, v, 4, 4, 401);
      const warp = Math.sin(u * Math.PI * 2 + n1 * 4.5) * 0.25;
      const rings = Math.sin((v * 18 + warp) * Math.PI * 2) * 0.5 + 0.5;
      const fiber = periodicNoise(u, v, 8, 96, 511);
      const shade = 0.78 + rings * 0.26 + (fiber - 0.5) * 0.1;

      const idx = (y * size + x) * 4;
      aImg.data[idx] = Math.round(Math.min(255, br * shade));
      aImg.data[idx + 1] = Math.round(Math.min(255, bg * shade));
      aImg.data[idx + 2] = Math.round(Math.min(255, bb * shade));
      aImg.data[idx + 3] = 255;

      height[y * size + x] = rings * 0.65 + fiber * 0.35;
      const rough = Math.round((0.26 + (1 - rings) * 0.14 + fiber * 0.06) * 255);
      rImg.data[idx] = rough;
      rImg.data[idx + 1] = rough;
      rImg.data[idx + 2] = rough;
      rImg.data[idx + 3] = 255;
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const map = configureTexture(new THREE.CanvasTexture(aCanvas), true, repeat[0], repeat[1], anisotropy);
  const roughnessMap = configureTexture(new THREE.CanvasTexture(rCanvas), false, repeat[0], repeat[1], anisotropy);
  const normalMap = heightfieldToNormalTexture(height, size, 1.0, repeat);
  normalMap.anisotropy = anisotropy;
  return { map, normalMap, roughnessMap };
}

/**
 * 10. Traditional Calfskin Parchment Drumhead Texture for Asma Davul
 */
export function createDrumheadTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  const grad = ctx.createRadialGradient(size / 2, size / 2, 12, size / 2, size / 2, size / 2);
  grad.addColorStop(0.0, '#e3d2b4');
  grad.addColorStop(0.62, '#d8c29e');
  grad.addColorStop(0.88, '#bf9f74');
  grad.addColorStop(1.0, '#8f6d46');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Subtle organic parchment mottling & center strike patina
  for (let i = 0; i < 420; i++) {
    const px = hash2(i, 1, 809) * size;
    const py = hash2(i, 2, 809) * size;
    const rad = 3 + hash2(i, 3, 809) * 14;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(130, 96, 58, 0.05)' : 'rgba(255, 245, 224, 0.06)';
    ctx.beginPath();
    ctx.arc(px, py, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle circular hoop border ring
  ctx.strokeStyle = 'rgba(92, 62, 34, 0.45)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size * 0.45, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
