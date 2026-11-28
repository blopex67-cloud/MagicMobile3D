import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import './style.css';

const $ = (id) => document.getElementById(id);
const viewport = $('viewport');

// Lock the Android editor into the requested horizontal layout.
try {
  if (window.screen?.orientation?.lock) window.screen.orientation.lock('landscape').catch(() => {});
  if (window.cordova?.plugins?.screenOrientation?.setOrientation) {
    window.cordova.plugins.screenOrientation.setOrientation('landscape');
  }
} catch (e) { console.info('Landscape lock will be handled by Android config.', e); }

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x171c26);
scene.fog = new THREE.Fog(0x171c26, 18, 48);
const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 500);
camera.position.set(5.5, 4.1, 7.2);
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.setClearColor(0x171c26, 1);
renderer.domElement.setAttribute('aria-label', 'Visor 3D interactivo');
viewport.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.target.set(0, 0.65, 0);
controls.minDistance = 2.1;
controls.maxDistance = 30;
controls.maxPolarAngle = Math.PI * 0.49;

scene.add(new THREE.HemisphereLight(0xdce7ff, 0x333644, 2.4));
const key = new THREE.DirectionalLight(0xffffff, 3.2);
key.position.set(4, 9, 6);
scene.add(key);
const fill = new THREE.DirectionalLight(0x7e8cff, 1.15);
fill.position.set(-5, 3, -4);
scene.add(fill);
const grid = new THREE.GridHelper(24, 24, 0x8794b3, 0x485268);
grid.position.y = -0.015;
scene.add(grid);
const axes = new THREE.AxesHelper(1.5);
axes.position.y = 0.015;
scene.add(axes);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ color: 0x202632, roughness: 1, metalness: 0 }));
ground.rotation.x = -Math.PI / 2;
ground.position.y = -0.04;
scene.add(ground);

const objects = [];
let selected = null;
let serial = 0;
const selectionBox = new THREE.BoxHelper(new THREE.Object3D(), 0x9aa0ff);
selectionBox.visible = false;
scene.add(selectionBox);

function addObject(kind = 'box', name) {
  let geometry;
  let material;
  if (kind === 'sphere') {
    geometry = new THREE.SphereGeometry(0.68, 32, 20);
    material = new THREE.MeshStandardMaterial({ color: 0x9b83ff, roughness: 0.38, metalness: 0.12 });
  } else if (kind === 'plane') {
    geometry = new THREE.BoxGeometry(2.2, 0.12, 2.2);
    material = new THREE.MeshStandardMaterial({ color: 0x8795ab, roughness: 0.72 });
  } else {
    geometry = new THREE.BoxGeometry(1.35, 1.35, 1.35);
    material = new THREE.MeshStandardMaterial({ color: 0x777fff, roughness: 0.32, metalness: 0.08 });
  }
  const object = new THREE.Mesh(geometry, material);
  object.name = name || `${kind === 'sphere' ? 'Esfera' : kind === 'plane' ? 'Plano' : 'Cubo'} ${++serial}`;
  object.position.y = kind === 'plane' ? 0 : 0.68;
  object.castShadow = true;
  object.userData.kind = kind;
  scene.add(object);
  objects.push(object);
  choose(object);
  return object;
}

function choose(object) {
  selected = object;
  refreshList();
  if (!object) { selectionBox.visible = false; return; }
  $('selectedName').textContent = object.name || 'Modelo';
  $('posX').value = object.position.x.toFixed(2);
  $('posY').value = object.position.y.toFixed(2);
  $('posZ').value = object.position.z.toFixed(2);
  if (object.isMesh) { selectionBox.setFromObject(object); selectionBox.visible = true; }
  else selectionBox.visible = false;
}

function refreshList() {
  const list = $('objectList');
  if (!list) return;
  list.replaceChildren();
  for (const object of objects) {
    const button = document.createElement('button');
    button.className = `object-row${selected === object ? ' selected' : ''}`;
    button.textContent = `${object.userData.kind === 'light' ? '☼' : '▧'}  ${object.name || 'Modelo'}`;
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

const first = addObject('box', 'Cubo 1');
first.position.set(0, 0.68, 0);

$('[data-add="box"]').onclick = () => addObject('box');
$('[data-add="sphere"]').onclick = () => addObject('sphere');
$('[data-add="plane"]').onclick = () => addObject('plane');
$('lightsBtn').onclick = () => {
  const light = new THREE.PointLight(0xffd995, 22, 13);
  light.position.set(0, 2.5, 0);
  light.name = `Luz ${++serial}`;
  light.userData.kind = 'light';
  const icon = new THREE.Mesh(new THREE.SphereGeometry(0.14, 16, 10), new THREE.MeshBasicMaterial({ color: 0xffdf9a }));
  light.add(icon); scene.add(light); objects.push(light); choose(light); toast('Luz añadida');
};
$('objectsBtn').onclick = $('menuBtn').onclick = () => {
  $('drawer').classList.toggle('open');
  $('inspector').classList.remove('open');
};
$('closeDrawer').onclick = () => $('drawer').classList.remove('open');
$('closeInspector').onclick = () => $('inspector').classList.remove('open');
for (const [id, axis] of [['posX', 'x'], ['posY', 'y'], ['posZ', 'z']]) {
  $(id).onchange = (event) => { if (selected) { selected.position[axis] = Number(event.target.value) || 0; controls.update(); } };
}
$('deleteBtn').onclick = () => {
  if (!selected) return;
  scene.remove(selected); objects.splice(objects.indexOf(selected), 1);
  selected = null; $('inspector').classList.remove('open'); refreshList(); toast('Objeto eliminado');
};
$('importBtn').onclick = () => $('fileInput').click();
$('fileInput').onchange = (event) => {
  const file = event.target.files[0]; if (!file) return;
  const url = URL.createObjectURL(file);
  new GLTFLoader().load(url, (result) => {
    const object = result.scene;
    object.name = file.name.replace(/\.(glb|gltf)$/i, '');
    object.position.set(0, 0, 0);
    scene.add(object); objects.push(object); choose(object);
    $('drawer').classList.remove('open'); URL.revokeObjectURL(url); toast('Modelo importado');
  }, undefined, (error) => { console.error(error); URL.revokeObjectURL(url); toast('No se pudo abrir el modelo'); });
  event.target.value = '';
};

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
renderer.domElement.addEventListener('pointerup', (event) => {
  if (event.pointerType === 'touch' && event.detail > 1) return;
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -(((event.clientY - rect.top) / rect.height) * 2 - 1));
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(objects.filter((object) => object.isMesh || object.isGroup), true);
  if (!hits.length) return;
  let object = hits[0].object;
  while (object.parent && object.parent !== scene) object = object.parent;
  if (objects.includes(object)) { choose(object); $('inspector').classList.add('open'); }
});

$('saveBtn').onclick = () => {
  try {
    const data = { version: 1, objects: objects.filter((object) => object.userData.kind !== 'light').map((object) => ({
      name: object.name, kind: object.userData.kind || 'box', position: object.position.toArray(), rotation: object.rotation.toArray(), scale: object.scale.toArray(), color: object.material?.color?.getHex?.() ?? 0x777fff,
    })) };
    localStorage.setItem('magicmobile3d-scene', JSON.stringify(data)); toast('Escena guardada en este teléfono');
  } catch { toast('No se pudo guardar'); }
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
