import * as THREE from 'three';

/**
 * Architectural Modern Walnut Coffee Table with an Interactive Illuminated Red Start/Stop Button.
 * - Placed centrally opposite the Halay arc at (0, 0, 3.05) for easy player walk-up (E key) or mouse click.
 * - Features spring-damped physical press animation, active emissive glow ring, and collision box.
 */
export class CoffeeTableButton {
  constructor(walnutTextures, contactShadowTex, position = new THREE.Vector3(0, 0, 3.05)) {
    this.group = new THREE.Group();
    this.group.name = 'CoffeeTableAndRedButton';
    this.group.position.copy(position);

    this.isActive = false;
    this.isHovered = false;
    this.isPlayerNear = false;
    this.pressAnim = 0; // 0 = up, 1 = fully pressed
    this.pressVelocity = 0;

    this.interactiveMeshes = [];
    this.tableW = 1.38;
    this.tableD = 0.82;
    this.tableH = 0.62;

    // AABB collision bounds in world space (expanded slightly for player radius)
    this.collider = {
      minX: position.x - this.tableW * 0.5 - 0.14,
      maxX: position.x + this.tableW * 0.5 + 0.14,
      minZ: position.z - this.tableD * 0.5 - 0.14,
      maxZ: position.z + this.tableD * 0.5 + 0.14,
    };

    this._buildTable(walnutTextures, contactShadowTex);
    this._buildRedButton();

    this.buttonWorldPos = new THREE.Vector3(position.x, this.tableH + 0.08, position.z);
  }

  _buildTable(walnutTex, contactShadowTex) {
    const woodMat = new THREE.MeshPhysicalMaterial({
      map: walnutTex.map,
      normalMap: walnutTex.normalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: walnutTex.roughnessMap,
      roughness: 1.0,
      metalness: 0.0,
      clearcoat: 0.42,
      clearcoatRoughness: 0.24,
      envMapIntensity: 1.05,
    });

    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xc9a35d,
      roughness: 0.26,
      metalness: 0.88,
      envMapIntensity: 1.3,
    });

    const darkFrameMat = new THREE.MeshStandardMaterial({
      color: 0x22201f,
      roughness: 0.42,
      metalness: 0.65,
      envMapIntensity: 1.0,
    });

    // Rounded-rectangle beveled walnut tabletop
    const makeRoundedRectShape = (w, d, r) => {
      const s = new THREE.Shape();
      const hw = w / 2, hd = d / 2;
      s.moveTo(-hw + r, -hd);
      s.lineTo(hw - r, -hd);
      s.quadraticCurveTo(hw, -hd, hw, -hd + r);
      s.lineTo(hw, hd - r);
      s.quadraticCurveTo(hw, hd, hw - r, hd);
      s.lineTo(-hw + r, hd);
      s.quadraticCurveTo(-hw, hd, -hw, hd - r);
      s.lineTo(-hw, -hd + r);
      s.quadraticCurveTo(-hw, -hd, -hw + r, -hd);
      return s;
    };

    const topThickness = 0.048;
    const topGeo = new THREE.ExtrudeGeometry(makeRoundedRectShape(this.tableW, this.tableD, 0.08), {
      depth: topThickness,
      bevelEnabled: true,
      bevelThickness: 0.010,
      bevelSize: 0.010,
      bevelSegments: 4,
      curveSegments: 16,
    });
    topGeo.rotateX(Math.PI / 2);
    const tabletop = new THREE.Mesh(topGeo, woodMat);
    tabletop.position.y = this.tableH - 0.008;
    tabletop.castShadow = true;
    tabletop.receiveShadow = true;
    this.group.add(tabletop);

    // Subtle dark steel apron rail underneath tabletop
    const apron = new THREE.Mesh(
      new THREE.BoxGeometry(this.tableW - 0.18, 0.036, this.tableD - 0.16),
      darkFrameMat
    );
    apron.position.y = this.tableH - topThickness - 0.028;
    apron.castShadow = true;
    this.group.add(apron);

    // Architectural lower shelf (y = 0.19)
    const shelfGeo = new THREE.ExtrudeGeometry(makeRoundedRectShape(this.tableW - 0.16, this.tableD - 0.16, 0.05), {
      depth: 0.022,
      bevelEnabled: true,
      bevelThickness: 0.004,
      bevelSize: 0.004,
      bevelSegments: 2,
      curveSegments: 10,
    });
    shelfGeo.rotateX(Math.PI / 2);
    const shelf = new THREE.Mesh(shelfGeo, woodMat);
    shelf.position.y = 0.205;
    shelf.castShadow = true;
    shelf.receiveShadow = true;
    this.group.add(shelf);

    // 4 tapered walnut legs with brushed brass foot ferrules resting cleanly at y = 0
    const legOffsets = [
      [-this.tableW * 0.41, -this.tableD * 0.36],
      [this.tableW * 0.41, -this.tableD * 0.36],
      [-this.tableW * 0.41, this.tableD * 0.36],
      [this.tableW * 0.41, this.tableD * 0.36],
    ];
    const legH = this.tableH - topThickness - 0.02;
    const legGeo = new THREE.CylinderGeometry(0.026, 0.017, legH, 16);
    const ferruleGeo = new THREE.CylinderGeometry(0.0195, 0.0175, 0.068, 16);

    for (const [lx, lz] of legOffsets) {
      const legGrp = new THREE.Group();
      legGrp.position.set(lx, 0, lz);
      // Slight subtle mid-century outward splay
      legGrp.rotation.z = lx > 0 ? 0.045 : -0.045;
      legGrp.rotation.x = lz > 0 ? -0.045 : 0.045;

      const leg = new THREE.Mesh(legGeo, woodMat);
      leg.position.y = legH / 2 + 0.005;
      leg.castShadow = true;
      leg.receiveShadow = true;
      legGrp.add(leg);

      const ferrule = new THREE.Mesh(ferruleGeo, brassMat);
      ferrule.position.y = 0.034;
      ferrule.castShadow = true;
      legGrp.add(ferrule);

      this.group.add(legGrp);

      // Crisp grounded floor contact shadow AO decal directly beneath every brass leg!
      const legAO = new THREE.Mesh(
        new THREE.PlaneGeometry(0.18, 0.18),
        new THREE.MeshBasicMaterial({
          map: contactShadowTex,
          transparent: true,
          opacity: 0.85,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -1,
        })
      );
      legAO.rotation.x = -Math.PI / 2;
      legAO.position.set(lx, 0.0022, lz);
      this.group.add(legAO);
    }

    // Grounded soft floor contact shadow underneath coffee table
    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(this.tableW * 1.42, this.tableD * 1.50),
      new THREE.MeshBasicMaterial({
        map: contactShadowTex,
        transparent: true,
        opacity: 0.62,
        depthWrite: false,
      })
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = 0.0018;
    this.group.add(shadowPlane);
  }

  _buildRedButton() {
    const baseY = this.tableH + 0.002;
    const btnGroup = new THREE.Group();
    btnGroup.position.set(0, baseY, 0);
    this.group.add(btnGroup);

    // 1. Machined dark steel & brushed aluminum pedestal bezel
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0x363940,
      roughness: 0.28,
      metalness: 0.86,
      envMapIntensity: 1.35,
    });
    const chromeMat = new THREE.MeshStandardMaterial({
      color: 0xd8dce3,
      roughness: 0.18,
      metalness: 0.94,
      envMapIntensity: 1.45,
    });

    const outerBase = new THREE.Mesh(new THREE.CylinderGeometry(0.158, 0.175, 0.036, 36), steelMat);
    outerBase.position.y = 0.018;
    outerBase.castShadow = true;
    outerBase.receiveShadow = true;
    btnGroup.add(outerBase);

    const chromeRing = new THREE.Mesh(new THREE.TorusGeometry(0.132, 0.015, 16, 40), chromeMat);
    chromeRing.rotation.x = Math.PI / 2;
    chromeRing.position.y = 0.038;
    chromeRing.castShadow = true;
    btnGroup.add(chromeRing);

    // 4 tiny machined bolts around the base collar
    const boltGeo = new THREE.CylinderGeometry(0.007, 0.007, 0.008, 6);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      const bolt = new THREE.Mesh(boltGeo, chromeMat);
      bolt.position.set(Math.cos(a) * 0.148, 0.036, Math.sin(a) * 0.148);
      btnGroup.add(bolt);
    }

    // 2. Luminous LED Status Halo Ring
    this.haloMat = new THREE.MeshStandardMaterial({
      color: 0xff3b30,
      emissive: 0xff2218,
      emissiveIntensity: 0.65,
      roughness: 0.2,
      metalness: 0.1,
    });
    const haloRing = new THREE.Mesh(new THREE.TorusGeometry(0.118, 0.0075, 12, 40), this.haloMat);
    haloRing.rotation.x = Math.PI / 2;
    haloRing.position.y = 0.044;
    btnGroup.add(haloRing);

    // 3. Movable Plunger + Glossy Crimson Dome Button
    this.plungerGroup = new THREE.Group();
    this.plungerBaseY = 0.040;
    this.plungerGroup.position.y = this.plungerBaseY;
    btnGroup.add(this.plungerGroup);

    this.domeMat = new THREE.MeshPhysicalMaterial({
      color: 0xc9161d,
      emissive: 0x6b070b,
      emissiveIntensity: 0.35,
      roughness: 0.14,
      metalness: 0.04,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      reflectivity: 0.95,
      envMapIntensity: 1.25,
    });

    // Cylindrical plunger skirt
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.108, 0.036, 32), this.domeMat);
    skirt.position.y = 0.018;
    skirt.castShadow = true;
    this.plungerGroup.add(skirt);

    // Rounded glossy dome cap
    const domeGeo = new THREE.SphereGeometry(0.105, 32, 18, 0, Math.PI * 2, 0, Math.PI * 0.5);
    domeGeo.scale(1, 0.44, 1);
    const dome = new THREE.Mesh(domeGeo, this.domeMat);
    dome.position.y = 0.034;
    dome.castShadow = true;
    this.plungerGroup.add(dome);

    // Invisible slightly larger click hitbox for effortless mouse raycasting
    const hitMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.18, 0.15, 16),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    );
    hitMesh.position.y = 0.06;
    hitMesh.userData.isRedButton = true;
    btnGroup.add(hitMesh);

    this.interactiveMeshes.push(hitMesh, dome, skirt, outerBase);

    // Subtle glowing accent point light right above the red button
    this.glowLight = new THREE.PointLight(0xff3828, 0.6, 2.8, 1.8);
    this.glowLight.position.set(0, 0.16, 0);
    btnGroup.add(this.glowLight);
  }

  triggerPress(newActiveState) {
    this.isActive = Boolean(newActiveState);
    // Crisp downward mechanical impulse
    this.pressAnim = 1.0;
    this.pressVelocity = -4.5;
  }

  update(dt, elapsedTime, audioEnergy = 0) {
    const safeDt = Math.min(dt, 0.05);

    // Spring-damped physical plunger rebound
    const targetRest = this.isActive ? 0.22 : 0.0; // Latches slightly lower when active!
    const stiffness = 85;
    const damping = 12;
    const force = (targetRest - this.pressAnim) * stiffness;
    this.pressVelocity += force * safeDt;
    this.pressVelocity *= Math.exp(-damping * safeDt);
    this.pressAnim = THREE.MathUtils.clamp(this.pressAnim + this.pressVelocity * safeDt, 0, 1.05);

    this.plungerGroup.position.y = this.plungerBaseY - this.pressAnim * 0.022;

    // Luminous LED ring & dome glow feedback
    const hoverBoost = this.isHovered || this.isPlayerNear ? 0.55 : 0.0;
    if (this.isActive) {
      const pulse = 0.85 + Math.sin(elapsedTime * 6.5) * 0.25 + audioEnergy * 1.4;
      this.haloMat.color.setHex(0xff5238);
      this.haloMat.emissive.setHex(0xff3b1f);
      this.haloMat.emissiveIntensity = 2.4 * pulse + hoverBoost;
      this.domeMat.emissive.setHex(0xb81414);
      this.domeMat.emissiveIntensity = 0.72 + audioEnergy * 0.55 + hoverBoost * 0.3;
      this.glowLight.color.setHex(0xff4228);
      this.glowLight.intensity = 1.8 + audioEnergy * 2.4;
    } else {
      const standbyPulse = 0.55 + Math.sin(elapsedTime * 2.2) * 0.25;
      this.haloMat.color.setHex(0xd9302a);
      this.haloMat.emissive.setHex(0xcc1a14);
      this.haloMat.emissiveIntensity = 0.65 * standbyPulse + hoverBoost * 1.1;
      this.domeMat.emissive.setHex(0x520608);
      this.domeMat.emissiveIntensity = 0.22 + hoverBoost * 0.45;
      this.glowLight.color.setHex(0xff2c20);
      this.glowLight.intensity = 0.35 + hoverBoost * 0.7;
    }
  }
}
