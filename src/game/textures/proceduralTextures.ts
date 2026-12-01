import * as THREE from 'three';

export interface ProceduralTextureSet {
  roadColor: THREE.CanvasTexture;
  roadBump: THREE.CanvasTexture;
  grassColor: THREE.CanvasTexture;
  paddyField: THREE.CanvasTexture;
  busLivery: THREE.CanvasTexture;
  busRearFascia: THREE.CanvasTexture;
  busLedBoard: THREE.CanvasTexture;
  busCockpitDash: THREE.CanvasTexture;
  busFrontPlate: THREE.CanvasTexture;
  gantrySign: THREE.CanvasTexture;
  shopSignTextures: THREE.CanvasTexture[];
  billboardTextures: THREE.CanvasTexture[];
  speedSignTexture: THREE.CanvasTexture;
  warningSignTexture: THREE.CanvasTexture;
  busStopSignTexture: THREE.CanvasTexture;
  terminalSignTexture: THREE.CanvasTexture;
  fuelStationSignTexture: THREE.CanvasTexture;
  crosswalkDecal: THREE.CanvasTexture;
  truckLivery: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  buildingFacade: THREE.CanvasTexture;
  brickFacade: THREE.CanvasTexture;
  buildingWindowEmissive: THREE.CanvasTexture;
  roadWetnessMask: THREE.CanvasTexture;
  cloudSprite: THREE.CanvasTexture;
  tinRoofBump: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function configureTexture(
  canvas: HTMLCanvasElement,
  maxAnisotropy: number,
  isColor: boolean,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createRoadColorTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);

  // Base weathered dark Bangladeshi asphalt
  ctx.fillStyle = '#33363a';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle worn tire wheel tracks in both lanes
  const leftTrack = ctx.createLinearGradient(0, 0, 512, 0);
  leftTrack.addColorStop(0.0, 'rgba(62, 54, 44, 0.35)');
  leftTrack.addColorStop(0.08, 'rgba(42, 44, 48, 0.0)');
  leftTrack.addColorStop(0.24, 'rgba(20, 22, 24, 0.32)');
  leftTrack.addColorStop(0.36, 'rgba(20, 22, 24, 0.25)');
  leftTrack.addColorStop(0.5, 'rgba(54, 57, 61, 0.15)');
  leftTrack.addColorStop(0.64, 'rgba(20, 22, 24, 0.25)');
  leftTrack.addColorStop(0.76, 'rgba(20, 22, 24, 0.32)');
  leftTrack.addColorStop(0.92, 'rgba(42, 44, 48, 0.0)');
  leftTrack.addColorStop(1.0, 'rgba(62, 54, 44, 0.35)');
  ctx.fillStyle = leftTrack;
  ctx.fillRect(0, 0, 512, 512);

  // Fine bitumen aggregate grain (deterministic LCG)
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 6500; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const v = 35 + Math.floor(rand() * 44);
    ctx.fillStyle = `rgba(${v},${v},${v + 2},0.34)`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Subtle dusty shoulder edges (typical tropical highway edges)
  const dustLeft = ctx.createLinearGradient(0, 0, 42, 0);
  dustLeft.addColorStop(0, 'rgba(130, 102, 74, 0.55)');
  dustLeft.addColorStop(1, 'rgba(130, 102, 74, 0)');
  ctx.fillStyle = dustLeft;
  ctx.fillRect(0, 0, 42, 512);

  const dustRight = ctx.createLinearGradient(470, 0, 512, 0);
  dustRight.addColorStop(0, 'rgba(130, 102, 74, 0)');
  dustRight.addColorStop(1, 'rgba(130, 102, 74, 0.55)');
  ctx.fillStyle = dustRight;
  ctx.fillRect(470, 0, 42, 512);

  // Continuous white-yellow highway edge lines
  ctx.fillStyle = '#e8dfc6';
  ctx.fillRect(30, 0, 10, 512);
  ctx.fillRect(472, 0, 10, 512);

  // Bangladeshi highway bold dashed centerline (white with subtle amber cat's-eye studs)
  ctx.fillStyle = '#f2f0e6';
  ctx.fillRect(250, 32, 12, 200);
  ctx.fillRect(250, 288, 12, 192);

  ctx.fillStyle = '#f5b82e';
  ctx.fillRect(253, 254, 6, 12);

  return configureTexture(canvas, maxAnisotropy, true, 1, 1);
}

function createRoadBumpTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);

  let seed = 4242;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 4500; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const g = 90 + Math.floor(rand() * 80);
    ctx.fillStyle = `rgb(${g},${g},${g})`;
    ctx.fillRect(x, y, 2, 2);
  }
  return configureTexture(canvas, maxAnisotropy, false, 1, 1);
}

function createRoadWetnessMaskTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  // Base asphalt high roughness (~225)
  ctx.fillStyle = 'rgb(225,225,225)';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle depressed tire-track wetness grooves (lower values = smoother / puddled)
  const tracks = ctx.createLinearGradient(0, 0, 256, 0);
  tracks.addColorStop(0.0, 'rgb(210,210,210)');
  tracks.addColorStop(0.22, 'rgb(96,96,96)');
  tracks.addColorStop(0.36, 'rgb(112,112,112)');
  tracks.addColorStop(0.5, 'rgb(185,185,185)');
  tracks.addColorStop(0.64, 'rgb(112,112,112)');
  tracks.addColorStop(0.78, 'rgb(96,96,96)');
  tracks.addColorStop(1.0, 'rgb(210,210,210)');
  ctx.fillStyle = tracks;
  ctx.fillRect(0, 0, 256, 256);

  let seed = 6512;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 42; i++) {
    const px = 22 + rand() * 212;
    const py = rand() * 256;
    const rx = 10 + rand() * 22;
    const ry = 18 + rand() * 44;
    const grad = ctx.createRadialGradient(px, py, 2, px, py, Math.max(rx, ry));
    grad.addColorStop(0, 'rgba(32,32,32,0.85)');
    grad.addColorStop(1, 'rgba(32,32,32,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  return configureTexture(canvas, maxAnisotropy, false, 1, 1);
}

function createGrassTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  // Rich Bangladeshi monsoon-green pasture & paddy countryside
  ctx.fillStyle = '#537c3b';
  ctx.fillRect(0, 0, 512, 512);

  let seed = 9182;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Soft organic radial sunlit foliage patches (no hard square blocks)
  for (let i = 0; i < 65; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 28 + rand() * 75;
    const grad = ctx.createRadialGradient(x, y, 2, x, y, r);
    const warm = rand() > 0.45;
    grad.addColorStop(0, warm ? 'rgba(112, 148, 58, 0.24)' : 'rgba(54, 92, 42, 0.24)');
    grad.addColorStop(1, 'rgba(83, 124, 59, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fine directional grass blades
  for (let i = 0; i < 9500; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 64 + Math.floor(rand() * 44);
    const g = 104 + Math.floor(rand() * 56);
    const b = 38 + Math.floor(rand() * 24);
    ctx.fillStyle = `rgba(${r},${g},${b},0.35)`;
    ctx.fillRect(x, y, 1 + rand() * 2, 3 + rand() * 4);
  }

  return configureTexture(canvas, maxAnisotropy, true, 16, 120);
}

function createBusLiveryTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(1024, 256);

  // Warm ivory/cream upper coach body
  ctx.fillStyle = '#f3efe2';
  ctx.fillRect(0, 0, 1024, 256);

  // Deep Bangladesh Emerald lower skirt
  ctx.fillStyle = '#0b5c3a';
  ctx.fillRect(0, 122, 1024, 134);

  // Crimson & gold intercity coach swooshes
  ctx.fillStyle = '#c82333';
  ctx.beginPath();
  ctx.moveTo(0, 114);
  ctx.lineTo(1024, 96);
  ctx.lineTo(1024, 132);
  ctx.lineTo(0, 148);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#e9b232';
  ctx.beginPath();
  ctx.moveTo(0, 148);
  ctx.lineTo(1024, 132);
  ctx.lineTo(1024, 144);
  ctx.lineTo(0, 162);
  ctx.closePath();
  ctx.fill();

  // Centered coach branding squarely between the front and rear wheel arches
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px "Chakra Petch", sans-serif';
  ctx.fillText('BANGLA EXPRESS', 512, 196);

  ctx.fillStyle = '#f8d36b';
  ctx.font = '600 16px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('DHAKA  •  COMILLA  •  CHATTOGRAM   |   AC LUXURY COACH', 512, 222);

  // Under-floor luggage compartment bay seams, recessed handle latches & side reflectors
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.lineWidth = 2.5;
  for (const x of [285, 435, 588, 738]) {
    ctx.beginPath();
    ctx.moveTo(x, 162);
    ctx.lineTo(x, 252);
    ctx.stroke();
  }
  // Horizontal luggage bay upper hinge seam
  ctx.beginPath();
  ctx.moveTo(285, 162);
  ctx.lineTo(738, 162);
  ctx.stroke();

  // Chrome luggage door latches + amber side marker decals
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

  const tex = configureTexture(canvas, maxAnisotropy, true, 1, 1);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

function createBusRearTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 256);

  // Emerald engine door base
  ctx.fillStyle = '#0b5c3a';
  ctx.fillRect(0, 0, 512, 256);

  // Upper crimson & gold accent bands
  ctx.fillStyle = '#c82333';
  ctx.fillRect(0, 0, 512, 46);
  ctx.fillStyle = '#e9b232';
  ctx.fillRect(0, 46, 512, 10);

  // Rear brand name
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 28px "Chakra Petch", sans-serif';
  ctx.fillText('BANGLA EXPRESS', 256, 33);

  // Engine bay cooling vent louvers
  ctx.fillStyle = '#073823';
  for (let y = 78; y <= 140; y += 14) {
    ctx.fillRect(88, y, 336, 7);
  }

  // Authentic Bangladeshi green commercial license plate ("DHAKA METRO-BA 15-4821")
  ctx.fillStyle = '#0f6a3e';
  ctx.fillRect(166, 166, 180, 58);
  ctx.strokeStyle = '#f2f2ec';
  ctx.lineWidth = 4;
  ctx.strokeRect(168, 168, 176, 54);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 14px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('DHAKA METRO-BA', 256, 190);
  ctx.font = 'bold 21px "Chakra Petch", sans-serif';
  ctx.fillText('15 - 4821', 256, 214);

  // Reflective red/white rear safety chevrons at bottom corners
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#ef233c' : '#f4f4ee';
    ctx.fillRect(18 + i * 20, 232, 16, 14);
    ctx.fillRect(374 + i * 20, 232, 16, 14);
  }

  const tex = configureTexture(canvas, maxAnisotropy, true, 1, 1);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

function createBusLedBoardTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 96);
  ctx.fillStyle = '#111417';
  ctx.fillRect(0, 0, 512, 96);

  // Amber LED matrix display
  ctx.fillStyle = '#ffae2b';
  ctx.font = 'bold 34px "Chakra Petch", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('DHAKA  ⇄  CHATTOGRAM', 256, 36);

  ctx.fillStyle = '#60f28b';
  ctx.font = 'bold 20px "Chakra Petch", monospace';
  ctx.fillText('N1 HIGHWAY  •  NON-STOP AC', 256, 70);

  const tex = configureTexture(canvas, maxAnisotropy, true, 1, 1);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

function createCockpitDashTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 160);
  ctx.fillStyle = '#0d1412';
  ctx.fillRect(0, 0, 512, 160);

  // Left Tachometer & Right Speedometer rings
  const drawDial = (cx: number, cy: number, r: number, title: string, accent: string) => {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = '#060a09';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#2b4738';
    ctx.stroke();

    for (let i = 0; i <= 10; i++) {
      const a = -Math.PI * 1.2 + (i / 10) * Math.PI * 1.4;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * (r - 12), cy + Math.sin(a) * (r - 12));
      ctx.lineTo(cx + Math.cos(a) * (r - 5), cy + Math.sin(a) * (r - 5));
      ctx.strokeStyle = i >= 8 ? '#ef4444' : '#c9e6d6';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }

    ctx.fillStyle = accent;
    ctx.font = 'bold 13px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(title, cx, cy + 20);
  };

  drawDial(104, 82, 52, 'RPM x100', '#f5c233');
  drawDial(322, 82, 52, 'KM/H', '#6bf19e');

  // Center digital coach multi-info display
  ctx.fillStyle = '#092418';
  ctx.fillRect(172, 26, 84, 110);
  ctx.strokeStyle = '#2b6b49';
  ctx.lineWidth = 2;
  ctx.strokeRect(172, 26, 84, 110);

  ctx.fillStyle = '#6bf19e';
  ctx.textAlign = 'center';
  ctx.font = 'bold 14px "Chakra Petch", monospace';
  ctx.fillText('N1 COACH', 214, 48);
  ctx.fillStyle = '#f5c233';
  ctx.font = 'bold 12px "Chakra Petch", monospace';
  ctx.fillText('AIR: 8.4 BAR', 214, 72);
  ctx.fillStyle = '#93c5fd';
  ctx.fillText('TEMP: 84°C', 214, 94);
  ctx.fillStyle = '#e5f5eb';
  ctx.fillText('AC: 21°C', 214, 116);

  // Auxiliary rocker switch cluster on right console
  const switchColors = ['#22c55e', '#f59e0b', '#38bdf8', '#ef4444', '#a3e635', '#f4f4f5'];
  for (let i = 0; i < 6; i++) {
    const sx = 398 + (i % 3) * 34;
    const sy = 38 + Math.floor(i / 3) * 48;
    ctx.fillStyle = '#1b2621';
    ctx.fillRect(sx, sy, 24, 34);
    ctx.fillStyle = switchColors[i];
    ctx.fillRect(sx + 5, sy + 6, 14, 7);
  }

  const tex = configureTexture(canvas, maxAnisotropy, true, 1, 1);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

function createFrontPlateTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 64);
  ctx.fillStyle = '#0f6a3e';
  ctx.fillRect(0, 0, 256, 64);
  ctx.strokeStyle = '#f4f4ec';
  ctx.lineWidth = 4;
  ctx.strokeRect(3, 3, 250, 58);

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.font = 'bold 15px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('DHAKA METRO-BA', 128, 25);
  ctx.font = 'bold 22px "Chakra Petch", sans-serif';
  ctx.fillText('15 - 4821', 128, 50);

  const tex = configureTexture(canvas, maxAnisotropy, true, 1, 1);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

function createGantrySignTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(1024, 256);

  // Authentic Bangladesh RHD highway green
  ctx.fillStyle = '#0b683b';
  ctx.fillRect(0, 0, 1024, 256);

  // Crisp white highway border
  ctx.strokeStyle = '#f4f7f2';
  ctx.lineWidth = 10;
  ctx.strokeRect(12, 12, 1000, 232);

  // Route shield badge (N1)
  ctx.fillStyle = '#f5c233';
  ctx.fillRect(42, 46, 118, 86);
  ctx.fillStyle = '#121814';
  ctx.font = 'bold 52px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('N1', 101, 107);

  // Main English destination text
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left';
  ctx.font = 'bold 54px "Chakra Petch", sans-serif';
  ctx.fillText('COMILLA  •  CHATTOGRAM', 196, 104);

  // Bengali highway subtitle + distance
  ctx.fillStyle = '#dcf5e6';
  ctx.font = 'bold 34px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('কুমিল্লা  •  চট্টগ্রাম মহাসড়ক', 198, 162);

  // Lane arrows along bottom
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 38px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('⬇  SLOW LANE', 320, 218);
  ctx.fillText('⬇  FAST LANE', 740, 218);

  const tex = configureTexture(canvas, maxAnisotropy, true, 1, 1);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

function createShopSignTextures(maxAnisotropy: number): THREE.CanvasTexture[] {
  const shops = [
    { bg: '#b8242a', accent: '#f7ca3e', title: 'BISMILLAH TEA & HOTEL', sub: 'বিসমিল্লাহ চা ও হোটেল' },
    { bg: '#0c6042', accent: '#ffffff', title: 'PADMA PHARMACY', sub: 'পদ্মা ফার্মেসি • ২৪ ঘণ্টা' },
    { bg: '#1a4a8a', accent: '#ffd54f', title: 'MAA TELECOM & FLEXI', sub: 'মা টেলিকম এন্ড ইলেকট্রনিক্স' },
    { bg: '#c85a17', accent: '#fff4d2', title: 'COMILLA BAKERY', sub: 'কুমিল্লা বেকারি ও মিষ্টান্ন' },
  ];

  return shops.map((shop) => {
    const [canvas, ctx] = makeCanvas(512, 128);
    ctx.fillStyle = shop.bg;
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = shop.accent;
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, 496, 112);

    ctx.fillStyle = shop.accent;
    ctx.textAlign = 'center';
    ctx.font = 'bold 32px "Chakra Petch", sans-serif';
    ctx.fillText(shop.title, 256, 56);

    ctx.fillStyle = '#ffffff';
    ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(shop.sub, 256, 96);

    const tex = configureTexture(canvas, maxAnisotropy, true, 1, 1);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    return tex;
  });
}

function createSpeedSignTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#f6f6f2';
  ctx.fillRect(0, 0, 256, 256);

  ctx.beginPath();
  ctx.arc(128, 128, 114, 0, Math.PI * 2);
  ctx.fillStyle = '#f8f8f4';
  ctx.fill();
  ctx.lineWidth = 24;
  ctx.strokeStyle = '#d3232a';
  ctx.stroke();

  ctx.fillStyle = '#181a1c';
  ctx.font = 'bold 96px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('80', 128, 118);

  ctx.font = 'bold 26px "Chakra Petch", sans-serif';
  ctx.fillText('KM/H', 128, 182);

  const tex = configureTexture(canvas, maxAnisotropy, true, 1, 1);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

function createBusStopSignTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#1559a6';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 10;
  ctx.strokeRect(12, 12, 232, 232);

  // Bus icon silhouette
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(62, 46, 132, 92);
  ctx.fillStyle = '#1559a6';
  ctx.fillRect(74, 58, 108, 42);
  ctx.fillStyle = '#f5c233';
  ctx.fillRect(74, 112, 22, 14);
  ctx.fillRect(160, 112, 22, 14);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('BUS STOP', 128, 192);
  ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('বাস স্ট্যান্ড', 128, 224);

  const tex = configureTexture(canvas, maxAnisotropy, true, 1, 1);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

function createTerminalSignTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 128);
  ctx.fillStyle = '#0b5c3a';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#f5c233';
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 496, 112);

  ctx.fillStyle = '#f5c233';
  ctx.font = 'bold 34px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('INTERCITY TERMINAL', 256, 56);

  ctx.fillStyle = '#ffffff';
  ctx.font = '600 24px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('বাস টার্মিনাল • যাত্রী ওঠানামা', 256, 98);

  const tex = configureTexture(canvas, maxAnisotropy, true, 1, 1);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

function createFuelStationSignTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 128);
  ctx.fillStyle = '#a4161a';
  ctx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = '#f5c233';
  ctx.fillRect(0, 96, 512, 32);

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 5;
  ctx.strokeRect(6, 6, 500, 116);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PADMA HIGHWAY FUEL', 256, 48);

  ctx.fillStyle = '#fde68a';
  ctx.font = '600 20px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('পদ্মা অয়েল • DIESEL  ৳8 / L', 256, 82);

  ctx.fillStyle = '#141a15';
  ctx.font = 'bold 17px "Chakra Petch", sans-serif';
  ctx.fillText('24H BUS REFUELING BAY  •  PRESS [F]', 256, 118);

  const tex = configureTexture(canvas, maxAnisotropy, true, 1, 1);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  const grad = ctx.createRadialGradient(128, 128, 22, 128, 128, 124);
  grad.addColorStop(0, 'rgba(6, 10, 8, 0.72)');
  grad.addColorStop(0.55, 'rgba(6, 10, 8, 0.36)');
  grad.addColorStop(1, 'rgba(6, 10, 8, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createBuildingFacadeTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  // Warm Bangladeshi weathered concrete plaster
  ctx.fillStyle = '#dfd8c8';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle tropical monsoon staining near rooflines & ledges
  for (let y = 0; y < 512; y += 170) {
    const grad = ctx.createLinearGradient(0, y, 0, y + 36);
    grad.addColorStop(0, 'rgba(72, 68, 56, 0.34)');
    grad.addColorStop(1, 'rgba(72, 68, 56, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, y, 512, 36);
  }

  // Painted balcony / window grid
  for (let row = 0; row < 3; row++) {
    const wy = 44 + row * 165;
    for (let col = 0; col < 3; col++) {
      const wx = 44 + col * 156;
      // Window recess
      ctx.fillStyle = '#25313a';
      ctx.fillRect(wx, wy, 104, 88);
      // Grilles (typical Bangladeshi steel window bars)
      ctx.strokeStyle = '#6c7c85';
      ctx.lineWidth = 3;
      ctx.strokeRect(wx, wy, 104, 88);
      ctx.beginPath();
      ctx.moveTo(wx + 52, wy);
      ctx.lineTo(wx + 52, wy + 88);
      ctx.moveTo(wx, wy + 44);
      ctx.lineTo(wx + 104, wy + 44);
      ctx.stroke();

      // Sunshade chajja ledge above window
      ctx.fillStyle = '#b4ab98';
      ctx.fillRect(wx - 10, wy - 12, 124, 12);
    }
  }

  return configureTexture(canvas, maxAnisotropy, true, 1, 1);
}

function createBuildingWindowEmissiveTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, 512, 512);

  // Aligned exactly with buildingFacade & brickFacade 3x3 window grid
  const roomLights = [
    '#ffcf78',
    '#ffd992',
    '#ffe8b8',
    '#d8ecff',
    '#000000', // Some apartments dark at night
    '#ffc664',
    '#ffe0a3',
    '#000000',
    '#ffd17d',
  ];
  let idx = 0;
  for (let row = 0; row < 3; row++) {
    const wy = 44 + row * 165;
    for (let col = 0; col < 3; col++) {
      const wx = 44 + col * 156;
      const glow = roomLights[idx % roomLights.length];
      idx++;
      if (glow === '#000000') continue;

      const grad = ctx.createLinearGradient(wx, wy, wx, wy + 88);
      grad.addColorStop(0, glow);
      grad.addColorStop(1, '#c97d2c');
      ctx.fillStyle = grad;
      ctx.fillRect(wx + 6, wy + 6, 92, 76);

      // Subtle window grille silhouette over lit glass
      ctx.strokeStyle = '#181410';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(wx + 52, wy);
      ctx.lineTo(wx + 52, wy + 88);
      ctx.moveTo(wx, wy + 44);
      ctx.lineTo(wx + 104, wy + 44);
      ctx.stroke();
    }
  }

  return configureTexture(canvas, maxAnisotropy, true, 1, 1);
}

function createCloudSpriteTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 128);
  ctx.clearRect(0, 0, 128, 128);

  const puffs: Array<[number, number, number, number]> = [
    [64, 68, 42, 0.72],
    [42, 74, 30, 0.6],
    [88, 74, 30, 0.6],
    [54, 52, 32, 0.66],
    [76, 54, 28, 0.58],
  ];
  for (const [x, y, r, alpha] of puffs) {
    const grad = ctx.createRadialGradient(x, y, r * 0.15, x, y, r);
    grad.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
    grad.addColorStop(0.55, `rgba(250, 250, 252, ${alpha * 0.55})`);
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createTinRoofBumpTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  for (let x = 0; x < 256; x++) {
    const wave = Math.floor(128 + Math.sin((x / 256) * Math.PI * 36) * 90);
    ctx.fillStyle = `rgb(${wave},${wave},${wave})`;
    ctx.fillRect(x, 0, 1, 256);
  }
  return configureTexture(canvas, maxAnisotropy, false, 3, 2);
}

function createBrickFacadeTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#9c4330';
  ctx.fillRect(0, 0, 512, 512);

  let seed = 7731;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Exposed Bangladeshi clay brick courses with subtle kiln shade variation
  const brickH = 16;
  const brickW = 36;
  for (let row = 0; row < 512 / brickH; row++) {
    const y = row * brickH;
    const offset = (row % 2) * (brickW * 0.5);
    for (let x = -brickW; x < 512 + brickW; x += brickW) {
      const r = 136 + Math.floor(rand() * 44);
      const g = 58 + Math.floor(rand() * 24);
      const b = 38 + Math.floor(rand() * 18);
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(x + offset + 2, y + 2, brickW - 3, brickH - 3);
    }
  }

  // Concrete horizontal floor slab bands & wooden-shuttered Bangladeshi windows
  for (let row = 0; row < 3; row++) {
    const wy = 48 + row * 165;
    ctx.fillStyle = '#b9b09f';
    ctx.fillRect(0, wy - 30, 512, 14);
    for (let col = 0; col < 3; col++) {
      const wx = 44 + col * 156;
      ctx.fillStyle = '#242b30';
      ctx.fillRect(wx, wy, 98, 86);
      ctx.fillStyle = '#5c3c24';
      ctx.fillRect(wx + 6, wy + 6, 38, 74);
      ctx.fillRect(wx + 54, wy + 6, 38, 74);
      ctx.fillStyle = '#c8bfb0';
      ctx.fillRect(wx - 8, wy - 10, 114, 10);
    }
  }

  return configureTexture(canvas, maxAnisotropy, true, 1, 1);
}

function createPaddyFieldTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#5f9a35';
  ctx.fillRect(0, 0, 256, 256);

  let seed = 3011;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Flooded paddy water sheen + rice seedling rows
  for (let y = 0; y < 256; y += 8) {
    ctx.fillStyle = 'rgba(42, 74, 34, 0.25)';
    ctx.fillRect(0, y, 256, 2);
    for (let x = 0; x < 256; x += 6) {
      const g = 132 + Math.floor(rand() * 52);
      ctx.fillStyle = `rgba(${78 + Math.floor(rand() * 28)}, ${g}, 42, 0.72)`;
      ctx.fillRect(x, y + 2, 3, 5);
    }
  }

  return configureTexture(canvas, maxAnisotropy, true, 4, 4);
}

function createBillboardTextures(maxAnisotropy: number): THREE.CanvasTexture[] {
  const boards = [
    {
      bg: '#0b5e3c',
      accent: '#f5c233',
      brand: 'PADMA STEEL & CEMENT',
      sub: 'পদ্মা স্টিল • BUILDING MODERN BANGLADESH',
    },
    {
      bg: '#163d7a',
      accent: '#38bdf8',
      brand: 'DESH CONNECT 5G',
      sub: 'দেশ কানেক্ট • DHAKA TO CHATTOGRAM COVERAGE',
    },
    {
      bg: '#8a1f24',
      accent: '#fde047',
      brand: 'SYLHET GOLD TEA',
      sub: 'সিলেট গোল্ড চা • FRESH HIGHLAND AROMA',
    },
  ];

  return boards.map((b) => {
    const [canvas, ctx] = makeCanvas(512, 256);
    ctx.fillStyle = b.bg;
    ctx.fillRect(0, 0, 512, 256);
    ctx.strokeStyle = b.accent;
    ctx.lineWidth = 10;
    ctx.strokeRect(10, 10, 492, 236);

    ctx.fillStyle = b.accent;
    ctx.textAlign = 'center';
    ctx.font = 'bold 38px "Chakra Petch", sans-serif';
    ctx.fillText(b.brand, 256, 112);

    ctx.fillStyle = '#ffffff';
    ctx.font = '600 20px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(b.sub, 256, 166);

    const tex = configureTexture(canvas, maxAnisotropy, true, 1, 1);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    return tex;
  });
}

function createWarningSignTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#f5b82e';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#181a1c';
  ctx.lineWidth = 16;
  ctx.strokeRect(12, 12, 232, 232);

  // Stylized bridge/narrowing road hazard graphic
  ctx.fillStyle = '#181a1c';
  ctx.fillRect(88, 60, 16, 136);
  ctx.fillRect(152, 60, 16, 136);
  ctx.fillRect(72, 118, 112, 20);

  const tex = configureTexture(canvas, maxAnisotropy, true, 1, 1);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

function createCrosswalkTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 128);
  ctx.clearRect(0, 0, 512, 128);
  ctx.fillStyle = 'rgba(245, 243, 235, 0.9)';
  for (let x = 22; x < 490; x += 48) {
    ctx.fillRect(x, 12, 26, 104);
  }
  const tex = configureTexture(canvas, maxAnisotropy, true, 1, 1);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

function createTruckLiveryTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 128);
  // Classic colorful Bangladeshi cargo truck side art
  ctx.fillStyle = '#b8252a';
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = '#0e6b43';
  ctx.fillRect(0, 74, 256, 54);
  ctx.fillStyle = '#f5c233';
  ctx.fillRect(0, 62, 256, 12);

  ctx.strokeStyle = '#fde68a';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, 240, 112);

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.font = 'bold 20px "Chakra Petch", sans-serif';
  ctx.fillText('DHAKA CARGO', 128, 42);
  ctx.fillStyle = '#fde047';
  ctx.font = 'bold 14px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('মা-বাবার দোয়া', 128, 104);

  const tex = configureTexture(canvas, maxAnisotropy, true, 1, 1);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  const roadColor = createRoadColorTexture(maxAnisotropy);
  const roadBump = createRoadBumpTexture(maxAnisotropy);
  const grassColor = createGrassTexture(maxAnisotropy);
  const paddyField = createPaddyFieldTexture(maxAnisotropy);
  const busLivery = createBusLiveryTexture(maxAnisotropy);
  const busRearFascia = createBusRearTexture(maxAnisotropy);
  const busLedBoard = createBusLedBoardTexture(maxAnisotropy);
  const busCockpitDash = createCockpitDashTexture(maxAnisotropy);
  const busFrontPlate = createFrontPlateTexture(maxAnisotropy);
  const gantrySign = createGantrySignTexture(maxAnisotropy);
  const shopSignTextures = createShopSignTextures(maxAnisotropy);
  const billboardTextures = createBillboardTextures(maxAnisotropy);
  const speedSignTexture = createSpeedSignTexture(maxAnisotropy);
  const warningSignTexture = createWarningSignTexture(maxAnisotropy);
  const busStopSignTexture = createBusStopSignTexture(maxAnisotropy);
  const terminalSignTexture = createTerminalSignTexture(maxAnisotropy);
  const fuelStationSignTexture = createFuelStationSignTexture(maxAnisotropy);
  const crosswalkDecal = createCrosswalkTexture(maxAnisotropy);
  const truckLivery = createTruckLiveryTexture(maxAnisotropy);
  const contactShadow = createContactShadowTexture();
  const buildingFacade = createBuildingFacadeTexture(maxAnisotropy);
  const brickFacade = createBrickFacadeTexture(maxAnisotropy);
  const buildingWindowEmissive = createBuildingWindowEmissiveTexture(maxAnisotropy);
  const roadWetnessMask = createRoadWetnessMaskTexture(maxAnisotropy);
  const cloudSprite = createCloudSpriteTexture();
  const tinRoofBump = createTinRoofBumpTexture(maxAnisotropy);

  return {
    roadColor,
    roadBump,
    grassColor,
    paddyField,
    busLivery,
    busRearFascia,
    busLedBoard,
    busCockpitDash,
    busFrontPlate,
    gantrySign,
    shopSignTextures,
    billboardTextures,
    speedSignTexture,
    warningSignTexture,
    busStopSignTexture,
    terminalSignTexture,
    fuelStationSignTexture,
    crosswalkDecal,
    truckLivery,
    contactShadow,
    buildingFacade,
    brickFacade,
    buildingWindowEmissive,
    roadWetnessMask,
    cloudSprite,
    tinRoofBump,
    dispose() {
      roadColor.dispose();
      roadBump.dispose();
      grassColor.dispose();
      paddyField.dispose();
      busLivery.dispose();
      busRearFascia.dispose();
      busLedBoard.dispose();
      busCockpitDash.dispose();
      busFrontPlate.dispose();
      gantrySign.dispose();
      shopSignTextures.forEach((t) => t.dispose());
      billboardTextures.forEach((t) => t.dispose());
      speedSignTexture.dispose();
      warningSignTexture.dispose();
      busStopSignTexture.dispose();
      terminalSignTexture.dispose();
      fuelStationSignTexture.dispose();
      crosswalkDecal.dispose();
      truckLivery.dispose();
      contactShadow.dispose();
      buildingFacade.dispose();
      brickFacade.dispose();
      buildingWindowEmissive.dispose();
      roadWetnessMask.dispose();
      cloudSprite.dispose();
      tinRoofBump.dispose();
    },
  };
}
