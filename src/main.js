import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import './style.css';

const $ = (id) => document.getElementById(id);
const viewport = $('viewport');
try {
  window.screen?.orientation?.lock?.('landscape').catch(() => {});
  window.cordova?.plugins?.screenOrientation?.setOrientation?.('landscape');
} catch (error) { console.info('Landscape lock follows Android config.', error); }

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x7ba4d3);
scene.fog = new THREE.Fog(0x7ba4d3, 25, 75);
const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 500);
camera.position.set(6.3, 4.4, 7.5);
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.setClearColor(0x7ba4d3, 1);
renderer.domElement.setAttribute('aria-label', 'Visor 3D interactivo');
viewport.appendChild(renderer.domElement);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.target.set(0, 0.6, 0);
controls.minDistance = 1.5;
controls.maxDistance = 45;
controls.maxPolarAngle = Math.PI * 0.49;

scene.add(new THREE.HemisphereLight(0xe5efff, 0x34313a, 2.1));
const sun = new THREE.DirectionalLight(0xfff1d8, 3.1);
sun.position.set(4, 8, 5);
scene.add(sun);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(28, 20), new THREE.MeshStandardMaterial({ color: 0x111216, roughness: 0.96 }));
ground.name = 'road 1';
ground.rotation.x = -Math.PI / 2;
ground.position.y = -0.035;
scene.add(ground);
const grid = new THREE.GridHelper(24, 24, 0xa1a8b4, 0x51565f);
grid.position.y = -0.02;
scene.add(grid);
scene.add(new THREE.AxesHelper(1.4));

const objects = [];
let selected = null;
let serial = 0;
let activeTool = 'translate';
let isPlaying = false;
let savedEditorCamera = null;
const selectionBox = new THREE.BoxHelper(new THREE.Object3D(), 0x8fb9ff);
selectionBox.visible = false;
scene.add(selectionBox);
const transformControls = new TransformControls(camera, renderer.domElement);
transformControls.setMode(activeTool);
transformControls.setSpace('world');
transformControls.setSize(0.85);
scene.add(transformControls.getHelper());
transformControls.addEventListener('dragging-changed', (event) => { controls.enabled = !event.value && !isPlaying; });
transformControls.addEventListener('objectChange', () => { if (selected) updateInspector(); });

function addPrimitive(kind = 'box', name) {
  let geometry;
  let color = 0x8b91ff;
  if (kind === 'sphere') { geometry = new THREE.SphereGeometry(0.55, 24, 16); color = 0xa28cff; }
  else if (kind === 'plane') { geometry = new THREE.BoxGeometry(1.6, 0.1, 1.6); color = 0x9da7b5; }
  else geometry = new THREE.BoxGeometry(0.9, 0.9, 0.9);
  const object = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, roughness: 0.42, metalness: 0.08 }));
  object.name = name || `${kind === 'sphere' ? 'Sphere' : kind === 'plane' ? 'Plane' : 'Cube'} ${++serial}`;
  object.position.set(0, kind === 'plane' ? 0.05 : 0.45, 0);
  object.userData.kind = kind;
  object.castShadow = true;
  object.receiveShadow = true;
  scene.add(object);
  objects.push(object);
  choose(object);
  return object;
}
function addMarker(kind, name, position, color) {
  const marker = new THREE.Group();
  marker.name = name;
  marker.userData.kind = kind;
  marker.position.set(...position);
  const geometry = kind === 'light' ? new THREE.SphereGeometry(0.14, 14, 8) : new THREE.BoxGeometry(0.28, 0.18, 0.18);
  const icon = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color }));
  marker.add(icon);
  scene.add(marker);
  objects.push(marker);
  return marker;
}
function updateInspector() {
  if (!selected) return;
  $('selectedName').textContent = selected.name || 'Model';
  $('posX').value = selected.position.x.toFixed(2);
  $('posY').value = selected.position.y.toFixed(2);
  $('posZ').value = selected.position.z.toFixed(2);
  $('rotX').value = THREE.MathUtils.radToDeg(selected.rotation.x).toFixed(0);
  $('rotY').value = THREE.MathUtils.radToDeg(selected.rotation.y).toFixed(0);
  $('rotZ').value = THREE.MathUtils.radToDeg(selected.rotation.z).toFixed(0);
  $('scaleX').value = selected.scale.x.toFixed(2);
  $('scaleY').value = selected.scale.y.toFixed(2);
  $('scaleZ').value = selected.scale.z.toFixed(2);
  selectionBox.setFromObject(selected);
}
function choose(object) {
  selected = object;
  refreshList();
  if (!object) {
    transformControls.detach();
    selectionBox.visible = false;
    $('selectedName').textContent = 'Properties';
    return;
  }
  updateInspector();
  selectionBox.visible = true;
  if (!isPlaying) transformControls.attach(object);
  else transformControls.detach();
}
function refreshList() {
  const list = $('objectList');
  if (!list) return;
  list.replaceChildren();
  for (const object of objects) {
    const button = document.createElement('button');
    button.className = `object-row${selected === object ? ' selected' : ''}`;
    const icon = object.userData.kind === 'light' ? '☼' : object.userData.kind === 'camera' ? '▣' : object.userData.kind === 'model' ? '◉' : '◈';
    button.textContent = `${icon}  ${object.name || 'Model'}`;
    button.onclick = () => { choose(object); $('inspector').classList.add('open'); };
    list.append(button);
  }
}
function toast(text) {
  const target = $('toast');
  target.textContent = text;
  target.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => target.classList.remove('show'), 1900);
}
function setTool(mode) {
  activeTool = mode;
  transformControls.setMode(mode);
  if (selected && !isPlaying) transformControls.attach(selected);
  for (const id of ['moveTool', 'rotateTool', 'scaleTool']) $(id).classList.toggle('tool-selected', $(id).dataset.mode === mode);
}

// Clean starter scene: no car. An editable cube plus camera and light markers.
const startCube = addPrimitive('box', 'Cube');
startCube.position.set(0, 0.45, 0);
addMarker('camera', 'Camera', [-2.2, 1.2, 2.2], 0xc4d1e6);
addMarker('light', 'Sun Light', [2.2, 1.7, -1.8], 0xffda78);
function restoreSavedScene() {
  try {
    const data = JSON.parse(localStorage.getItem('magicmobile3d-scene') || 'null');
    if (!Array.isArray(data?.objects)) return false;
    const markers = objects.filter((object) => ['camera', 'light'].includes(object.userData.kind));
    for (const object of objects) if (!markers.includes(object)) scene.remove(object);
    objects.length = 0;
    objects.push(...markers);
    for (const saved of data.objects) {
      if (!['box', 'sphere', 'plane'].includes(saved.kind)) continue;
      const object = addPrimitive(saved.kind, saved.name);
      if (saved.position) object.position.fromArray(saved.position);
      if (saved.rotation) object.rotation.fromArray(saved.rotation);
      if (saved.scale) object.scale.fromArray(saved.scale);
      if (saved.color !== undefined) object.material.color.setHex(saved.color);
    }
    return objects.some((object) => ['box', 'sphere', 'plane'].includes(object.userData.kind));
  } catch (error) { console.warn('Saved scene could not be restored.', error); return false; }
}
if (!restoreSavedScene()) {
  if (!objects.includes(startCube)) {
    const fallbackCube = addPrimitive('box', 'Cube');
    fallbackCube.position.set(0, 0.45, 0);
  } else choose(startCube);
} else choose(objects.find((object) => ['box', 'sphere', 'plane'].includes(object.userData.kind)) || null);

for (const button of document.querySelectorAll('[data-add="box"]')) button.onclick = () => addPrimitive('box');
for (const button of document.querySelectorAll('[data-add="sphere"]')) button.onclick = () => addPrimitive('sphere');
for (const button of document.querySelectorAll('[data-add="plane"]')) button.onclick = () => addPrimitive('plane');
$('moveTool').dataset.mode = 'translate';
$('rotateTool').dataset.mode = 'rotate';
$('scaleTool').dataset.mode = 'scale';
$('moveTool').onclick = () => setTool('translate');
$('rotateTool').onclick = () => setTool('rotate');
$('scaleTool').onclick = () => setTool('scale');
$('focusTool').onclick = () => {
  if (!selected) return;
  const bounds = new THREE.Box3().setFromObject(selected);
  const center = bounds.getCenter(new THREE.Vector3());
  const sphere = bounds.getBoundingSphere(new THREE.Sphere());
  const distance = Math.max(2.2, sphere.radius * 3.3);
  const direction = new THREE.Vector3().subVectors(camera.position, controls.target).normalize();
  controls.target.copy(center);
  camera.position.copy(center).addScaledVector(direction, distance);
  controls.update();
};
$('objectsBtn').onclick = $('menuBtn').onclick = () => $('drawer').classList.toggle('open');
$('closeInspector').onclick = () => $('inspector').classList.toggle('open');
$('lightsBtn').onclick = () => {
  const light = new THREE.PointLight(0xffd995, 20, 13);
  light.position.set(0, 2.5, 0);
  light.name = `Point Light ${++serial}`;
  light.userData.kind = 'light';
  const marker = new THREE.Mesh(new THREE.SphereGeometry(0.12, 14, 8), new THREE.MeshBasicMaterial({ color: 0xffdf9a }));
  light.add(marker); scene.add(light); objects.push(light); choose(light); toast('Light added');
};
for (const [id, axis] of [['posX', 'x'], ['posY', 'y'], ['posZ', 'z']]) {
  $(id).onchange = (event) => {
    if (!selected) return;
    selected.position[axis] = Number(event.target.value) || 0;
    selectionBox.update(); controls.update();
  };
}
for (const [id, axis] of [['rotX', 'x'], ['rotY', 'y'], ['rotZ', 'z']]) {
  $(id).onchange = (event) => {
    if (!selected) return;
    selected.rotation[axis] = THREE.MathUtils.degToRad(Number(event.target.value) || 0);
    selectionBox.update();
  };
}
for (const [id, axis] of [['scaleX', 'x'], ['scaleY', 'y'], ['scaleZ', 'z']]) {
  $(id).onchange = (event) => {
    if (!selected) return;
    selected.scale[axis] = Math.max(0.01, Number(event.target.value) || 0.01);
    selectionBox.update();
  };
}
$('deleteBtn').onclick = () => {
  if (!selected || selected.userData.kind === 'light' || selected.userData.kind === 'camera') { toast('Selecciona un objeto de la escena para eliminarlo'); return; }
  transformControls.detach();
  scene.remove(selected);
  objects.splice(objects.indexOf(selected), 1);
  selected = null;
  selectionBox.visible = false;
  $('selectedName').textContent = 'Properties';
  refreshList();
  toast('Object deleted');
};

// Import GLB/GLTF and normalize its size/center so it appears in the viewport.
$('importBtn').onclick = () => $('fileInput').click();
$('fileInput').onchange = (event) => {
  const file = event.target.files[0];
  if (!file) return;
  const url = URL.createObjectURL(file);
  new GLTFLoader().load(url, (result) => {
    const object = result.scene;
    object.name = file.name.replace(/\.(glb|gltf)$/i, '') || 'Imported Model';
    object.userData.kind = 'model';
    object.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(object);
    const size = bounds.getSize(new THREE.Vector3());
    const center = bounds.getCenter(new THREE.Vector3());
    const maxDimension = Math.max(size.x, size.y, size.z, 0.001);
    object.position.sub(center);
    object.scale.multiplyScalar(2.4 / maxDimension);
    object.position.y += 0.03;
    object.traverse((child) => { if (child.isMesh) { child.castShadow = true; child.receiveShadow = true; } });
    scene.add(object);
    objects.push(object);
    choose(object);
    controls.target.set(0, 0.55, 0);
    controls.update();
    URL.revokeObjectURL(url);
    toast('Model imported and centered');
  }, undefined, (error) => { console.error(error); URL.revokeObjectURL(url); toast('No se pudo abrir el modelo; prueba un GLB'); });
  event.target.value = '';
};

// Tap selects an object; drags are left to the orbit or transformation gizmo.
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let downX = 0;
let downY = 0;
renderer.domElement.addEventListener('pointerdown', (event) => { downX = event.clientX; downY = event.clientY; });
renderer.domElement.addEventListener('pointerup', (event) => {
  if (isPlaying || transformControls.dragging || Math.hypot(event.clientX - downX, event.clientY - downY) > 9) return;
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -(((event.clientY - rect.top) / rect.height) * 2 - 1));
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(objects, true);
  if (!hits.length) return;
  let object = hits[0].object;
  while (object.parent && object.parent !== scene) object = object.parent;
  if (objects.includes(object)) { choose(object); $('inspector').classList.add('open'); }
});

// Scene save/load includes primitive transforms and GLB imports remain in the scene while this session is open.
$('saveBtn').onclick = () => {
  try {
    const data = { version: 3, objects: objects.filter((object) => ['box', 'sphere', 'plane'].includes(object.userData.kind)).map((object) => ({ name: object.name, kind: object.userData.kind, position: object.position.toArray(), rotation: object.rotation.toArray(), scale: object.scale.toArray(), color: object.material?.color?.getHex?.() ?? 0x8b91ff })) };
    localStorage.setItem('magicmobile3d-scene', JSON.stringify(data));
    toast('Scene saved on this phone');
  } catch { toast('No se pudo guardar la escena'); }
};

// JavaScript code workspace: scripts can create and transform objects via a small editor API.
const codePanel = $('codePanel');
function openCodePanel() { if (isPlaying) stopPlay(); codePanel.classList.add('open'); }
function closeCodePanel() { codePanel.classList.remove('open'); }
$('closeCodeBtn').onclick = closeCodePanel;
$('runCodeBtn').onclick = async () => {
  const output = $('codeOutput');
  output.textContent = 'Ejecutando…';
  const api = {
    addCube: (name = 'Cube from JS') => addPrimitive('box', String(name)),
    addSphere: (name = 'Sphere from JS') => addPrimitive('sphere', String(name)),
    moveSeleccionado: (x = 0, y = 0, z = 0) => { if (selected) { selected.position.set(Number(x), Number(y), Number(z)); updateInspector(); selectionBox.update(); } },
    moveSelected: (x = 0, y = 0, z = 0) => { if (selected) { selected.position.set(Number(x), Number(y), Number(z)); updateInspector(); selectionBox.update(); } },
    rotateSelected: (x = 0, y = 0, z = 0) => { if (selected) { selected.rotation.set(THREE.MathUtils.degToRad(Number(x)), THREE.MathUtils.degToRad(Number(y)), THREE.MathUtils.degToRad(Number(z))); selectionBox.update(); } },
    setColor: (hex = 0x8b91ff) => { if (selected?.material?.color) selected.material.color.set(hex); },
    log: (...args) => { output.textContent = args.map(String).join(' '); },
  };
  try {
    const execute = new Function('api', 'THREE', `return (async()=>{\n${$('codeEditor').value}\n})()`);
    await execute(api, THREE);
    if (!output.textContent || output.textContent === 'Listo para ejecutar JavaScript.') output.textContent = 'JavaScript ejecutado sin errores.';
    refreshList();
  } catch (error) {
    output.textContent = `${error.name}: ${error.message}`;
  }
};

// Basic in-app game preview. It previews the created scene; game logic is provided by JavaScript scripts.
function startPlay() {
  if (isPlaying) return;
  isPlaying = true;
  transformControls.detach();
  selectionBox.visible = false;
  controls.enabled = false;
  savedEditorCamera = { position: camera.position.clone(), target: controls.target.clone() };
  camera.position.set(0, 2.4, 7.5);
  camera.lookAt(0, 0.6, 0);
  $('workspace').classList.add('game-mode');
  $('gameOverlay').classList.add('open');
  codePanel.classList.remove('open');
  $('playBtn').textContent = '■ Stop';
}
function stopPlay() {
  if (!isPlaying) return;
  isPlaying = false;
  $('workspace').classList.remove('game-mode');
  $('gameOverlay').classList.remove('open');
  $('playBtn').textContent = '▶ Play';
  controls.enabled = true;
  if (savedEditorCamera) { camera.position.copy(savedEditorCamera.position); controls.target.copy(savedEditorCamera.target); controls.update(); }
  if (selected) { selectionBox.visible = true; choose(selected); }
}
$('playBtn').onclick = () => isPlaying ? stopPlay() : startPlay();
$('stopPlayBtn').onclick = stopPlay;
for (const tab of document.querySelectorAll('.editor-tab')) tab.onclick = () => {
  document.querySelectorAll('.editor-tab').forEach((item) => item.classList.toggle('active', item === tab));
  if (tab.textContent === 'Coding') openCodePanel();
  else if (tab.textContent === '3D Editor') closeCodePanel();
  else if (tab.textContent === 'Game') startPlay();
};
for (const tab of document.querySelectorAll('.dock-tab')) tab.onclick = () => {
  document.querySelectorAll('.dock-tab').forEach((item) => item.classList.toggle('active', item === tab));
  $('dockContent').textContent = tab.dataset.dock === 'Files' ? 'Escena actual · modelos y recursos' : 'Terminal JavaScript · ejecuta scripts desde Coding';
};

function resize() {
  const width = Math.max(1, viewport.clientWidth);
  const height = Math.max(1, viewport.clientHeight);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height, false);
}
new ResizeObserver(resize).observe(viewport);
window.addEventListener('orientationchange', () => setTimeout(resize, 180));
window.addEventListener('resize', resize);
requestAnimationFrame(resize);
function animate() {
  requestAnimationFrame(animate);
  controls.update();
  if (selectionBox.visible) selectionBox.update();
  renderer.render(scene, camera);
}
animate();
refreshList();
$('loading')?.remove();
