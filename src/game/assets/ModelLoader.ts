import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import type { BusSystemsVisualState } from '../vehicles/IntercityBusModel';

export const BUS_GLTF_NODE_CONVENTIONS = [
  'Wheel_FL / Wheel_FR / Wheel_RL / Wheel_RR',
  'SteeringWheel',
  'Door_Front / Door_Rear',
  'Wiper_L / Wiper_R',
  'Headlight_L / Headlight_R',
  'BrakeLight_L / BrakeLight_R / BrakeLight_Center',
  'Indicator_L* / Indicator_R*',
  'ReverseLight_L / ReverseLight_R',
  'CockpitCamera',
] as const;

export interface CustomBusRigBindings {
  wheels: Array<THREE.Object3D | null>; // [FL, FR, RL, RR]
  hasAllWheels: boolean;
  steeringWheel: THREE.Object3D | null;
  steeringWheelBaseRotZ: number;
  doorFront: THREE.Object3D | null;
  doorFrontBaseRotY: number;
  doorRear: THREE.Object3D | null;
  doorRearBaseRotY: number;
  wiperLeft: THREE.Object3D | null;
  wiperLeftBaseRotZ: number;
  wiperRight: THREE.Object3D | null;
  wiperRightBaseRotZ: number;
  cockpitCamera: THREE.Object3D | null;
  headlightMaterials: THREE.MeshStandardMaterial[];
  brakeLightMaterials: THREE.MeshStandardMaterial[];
  leftIndicatorMaterials: THREE.MeshStandardMaterial[];
  rightIndicatorMaterials: THREE.MeshStandardMaterial[];
  reverseLightMaterials: THREE.MeshStandardMaterial[];
  boundCount: number;
}

export interface LoadedGlbBus {
  root: THREE.Group;
  fileName: string;
  bindings: CustomBusRigBindings;
}

function collectStandardMaterials(node: THREE.Object3D): THREE.MeshStandardMaterial[] {
  const found: THREE.MeshStandardMaterial[] = [];
  node.traverse((child) => {
    if (!(child as THREE.Mesh).isMesh) return;
    const mesh = child as THREE.Mesh;
    if (Array.isArray(mesh.material)) {
      mesh.material = mesh.material.map((m) => {
        const cloned = m.clone();
        if (cloned instanceof THREE.MeshStandardMaterial) found.push(cloned);
        return cloned;
      });
    } else if (mesh.material instanceof THREE.MeshStandardMaterial) {
      const cloned = mesh.material.clone();
      mesh.material = cloned;
      found.push(cloned);
    }
  });
  return found;
}

/**
 * Modular GLB/GLTF asset loader & exporter for Bus Simulator Bangladesh.
 * - Imports custom `.glb`/`.gltf` bus models, normalizes orientation/scale/grounding
 *   to match the 11.4m Rapier intercity chassis, and binds standardized animated/light nodes.
 * - Exports the procedural Bangladeshi Intercity Coach via `GLTFExporter` into a
 *   clean `.glb` file ready for Blender/Three.js editing and re-import.
 */
export class ModelLoader {
  private readonly gltfLoader: GLTFLoader;
  private readonly gltfExporter: GLTFExporter;
  private readonly cache = new Map<string, THREE.Group>();

  constructor() {
    this.gltfLoader = new GLTFLoader();
    this.gltfExporter = new GLTFExporter();
  }

  public async loadBusFromFile(file: File): Promise<LoadedGlbBus> {
    const buffer = await file.arrayBuffer();
    const gltf = await new Promise<GLTF>((resolve, reject) => {
      this.gltfLoader.parse(buffer, '', resolve, reject);
    });

    const normalized = this.normalizeBusModel(gltf.scene);
    const bindings = this.detectRigBindings(normalized);
    return {
      root: normalized,
      fileName: file.name,
      bindings,
    };
  }

  public async loadGlbFromUrl(url: string): Promise<THREE.Group> {
    const cached = this.cache.get(url);
    if (cached) {
      return cached.clone(true);
    }

    const gltf = await new Promise<GLTF>((resolve, reject) => {
      this.gltfLoader.load(url, resolve, undefined, reject);
    });

    const model = gltf.scene;
    model.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
      }
    });

    this.cache.set(url, model);
    return model.clone(true);
  }

  public async exportBusToGlb(
    busRoot: THREE.Object3D,
    fileName = 'bangla_express_coach.glb',
  ): Promise<void> {
    // Build clean upright export scene excluding runtime-only ground pools & custom anchor
    const exportScene = new THREE.Group();
    exportScene.name = 'BanglaExpressCoachExport';

    busRoot.children.forEach((child) => {
      if (child.name === 'CustomGlbBusAnchor') return;
      const cloned = child.clone(true);
      const beamPools = cloned.getObjectByName('HeadlightGroundPools');
      if (beamPools && beamPools.parent) {
        beamPools.parent.remove(beamPools);
      }
      exportScene.add(cloned);
    });

    // Ground the exported coach cleanly at y = 0 for Blender / standard GLB viewers
    exportScene.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(exportScene);
    exportScene.position.y -= box.min.y;
    exportScene.updateMatrixWorld(true);

    const glbBuffer = await new Promise<ArrayBuffer>((resolve, reject) => {
      this.gltfExporter.parse(
        exportScene,
        (result) => {
          if (result instanceof ArrayBuffer) {
            resolve(result);
          } else {
            reject(new Error('Expected binary GLB ArrayBuffer output.'));
          }
        },
        (error) => reject(error),
        { binary: true },
      );
    });

    const blob = new Blob([glbBuffer], { type: 'model/gltf-binary' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  public applySystemsToBindings(
    bindings: CustomBusRigBindings | null,
    state: BusSystemsVisualState,
  ): void {
    if (!bindings) return;

    if (bindings.steeringWheel) {
      bindings.steeringWheel.rotation.z = bindings.steeringWheelBaseRotZ + state.steeringWheelRad;
    }

    const swingAngle = state.doorProgress * 1.28;
    if (bindings.doorFront) {
      bindings.doorFront.rotation.y = bindings.doorFrontBaseRotY - swingAngle;
    }
    if (bindings.doorRear) {
      bindings.doorRear.rotation.y = bindings.doorRearBaseRotY - swingAngle;
    }

    if (bindings.wiperLeft) {
      bindings.wiperLeft.rotation.z = bindings.wiperLeftBaseRotZ + state.wiperAngleRad;
    }
    if (bindings.wiperRight) {
      bindings.wiperRight.rotation.z = bindings.wiperRightBaseRotZ + state.wiperAngleRad;
    }

    bindings.headlightMaterials.forEach((m) => {
      m.emissiveIntensity = state.headlightsOn ? 2.4 : 0.15;
    });
    bindings.leftIndicatorMaterials.forEach((m) => {
      m.emissiveIntensity = state.leftBlinkOn ? 3.1 : 0.12;
    });
    bindings.rightIndicatorMaterials.forEach((m) => {
      m.emissiveIntensity = state.rightBlinkOn ? 3.1 : 0.12;
    });
    bindings.brakeLightMaterials.forEach((m) => {
      m.emissiveIntensity = state.braking ? 3.0 : state.headlightsOn ? 0.65 : 0.25;
    });
    bindings.reverseLightMaterials.forEach((m) => {
      m.emissiveIntensity = state.reversing ? 2.6 : 0.05;
    });
  }

  private detectRigBindings(root: THREE.Group): CustomBusRigBindings {
    const wheels: Array<THREE.Object3D | null> = [null, null, null, null];
    let steeringWheel: THREE.Object3D | null = null;
    let doorFront: THREE.Object3D | null = null;
    let doorRear: THREE.Object3D | null = null;
    let wiperLeft: THREE.Object3D | null = null;
    let wiperRight: THREE.Object3D | null = null;
    let cockpitCamera: THREE.Object3D | null = null;

    const headlightMaterials: THREE.MeshStandardMaterial[] = [];
    const brakeLightMaterials: THREE.MeshStandardMaterial[] = [];
    const leftIndicatorMaterials: THREE.MeshStandardMaterial[] = [];
    const rightIndicatorMaterials: THREE.MeshStandardMaterial[] = [];
    const reverseLightMaterials: THREE.MeshStandardMaterial[] = [];

    let boundCount = 0;

    root.traverse((obj) => {
      const name = obj.name.toLowerCase();
      if (!name) return;

      if (name === 'wheel_fl' || name.includes('wheel_front_l')) {
        wheels[0] = obj;
        boundCount++;
      } else if (name === 'wheel_fr' || name.includes('wheel_front_r')) {
        wheels[1] = obj;
        boundCount++;
      } else if (name === 'wheel_rl' || name.includes('wheel_rear_l')) {
        wheels[2] = obj;
        boundCount++;
      } else if (name === 'wheel_rr' || name.includes('wheel_rear_r')) {
        wheels[3] = obj;
        boundCount++;
      } else if (name === 'steeringwheel' || name.includes('steering_wheel')) {
        steeringWheel = obj;
        boundCount++;
      } else if (name === 'door_front' || name.includes('front_door')) {
        doorFront = obj;
        boundCount++;
      } else if (name === 'door_rear' || name.includes('rear_door')) {
        doorRear = obj;
        boundCount++;
      } else if (name === 'wiper_l' || name.includes('wiper_left')) {
        wiperLeft = obj;
        boundCount++;
      } else if (name === 'wiper_r' || name.includes('wiper_right')) {
        wiperRight = obj;
        boundCount++;
      } else if (name === 'cockpitcamera' || name.includes('cockpit_camera')) {
        cockpitCamera = obj;
        boundCount++;
      } else if (name.startsWith('headlight')) {
        headlightMaterials.push(...collectStandardMaterials(obj));
        boundCount++;
      } else if (name.startsWith('brakelight') || name.startsWith('brake_light')) {
        brakeLightMaterials.push(...collectStandardMaterials(obj));
        boundCount++;
      } else if (name.startsWith('indicator_l') || name.includes('blinker_l')) {
        leftIndicatorMaterials.push(...collectStandardMaterials(obj));
        boundCount++;
      } else if (name.startsWith('indicator_r') || name.includes('blinker_r')) {
        rightIndicatorMaterials.push(...collectStandardMaterials(obj));
        boundCount++;
      } else if (name.startsWith('reverselight') || name.startsWith('reverse_light')) {
        reverseLightMaterials.push(...collectStandardMaterials(obj));
        boundCount++;
      }
    });

    const hasAllWheels = wheels.every((w) => w !== null);

    return {
      wheels,
      hasAllWheels,
      steeringWheel,
      steeringWheelBaseRotZ: steeringWheel ? (steeringWheel as THREE.Object3D).rotation.z : 0,
      doorFront,
      doorFrontBaseRotY: doorFront ? (doorFront as THREE.Object3D).rotation.y : 0,
      doorRear,
      doorRearBaseRotY: doorRear ? (doorRear as THREE.Object3D).rotation.y : 0,
      wiperLeft,
      wiperLeftBaseRotZ: wiperLeft ? (wiperLeft as THREE.Object3D).rotation.z : 0,
      wiperRight,
      wiperRightBaseRotZ: wiperRight ? (wiperRight as THREE.Object3D).rotation.z : 0,
      cockpitCamera,
      headlightMaterials,
      brakeLightMaterials,
      leftIndicatorMaterials,
      rightIndicatorMaterials,
      reverseLightMaterials,
      boundCount,
    };
  }

  private normalizeBusModel(sceneRoot: THREE.Object3D): THREE.Group {
    const wrapper = new THREE.Group();
    wrapper.name = 'CustomGlbBusWrapper';

    sceneRoot.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
      }
    });

    // Compute raw bounds
    const rawBox = new THREE.Box3().setFromObject(sceneRoot);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    rawBox.getSize(size);
    rawBox.getCenter(center);

    // If model is oriented along X instead of Z, rotate 90 deg so length runs along Z
    if (size.x > size.z * 1.35) {
      sceneRoot.rotation.y = Math.PI / 2;
      sceneRoot.updateMatrixWorld(true);
      rawBox.setFromObject(sceneRoot);
      rawBox.getSize(size);
      rawBox.getCenter(center);
    }

    // Scale to match ~11.4m intercity coach length
    const targetLength = 11.4;
    const longestAxis = Math.max(size.z, 0.01);
    const scale = targetLength / longestAxis;
    sceneRoot.scale.multiplyScalar(scale);
    sceneRoot.updateMatrixWorld(true);

    // Recompute bounds and ground bottom-center at wrapper y = 0
    const scaledBox = new THREE.Box3().setFromObject(sceneRoot);
    const scaledCenter = new THREE.Vector3();
    scaledBox.getCenter(scaledCenter);

    sceneRoot.position.x -= scaledCenter.x;
    sceneRoot.position.z -= scaledCenter.z;
    sceneRoot.position.y -= scaledBox.min.y;

    wrapper.add(sceneRoot);
    return wrapper;
  }

  public dispose(): void {
    this.cache.clear();
  }
}
