import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { Album } from '../data/catalog';
import { getThemeDef, type VeltThemeId } from '../data/themes';
import { audioEngine } from '../audio/audioEngine';

export type CarouselCameraPreset = 'showcase' | 'close' | 'overhead';

interface AlbumCarousel3DProps {
  albums: Album[];
  activeIndex: number;
  isPlaying: boolean;
  cameraPreset?: CarouselCameraPreset;
  vinylExposed?: boolean;
  compact?: boolean;
  onSelectIndex: (index: number) => void;
  onPlayAlbum: (album: Album) => void;
}

const _vec3 = new THREE.Vector3();
const _targetColor = new THREE.Color();
const _dummy = new THREE.Object3D();
const _barColor = new THREE.Color();
const _bgColor = new THREE.Color();
const _floorColor = new THREE.Color();

function readCurrentThemeId(): VeltThemeId {
  if (typeof document === 'undefined') return 'studio';
  const attr = document.documentElement.getAttribute('data-theme') as VeltThemeId | null;
  if (attr && ['studio', 'cobalt', 'vinyl', 'velvet', 'alabaster'].includes(attr)) return attr;
  return 'studio';
}

function createVinylGrooveTexture(): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  ctx.fillStyle = '#09090b';
  ctx.fillRect(0, 0, size, size);

  // High-density micro-grooves with realistic dead-wax gaps
  for (let r = 172; r < 504; r += 2.1) {
    const isBandGap = (r > 266 && r < 276) || (r > 358 && r < 368) || (r > 436 && r < 444);
    const shade = isBandGap ? 6 : 15 + Math.sin(r * 0.65) * 9 + (r % 5) * 1.4;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = `rgb(${shade}, ${shade}, ${shade + 4})`;
    ctx.lineWidth = isBandGap ? 2.4 : 1.05;
    ctx.stroke();
  }

  // Dual anisotropic rainbow-tinted specular wedges across the spinning surface
  const drawSheen = (angleDeg: number, alpha: number) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((angleDeg * Math.PI) / 180);
    const grad = ctx.createLinearGradient(0, -size * 0.5, 0, size * 0.5);
    grad.addColorStop(0, `rgba(255,255,255,0)`);
    grad.addColorStop(0.28, `rgba(195,215,255,${alpha * 0.5})`);
    grad.addColorStop(0.5, `rgba(255,255,255,${alpha})`);
    grad.addColorStop(0.72, `rgba(255,220,195,${alpha * 0.45})`);
    grad.addColorStop(1, `rgba(255,255,255,0)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, 502, -0.34, 0.34);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };
  drawSheen(28, 0.16);
  drawSheen(208, 0.13);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createVinylLabelTexture(album: Album): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  ctx.fillStyle = album.accentHex;
  ctx.fillRect(0, 0, size, size);

  // Subtle radial paper grain vignette
  const vignette = ctx.createRadialGradient(cx, cy, 40, cx, cy, 256);
  vignette.addColorStop(0, 'rgba(255,255,255,0.18)');
  vignette.addColorStop(0.72, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(0,0,0,0.42)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, size, size);

  // Crisp studio rings
  ctx.strokeStyle = 'rgba(18,18,22,0.42)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, 212, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, 188, 0, Math.PI * 2);
  ctx.stroke();

  // Printed label typography
  ctx.fillStyle = 'rgba(14,14,16,0.86)';
  ctx.textAlign = 'center';
  ctx.font = '800 30px sans-serif';
  ctx.fillText('VELT STUDIO', cx, 118);

  ctx.font = '700 22px sans-serif';
  ctx.fillText(album.title.slice(0, 18).toUpperCase(), cx, 368);

  ctx.font = '600 18px monospace';
  ctx.fillStyle = 'rgba(14,14,16,0.65)';
  ctx.fillText(`SIDE A · ${album.year}`, cx, 402);

  // Dark spindle hole
  ctx.fillStyle = '#0c0c0e';
  ctx.beginPath();
  ctx.arc(cx, cy, 22, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBackCoverTexture(album: Album): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, '#19191d');
  grad.addColorStop(1, '#0e0e11');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Accent top hairline
  ctx.fillStyle = album.accentHex;
  ctx.fillRect(42, 46, size - 84, 5);

  ctx.fillStyle = 'rgba(255,255,255,0.48)';
  ctx.font = '700 16px monospace';
  ctx.fillText(`VELT PRESSING · ${album.year} · ${album.genre.toUpperCase()}`, 42, 92);

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 34px sans-serif';
  ctx.fillText(album.title.slice(0, 22), 42, 146);

  ctx.fillStyle = 'rgba(255,255,255,0.68)';
  ctx.font = '500 22px sans-serif';
  ctx.fillText(album.artistName, 42, 180);

  // Minimalist pressing liner lines
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 4; i++) {
    const y = 248 + i * 44;
    ctx.beginPath();
    ctx.moveTo(42, y);
    ctx.lineTo(size - 42, y);
    ctx.stroke();

    ctx.fillStyle = 'rgba(255,255,255,0.34)';
    ctx.font = '600 15px monospace';
    ctx.fillText(`0${i + 1}  SIDE ${i < 2 ? 'A' : 'B'}`, 42, y - 10);
  }

  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.font = '600 14px monospace';
  ctx.fillText(`${album.label.toUpperCase()} · 180G AUDIOPHILE EDITION`, 42, 466);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createStudioFloorTexture(): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  // Subtle architectural radial studio rings
  for (let r = 80; r < 500; r += 52) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = r % 104 === 0 ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.06)';
    ctx.lineWidth = r % 104 === 0 ? 2 : 1;
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  return tex;
}

function createHaloGlowTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 16, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,255,255,0.92)');
  grad.addColorStop(0.32, 'rgba(255,255,255,0.36)');
  grad.addColorStop(0.68, 'rgba(255,255,255,0.08)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 12, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(0,0,0,0.68)');
  grad.addColorStop(0.45, 'rgba(0,0,0,0.28)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function AlbumCarousel3D({
  albums,
  activeIndex,
  isPlaying,
  cameraPreset = 'showcase',
  vinylExposed = true,
  compact = false,
  onSelectIndex,
  onPlayAlbum,
}: AlbumCarousel3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [contextLost, setContextLost] = useState(false);

  const stateRef = useRef({
    albums,
    activeIndex,
    isPlaying,
    cameraPreset,
    vinylExposed,
    onSelectIndex,
    onPlayAlbum,
  });

  useEffect(() => {
    stateRef.current = {
      albums,
      activeIndex,
      isPlaying,
      cameraPreset,
      vinylExposed,
      onSelectIndex,
      onPlayAlbum,
    };
  }, [albums, activeIndex, isPlaying, cameraPreset, vinylExposed, onSelectIndex, onPlayAlbum]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 260);
    const initialTheme = getThemeDef(readCurrentThemeId());

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        alpha: false,
      });
    } catch {
      setContextLost(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setClearColor(initialTheme.canvasBgHex, 1);

    container.appendChild(renderer.domElement);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.cursor = 'grab';

    const handleLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const handleRestored = () => setContextLost(false);
    renderer.domElement.addEventListener('webglcontextlost', handleLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleRestored);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(initialTheme.canvasBgHex);
    scene.fog = new THREE.FogExp2(initialTheme.canvasBgHex, initialTheme.canvasFogDensity);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(compact ? 35 : 32, width / height, 0.1, 80);
    camera.position.set(0, compact ? 0.92 : 1.05, compact ? 7.8 : 8.4);

    // Calibrated studio softbox lighting
    const hemi = new THREE.HemisphereLight(0xeef3ff, 0x16161d, 1.05);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff5e8, 2.5);
    keyLight.position.set(4.5, 6.8, 7.5);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 26;
      keyLight.shadow.camera.left = -8;
      keyLight.shadow.camera.right = 8;
      keyLight.shadow.camera.top = 6;
      keyLight.shadow.camera.bottom = -6;
      keyLight.shadow.bias = -0.0004;
      keyLight.shadow.normalBias = 0.025;
    }
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xa3c2ff, 1.05);
    fillLight.position.set(-6.5, 3.2, 4.0);
    scene.add(fillLight);

    const accentRim = new THREE.PointLight(0x1ed760, 22, 22, 1.45);
    accentRim.position.set(0, 1.4, -2.2);
    scene.add(accentRim);

    const floorBounce = new THREE.PointLight(0x1ed760, 10, 12, 1.8);
    floorBounce.position.set(0, -1.1, 3.2);
    scene.add(floorBounce);

    // Sculpted glossy studio floor with subtle brushed radial lines
    const floorTex = createStudioFloorTexture();
    const floorGeo = new THREE.CircleGeometry(22, 80);
    const floorMat = new THREE.MeshPhysicalMaterial({
      color: initialTheme.canvasFloorHex,
      roughnessMap: floorTex,
      roughness: 0.42,
      metalness: 0.32,
      clearcoat: 0.35,
      clearcoatRoughness: 0.45,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -1.62;
    floor.receiveShadow = !isSoftwareGl;
    scene.add(floor);

    // Brushed metallic plinth perimeter rings
    const outerRingGeo = new THREE.TorusGeometry(4.55, 0.016, 12, 128);
    const outerRingMat = new THREE.MeshStandardMaterial({
      color: 0x45474f,
      metalness: 0.92,
      roughness: 0.18,
      emissive: 0x1ed760,
      emissiveIntensity: 0.42,
    });
    const outerRing = new THREE.Mesh(outerRingGeo, outerRingMat);
    outerRing.rotation.x = Math.PI / 2;
    outerRing.position.y = -1.59;
    scene.add(outerRing);

    const innerRingGeo = new THREE.TorusGeometry(3.25, 0.008, 10, 96);
    const innerRingMat = new THREE.MeshStandardMaterial({
      color: 0x626570,
      metalness: 0.95,
      roughness: 0.22,
    });
    const innerRing = new THREE.Mesh(innerRingGeo, innerRingMat);
    innerRing.rotation.x = Math.PI / 2;
    innerRing.position.y = -1.6;
    scene.add(innerRing);

    // Luminous studio halo behind the focused hero album
    const haloTex = createHaloGlowTexture();
    const haloGeo = new THREE.PlaneGeometry(9.6, 7.6);
    const haloMat = new THREE.MeshBasicMaterial({
      map: haloTex,
      color: initialTheme.accent,
      transparent: true,
      opacity: 0.24,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const halo = new THREE.Mesh(haloGeo, haloMat);
    halo.position.set(0, 0.35, -0.8);
    scene.add(halo);

    // Grounded soft shadow pool beneath hero sleeve
    const shadowTex = createContactShadowTexture();
    const shadowPlaneGeo = new THREE.PlaneGeometry(6.8, 4.2);
    const shadowPlaneMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.65,
    });
    const shadowPlane = new THREE.Mesh(shadowPlaneGeo, shadowPlaneMat);
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.set(0.25, -1.605, 4.05);
    scene.add(shadowPlane);

    // Ambient floating studio dust motes
    const moteCount = isSoftwareGl ? 36 : 90;
    const motePositions = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      const ang = Math.random() * Math.PI * 2;
      const rad = 1.8 + Math.random() * 6.5;
      motePositions[i * 3] = Math.cos(ang) * rad;
      motePositions[i * 3 + 1] = -1.2 + Math.random() * 4.8;
      motePositions[i * 3 + 2] = Math.sin(ang) * rad;
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
    const moteMat = new THREE.PointsMaterial({
      color: 0xffffff,
      size: 0.045,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    });
    const motes = new THREE.Points(moteGeo, moteMat);
    scene.add(motes);

    // Sleek rear-horizon audio-reactive visualizer bars (kept clear of foreground covers)
    const barCount = 44;
    const barGeo = new THREE.BoxGeometry(0.055, 1, 0.055);
    const barMat = new THREE.MeshStandardMaterial({
      color: 0x2fd47e,
      metalness: 0.85,
      roughness: 0.22,
      emissive: 0x1ed760,
      emissiveIntensity: 0.35,
    });
    const eqRing = new THREE.InstancedMesh(barGeo, barMat, barCount);
    eqRing.frustumCulled = false;
    scene.add(eqRing);

    // Shared sculpted sleeve geometries (7-part assembly)
    const texLoader = new THREE.TextureLoader();
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const vinylGrooveTex = createVinylGrooveTexture();

    const jacketGeo = new THREE.BoxGeometry(2.5, 2.5, 0.11);
    const rimFrameGeo = new THREE.BoxGeometry(2.54, 2.54, 0.025);
    const artGeo = new THREE.PlaneGeometry(2.44, 2.44);
    const spineGeo = new THREE.BoxGeometry(0.055, 2.52, 0.125);
    const discGeo = new THREE.CylinderGeometry(1.17, 1.17, 0.024, 72);
    const discRimGeo = new THREE.TorusGeometry(1.17, 0.014, 12, 72);
    const labelGeo = new THREE.CylinderGeometry(0.41, 0.41, 0.03, 44);
    const spindleGeo = new THREE.TorusGeometry(0.055, 0.013, 10, 28);

    const jacketMat = new THREE.MeshStandardMaterial({
      color: 0x16161a,
      roughness: 0.72,
      metalness: 0.18,
    });
    const rimFrameMat = new THREE.MeshStandardMaterial({
      color: 0x565963,
      roughness: 0.24,
      metalness: 0.92,
    });
    const spineMat = new THREE.MeshStandardMaterial({
      color: 0x3b3d46,
      roughness: 0.22,
      metalness: 0.94,
    });
    const vinylMat = new THREE.MeshPhysicalMaterial({
      color: 0x121216,
      map: vinylGrooveTex,
      roughness: 0.2,
      metalness: 0.68,
      clearcoat: 1.0,
      clearcoatRoughness: 0.14,
      reflectivity: 0.9,
    });
    const discRimMat = new THREE.MeshStandardMaterial({
      color: 0x2a2a32,
      roughness: 0.18,
      metalness: 0.85,
    });
    const spindleMat = new THREE.MeshStandardMaterial({
      color: 0xe6e9f0,
      roughness: 0.15,
      metalness: 0.98,
    });

    interface SleeveRig {
      group: THREE.Group;
      vinylGroup: THREE.Group;
      hitMesh: THREE.Mesh;
      accentRingMat: THREE.MeshStandardMaterial;
      index: number;
    }

    const carouselRoot = new THREE.Group();
    scene.add(carouselRoot);

    const sleeveRigs: SleeveRig[] = [];
    const hitTargets: THREE.Mesh[] = [];
    const disposables: Array<{ dispose: () => void }> = [
      floorTex,
      floorGeo,
      floorMat,
      outerRingGeo,
      outerRingMat,
      innerRingGeo,
      innerRingMat,
      haloTex,
      haloGeo,
      haloMat,
      shadowTex,
      shadowPlaneGeo,
      shadowPlaneMat,
      moteGeo,
      moteMat,
      barGeo,
      barMat,
      vinylGrooveTex,
      jacketGeo,
      rimFrameGeo,
      artGeo,
      spineGeo,
      discGeo,
      discRimGeo,
      labelGeo,
      spindleGeo,
      jacketMat,
      rimFrameMat,
      spineMat,
      vinylMat,
      discRimMat,
      spindleMat,
      envTex,
    ];

    stateRef.current.albums.forEach((album, idx) => {
      const group = new THREE.Group();
      group.userData.albumIndex = idx;

      // 1. Thick rigid record jacket body
      const jacket = new THREE.Mesh(jacketGeo, jacketMat);
      jacket.castShadow = !isSoftwareGl;
      jacket.receiveShadow = !isSoftwareGl;
      group.add(jacket);

      // 2. Sculpted brushed metallic edge collar around jacket
      const rimFrame = new THREE.Mesh(rimFrameGeo, rimFrameMat);
      rimFrame.position.z = 0.032;
      group.add(rimFrame);

      // 3. Front high-gloss gallery sleeve artwork
      const artTex = texLoader.load(album.coverImage);
      artTex.colorSpace = THREE.SRGBColorSpace;
      artTex.anisotropy = maxAniso;
      disposables.push(artTex);

      const artMat = new THREE.MeshPhysicalMaterial({
        map: artTex,
        roughness: 0.28,
        metalness: 0.06,
        clearcoat: 0.52,
        clearcoatRoughness: 0.26,
      });
      disposables.push(artMat);

      const artMesh = new THREE.Mesh(artGeo, artMat);
      artMesh.position.z = 0.058;
      group.add(artMesh);

      // 4. Custom printed back-cover liner jacket texture
      const backTex = createBackCoverTexture(album);
      backTex.anisotropy = maxAniso;
      const backMat = new THREE.MeshStandardMaterial({
        map: backTex,
        roughness: 0.62,
        metalness: 0.12,
      });
      disposables.push(backTex, backMat);
      const backMesh = new THREE.Mesh(artGeo, backMat);
      backMesh.position.z = -0.058;
      backMesh.rotation.y = Math.PI;
      group.add(backMesh);

      // 5. Brushed anodized spine strip with subtle album accent line
      const spine = new THREE.Mesh(spineGeo, spineMat);
      spine.position.x = -1.25;
      group.add(spine);

      const accentRingMat = new THREE.MeshStandardMaterial({
        color: album.accentHex,
        emissive: album.accentHex,
        emissiveIntensity: 0.25,
        roughness: 0.35,
        metalness: 0.6,
      });
      disposables.push(accentRingMat);
      const accentEdgeGeo = new THREE.BoxGeometry(0.02, 2.48, 0.13);
      disposables.push(accentEdgeGeo);
      const accentEdge = new THREE.Mesh(accentEdgeGeo, accentRingMat);
      accentEdge.position.set(-1.265, 0, 0);
      group.add(accentEdge);

      // 6. Heavyweight 180g grooved vinyl disc + rounded rim + printed label
      const vinylGroup = new THREE.Group();
      vinylGroup.position.set(0.24, 0, -0.01);

      const disc = new THREE.Mesh(discGeo, vinylMat);
      disc.rotation.x = Math.PI / 2;
      disc.castShadow = !isSoftwareGl;
      vinylGroup.add(disc);

      const discRim = new THREE.Mesh(discRimGeo, discRimMat);
      vinylGroup.add(discRim);

      const labelTex = createVinylLabelTexture(album);
      labelTex.anisotropy = maxAniso;
      const labelMat = new THREE.MeshStandardMaterial({
        map: labelTex,
        roughness: 0.55,
        metalness: 0.08,
      });
      disposables.push(labelTex, labelMat);
      const label = new THREE.Mesh(labelGeo, labelMat);
      label.rotation.x = Math.PI / 2;
      vinylGroup.add(label);

      // 7. Brushed titanium center spindle ring
      const spindle = new THREE.Mesh(spindleGeo, spindleMat);
      spindle.position.z = 0.017;
      vinylGroup.add(spindle);

      group.add(vinylGroup);

      // Raycast hit proxy
      const hitMesh = new THREE.Mesh(jacketGeo, jacketMat);
      hitMesh.visible = false;
      hitMesh.layers.set(1);
      hitMesh.userData.albumIndex = idx;
      group.add(hitMesh);
      hitTargets.push(hitMesh);

      carouselRoot.add(group);
      sleeveRigs.push({
        group,
        vinylGroup,
        hitMesh,
        accentRingMat,
        index: idx,
      });
    });

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Raycasting & pointer interaction
    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    const pointerNdc = new THREE.Vector2();
    let isDragging = false;
    let dragStartX = 0;
    let dragDelta = 0;
    let pointerDownTime = 0;
    let carouselAngle = 0;
    let hoverParallaxX = 0;
    let hoverParallaxY = 0;
    const count = sleeveRigs.length;
    const stepAngle = (Math.PI * 2) / count;
    const radius = compact ? 3.85 : 4.25;

    const getShortestAngle = (current: number, target: number) => {
      let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
      if (diff < -Math.PI) diff += Math.PI * 2;
      return diff;
    };

    const onPointerDown = (e: PointerEvent) => {
      isDragging = true;
      dragStartX = e.clientX;
      dragDelta = 0;
      pointerDownTime = performance.now();
      renderer.domElement.style.cursor = 'grabbing';
    };

    const onPointerMove = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      hoverParallaxX = ((e.clientX - rect.left) / rect.width - 0.5) * 0.45;
      hoverParallaxY = ((e.clientY - rect.top) / rect.height - 0.5) * -0.24;

      if (isDragging) {
        dragDelta = e.clientX - dragStartX;
        if (Math.abs(dragDelta) > 48) {
          const dir = dragDelta > 0 ? -1 : 1;
          const next = (stateRef.current.activeIndex + dir + count) % count;
          stateRef.current.onSelectIndex(next);
          dragStartX = e.clientX;
          dragDelta = 0;
        }
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      const clickElapsed = performance.now() - pointerDownTime;
      const moved = Math.abs(e.clientX - dragStartX);
      isDragging = false;
      renderer.domElement.style.cursor = 'grab';

      if (clickElapsed < 280 && moved < 10) {
        const rect = renderer.domElement.getBoundingClientRect();
        pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointerNdc, camera);
        const hits = raycaster.intersectObjects(hitTargets, false);
        if (hits.length > 0) {
          const hitIndex = hits[0].object.userData.albumIndex as number;
          if (hitIndex === stateRef.current.activeIndex) {
            stateRef.current.onPlayAlbum(stateRef.current.albums[hitIndex]);
          } else {
            stateRef.current.onSelectIndex(hitIndex);
          }
        }
      }
    };

    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY) && Math.abs(e.deltaX) > 22) {
        e.preventDefault();
        const dir = e.deltaX > 0 ? 1 : -1;
        stateRef.current.onSelectIndex((stateRef.current.activeIndex + dir + count) % count);
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('wheel', onWheel, { passive: false });

    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      const w = Math.max(container.clientWidth, 280);
      const h = Math.max(container.clientHeight, 240);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    let disposed = false;
    let frameId = 0;
    let lastTime = performance.now();
    let elapsed = 0;
    const currentAccent = new THREE.Color(stateRef.current.albums[stateRef.current.activeIndex]?.accentHex || '#1ed760');

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      elapsed += dt;

      const themeDef = getThemeDef(readCurrentThemeId());
      const isLight = themeDef.mode === 'light';
      _bgColor.setHex(themeDef.canvasBgHex);
      _floorColor.setHex(themeDef.canvasFloorHex);

      if (scene.background instanceof THREE.Color) {
        scene.background.lerp(_bgColor, 1 - Math.exp(-5 * dt));
      }
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.lerp(_bgColor, 1 - Math.exp(-5 * dt));
        scene.fog.density = themeDef.canvasFogDensity;
      }
      floorMat.color.lerp(_floorColor, 1 - Math.exp(-5 * dt));
      moteMat.color.setHex(isLight ? 0x333338 : 0xffffff);
      moteMat.opacity = isLight ? 0.16 : 0.34;
      shadowPlaneMat.opacity = isLight ? 0.28 : 0.65;
      renderer.setClearColor(scene.background as THREE.Color, 1);

      const { activeIndex: targetIdx, albums: curAlbums, isPlaying: playing, cameraPreset: preset, vinylExposed: expose } =
        stateRef.current;

      const energy = audioEngine.getEnergyLevel();
      const freq = audioEngine.getFrequencyData();

      const desiredAngle = -targetIdx * stepAngle;
      carouselAngle += getShortestAngle(carouselAngle, desiredAngle) * (1 - Math.exp(-7.5 * dt));

      const activeAlb = curAlbums[targetIdx];
      if (activeAlb) {
        _targetColor.set(activeAlb.accentHex);
        currentAccent.lerp(_targetColor, 1 - Math.exp(-5 * dt));
        accentRim.color.copy(currentAccent);
        accentRim.intensity = (isLight ? 14 : 22) + energy * 24 + (playing ? 4 : 0);
        floorBounce.color.copy(currentAccent);
        floorBounce.intensity = (isLight ? 4 : 10) + energy * 14;
        outerRingMat.emissive.copy(currentAccent);
        outerRingMat.emissiveIntensity = 0.28 + energy * 0.85;
        haloMat.color.copy(currentAccent);
        haloMat.opacity = isLight ? 0.14 : 0.2 + energy * 0.24;
        barMat.color.copy(currentAccent);
        barMat.emissive.copy(currentAccent);
        barMat.emissiveIntensity = 0.28 + energy * 0.9;
      }

      // Gently drift studio dust motes
      motes.rotation.y = elapsed * 0.028;

      // Position sculpted floating vinyl sleeves around elliptical gallery arc
      for (let i = 0; i < count; i++) {
        const rig = sleeveRigs[i];
        const ang = carouselAngle + i * stepAngle;
        const sinA = Math.sin(ang);
        const cosA = Math.cos(ang);
        const focus = Math.max(0, cosA);
        const isCurrent = i === targetIdx;

        const targetX = sinA * radius;
        const targetZ = cosA * radius - (1 - focus) * 1.45;
        const bob = Math.sin(elapsed * 1.25 + i * 1.15) * 0.07 + (isCurrent ? energy * 0.18 : 0);
        const targetY = (isCurrent ? 0.28 : -0.18) + bob;
        const targetScale = isCurrent ? (compact ? 1.16 : 1.22) : 0.72 + focus * 0.14;

        rig.group.position.x = THREE.MathUtils.damp(rig.group.position.x, targetX, 8, dt);
        rig.group.position.y = THREE.MathUtils.damp(rig.group.position.y, targetY, 8, dt);
        rig.group.position.z = THREE.MathUtils.damp(rig.group.position.z, targetZ, 8, dt);
        rig.group.scale.setScalar(THREE.MathUtils.damp(rig.group.scale.x, targetScale, 8, dt));

        // Subtle gallery presentation yaw & pitch
        rig.group.rotation.y = THREE.MathUtils.damp(rig.group.rotation.y, isCurrent ? -0.14 + hoverParallaxX * 0.25 : -sinA * 0.65, 7, dt);
        rig.group.rotation.x = THREE.MathUtils.damp(rig.group.rotation.x, isCurrent ? -0.05 + hoverParallaxY * 0.2 : 0.03, 7, dt);

        rig.accentRingMat.emissiveIntensity = isCurrent ? 0.8 + energy * 1.1 : 0.1;

        // Smooth vinyl record slide out from right opening
        const targetVinylX = isCurrent && expose ? (playing ? 1.14 : 0.72) : 0.04;
        rig.vinylGroup.position.x = THREE.MathUtils.damp(rig.vinylGroup.position.x, targetVinylX, 5.5, dt);
        if (isCurrent && playing) {
          rig.vinylGroup.rotation.z -= dt * 1.18;
        }
      }

      // Elegant rear-arc audio-reactive visualizer bars (leaves foreground unobstructed)
      for (let i = 0; i < barCount; i++) {
        const arc = Math.PI + (i / Math.max(1, barCount - 1)) * Math.PI; // rear semicircle only
        const x = Math.cos(arc) * 4.75;
        const z = Math.sin(arc) * 4.75;
        const bin = freq[i % Math.max(1, Math.min(36, freq.length))] / 255;
        const idle = 0.08 + Math.sin(elapsed * 2.0 + i * 0.4) * 0.035;
        const h = playing ? 0.12 + bin * 1.55 : idle;
        _dummy.position.set(x, -1.6 + h / 2, z);
        _dummy.rotation.set(0, -arc, 0);
        _dummy.scale.set(1, h, 1);
        _dummy.updateMatrix();
        eqRing.setMatrixAt(i, _dummy.matrix);
        _barColor.copy(currentAccent).multiplyScalar(0.55 + bin * 0.85);
        eqRing.setColorAt(i, _barColor);
      }
      eqRing.instanceMatrix.needsUpdate = true;
      if (eqRing.instanceColor) eqRing.instanceColor.needsUpdate = true;

      // Keep glow halo gently breathing behind the focused hero album
      halo.position.x = hoverParallaxX * 0.8;
      halo.scale.setScalar(1 + energy * 0.12);

      // Camera choreography
      if (preset === 'close') {
        _vec3.set(hoverParallaxX * 0.9, 0.56 + hoverParallaxY * 0.45, compact ? 6.5 : 6.9);
      } else if (preset === 'overhead') {
        _vec3.set(hoverParallaxX * 1.1, 4.4 + hoverParallaxY * 0.35, compact ? 7.6 : 8.1);
      } else {
        _vec3.set(hoverParallaxX, (compact ? 0.92 : 1.05) + hoverParallaxY, compact ? 8.1 : 8.85);
      }

      camera.position.x = THREE.MathUtils.damp(camera.position.x, _vec3.x, 4.5, dt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, _vec3.y, 4.5, dt);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, _vec3.z, 4.5, dt);
      camera.lookAt(0.16, preset === 'overhead' ? -0.35 : 0.15, 2.25);

      renderer.render(scene, camera);

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('wheel', onWheel);
      renderer.domElement.removeEventListener('webglcontextlost', handleLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleRestored);
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [compact]);

  const activeAlbum = albums[activeIndex] || albums[0];

  if (contextLost) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center bg-[#141414] rounded-xl p-6 text-center">
        <img
          src={activeAlbum.coverImage}
          alt={activeAlbum.title}
          referrerPolicy="no-referrer"
          className="w-48 h-48 rounded-lg object-cover velt-shadow-heavy mb-4"
        />
        <p className="text-lg font-bold">{activeAlbum.title}</p>
        <p className="text-sm text-[#b3b3b3]">{activeAlbum.artistName}</p>
      </div>
    );
  }

  return <div ref={mountRef} className="w-full h-full select-none touch-pan-y" aria-label="3D Floating Album Carousel" />;
}
