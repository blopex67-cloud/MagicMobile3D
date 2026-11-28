import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import './style.css';

const $ = (id) => document.getElementById(id);
const viewport = $('viewport');
try {
  window.screen?.orientation?.lock?.('landscape').catch(() => {});
  window.cordova?.plugins?.screenOrientation?.setOrientation?.('landscape');
} catch (error) { console.info('Landscape lock follows Android config.', error); }

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x79a3d2);
scene.fog = new THREE.Fog(0x79a3d2, 22, 65);
const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 500);
camera.position.set(6.3, 4.4, 7.5);
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.setClearColor(0x79a3d2, 1);
renderer.domElement.setAttribute('aria-label', 'Visor 3D interactivo');
viewport.appendChild(renderer.domElement);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.target.set(0, 0.5, 0);
controls.minDistance = 2;
controls.maxDistance = 35;
controls.maxPolarAngle = Math.PI * 0.49;

scene.add(new THREE.HemisphereLight(0xe4efff, 0x35313a, 2.1));
const sun = new THREE.DirectionalLight(0xfff2d6, 3.4);
sun.position.set(4, 8, 5);
scene.add(sun);
const fill = new THREE.DirectionalLight(0x8baaff, 1.0);
fill.position.set(-5, 3, -4);
scene.add(fill);
const roadMaterial = new THREE.MeshStandardMaterial({ color: 0x08090c, roughness: 0.94 });
const road = new THREE.Mesh(new THREE.PlaneGeometry(28, 18), roadMaterial);
road.name = 'road 1';
road.rotation.x = -Math.PI / 2;
road.position.y = -0.04;
scene.add(road);
const grid = new THREE.GridHelper(24, 24, 0xa1a8b4, 0x4b5059);
grid.position.y = -0.025;
scene.add(grid);
const axes = new THREE.AxesHelper(1.4);
axes.position.y = 0.015;
scene.add(axes);

const objects = [];
let selected = null;
let serial = 0;
const selectionBox = new THREE.BoxHelper(new THREE.Object3D(), 0x8fb9ff);
selectionBox.visible = false;
scene.add(selectionBox);

function makeBox(parent, size, color, position, materialOptions = {}) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), new THREE.MeshStandardMaterial({ color, roughness: 0.38, ...materialOptions }));
  mesh.position.set(...position);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}
function starterCar() {
  const car = new THREE.Group();
  car.name = 'CAR';
  car.userData.kind = 'model';
  makeBox(car, [1.75, 0.38, 0.92], 0xd84d27, [0, 0.46, 0], { metalness: 0.18, roughness: 0.27 });
  makeBox(car, [0.92, 0.42, 0.78], 0xf27638, [-0.1, 0.84, 0], { metalness: 0.1 });
  makeBox(car, [0.8, 0.24, 0.018], 0x91c2df, [-0.1, 0.86, 0.401], { metalness: 0.35, roughness: 0.18 });
  makeBox(car, [0.8, 0.24, 0.018], 0x91c2df, [-0.1, 0.86, -0.401], { metalness: 0.35, roughness: 0.18 });
  for (const x of [-0.58, 0.58]) for (const z of [-0.49, 0.49]) {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.16, 18), new THREE.MeshStandardMaterial({ color: 0x111318, roughness: 0.82 }));
    wheel.rotation.x = Math.PI / 2;
    wheel.position.set(x, 0.27, z);
    wheel.castShadow = true;
    car.add(wheel);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.17, 14), new THREE.MeshStandardMaterial({ color: 0xc4c8d0, metalness: 0.8, roughness: 0.2 }));
    hub.rotation.x = Math.PI / 2;
    hub.position.set(x, 0.27, z * 1.02);
    car.add(hub);
  }
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xffdf9b });
  for (const z of [-0.28, 0.28]) {
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.12, 0.2), lampMat);
    lamp.position.set(0.89, 0.47, z);
    car.add(lamp);
  }
  car.position.set(0, 0, 0);
  scene.add(car);
  objects.push(car);
  return car;
}

function choose(object) {
  selected = object;
  refreshList();
  if (!object) { selectionBox.visible = false; return; }
  $('selectedName').textContent = object.name || 'Modelo';
  $('posX').value = object.position.x.toFixed(2);
  $('posY').value = object.position.y.toFixed(2);
  $('posZ').value = object.position.z.toFixed(2);
  selectionBox.setFromObject(object);
  selectionBox.visible = true;
}
function refreshList() {
  const list = $('objectList');
  if (!list) return;
  list.replaceChildren();
  for (const object of objects) {
    const button = document.createElement('button');
    button.className = `object-row${selected === object ? ' selected' : ''}`;
    button.textContent = `${object.userData.kind === 'light' ? '☼' : object.userData.kind === 'camera' ? '▣' : '◈'}  ${object.name || 'Modelo'}`;
    button.onclick = () => { choose(object); $('inspector').classList.add('open'); };
    list.append(button);
  }
}
function toast(text) {
  const target = $('toast');
  target.textContent = text;
  target.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => target.classList.remove('show'), 1800);
}

// Starter scene: a visible small car on a dark editor surface, with scene objects listed like the reference.
const car = starterCar();
const cameraMarker = new THREE.Group();
cameraMarker.name = 'Camera';
cameraMarker.userData.kind = 'camera';
cameraMarker.position.set(-2.2, 1.2, 2.2);
const cameraGlyph = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.18), new THREE.MeshStandardMaterial({ color: 0x8e9aa9 }));
cameraMarker.add(cameraGlyph); scene.add(cameraMarker); objects.push(cameraMarker);
const sunMarker = new THREE.Group();
sunMarker.name = 'Sun Light'; sunMarker.userData.kind = 'light'; sunMarker.position.set(2.1, 1.6, -1.8);
const sunGlyph = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffdb7a }));
sunMarker.add(sunGlyph); scene.add(sunMarker); objects.push(sunMarker);
const cube = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.55, 0.55), new THREE.MeshStandardMaterial({ color: 0x8492ad, roughness: 0.48 }));
cube.name = 'Cube'; cube.position.set(2.4, 0.28, 1.8); cube.userData.kind = 'box'; cube.castShadow = true; scene.add(cube); objects.push(cube);
choose(car);

for (const button of document.querySelectorAll('[data-add="box"]')) button.onclick = () => addPrimitive('box');
for (const button of document.querySelectorAll('[data-add="sphere"]')) button.onclick = () => addPrimitive('sphere');
for (const button of document.querySelectorAll('[data-add="plane"]')) button.onclick = () => addPrimitive('plane');
function addPrimitive(kind) {
  let geometry, color;
  if (kind === 'sphere') { geometry = new THREE.SphereGeometry(0.55, 24, 16); color = 0x9b83ff; }
  else if (kind === 'plane') { geometry = new THREE.BoxGeometry(1.6, 0.1, 1.6); color = 0x8795ab; }
  else { geometry = new THREE.BoxGeometry(0.9, 0.9, 0.9); color = 0x777fff; }
  const object = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, roughness: 0.4, metalness: 0.08 }));
  object.name = `${kind === 'sphere' ? 'Sphere' : kind === 'plane' ? 'Plane' : 'Cube'} ${++serial}`;
  object.position.set(0, kind === 'plane' ? 0.05 : 0.5, 0);
  object.userData.kind = kind; object.castShadow = true; scene.add(object); objects.push(object); choose(object); toast(`${object.name} añadido`);
}
$('lightsBtn').onclick = () => {
  const light = new THREE.PointLight(0xffd995, 20, 13);
  light.position.set(0, 2.5, 0); light.name = `Point Light ${++serial}`; light.userData.kind = 'light';
  const marker = new THREE.Mesh(new THREE.SphereGeometry(0.12, 14, 8), new THREE.MeshBasicMaterial({ color: 0xffdf9a }));
  light.add(marker); scene.add(light); objects.push(light); choose(light); toast('Light added');
};
$('objectsBtn').onclick = $('menuBtn').onclick = () => $('drawer').classList.toggle('open');
$('closeInspector').onclick = () => $('inspector').classList.toggle('open');
for (const [id, axis] of [['posX', 'x'], ['posY', 'y'], ['posZ', 'z']]) {
  $(id).onchange = (event) => { if (selected) { selected.position[axis] = Number(event.target.value) || 0; selectionBox.update(); controls.update(); } };
}
$('deleteBtn').onclick = () => {
  if (!selected || selected === car || selected === cameraMarker || selected === sunMarker) { toast('Ese elemento de inicio no se puede borrar todavía'); return; }
  scene.remove(selected); objects.splice(objects.indexOf(selected), 1); selected = null; $('selectedName').textContent = 'Properties'; $('inspector').classList.remove('open'); refreshList(); selectionBox.visible = false; toast('Objeto eliminado');
};
$('importBtn').onclick = () => $('fileInput').click();
$('fileInput').onchange = (event) => {
  const file = event.target.files[0]; if (!file) return;
  const url = URL.createObjectURL(file);
  new GLTFLoader().load(url, (result) => {
    const object = result.scene; object.name = file.name.replace(/\.(glb|gltf)$/i, ''); object.position.set(0, 0, 0); object.userData.kind = 'model';
    scene.add(object); objects.push(object); choose(object); URL.revokeObjectURL(url); toast('Modelo importado');
  }, undefined, (error) => { console.error(error); URL.revokeObjectURL(url); toast('No se pudo abrir el modelo'); });
  event.target.value = '';
};

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let downX = 0, downY = 0;
renderer.domElement.addEventListener('pointerdown', (event) => { downX = event.clientX; downY = event.clientY; });
renderer.domElement.addEventListener('pointerup', (event) => {
  if (Math.hypot(event.clientX - downX, event.clientY - downY) > 9) return;
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -(((event.clientY - rect.top) / rect.height) * 2 - 1));
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(objects, true);
  if (!hits.length) return;
  let object = hits[0].object;
  while (object.parent && object.parent !== scene) object = object.parent;
  if (objects.includes(object)) { choose(object); $('inspector').classList.add('open'); }
});
$('saveBtn').onclick = () => {
  try {
    const data = { version: 2, objects: objects.map((object) => ({ name: object.name, kind: object.userData.kind || 'box', position: object.position.toArray(), rotation: object.rotation.toArray(), scale: object.scale.toArray() })) };
    localStorage.setItem('magicmobile3d-scene', JSON.stringify(data)); toast('Escena guardada en este teléfono');
  } catch { toast('No se pudo guardar'); }
};
for (const tab of document.querySelectorAll('.dock-tab')) tab.onclick = () => {
  document.querySelectorAll('.dock-tab').forEach((item) => item.classList.toggle('active', item === tab));
  $('dockContent').textContent = tab.dataset.dock === 'Files' ? 'Escena actual · modelos y recursos' : 'Terminal lista · sin errores de ejecución';
};
for (const tab of document.querySelectorAll('.editor-tab')) tab.onclick = () => {
  document.querySelectorAll('.editor-tab').forEach((item) => item.classList.toggle('active', item === tab));
  if (tab.textContent !== '3D Editor') toast(`${tab.textContent}: panel de trabajo en preparación`);
};
for (const tool of document.querySelectorAll('.viewport-toolbar button')) tool.onclick = () => {
  document.querySelectorAll('.viewport-toolbar button').forEach((item) => item.classList.toggle('tool-selected', item === tool));
  if (tool.textContent === '↖') controls.enabled = true;
  else { controls.enabled = false; toast('Herramienta de transformación en preparación'); }
};
function resize() {
  const width = Math.max(1, viewport.clientWidth), height = Math.max(1, viewport.clientHeight);
  camera.aspect = width / height; camera.updateProjectionMatrix(); renderer.setSize(width, height, false);
}
new ResizeObserver(resize).observe(viewport);
window.addEventListener('orientationchange', () => setTimeout(resize, 180));
window.addEventListener('resize', resize);
requestAnimationFrame(resize);
function animate() { requestAnimationFrame(animate); controls.update(); if (selectionBox.visible) selectionBox.update(); renderer.render(scene, camera); }
animate(); refreshList(); $('loading')?.remove();
