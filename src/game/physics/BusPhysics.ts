import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { BUS_DIMENSIONS } from '../vehicles/IntercityBusModel';
import type { BusInputState, Gear } from '../types';
import {
  computeDrivetrain,
  computeSteeringAngle,
  getRoadCenterX,
  getRoadElevation,
  getRoadTangentAngle,
  HIGHWAY_LENGTH_METERS,
  msToKmh,
} from '../vehicleMath';
import type { RoadColliderData, StaticBoxObstacle } from '../world/BangladeshWorld';
import type { TrafficSystem } from '../world/TrafficSystem';
import { LEFT_LANE_OFFSET_X } from '../world/worldZones';

export interface WheelPhysicsState {
  connectionLocalX: number;
  connectionLocalY: number;
  connectionLocalZ: number;
  suspensionLength: number;
  steeringAngle: number;
  spinRotation: number;
  inContact: boolean;
}

export interface BusDrivetrainConfig {
  powerMultiplier: number;
  brakeMultiplier: number;
  fuelEmpty: boolean;
  conditionRatio: number;
}

export interface BusPhysicsTelemetry {
  position: THREE.Vector3;
  quaternion: THREE.Quaternion;
  forwardSpeedMs: number;
  speedKmh: number;
  gear: Gear;
  rpmRatio: number;
  braking: boolean;
  reversing: boolean;
  handbrake: boolean;
  bumpImpulse: number;
  crashImpulse: number;
  wheels: WheelPhysicsState[];
}

const WHEEL_CONNECTION_Y = -0.32;
const SUSPENSION_REST_LENGTH = 0.56;
const MAX_SUSPENSION_TRAVEL = 0.34;
const WHEEL_POSITIONS: Array<[number, number, number]> = [
  [-BUS_DIMENSIONS.trackHalfX, WHEEL_CONNECTION_Y, BUS_DIMENSIONS.wheelbaseFrontZ], // 0: Front Left
  [BUS_DIMENSIONS.trackHalfX, WHEEL_CONNECTION_Y, BUS_DIMENSIONS.wheelbaseFrontZ], // 1: Front Right
  [-BUS_DIMENSIONS.trackHalfX, WHEEL_CONNECTION_Y, BUS_DIMENSIONS.wheelbaseRearZ], // 2: Rear Left
  [BUS_DIMENSIONS.trackHalfX, WHEEL_CONNECTION_Y, BUS_DIMENSIONS.wheelbaseRearZ], // 3: Rear Right
];

const _quat = new THREE.Quaternion();
const _forward = new THREE.Vector3();
const _vel = new THREE.Vector3();
const _trafficPos = new THREE.Vector3();
const _trafficQuat = new THREE.Quaternion();

/**
 * Rapier 3D DynamicRayCastVehicleController physics simulation for the Bangladeshi intercity bus.
 * Simulates real chassis mass, 4-wheel raycast suspension, tire grip, braking, reverse, and steering.
 */
export class BusPhysics {
  private world!: RAPIER.World;
  private chassisBody!: RAPIER.RigidBody;
  private vehicleController!: RAPIER.DynamicRayCastVehicleController;
  private trafficBodies = new Map<string, RAPIER.RigidBody>();

  private currentGear: Gear = 'N';
  private smoothedSteer = 0;
  private wheelSpinAngles = [0, 0, 0, 0];
  private prevSuspensionLengths = [
    SUSPENSION_REST_LENGTH,
    SUSPENSION_REST_LENGTH,
    SUSPENSION_REST_LENGTH,
    SUSPENSION_REST_LENGTH,
  ];
  private initialized = false;

  public readonly telemetry: BusPhysicsTelemetry = {
    position: new THREE.Vector3(LEFT_LANE_OFFSET_X, 1.35, 0),
    quaternion: new THREE.Quaternion(),
    forwardSpeedMs: 0,
    speedKmh: 0,
    gear: 'N',
    rpmRatio: 0.18,
    braking: false,
    reversing: false,
    handbrake: false,
    bumpImpulse: 0,
    crashImpulse: 0,
    wheels: WHEEL_POSITIONS.map(([x, y, z]) => ({
      connectionLocalX: x,
      connectionLocalY: y,
      connectionLocalZ: z,
      suspensionLength: SUSPENSION_REST_LENGTH,
      steeringAngle: 0,
      spinRotation: 0,
      inContact: true,
    })),
  };

  public async init(roadCollider: RoadColliderData, obstacles: StaticBoxObstacle[]): Promise<void> {
    await RAPIER.init();

    const gravity = new RAPIER.Vector3(0.0, -9.81, 0.0);
    this.world = new RAPIER.World(gravity);

    // 1. Static highway trimesh ground collider (exact match to visual road + shoulders)
    const groundBody = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    const trimeshDesc = RAPIER.ColliderDesc.trimesh(roadCollider.vertices, roadCollider.indices)
      .setFriction(1.05)
      .setRestitution(0.02);
    this.world.createCollider(trimeshDesc, groundBody);

    // 2. Invisible roadside soft corridor rails (keeps coach safely within road+shoulders)
    this.addCorridorBoundaries();

    // 3. Bridge & landmark static box colliders
    for (const obs of obstacles) {
      const bodyDesc = RAPIER.RigidBodyDesc.fixed()
        .setTranslation(obs.x, obs.y, obs.z)
        .setRotation(this.yawToQuat(obs.rotY));
      const body = this.world.createRigidBody(bodyDesc);
      const colDesc = RAPIER.ColliderDesc.cuboid(obs.hx, obs.hy, obs.hz).setFriction(0.6);
      this.world.createCollider(colDesc, body);
    }

    // 4. Intercity Bus Dynamic RigidBody (authentic Bangladeshi left-hand lane, planted CoM)
    const spawnX = LEFT_LANE_OFFSET_X;
    const spawnY = 1.48;
    const spawnZ = 0;

    const chassisDesc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(spawnX, spawnY, spawnZ)
      .setLinearDamping(0.08)
      .setAngularDamping(0.55)
      .setCanSleep(false);

    this.chassisBody = this.world.createRigidBody(chassisDesc);

    // Main lower chassis box (heavy lower ballast keeps bus planted during cornering)
    const lowerHullDesc = RAPIER.ColliderDesc.cuboid(1.22, 0.52, 5.45)
      .setTranslation(0, -0.22, 0)
      .setMass(9200)
      .setFriction(0.35)
      .setRestitution(0.04);
    this.world.createCollider(lowerHullDesc, this.chassisBody);

    // Upper cabin hull collider (lighter so center of mass stays low and stable)
    const upperHullDesc = RAPIER.ColliderDesc.cuboid(1.18, 0.86, 5.3)
      .setTranslation(0, 1.18, 0)
      .setMass(2300)
      .setFriction(0.3)
      .setRestitution(0.04);
    this.world.createCollider(upperHullDesc, this.chassisBody);

    // 5. Rapier 4-Wheel DynamicRayCastVehicleController
    this.vehicleController = this.world.createVehicleController(this.chassisBody);
    this.vehicleController.indexUpAxis = 1; // +Y up
    this.vehicleController.setIndexForwardAxis = 2; // Z forward axis

    const wheelDirection = new RAPIER.Vector3(0, -1, 0);
    const wheelAxle = new RAPIER.Vector3(-1, 0, 0);

    WHEEL_POSITIONS.forEach(([x, y, z], index) => {
      this.vehicleController.addWheel(
        new RAPIER.Vector3(x, y, z),
        wheelDirection,
        wheelAxle,
        SUSPENSION_REST_LENGTH,
        BUS_DIMENSIONS.wheelRadius,
      );

      // Tuned heavy-coach air suspension parameters
      this.vehicleController.setWheelSuspensionStiffness(index, 38.0);
      this.vehicleController.setWheelSuspensionCompression(index, 4.6);
      this.vehicleController.setWheelSuspensionRelaxation(index, 5.2);
      this.vehicleController.setWheelMaxSuspensionTravel(index, MAX_SUSPENSION_TRAVEL);
      this.vehicleController.setWheelMaxSuspensionForce(index, 190000);
      this.vehicleController.setWheelFrictionSlip(index, index < 2 ? 2.6 : 2.9);
      this.vehicleController.setWheelSideFrictionStiffness(index, 1.35);
    });

    this.initialized = true;

    // Settle suspension cleanly for a few ticks before first frame
    for (let i = 0; i < 20; i++) {
      this.step(1 / 60, { throttle: 0, brake: 0, steer: 0, handbrake: true, horn: false });
    }
  }

  private addCorridorBoundaries(): void {
    const segStep = 28;
    for (let d = -40; d <= HIGHWAY_LENGTH_METERS + 40; d += segStep) {
      const cx = getRoadCenterX(d);
      const cy = getRoadElevation(d);
      const angle = getRoadTangentAngle(d);
      for (const side of [-1, 1]) {
        const bx = cx + Math.cos(angle) * side * 11.4;
        const bz = -d + Math.sin(angle) * side * 11.4;
        const body = this.world.createRigidBody(
          RAPIER.RigidBodyDesc.fixed()
            .setTranslation(bx, cy + 1.2, bz)
            .setRotation(this.yawToQuat(-angle)),
        );
        this.world.createCollider(
          RAPIER.ColliderDesc.cuboid(0.5, 2.2, segStep * 0.56).setFriction(0.35),
          body,
        );
      }
    }

    // Road end stops (at d = -45 and d = HIGHWAY_LENGTH_METERS + 45)
    for (const endD of [-45, HIGHWAY_LENGTH_METERS + 45]) {
      const cx = getRoadCenterX(endD);
      const cy = getRoadElevation(endD);
      const body = this.world.createRigidBody(
        RAPIER.RigidBodyDesc.fixed().setTranslation(cx, cy + 1.5, -endD),
      );
      this.world.createCollider(RAPIER.ColliderDesc.cuboid(14, 2.5, 1.0), body);
    }
  }

  private yawToQuat(yaw: number): { x: number; y: number; z: number; w: number } {
    const half = yaw * 0.5;
    return { x: 0, y: Math.sin(half), z: 0, w: Math.cos(half) };
  }

  public resetToSpawn(distanceMeters = 0): void {
    if (!this.initialized) return;
    const d = Math.max(0, Math.min(HIGHWAY_LENGTH_METERS - 40, distanceMeters));
    const cx = getRoadCenterX(d);
    const cy = getRoadElevation(d);
    const angle = getRoadTangentAngle(d);

    // Spawn cleanly in the authentic Bangladeshi left-hand lane (-X) facing down the highway (-Z)
    const laneOffset = LEFT_LANE_OFFSET_X;
    const spawnX = cx + Math.cos(angle) * laneOffset;
    const spawnZ = -d + Math.sin(angle) * laneOffset;

    this.chassisBody.setTranslation({ x: spawnX, y: cy + 1.48, z: spawnZ }, true);
    this.chassisBody.setRotation(this.yawToQuat(-angle), true);
    this.chassisBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.chassisBody.setAngvel({ x: 0, y: 0, z: 0 }, true);

    this.currentGear = 'N';
    this.smoothedSteer = 0;
    this.wheelSpinAngles = [0, 0, 0, 0];
    this.telemetry.crashImpulse = 0;
    this.syncTelemetry(1 / 60, 0, false, false, false, 0.18, 0);
  }

  public registerTrafficBodies(trafficSystem: TrafficSystem): void {
    if (!this.initialized) return;
    for (const agent of trafficSystem.agents) {
      if (this.trafficBodies.has(agent.id)) continue;
      trafficSystem.getWorldTransform(agent, _trafficPos, _trafficQuat);
      const bodyDesc = RAPIER.RigidBodyDesc.kinematicPositionBased()
        .setTranslation(_trafficPos.x, _trafficPos.y + agent.halfHeight, _trafficPos.z)
        .setRotation({
          x: _trafficQuat.x,
          y: _trafficQuat.y,
          z: _trafficQuat.z,
          w: _trafficQuat.w,
        });
      const body = this.world.createRigidBody(bodyDesc);
      const colDesc = RAPIER.ColliderDesc.cuboid(agent.halfWidth, agent.halfHeight, agent.halfLength)
        .setFriction(0.45)
        .setRestitution(0.05);
      this.world.createCollider(colDesc, body);
      this.trafficBodies.set(agent.id, body);
    }
  }

  public syncTrafficColliders(trafficSystem: TrafficSystem, immediate = false): void {
    if (!this.initialized) return;
    for (let i = 0; i < trafficSystem.agents.length; i++) {
      const agent = trafficSystem.agents[i];
      const body = this.trafficBodies.get(agent.id);
      if (!body) continue;
      trafficSystem.getWorldTransform(agent, _trafficPos, _trafficQuat);
      const tx = _trafficPos.x;
      const ty = _trafficPos.y + agent.halfHeight;
      const tz = _trafficPos.z;
      const rot = {
        x: _trafficQuat.x,
        y: _trafficQuat.y,
        z: _trafficQuat.z,
        w: _trafficQuat.w,
      };
      if (immediate) {
        body.setTranslation({ x: tx, y: ty, z: tz }, true);
        body.setRotation(rot, true);
      } else {
        body.setNextKinematicTranslation({ x: tx, y: ty, z: tz });
        body.setNextKinematicRotation(rot);
      }
    }
  }

  public step(
    dt: number,
    input: BusInputState,
    config?: Partial<BusDrivetrainConfig>,
  ): BusPhysicsTelemetry {
    if (!this.initialized) {
      return this.telemetry;
    }

    const clampedDt = Math.min(Math.max(dt, 1 / 240), 0.05);

    // Read current chassis forward velocity along coach front direction (-Z local)
    const rot = this.chassisBody.rotation();
    _quat.set(rot.x, rot.y, rot.z, rot.w);
    _forward.set(0, 0, -1).applyQuaternion(_quat);
    const lv = this.chassisBody.linvel();
    const preVelX = lv.x;
    const preVelZ = lv.z;
    _vel.set(lv.x, lv.y, lv.z);
    const forwardSpeedMs = _vel.dot(_forward);
    const speedKmh = msToKmh(forwardSpeedMs);

    // Pure drivetrain calculation
    const drive = computeDrivetrain({
      forwardSpeedMs,
      throttle: input.throttle,
      brake: input.brake,
      handbrake: input.handbrake,
      currentGear: this.currentGear,
      powerMultiplier: config?.powerMultiplier,
      brakeMultiplier: config?.brakeMultiplier,
      fuelEmpty: config?.fuelEmpty,
      conditionRatio: config?.conditionRatio,
    });
    this.currentGear = drive.gear;

    // Smooth hydraulic power-steering interpolation
    const targetSteerAngle = computeSteeringAngle(input.steer, speedKmh);
    const steerRate = input.steer === 0 ? 7.5 : 5.5;
    const steerAlpha = 1 - Math.exp(-steerRate * clampedDt);
    this.smoothedSteer = THREE.MathUtils.lerp(this.smoothedSteer, targetSteerAngle, steerAlpha);

    // Apply steering to front wheels (0 = FL, 1 = FR)
    this.vehicleController.setWheelSteering(0, this.smoothedSteer);
    this.vehicleController.setWheelSteering(1, this.smoothedSteer);

    // Rear-wheel drive intercity coach (wheels 2 & 3) with slight front assist for crisp starts
    // Note: Rapier DynamicRayCastVehicleController with forwardAxis=2 (+Z) accelerates toward -Z
    // when engineForce is NEGATIVE.
    const perRearForce = -drive.engineForce * 0.44;
    const perFrontForce = -drive.engineForce * 0.06;

    this.vehicleController.setWheelEngineForce(0, perFrontForce);
    this.vehicleController.setWheelEngineForce(1, perFrontForce);
    this.vehicleController.setWheelEngineForce(2, perRearForce);
    this.vehicleController.setWheelEngineForce(3, perRearForce);

    // Service brakes on all 4 wheels; handbrake clamps hard on rear wheels
    const frontBrake = input.handbrake ? drive.brakeForce * 0.25 : drive.brakeForce * 0.55;
    const rearBrake = input.handbrake ? drive.brakeForce : drive.brakeForce * 0.45;
    this.vehicleController.setWheelBrake(0, frontBrake);
    this.vehicleController.setWheelBrake(1, frontBrake);
    this.vehicleController.setWheelBrake(2, rearBrake);
    this.vehicleController.setWheelBrake(3, rearBrake);

    // Subtle handbrake rear slip modulation for weighty coach handling
    const rearSlip = input.handbrake ? 1.55 : 2.9;
    this.vehicleController.setWheelFrictionSlip(2, rearSlip);
    this.vehicleController.setWheelFrictionSlip(3, rearSlip);

    // Step Rapier vehicle raycast suspension & world physics with fixed substeps for rock-solid stability
    const subSteps = clampedDt > 0.025 ? 2 : 1;
    const subDt = clampedDt / subSteps;
    for (let s = 0; s < subSteps; s++) {
      this.vehicleController.updateVehicle(subDt);
      this.world.timestep = subDt;
      this.world.step();
    }

    // Re-read post-step telemetry and compute collision velocity shock (ignores smooth braking)
    const postRot = this.chassisBody.rotation();
    _quat.set(postRot.x, postRot.y, postRot.z, postRot.w);
    _forward.set(0, 0, -1).applyQuaternion(_quat);
    const postLv = this.chassisBody.linvel();
    _vel.set(postLv.x, postLv.y, postLv.z);
    const postForwardSpeedMs = _vel.dot(_forward);

    const dvX = postLv.x - preVelX;
    const dvZ = postLv.z - preVelZ;
    const horizontalDv = Math.hypot(dvX, dvZ);
    const expectedNormalDv = (drive.braking || input.handbrake ? 18 : 8.5) * clampedDt + 0.65;
    const crashImpulse =
      horizontalDv > expectedNormalDv ? Math.min(1, (horizontalDv - expectedNormalDv) / 5.5) : 0;

    this.syncTelemetry(
      clampedDt,
      postForwardSpeedMs,
      drive.braking,
      drive.reversing,
      input.handbrake,
      drive.rpmRatio,
      crashImpulse,
    );

    return this.telemetry;
  }

  private syncTelemetry(
    dt: number,
    forwardSpeedMs: number,
    braking: boolean,
    reversing: boolean,
    handbrake: boolean,
    rpmRatio: number,
    crashImpulse: number,
  ): void {
    const pos = this.chassisBody.translation();
    const rot = this.chassisBody.rotation();

    this.telemetry.position.set(pos.x, pos.y, pos.z);
    this.telemetry.quaternion.set(rot.x, rot.y, rot.z, rot.w);
    this.telemetry.forwardSpeedMs = forwardSpeedMs;
    this.telemetry.speedKmh = Math.abs(msToKmh(forwardSpeedMs));
    this.telemetry.gear = this.currentGear;
    this.telemetry.rpmRatio = rpmRatio;
    this.telemetry.braking = braking;
    this.telemetry.reversing = reversing;
    this.telemetry.handbrake = handbrake;
    this.telemetry.crashImpulse = crashImpulse;

    // Wheel spin rate derived directly from ground speed / tire radius (locked on rear when handbraking)
    const angularVel = -forwardSpeedMs / BUS_DIMENSIONS.wheelRadius;
    let maxBump = 0;

    for (let i = 0; i < 4; i++) {
      const wheel = this.telemetry.wheels[i];
      const rawSusp = this.vehicleController.wheelSuspensionLength(i);
      const suspLength =
        rawSusp !== null && Number.isFinite(rawSusp)
          ? THREE.MathUtils.clamp(rawSusp, 0.2, SUSPENSION_REST_LENGTH + MAX_SUSPENSION_TRAVEL)
          : SUSPENSION_REST_LENGTH;

      const deltaSusp = Math.abs(suspLength - this.prevSuspensionLengths[i]);
      if (deltaSusp > maxBump) maxBump = deltaSusp;
      this.prevSuspensionLengths[i] = suspLength;

      const lockedRear = handbrake && i >= 2;
      if (!lockedRear) {
        this.wheelSpinAngles[i] += angularVel * dt;
      }

      wheel.suspensionLength = suspLength;
      wheel.steeringAngle = i < 2 ? this.smoothedSteer : 0;
      wheel.spinRotation = this.wheelSpinAngles[i];
      wheel.inContact = this.vehicleController.wheelIsInContact(i);
    }

    this.telemetry.bumpImpulse = maxBump > 0.045 ? Math.min(1, (maxBump - 0.045) * 6) : 0;
  }

  public dispose(): void {
    if (this.initialized) {
      this.trafficBodies.clear();
      this.world.removeVehicleController(this.vehicleController);
      this.world.free();
      this.initialized = false;
    }
  }
}
