import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import './style.css';

const $ = (id) => document.getElementById(id);
const viewport = $('viewport');
try {
  window.screen?.orientation?.lock?.('landscape').catch(() => {});
  window.cordova?.plugins?.screenOrientation?.setOrientation?.('landscape');
} catch (error) { console.info('Landscape lock is configured in Android.', error); }

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x7ba4d3);
scene.fog = new THREE.Fog(0x7ba4d3, 25, 75);
const camera3D = new THREE.PerspectiveCamera(48, 1, 0.1, 500);
camera3D.position.set(6.3, 4.4, 7.5);
let camera = camera3D;
let camera2D = null;
let controls;
let transformControls;
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.setClearColor(0x7ba4d3, 1);
renderer.domElement.setAttribute('aria-label', 'Visor de escenas 2D y 3D');
viewport.appendChild(renderer.domElement);

const hemisphere = new THREE.HemisphereLight(0xe5efff, 0x34313a, 2.1);
scene.add(hemisphere);
const sun = new THREE.DirectionalLight(0xfff1d8, 3.1);
sun.position.set(4, 8, 5);
scene.add(sun);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(28, 20), new THREE.MeshStandardMaterial({ color: 0x111216, roughness: 0.96 }));
floor.name = 'Ground';
floor.rotation.x = -Math.PI / 2;
floor.position.y = -0.035;
scene.add(floor);
const grid3D = new THREE.GridHelper(24, 24, 0xa1a8b4, 0x51565f);
grid3D.position.y = -0.02;
scene.add(grid3D);
const axes3D = new THREE.AxesHelper(1.4);
scene.add(axes3D);
const grid2D = new THREE.GridHelper(30, 30, 0x8191ae, 0x515d70);
grid2D.rotation.x = Math.PI / 2;
grid2D.position.z = -0.04;
grid2D.visible = false;
scene.add(grid2D);
const objects = [];
let selected = null;
let serial = 0;
let activeTool = 'translate';
let isPlaying = false;
let is2D = false;
let savedEditorView = null;
let savedEditorVisibility = null;
let runtimeCallbacks = [];
let joystickEnabled = false;
const joystickState = { x: 0, y: 0, active: false };
const joystickElement = $('touchJoystick');
const joystickKnob = $('joystickKnob');
let joystickPointerId = null;
let playStartTime = 0;
let lastFrameTime = 0;

const selectionBox = new THREE.BoxHelper(new THREE.Object3D(), 0x8fb9ff);
selectionBox.visible = false;
scene.add(selectionBox);

function bindControls() {
  controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.target.set(0, 0.6, 0);
  controls.minDistance = 1.5;
  controls.maxDistance = 45;
  controls.maxPolarAngle = Math.PI * 0.49;
  if (is2D) { controls.enableRotate = false; controls.enablePan = true; controls.target.set(0, 0, 0); }
  transformControls = new TransformControls(camera, renderer.domElement);
  transformControls.setMode(activeTool);
  transformControls.setSpace('world');
  transformControls.setSize(is2D ? 0.7 : 0.85);
  if (is2D) transformControls.showZ = false;
  scene.add(transformControls.getHelper());
  transformControls.addEventListener('dragging-changed', (event) => { controls.enabled = !event.value && !isPlaying; });
  transformControls.addEventListener('objectChange', () => { if (selected) updateInspector(); });
  if (selected && !isPlaying) transformControls.attach(selected);
}
bindControls();

function resetJoystick() {
  joystickState.x = 0;
  joystickState.y = 0;
  joystickState.active = false;
  joystickPointerId = null;
  joystickKnob.style.transform = 'translate(0px, 0px)';
}
function setJoystickFromPointer(event) {
  const bounds = joystickElement.querySelector('.joystick-ring').getBoundingClientRect();
  const centerX = bounds.left + bounds.width / 2;
  const centerY = bounds.top + bounds.height / 2;
  const maxRadius = bounds.width * 0.31;
  let dx = event.clientX - centerX;
  let dy = event.clientY - centerY;
  const length = Math.hypot(dx, dy);
  if (length > maxRadius) { dx = dx / length * maxRadius; dy = dy / length * maxRadius; }
  joystickState.x = dx / maxRadius;
  joystickState.y = dy / maxRadius;
  joystickState.active = Math.hypot(dx, dy) > 2;
  joystickKnob.style.transform = `translate(${dx}px, ${dy}px)`;
}
function enableJoystick() {
  joystickEnabled = true;
  joystickElement.classList.add('visible');
  resetJoystick();
}
function disableJoystick() {
  joystickEnabled = false;
  joystickElement.classList.remove('visible');
  resetJoystick();
}
joystickElement.addEventListener('pointerdown', (event) => {
  if (!isPlaying) return;
  event.preventDefault();
  joystickPointerId = event.pointerId;
  joystickElement.setPointerCapture?.(event.pointerId);
  setJoystickFromPointer(event);
});
joystickElement.addEventListener('pointermove', (event) => {
  if (event.pointerId === joystickPointerId) { event.preventDefault(); setJoystickFromPointer(event); }
});
function releaseJoystick(event) {
  if (event.pointerId !== joystickPointerId) return;
  resetJoystick();
}
joystickElement.addEventListener('pointerup', releaseJoystick);
joystickElement.addEventListener('pointercancel', releaseJoystick);
joystickElement.addEventListener('lostpointercapture', releaseJoystick);

function toast(text) {
  const target = $('toast');
  target.textContent = text;
  target.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => target.classList.remove('show'), 2000);
}
function refreshList() {
  const list = $('objectList');
  if (!list) return;
  list.replaceChildren();
  for (const object of objects) {
    const button = document.createElement('button');
    button.className = `object-row${selected === object ? ' selected' : ''}`;
    const glyph = object.userData.kind === 'light' ? '☼' : object.userData.kind === 'camera' ? '▣' : object.userData.kind === 'model' ? '◉' : object.userData.kind === '2d' ? '▱' : '◈';
    button.textContent = `${glyph}  ${object.name || 'Object'}${object.userData.script ? '  { }' : ''}`;
    button.onclick = () => { choose(object); $('inspector').classList.add('open'); };
    list.append(button);
  }
}
function updateInspector() {
  if (!selected) return;
  $('selectedName').textContent = selected.name || 'Object';
  for (const [id, axis] of [['posX','x'],['posY','y'],['posZ','z']]) $(id).value = selected.position[axis].toFixed(2);
  for (const [id, axis] of [['rotX','x'],['rotY','y'],['rotZ','z']]) $(id).value = THREE.MathUtils.radToDeg(selected.rotation[axis]).toFixed(0);
  for (const [id, axis] of [['scaleX','x'],['scaleY','y'],['scaleZ','z']]) $(id).value = selected.scale[axis].toFixed(2);
  selectionBox.setFromObject(selected);
}
function choose(object) {
  selected = object;
  refreshList();
  if (!object) {
    transformControls?.detach();
    selectionBox.visible = false;
    $('selectedName').textContent = 'Properties';
    $('scriptTarget').textContent = 'JavaScript · selecciona un objeto';
    $('codeEditor').value = '';
    $('codeEditor').disabled = true;
    return;
  }
  $('codeEditor').disabled = false;
  updateInspector();
  $('scriptTarget').textContent = `JavaScript · ${object.name || 'Object'}`;
  $('codeEditor').value = object.userData.script || '';
  selectionBox.visible = !isPlaying;
  if (!isPlaying) transformControls.attach(object);
  else transformControls.detach();
}
function addPrimitive(kind = 'box', name) {
  let geometry;
  let color = 0x8b91ff;
  if (kind === 'sphere') { geometry = new THREE.SphereGeometry(0.55, 24, 16); color = 0xa28cff; }
  else if (kind === 'plane') { geometry = new THREE.BoxGeometry(1.6, 0.1, 1.6); color = 0x9da7b5; }
  else geometry = new THREE.BoxGeometry(0.9, 0.9, 0.9);
  const object = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, roughness: 0.42, metalness: 0.08 }));
  object.name = name || `${kind === 'sphere' ? 'Sphere' : kind === 'plane' ? 'Plane' : 'Cube'} ${++serial}`;
  object.userData.kind = kind;
  object.position.set(0, kind === 'plane' ? 0.05 : 0.45, 0);
  object.castShadow = true;
  object.receiveShadow = true;
  scene.add(object);
  objects.push(object);
  choose(object);
  return object;
}
function add2DShape() {
  const object = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.0), new THREE.MeshBasicMaterial({ color: 0x7d91ff, side: THREE.DoubleSide }));
  object.name = `2D Shape ${++serial}`;
  object.userData.kind = '2d';
  object.position.set(0, 0, 0.05);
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
  marker.add(new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color })));
  scene.add(marker);
  objects.push(marker);
  return marker;
}
function setTool(mode) {
  activeTool = mode;
  transformControls.setMode(mode);
  if (selected && !isPlaying) transformControls.attach(selected);
  for (const id of ['moveTool','rotateTool','scaleTool']) $(id).classList.toggle('tool-selected', $(id).dataset.mode === mode);
}
function updateModeUI() {
  $('workspace').classList.toggle('is-2d', is2D);
  $('tab3d').classList.toggle('active', !is2D && !isPlaying);
  $('tab2d').classList.toggle('active', is2D && !isPlaying);
  $('modeStatus').textContent = isPlaying ? 'Play' : (is2D ? 'Modo 2D' : 'Modo 3D');
  $('viewLabel').textContent = isPlaying ? 'Game View' : (is2D ? '2D Scene View' : 'Scene View');
  $('viewerHint').textContent = is2D ? 'Vista 2D · pellizca para zoom' : 'Arrastra para orbitar · pellizca para acercar';
  $('axis').style.display = isPlaying || is2D ? 'none' : '';
}
function disposeControls() {
  transformControls?.detach();
  scene.remove(transformControls?.getHelper());
  transformControls?.dispose?.();
  controls?.dispose();
}
function enter2D() {
  if (is2D || isPlaying) return;
  savedEditorView = { position: camera.position.clone(), quaternion: camera.quaternion.clone(), target: controls.target.clone() };
  disposeControls();
  is2D = true;
  const aspect = Math.max(1, viewport.clientWidth) / Math.max(1, viewport.clientHeight);
  const halfH = 6;
  camera2D = new THREE.OrthographicCamera(-halfH * aspect, halfH * aspect, halfH, -halfH, 0.1, 500);
  camera2D.position.set(0, 0, 22);
  camera2D.up.set(0, 1, 0);
  camera2D.lookAt(0, 0, 0);
  camera = camera2D;
  grid3D.visible = false;
  axes3D.visible = false;
  floor.visible = false;
  grid2D.visible = true;
  bindControls();
  updateModeUI();
  $('statusText').textContent = 'Modo 2D · formas en el plano XY';
  choose(selected);
  resize();
}
function exit2D() {
  if (!is2D || isPlaying) return;
  disposeControls();
  is2D = false;
  camera = camera3D;
  if (savedEditorView) {
    camera.position.copy(savedEditorView.position);
    camera.quaternion.copy(savedEditorView.quaternion);
  }
  grid3D.visible = true;
  axes3D.visible = true;
  floor.visible = true;
  grid2D.visible = false;
  bindControls();
  if (savedEditorView) controls.target.copy(savedEditorView.target);
  controls.update();
  updateModeUI();
  $('statusText').textContent = 'Escena lista';
  choose(selected);
  resize();
}

// Empty, editable starter scene: no car.
const starterCube = addPrimitive('box', 'Cube');
starterCube.position.set(0, 0.45, 0);
addMarker('camera', 'Camera', [-2.2, 1.2, 2.2], 0xc4d1e6);
addMarker('light', 'Sun Light', [2.2, 1.7, -1.8], 0xffda78);
function restoreScene() {
  try {
    const data = JSON.parse(localStorage.getItem('magicmobile3d-scene') || 'null');
    if (!Array.isArray(data?.objects) || !data.objects.length) return false;
    for (const object of [...objects]) scene.remove(object);
    objects.length = 0;
    for (const saved of data.objects) {
      let object;
      if (saved.kind === '2d') {
        object = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: saved.color ?? 0x7d91ff, side: THREE.DoubleSide }));
        object.userData.kind = '2d';
        scene.add(object); objects.push(object);
      } else if (['box','sphere','plane'].includes(saved.kind)) object = addPrimitive(saved.kind, saved.name);
      else continue;
      object.name = saved.name || object.name;
      if (saved.position) object.position.fromArray(saved.position);
      if (saved.rotation) object.rotation.fromArray(saved.rotation);
      if (saved.scale) object.scale.fromArray(saved.scale);
      if (saved.color !== undefined && object.material?.color) object.material.color.setHex(saved.color);
      object.userData.script = saved.script || '';
    }
    return objects.length > 0;
  } catch (error) { console.warn('Could not restore scene', error); return false; }
}
if (restoreScene()) choose(objects[0]); else choose(starterCube);

$('objectsToggle').onclick = () => $('drawer').classList.toggle('open');
for (const button of document.querySelectorAll('[data-add="box"]')) button.onclick = () => addPrimitive('box');
for (const button of document.querySelectorAll('[data-add="sphere"]')) button.onclick = () => addPrimitive('sphere');
for (const button of document.querySelectorAll('[data-add="plane"]')) button.onclick = () => addPrimitive('plane');
$('add2DShape').onclick = () => { if (!is2D) enter2D(); add2DShape(); };
$('addLightBtn').onclick = () => {
  const light = new THREE.PointLight(0xffd995, 20, 13);
  light.position.set(0, 2.5, 0);
  light.name = `Point Light ${++serial}`;
  light.userData.kind = 'light';
  const marker = new THREE.Mesh(new THREE.SphereGeometry(0.12, 14, 8), new THREE.MeshBasicMaterial({ color: 0xffdf9a }));
  light.add(marker); scene.add(light); objects.push(light); choose(light); toast('Luz añadida');
};
$('moveTool').dataset.mode = 'translate';
$('rotateTool').dataset.mode = 'rotate';
$('scaleTool').dataset.mode = 'scale';
$('moveTool').onclick = () => setTool('translate');
$('rotateTool').onclick = () => setTool('rotate');
$('scaleTool').onclick = () => setTool('scale');
$('focusTool').onclick = () => {
  if (!selected) return;
  const center = new THREE.Box3().setFromObject(selected).getCenter(new THREE.Vector3());
  controls.target.copy(center);
  if (is2D) camera.position.set(center.x, center.y, camera.position.z);
  else {
    const radius = new THREE.Box3().setFromObject(selected).getBoundingSphere(new THREE.Sphere()).radius;
    const direction = new THREE.Vector3().subVectors(camera.position, controls.target).normalize();
    camera.position.copy(center).addScaledVector(direction, Math.max(2.2, radius * 3.3));
  }
  controls.update();
};
for (const [id, axis] of [['posX','x'],['posY','y'],['posZ','z']]) $(id).onchange = (event) => { if (selected) { selected.position[axis] = Number(event.target.value) || 0; selectionBox.update(); controls.update(); } };
for (const [id, axis] of [['rotX','x'],['rotY','y'],['rotZ','z']]) $(id).onchange = (event) => { if (selected) { selected.rotation[axis] = THREE.MathUtils.degToRad(Number(event.target.value) || 0); selectionBox.update(); } };
for (const [id, axis] of [['scaleX','x'],['scaleY','y'],['scaleZ','z']]) $(id).onchange = (event) => { if (selected) { selected.scale[axis] = Math.max(0.01, Number(event.target.value) || 0.01); selectionBox.update(); } };
$('deleteBtn').onclick = () => {
  if (!selected || ['light','camera'].includes(selected.userData.kind)) { toast('Selecciona un objeto para eliminarlo'); return; }
  transformControls.detach(); scene.remove(selected); objects.splice(objects.indexOf(selected), 1);
  selected = null; selectionBox.visible = false; $('selectedName').textContent = 'Properties'; refreshList(); toast('Objeto eliminado');
};

// Import GLB, GLTF, FBX and OBJ. FBX/OBJ are parsed from the chosen file; GLB is recommended for portable assets.
$('importBtn').onclick = () => $('fileInput').click();
function normalizeImported(object, name) {
  object.name = name;
  object.userData.kind = 'model';
  object.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(object);
  const size = bounds.getSize(new THREE.Vector3());
  const center = bounds.getCenter(new THREE.Vector3());
  const maxDimension = Math.max(size.x, size.y, size.z, 0.001);
  object.position.sub(center);
  object.scale.multiplyScalar(2.4 / maxDimension);
  object.position.y += is2D ? 0 : 0.03;
  object.traverse((child) => { if (child.isMesh) { child.castShadow = true; child.receiveShadow = true; if (is2D && !child.material) child.material = new THREE.MeshStandardMaterial({ color: 0xb5c9ed }); } });
  scene.add(object); objects.push(object); choose(object);
  controls.target.set(0, is2D ? 0 : 0.55, 0); controls.update();
}
$('fileInput').onchange = async (event) => {
  const file = event.target.files?.[0];
  if (!file) return;
  const name = file.name.replace(/\.(glb|gltf|fbx|obj)$/i, '') || 'Imported Model';
  const extension = file.name.split('.').pop().toLowerCase();
  try {
    if (extension === 'obj') {
      const object = new OBJLoader().parse(await file.text());
      normalizeImported(object, name);
      toast('Modelo OBJ importado');
    } else if (extension === 'fbx') {
      const object = new FBXLoader().parse(await file.arrayBuffer(), '');
      normalizeImported(object, name);
      toast('Modelo FBX importado');
    } else if (extension === 'glb' || extension === 'gltf') {
      const loader = new GLTFLoader();
      if (extension === 'glb') {
        const buffer = await file.arrayBuffer();
        const result = await new Promise((resolve, reject) => loader.parse(buffer, '', resolve, reject));
        normalizeImported(result.scene, name);
        toast('Modelo GLB importado');
      } else {
        const url = URL.createObjectURL(file);
        const result = await new Promise((resolve, reject) => loader.load(url, resolve, undefined, reject));
        normalizeImported(result.scene, name);
        URL.revokeObjectURL(url);
        toast('Modelo GLTF importado; texturas externas requieren archivos accesibles');
      }
    } else toast('Formato no compatible: usa GLB, GLTF, FBX u OBJ');
  } catch (error) {
    console.error('Model import error:', error);
    toast(`No se pudo importar ${extension.toUpperCase()}`);
  }
  event.target.value = '';
};

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let downX = 0, downY = 0;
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

$('saveBtn').onclick = () => {
  try {
    const data = { version: 6, objects: objects.filter((object) => ['box','sphere','plane','2d','model'].includes(object.userData.kind)).map((object) => ({ name: object.name, kind: object.userData.kind, position: object.position.toArray(), rotation: object.rotation.toArray(), scale: object.scale.toArray(), color: object.material?.color?.getHex?.() ?? 0x8b91ff, script: object.userData.script || '' })) };
    localStorage.setItem('magicmobile3d-scene', JSON.stringify(data));
    toast('Escena y scripts guardados en este teléfono');
  } catch { toast('No se pudo guardar la escena'); }
};

// Selected object owns its script. Editing persists immediately on that object.
$('codeEditor').oninput = () => {
  if (!selected) return;
  selected.userData.script = $('codeEditor').value;
  refreshList();
};
function makeScriptApi(target) {
  return {
    object: target,
    THREE,
    addCube: (name = 'Cube from script') => addPrimitive('box', String(name)),
    addSphere: (name = 'Sphere from script') => addPrimitive('sphere', String(name)),
    move: (x = 0, y = 0, z = 0) => { target.position.set(Number(x), Number(y), Number(z)); if (selected === target) updateInspector(); },
    moveSelected: (x = 0, y = 0, z = 0) => { if (selected) { selected.position.set(Number(x), Number(y), Number(z)); updateInspector(); } },
    rotate: (x = 0, y = 0, z = 0) => target.rotation.set(THREE.MathUtils.degToRad(Number(x)), THREE.MathUtils.degToRad(Number(y)), THREE.MathUtils.degToRad(Number(z))),
    setColor: (hex = 0x8b91ff) => target.traverse((child) => { if (child.isMesh && child.material?.color) child.material.color.set(hex); }),
    onUpdate: (callback) => { if (typeof callback === 'function') runtimeCallbacks.push({ target, callback }); },
    enableJoystick,
    joystick: joystickState,
    log: (...args) => { $('codeOutput').textContent = args.map(String).join(' '); },
  };
}
async function runObjectScript(object, showOutput = true) {
  const source = object?.userData?.script || '';
  if (!source.trim()) return;
  const api = makeScriptApi(object);
  try {
    const execute = new Function('api', 'THREE', `return (async()=>{\n${source}\n})()`);
    await execute(api, THREE);
    if (showOutput) { $('codeOutput').textContent = `Script de ${object.name} ejecutado.`; toast('Script ejecutado'); }
  } catch (error) {
    if (showOutput) $('codeOutput').textContent = `${error.name}: ${error.message}`;
    throw error;
  }
}
$('objectScriptBtn').onclick = () => {
  if (!selected) { toast('Selecciona un objeto primero'); return; }
  openCode();
};
const playerJoystickTemplate = `// Controlador de jugador con joystick virtual (JavaScript)\n// Asigna este script al objeto que actuará como jugador.\napi.enableJoystick();\nconst velocidad = 3.5;\napi.onUpdate(({ object, delta }) => {\n  const stick = api.joystick;\n  // Arriba en el joystick mueve hacia adelante (-Z).\n  object.position.x += stick.x * velocidad * delta;\n  object.position.z += stick.y * velocidad * delta;\n});\napi.log('Player listo: usa el joystick en Play');`;
$('playerTemplateBtn').onclick = () => {
  if (!selected) { toast('Selecciona primero el objeto que será el jugador'); return; }
  selected.userData.script = playerJoystickTemplate;
  $('codeEditor').value = playerJoystickTemplate;
  $('scriptTarget').textContent = `JavaScript · ${selected.name}`;
  refreshList();
  $('codeOutput').textContent = 'Plantilla asignada a este objeto. Pulsa Play para probarla.';
  toast('Player con joystick asignado');
};
function openCode() {
  if (isPlaying) stopPlay();
  if (!selected) { toast('Selecciona el objeto que llevará este script'); return; }
  $('codePanel').classList.add('open');
  $('scriptTarget').textContent = `JavaScript · ${selected.name}`;
  $('codeEditor').value = selected.userData.script || '';
  $('codeEditor').focus();
}
$('tabCoding').onclick = openCode;
$('closeCodeBtn').onclick = () => $('codePanel').classList.remove('open');
$('runCodeBtn').onclick = async () => {
  if (!selected) { toast('Selecciona un objeto antes de ejecutar'); return; }
  selected.userData.script = $('codeEditor').value;
  try { await runObjectScript(selected, true); refreshList(); }
  catch (error) { console.error(error); }
};

function enterPlay() {
  if (isPlaying) return;
  $('codePanel').classList.remove('open');
  disableJoystick();
  runtimeCallbacks = [];
  isPlaying = true;
  savedEditorVisibility = { grid3D: grid3D.visible, grid2D: grid2D.visible, axes3D: axes3D.visible, floor: floor.visible };
  grid3D.visible = false;
  grid2D.visible = false;
  axes3D.visible = false;
  floor.visible = false;
  transformControls.detach();
  transformControls.getHelper().visible = false;
  selectionBox.visible = false;
  controls.enabled = false;
  $('workspace').classList.add('game-mode');
  $('gameOverlay').classList.add('open');
  $('playBtn').classList.add('is-playing');
  $('playBtn').textContent = '■ Salir de Play';
  updateModeUI();
  playStartTime = performance.now();
  lastFrameTime = playStartTime;
  $('statusText').textContent = 'Ejecutando scripts de la escena';
  for (const object of [...objects]) {
    if (object.userData.script?.trim()) runObjectScript(object, false).catch((error) => { console.error(error); toast(`Error en script ${object.name}`); });
  }
}
function stopPlay() {
  if (!isPlaying) return;
  isPlaying = false;
  runtimeCallbacks = [];
  disableJoystick();
  $('workspace').classList.remove('game-mode');
  $('gameOverlay').classList.remove('open');
  $('playBtn').classList.remove('is-playing');
  $('playBtn').textContent = '▶ Play';
  if (savedEditorVisibility) {
    grid3D.visible = savedEditorVisibility.grid3D;
    grid2D.visible = savedEditorVisibility.grid2D;
    axes3D.visible = savedEditorVisibility.axes3D;
    floor.visible = savedEditorVisibility.floor;
  }
  transformControls.getHelper().visible = true;
  controls.enabled = true;
  if (selected) { selectionBox.visible = true; transformControls.attach(selected); updateInspector(); }
  updateModeUI();
  $('statusText').textContent = 'Play detenido · volviste al editor';
}
$('playBtn').onclick = () => isPlaying ? stopPlay() : enterPlay();
$('stopPlayBtn').onclick = stopPlay;
$('tabGame').onclick = () => isPlaying ? stopPlay() : enterPlay();
$('tab3d').onclick = () => { if (isPlaying) stopPlay(); if (is2D) exit2D(); $('codePanel').classList.remove('open'); };
$('tab2d').onclick = () => { if (isPlaying) stopPlay(); if (!is2D) enter2D(); $('codePanel').classList.remove('open'); };

function resize() {
  const width = Math.max(1, viewport.clientWidth);
  const height = Math.max(1, viewport.clientHeight);
  if (is2D && camera.isOrthographicCamera) {
    const halfH = 6 / Math.max(0.6, camera.zoom);
    const aspect = width / height;
    camera.left = -halfH * aspect; camera.right = halfH * aspect;
    camera.top = halfH; camera.bottom = -halfH;
  } else if (camera.isPerspectiveCamera) camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height, false);
}
new ResizeObserver(resize).observe(viewport);
window.addEventListener('orientationchange', () => setTimeout(resize, 180));
window.addEventListener('resize', resize);
requestAnimationFrame(resize);
function animate(now = performance.now()) {
  requestAnimationFrame(animate);
  controls.update();
  if (selectionBox.visible) selectionBox.update();
  if (isPlaying) {
    const delta = Math.min(0.05, Math.max(0, (now - lastFrameTime) / 1000));
    const time = (now - playStartTime) / 1000;
    lastFrameTime = now;
    for (const { target, callback } of runtimeCallbacks) {
      try { callback({ object: target, time, delta, THREE }); }
      catch (error) { console.error('onUpdate script error', error); }
    }
  }
  renderer.render(scene, camera);
}
updateModeUI();
animate();
refreshList();
$('loading')?.remove();
