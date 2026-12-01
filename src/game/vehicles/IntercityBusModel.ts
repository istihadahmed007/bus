import * as THREE from 'three';
import type { BusLiveryPalette } from '../career/careerCatalog';
import type { ProceduralTextureSet } from '../textures/proceduralTextures';

export interface WheelRig {
  /** Positioned dynamically from Rapier chassis-local wheel connection + suspension length */
  mountGroup: THREE.Group;
  /** Rotates around Y for front-wheel steering */
  steerGroup: THREE.Group;
  /** Rotates around X for rolling wheel spin */
  spinGroup: THREE.Group;
  /** Telescopic strut scaling between chassis wheel arch and wheel hub */
  strutMesh: THREE.Mesh;
  /** Nominal chassis-local attachment point (top of suspension strut) */
  anchorY: number;
}

export interface BusSystemsVisualState {
  headlightsOn: boolean;
  leftBlinkOn: boolean;
  rightBlinkOn: boolean;
  braking: boolean;
  reversing: boolean;
  doorProgress: number; // 0 = closed, 1 = open
  wiperAngleRad: number; // 0..1.18 rad
  steeringWheelRad: number;
  headlightBeamFactor?: number;
  dashboardBacklight?: number;
  nightFactor?: number;
}

export interface IntercityBusRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  customModelAnchor: THREE.Group;
  wheels: WheelRig[]; // [FL, FR, RL, RR]
  steeringWheelPivot: THREE.Group;
  frontDoorPivot: THREE.Group;
  rearDoorPivot: THREE.Group;
  wiperLeftPivot: THREE.Group;
  wiperRightPivot: THREE.Group;
  cockpitCameraAnchor: THREE.Object3D;
  headlightBeamGroup: THREE.Group;
  headlightMaterial: THREE.MeshStandardMaterial;
  leftIndicatorMaterial: THREE.MeshStandardMaterial;
  rightIndicatorMaterial: THREE.MeshStandardMaterial;
  brakeLightMaterial: THREE.MeshStandardMaterial;
  reverseLightMaterial: THREE.MeshStandardMaterial;
  contactShadow: THREE.Mesh;
  updateSystemsVisuals: (state: BusSystemsVisualState) => void;
  setLights: (braking: boolean, reversing: boolean) => void;
  setBusLivery: (palette: BusLiveryPalette, routeLedText?: string) => void;
  setCustomGlbBody: (customModel: THREE.Group | null, hasCustomWheels?: boolean) => void;
  dispose: () => void;
}

export const BUS_DIMENSIONS = {
  length: 11.4,
  width: 2.55,
  height: 3.35,
  wheelRadius: 0.54,
  wheelWidth: 0.34,
  wheelbaseFrontZ: -3.45,
  wheelbaseRearZ: 3.25,
  trackHalfX: 1.18,
};

/**
 * Builds a multi-part composite Bangladeshi Intercity AC Coach (Bangla Express)
 * facing -Z (forward), featuring:
 * - Standardized GLB-compatible node hierarchy (`Wheel_FL/FR/RL/RR`, `SteeringWheel`,
 *   `Door_Front`, `Door_Rear`, `Wiper_L`, `Wiper_R`, `CockpitCamera`, light groups)
 * - Semi-transparent front windshield & side panoramic glass revealing a detailed
 *   right-hand-drive cockpit, glowing dashboard, and 10 rows of passenger seating
 * - Curb-side (-X) pneumatic doors with recessed illuminated stepwells
 * - Multi-element projector headlights, independent L/R turn indicators, brake & reverse clusters
 */
export function createIntercityBusModel(textures: ProceduralTextureSet): IntercityBusRig {
  const root = new THREE.Group();
  root.name = 'IntercityBusRoot';

  const bodyGroup = new THREE.Group();
  bodyGroup.name = 'ProceduralIntercityCoach';
  root.add(bodyGroup);

  const customModelAnchor = new THREE.Group();
  customModelAnchor.name = 'CustomGlbBusAnchor';
  customModelAnchor.visible = false;
  root.add(customModelAnchor);

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // --- Shared PBR Materials ---
  const emeraldPaintMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0b5e3c,
      roughness: 0.3,
      metalness: 0.24,
    }),
  );
  const creamRoofMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf1ece0,
      roughness: 0.42,
      metalness: 0.08,
    }),
  );
  const liverySideMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.busLivery,
      roughness: 0.34,
      metalness: 0.18,
    }),
  );
  const crimsonAccentMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc82333,
      roughness: 0.34,
      metalness: 0.16,
    }),
  );
  const goldAccentMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe9b232,
      roughness: 0.3,
      metalness: 0.45,
    }),
  );
  const darkTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1c2024,
      roughness: 0.78,
      metalness: 0.12,
    }),
  );
  const cabinFloorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x262c30,
      roughness: 0.85,
      metalness: 0.05,
    }),
  );
  const seatFabricMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x184e68,
      roughness: 0.82,
      metalness: 0.04,
    }),
  );
  const seatTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd99b26,
      roughness: 0.65,
      metalness: 0.1,
    }),
  );
  const chromeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe6ecf2,
      roughness: 0.14,
      metalness: 0.92,
    }),
  );
  const mirrorGlassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xb7dcf0,
      emissive: 0x396885,
      emissiveIntensity: 0.38,
      roughness: 0.06,
      metalness: 0.65,
    }),
  );
  const clearWindshieldMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x19313d,
      transparent: true,
      opacity: 0.28,
      roughness: 0.06,
      metalness: 0.14,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const sideGlassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x142834,
      transparent: true,
      opacity: 0.34,
      roughness: 0.08,
      metalness: 0.16,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const headlightMaterial = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfff8dc,
      emissive: 0xffe8a3,
      emissiveIntensity: 2.2,
      roughness: 0.12,
      metalness: 0.12,
    }),
  );
  const drlMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xd8f3ff,
      emissiveIntensity: 1.4,
      roughness: 0.18,
      metalness: 0.1,
    }),
  );
  const leftIndicatorMaterial = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x9c5a08,
      emissive: 0xff9800,
      emissiveIntensity: 0.15,
      roughness: 0.24,
      metalness: 0.1,
    }),
  );
  const rightIndicatorMaterial = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x9c5a08,
      emissive: 0xff9800,
      emissiveIntensity: 0.15,
      roughness: 0.24,
      metalness: 0.1,
    }),
  );
  const markerAmberMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffa724,
      emissive: 0xff8c00,
      emissiveIntensity: 0.7,
      roughness: 0.25,
      metalness: 0.1,
    }),
  );
  const brakeLightMaterial = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x991118,
      emissive: 0xff1e27,
      emissiveIntensity: 0.4,
      roughness: 0.22,
      metalness: 0.1,
    }),
  );
  const reverseLightMaterial = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdce4ea,
      emissive: 0xffffff,
      emissiveIntensity: 0.05,
      roughness: 0.2,
      metalness: 0.1,
    }),
  );
  const ledBoardMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.busLedBoard,
      emissiveMap: textures.busLedBoard,
      emissive: 0xffffff,
      emissiveIntensity: 0.95,
      roughness: 0.2,
      metalness: 0.1,
    }),
  );
  const cockpitDashMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.busCockpitDash,
      emissiveMap: textures.busCockpitDash,
      emissive: 0xffffff,
      emissiveIntensity: 0.9,
      roughness: 0.25,
      metalness: 0.1,
    }),
  );
  const frontPlateMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.busFrontPlate,
      roughness: 0.35,
      metalness: 0.1,
    }),
  );

  // Chassis local Y = 0 sits at physics rigidbody center (~1.35m above road)
  // Bottom skirt sits at y = -0.82, roof top at y = +1.98
  const baseOffsetY = -0.82;

  // 1. Primary Sculpted Lower Coach Hull (beveled ExtrudeGeometry between front/rear door bays)
  const midHullShape = new THREE.Shape();
  midHullShape.moveTo(-4.36, 0.18);
  midHullShape.lineTo(4.18, 0.18);
  midHullShape.lineTo(4.18, 1.38);
  midHullShape.lineTo(-4.36, 1.38);
  midHullShape.closePath();

  const midHullGeo = trackGeo(
    new THREE.ExtrudeGeometry(midHullShape, {
      depth: 2.38,
      bevelEnabled: true,
      bevelThickness: 0.08,
      bevelSize: 0.06,
      bevelSegments: 2,
    }),
  );
  midHullGeo.translate(0, 0, -1.19);
  midHullGeo.rotateY(-Math.PI / 2);
  const midHullMesh = new THREE.Mesh(midHullGeo, emeraldPaintMat);
  midHullMesh.position.y = baseOffsetY;
  midHullMesh.castShadow = true;
  midHullMesh.receiveShadow = true;
  bodyGroup.add(midHullMesh);

  // Front & Rear End Hull Sections (recessed slightly on -X curb side for working door stepwells!)
  const frontMaskShape = new THREE.Shape();
  frontMaskShape.moveTo(-5.55, 0.26);
  frontMaskShape.lineTo(-4.34, 0.26);
  frontMaskShape.lineTo(-4.34, 1.38);
  frontMaskShape.lineTo(-5.48, 1.38);
  frontMaskShape.lineTo(-5.68, 0.92);
  frontMaskShape.lineTo(-5.68, 0.34);
  frontMaskShape.closePath();

  const frontMaskGeo = trackGeo(
    new THREE.ExtrudeGeometry(frontMaskShape, {
      depth: 1.92,
      bevelEnabled: true,
      bevelThickness: 0.07,
      bevelSize: 0.05,
      bevelSegments: 2,
    }),
  );
  // Span x = -0.68 to +1.24 (leaves -1.27..-0.68 open on -X side for front entry steps)
  frontMaskGeo.translate(0, 0, -0.68);
  frontMaskGeo.rotateY(-Math.PI / 2);
  const frontMaskMesh = new THREE.Mesh(frontMaskGeo, emeraldPaintMat);
  frontMaskMesh.position.y = baseOffsetY;
  frontMaskMesh.castShadow = true;
  frontMaskMesh.receiveShadow = true;
  bodyGroup.add(frontMaskMesh);

  // Front nose lower apron full width across -1.22..+1.22 (ahead of door opening z = -5.66..-5.32)
  const frontNoseApronGeo = trackGeo(new THREE.BoxGeometry(2.44, 1.12, 0.42));
  const frontNoseApron = new THREE.Mesh(frontNoseApronGeo, emeraldPaintMat);
  frontNoseApron.position.set(0, baseOffsetY + 0.82, -5.48);
  frontNoseApron.castShadow = true;
  bodyGroup.add(frontNoseApron);

  const rearMaskShape = new THREE.Shape();
  rearMaskShape.moveTo(4.16, 0.24);
  rearMaskShape.lineTo(5.55, 0.24);
  rearMaskShape.lineTo(5.68, 0.46);
  rearMaskShape.lineTo(5.65, 1.38);
  rearMaskShape.lineTo(4.16, 1.38);
  rearMaskShape.closePath();

  const rearMaskGeo = trackGeo(
    new THREE.ExtrudeGeometry(rearMaskShape, {
      depth: 1.92,
      bevelEnabled: true,
      bevelThickness: 0.07,
      bevelSize: 0.05,
      bevelSegments: 2,
    }),
  );
  rearMaskGeo.translate(0, 0, -0.68);
  rearMaskGeo.rotateY(-Math.PI / 2);
  const rearMaskMesh = new THREE.Mesh(rearMaskGeo, emeraldPaintMat);
  rearMaskMesh.position.y = baseOffsetY;
  rearMaskMesh.castShadow = true;
  rearMaskMesh.receiveShadow = true;
  bodyGroup.add(rearMaskMesh);

  // Rear engine compartment full-width closure behind rear door (z = 5.26..5.68)
  const rearTailBoxGeo = trackGeo(new THREE.BoxGeometry(2.44, 1.16, 0.46));
  const rearTailBox = new THREE.Mesh(rearTailBoxGeo, emeraldPaintMat);
  rearTailBox.position.set(0, baseOffsetY + 0.84, 5.45);
  rearTailBox.castShadow = true;
  bodyGroup.add(rearTailBox);

  // 2. Side Livery Panels (right full length + left center panel between doors)
  const rightPanelGeo = trackGeo(new THREE.PlaneGeometry(10.75, 1.18));
  const rightPanel = new THREE.Mesh(rightPanelGeo, liverySideMat);
  rightPanel.position.set(1.275, baseOffsetY + 0.82, 0.02);
  rightPanel.rotation.y = Math.PI / 2;
  bodyGroup.add(rightPanel);

  const leftPanelGeo = trackGeo(new THREE.PlaneGeometry(8.46, 1.18));
  const leftPanel = new THREE.Mesh(leftPanelGeo, liverySideMat);
  leftPanel.position.set(-1.275, baseOffsetY + 0.82, -0.09);
  leftPanel.rotation.y = -Math.PI / 2;
  bodyGroup.add(leftPanel);

  // 3. Detailed Interior Cabin (Passenger Seats, Overhead Racks, Driver Cockpit & Dashboard)
  const cabinInterior = new THREE.Group();
  cabinInterior.name = 'CabinInterior';
  bodyGroup.add(cabinInterior);

  // Non-slip cabin floor & center aisle runner
  const floorDeck = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.34, 0.08, 10.65)), cabinFloorMat);
  floorDeck.position.set(0, baseOffsetY + 1.08, 0.05);
  floorDeck.receiveShadow = true;
  cabinInterior.add(floorDeck);

  const aisleStrip = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.52, 9.4)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x8f222d, roughness: 0.85, metalness: 0.02 })),
  );
  aisleStrip.rotation.x = -Math.PI / 2;
  aisleStrip.position.set(0, baseOffsetY + 1.125, 0.45);
  cabinInterior.add(aisleStrip);

  // Cream interior ceiling & subtle overhead parcel racks
  const ceilingLiner = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.26, 0.06, 9.95)), creamRoofMat);
  ceilingLiner.position.set(0, baseOffsetY + 2.52, 0.36);
  cabinInterior.add(ceilingLiner);

  const rackGeo = trackGeo(new THREE.BoxGeometry(0.42, 0.04, 8.6));
  for (const side of [-1, 1]) {
    const rack = new THREE.Mesh(rackGeo, darkTrimMat);
    rack.position.set(side * 0.94, baseOffsetY + 2.24, 0.55);
    cabinInterior.add(rack);
  }

  // 9 rows of 2+2 intercity passenger seats (4 seats per row, clean silhouettes visible through windows)
  const seatBaseGeo = trackGeo(new THREE.BoxGeometry(0.42, 0.14, 0.42));
  const seatBackGeo = trackGeo(new THREE.BoxGeometry(0.4, 0.62, 0.11));
  const headrestGeo = trackGeo(new THREE.BoxGeometry(0.32, 0.14, 0.13));
  const seatXs = [-0.92, -0.46, 0.46, 0.92];
  for (let row = 0; row < 9; row++) {
    const sz = -3.35 + row * 0.92;
    for (const sx of seatXs) {
      const cushion = new THREE.Mesh(seatBaseGeo, seatFabricMat);
      cushion.position.set(sx, baseOffsetY + 1.42, sz);
      cabinInterior.add(cushion);

      const backrest = new THREE.Mesh(seatBackGeo, seatFabricMat);
      backrest.position.set(sx, baseOffsetY + 1.74, sz + 0.18);
      backrest.rotation.x = 0.14;
      cabinInterior.add(backrest);

      const headrest = new THREE.Mesh(headrestGeo, seatTrimMat);
      headrest.position.set(sx, baseOffsetY + 2.08, sz + 0.22);
      cabinInterior.add(headrest);
    }
  }

  // Right-Hand-Drive Driver Cockpit (+X side, facing -Z)
  const driverBulkhead = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.06, 1.1, 0.08)),
    darkTrimMat,
  );
  driverBulkhead.position.set(0.65, baseOffsetY + 1.66, -3.9);
  cabinInterior.add(driverBulkhead);

  // Driver High-Back Ergonomic Seat
  const drvSeatBase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.48, 0.16, 0.48)), darkTrimMat);
  drvSeatBase.position.set(0.68, baseOffsetY + 1.4, -4.34);
  cabinInterior.add(drvSeatBase);

  const drvSeatBack = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.46, 0.72, 0.12)), seatFabricMat);
  drvSeatBack.position.set(0.68, baseOffsetY + 1.78, -4.14);
  drvSeatBack.rotation.x = 0.14;
  cabinInterior.add(drvSeatBack);

  // Sculpted Coach Dashboard & Center Switch Console (dashBody recessed forward so glowing dashDisplay shines cleanly!)
  const dashBody = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.26, 0.4, 0.5)), darkTrimMat);
  dashBody.position.set(0.58, baseOffsetY + 1.44, -5.12);
  cabinInterior.add(dashBody);

  const dashBinnacle = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.68, 0.09, 0.26)), darkTrimMat);
  dashBinnacle.position.set(0.68, baseOffsetY + 1.75, -4.96);
  cabinInterior.add(dashBinnacle);

  // Glowing Digital & Analog Cockpit Dashboard Screen cleanly proud of dashBody rear face
  const dashDisplay = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.64, 0.21)), cockpitDashMat);
  dashDisplay.position.set(0.68, baseOffsetY + 1.62, -4.83);
  dashDisplay.rotation.x = -0.34;
  cabinInterior.add(dashDisplay);

  // Center Console + Gear Shift Lever
  const centerConsole = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.24, 0.34, 0.64)), darkTrimMat);
  centerConsole.position.set(0.22, baseOffsetY + 1.3, -4.64);
  cabinInterior.add(centerConsole);

  const gearStick = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.015, 0.018, 0.28, 8)), chromeMat);
  gearStick.position.set(0.22, baseOffsetY + 1.56, -4.58);
  gearStick.rotation.x = -0.18;
  cabinInterior.add(gearStick);

  const gearKnob = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.036, 10, 10)), crimsonAccentMat);
  gearKnob.position.set(0.22, baseOffsetY + 1.69, -4.61);
  cabinInterior.add(gearKnob);

  // Angled Steering Column & Animated Steering Wheel (`SteeringWheel` GLTF node)
  const steeringColumnMount = new THREE.Group();
  steeringColumnMount.position.set(0.68, baseOffsetY + 1.63, -4.82);
  steeringColumnMount.rotation.x = -0.52;
  cabinInterior.add(steeringColumnMount);

  const steeringShaft = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.038, 0.044, 0.42, 10)),
    darkTrimMat,
  );
  steeringShaft.rotation.x = Math.PI / 2;
  steeringShaft.position.z = -0.18;
  steeringColumnMount.add(steeringShaft);

  const steeringWheelPivot = new THREE.Group();
  steeringWheelPivot.name = 'SteeringWheel';
  steeringWheelPivot.position.z = 0.05;
  steeringColumnMount.add(steeringWheelPivot);

  const wheelRimGeo = trackGeo(new THREE.TorusGeometry(0.21, 0.022, 10, 28));
  const wheelRim = new THREE.Mesh(wheelRimGeo, darkTrimMat);
  steeringWheelPivot.add(wheelRim);

  // Top yellow center-marker ring on steering wheel so rotation is unmistakably clear
  const wheelMarker = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.038, 0.05, 0.05)),
    goldAccentMat,
  );
  wheelMarker.position.set(0, 0.21, 0);
  steeringWheelPivot.add(wheelMarker);

  const spokeHoriz = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.39, 0.032, 0.024)), chromeMat);
  steeringWheelPivot.add(spokeHoriz);

  const spokeLower = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.036, 0.2, 0.024)), chromeMat);
  spokeLower.position.y = -0.1;
  steeringWheelPivot.add(spokeLower);

  const hornHub = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.068, 0.068, 0.045, 16)), darkTrimMat);
  hornHub.rotation.x = Math.PI / 2;
  steeringWheelPivot.add(hornHub);

  // Cockpit Driver Camera Eye Anchor (`CockpitCamera` GLTF node)
  const cockpitCameraAnchor = new THREE.Object3D();
  cockpitCameraAnchor.name = 'CockpitCamera';
  cockpitCameraAnchor.position.set(0.68, baseOffsetY + 1.98, -4.22);
  bodyGroup.add(cockpitCameraAnchor);

  // 4. Illuminated Stepwells & Articulated Working Passenger Doors (-X Curb Side)
  const buildStepwell = (zCenter: number) => {
    const well = new THREE.Group();
    // Recessed inner bulkhead behind door
    const backWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.08, 1.06, 1.1)), darkTrimMat);
    backWall.position.set(-0.72, baseOffsetY + 0.72, zCenter);
    well.add(backWall);

    // Three aluminum stair treads leading up to cabin deck
    for (let s = 0; s < 3; s++) {
      const tread = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.56, 0.05, 1.04)), chromeMat);
      tread.position.set(-0.98 + s * 0.14, baseOffsetY + 0.34 + s * 0.24, zCenter);
      well.add(tread);
    }

    // Yellow safety grab stanchion pole inside doorway
    const rail = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.022, 0.022, 1.45, 8)), goldAccentMat);
    rail.position.set(-0.88, baseOffsetY + 1.5, zCenter + 0.42);
    well.add(rail);

    bodyGroup.add(well);
  };

  buildStepwell(-4.9);
  buildStepwell(4.72);

  const createDoorLeaf = (name: string, zCenter: number): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.name = name;
    pivot.position.set(-1.26, baseOffsetY + 1.32, zCenter - 0.5);

    const doorFrame = new THREE.Group();
    doorFrame.position.set(0, 0, 0.5);
    pivot.add(doorFrame);

    // Lower emerald door skirt
    const lowerDoor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.06, 1.04, 1.02)), emeraldPaintMat);
    lowerDoor.position.set(0, -0.5, 0);
    lowerDoor.castShadow = true;
    doorFrame.add(lowerDoor);

    // Gold stripe across door
    const stripe = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.07, 0.1, 1.02)), goldAccentMat);
    stripe.position.set(0, -0.05, 0);
    doorFrame.add(stripe);

    // Upper transparent glass window in door
    const doorGlass = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.04, 1.12, 0.9)), clearWindshieldMat);
    doorGlass.position.set(0, 0.62, 0);
    doorGlass.renderOrder = 2;
    doorFrame.add(doorGlass);

    // Top/bottom/side door frame mullions
    const topRail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.07, 0.09, 1.02)), darkTrimMat);
    topRail.position.set(0, 1.18, 0);
    doorFrame.add(topRail);

    const midStile = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.07, 1.16, 0.06)), darkTrimMat);
    midStile.position.set(0, 0.62, 0);
    doorFrame.add(midStile);

    bodyGroup.add(pivot);
    return pivot;
  };

  const frontDoorPivot = createDoorLeaf('Door_Front', -4.9);
  const rearDoorPivot = createDoorLeaf('Door_Rear', 4.72);

  // 5. Panoramic Transparent Windows & Structural Side Mullions (hollow interior!)
  // Right side window glass (+X full span)
  const rightWindowGlass = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(10.65, 1.2)), sideGlassMat);
  rightWindowGlass.position.set(1.24, baseOffsetY + 1.97, 0.04);
  rightWindowGlass.rotation.y = Math.PI / 2;
  rightWindowGlass.renderOrder = 2;
  bodyGroup.add(rightWindowGlass);

  // Left side window glass (-X center span between doors)
  const leftWindowGlass = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(8.62, 1.2)), sideGlassMat);
  leftWindowGlass.position.set(-1.24, baseOffsetY + 1.97, -0.08);
  leftWindowGlass.rotation.y = -Math.PI / 2;
  leftWindowGlass.renderOrder = 2;
  bodyGroup.add(leftWindowGlass);

  // Rear window glass
  const rearWindowGlass = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(2.14, 1.18)), sideGlassMat);
  rearWindowGlass.position.set(0, baseOffsetY + 1.98, 5.56);
  rearWindowGlass.renderOrder = 2;
  bodyGroup.add(rearWindowGlass);

  // Large Sloped Front Windshield (semi-transparent revealing cockpit & dashboard!)
  const frontWindshield = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(2.38, 1.44)),
    clearWindshieldMat,
  );
  frontWindshield.position.set(0, baseOffsetY + 1.98, -5.56);
  frontWindshield.rotation.y = Math.PI;
  frontWindshield.rotation.x = -0.15;
  frontWindshield.renderOrder = 2;
  bodyGroup.add(frontWindshield);

  // Slim exterior side window pillars (outer edge only so interior stays completely open!)
  const sidePillarGeo = trackGeo(new THREE.BoxGeometry(0.08, 1.26, 0.14));
  for (const side of [-1, 1]) {
    const aPillar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.11, 1.4, 0.16)), darkTrimMat);
    aPillar.position.set(side * 1.23, baseOffsetY + 1.98, -5.45);
    aPillar.rotation.x = 0.15;
    bodyGroup.add(aPillar);

    for (let i = 0; i < 6; i++) {
      const pz = -4.25 + i * 1.69;
      const pillar = new THREE.Mesh(sidePillarGeo, darkTrimMat);
      pillar.position.set(side * 1.24, baseOffsetY + 1.97, pz);
      bodyGroup.add(pillar);
    }
  }

  // 6. Cream Sculpted Roof Cap, Crimson Brow, AC Pod & Dual Roof Hatches
  const roofMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.48, 0.28, 11.12)), creamRoofMat);
  roofMesh.position.set(0, baseOffsetY + 2.68, 0.04);
  roofMesh.castShadow = true;
  roofMesh.receiveShadow = true;
  bodyGroup.add(roofMesh);

  const browMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.44, 0.26, 0.68)), crimsonAccentMat);
  browMesh.position.set(0, baseOffsetY + 2.71, -5.38);
  browMesh.rotation.x = 0.22;
  bodyGroup.add(browMesh);

  const acUnit = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.76, 0.34, 3.6)), creamRoofMat);
  acUnit.position.set(0, baseOffsetY + 2.96, -0.3);
  acUnit.castShadow = true;
  bodyGroup.add(acUnit);

  const acGrille = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.82, 0.14, 2.8)), darkTrimMat);
  acGrille.position.set(0, baseOffsetY + 2.94, -0.3);
  bodyGroup.add(acGrille);

  const hatchGeo = trackGeo(new THREE.BoxGeometry(0.92, 0.1, 0.85));
  for (const hz of [-3.4, 3.1]) {
    const hatch = new THREE.Mesh(hatchGeo, creamRoofMat);
    hatch.position.set(0, baseOffsetY + 2.86, hz);
    bodyGroup.add(hatch);
  }

  // Front Destination LED Board (`DHAKA ⇄ CHATTOGRAM`)
  const ledMesh = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.72, 0.32)), ledBoardMat);
  ledMesh.position.set(0, baseOffsetY + 2.48, -5.6);
  ledMesh.rotation.y = Math.PI;
  ledMesh.rotation.x = -0.14;
  bodyGroup.add(ledMesh);

  // 7. Twin Articulated Windshield Wipers (`Wiper_L`, `Wiper_R`)
  const buildWiperAssembly = (name: string, pivotX: number): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.name = name;
    pivot.position.set(pivotX, baseOffsetY + 1.24, -5.66);
    pivot.rotation.x = 0.15;

    const hub = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.028, 0.032, 0.04, 8)), darkTrimMat);
    hub.rotation.x = Math.PI / 2;
    pivot.add(hub);

    const arm = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.03, 0.56, 0.025)), darkTrimMat);
    arm.position.set(0, 0.28, -0.015);
    pivot.add(arm);

    const blade = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.022, 0.64, 0.022)), darkTrimMat);
    blade.position.set(0.03, 0.56, -0.02);
    blade.rotation.z = -0.22;
    pivot.add(blade);

    bodyGroup.add(pivot);
    return pivot;
  };

  const wiperLeftPivot = buildWiperAssembly('Wiper_L', -0.58);
  const wiperRightPivot = buildWiperAssembly('Wiper_R', 0.48);

  // 8. Detailed Front Bumper, Chrome Grille, Emblem, License Plate, Headlights & Turn Signals
  const frontBumper = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.58, 0.44, 0.36)), darkTrimMat);
  frontBumper.position.set(0, baseOffsetY + 0.38, -5.72);
  frontBumper.castShadow = true;
  bodyGroup.add(frontBumper);

  // Lower radiator air intake recess
  const lowerIntake = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.3, 0.18, 0.08)), cabinFloorMat);
  lowerIntake.position.set(0, baseOffsetY + 0.3, -5.88);
  bodyGroup.add(lowerIntake);

  // Front green commercial license plate (`DHAKA METRO-BA 15-4821`)
  const frontPlate = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.62, 0.16)), frontPlateMat);
  frontPlate.position.set(0, baseOffsetY + 0.48, -5.91);
  frontPlate.rotation.y = Math.PI;
  bodyGroup.add(frontPlate);

  // Upper main chrome-slatted grille + gold coach crest
  const grille = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.38, 0.46, 0.14)), darkTrimMat);
  grille.position.set(0, baseOffsetY + 0.96, -5.73);
  bodyGroup.add(grille);

  const slatGeo = trackGeo(new THREE.BoxGeometry(1.32, 0.042, 0.16));
  for (let i = 0; i < 4; i++) {
    const slat = new THREE.Mesh(slatGeo, chromeMat);
    slat.position.set(0, baseOffsetY + 0.8 + i * 0.1, -5.74);
    bodyGroup.add(slat);
  }

  const frontEmblem = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.09, 0.09, 0.04, 16)), goldAccentMat);
  frontEmblem.rotation.x = Math.PI / 2;
  frontEmblem.position.set(0, baseOffsetY + 1.0, -5.81);
  bodyGroup.add(frontEmblem);

  // Projector Headlight Pods + DRL Strips + Bumper Fog Lamps + L/R Indicators
  const hlHousingGeo = trackGeo(new THREE.BoxGeometry(0.42, 0.24, 0.12));
  const hlLensGeo = trackGeo(new THREE.CylinderGeometry(0.075, 0.075, 0.06, 14));
  hlLensGeo.rotateX(Math.PI / 2);
  const drlGeo = trackGeo(new THREE.BoxGeometry(0.36, 0.032, 0.06));
  const frontIndGeo = trackGeo(new THREE.BoxGeometry(0.16, 0.22, 0.14));
  const sideIndGeo = trackGeo(new THREE.BoxGeometry(0.05, 0.09, 0.2));
  const fogGeo = trackGeo(new THREE.CylinderGeometry(0.07, 0.07, 0.06, 12));
  fogGeo.rotateX(Math.PI / 2);

  for (const side of [-1, 1]) {
    const isLeft = side < 0;
    const indMat = isLeft ? leftIndicatorMaterial : rightIndicatorMaterial;

    const hlBezel = new THREE.Mesh(hlHousingGeo, darkTrimMat);
    hlBezel.position.set(side * 0.88, baseOffsetY + 0.78, -5.73);
    bodyGroup.add(hlBezel);

    // Dual projector lamps inside each headlight housing
    const hlGroup = new THREE.Group();
    hlGroup.name = isLeft ? 'Headlight_L' : 'Headlight_R';
    const outerBeam = new THREE.Mesh(hlLensGeo, headlightMaterial);
    outerBeam.position.set(side * 0.96, baseOffsetY + 0.8, -5.77);
    hlGroup.add(outerBeam);

    const innerBeam = new THREE.Mesh(hlLensGeo, headlightMaterial);
    innerBeam.position.set(side * 0.78, baseOffsetY + 0.8, -5.77);
    hlGroup.add(innerBeam);

    const drlStrip = new THREE.Mesh(drlGeo, drlMat);
    drlStrip.position.set(side * 0.88, baseOffsetY + 0.69, -5.78);
    hlGroup.add(drlStrip);

    const fogLamp = new THREE.Mesh(fogGeo, headlightMaterial);
    fogLamp.position.set(side * 0.98, baseOffsetY + 0.36, -5.88);
    hlGroup.add(fogLamp);

    bodyGroup.add(hlGroup);

    // Front corner turn indicator (`Indicator_L` / `Indicator_R`)
    const frontInd = new THREE.Mesh(frontIndGeo, indMat);
    frontInd.name = isLeft ? 'Indicator_L' : 'Indicator_R';
    frontInd.position.set(side * 1.15, baseOffsetY + 0.78, -5.72);
    bodyGroup.add(frontInd);

    // Side-body fender turn repeater behind front arch
    const sideInd = new THREE.Mesh(sideIndGeo, indMat);
    sideInd.name = isLeft ? 'Indicator_L_Side' : 'Indicator_R_Side';
    sideInd.position.set(side * 1.28, baseOffsetY + 0.72, -2.55);
    bodyGroup.add(sideInd);

    // Upper roof marker lamps
    const marker = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.16, 0.07, 0.08)), markerAmberMat);
    marker.position.set(side * 1.05, baseOffsetY + 2.75, -5.68);
    bodyGroup.add(marker);
  }

  // Soft Additive Ground Headlight Pools + Volumetric Cones + Real SpotLight Projectors
  const headlightBeamGroup = new THREE.Group();
  headlightBeamGroup.name = 'HeadlightGroundPools';
  const beamMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xfff1c2,
      map: textures.contactShadow,
      alphaMap: textures.contactShadow,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
  );
  const volConeMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xfff2cc,
      transparent: true,
      opacity: 0.035,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.FrontSide,
    }),
  );
  const beamConeGeo = trackGeo(new THREE.PlaneGeometry(4.8, 17.5));
  beamConeGeo.rotateX(-Math.PI / 2);
  // Narrow 0.12m tip at z=0 (headlight lens), flaring forward to 1.85m along -Z
  const volConeGeo = trackGeo(new THREE.CylinderGeometry(0.12, 1.85, 15.0, 16, 1, true));
  volConeGeo.rotateX(Math.PI / 2);
  volConeGeo.translate(0, 0, -7.5);

  const headlightSpots: THREE.SpotLight[] = [];
  for (const side of [-1, 1]) {
    const pool = new THREE.Mesh(beamConeGeo, beamMat);
    pool.position.set(side * 0.9, baseOffsetY - 0.5, -14.8);
    headlightBeamGroup.add(pool);

    const cone = new THREE.Mesh(volConeGeo, volConeMat);
    cone.position.set(side * 0.88, baseOffsetY + 0.78, -5.85);
    cone.rotation.x = -0.07;
    headlightBeamGroup.add(cone);

    const spot = new THREE.SpotLight(0xfff1c9, 0, 105, 0.46, 0.68, 1.35);
    spot.castShadow = false;
    spot.position.set(side * 0.88, baseOffsetY + 0.82, -5.85);
    spot.target.position.set(side * 0.95, baseOffsetY - 1.25, -48);
    bodyGroup.add(spot);
    bodyGroup.add(spot.target);
    headlightSpots.push(spot);
  }
  bodyGroup.add(headlightBeamGroup);

  // Subtle Cockpit & Front Cabin Interior Dome Illumination for Night Driving
  const cabinDomeLight = new THREE.PointLight(0xffdca3, 0, 5.2, 1.8);
  cabinDomeLight.castShadow = false;
  cabinDomeLight.position.set(0.35, baseOffsetY + 2.38, -4.35);
  bodyGroup.add(cabinDomeLight);

  // 9. Side Wing Mirrors on Dual Coach Arms (sleek housing + bright glass visible from cockpit)
  const mirrorArmGeo = trackGeo(new THREE.CylinderGeometry(0.02, 0.02, 0.46, 8));
  const mirrorHeadGeo = trackGeo(new THREE.BoxGeometry(0.11, 0.42, 0.16));
  const mirrorFaceGeo = trackGeo(new THREE.PlaneGeometry(0.095, 0.38));
  for (const side of [-1, 1]) {
    const upperArm = new THREE.Mesh(mirrorArmGeo, darkTrimMat);
    upperArm.rotation.z = side * Math.PI * 0.44;
    upperArm.position.set(side * 1.38, baseOffsetY + 2.18, -5.32);
    bodyGroup.add(upperArm);

    const lowerArm = new THREE.Mesh(mirrorArmGeo, darkTrimMat);
    lowerArm.rotation.z = side * Math.PI * 0.46;
    lowerArm.position.set(side * 1.38, baseOffsetY + 1.88, -5.36);
    bodyGroup.add(lowerArm);

    const mirrorHead = new THREE.Mesh(mirrorHeadGeo, darkTrimMat);
    mirrorHead.position.set(side * 1.59, baseOffsetY + 1.98, -5.36);
    bodyGroup.add(mirrorHead);

    const mirrorFace = new THREE.Mesh(mirrorFaceGeo, mirrorGlassMat);
    mirrorFace.position.set(side * 1.59, baseOffsetY + 1.98, -5.276);
    mirrorFace.rotation.y = Math.PI;
    bodyGroup.add(mirrorFace);
  }

  // 10. Rear Fascia, Bumper, Multi-LED Tail Lamps, Indicators & Exhaust
  const rearBumper = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.58, 0.44, 0.36)), darkTrimMat);
  rearBumper.position.set(0, baseOffsetY + 0.38, 5.72);
  bodyGroup.add(rearBumper);

  const rearFasciaMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.busRearFascia,
      roughness: 0.36,
      metalness: 0.16,
    }),
  );
  const rearFascia = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(2.38, 1.08)), rearFasciaMat);
  rearFascia.position.set(0, baseOffsetY + 1.02, 5.76);
  bodyGroup.add(rearFascia);

  const rearCornerGeo = trackGeo(new THREE.BoxGeometry(0.24, 1.32, 0.16));
  for (const side of [-1, 1]) {
    const corner = new THREE.Mesh(rearCornerGeo, creamRoofMat);
    corner.position.set(side * 1.13, baseOffsetY + 2.02, 5.56);
    bodyGroup.add(corner);
  }

  const tailBezelGeo = trackGeo(new THREE.BoxGeometry(0.32, 0.56, 0.08));
  const tailBrakeGeo = trackGeo(new THREE.BoxGeometry(0.24, 0.24, 0.1));
  const tailIndGeo = trackGeo(new THREE.BoxGeometry(0.24, 0.13, 0.1));
  const revGeo = trackGeo(new THREE.BoxGeometry(0.22, 0.11, 0.1));

  for (const side of [-1, 1]) {
    const isLeft = side < 0;
    const indMat = isLeft ? leftIndicatorMaterial : rightIndicatorMaterial;

    const bezel = new THREE.Mesh(tailBezelGeo, darkTrimMat);
    bezel.position.set(side * 1.04, baseOffsetY + 0.98, 5.75);
    bodyGroup.add(bezel);

    const brakeLamp = new THREE.Mesh(tailBrakeGeo, brakeLightMaterial);
    brakeLamp.name = isLeft ? 'BrakeLight_L' : 'BrakeLight_R';
    brakeLamp.position.set(side * 1.04, baseOffsetY + 1.1, 5.77);
    bodyGroup.add(brakeLamp);

    const rearInd = new THREE.Mesh(tailIndGeo, indMat);
    rearInd.name = isLeft ? 'Indicator_L_Rear' : 'Indicator_R_Rear';
    rearInd.position.set(side * 1.04, baseOffsetY + 0.9, 5.77);
    bodyGroup.add(rearInd);

    const revLamp = new THREE.Mesh(revGeo, reverseLightMaterial);
    revLamp.name = isLeft ? 'ReverseLight_L' : 'ReverseLight_R';
    revLamp.position.set(side * 1.04, baseOffsetY + 0.77, 5.77);
    bodyGroup.add(revLamp);

    const topRed = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.2, 0.09, 0.08)),
      brakeLightMaterial,
    );
    topRed.position.set(side * 0.96, baseOffsetY + 2.68, 5.63);
    bodyGroup.add(topRed);
  }

  // High-mount center rear third brake light bar
  const centerBrakeBar = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.56, 0.065, 0.08)),
    brakeLightMaterial,
  );
  centerBrakeBar.name = 'BrakeLight_Center';
  centerBrakeBar.position.set(0, baseOffsetY + 2.66, 5.62);
  bodyGroup.add(centerBrakeBar);

  // Rear exhaust tailpipe
  const exhaustGeo = trackGeo(new THREE.CylinderGeometry(0.065, 0.075, 0.55, 10));
  exhaustGeo.rotateX(Math.PI / 2);
  const exhaust = new THREE.Mesh(exhaustGeo, chromeMat);
  exhaust.position.set(-0.85, baseOffsetY + 0.2, 5.65);
  bodyGroup.add(exhaust);

  // Wheel arch cutouts
  const archGeo = trackGeo(new THREE.BoxGeometry(0.45, 0.72, 1.38));
  const wheelSpecs: Array<{ name: string; x: number; z: number }> = [
    { name: 'Wheel_FL', x: -BUS_DIMENSIONS.trackHalfX, z: BUS_DIMENSIONS.wheelbaseFrontZ },
    { name: 'Wheel_FR', x: BUS_DIMENSIONS.trackHalfX, z: BUS_DIMENSIONS.wheelbaseFrontZ },
    { name: 'Wheel_RL', x: -BUS_DIMENSIONS.trackHalfX, z: BUS_DIMENSIONS.wheelbaseRearZ },
    { name: 'Wheel_RR', x: BUS_DIMENSIONS.trackHalfX, z: BUS_DIMENSIONS.wheelbaseRearZ },
  ];
  for (const spec of wheelSpecs) {
    const arch = new THREE.Mesh(archGeo, darkTrimMat);
    arch.position.set(spec.x * 0.92, baseOffsetY + 0.45, spec.z);
    bodyGroup.add(arch);
  }

  // --- 4 Individually Articulated Multi-Part Wheel + Suspension Assemblies ---
  const tireMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1b1d20,
      roughness: 0.88,
      metalness: 0.04,
    }),
  );
  const rimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd0d7de,
      roughness: 0.22,
      metalness: 0.86,
    }),
  );
  const discMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x7e8790,
      roughness: 0.36,
      metalness: 0.78,
    }),
  );
  const strutMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd99b26,
      roughness: 0.35,
      metalness: 0.65,
    }),
  );

  const tireGeo = trackGeo(
    new THREE.CylinderGeometry(
      BUS_DIMENSIONS.wheelRadius,
      BUS_DIMENSIONS.wheelRadius,
      BUS_DIMENSIONS.wheelWidth,
      24,
    ),
  );
  tireGeo.rotateZ(Math.PI / 2);

  const rimGeo = trackGeo(
    new THREE.CylinderGeometry(
      BUS_DIMENSIONS.wheelRadius * 0.58,
      BUS_DIMENSIONS.wheelRadius * 0.58,
      BUS_DIMENSIONS.wheelWidth + 0.03,
      18,
    ),
  );
  rimGeo.rotateZ(Math.PI / 2);

  const brakeDiscGeo = trackGeo(
    new THREE.CylinderGeometry(
      BUS_DIMENSIONS.wheelRadius * 0.46,
      BUS_DIMENSIONS.wheelRadius * 0.46,
      0.06,
      16,
    ),
  );
  brakeDiscGeo.rotateZ(Math.PI / 2);

  const hubGeo = trackGeo(
    new THREE.CylinderGeometry(0.13, 0.13, BUS_DIMENSIONS.wheelWidth + 0.07, 12),
  );
  hubGeo.rotateZ(Math.PI / 2);

  const lugGeo = trackGeo(new THREE.CylinderGeometry(0.018, 0.018, BUS_DIMENSIONS.wheelWidth + 0.055, 6));
  lugGeo.rotateZ(Math.PI / 2);

  const lugBarGeo = trackGeo(new THREE.BoxGeometry(BUS_DIMENSIONS.wheelWidth + 0.05, 0.48, 0.052));
  const strutGeo = trackGeo(new THREE.CylinderGeometry(0.055, 0.055, 1.0, 8));

  const wheels: WheelRig[] = wheelSpecs.map((spec) => {
    const mountGroup = new THREE.Group();
    mountGroup.name = spec.name;
    const anchorY = -0.32;
    mountGroup.position.set(spec.x, -0.82, spec.z);
    root.add(mountGroup);

    const steerGroup = new THREE.Group();
    mountGroup.add(steerGroup);

    const spinGroup = new THREE.Group();
    steerGroup.add(spinGroup);

    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.castShadow = true;
    tire.receiveShadow = true;
    spinGroup.add(tire);

    const rim = new THREE.Mesh(rimGeo, rimMat);
    spinGroup.add(rim);

    // Ventilated inner brake rotor
    const rotor = new THREE.Mesh(brakeDiscGeo, discMat);
    rotor.position.x = spec.x < 0 ? 0.08 : -0.08;
    spinGroup.add(rotor);

    const hub = new THREE.Mesh(hubGeo, darkTrimMat);
    spinGroup.add(hub);

    // 8 lug nuts arranged radially around the hub so tire rotation reads cleanly
    for (let k = 0; k < 8; k++) {
      const angle = (k / 8) * Math.PI * 2;
      const lug = new THREE.Mesh(lugGeo, chromeMat);
      lug.position.set(0, Math.cos(angle) * 0.2, Math.sin(angle) * 0.2);
      spinGroup.add(lug);
    }

    const spokeA = new THREE.Mesh(lugBarGeo, darkTrimMat);
    spinGroup.add(spokeA);
    const spokeB = new THREE.Mesh(lugBarGeo, darkTrimMat);
    spokeB.rotation.x = Math.PI / 2;
    spinGroup.add(spokeB);

    const strutMesh = new THREE.Mesh(strutGeo, strutMat);
    strutMesh.position.set(spec.x * 0.86, -0.52, spec.z);
    root.add(strutMesh);

    return {
      mountGroup,
      steerGroup,
      spinGroup,
      strutMesh,
      anchorY,
    };
  });

  // Soft contact shadow disc
  const contactShadowGeo = trackGeo(new THREE.PlaneGeometry(4.4, 13.4));
  contactShadowGeo.rotateX(-Math.PI / 2);
  const contactShadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
  );
  const contactShadow = new THREE.Mesh(contactShadowGeo, contactShadowMat);
  contactShadow.name = 'BusContactShadow';

  const updateSystemsVisuals = (state: BusSystemsVisualState) => {
    const beamFactor = state.headlightBeamFactor ?? 0.25;
    const dashGlow = state.dashboardBacklight ?? 0.35;
    const night = state.nightFactor ?? 0.0;

    // 1. Lights, Real Headlight SpotLights & Cockpit Backlighting
    headlightMaterial.emissiveIntensity = state.headlightsOn ? 2.1 + beamFactor * 2.4 : 0.15;
    drlMat.emissiveIntensity = state.headlightsOn ? 1.5 + beamFactor * 0.9 : 0.45;
    headlightBeamGroup.visible = state.headlightsOn;
    beamMat.opacity = 0.14 + beamFactor * 0.48;
    volConeMat.opacity = Math.max(0, (beamFactor - 0.22) * 0.045);

    const spotIntensity = state.headlightsOn ? 3.5 + beamFactor * 42.0 : 0;
    for (let i = 0; i < headlightSpots.length; i++) {
      headlightSpots[i].intensity = spotIntensity;
    }

    cabinDomeLight.intensity = 0.08 + night * 0.72 + state.doorProgress * 0.55;
    cockpitDashMat.emissiveIntensity = 0.65 + dashGlow * 1.65;
    ledBoardMat.emissiveIntensity = 0.85 + night * 0.95;

    leftIndicatorMaterial.emissiveIntensity = state.leftBlinkOn ? 3.1 : 0.12;
    rightIndicatorMaterial.emissiveIntensity = state.rightBlinkOn ? 3.1 : 0.12;

    brakeLightMaterial.emissiveIntensity = state.braking ? 3.2 : state.headlightsOn ? 0.75 + night * 0.6 : 0.25;
    reverseLightMaterial.emissiveIntensity = state.reversing ? 2.6 : 0.05;

    // 2. Curb-side (-X) pneumatic doors swing outward cleanly (-1.26 -> outward & pivot)
    const swingAngle = state.doorProgress * 1.28; // ~73 deg outward swing
    const outX = -1.26 - state.doorProgress * 0.16;
    frontDoorPivot.position.x = outX;
    frontDoorPivot.rotation.y = -swingAngle;
    rearDoorPivot.position.x = outX;
    rearDoorPivot.rotation.y = -swingAngle;

    // 3. Twin synchronized front windshield wipers (parked neatly along bottom cowl)
    const baseTilt = -1.28;
    wiperLeftPivot.rotation.z = baseTilt + state.wiperAngleRad;
    wiperRightPivot.rotation.z = baseTilt + state.wiperAngleRad;

    // 4. Steering wheel rotation inside cockpit
    steeringWheelPivot.rotation.z = state.steeringWheelRad;
  };

  const setLights = (braking: boolean, reversing: boolean) => {
    brakeLightMaterial.emissiveIntensity = braking ? 3.0 : 0.35;
    reverseLightMaterial.emissiveIntensity = reversing ? 2.6 : 0.05;
  };

  const setCustomGlbBody = (customModel: THREE.Group | null, hasCustomWheels = false) => {
    while (customModelAnchor.children.length > 0) {
      customModelAnchor.remove(customModelAnchor.children[0]);
    }
    if (customModel) {
      customModel.position.y = baseOffsetY;
      customModelAnchor.add(customModel);
      customModelAnchor.visible = true;
      bodyGroup.visible = false;
      wheels.forEach((w) => {
        w.mountGroup.visible = !hasCustomWheels;
        w.strutMesh.visible = !hasCustomWheels;
      });
    } else {
      customModelAnchor.visible = false;
      bodyGroup.visible = true;
      wheels.forEach((w) => {
        w.mountGroup.visible = true;
        w.strutMesh.visible = true;
      });
    }
  };

  const setBusLivery = (palette: BusLiveryPalette, routeLedText?: string) => {
    emeraldPaintMat.color.setHex(palette.bodyHex);
    creamRoofMat.color.setHex(palette.roofHex);
    crimsonAccentMat.color.setHex(palette.accentHex);
    goldAccentMat.color.setHex(palette.stripeHex);

    // Repaint busLivery canvas texture cleanly for the equipped coach
    const sideImg = textures.busLivery.image as HTMLCanvasElement | undefined;
    if (sideImg && typeof sideImg.getContext === 'function') {
      const ctx = sideImg.getContext('2d');
      if (ctx) {
        ctx.fillStyle = palette.roofCss;
        ctx.fillRect(0, 0, 1024, 256);

        ctx.fillStyle = palette.bodyCss;
        ctx.fillRect(0, 122, 1024, 134);

        ctx.fillStyle = palette.accentCss;
        ctx.beginPath();
        ctx.moveTo(0, 114);
        ctx.lineTo(1024, 96);
        ctx.lineTo(1024, 132);
        ctx.lineTo(0, 148);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = palette.stripeCss;
        ctx.beginPath();
        ctx.moveTo(0, 148);
        ctx.lineTo(1024, 132);
        ctx.lineTo(1024, 144);
        ctx.lineTo(0, 162);
        ctx.closePath();
        ctx.fill();

        ctx.textAlign = 'center';
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 34px "Chakra Petch", sans-serif';
        ctx.fillText(palette.badgeText, 512, 196);

        ctx.fillStyle = palette.stripeCss;
        ctx.font = '600 16px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(palette.subtitleText, 512, 222);

        ctx.strokeStyle = 'rgba(0,0,0,0.45)';
        ctx.lineWidth = 2.5;
        for (const x of [285, 435, 588, 738]) {
          ctx.beginPath();
          ctx.moveTo(x, 162);
          ctx.lineTo(x, 252);
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.moveTo(285, 162);
        ctx.lineTo(738, 162);
        ctx.stroke();

        for (const bx of [360, 512, 663]) {
          ctx.fillStyle = '#c8d1d9';
          ctx.fillRect(bx - 16, 234, 32, 7);
          ctx.fillStyle = '#18201c';
          ctx.fillRect(bx - 12, 236, 24, 3);
        }
        for (const rx of [160, 320, 690, 860]) {
          ctx.fillStyle = '#f59e0b';
          ctx.fillRect(rx, 242, 20, 7);
        }
        textures.busLivery.needsUpdate = true;
      }
    }

    // Repaint rear fascia & plate
    const rearImg = textures.busRearFascia.image as HTMLCanvasElement | undefined;
    if (rearImg && typeof rearImg.getContext === 'function') {
      const ctx = rearImg.getContext('2d');
      if (ctx) {
        ctx.fillStyle = palette.bodyCss;
        ctx.fillRect(0, 0, 512, 256);
        ctx.fillStyle = palette.accentCss;
        ctx.fillRect(0, 0, 512, 46);
        ctx.fillStyle = palette.stripeCss;
        ctx.fillRect(0, 46, 512, 10);

        ctx.textAlign = 'center';
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 26px "Chakra Petch", sans-serif';
        ctx.fillText(palette.badgeText, 256, 33);

        ctx.fillStyle = '#071c13';
        for (let y = 78; y <= 140; y += 14) {
          ctx.fillRect(88, y, 336, 7);
        }

        ctx.fillStyle = '#0f6a3e';
        ctx.fillRect(166, 166, 180, 58);
        ctx.strokeStyle = '#f2f2ec';
        ctx.lineWidth = 4;
        ctx.strokeRect(168, 168, 176, 54);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 14px "Plus Jakarta Sans", sans-serif';
        ctx.fillText('DHAKA METRO-BA', 256, 190);
        ctx.font = 'bold 21px "Chakra Petch", sans-serif';
        ctx.fillText(palette.plateNumber, 256, 214);

        for (let i = 0; i < 6; i++) {
          ctx.fillStyle = i % 2 === 0 ? '#ef233c' : '#f4f4ee';
          ctx.fillRect(18 + i * 20, 232, 16, 14);
          ctx.fillRect(374 + i * 20, 232, 16, 14);
        }
        textures.busRearFascia.needsUpdate = true;
      }
    }

    if (routeLedText) {
      const ledImg = textures.busLedBoard.image as HTMLCanvasElement | undefined;
      if (ledImg && typeof ledImg.getContext === 'function') {
        const ctx = ledImg.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#111417';
          ctx.fillRect(0, 0, 512, 96);
          ctx.fillStyle = '#ffae2b';
          ctx.font = 'bold 30px "Chakra Petch", monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(routeLedText.toUpperCase(), 256, 36);
          ctx.fillStyle = '#60f28b';
          ctx.font = 'bold 18px "Chakra Petch", monospace';
          ctx.fillText(`${palette.badgeText}  •  N1 EXPRESS`, 256, 70);
          textures.busLedBoard.needsUpdate = true;
        }
      }
    }
  };

  const dispose = () => {
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
  };

  return {
    root,
    bodyGroup,
    customModelAnchor,
    wheels,
    steeringWheelPivot,
    frontDoorPivot,
    rearDoorPivot,
    wiperLeftPivot,
    wiperRightPivot,
    cockpitCameraAnchor,
    headlightBeamGroup,
    headlightMaterial,
    leftIndicatorMaterial,
    rightIndicatorMaterial,
    brakeLightMaterial,
    reverseLightMaterial,
    contactShadow,
    updateSystemsVisuals,
    setLights,
    setBusLivery,
    setCustomGlbBody,
    dispose,
  };
}
