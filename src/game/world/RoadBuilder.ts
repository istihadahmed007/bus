import * as THREE from 'three';
import type { ProceduralTextureSet } from '../textures/proceduralTextures';
import {
  HIGHWAY_LENGTH_METERS,
  ROAD_WIDTH_METERS,
  SHOULDER_WIDTH_METERS,
  getRoadCenterX,
  getRoadElevation,
  getRoadTangentAngle,
} from '../vehicleMath';
import { ROAD_ZONES, getZoneAtDistance, isWaterChannelAtDistance } from './worldZones';

export interface RoadColliderData {
  vertices: Float32Array;
  indices: Uint32Array;
}

export interface RoadBuildResult {
  roadCollider: RoadColliderData;
  updateWetness: (wetnessRatio: number, simTimeSeconds: number) => void;
}

export interface ModuleTracker {
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T;
  trackMat: <T extends THREE.Material>(m: T) => T;
}

/**
 * Reusable road corridor, urban curbs, crosswalks, earthen shoulders,
 * countryside terrain, and Rapier collision trimesh builder.
 */
export function buildRoadAndTerrain(
  group: THREE.Group,
  textures: ProceduralTextureSet,
  tracker: ModuleTracker,
): RoadBuildResult {
  const { trackGeo, trackMat } = tracker;

  const startD = -180;
  const endD = HIGHWAY_LENGTH_METERS + 80;
  const stepD = 6;
  const rows = Math.floor((endD - startD) / stepD) + 1;

  // Road visual mesh (asphalt 10.4m wide, +0.03m above shoulder)
  const roadVerts = new Float32Array(rows * 2 * 3);
  const roadUvs = new Float32Array(rows * 2 * 2);
  const roadIndices = new Uint32Array((rows - 1) * 6);

  // Rapier collision ribbon (27m wide smooth ground surface covering road + shoulders)
  const profileOffsets = [-13.5, -8.2, -5.2, 5.2, 8.2, 13.5];
  const profileYOffsets = [-0.55, -0.08, 0.0, 0.0, -0.08, -0.55];
  const cols = profileOffsets.length;
  const colVerts = new Float32Array(rows * cols * 3);
  const colIndices = new Uint32Array((rows - 1) * (cols - 1) * 6);

  // Laterite highway shoulders
  const shoulderHalfOuter = ROAD_WIDTH_METERS * 0.5 + SHOULDER_WIDTH_METERS;
  const shoulderVerts = new Float32Array(rows * 4 * 3);
  const shoulderIndices = new Uint32Array((rows - 1) * 12);

  // Broad surrounding paddy countryside terrain ribbon (width 320m)
  const terrainOffsets = [-160, -52, -13.2, 13.2, 52, 160];
  const terrainCols = terrainOffsets.length;
  const terrainVerts = new Float32Array(rows * terrainCols * 3);
  const terrainUvs = new Float32Array(rows * terrainCols * 2);
  const terrainIndices = new Uint32Array((rows - 1) * (terrainCols - 1) * 6);

  const halfRoad = ROAD_WIDTH_METERS * 0.5;

  for (let i = 0; i < rows; i++) {
    const d = startD + i * stepD;
    const z = -d;
    const cx = getRoadCenterX(d);
    const cy = getRoadElevation(d);
    const angle = getRoadTangentAngle(d);
    const nx = Math.cos(angle);
    const nz = Math.sin(angle);

    // Asphalt road vertices
    const rIdx = i * 6;
    roadVerts[rIdx] = cx - nx * halfRoad;
    roadVerts[rIdx + 1] = cy + 0.03;
    roadVerts[rIdx + 2] = z - nz * halfRoad;

    roadVerts[rIdx + 3] = cx + nx * halfRoad;
    roadVerts[rIdx + 4] = cy + 0.03;
    roadVerts[rIdx + 5] = z + nz * halfRoad;

    const vCoord = d / 14;
    const uvIdx = i * 4;
    roadUvs[uvIdx] = 0;
    roadUvs[uvIdx + 1] = vCoord;
    roadUvs[uvIdx + 2] = 1;
    roadUvs[uvIdx + 3] = vCoord;

    // Shoulder visual vertices
    const sIdx = i * 12;
    const sOffsets = [-shoulderHalfOuter, -halfRoad + 0.15, halfRoad - 0.15, shoulderHalfOuter];
    const sYs = [cy - 0.07, cy + 0.005, cy + 0.005, cy - 0.07];
    for (let k = 0; k < 4; k++) {
      shoulderVerts[sIdx + k * 3] = cx + nx * sOffsets[k];
      shoulderVerts[sIdx + k * 3 + 1] = sYs[k];
      shoulderVerts[sIdx + k * 3 + 2] = z + nz * sOffsets[k];
    }

    // Physics collider ribbon vertices
    for (let c = 0; c < cols; c++) {
      const idx = (i * cols + c) * 3;
      const off = profileOffsets[c];
      colVerts[idx] = cx + nx * off;
      colVerts[idx + 1] = cy + 0.03 + profileYOffsets[c];
      colVerts[idx + 2] = z + nz * off;
    }

    // Countryside terrain dips cleanly under Meghna River AND canal crossings
    const inWater = isWaterChannelAtDistance(d);
    for (let c = 0; c < terrainCols; c++) {
      const idx = (i * terrainCols + c) * 3;
      const off = terrainOffsets[c];
      let ty = inWater ? -2.25 : cy - 0.58;
      if (Math.abs(off) > 35 && !inWater) {
        ty += Math.sin(d * 0.02 + off * 0.05) * 0.32;
      }
      terrainVerts[idx] = cx + nx * off;
      terrainVerts[idx + 1] = ty;
      terrainVerts[idx + 2] = z + nz * off;

      const tUv = (i * terrainCols + c) * 2;
      terrainUvs[tUv] = (off + 160) / 320;
      terrainUvs[tUv + 1] = d / 2400;
    }

    if (i < rows - 1) {
      const baseR = i * 2;
      const triR = i * 6;
      roadIndices[triR] = baseR;
      roadIndices[triR + 1] = baseR + 1;
      roadIndices[triR + 2] = baseR + 2;
      roadIndices[triR + 3] = baseR + 1;
      roadIndices[triR + 4] = baseR + 3;
      roadIndices[triR + 5] = baseR + 2;

      const baseS = i * 4;
      const triS = i * 12;
      shoulderIndices[triS] = baseS;
      shoulderIndices[triS + 1] = baseS + 1;
      shoulderIndices[triS + 2] = baseS + 4;
      shoulderIndices[triS + 3] = baseS + 1;
      shoulderIndices[triS + 4] = baseS + 5;
      shoulderIndices[triS + 5] = baseS + 4;
      shoulderIndices[triS + 6] = baseS + 2;
      shoulderIndices[triS + 7] = baseS + 3;
      shoulderIndices[triS + 8] = baseS + 6;
      shoulderIndices[triS + 9] = baseS + 3;
      shoulderIndices[triS + 10] = baseS + 7;
      shoulderIndices[triS + 11] = baseS + 6;

      for (let c = 0; c < cols - 1; c++) {
        const a = i * cols + c;
        const b = a + 1;
        const e = (i + 1) * cols + c;
        const f = e + 1;
        const triC = (i * (cols - 1) + c) * 6;
        colIndices[triC] = a;
        colIndices[triC + 1] = b;
        colIndices[triC + 2] = e;
        colIndices[triC + 3] = b;
        colIndices[triC + 4] = f;
        colIndices[triC + 5] = e;
      }

      for (let c = 0; c < terrainCols - 1; c++) {
        const a = i * terrainCols + c;
        const b = a + 1;
        const e = (i + 1) * terrainCols + c;
        const f = e + 1;
        const triT = (i * (terrainCols - 1) + c) * 6;
        terrainIndices[triT] = a;
        terrainIndices[triT + 1] = b;
        terrainIndices[triT + 2] = e;
        terrainIndices[triT + 3] = b;
        terrainIndices[triT + 4] = f;
        terrainIndices[triT + 5] = e;
      }
    }
  }

  const roadGeo = trackGeo(new THREE.BufferGeometry());
  roadGeo.setAttribute('position', new THREE.BufferAttribute(roadVerts, 3));
  roadGeo.setAttribute('uv', new THREE.BufferAttribute(roadUvs, 2));
  roadGeo.setIndex(new THREE.BufferAttribute(roadIndices, 1));
  roadGeo.computeVertexNormals();

  const roadUniforms = {
    uWetness: { value: 0 },
    uTime: { value: 0 },
    uWetMask: { value: textures.roadWetnessMask },
  };

  const roadMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: textures.roadColor,
      bumpMap: textures.roadBump,
      bumpScale: 0.04,
      roughness: 0.86,
      metalness: 0.05,
      clearcoat: 0.0,
      clearcoatRoughness: 0.14,
      envMapIntensity: 0.85,
    }),
  );
  roadMat.customProgramCacheKey = () => 'bsb_wet_asphalt_v1';
  roadMat.onBeforeCompile = (shader) => {
    shader.uniforms.uWetness = roadUniforms.uWetness;
    shader.uniforms.uTime = roadUniforms.uTime;
    shader.uniforms.uWetMask = roadUniforms.uWetMask;

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uWetness;
        uniform float uTime;
        uniform sampler2D uWetMask;`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float bsbWetMask = texture2D(uWetMask, vMapUv).g;
        float bsbPuddle = smoothstep(0.72, 0.25, bsbWetMask) * uWetness;
        diffuseColor.rgb *= mix(1.0, 0.56 - 0.12 * bsbPuddle, uWetness);`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        float bsbRMask = texture2D(uWetMask, vMapUv).g;
        float bsbPuddleR = smoothstep(0.76, 0.22, bsbRMask);
        float bsbRipple = sin(vMapUv.x * 160.0 + uTime * 9.0) * cos(vMapUv.y * 160.0 - uTime * 7.0) * 0.035;
        float bsbWetTarget = clamp(mix(0.38, 0.07, bsbPuddleR) + bsbRipple * bsbPuddleR, 0.06, 0.86);
        roughnessFactor = mix(roughnessFactor, bsbWetTarget, uWetness);`,
      );
  };
  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.receiveShadow = true;
  group.add(roadMesh);

  const shoulderGeo = trackGeo(new THREE.BufferGeometry());
  shoulderGeo.setAttribute('position', new THREE.BufferAttribute(shoulderVerts, 3));
  shoulderGeo.setIndex(new THREE.BufferAttribute(shoulderIndices, 1));
  shoulderGeo.computeVertexNormals();
  const shoulderMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x9b6e4c,
      roughness: 0.94,
      metalness: 0.0,
    }),
  );
  const shoulderMesh = new THREE.Mesh(shoulderGeo, shoulderMat);
  shoulderMesh.receiveShadow = true;
  group.add(shoulderMesh);

  const terrainGeo = trackGeo(new THREE.BufferGeometry());
  terrainGeo.setAttribute('position', new THREE.BufferAttribute(terrainVerts, 3));
  terrainGeo.setAttribute('uv', new THREE.BufferAttribute(terrainUvs, 2));
  terrainGeo.setIndex(new THREE.BufferAttribute(terrainIndices, 1));
  terrainGeo.computeVertexNormals();
  const terrainMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.grassColor,
      roughness: 0.95,
      metalness: 0.0,
    }),
  );
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);

  // Urban Concrete Sidewalks & Red/White Painted Curbs along Urban & Market Zones
  const curbTransforms: Array<{
    d: number;
    side: -1 | 1;
    x: number;
    y: number;
    z: number;
    rotY: number;
    isRed: boolean;
  }> = [];
  for (let d = -168; d <= HIGHWAY_LENGTH_METERS + 40; d += 6) {
    const zone = getZoneAtDistance(d);
    if (!zone.hasUrbanCurbs) continue;

    const cx = getRoadCenterX(d);
    const cy = getRoadElevation(d);
    const angle = getRoadTangentAngle(d);
    const isRed = Math.floor(d / 6) % 2 === 0;

    for (const side of [-1, 1] as const) {
      curbTransforms.push({
        d,
        side,
        x: cx + Math.cos(angle) * side * (halfRoad + 1.5),
        y: cy,
        z: -d + Math.sin(angle) * side * (halfRoad + 1.5),
        rotY: -angle,
        isRed,
      });
    }
  }

  let sidewalkMat: THREE.MeshStandardMaterial | null = null;
  if (curbTransforms.length > 0) {
    const sidewalkGeo = trackGeo(new THREE.BoxGeometry(2.6, 0.14, 6.08));
    sidewalkGeo.translate(0, 0.07, 0);
    const curbBlockGeo = trackGeo(new THREE.BoxGeometry(0.28, 0.2, 6.04));
    curbBlockGeo.translate(0, 0.1, 0);

    sidewalkMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0xbcb7aa, roughness: 0.88, metalness: 0.04 }),
    );
    const curbMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.65, metalness: 0.06 }),
    );

    const sidewalkInst = new THREE.InstancedMesh(sidewalkGeo, sidewalkMat, curbTransforms.length);
    const curbInst = new THREE.InstancedMesh(curbBlockGeo, curbMat, curbTransforms.length);
    sidewalkInst.receiveShadow = true;
    curbInst.receiveShadow = true;

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    curbTransforms.forEach((c, idx) => {
      dummy.position.set(c.x, c.y, c.z);
      dummy.rotation.set(0, c.rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      sidewalkInst.setMatrixAt(idx, dummy.matrix);

      // Place painted curb stone right along inner sidewalk edge (±(halfRoad + 0.25))
      const angle = getRoadTangentAngle(c.d);
      const cx = getRoadCenterX(c.d);
      const curbX = cx + Math.cos(angle) * c.side * (halfRoad + 0.25);
      const curbZ = -c.d + Math.sin(angle) * c.side * (halfRoad + 0.25);
      dummy.position.set(curbX, c.y, curbZ);
      dummy.updateMatrix();
      curbInst.setMatrixAt(idx, dummy.matrix);

      color.setHex(c.isRed ? 0xc82333 : 0xf2efe6);
      curbInst.setColorAt(idx, color);
    });
    sidewalkInst.instanceMatrix.needsUpdate = true;
    curbInst.instanceMatrix.needsUpdate = true;
    if (curbInst.instanceColor) curbInst.instanceColor.needsUpdate = true;
    sidewalkInst.computeBoundingSphere();
    curbInst.computeBoundingSphere();
    group.add(sidewalkInst, curbInst);
  }

  // Zebra Crosswalk Markings in Urban / Market Zones
  const crosswalkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.crosswalkDecal,
      transparent: true,
      roughness: 0.8,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
  );
  const crosswalkGeo = trackGeo(new THREE.PlaneGeometry(ROAD_WIDTH_METERS - 0.6, 3.2));
  crosswalkGeo.rotateX(-Math.PI / 2);

  for (const zone of ROAD_ZONES) {
    if (zone.hasCrosswalk === undefined) continue;
    const d = zone.hasCrosswalk;
    const cx = getRoadCenterX(d);
    const cy = getRoadElevation(d);
    const angle = getRoadTangentAngle(d);
    const cw = new THREE.Mesh(crosswalkGeo, crosswalkMat);
    cw.position.set(cx, cy + 0.048, -d);
    cw.rotation.y = -angle;
    cw.receiveShadow = true;
    group.add(cw);
  }

  const updateWetness = (wetnessRatio: number, simTimeSeconds: number) => {
    roadUniforms.uWetness.value = wetnessRatio;
    roadUniforms.uTime.value = simTimeSeconds;
    roadMat.clearcoat = wetnessRatio * 0.92;
    roadMat.clearcoatRoughness = 0.08 + (1 - wetnessRatio) * 0.28;
    roadMat.envMapIntensity = 0.82 + wetnessRatio * 0.95;

    if (sidewalkMat) {
      sidewalkMat.roughness = 0.88 - wetnessRatio * 0.56;
      const shade = Math.round(188 - wetnessRatio * 48);
      sidewalkMat.color.setRGB(shade / 255, (shade - 4) / 255, (shade - 12) / 255);
    }
  };

  return {
    roadCollider: {
      vertices: colVerts,
      indices: colIndices,
    },
    updateWetness,
  };
}
