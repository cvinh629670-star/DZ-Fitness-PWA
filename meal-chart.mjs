import {
  ACESFilmicToneMapping, CanvasTexture, DirectionalLight, EquirectangularReflectionMapping,
  ExtrudeGeometry, Group, HemisphereLight, Mesh, MeshPhysicalMaterial, MeshStandardMaterial,
  OrthographicCamera, Path, PMREMGenerator, Scene, Shape, SRGBColorSpace, TorusGeometry, WebGLRenderer
} from './vendor/three.module.min.js';

const innerRadius = 1.03;
const outerRadius = 1.59;
const baseTilt = { x: 0.54, y: -0.1, z: 0 };

function ringShape(start, end) {
  const shape = new Shape();
  if (start === 0 && end === 360) {
    shape.absarc(0, 0, outerRadius, 0, 2 * Math.PI, false);
    const hole = new Path();
    hole.absarc(0, 0, innerRadius, 0, 2 * Math.PI, true);
    shape.holes.push(hole);
    return shape;
  }

  const from = (90 - start) * Math.PI / 180;
  const to = (90 - end) * Math.PI / 180;
  shape.absarc(0, 0, outerRadius, from, to, true);
  shape.absarc(0, 0, innerRadius, to, from, false);
  shape.closePath();
  return shape;
}

function createStudioEnvironment(renderer) {
  const envCanvas = document.createElement('canvas');
  envCanvas.width = 128;
  envCanvas.height = 64;
  const ctx = envCanvas.getContext('2d');
  if (!ctx) return null;

  const bg = ctx.createLinearGradient(0, 0, 0, 64);
  bg.addColorStop(0, '#2a2429');
  bg.addColorStop(0.55, '#121116');
  bg.addColorStop(1, '#09090b');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 128, 64);

  const overhead = ctx.createRadialGradient(54, 14, 2, 54, 14, 42);
  overhead.addColorStop(0, 'rgba(255, 244, 247, 0.95)');
  overhead.addColorStop(0.45, 'rgba(255, 210, 224, 0.35)');
  overhead.addColorStop(1, 'rgba(255, 210, 224, 0)');
  ctx.fillStyle = overhead;
  ctx.fillRect(0, 0, 128, 64);

  const coolFill = ctx.createRadialGradient(104, 34, 2, 104, 34, 30);
  coolFill.addColorStop(0, 'rgba(198, 224, 245, 0.48)');
  coolFill.addColorStop(1, 'rgba(198, 224, 245, 0)');
  ctx.fillStyle = coolFill;
  ctx.fillRect(0, 0, 128, 64);

  const envTex = new CanvasTexture(envCanvas);
  envTex.colorSpace = SRGBColorSpace;
  envTex.mapping = EquirectangularReflectionMapping;

  const pmrem = new PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envRT = pmrem.fromEquirectangular(envTex);
  envTex.dispose();
  pmrem.dispose();
  return envRT;
}

export function drawMealChart(container, segments) {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('webgl2', { alpha: true, antialias: true });
  if (!context) return;

  const renderer = new WebGLRenderer({ canvas, context, alpha: true, antialias: true });
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.outputColorSpace = SRGBColorSpace;

  const scene = new Scene();
  const envRT = createStudioEnvironment(renderer);
  if (envRT) scene.environment = envRT.texture;

  const camera = new OrthographicCamera(-1.92, 1.92, 1.92, -1.92, 0.1, 20);
  camera.position.z = 8;

  const ring = new Group();
  ring.rotation.set(baseTilt.x, baseTilt.y, baseTilt.z);
  scene.add(ring);

  const key = new DirectionalLight(0xfff3ef, 2.05);
  key.position.set(-3, 5, 7);
  const fill = new DirectionalLight(0xd4ddf4, 0.72);
  fill.position.set(3.5, -2.5, 4);
  const rim = new DirectionalLight(0xffc9d7, 0.85);
  rim.position.set(0, 4, -5);
  scene.add(key, fill, rim, new HemisphereLight(0xf9eef3, 0x322b36, 0.72));

  const chassis = new Mesh(
    new ExtrudeGeometry(ringShape(0, 360), {
      depth: 0.08, bevelSize: 0.022, bevelThickness: 0.022, bevelSegments: 3, curveSegments: 48
    }),
    new MeshStandardMaterial({ color: 0x1a181e, roughness: 0.72, metalness: 0.16, envMapIntensity: 0.65 })
  );
  chassis.position.z = -0.16;
  ring.add(chassis);

  const collar = new Mesh(
    new TorusGeometry(innerRadius - 0.032, 0.018, 16, 72),
    new MeshStandardMaterial({ color: 0x4b4047, roughness: 0.34, metalness: 0.58, envMapIntensity: 1.0 })
  );
  collar.position.z = 0.045;
  ring.add(collar);

  const addSegment = (start, end, color, depth, z, isPlaceholder = false) => {
    const bevel = Math.min(0.042, (end - start) * Math.PI / 180 * innerRadius / 12);
    const material = isPlaceholder
      ? new MeshStandardMaterial({ color, roughness: 0.52, metalness: 0.18, envMapIntensity: 0.75 })
      : new MeshPhysicalMaterial({
        color,
        roughness: 0.34,
        metalness: 0.08,
        clearcoat: 0.45,
        clearcoatRoughness: 0.25,
        envMapIntensity: 0.92
      });
    const segment = new Mesh(
      new ExtrudeGeometry(ringShape(start, end), {
        depth, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3,
        curveSegments: Math.max(4, Math.ceil((end - start) / 8))
      }),
      material
    );
    segment.position.z = z;
    ring.add(segment);
  };

  if (segments.length) {
    segments.forEach(({ start, end, color }) => addSegment(start, end, color, 0.19, 0));
  } else {
    [[4, 116], [124, 236], [244, 356]].forEach(([s, e]) => addSegment(s, e, 0x26232b, 0.14, -0.02, true));
  }

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let pointerX = 0;
  let pointerY = 0;
  let currentX = baseTilt.x;
  let currentY = baseTilt.y;
  let currentZ = baseTilt.z;
  let startTime = performance.now();
  let visible = true;
  let rafId = 0;
  let disposed = false;

  const renderFrame = (now = performance.now()) => {
    if (disposed || !container.clientWidth || context.isContextLost()) return;
    if (!reducedMotion.matches) {
      const elapsed = (now - startTime) * 0.001;
      const intro = Math.min(1, elapsed / 0.55);
      const ease = 1 - Math.pow(1 - intro, 3);
      const swayX = Math.cos(elapsed * 0.7) * 0.016;
      const swayY = Math.sin(elapsed * 0.85) * 0.026;
      const targetX = baseTilt.x + pointerY * 0.22 + swayX + (1 - ease) * 0.24;
      const targetY = baseTilt.y + pointerX * 0.28 + swayY;
      const targetZ = baseTilt.z + (1 - ease) * -0.14;
      currentX += (targetX - currentX) * 0.14;
      currentY += (targetY - currentY) * 0.14;
      currentZ += (targetZ - currentZ) * 0.14;
      ring.rotation.set(currentX, currentY, currentZ);
      ring.scale.setScalar(0.94 + 0.06 * ease);
    } else {
      ring.rotation.set(baseTilt.x, baseTilt.y, baseTilt.z);
      ring.scale.setScalar(1);
    }
    renderer.render(scene, camera);
    container.classList.add('meal-chart-rendered');
  };

  const loop = now => {
    rafId = 0;
    if (disposed || !visible || reducedMotion.matches) return;
    renderFrame(now);
    rafId = requestAnimationFrame(loop);
  };

  const startLoop = () => {
    if (!rafId && visible && !reducedMotion.matches && !disposed) {
      rafId = requestAnimationFrame(loop);
    }
  };

  const stopLoop = () => {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  };

  const handleResize = () => {
    const size = container.clientWidth;
    if (!size || context.isContextLost()) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(size, size, false);
    renderFrame();
  };

  const onPointerMove = event => {
    const rect = container.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    pointerX = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
    pointerY = ((event.clientY - rect.top) / rect.height - 0.5) * 2;
  };

  const onPointerLeave = () => {
    pointerX = 0;
    pointerY = 0;
  };

  const resize = new ResizeObserver(handleResize);
  const visibility = new IntersectionObserver(([entry]) => {
    visible = Boolean(entry?.isIntersecting);
    if (visible) {
      renderFrame();
      startLoop();
    } else {
      stopLoop();
    }
  }, { threshold: 0.05 });

  const showFallback = event => {
    event.preventDefault();
    stopLoop();
    container.classList.remove('meal-chart-rendered');
  };

  const restoreContext = () => {
    handleResize();
    startLoop();
  };

  const onMotionChange = () => {
    if (reducedMotion.matches) {
      stopLoop();
      renderFrame();
    } else if (visible) {
      startTime = performance.now();
      startLoop();
    }
  };

  canvas.addEventListener('webglcontextlost', showFallback);
  canvas.addEventListener('webglcontextrestored', restoreContext);
  container.addEventListener('pointermove', onPointerMove);
  container.addEventListener('pointerleave', onPointerLeave);
  reducedMotion.addEventListener('change', onMotionChange);
  container.append(canvas);
  resize.observe(container);
  visibility.observe(container);
  handleResize();
  startLoop();

  return () => {
    disposed = true;
    stopLoop();
    resize.disconnect();
    visibility.disconnect();
    canvas.removeEventListener('webglcontextlost', showFallback);
    canvas.removeEventListener('webglcontextrestored', restoreContext);
    container.removeEventListener('pointermove', onPointerMove);
    container.removeEventListener('pointerleave', onPointerLeave);
    reducedMotion.removeEventListener('change', onMotionChange);
    ring.children.forEach(({ geometry, material }) => {
      geometry.dispose();
      material.dispose();
    });
    envRT?.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    canvas.remove();
    container.classList.remove('meal-chart-rendered');
  };
}
