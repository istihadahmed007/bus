import * as THREE from 'three';
import type { ComputedAtmosphere } from '../atmosphere/atmosphereMath';
import type { ProceduralTextureSet } from '../textures/proceduralTextures';

interface CloudEntry {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  driftSpeed: number;
  shade: number;
}

const CLOUD_COUNT = 26;
const CLOUD_SPAN_X = 960;
const CLOUD_SPAN_Z = 960;

const RAIN_COUNT = 820;
const RAIN_BOX_W = 54;
const RAIN_BOX_H = 26;
const RAIN_BOX_D = 58;

const STAR_COUNT = 260;

const _dummy = new THREE.Object3D();
const _cloudColor = new THREE.Color();
const _baseCloudTint = new THREE.Color();
const _camForward = new THREE.Vector3();
const _sprayLocal = new THREE.Vector3();
const _moonDir = new THREE.Vector3();

export interface SkyWeatherSystem {
  group: THREE.Group;
  sprayGroup: THREE.Group;
  update: (
    dt: number,
    camera: THREE.Camera,
    busPos: THREE.Vector3,
    busQuat: THREE.Quaternion,
    busSpeedKmh: number,
    atmos: ComputedAtmosphere,
    isCockpitView: boolean,
  ) => void;
  dispose: () => void;
}

function seededRand(seedStart: number): () => number {
  let seed = seedStart;
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

export function createSkyWeatherSystem(textures: ProceduralTextureSet): SkyWeatherSystem {
  const group = new THREE.Group();
  group.name = 'SkyWeatherSystem';

  const rand = seededRand(90210);

  // 1. Drifting Volumetric-Style Layered Cloud Dome (zero allocations per frame)
  const cloudGeo = new THREE.PlaneGeometry(1, 1);
  const cloudMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    map: textures.cloudSprite,
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
    fog: true,
    side: THREE.DoubleSide,
  });

  const cloudInst = new THREE.InstancedMesh(cloudGeo, cloudMat, CLOUD_COUNT);
  cloudInst.frustumCulled = false;
  cloudInst.renderOrder = -7;

  const clouds: CloudEntry[] = [];
  for (let i = 0; i < CLOUD_COUNT; i++) {
    const scale = 52 + rand() * 68;
    clouds.push({
      x: (rand() - 0.5) * CLOUD_SPAN_X,
      y: 66 + rand() * 54,
      z: (rand() - 0.5) * CLOUD_SPAN_Z,
      w: scale * (1.45 + rand() * 0.55),
      h: scale * (0.44 + rand() * 0.2),
      driftSpeed: 3.4 + rand() * 4.5,
      shade: 0.88 + rand() * 0.12,
    });
  }
  group.add(cloudInst);

  // 1b. Night Sky Stars + Glowing Moon Disc
  const starPositions = new Float32Array(STAR_COUNT * 3);
  for (let i = 0; i < STAR_COUNT; i++) {
    const theta = rand() * Math.PI * 2;
    const phi = 0.08 + rand() * (Math.PI * 0.42);
    const r = 420;
    starPositions[i * 3] = Math.cos(theta) * Math.cos(phi) * r;
    starPositions[i * 3 + 1] = Math.sin(phi) * r;
    starPositions[i * 3 + 2] = Math.sin(theta) * Math.cos(phi) * r;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  const starMat = new THREE.PointsMaterial({
    color: 0xe2ecff,
    size: 2.6,
    sizeAttenuation: false,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    fog: false,
  });
  const starPoints = new THREE.Points(starGeo, starMat);
  starPoints.frustumCulled = false;
  starPoints.renderOrder = -9;
  starPoints.visible = false;
  group.add(starPoints);

  const moonGroup = new THREE.Group();
  const moonDiscGeo = new THREE.CircleGeometry(7.5, 24);
  const moonDiscMat = new THREE.MeshBasicMaterial({
    color: 0xf4f7ff,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    fog: false,
  });
  const moonDisc = new THREE.Mesh(moonDiscGeo, moonDiscMat);
  const moonHaloGeo = new THREE.PlaneGeometry(42, 42);
  const moonHaloMat = new THREE.MeshBasicMaterial({
    color: 0xa5c4ff,
    map: textures.cloudSprite,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
  const moonHalo = new THREE.Mesh(moonHaloGeo, moonHaloMat);
  moonHalo.position.z = -0.5;
  moonGroup.add(moonHalo);
  moonGroup.add(moonDisc);
  moonGroup.renderOrder = -8;
  moonGroup.visible = false;
  group.add(moonGroup);

  // 2. GPU-Friendly Rain Streak LineSegments wrapped around active camera
  const rainOffsets = new Float32Array(RAIN_COUNT * 3);
  const rainSpeeds = new Float32Array(RAIN_COUNT);
  const rainLengths = new Float32Array(RAIN_COUNT);
  const rainPositions = new Float32Array(RAIN_COUNT * 2 * 3);

  for (let i = 0; i < RAIN_COUNT; i++) {
    rainOffsets[i * 3] = (rand() - 0.5) * RAIN_BOX_W;
    rainOffsets[i * 3 + 1] = rand() * RAIN_BOX_H;
    rainOffsets[i * 3 + 2] = (rand() - 0.5) * RAIN_BOX_D;
    rainSpeeds[i] = 24 + rand() * 11;
    rainLengths[i] = 0.65 + rand() * 0.65;
  }

  const rainGeo = new THREE.BufferGeometry();
  const rainAttr = new THREE.BufferAttribute(rainPositions, 3);
  rainAttr.setUsage(THREE.DynamicDrawUsage);
  rainGeo.setAttribute('position', rainAttr);

  const rainMat = new THREE.LineBasicMaterial({
    color: 0xdbeafe,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });
  const rainLines = new THREE.LineSegments(rainGeo, rainMat);
  rainLines.frustumCulled = false;
  rainLines.visible = false;
  group.add(rainLines);

  // 3. Rear Tire Wet Asphalt Spray Mist (left & right wake clouds attached in world space)
  const sprayGroup = new THREE.Group();
  sprayGroup.name = 'WetTireSpray';
  const sprayGeo = new THREE.PlaneGeometry(2.6, 1.5);
  const sprayMat = new THREE.MeshBasicMaterial({
    color: 0xd9e4ec,
    map: textures.cloudSprite,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const sprayMeshes: THREE.Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const m = new THREE.Mesh(sprayGeo, sprayMat);
    m.visible = false;
    sprayGroup.add(m);
    sprayMeshes.push(m);
  }
  group.add(sprayGroup);

  const update = (
    dt: number,
    camera: THREE.Camera,
    busPos: THREE.Vector3,
    busQuat: THREE.Quaternion,
    busSpeedKmh: number,
    atmos: ComputedAtmosphere,
    isCockpitView: boolean,
  ) => {
    // Cloud drift & billboard alignment toward camera horizon
    camera.getWorldDirection(_camForward);
    const camYaw = Math.atan2(_camForward.x, _camForward.z) + Math.PI;

    _baseCloudTint.setHex(atmos.cloudColorHex);
    cloudMat.opacity = atmos.cloudOpacity;

    const halfX = CLOUD_SPAN_X * 0.5;
    const halfZ = CLOUD_SPAN_Z * 0.5;
    const camX = camera.position.x;
    const camZ = camera.position.z;

    for (let i = 0; i < CLOUD_COUNT; i++) {
      const c = clouds[i];
      c.x += dt * c.driftSpeed * (0.65 + atmos.windStrength * 1.4);

      // Wrap relative to camera so clouds stay surrounding the horizon across the whole highway
      let relX = ((c.x - camX + halfX) % CLOUD_SPAN_X + CLOUD_SPAN_X) % CLOUD_SPAN_X - halfX;
      let relZ = ((c.z - camZ + halfZ) % CLOUD_SPAN_Z + CLOUD_SPAN_Z) % CLOUD_SPAN_Z - halfZ;
      // Keep clouds outside inner 135m radius so camera never clips through sky sprite cards
      if (relX * relX + relZ * relZ < 135 * 135) {
        relZ -= 260;
      }

      _dummy.position.set(camX + relX, c.y, camZ + relZ);
      _dummy.rotation.set(-0.08, camYaw, 0);
      _dummy.scale.set(c.w, c.h, 1);
      _dummy.updateMatrix();
      cloudInst.setMatrixAt(i, _dummy.matrix);

      _cloudColor.copy(_baseCloudTint).multiplyScalar(c.shade);
      cloudInst.setColorAt(i, _cloudColor);
    }
    cloudInst.instanceMatrix.needsUpdate = true;
    if (cloudInst.instanceColor) cloudInst.instanceColor.needsUpdate = true;

    // Night starfield & moon update
    const nightVis = THREE.MathUtils.clamp((atmos.nightFactor - 0.35) / 0.55, 0, 1);
    const clearSky = 1 - atmos.rainIntensity * 0.85;
    const starAlpha = nightVis * clearSky;
    starPoints.visible = starAlpha > 0.02;
    if (starPoints.visible) {
      starPoints.position.set(camX, 0, camZ);
      starMat.opacity = starAlpha * 0.85;
    }
    moonGroup.visible = starAlpha > 0.02;
    if (moonGroup.visible) {
      const moonElev = THREE.MathUtils.degToRad(Math.max(16, atmos.shadowCasterElevationDeg * 0.72));
      const moonAz = THREE.MathUtils.degToRad(192);
      _moonDir.set(
        Math.cos(moonElev) * Math.sin(moonAz),
        Math.sin(moonElev),
        Math.cos(moonElev) * Math.cos(moonAz),
      );
      moonGroup.position.set(camX, 0, camZ).addScaledVector(_moonDir, 400);
      moonGroup.lookAt(camera.position);
      moonDiscMat.opacity = starAlpha * 0.92;
      moonHaloMat.opacity = starAlpha * 0.32;
    }

    // Rain particle volume update
    const rainActive = atmos.rainIntensity > 0.02;
    rainLines.visible = rainActive;
    if (rainActive) {
      const windX = atmos.windStrength * 3.8;
      const windZ = atmos.windStrength * 2.1;
      const cx = camera.position.x;
      const cy = Math.max(2, camera.position.y - 6);
      const cz = camera.position.z;
      const halfBW = RAIN_BOX_W * 0.5;
      const halfBD = RAIN_BOX_D * 0.5;

      // Active streak count scales cleanly between light rain & monsoon downpour
      const activeCount = Math.floor(RAIN_COUNT * (0.45 + atmos.rainIntensity * 0.55));
      rainGeo.setDrawRange(0, activeCount * 2);
      rainMat.opacity = 0.28 + atmos.rainIntensity * 0.26;
      rainMat.color.setHex(atmos.nightFactor > 0.5 ? 0xa5b4fc : 0xe0f2fe);

      for (let i = 0; i < activeCount; i++) {
        const idx3 = i * 3;
        rainOffsets[idx3] += windX * dt;
        rainOffsets[idx3 + 1] -= rainSpeeds[i] * dt;
        rainOffsets[idx3 + 2] += windZ * dt;

        // Wrap inside camera-local rain box
        if (rainOffsets[idx3 + 1] < 0) {
          rainOffsets[idx3 + 1] += RAIN_BOX_H;
        }
        if (rainOffsets[idx3] > halfBW) rainOffsets[idx3] -= RAIN_BOX_W;
        else if (rainOffsets[idx3] < -halfBW) rainOffsets[idx3] += RAIN_BOX_W;

        if (rainOffsets[idx3 + 2] > halfBD) rainOffsets[idx3 + 2] -= RAIN_BOX_D;
        else if (rainOffsets[idx3 + 2] < -halfBD) rainOffsets[idx3 + 2] += RAIN_BOX_D;

        const wx = cx + rainOffsets[idx3];
        const wy = cy + rainOffsets[idx3 + 1];
        const wz = cz + rainOffsets[idx3 + 2];

        // Keep rain outside interior of driver's cockpit camera
        if (isCockpitView && Math.abs(wx - cx) < 1.35 && Math.abs(wz - cz) < 2.2) {
          const pIdx = i * 6;
          rainPositions[pIdx] = wx + 5;
          rainPositions[pIdx + 1] = wy;
          rainPositions[pIdx + 2] = wz - 4;
          rainPositions[pIdx + 3] = wx + 5;
          rainPositions[pIdx + 4] = wy - rainLengths[i];
          rainPositions[pIdx + 5] = wz - 4;
          continue;
        }

        const len = rainLengths[i] * (0.8 + atmos.rainIntensity * 0.45);
        const tiltX = windX * 0.04;
        const tiltZ = windZ * 0.04;

        const pIdx = i * 6;
        rainPositions[pIdx] = wx;
        rainPositions[pIdx + 1] = wy;
        rainPositions[pIdx + 2] = wz;
        rainPositions[pIdx + 3] = wx + tiltX;
        rainPositions[pIdx + 4] = wy - len;
        rainPositions[pIdx + 5] = wz + tiltZ;
      }
      rainAttr.needsUpdate = true;
    }

    // Wet tire spray wake behind rear coach wheels
    const speedFactor = THREE.MathUtils.clamp((busSpeedKmh - 18) / 52, 0, 1);
    const sprayOpacity = atmos.wetnessRatio * speedFactor * 0.32;
    const showSpray = sprayOpacity > 0.025 && !isCockpitView;
    sprayMat.opacity = sprayOpacity;
    sprayMat.color.setHex(atmos.nightFactor > 0.5 ? 0x64748b : 0xe2e8f0);

    for (let i = 0; i < sprayMeshes.length; i++) {
      const m = sprayMeshes[i];
      m.visible = showSpray;
      if (!showSpray) continue;

      const side = i % 2 === 0 ? -1.16 : 1.16;
      const tier = i < 2 ? 0 : 1;
      _sprayLocal.set(side, -0.82 + tier * 0.25, 4.35 + tier * 1.85);
      _sprayLocal.applyQuaternion(busQuat);
      m.position.copy(busPos).add(_sprayLocal);
      m.rotation.set(0, camYaw, 0);
      const s = (0.85 + speedFactor * 0.75) * (1 + tier * 0.45);
      m.scale.set(s, s * 0.78, 1);
    }
  };

  const dispose = () => {
    cloudGeo.dispose();
    cloudMat.dispose();
    starGeo.dispose();
    starMat.dispose();
    moonDiscGeo.dispose();
    moonDiscMat.dispose();
    moonHaloGeo.dispose();
    moonHaloMat.dispose();
    rainGeo.dispose();
    rainMat.dispose();
    sprayGeo.dispose();
    sprayMat.dispose();
  };

  return {
    group,
    sprayGroup,
    update,
    dispose,
  };
}
