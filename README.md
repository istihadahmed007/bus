# Bus Simulator Bangladesh

A playable 3D browser intercity bus driving simulator built with **Three.js**, **Rapier 3D Physics**, **React**, **TypeScript**, and **Vite**.

## Features
- **Bangladeshi Intercity AC Coach ("Bangla Express")**: Realistic long-distance coach proportions (`11.4m × 2.55m × 3.35m`), emerald & ivory livery, luggage compartment doors/latches, large semi-transparent front windshield & panoramic passenger windows, passenger seating, detailed right-hand-drive cockpit & glowing dashboard, side mirrors, chrome-slat grille, and Dhaka Metro plates.
- **Interactive Coach Systems**:
  - Proportional **steering wheel animation** inside the driver cockpit (visible in **Cockpit** camera view and through the windshield).
  - **Working curb-side passenger doors** (`Door_Front` / `Door_Rear`) with recessed illuminated stepwells and pneumatic air-cylinder audio.
  - **Animated twin windshield wipers** (`Wiper_L` / `Wiper_R`) with clean park-to-rest kinematics.
  - **Functional lighting**: toggleable projector headlights & ground beam pools, independent left/right/hazard turn indicators with relay click audio, and physics-driven brake & reverse light clusters.
- **Modular 2.4 km Bangladesh Driving World (`src/game/world/`)**:
  - `worldZones.ts`: Data-driven route zones (`urban`, `market`, `village`, `rural`, `bridge`), canal crossings, village ponds, and billboard placements so new highways and towns can be added without rebuilding the engine.
  - `RoadBuilder.ts`: Two-lane Dhaka–Chattogram asphalt road, concrete sidewalks, red/white painted curbs, zebra crosswalks, earthen shoulders, and Rapier terrain collider.
  - `SceneryModules.ts`: Concrete & exposed red-brick multi-story houses, tin-roofed village cottages, bazar shops & glowing `Chayer Dokan` tea stalls, segmented rice paddy fields, village `pukur` ponds with brick `ghat` stairs, canals & concrete box culverts, Meghna River steel-truss bridge, left-curb bus stops, overhead gantries, electric poles with catenary cables, road signs, billboards, rain/mango trees, coconut palms, and banana groves.
  - `TrafficSystem.ts`: Authentic **left-hand traffic** (player coach and forward CNGs, cargo trucks, sedans, and buses occupy the left `-X` lane while oncoming traffic travels in the right `+X` lane) with Rapier kinematic collision bodies.
- **Rapier 3D Vehicle Physics**: Powered by `@dimforge/rapier3d-compat` (`DynamicRayCastVehicleController`) with 4-wheel raycast suspension, automatic 6-speed + reverse gearbox, speed-sensitive steering, and rear handbrake lockup.
- **Multi-Layered Diesel Coach Audio**: Procedural Web Audio inline-6 turbo-diesel synth, turbo spool whistle, two-tone pressure horn, air-brake hiss, pneumatic door hiss, wiper sweep, and blinker relay tick.

## Controls
| Key | Action |
| --- | --- |
| `W` / `↑` | Accelerate |
| `S` / `↓` | Brake (hold while stopped to Reverse) |
| `A` / `←` | Steer Left |
| `D` / `→` | Steer Right |
| `Space` | Handbrake |
| `Q` / `E` / `X` | Left Indicator / Right Indicator / Hazard Lights |
| `L` | Headlights On / Off |
| `O` | Open / Close Passenger Doors |
| `V` | Windshield Wipers On / Off |
| `H` | Intercity Bus Horn |
| `C` | Switch Camera (Chase / Cockpit / Wide / Hood) |
| `M` | Mute / Unmute Audio |
| `R` | Reset Bus onto Road |
| `Esc` / `P` | Pause / Resume |

## GLB-Compatible Asset Workflow
`src/game/assets/ModelLoader.ts` implements a round-trip `.glb` / `.gltf` workflow:
1. **Export from Game**: Open the Pause menu (`Esc` / `P`) and click **Export GLB** to download `bangla_express_coach.glb` via Three.js `GLTFExporter` with the complete coach hierarchy grounded at `y = 0`.
2. **Edit in Blender / DCC Tools**: Open the `.glb` in Blender to customize bodywork, liveries, or interiors while keeping the standardized node names below.
3. **Import Back into Game**: Click **Load GLB** in the Pause menu to automatically orient, scale to `11.4m`, ground, and bind animated nodes onto your custom model:
   - Wheels: `Wheel_FL`, `Wheel_FR`, `Wheel_RL`, `Wheel_RR`
   - Cockpit & Steering: `SteeringWheel`, `CockpitCamera`
   - Doors & Wipers: `Door_Front`, `Door_Rear`, `Wiper_L`, `Wiper_R`
   - Lights: `Headlight_*`, `BrakeLight_*`, `Indicator_L*`, `Indicator_R*`, `ReverseLight_*`

## Setup & Run Instructions
1. Install dependencies:
   ```bash
   npm install
   ```
2. Start the development server (runs on port `3000`):
   ```bash
   npm run dev
   ```
3. Open `http://localhost:3000` in **Chrome** or **Edge**.
4. Run unit tests:
   ```bash
   npx tsx --test src/game/vehicleMath.test.ts src/game/busSystems.test.ts src/game/world/worldZones.test.ts src/game/world/TrafficSystem.test.ts
   ```
5. Build for production:
   ```bash
   npm run build
   ```
