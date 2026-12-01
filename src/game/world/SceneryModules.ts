import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { ProceduralTextureSet } from '../textures/proceduralTextures';
import {
  HIGHWAY_LENGTH_METERS,
  ROAD_WIDTH_METERS,
  ROUTE_FINISH_METERS,
  getRoadCenterX,
  getRoadElevation,
  getRoadTangentAngle,
} from '../vehicleMath';
import type { ModuleTracker } from './RoadBuilder';
import {
  BILLBOARD_PLACEMENTS,
  CANAL_CROSSINGS,
  PASSENGER_STOPS,
  POND_LOCATIONS,
  TRAFFIC_INTERSECTIONS,
  getZoneAtDistance,
  isWaterChannelAtDistance,
} from './worldZones';
import { FUEL_STATIONS } from './FuelStationSystem';

export interface StaticBoxObstacle {
  x: number;
  y: number;
  z: number;
  hx: number;
  hy: number;
  hz: number;
  rotY: number;
}

function seededRandom(seedStart: number): () => number {
  let seed = seedStart;
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

export interface SceneryEnvironmentHandle {
  update: (simTime: number, windStrength: number, streetNightGlow: number, nightFactor: number) => void;
}

function attachWindSwayShader(
  mat: THREE.MeshStandardMaterial,
  windUniforms: { uWindTime: { value: number }; uWindStrength: { value: number } },
  baseHeight: number,
  ampScale: number,
): void {
  mat.customProgramCacheKey = () => `bsb_wind_${baseHeight}_${ampScale}`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = windUniforms.uWindTime;
    shader.uniforms.uWindStrength = windUniforms.uWindStrength;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uWindTime;
        uniform float uWindStrength;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float bsbH = max(0.0, position.y - ${baseHeight.toFixed(2)});
        float bsbPhase = 0.0;
        #ifdef USE_INSTANCING
          bsbPhase = instanceMatrix[3][0] * 0.17 + instanceMatrix[3][2] * 0.13;
        #endif
        float bsbGust = sin(uWindTime * 1.85 + bsbPhase) + 0.45 * cos(uWindTime * 3.1 + bsbPhase * 1.7);
        float bsbBend = bsbH * bsbH * ${(ampScale * 0.012).toFixed(5)} * uWindStrength;
        transformed.x += bsbGust * bsbBend;
        transformed.z += cos(uWindTime * 1.45 + bsbPhase) * bsbBend * 0.65;`,
      );
  };
}

function attachWaterRippleShader(
  mat: THREE.MeshPhysicalMaterial,
  waterUniforms: { uTime: { value: number }; uWindStrength: { value: number } },
): void {
  mat.customProgramCacheKey = () => 'bsb_water_ripple_v1';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = waterUniforms.uTime;
    shader.uniforms.uWindStrength = waterUniforms.uWindStrength;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBsbWorldPos;')
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vec4 bsbWp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          bsbWp = instanceMatrix * bsbWp;
        #endif
        bsbWp = modelMatrix * bsbWp;
        vBsbWorldPos = bsbWp.xyz;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        uniform float uWindStrength;
        varying vec3 vBsbWorldPos;`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        float wWaveA = sin(vBsbWorldPos.x * 1.15 + uTime * (1.8 + uWindStrength * 1.5) + vBsbWorldPos.z * 0.45);
        float wWaveB = cos(vBsbWorldPos.z * 1.4 - uTime * (2.1 + uWindStrength) - vBsbWorldPos.x * 0.35);
        float wCrest = (wWaveA + wWaveB) * 0.5;
        roughnessFactor = clamp(roughnessFactor + wCrest * 0.085, 0.05, 0.42);`,
      );
  };
}

/**
 * 1. Concrete & Brick Houses + Tin-Roofed Bangladeshi Village Cottages
 */
export function buildUrbanAndVillageBuildings(
  group: THREE.Group,
  textures: ProceduralTextureSet,
  tracker: ModuleTracker,
): { setNightGlow: (glow: number) => void } {
  const { trackGeo, trackMat } = tracker;
  const rand = seededRandom(4109);
  const dummy = new THREE.Object3D();
  const tintColor = new THREE.Color();

  interface BuildingSpec {
    x: number;
    y: number;
    z: number;
    w: number;
    h: number;
    d: number;
    rotY: number;
    tint: number;
    isBrick: boolean;
  }
  const buildings: BuildingSpec[] = [];
  const villageHuts: Array<{ x: number; y: number; z: number; rotY: number; scale: number; roofHex: number }> =
    [];

  const concreteTints = [0xe8dfd0, 0xd8c3a5, 0xcfdad5, 0xe5ceb8, 0xd6d2c7];
  const brickTints = [0xffffff, 0xf2dcd4, 0xead0c6];
  const hutRoofPalette = [0x94a3b8, 0x1e6b52, 0x9b3a2e, 0x64748b];

  for (let d = -150; d <= HIGHWAY_LENGTH_METERS - 20; d += 22) {
    if (isWaterChannelAtDistance(d)) continue;
    if (TRAFFIC_INTERSECTIONS.some((inter) => Math.abs(inter.distanceMeters - d) < 16)) continue;
    const zone = getZoneAtDistance(d);
    const cx = getRoadCenterX(d);
    const cy = getRoadElevation(d);
    const angle = getRoadTangentAngle(d);

    for (const side of [-1, 1]) {
      const nearPond = POND_LOCATIONS.some(
        (p) => p.side === side && Math.abs(p.centerMeters - d) < 22,
      );
      if (nearPond) continue;
      if (zone.biome === 'urban' || zone.biome === 'market') {
        if (rand() < 0.72) {
          const bDist = 23.0 + rand() * 8.5;
          const bx = cx + Math.cos(angle) * side * bDist;
          const bz = -d + Math.sin(angle) * side * bDist;
          const isBrick = rand() < 0.42;
          buildings.push({
            x: bx,
            y: cy - 0.5,
            z: bz,
            w: 7.5 + rand() * 4.8,
            h: zone.biome === 'urban' ? 9.5 + Math.floor(rand() * 3) * 3.2 : 6.4 + Math.floor(rand() * 2) * 3.1,
            d: 7.5 + rand() * 4.2,
            rotY: -angle + (rand() - 0.5) * 0.08,
            tint: isBrick
              ? brickTints[Math.floor(rand() * brickTints.length)]
              : concreteTints[Math.floor(rand() * concreteTints.length)],
            isBrick,
          });
        }
      } else if (zone.biome === 'village') {
        if (rand() < 0.76) {
          const hDist = 17.5 + rand() * 14.0;
          const hx = cx + Math.cos(angle) * side * hDist;
          const hz = -d + Math.sin(angle) * side * hDist;
          villageHuts.push({
            x: hx,
            y: cy - 0.54,
            z: hz,
            rotY: -angle + (side === 1 ? -Math.PI / 2 : Math.PI / 2) + (rand() - 0.5) * 0.35,
            scale: 0.9 + rand() * 0.32,
            roofHex: hutRoofPalette[Math.floor(rand() * hutRoofPalette.length)],
          });
        }
        // Occasional brick homestead mixed into villages
        if (rand() < 0.28) {
          const bx = cx + Math.cos(angle) * side * (28 + rand() * 10);
          const bz = -d + Math.sin(angle) * side * (28 + rand() * 10);
          buildings.push({
            x: bx,
            y: cy - 0.54,
            z: bz,
            w: 6.8 + rand() * 2.5,
            h: 4.4 + rand() * 2.4,
            d: 6.5 + rand() * 2.5,
            rotY: -angle,
            tint: 0xf4e3dc,
            isBrick: true,
          });
        }
      } else if (zone.biome === 'rural' && rand() < 0.16) {
        // Distant homestead hut across paddy fields
        const hDist = 48 + rand() * 26;
        villageHuts.push({
          x: cx + Math.cos(angle) * side * hDist,
          y: cy - 0.58,
          z: -d + Math.sin(angle) * side * hDist,
          rotY: rand() * Math.PI * 2,
          scale: 0.95 + rand() * 0.25,
          roofHex: hutRoofPalette[Math.floor(rand() * hutRoofPalette.length)],
        });
      }
    }
  }

  // Concrete & Exposed Terracotta Brick Multi-Story Houses
  const bodyGeo = trackGeo(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0));
  const parapetGeo = trackGeo(new THREE.BoxGeometry(1.04, 0.08, 1.04).translate(0, 1.04, 0));
  const tankGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.11, 0.16, 8).translate(0.22, 1.14, -0.15));

  const concreteWallMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.buildingFacade,
      emissiveMap: textures.buildingWindowEmissive,
      emissive: 0xffd78a,
      emissiveIntensity: 0,
      roughness: 0.86,
    }),
  );
  const brickWallMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.brickFacade,
      emissiveMap: textures.buildingWindowEmissive,
      emissive: 0xffd480,
      emissiveIntensity: 0,
      roughness: 0.88,
    }),
  );
  const parapetMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xc9c3b6, roughness: 0.84 }));
  const tankMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1b2024, roughness: 0.55, metalness: 0.15 }));

  const concreteGroup = buildings.filter((b) => !b.isBrick);
  const brickGroup = buildings.filter((b) => b.isBrick);

  const emitBuildingBatch = (batch: BuildingSpec[], wallMat: THREE.Material) => {
    if (batch.length === 0) return;
    const bInst = new THREE.InstancedMesh(bodyGeo, wallMat, batch.length);
    const pInst = new THREE.InstancedMesh(parapetGeo, parapetMat, batch.length);
    const tInst = new THREE.InstancedMesh(tankGeo, tankMat, batch.length);
    bInst.castShadow = true;
    bInst.receiveShadow = true;

    batch.forEach((b, idx) => {
      dummy.position.set(b.x, b.y, b.z);
      dummy.rotation.set(0, b.rotY, 0);
      dummy.scale.set(b.w, b.h, b.d);
      dummy.updateMatrix();
      bInst.setMatrixAt(idx, dummy.matrix);
      pInst.setMatrixAt(idx, dummy.matrix);
      tInst.setMatrixAt(idx, dummy.matrix);
      tintColor.setHex(b.tint);
      bInst.setColorAt(idx, tintColor);
    });
    bInst.instanceMatrix.needsUpdate = true;
    pInst.instanceMatrix.needsUpdate = true;
    tInst.instanceMatrix.needsUpdate = true;
    if (bInst.instanceColor) bInst.instanceColor.needsUpdate = true;
    bInst.computeBoundingSphere();
    pInst.computeBoundingSphere();
    tInst.computeBoundingSphere();
    group.add(bInst, pInst, tInst);
  };

  emitBuildingBatch(concreteGroup, concreteWallMat);
  emitBuildingBatch(brickGroup, brickWallMat);

  // Small Roadside Bangladeshi Village Tin-Shed Houses (Douchala pitched roof + veranda)
  if (villageHuts.length > 0) {
    const hutBodyGeo = trackGeo(new THREE.BoxGeometry(5.8, 2.6, 4.2).translate(0, 1.3, 0));
    const roofSlopeL = new THREE.BoxGeometry(6.6, 0.14, 2.75);
    roofSlopeL.rotateX(0.32);
    roofSlopeL.translate(0, 3.05, -1.2);
    const roofSlopeR = new THREE.BoxGeometry(6.6, 0.14, 2.75);
    roofSlopeR.rotateX(-0.32);
    roofSlopeR.translate(0, 3.05, 1.2);
    const hutRoofGeo = trackGeo(mergeGeometries([roofSlopeL, roofSlopeR], false)!);
    roofSlopeL.dispose();
    roofSlopeR.dispose();

    const hutDoorGeo = trackGeo(new THREE.BoxGeometry(1.1, 1.9, 0.12).translate(-1.2, 0.95, 2.12));
    const hutWinGeo = trackGeo(new THREE.BoxGeometry(1.15, 0.9, 0.12).translate(1.2, 1.45, 2.12));

    const plasterMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe6dac5, roughness: 0.92 }));
    const hutRoofMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        bumpMap: textures.tinRoofBump,
        bumpScale: 0.05,
        roughness: 0.45,
        metalness: 0.55,
      }),
    );
    const woodMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x4b321f, roughness: 0.85 }));

    const hBody = new THREE.InstancedMesh(hutBodyGeo, plasterMat, villageHuts.length);
    const hRoof = new THREE.InstancedMesh(hutRoofGeo, hutRoofMat, villageHuts.length);
    const hDoor = new THREE.InstancedMesh(hutDoorGeo, woodMat, villageHuts.length);
    const hWin = new THREE.InstancedMesh(hutWinGeo, woodMat, villageHuts.length);
    hBody.castShadow = true;
    hRoof.castShadow = true;

    villageHuts.forEach((h, idx) => {
      dummy.position.set(h.x, h.y, h.z);
      dummy.rotation.set(0, h.rotY, 0);
      dummy.scale.setScalar(h.scale);
      dummy.updateMatrix();
      hBody.setMatrixAt(idx, dummy.matrix);
      hRoof.setMatrixAt(idx, dummy.matrix);
      hDoor.setMatrixAt(idx, dummy.matrix);
      hWin.setMatrixAt(idx, dummy.matrix);
      tintColor.setHex(h.roofHex);
      hRoof.setColorAt(idx, tintColor);
    });
    [hBody, hRoof, hDoor, hWin].forEach((inst) => {
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
    });
    if (hRoof.instanceColor) hRoof.instanceColor.needsUpdate = true;
    group.add(hBody, hRoof, hDoor, hWin);
  }

  return {
    setNightGlow(glow: number) {
      concreteWallMat.emissiveIntensity = glow * 1.35;
      brickWallMat.emissiveIntensity = glow * 1.25;
    },
  };
}

/**
 * 2. Local Markets, Bazar Shops & Roadside Tea Stalls (Chayer Dokan)
 */
export function buildMarketsAndTeaStalls(
  group: THREE.Group,
  textures: ProceduralTextureSet,
  tracker: ModuleTracker,
): { setNightGlow: (glow: number) => void } {
  const { trackGeo, trackMat } = tracker;
  const rand = seededRandom(8821);
  const dummy = new THREE.Object3D();
  const tintColor = new THREE.Color();

  const shops: Array<{ x: number; y: number; z: number; rotY: number; signIdx: number; awningColor: number }> =
    [];
  const teaStalls: Array<{ x: number; y: number; z: number; rotY: number; tarpColor: number }> = [];

  const awningColors = [0x1c69b5, 0xb8242a, 0x0e7346, 0xd97706, 0x6b21a8];

  for (let d = -140; d <= HIGHWAY_LENGTH_METERS - 35; d += 18) {
    if (isWaterChannelAtDistance(d)) continue;
    if (TRAFFIC_INTERSECTIONS.some((inter) => Math.abs(inter.distanceMeters - d) < 16)) continue;
    const zone = getZoneAtDistance(d);
    const cx = getRoadCenterX(d);
    const cy = getRoadElevation(d);
    const angle = getRoadTangentAngle(d);

    for (const side of [-1, 1]) {
      const blocksLeftBusStop =
        side === -1 && PASSENGER_STOPS.some((stop) => Math.abs(stop.zDistance - d) < 14);
      const blocksFuelStation =
        side === -1 && FUEL_STATIONS.some((fs) => Math.abs(fs.zDistance - d) < 18);
      if (blocksLeftBusStop || blocksFuelStation) continue;

      if (zone.biome === 'market' || (zone.biome === 'urban' && rand() < 0.55)) {
        const shopDist = 14.5 + rand() * 1.4;
        shops.push({
          x: cx + Math.cos(angle) * side * shopDist,
          y: cy - 0.44,
          z: -d + Math.sin(angle) * side * shopDist,
          rotY: -angle + (side === 1 ? -Math.PI / 2 : Math.PI / 2),
          signIdx: Math.floor(rand() * textures.shopSignTextures.length),
          awningColor: awningColors[Math.floor(rand() * awningColors.length)],
        });
      } else if ((zone.biome === 'village' || zone.biome === 'rural') && rand() < 0.22) {
        // Cozy roadside tea stall (Chayer Dokan) with wooden bench outside
        const stallDist = 12.6 + rand() * 1.5;
        teaStalls.push({
          x: cx + Math.cos(angle) * side * stallDist,
          y: cy - 0.44,
          z: -d + Math.sin(angle) * side * stallDist,
          rotY: -angle + (side === 1 ? -Math.PI / 2 : Math.PI / 2),
          tarpColor: awningColors[Math.floor(rand() * awningColors.length)],
        });
      }
    }
  }

  const signMats: THREE.MeshStandardMaterial[] = [];
  let bulbMat: THREE.MeshStandardMaterial | null = null;
  if (shops.length > 0) {
    const shopWallGeo = trackGeo(new THREE.BoxGeometry(5.6, 3.2, 4.0).translate(0, 1.6, 0));
    const shopApronGeo = trackGeo(new THREE.BoxGeometry(7.2, 0.22, 6.4).translate(0, 0.11, 0.9));
    const shopRoofGeo = trackGeo(
      new THREE.BoxGeometry(6.2, 0.18, 4.8).rotateX(0.14).translate(0, 3.35, 0.1),
    );
    const shopAwningGeo = trackGeo(
      new THREE.BoxGeometry(5.6, 0.1, 1.45).rotateX(0.32).translate(0, 2.55, 2.45),
    );
    const shopShutterGeo = trackGeo(new THREE.BoxGeometry(4.4, 2.35, 0.15).translate(0, 1.18, 2.02));

    const shopWallMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe6dccb, roughness: 0.88 }));
    const shopApronMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x9e988c, roughness: 0.92 }));
    const tinRoofMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x87959e,
        bumpMap: textures.tinRoofBump,
        bumpScale: 0.05,
        roughness: 0.45,
        metalness: 0.55,
      }),
    );
    const awningMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72 }));
    const shutterMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x2a4d5c, roughness: 0.52, metalness: 0.45 }),
    );

    const sWall = new THREE.InstancedMesh(shopWallGeo, shopWallMat, shops.length);
    const sApron = new THREE.InstancedMesh(shopApronGeo, shopApronMat, shops.length);
    const sRoof = new THREE.InstancedMesh(shopRoofGeo, tinRoofMat, shops.length);
    const sAwning = new THREE.InstancedMesh(shopAwningGeo, awningMat, shops.length);
    const sShutter = new THREE.InstancedMesh(shopShutterGeo, shutterMat, shops.length);
    sWall.castShadow = true;
    sWall.receiveShadow = true;
    sApron.receiveShadow = true;

    const signBuckets: Array<Array<{ x: number; y: number; z: number; rotY: number }>> =
      textures.shopSignTextures.map(() => []);

    shops.forEach((s, idx) => {
      dummy.position.set(s.x, s.y, s.z);
      dummy.rotation.set(0, s.rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      sWall.setMatrixAt(idx, dummy.matrix);
      sApron.setMatrixAt(idx, dummy.matrix);
      sRoof.setMatrixAt(idx, dummy.matrix);
      sAwning.setMatrixAt(idx, dummy.matrix);
      sShutter.setMatrixAt(idx, dummy.matrix);
      tintColor.setHex(s.awningColor);
      sAwning.setColorAt(idx, tintColor);
      signBuckets[s.signIdx].push({ x: s.x, y: s.y, z: s.z, rotY: s.rotY });
    });

    [sWall, sApron, sRoof, sAwning, sShutter].forEach((inst) => {
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
    });
    if (sAwning.instanceColor) sAwning.instanceColor.needsUpdate = true;
    group.add(sApron, sWall, sRoof, sAwning, sShutter);

    const shopSignGeo = trackGeo(new THREE.BoxGeometry(5.1, 1.05, 0.12).translate(0, 3.05, 2.08));
    signBuckets.forEach((bucket, bIdx) => {
      if (bucket.length === 0) return;
      const mat = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          map: textures.shopSignTextures[bIdx],
          emissiveMap: textures.shopSignTextures[bIdx],
          emissive: 0xffffff,
          emissiveIntensity: 0.05,
          roughness: 0.44,
        }),
      );
      signMats.push(mat);
      const inst = new THREE.InstancedMesh(shopSignGeo, mat, bucket.length);
      bucket.forEach((s, idx) => {
        dummy.position.set(s.x, s.y, s.z);
        dummy.rotation.set(0, s.rotY, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        inst.setMatrixAt(idx, dummy.matrix);
      });
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
      group.add(inst);
    });
  }

  // Roadside Tea Stalls (Chayer Dokan: open counter + wooden bench + hanging warm lamp + colorful tarp)
  if (teaStalls.length > 0) {
    const stallBoxGeo = trackGeo(new THREE.BoxGeometry(3.4, 2.4, 2.6).translate(0, 1.2, 0));
    const tarpGeo = trackGeo(
      new THREE.BoxGeometry(3.8, 0.1, 3.5).rotateX(0.18).translate(0, 2.55, 0.45),
    );
    const benchGeo = trackGeo(new THREE.BoxGeometry(2.6, 0.46, 0.55).translate(0, 0.23, 2.0));
    const lampGeo = trackGeo(new THREE.SphereGeometry(0.14, 8, 8).translate(0, 2.15, 1.75));

    const stallWoodMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x745032, roughness: 0.88 }));
    const tarpMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72 }));
    bulbMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfff3c4,
        emissive: 0xffb732,
        emissiveIntensity: 0.35,
        roughness: 0.2,
      }),
    );

    const tBox = new THREE.InstancedMesh(stallBoxGeo, stallWoodMat, teaStalls.length);
    const tTarp = new THREE.InstancedMesh(tarpGeo, tarpMat, teaStalls.length);
    const tBench = new THREE.InstancedMesh(benchGeo, stallWoodMat, teaStalls.length);
    const tLamp = new THREE.InstancedMesh(lampGeo, bulbMat, teaStalls.length);
    tBox.castShadow = true;

    teaStalls.forEach((s, idx) => {
      dummy.position.set(s.x, s.y, s.z);
      dummy.rotation.set(0, s.rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      tBox.setMatrixAt(idx, dummy.matrix);
      tTarp.setMatrixAt(idx, dummy.matrix);
      tBench.setMatrixAt(idx, dummy.matrix);
      tLamp.setMatrixAt(idx, dummy.matrix);
      tintColor.setHex(s.tarpColor);
      tTarp.setColorAt(idx, tintColor);
    });
    [tBox, tTarp, tBench, tLamp].forEach((inst) => {
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
    });
    if (tTarp.instanceColor) tTarp.instanceColor.needsUpdate = true;
    group.add(tBox, tTarp, tBench, tLamp);
  }

  return {
    setNightGlow(glow: number) {
      if (bulbMat) bulbMat.emissiveIntensity = 0.25 + glow * 2.5;
      for (let i = 0; i < signMats.length; i++) {
        signMats[i].emissiveIntensity = glow * 0.45;
      }
    },
  };
}

/**
 * 3. Green Agricultural Paddy Fields, Village Ponds (Pukur) & Canals (Khal) + Culverts
 */
export function buildAgriculturePondsAndCanals(
  group: THREE.Group,
  textures: ProceduralTextureSet,
  tracker: ModuleTracker,
  obstacles: StaticBoxObstacle[],
): { updateWater: (simTime: number, windStrength: number, nightFactor: number) => void } {
  const { trackGeo, trackMat } = tracker;
  const rand = seededRandom(5513);
  const dummy = new THREE.Object3D();
  const tintColor = new THREE.Color();

  // Segmented Rice Paddy Plots with raised earthen 'aal' bund ridges
  const paddyPlots: Array<{ x: number; y: number; z: number; w: number; l: number; rotY: number; tint: number }> =
    [];
  const paddyPalette = [0xffffff, 0xe7f5c4, 0xd8f0b8, 0xf2e89d, 0xc7e6a8];

  for (let d = 140; d <= HIGHWAY_LENGTH_METERS - 120; d += 34) {
    if (isWaterChannelAtDistance(d)) continue;
    const zone = getZoneAtDistance(d);
    if (zone.biome !== 'rural' && zone.biome !== 'village') continue;

    const cx = getRoadCenterX(d);
    const cy = getRoadElevation(d);
    const angle = getRoadTangentAngle(d);

    for (const side of [-1, 1]) {
      // Skip if a village pond occupies this sector
      const nearPond = POND_LOCATIONS.some(
        (p) => p.side === side && Math.abs(p.centerMeters - d) < 28,
      );
      const nearFuel =
        side === -1 && FUEL_STATIONS.some((fs) => Math.abs(fs.zDistance - d) < 22);
      if (nearPond || nearFuel) continue;

      for (let tier = 0; tier < 2; tier++) {
        const dist = (zone.biome === 'village' ? 38 : 22) + tier * 26 + rand() * 4;
        paddyPlots.push({
          x: cx + Math.cos(angle) * side * dist,
          y: cy - 0.56,
          z: -d + Math.sin(angle) * side * dist,
          w: 20 + rand() * 6,
          l: 28 + rand() * 5,
          rotY: -angle,
          tint: paddyPalette[Math.floor(rand() * paddyPalette.length)],
        });
      }
    }
  }

  if (paddyPlots.length > 0) {
    const plotGeo = trackGeo(new THREE.BoxGeometry(1, 0.14, 1).translate(0, 0.07, 0));
    const bundBorderGeo = trackGeo(new THREE.BoxGeometry(1.06, 0.1, 1.06).translate(0, 0.05, 0));

    const paddyMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0xffffff, map: textures.paddyField, roughness: 0.9 }),
    );
    const bundMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x6f583a, roughness: 0.95 }));

    const pInst = new THREE.InstancedMesh(plotGeo, paddyMat, paddyPlots.length);
    const bInst = new THREE.InstancedMesh(bundBorderGeo, bundMat, paddyPlots.length);
    pInst.receiveShadow = true;

    paddyPlots.forEach((p, idx) => {
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0, p.rotY, 0);
      dummy.scale.set(p.w, 1, p.l);
      dummy.updateMatrix();
      pInst.setMatrixAt(idx, dummy.matrix);
      bInst.setMatrixAt(idx, dummy.matrix);
      tintColor.setHex(p.tint);
      pInst.setColorAt(idx, tintColor);
    });
    pInst.instanceMatrix.needsUpdate = true;
    bInst.instanceMatrix.needsUpdate = true;
    if (pInst.instanceColor) pInst.instanceColor.needsUpdate = true;
    pInst.computeBoundingSphere();
    bInst.computeBoundingSphere();
    group.add(bInst, pInst);
  }

  // Shared Water Material (ponds & canals) with animated ripple shader
  const waterUniforms = {
    uTime: { value: 0 },
    uWindStrength: { value: 0.25 },
  };
  const waterMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x266a6e,
      roughness: 0.14,
      metalness: 0.25,
      clearcoat: 0.85,
    }),
  );
  attachWaterRippleShader(waterMat, waterUniforms);
  const mudBankMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x695439, roughness: 0.95 }));
  const brickGhatMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xa14937, roughness: 0.88 }));
  const concreteMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xc5bfb2, roughness: 0.84 }));
  const redSafetyMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xc82333, roughness: 0.55 }));

  // Village Ponds (Pukur) with raised bank rims & brick bathing ghat stairs
  for (const pond of POND_LOCATIONS) {
    const cx = getRoadCenterX(pond.centerMeters);
    const cy = getRoadElevation(pond.centerMeters);
    const angle = getRoadTangentAngle(pond.centerMeters);
    const px = cx + Math.cos(angle) * pond.side * pond.offsetMeters;
    const pz = -pond.centerMeters + Math.sin(angle) * pond.side * pond.offsetMeters;

    const pondGroup = new THREE.Group();
    pondGroup.position.set(px, cy - 0.52, pz);
    pondGroup.rotation.y = -angle;

    const bankRim = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(pond.width + 2.8, 0.26, pond.length + 2.8)),
      mudBankMat,
    );
    bankRim.position.y = 0.08;
    pondGroup.add(bankRim);

    const waterSurface = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(pond.width, pond.length).rotateX(-Math.PI / 2)),
      waterMat,
    );
    waterSurface.position.y = 0.23;
    pondGroup.add(waterSurface);

    // Brick bathing ghat steps on road-facing edge
    for (let step = 0; step < 3; step++) {
      const ghat = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.1, 0.14, 3.6)), brickGhatMat);
      ghat.position.set(-pond.side * (pond.width * 0.5 - step * 0.7), 0.28 - step * 0.04, 0);
      pondGroup.add(ghat);
    }

    group.add(pondGroup);
  }

  // Canals (Khal) + Concrete Box Culvert Headwalls & Safety Posts
  for (const canal of CANAL_CROSSINGS) {
    const d = canal.centerMeters;
    const cx = getRoadCenterX(d);
    const cy = getRoadElevation(d);
    const angle = getRoadTangentAngle(d);

    const canalWater = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(340, canal.widthMeters).rotateX(-Math.PI / 2)),
      waterMat,
    );
    canalWater.position.set(cx, cy - 0.95, -d);
    canalWater.rotation.y = -angle;
    group.add(canalWater);

    // Concrete box culvert headwalls flanking the highway edges
    const wallGeo = trackGeo(new THREE.BoxGeometry(0.65, 1.15, canal.widthMeters + 2.4));
    const postGeo = trackGeo(new THREE.BoxGeometry(0.28, 0.9, 0.28));
    for (const side of [-1, 1]) {
      const wx = cx + Math.cos(angle) * side * (ROAD_WIDTH_METERS * 0.5 + 1.0);
      const wz = -d + Math.sin(angle) * side * (ROAD_WIDTH_METERS * 0.5 + 1.0);
      const wall = new THREE.Mesh(wallGeo, concreteMat);
      wall.position.set(wx, cy + 0.35, wz);
      wall.rotation.y = -angle;
      wall.castShadow = true;
      group.add(wall);

      obstacles.push({
        x: wx,
        y: cy + 0.45,
        z: wz,
        hx: 0.35,
        hy: 0.65,
        hz: canal.widthMeters * 0.5 + 1.2,
        rotY: -angle,
      });

      for (const pzOff of [-canal.widthMeters * 0.5, canal.widthMeters * 0.5]) {
        const post = new THREE.Mesh(postGeo, redSafetyMat);
        post.position.set(
          wx - Math.sin(angle) * pzOff,
          cy + 0.95,
          wz + Math.cos(angle) * pzOff,
        );
        group.add(post);
      }
    }
  }

  return {
    updateWater(simTime: number, windStrength: number, nightFactor: number) {
      waterUniforms.uTime.value = simTime;
      waterUniforms.uWindStrength.value = windStrength;
      waterMat.color.setRGB(
        THREE.MathUtils.lerp(0.15, 0.05, nightFactor),
        THREE.MathUtils.lerp(0.42, 0.13, nightFactor),
        THREE.MathUtils.lerp(0.43, 0.2, nightFactor),
      );
    },
  };
}

/**
 * 4. Instanced Vegetation: Rain/Mango Trees, 7-Frond Coconut Palms, Banana Groves & Bamboo Clumps
 */
export function buildVegetation(
  group: THREE.Group,
  tracker: ModuleTracker,
): { updateWind: (simTime: number, windStrength: number) => void } {
  const { trackGeo, trackMat } = tracker;
  const rand = seededRandom(202607);
  const dummy = new THREE.Object3D();
  const tintColor = new THREE.Color();

  const trees: Array<{ x: number; y: number; z: number; scale: number; rotY: number }> = [];
  const palms: Array<{ x: number; y: number; z: number; scale: number; rotY: number }> = [];
  const bananas: Array<{ x: number; y: number; z: number; scale: number; rotY: number }> = [];

  for (let d = -160; d <= HIGHWAY_LENGTH_METERS + 20; d += 12) {
    if (isWaterChannelAtDistance(d)) continue;
    const zone = getZoneAtDistance(d);
    const cx = getRoadCenterX(d);
    const cy = getRoadElevation(d);
    const angle = getRoadTangentAngle(d);

    for (const side of [-1, 1]) {
      const nearPond = POND_LOCATIONS.some(
        (p) => p.side === side && Math.abs(p.centerMeters - d) < 16,
      );
      const nearFuel =
        side === -1 && FUEL_STATIONS.some((fs) => Math.abs(fs.zDistance - d) < 18);
      const minOffset = zone.biome === 'market' || zone.biome === 'urban' ? 19 : 13.5;
      const baseDist = (nearPond || nearFuel ? 36 : minOffset) + rand() * 24;
      const jd = d + (rand() - 0.5) * 9;
      const x = cx + Math.cos(angle) * side * baseDist;
      const z = -jd + Math.sin(angle) * side * baseDist;
      const y = cy - 0.52;

      const r = rand();
      if (r < 0.52) {
        trees.push({ x, y, z, scale: 0.85 + rand() * 0.45, rotY: rand() * Math.PI * 2 });
      } else if (r < 0.82) {
        palms.push({ x, y, z, scale: 0.88 + rand() * 0.38, rotY: rand() * Math.PI * 2 });
      } else {
        bananas.push({ x, y, z, scale: 0.85 + rand() * 0.35, rotY: rand() * Math.PI * 2 });
      }

      if (rand() < 0.65) {
        const farDist = 36 + rand() * 48;
        const fx = cx + Math.cos(angle) * side * farDist;
        const fz = -jd + Math.sin(angle) * side * farDist;
        if (rand() < 0.68) {
          trees.push({ x: fx, y, z: fz, scale: 0.9 + rand() * 0.5, rotY: rand() * Math.PI * 2 });
        } else {
          palms.push({ x: fx, y, z: fz, scale: 0.9 + rand() * 0.45, rotY: rand() * Math.PI * 2 });
        }
      }
    }
  }

  const windUniforms = {
    uWindTime: { value: 0 },
    uWindStrength: { value: 0.25 },
  };

  // Rain/Mango Trees
  const barkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x56402d, roughness: 0.92 }));
  const canopyMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.86 }));
  attachWindSwayShader(canopyMat, windUniforms, 3.2, 2.2);
  const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.24, 0.44, 4.4, 7).translate(0, 2.2, 0));
  const canopyLowerGeo = trackGeo(
    new THREE.DodecahedronGeometry(2.85, 1).scale(1.18, 0.76, 1.12).translate(0, 5.2, 0),
  );
  const canopyUpperGeo = trackGeo(
    new THREE.DodecahedronGeometry(2.0, 1).scale(1.05, 0.85, 1.05).translate(0.45, 6.7, -0.35),
  );

  const trunkInst = new THREE.InstancedMesh(trunkGeo, barkMat, trees.length);
  const cLowInst = new THREE.InstancedMesh(canopyLowerGeo, canopyMat, trees.length);
  const cHighInst = new THREE.InstancedMesh(canopyUpperGeo, canopyMat, trees.length);
  trunkInst.castShadow = true;
  cLowInst.castShadow = true;
  cLowInst.receiveShadow = true;

  const treePalette = [0x2d682a, 0x38782d, 0x255a24, 0x458032, 0x316d30];
  trees.forEach((t, idx) => {
    dummy.position.set(t.x, t.y, t.z);
    dummy.rotation.set(0, t.rotY, 0);
    dummy.scale.setScalar(t.scale);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(idx, dummy.matrix);
    cLowInst.setMatrixAt(idx, dummy.matrix);
    cHighInst.setMatrixAt(idx, dummy.matrix);
    tintColor.setHex(treePalette[idx % treePalette.length]);
    cLowInst.setColorAt(idx, tintColor);
    tintColor.offsetHSL(0.01, 0.04, 0.05);
    cHighInst.setColorAt(idx, tintColor);
  });
  [trunkInst, cLowInst, cHighInst].forEach((inst) => {
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
  });
  if (cLowInst.instanceColor) cLowInst.instanceColor.needsUpdate = true;
  if (cHighInst.instanceColor) cHighInst.instanceColor.needsUpdate = true;
  group.add(trunkInst, cLowInst, cHighInst);

  // Coconut / Betel Palms
  const palmTrunkGeo = trackGeo(new THREE.CylinderGeometry(0.13, 0.28, 9.5, 7).translate(0, 4.75, 0));
  const frondParts: THREE.BufferGeometry[] = [];
  for (let f = 0; f < 7; f++) {
    const yaw = (f / 7) * Math.PI * 2;
    const isUpper = f % 2 === 0;
    const bladeLen = isUpper ? 3.2 : 3.7;
    const blade = new THREE.PlaneGeometry(0.75, bladeLen, 2, 5);
    const posAttr = blade.attributes.position;
    for (let v = 0; v < posAttr.count; v++) {
      const lx = posAttr.getX(v);
      const ly = posAttr.getY(v);
      const t = (ly + bladeLen * 0.5) / bladeLen;
      const taper = Math.sin(t * Math.PI) * (1 - t * 0.25);
      const archY = Math.sin(t * Math.PI * 0.78) * (isUpper ? 1.15 : 0.72) - t * t * (isUpper ? 1.2 : 1.75);
      posAttr.setXYZ(v, lx * taper, archY, t * bladeLen);
    }
    blade.computeVertexNormals();
    blade.rotateY(yaw);
    blade.translate(0, 9.45, 0);
    frondParts.push(blade);
  }
  const palmCrownGeo = trackGeo(mergeGeometries(frondParts, false)!);
  frondParts.forEach((g) => g.dispose());
  const palmTopGeo = trackGeo(new THREE.DodecahedronGeometry(0.42, 0).translate(0, 9.25, 0));

  const palmTrunkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x76624d, roughness: 0.92 }));
  const palmLeafMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.74, side: THREE.DoubleSide }),
  );
  attachWindSwayShader(palmLeafMat, windUniforms, 8.8, 7.5);
  const coconutMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x4b3b22, roughness: 0.88 }));

  const pTrunk = new THREE.InstancedMesh(palmTrunkGeo, palmTrunkMat, palms.length);
  const pCrown = new THREE.InstancedMesh(palmCrownGeo, palmLeafMat, palms.length);
  const pTop = new THREE.InstancedMesh(palmTopGeo, coconutMat, palms.length);
  pTrunk.castShadow = true;
  pCrown.castShadow = true;

  palms.forEach((p, idx) => {
    dummy.position.set(p.x, p.y, p.z);
    dummy.rotation.set((rand() - 0.5) * 0.08, p.rotY, (rand() - 0.5) * 0.08);
    dummy.scale.setScalar(p.scale);
    dummy.updateMatrix();
    pTrunk.setMatrixAt(idx, dummy.matrix);
    pCrown.setMatrixAt(idx, dummy.matrix);
    pTop.setMatrixAt(idx, dummy.matrix);
    tintColor.setHex(idx % 2 === 0 ? 0x3b7d2c : 0x4c8d34);
    pCrown.setColorAt(idx, tintColor);
  });
  [pTrunk, pCrown, pTop].forEach((inst) => {
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
  });
  if (pCrown.instanceColor) pCrown.instanceColor.needsUpdate = true;
  group.add(pTrunk, pCrown, pTop);

  // Banana Plant Clusters (Kola Gach)
  if (bananas.length > 0) {
    const stemGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.18, 2.4, 6).translate(0, 1.2, 0));
    const bLeafParts: THREE.BufferGeometry[] = [];
    for (let l = 0; l < 5; l++) {
      const yaw = (l / 5) * Math.PI * 2;
      const leaf = new THREE.BoxGeometry(0.58, 0.05, 1.85);
      leaf.rotateX(-0.36);
      leaf.translate(0, 2.45, 0.85);
      leaf.rotateY(yaw);
      bLeafParts.push(leaf);
    }
    const bCrownGeo = trackGeo(mergeGeometries(bLeafParts, false)!);
    bLeafParts.forEach((g) => g.dispose());

    const bStemMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x567a34, roughness: 0.82 }));
    const bLeafMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x6ba638, roughness: 0.72 }));
    attachWindSwayShader(bLeafMat, windUniforms, 2.1, 4.2);

    const bStemInst = new THREE.InstancedMesh(stemGeo, bStemMat, bananas.length);
    const bLeafInst = new THREE.InstancedMesh(bCrownGeo, bLeafMat, bananas.length);
    bLeafInst.castShadow = true;

    bananas.forEach((b, idx) => {
      dummy.position.set(b.x, b.y, b.z);
      dummy.rotation.set(0, b.rotY, 0);
      dummy.scale.setScalar(b.scale);
      dummy.updateMatrix();
      bStemInst.setMatrixAt(idx, dummy.matrix);
      bLeafInst.setMatrixAt(idx, dummy.matrix);
    });
    bStemInst.instanceMatrix.needsUpdate = true;
    bLeafInst.instanceMatrix.needsUpdate = true;
    bStemInst.computeBoundingSphere();
    bLeafInst.computeBoundingSphere();
    group.add(bStemInst, bLeafInst);
  }

  return {
    updateWind(simTime: number, windStrength: number) {
      windUniforms.uWindTime.value = simTime;
      windUniforms.uWindStrength.value = windStrength;
    },
  };
}

/**
 * 5. Electric Poles + Catenary Wires, Streetlamps, Road Signs, Billboards & Bollards
 */
export function buildInfrastructureAndSignage(
  group: THREE.Group,
  textures: ProceduralTextureSet,
  tracker: ModuleTracker,
): { setNightGlow: (glow: number) => void } {
  const { trackGeo, trackMat } = tracker;
  const dummy = new THREE.Object3D();

  const concreteMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xc9c3b6, roughness: 0.85 }));
  const steelMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x7b8892, roughness: 0.38, metalness: 0.72 }),
  );
  const redSafetyMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xc92a2a, roughness: 0.55 }));

  // Concrete Electric Poles + Draped Catenary Overhead Wires
  const poles: Array<{ x: number; y: number; z: number; angle: number }> = [];
  for (let d = -120; d <= HIGHWAY_LENGTH_METERS; d += 44) {
    if (isWaterChannelAtDistance(d)) continue;
    if (TRAFFIC_INTERSECTIONS.some((inter) => Math.abs(inter.distanceMeters - d) < 13)) continue;
    const cx = getRoadCenterX(d);
    const cy = getRoadElevation(d);
    const angle = getRoadTangentAngle(d);
    const nearStop = PASSENGER_STOPS.some((stop) => Math.abs(stop.zDistance - d) < 13);
    const nearFuel = FUEL_STATIONS.some((fs) => Math.abs(fs.zDistance - d) < 16);
    const lateralDist = nearStop || nearFuel ? 19.2 : 9.8;
    poles.push({
      x: cx - Math.cos(angle) * lateralDist,
      y: cy - 0.15,
      z: -d - Math.sin(angle) * lateralDist,
      angle,
    });
  }

  const poleShaftGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.18, 9.2, 8).translate(0, 4.6, 0));
  const crossArmGeo = trackGeo(new THREE.BoxGeometry(2.2, 0.14, 0.14).translate(0, 8.65, 0));
  const subArmGeo = trackGeo(new THREE.BoxGeometry(1.5, 0.12, 0.12).translate(0, 7.65, 0));

  const poleInst = new THREE.InstancedMesh(poleShaftGeo, concreteMat, poles.length);
  const arm1Inst = new THREE.InstancedMesh(crossArmGeo, steelMat, poles.length);
  const arm2Inst = new THREE.InstancedMesh(subArmGeo, steelMat, poles.length);
  poleInst.castShadow = true;

  poles.forEach((p, idx) => {
    dummy.position.set(p.x, p.y, p.z);
    dummy.rotation.set(0, -p.angle, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    poleInst.setMatrixAt(idx, dummy.matrix);
    arm1Inst.setMatrixAt(idx, dummy.matrix);
    arm2Inst.setMatrixAt(idx, dummy.matrix);
  });
  [poleInst, arm1Inst, arm2Inst].forEach((inst) => {
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
  });
  group.add(poleInst, arm1Inst, arm2Inst);

  // Draped catenary wires
  const wirePoints: number[] = [];
  for (let i = 0; i < poles.length - 1; i++) {
    const a = poles[i];
    const b = poles[i + 1];
    if (Math.abs(a.z - b.z) > 75) continue;

    for (const wx of [-0.95, 0, 0.95]) {
      const ax = a.x + Math.cos(a.angle) * wx;
      const az = a.z + Math.sin(a.angle) * wx;
      const ay = a.y + 8.7;
      const bx = b.x + Math.cos(b.angle) * wx;
      const bz = b.z + Math.sin(b.angle) * wx;
      const by = b.y + 8.7;

      for (let s = 0; s < 6; s++) {
        const t0 = s / 6;
        const t1 = (s + 1) / 6;
        const sag0 = Math.sin(t0 * Math.PI) * 0.72;
        const sag1 = Math.sin(t1 * Math.PI) * 0.72;
        wirePoints.push(
          THREE.MathUtils.lerp(ax, bx, t0),
          THREE.MathUtils.lerp(ay, by, t0) - sag0,
          THREE.MathUtils.lerp(az, bz, t0),
          THREE.MathUtils.lerp(ax, bx, t1),
          THREE.MathUtils.lerp(ay, by, t1) - sag1,
          THREE.MathUtils.lerp(az, bz, t1),
        );
      }
    }
  }
  const wireGeo = trackGeo(new THREE.BufferGeometry());
  wireGeo.setAttribute('position', new THREE.Float32BufferAttribute(wirePoints, 3));
  const wireMat = trackMat(new THREE.LineBasicMaterial({ color: 0x1c2024 }));
  group.add(new THREE.LineSegments(wireGeo, wireMat));

  // Urban & Bridge Streetlights
  const lampTransforms: Array<{ x: number; y: number; z: number; rotY: number }> = [];
  for (let d = -134; d <= HIGHWAY_LENGTH_METERS; d += 36) {
    const zone = getZoneAtDistance(d);
    if (!zone.hasStreetLights) continue;
    const nearBillboard = BILLBOARD_PLACEMENTS.some(
      (b) => b.side === 1 && Math.abs(b.distanceMeters - d) < 12,
    );
    if (nearBillboard) continue;
    const cx = getRoadCenterX(d);
    const cy = getRoadElevation(d);
    const angle = getRoadTangentAngle(d);
    lampTransforms.push({
      x: cx + Math.cos(angle) * 7.8,
      y: cy,
      z: -d + Math.sin(angle) * 7.8,
      rotY: -angle,
    });
  }
  let lampGlowMat: THREE.MeshStandardMaterial | null = null;
  if (lampTransforms.length > 0) {
    const lampPostGeo = trackGeo(new THREE.CylinderGeometry(0.08, 0.12, 7.2, 8).translate(0, 3.6, 0));
    const lampArmGeo = trackGeo(new THREE.BoxGeometry(2.1, 0.1, 0.1).translate(-1.0, 7.1, 0));
    const lampHeadGeo = trackGeo(new THREE.BoxGeometry(0.6, 0.12, 0.28).translate(-1.95, 7.0, 0));
    lampGlowMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfff5d6,
        emissive: 0xffd78a,
        emissiveIntensity: 0.15,
        roughness: 0.2,
      }),
    );

    const lPost = new THREE.InstancedMesh(lampPostGeo, steelMat, lampTransforms.length);
    const lArm = new THREE.InstancedMesh(lampArmGeo, steelMat, lampTransforms.length);
    const lHead = new THREE.InstancedMesh(lampHeadGeo, lampGlowMat, lampTransforms.length);

    lampTransforms.forEach((l, idx) => {
      dummy.position.set(l.x, l.y, l.z);
      dummy.rotation.set(0, l.rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      lPost.setMatrixAt(idx, dummy.matrix);
      lArm.setMatrixAt(idx, dummy.matrix);
      lHead.setMatrixAt(idx, dummy.matrix);
    });
    [lPost, lArm, lHead].forEach((inst) => {
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
    });
    group.add(lPost, lArm, lHead);
  }

  // Speed Limit Signs (80 KM/H) & Diamond Bridge/Market Warning Signs
  const speedDistances: number[] = [];
  const warningDistances = [325, 430, 845, 1365, 1550];
  for (let d = 42; d <= HIGHWAY_LENGTH_METERS - 60; d += 195) {
    if (isWaterChannelAtDistance(d)) continue;
    speedDistances.push(d);
  }

  const signPostGeo = trackGeo(new THREE.CylinderGeometry(0.055, 0.055, 2.8, 8).translate(0, 1.4, 0));
  const speedDiscGeo = trackGeo(
    new THREE.CylinderGeometry(0.52, 0.52, 0.06, 20).rotateX(Math.PI / 2).translate(0, 2.55, 0),
  );
  const speedDiscMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xffffff, map: textures.speedSignTexture, roughness: 0.78 }),
  );
  const warnPlateGeo = trackGeo(
    new THREE.BoxGeometry(0.82, 0.82, 0.06).rotateZ(Math.PI / 4).translate(0, 2.55, 0),
  );
  const warnMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xffffff, map: textures.warningSignTexture, roughness: 0.78 }),
  );

  const sPostInst = new THREE.InstancedMesh(signPostGeo, steelMat, speedDistances.length);
  const sDiscInst = new THREE.InstancedMesh(
    speedDiscGeo,
    [steelMat, speedDiscMat, speedDiscMat],
    speedDistances.length,
  );
  speedDistances.forEach((d, idx) => {
    const cx = getRoadCenterX(d);
    const cy = getRoadElevation(d);
    const angle = getRoadTangentAngle(d);
    dummy.position.set(cx - Math.cos(angle) * 7.6, cy - 0.12, -d - Math.sin(angle) * 7.6);
    dummy.rotation.set(0, -angle, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    sPostInst.setMatrixAt(idx, dummy.matrix);
    sDiscInst.setMatrixAt(idx, dummy.matrix);
  });
  sPostInst.instanceMatrix.needsUpdate = true;
  sDiscInst.instanceMatrix.needsUpdate = true;
  sPostInst.computeBoundingSphere();
  sDiscInst.computeBoundingSphere();
  group.add(sPostInst, sDiscInst);

  const wPostInst = new THREE.InstancedMesh(signPostGeo, steelMat, warningDistances.length);
  const wPlateInst = new THREE.InstancedMesh(
    warnPlateGeo,
    [steelMat, steelMat, steelMat, steelMat, warnMat, warnMat],
    warningDistances.length,
  );
  warningDistances.forEach((d, idx) => {
    const cx = getRoadCenterX(d);
    const cy = getRoadElevation(d);
    const angle = getRoadTangentAngle(d);
    dummy.position.set(cx - Math.cos(angle) * 7.5, cy - 0.12, -d - Math.sin(angle) * 7.5);
    dummy.rotation.set(0, -angle, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    wPostInst.setMatrixAt(idx, dummy.matrix);
    wPlateInst.setMatrixAt(idx, dummy.matrix);
  });
  wPostInst.instanceMatrix.needsUpdate = true;
  wPlateInst.instanceMatrix.needsUpdate = true;
  wPostInst.computeBoundingSphere();
  wPlateInst.computeBoundingSphere();
  group.add(wPostInst, wPlateInst);

  // Tall Highway Commercial Billboards
  const bbPostGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.22, 7.6, 8).translate(0, 3.8, 0));
  const bbFrameGeo = trackGeo(new THREE.BoxGeometry(8.6, 4.2, 0.3));
  for (const bb of BILLBOARD_PLACEMENTS) {
    const cx = getRoadCenterX(bb.distanceMeters);
    const cy = getRoadElevation(bb.distanceMeters);
    const angle = getRoadTangentAngle(bb.distanceMeters);
    const bx = cx + Math.cos(angle) * bb.side * bb.offsetMeters;
    const bz = -bb.distanceMeters + Math.sin(angle) * bb.side * bb.offsetMeters;

    const bbGroup = new THREE.Group();
    bbGroup.position.set(bx, cy - 0.35, bz);
    bbGroup.rotation.y = -angle - bb.side * 0.18;

    for (const px of [-2.8, 2.8]) {
      const post = new THREE.Mesh(bbPostGeo, steelMat);
      post.position.x = px;
      post.castShadow = true;
      bbGroup.add(post);
    }

    const bbTex = textures.billboardTextures[bb.textureIndex % textures.billboardTextures.length];
    const faceMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0xffffff, map: bbTex, roughness: 0.4 }),
    );
    const board = new THREE.Mesh(bbFrameGeo, [
      steelMat,
      steelMat,
      steelMat,
      steelMat,
      faceMat,
      faceMat,
    ]);
    board.position.y = 7.4;
    board.castShadow = true;
    bbGroup.add(board);
    group.add(bbGroup);
  }

  // Rural Roadside Guide Bollards
  const bollards: Array<{ x: number; y: number; z: number }> = [];
  for (let d = 18; d <= HIGHWAY_LENGTH_METERS; d += 34) {
    if (isWaterChannelAtDistance(d)) continue;
    if (getZoneAtDistance(d).hasUrbanCurbs) continue;
    const cx = getRoadCenterX(d);
    const cy = getRoadElevation(d);
    const angle = getRoadTangentAngle(d);
    for (const side of [-1, 1]) {
      bollards.push({
        x: cx + Math.cos(angle) * side * 7.2,
        y: cy - 0.06,
        z: -d + Math.sin(angle) * side * 7.2,
      });
    }
  }
  if (bollards.length > 0) {
    const bBaseGeo = trackGeo(new THREE.BoxGeometry(0.2, 0.72, 0.2).translate(0, 0.36, 0));
    const bTipGeo = trackGeo(new THREE.BoxGeometry(0.21, 0.22, 0.21).translate(0, 0.68, 0));
    const bWhiteMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf0eee8, roughness: 0.78 }));

    const bBaseInst = new THREE.InstancedMesh(bBaseGeo, bWhiteMat, bollards.length);
    const bTipInst = new THREE.InstancedMesh(bTipGeo, redSafetyMat, bollards.length);
    bollards.forEach((b, idx) => {
      dummy.position.set(b.x, b.y, b.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      bBaseInst.setMatrixAt(idx, dummy.matrix);
      bTipInst.setMatrixAt(idx, dummy.matrix);
    });
    bBaseInst.instanceMatrix.needsUpdate = true;
    bTipInst.instanceMatrix.needsUpdate = true;
    bBaseInst.computeBoundingSphere();
    bTipInst.computeBoundingSphere();
    group.add(bBaseInst, bTipInst);
  }

  return {
    setNightGlow(glow: number) {
      if (lampGlowMat) {
        lampGlowMat.emissiveIntensity = 0.1 + glow * 2.8;
      }
    },
  };
}

/**
 * 6. Meghna River Steel-Truss Bridge, Highway Gantries & Left-Curb Bus Stop Shelters
 */
export function buildBridgesAndStops(
  group: THREE.Group,
  textures: ProceduralTextureSet,
  tracker: ModuleTracker,
  obstacles: StaticBoxObstacle[],
): { updateRiver: (simTime: number, windStrength: number, nightFactor: number) => void } {
  const { trackGeo, trackMat } = tracker;

  const concreteMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xc9c3b6, roughness: 0.85 }));
  const steelMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x6f7e88, roughness: 0.36, metalness: 0.75 }),
  );
  const redSafetyMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xc92a2a, roughness: 0.55 }));
  const riverUniforms = {
    uTime: { value: 0 },
    uWindStrength: { value: 0.25 },
  };
  const riverMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x2c6d75,
      roughness: 0.16,
      metalness: 0.28,
      clearcoat: 0.8,
    }),
  );
  attachWaterRippleShader(riverMat, riverUniforms);

  // Meghna River Surface & Parapets + Overhead Steel Truss Portals
  const riverCenterX = getRoadCenterX(980);
  const riverMesh = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(380, 178).rotateX(-Math.PI / 2)),
    riverMat,
  );
  riverMesh.position.set(riverCenterX, -0.45, -980);
  group.add(riverMesh);

  const halfRoad = ROAD_WIDTH_METERS * 0.5;
  const bridgeRailGeo = trackGeo(new THREE.BoxGeometry(0.45, 1.15, 12.4));
  const bridgePierGeo = trackGeo(new THREE.CylinderGeometry(0.75, 0.9, 6.5, 10));
  const trussColGeo = trackGeo(new THREE.BoxGeometry(0.32, 5.4, 0.32));
  const trussTopGeo = trackGeo(new THREE.BoxGeometry(12.2, 0.38, 0.38));

  for (let d = 906; d <= 1054; d += 12) {
    const cx = getRoadCenterX(d);
    const cy = getRoadElevation(d);
    const angle = getRoadTangentAngle(d);

    for (const side of [-1, 1]) {
      const rx = cx + Math.cos(angle) * side * (halfRoad + 0.55);
      const rz = -d + Math.sin(angle) * side * (halfRoad + 0.55);
      const rail = new THREE.Mesh(bridgeRailGeo, concreteMat);
      rail.position.set(rx, cy + 0.55, rz);
      rail.rotation.y = -angle;
      rail.castShadow = true;
      rail.receiveShadow = true;
      group.add(rail);

      obstacles.push({
        x: rx,
        y: cy + 0.6,
        z: rz,
        hx: 0.3,
        hy: 0.7,
        hz: 6.2,
        rotY: -angle,
      });

      if (d % 24 === 0) {
        const pier = new THREE.Mesh(bridgePierGeo, concreteMat);
        pier.position.set(rx, cy - 3.2, rz);
        group.add(pier);
      }
    }

    // Steel truss portal frames along the Meghna crossing
    if (d % 24 === 6) {
      const portal = new THREE.Group();
      portal.position.set(cx, cy, -d);
      portal.rotation.y = -angle;
      for (const side of [-1, 1]) {
        const col = new THREE.Mesh(trussColGeo, steelMat);
        col.position.set(side * (halfRoad + 0.6), 2.7, 0);
        col.castShadow = true;
        portal.add(col);
      }
      const beam = new THREE.Mesh(trussTopGeo, steelMat);
      beam.position.set(0, 5.5, 0);
      beam.castShadow = true;
      portal.add(beam);
      group.add(portal);
    }
  }

  // Overhead Highway Gantries
  const gantrySignMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xffffff, map: textures.gantrySign, roughness: 0.4 }),
  );
  const gantryPostGeo = trackGeo(new THREE.CylinderGeometry(0.26, 0.34, 7.6, 10));
  const gantryBeamGeo = trackGeo(new THREE.BoxGeometry(15.2, 0.45, 0.45));
  const gantryBoardGeo = trackGeo(new THREE.BoxGeometry(10.8, 2.55, 0.22));

  for (const gd of [68, 1240, ROUTE_FINISH_METERS]) {
    const cx = getRoadCenterX(gd);
    const cy = getRoadElevation(gd);
    const angle = getRoadTangentAngle(gd);

    const gantry = new THREE.Group();
    gantry.position.set(cx, cy, -gd);
    gantry.rotation.y = -angle;

    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(gantryPostGeo, steelMat);
      post.position.set(side * 7.2, 3.8, 0);
      post.castShadow = true;
      gantry.add(post);

      const collar = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.36, 0.38, 1.3, 10)),
        redSafetyMat,
      );
      collar.position.set(side * 7.2, 0.65, 0);
      gantry.add(collar);
    }

    const topBeam = new THREE.Mesh(gantryBeamGeo, steelMat);
    topBeam.position.set(0, 7.35, 0);
    gantry.add(topBeam);

    const lowBeam = new THREE.Mesh(gantryBeamGeo, steelMat);
    lowBeam.position.set(0, 5.85, 0);
    gantry.add(lowBeam);

    const signBoard = new THREE.Mesh(gantryBoardGeo, [
      steelMat,
      steelMat,
      steelMat,
      steelMat,
      gantrySignMat,
      gantrySignMat,
    ]);
    signBoard.position.set(0, 6.6, 0);
    signBoard.castShadow = true;
    gantry.add(signBoard);
    group.add(gantry);
  }

  // Named Roadside Bus Stop Shelters on the LEFT Curb Side (-X, aligning with coach doors!)
  const shelterRoofMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0d6b43,
      bumpMap: textures.tinRoofBump,
      bumpScale: 0.04,
      roughness: 0.48,
      metalness: 0.35,
    }),
  );
  const benchMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x8f562b, roughness: 0.82 }));
  const busStopSignMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xffffff, map: textures.busStopSignTexture, roughness: 0.75 }),
  );
  const terminalSignMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xffffff, map: textures.terminalSignTexture, roughness: 0.48 }),
  );
  const goldTrimMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf5c233, roughness: 0.35, metalness: 0.3 }),
  );

  for (const stop of PASSENGER_STOPS) {
    const d = stop.zDistance;
    const cx = getRoadCenterX(d);
    const cy = getRoadElevation(d);
    const angle = getRoadTangentAngle(d);
    const side = -1; // Left curb side for authentic left-hand traffic & -X coach doors
    const isTerminal = stop.kind === 'terminal';
    const padLen = isTerminal ? 15.0 : 11.0;

    const shelter = new THREE.Group();
    shelter.position.set(cx + Math.cos(angle) * side * 9.9, cy - 0.15, -d + Math.sin(angle) * side * 9.9);
    shelter.rotation.y = -angle;

    const pad = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(isTerminal ? 4.2 : 3.4, 0.25, padLen)), concreteMat);
    pad.position.set(0, 0.12, 0);
    pad.receiveShadow = true;
    shelter.add(pad);

    const colGeo = trackGeo(new THREE.CylinderGeometry(0.085, 0.085, isTerminal ? 3.55 : 3.1, 8));
    const colOffsets = isTerminal ? [-6.0, -2.0, 2.0, 6.0] : [-4.4, 0, 4.4];
    for (const cz of colOffsets) {
      const col = new THREE.Mesh(colGeo, steelMat);
      col.position.set(isTerminal ? -1.45 : -1.1, isTerminal ? 1.85 : 1.65, cz);
      col.castShadow = true;
      shelter.add(col);
    }

    const roof = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(isTerminal ? 4.1 : 3.3, 0.16, padLen - 0.4)),
      shelterRoofMat,
    );
    roof.position.set(isTerminal ? -0.25 : -0.2, isTerminal ? 3.7 : 3.25, 0);
    roof.rotation.z = 0.14;
    roof.castShadow = true;
    shelter.add(roof);

    const backWall = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.18, isTerminal ? 2.5 : 2.2, padLen - 1.4)),
      concreteMat,
    );
    backWall.position.set(isTerminal ? -1.65 : -1.3, isTerminal ? 1.45 : 1.3, 0);
    shelter.add(backWall);

    const bench = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.68, 0.5, isTerminal ? 10.6 : 7.2)), benchMat);
    bench.position.set(isTerminal ? -1.05 : -0.75, 0.45, 0);
    shelter.add(bench);

    if (isTerminal) {
      // Wide roadside Intercity Terminal marquee sign facing the highway (+X / -X)
      const fascia = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 1.05, 5.4)), [
        terminalSignMat,
        terminalSignMat,
        steelMat,
        steelMat,
        steelMat,
        steelMat,
      ]);
      fascia.position.set(1.55, 3.92, 0);
      shelter.add(fascia);

      const trim = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 0.14, padLen - 0.4)), goldTrimMat);
      trim.position.set(1.76, 3.43, 0);
      shelter.add(trim);
    }

    const signPost = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.06, 0.06, 3.4, 8)), steelMat);
    signPost.position.set(1.35, 1.7, padLen * 0.48);
    shelter.add(signPost);

    const signPlate = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.95, 0.95, 0.08)), [
      steelMat,
      steelMat,
      steelMat,
      steelMat,
      busStopSignMat,
      busStopSignMat,
    ]);
    signPlate.position.set(1.35, 3.0, padLen * 0.48);
    shelter.add(signPlate);
    group.add(shelter);
  }

  return {
    updateRiver(simTime: number, windStrength: number, nightFactor: number) {
      riverUniforms.uTime.value = simTime;
      riverUniforms.uWindStrength.value = windStrength;
      riverMat.color.setRGB(
        THREE.MathUtils.lerp(0.17, 0.05, nightFactor),
        THREE.MathUtils.lerp(0.43, 0.14, nightFactor),
        THREE.MathUtils.lerp(0.46, 0.21, nightFactor),
      );
    },
  };
}
