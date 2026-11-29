import {
  DirectionalLight, Group, HemisphereLight, Mesh, MeshStandardMaterial,
  OrthographicCamera, Scene, TorusGeometry, WebGLRenderer
} from './vendor/three.module.min.js';

export function drawMealChart(container, grams, colors) {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('webgl2', { alpha: true, antialias: true });
  if (!context) return;

  const renderer = new WebGLRenderer({ canvas, context, alpha: true, antialias: true });
  const scene = new Scene();
  const camera = new OrthographicCamera(-2, 2, 2, -2, 0.1, 20);
  camera.position.z = 8;
  const ring = new Group();
  ring.rotation.set(0.65, -0.16, 0.18);
  scene.add(ring);

  const key = new DirectionalLight(0xffede3, 3);
  key.position.set(-3, 5, 6);
  scene.add(key, new HemisphereLight(0xffe7f2, 0x725176, 1.55));

  const addArc = (radius, thickness, angle, start, color, depth = 0) => {
    const arc = new Mesh(
      new TorusGeometry(radius, thickness, 18, Math.max(8, Math.ceil(18 * angle)), angle),
      new MeshStandardMaterial({ color, roughness: 0.34 })
    );
    arc.rotation.z = start;
    arc.position.z = depth;
    ring.add(arc);
  };

  const fullCircle = 2 * Math.PI;
  const total = grams.reduce((sum, value) => sum + value, 0);
  addArc(1.36, 0.18, fullCircle, 0, 0x48313f, -0.14);
  addArc(0.98, 0.018, fullCircle, 0, 0x946777);
  let start = Math.PI / 2;
  grams.forEach((value, index) => {
    if (!value) return;
    const angle = value / total * fullCircle;
    const gap = Math.min(0.065, angle * 0.25);
    addArc(1.36, 0.25, angle - gap, start - angle + gap / 2, colors[index]);
    start -= angle;
  });

  const resize = new ResizeObserver(() => {
    const size = container.clientWidth;
    if (!size || context.isContextLost()) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(size, size, false);
    renderer.render(scene, camera);
    container.classList.add('meal-chart-rendered');
  });
  const showFallback = () => container.classList.remove('meal-chart-rendered');
  canvas.addEventListener('webglcontextlost', showFallback);
  container.append(canvas);
  resize.observe(container);

  return () => {
    resize.disconnect();
    canvas.removeEventListener('webglcontextlost', showFallback);
    ring.children.forEach(({ geometry, material }) => {
      geometry.dispose();
      material.dispose();
    });
    renderer.dispose();
    renderer.forceContextLoss();
  };
}
