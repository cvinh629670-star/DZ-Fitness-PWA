import {
  DirectionalLight, ExtrudeGeometry, Group, HemisphereLight, Mesh, MeshStandardMaterial,
  OrthographicCamera, Path, Scene, Shape, WebGLRenderer
} from './vendor/three.module.min.js';

const innerRadius = 1.03;
const outerRadius = 1.59;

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

export function drawMealChart(container, segments) {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('webgl2', { alpha: true, antialias: true });
  if (!context) return;

  const renderer = new WebGLRenderer({ canvas, context, alpha: true, antialias: true });
  const scene = new Scene();
  const camera = new OrthographicCamera(-1.9, 1.9, 1.9, -1.9, 0.1, 20);
  camera.position.z = 8;
  const ring = new Group();
  ring.rotation.set(0.55, -0.08, 0);
  scene.add(ring);

  const key = new DirectionalLight(0xffeee8, 2.5);
  key.position.set(-3, 5, 7);
  const fill = new DirectionalLight(0xd5d6ff, 0.68);
  fill.position.set(3, -2, 3);
  scene.add(key, fill, new HemisphereLight(0xf9edff, 0x796486, 0.94));

  const addSegment = (start, end, color, depth, z) => {
    // Limit the bevel on narrow slices so the ends stay inside the gap.
    const bevel = Math.min(0.042, (end - start) * Math.PI / 180 * innerRadius / 12);
    const segment = new Mesh(
      new ExtrudeGeometry(ringShape(start, end), {
        depth, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3,
        curveSegments: Math.max(4, Math.ceil((end - start) / 9))
      }),
      new MeshStandardMaterial({ color, roughness: 0.56, metalness: 0.05 })
    );
    segment.position.z = z;
    ring.add(segment);
  };

  addSegment(0, 360, 0x372b3d, 0.09, -0.18);
  segments.forEach(({ start, end, color }) => addSegment(start, end, color, 0.18, 0));

  const render = () => {
    const size = container.clientWidth;
    if (!size || context.isContextLost()) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(size, size, false);
    renderer.render(scene, camera);
    container.classList.add('meal-chart-rendered');
  };
  const resize = new ResizeObserver(render);
  const showFallback = event => {
    event.preventDefault();
    container.classList.remove('meal-chart-rendered');
  };
  canvas.addEventListener('webglcontextlost', showFallback);
  canvas.addEventListener('webglcontextrestored', render);
  container.append(canvas);
  resize.observe(container);

  return () => {
    resize.disconnect();
    canvas.removeEventListener('webglcontextlost', showFallback);
    canvas.removeEventListener('webglcontextrestored', render);
    ring.children.forEach(({ geometry, material }) => {
      geometry.dispose();
      material.dispose();
    });
    renderer.dispose();
    renderer.forceContextLoss();
    canvas.remove();
    container.classList.remove('meal-chart-rendered');
  };
}
