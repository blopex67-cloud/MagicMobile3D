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
  document.addEventListener('deviceready', () => { window.AndroidFullScreen?.immersiveMode?.(()=>{},()=>{}); });
  window.screen?.orientation?.lock?.('landscape').catch(() => {});
  window.cordova?.plugins?.screenOrientation?.setOrientation?.('landscape');
} catch (error) { console.info('Landscape lock is configured in Android.', error); }

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x202329);
scene.fog = new THREE.Fog(0x202329, 25, 75);
const camera3D = new THREE.PerspectiveCamera(48, 1, 0.1, 500);
camera3D.position.set(6.3, 4.4, 7.5);
let camera = camera3D;
let camera2D = null;
let controls;
let transformControls;
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.setClearColor(0x202329, 1);
renderer.domElement.setAttribute('aria-label', 'Visor de escenas 2D y 3D');
viewport.appendChild(renderer.domElement);

const hemisphere = new THREE.HemisphereLight(0xe5efff, 0x34313a, 2.1);
scene.add(hemisphere);
const sun = new THREE.DirectionalLight(0xfff1d8, 3.1);
sun.position.set(4, 8, 5);
scene.add(sun);
const grid3D = new THREE.GridHelper(24, 24, 0xa1a8b4, 0x51565f);
grid3D.position.y = -0.02;
scene.add(grid3D);
const axes3D = new THREE.AxesHelper(1.4);
axes3D.visible = false;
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
let selectedHud = null;
const hudObjects = [];
const hudClickCallbacks = new Map();
let draggedObject = null;
let playCamera = null;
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
  const draw = (object, depth = 0) => {
    const button = document.createElement('button');
    button.className = `object-row${selected === object ? ' selected' : ''}`;
    button.dataset.kind = object.userData.kind || 'object';
    button.style.paddingLeft = `${5 + depth * 12}px`;
    button.draggable = true;
    button.textContent = `${object.name || 'Object'}${object.userData.script ? '  { }' : ''}`;
    button.onclick = () => { choose(object); $('inspector').classList.add('open'); };
    button._sceneObject = object;
    let touchStart = null;
    button.addEventListener('pointerdown', (event) => { if (event.pointerType === 'touch' || event.pointerType === 'pen') { touchStart = { x:event.clientX, y:event.clientY, id:event.pointerId }; button.setPointerCapture?.(event.pointerId); draggedObject = null; } });
    button.addEventListener('pointermove', (event) => { if (!touchStart || touchStart.id !== event.pointerId) return; if (Math.hypot(event.clientX-touchStart.x,event.clientY-touchStart.y)>14) { draggedObject=object; event.preventDefault(); const over=document.elementFromPoint(event.clientX,event.clientY)?.closest('.object-row'); document.querySelectorAll('.object-row').forEach((row)=>row.classList.toggle('drag-over',row===over&&row._sceneObject!==object)); } });
    button.addEventListener('pointerup', (event) => { if (!touchStart || touchStart.id !== event.pointerId) return; if (draggedObject) { const over=document.elementFromPoint(event.clientX,event.clientY)?.closest('.object-row'); if(over?._sceneObject) parentObject(draggedObject,over._sceneObject); document.querySelectorAll('.object-row').forEach((row)=>row.classList.remove('drag-over')); event.preventDefault(); } touchStart=null;draggedObject=null; });
    button.addEventListener('pointercancel', () => { touchStart=null;draggedObject=null;document.querySelectorAll('.object-row').forEach((row)=>row.classList.remove('drag-over')); });
    button.addEventListener('dragstart', () => { draggedObject = object; });
    button.addEventListener('dragover', (event) => { if (draggedObject && draggedObject !== object) { event.preventDefault(); button.classList.add('drag-over'); } });
    button.addEventListener('dragleave', () => button.classList.remove('drag-over'));
    button.addEventListener('drop', (event) => { event.preventDefault(); button.classList.remove('drag-over'); if (draggedObject && draggedObject !== object) parentObject(draggedObject, object); draggedObject = null; });
    list.append(button);
    for (const child of object.children.filter((item) => objects.includes(item))) draw(child, depth + 1);
  };
  for (const object of objects.filter((item) => !objects.includes(item.parent))) draw(object);
}
function parentObject(child, parent) {
  if (!child || !parent || child === parent || child.userData.kind === 'hud' || parent.userData.kind === 'hud') return;
  let ancestor = parent;
  while (ancestor) { if (ancestor === child) { toast('No se puede crear una jerarquía circular'); return; } ancestor = ancestor.parent; }
  parent.attach(child);
  refreshList();
  choose(child);
  toast(`${child.name} ahora es hijo de ${parent.name}`);
}
function addGameCamera() {
  const cam = new THREE.PerspectiveCamera(60, 1, 0.1, 1000);
  cam.name = `Camera ${++serial}`;
  cam.userData.kind = 'camera';
  cam.userData.main = !objects.some((object) => object.userData.kind === 'camera');
  cam.position.set(0, 2.4, 5);
  cam.lookAt(0, 0.6, 0);
  const glyph = new THREE.Group();
  glyph.name = 'Camera icon';
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.24, 0.22), new THREE.MeshBasicMaterial({color:0x91c6ff}));
  const lens = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.22, 8), new THREE.MeshBasicMaterial({color:0xd7ebff}));
  lens.rotation.x = -Math.PI / 2; lens.position.z = -0.2; glyph.add(body,lens); cam.add(glyph); cam.userData.editorGlyph = glyph;
  scene.add(cam); objects.push(cam); choose(cam); refreshList();
  return cam;
}
function addHudWidget(type = 'text', text, iconUrl = '') {
  const item = { name: `${type === 'button' ? 'HUD Button' : type === 'image' ? 'Web Icon' : 'HUD Text'} ${++serial}`, kind: 'hud', type, text: text || (type === 'button' ? 'BUTTON' : 'Text'), iconUrl, x: type === 'button' ? 78 : 6, y: type === 'button' ? 82 : 8, element: null };
  hudObjects.push(item);
  const el = document.createElement('div');
  el.className = `hud-widget${type === 'button' ? ' hud-button' : ''}${type === 'image' ? ' hud-image' : ''}`;
  if (type === 'image') { const image=document.createElement('img');image.src=iconUrl;image.alt='HUD icon';el.append(image); } else el.textContent = item.text;
  el.style.left = `${item.x}%`; el.style.top = `${item.y}%`;
  el.dataset.hud = 'true';
  if(type==='button') el.addEventListener('click',()=>{ if(!isPlaying) return; for(const fn of (hudClickCallbacks.get(item.text)||[])) { try{fn(item);}catch(error){console.error('HUD click callback error',error);} } });
  el.addEventListener('pointerdown', (event) => {
    if (!is2D || isPlaying) return;
    event.preventDefault(); event.stopPropagation(); selectedHud = item;
    document.querySelectorAll('.hud-widget').forEach((node) => node.classList.toggle('selected', node === el));
    const r = $('viewport').getBoundingClientRect();
    const move = (e) => { item.x = THREE.MathUtils.clamp((e.clientX-r.left)/r.width*100,0,95); item.y=THREE.MathUtils.clamp((e.clientY-r.top)/r.height*100,0,92); el.style.left=`${item.x}%`;el.style.top=`${item.y}%`; };
    const end=()=>{window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',end);};
    window.addEventListener('pointermove',move);window.addEventListener('pointerup',end,{once:true});
  });
  $('hudCanvas').append(el); item.element = el;
  if (!is2D && !isPlaying) toast('HUD añadido: abre 2D / HUD para colocarlo');
  return item;
}
function refreshHudVisibility() {
  $('hudCanvas').style.display = (is2D || isPlaying) && hudObjects.length ? 'block' : 'none';
  for (const item of hudObjects) if (item.element) item.element.style.display = (is2D || isPlaying) ? '' : 'none';
}
function parentAndRefresh() { refreshList(); }

function updateInspector() {
  if (!selected) return;
  $('selectedName').textContent = selected.name || 'Object';
  for (const [id, axis] of [['posX','x'],['posY','y'],['posZ','z']]) $(id).value = selected.position[axis].toFixed(2);
  for (const [id, axis] of [['rotX','x'],['rotY','y'],['rotZ','z']]) $(id).value = THREE.MathUtils.radToDeg(selected.rotation[axis]).toFixed(0);
  for (const [id, axis] of [['scaleX','x'],['scaleY','y'],['scaleZ','z']]) $(id).value = selected.scale[axis].toFixed(2);
  selectionBox.setFromObject(selected);
}
function choose(object) {
  selectedHud = null;
  document.querySelectorAll('.hud-widget').forEach((node) => node.classList.remove('selected'));
  selected = object;
  refreshList();
  if (!object) {
    transformControls?.detach();
    selectionBox.visible = false;
    $('mainCameraBtn').style.display = 'none';
    $('selectedName').textContent = 'Properties';
    $('scriptTarget').textContent = 'JavaScript · selecciona un objeto';
    $('codeEditor').value = '';
    $('codeEditor').disabled = true;
    return;
  }
  $('codeEditor').disabled = false;
  $('mainCameraBtn').style.display = object.userData.kind === 'camera' ? 'block' : 'none';
  $('mainCameraBtn').textContent = object.userData.main ? '✓ Cámara de juego principal' : '◎ Usar como cámara de juego';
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
  refreshHudVisibility();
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
  axes3D.visible = false;
  grid2D.visible = false;
  bindControls();
  if (savedEditorView) controls.target.copy(savedEditorView.target);
  controls.update();
  updateModeUI();
  $('statusText').textContent = 'Escena lista';
  choose(selected);
  resize();
}

// New project starts empty; only the editor grid is visible.
function restoreScene() {
  try {
    const data = JSON.parse(localStorage.getItem('magicmobile3d-scene-v7') || 'null');
    if (!Array.isArray(data?.objects)) return false;
    for (const object of [...objects]) scene.remove(object);
    objects.length = 0;
    const parentLinks = [];
    for (const saved of data.objects) {
      let object;
      if (saved.kind === 'camera') { object = addGameCamera(); }
      else if (saved.kind === 'light') { object = addPointLight(); }
      else if (saved.kind === 'hud') { addHudWidget(saved.type, saved.text, saved.iconUrl); const h=hudObjects[hudObjects.length-1]; h.x=saved.x;h.y=saved.y;h.name=saved.name;h.element.style.left=`${h.x}%`;h.element.style.top=`${h.y}%`; continue; }
      else if (saved.kind === '2d') {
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
      if(saved.parent) parentLinks.push([object,saved.parent]);
      if(saved.main) object.userData.main=true;
    }
    for(const [child,parentName] of parentLinks){const parent=objects.find(o=>o.name===parentName);if(parent)parent.add(child);}
    for (const h of (data.hud || [])) { const item=addHudWidget(h.type,h.text,h.iconUrl); item.name=h.name||item.name;item.x=h.x??item.x;item.y=h.y??item.y;item.element.style.left=`${item.x}%`;item.element.style.top=`${item.y}%`; }
    refreshHudVisibility();
    return true;
  } catch (error) { console.warn('Could not restore scene', error); return false; }
}
if (restoreScene()) choose(objects[0] || null); else choose(null);

$('objectsToggle').onclick = () => $('drawer').classList.toggle('open');
$('objectsTab').onclick = () => { $('objectsTab').classList.add('active');$('assetsTab').classList.remove('active');$('objectPane').classList.add('active');$('assetPane').classList.remove('active'); };
$('assetsTab').onclick = () => { $('assetsTab').classList.add('active');$('objectsTab').classList.remove('active');$('assetPane').classList.add('active');$('objectPane').classList.remove('active'); };
for (const button of document.querySelectorAll('[data-asset="box"]')) button.onclick = () => addPrimitive('box');
for (const button of document.querySelectorAll('[data-asset="sphere"]')) button.onclick = () => addPrimitive('sphere');
for (const button of document.querySelectorAll('[data-asset="plane"]')) button.onclick = () => addPrimitive('plane');
$('assetImport').onclick = () => $('fileInput').click();
$('assetCamera').onclick = addGameCamera;
function addPointLight() {
  const light = new THREE.PointLight(0xffd995, 20, 13);
  light.position.set(0, 2.5, 0);
  light.name = `Point Light ${++serial}`;
  light.userData.kind = 'light';
  const marker = new THREE.Mesh(new THREE.SphereGeometry(0.12, 14, 8), new THREE.MeshBasicMaterial({ color: 0xffdf9a }));
  light.add(marker); scene.add(light); objects.push(light); choose(light); toast('Luz añadida'); return light;
}
$('assetLight').onclick = addPointLight;
$('assetHudText').onclick = () => { if(!is2D) enter2D(); addHudWidget('text','SCORE: 0'); };
$('assetHudButton').onclick = () => { if(!is2D) enter2D(); addHudWidget('button','START'); };
$('assetWebIcon').onclick = () => { const url=window.prompt('Pega la URL directa de una imagen o icono SVG:','https://'); if(url && /^https:\/\//i.test(url)) { const h=addHudWidget('image','',url); if(!is2D) enter2D(); refreshHudVisibility(); } else if(url) toast('Usa una URL HTTPS directa de imagen o SVG'); };
for (const iconButton of document.querySelectorAll('[data-icon]')) iconButton.onclick = () => addHudWidget('text',iconButton.dataset.icon);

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
  if (selectedHud && is2D) { selectedHud.element.remove(); hudObjects.splice(hudObjects.indexOf(selectedHud),1); selectedHud=null; refreshHudVisibility(); toast('Elemento HUD eliminado'); return; }
  if (!selected) { toast('Selecciona un objeto para eliminarlo'); return; }
  transformControls.detach(); for(const child of [...selected.children]) scene.attach(child); scene.remove(selected); objects.splice(objects.indexOf(selected), 1);
  selected = null; selectionBox.visible = false; $('selectedName').textContent = 'Properties'; refreshList(); toast('Objeto eliminado');
};

// Import GLB, GLTF, FBX and OBJ. FBX/OBJ are parsed from the chosen file; GLB is recommended for portable assets.
$('assetImport').onclick = () => $('fileInput').click();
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
    const data = { version: 7, objects: objects.filter((object) => ['box','sphere','plane','2d','model','camera','light'].includes(object.userData.kind)).map((object) => ({ name: object.name, kind: object.userData.kind, position: object.position.toArray(), rotation: object.rotation.toArray(), scale: object.scale.toArray(), color: object.material?.color?.getHex?.() ?? 0x8b91ff, script: object.userData.script || '', parent: objects.includes(object.parent) ? object.parent.name : null, main: !!object.userData.main, intensity: object.intensity, distance: object.distance })) , hud: hudObjects.map(({name,type,text,iconUrl,x,y})=>({name,type,text,iconUrl,x,y})) };
    localStorage.setItem('magicmobile3d-scene-v7', JSON.stringify(data));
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
    addHudText: (text = 'HUD', x = 5, y = 5) => { const h=addHudWidget('text',String(text));h.x=Number(x);h.y=Number(y);h.element.style.left=`${h.x}%`;h.element.style.top=`${h.y}%`;refreshHudVisibility();return h; },
    addHudButton: (text = 'BUTTON', x = 75, y = 80) => { const h=addHudWidget('button',String(text));h.x=Number(x);h.y=Number(y);h.element.style.left=`${h.x}%`;h.element.style.top=`${h.y}%`;refreshHudVisibility();return h; },
    addHudImage: (url, x = 5, y = 5) => { const h=addHudWidget('image','',String(url));h.x=Number(x);h.y=Number(y);h.element.style.left=`${h.x}%`;h.element.style.top=`${h.y}%`;refreshHudVisibility();return h; },
    onHudClick: (buttonText, callback) => { if(typeof callback==='function'){const key=String(buttonText);const list=hudClickCallbacks.get(key)||[];list.push(callback);hudClickCallbacks.set(key,list);} },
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
$('mainCameraBtn').onclick = () => { if(!selected || selected.userData.kind!=='camera') return; for(const o of objects) if(o.userData.kind==='camera') o.userData.main = o===selected; $('mainCameraBtn').textContent='✓ Cámara de juego principal'; refreshList(); toast(`${selected.name} será la cámara de Play`); };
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
  hudClickCallbacks.clear();
  isPlaying = true;
  savedEditorVisibility = { grid3D: grid3D.visible, grid2D: grid2D.visible, axes3D: axes3D.visible };
  grid3D.visible = false;
  grid2D.visible = false;
  axes3D.visible = false;
  transformControls.detach();
  transformControls.getHelper().visible = false;
  selectionBox.visible = false;
  controls.enabled = false;
  playCamera = objects.find((o) => o.userData.kind === 'camera' && o.userData.main) || objects.find((o) => o.userData.kind === 'camera') || null;
  if(!playCamera) toast('Añade una Game Camera en Assets para jugar desde una cámara de escena');
  for (const o of objects) if (o.userData.editorGlyph) o.userData.editorGlyph.visible = false;
  $('workspace').classList.add('game-mode');
  $('app').classList.add('game-mode');
  refreshHudVisibility();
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
  $('app').classList.remove('game-mode');
  $('gameOverlay').classList.remove('open');
  $('playBtn').classList.remove('is-playing');
  $('playBtn').textContent = '▶ Play';
  if (savedEditorVisibility) { grid3D.visible=savedEditorVisibility.grid3D; grid2D.visible=savedEditorVisibility.grid2D; axes3D.visible=savedEditorVisibility.axes3D; }
  for (const o of objects) if (o.userData.editorGlyph) o.userData.editorGlyph.visible = true;
  playCamera = null; refreshHudVisibility();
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
$('tab2d').onclick = () => { if (isPlaying) stopPlay(); if (!is2D) enter2D(); $('codePanel').classList.remove('open'); refreshHudVisibility(); };
$('tab3d').addEventListener('click', refreshHudVisibility);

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
  for(const o of objects) if(o.userData.kind==='camera'){o.aspect=width/height;o.updateProjectionMatrix();}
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
  const renderCamera = isPlaying && playCamera ? playCamera : camera;
  if (renderCamera !== camera) renderCamera.updateMatrixWorld(true);
  renderer.render(scene, renderCamera);
}
updateModeUI();
animate();
refreshList();
refreshHudVisibility();
$('loading')?.remove();
