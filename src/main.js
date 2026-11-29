import * as THREE from 'three';
import { createLuaRuntime } from './lua-runtime.js';
import { createLuaArtifactRegistry } from './lua-artifacts.js';
import { readLuaScript, writeLuaScript, adoptLuaScript } from './lua-script-store.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import './style.css';

const $ = (id) => document.getElementById(id);
const luaEngine=createLuaRuntime(window.fengari);
const HUD_ICONS={play:'<path d="m8 5 12 7-12 7z"/>',pause:'<path d="M8 5h3v14H8zM15 5h3v14h-3z"/>',jump:'<path d="M12 19V5m-6 6 6-6 6 6"/>',hand:'<path d="M8 12V6a2 2 0 0 1 4 0v5-7a2 2 0 0 1 4 0v8-5a2 2 0 0 1 4 0v7a7 7 0 0 1-7 7h-1a7 7 0 0 1-6-3l-3-4a2 2 0 0 1 3-2z"/>',bag:'<path d="M4 8h16l-1 12H5L4 8Zm4 0a4 4 0 0 1 8 0"/>',heart:'<path d="M20.8 8.6c0 4.2-8.8 10-8.8 10S3.2 12.8 3.2 8.6A4.5 4.5 0 0 1 12 6.4a4.5 4.5 0 0 1 8.8 2.2Z"/>',gear:'<circle cx="12" cy="12" r="3"/><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.8-.7a8 8 0 0 1-1.6.9l-.3 1.9h-2.8l-.3-1.9a8 8 0 0 1-1.7-.9l-1.7.7-1.4-2.4 1.4-1.1a7 7 0 0 1 0-2l-1.4-1.1 1.4-2.4 1.7.7a8 8 0 0 1 1.7-.9l.3-1.9h2.8l.3 1.9a8 8 0 0 1 1.6.9l1.8-.7 1.4 2.4-1.4 1.1a7 7 0 0 1-.1 2Z"/>',sword:'<path d="m14 6 4-4 4 4-4 4m-2-2L7 17m-2 0 2 2-3 3-2-2z"/>'};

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
let postComposer=null,postRenderPass=null,bloomPass=null;
let postFxSettings={enabled:false,bloom:0.8,threshold:0.75,vignette:0.35,grain:0.08,saturation:1};
function ensurePostComposer(){if(postComposer)return;postComposer=new EffectComposer(renderer);postRenderPass=new RenderPass(scene,camera);bloomPass=new UnrealBloomPass(new THREE.Vector2(Math.max(1,viewport.clientWidth),Math.max(1,viewport.clientHeight)),postFxSettings.bloom,0.35,postFxSettings.threshold);postComposer.addPass(postRenderPass);postComposer.addPass(bloomPass);postComposer.setSize(Math.max(1,viewport.clientWidth),Math.max(1,viewport.clientHeight));}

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
let snapEnabled = false;
let luaScriptRuntime = new Map();
const luaArtifactRegistry=createLuaArtifactRegistry();
const luaNodeHandleRegistry=new Map();
const luaShaderHandleRegistry=new Map();
const luaHudHandleRegistry=new Map();
const luaLiveShaders=new Set();
let luaHandleSequence=0;
let isPlaying = false;
let is2D = false;
let savedEditorView = null;
let savedEditorVisibility = null;
let savedPlayObjectVisibility = null;
let runtimeCallbacks = [];
let joystickEnabled = false;
const joystickState = { x: 0, y: 0, active: false };
const joystickElement = $('touchJoystick');
const joystickKnob = $('joystickKnob');
let joystickPointerId = null;
let selectedHud = null;
const hudObjects = [];
let saved3DVisibility = null;
let savedSelected3D = null;
const pendingSavedModels = [];
let storedSceneData = null;
const animationMixers = new Map();
const hudClickCallbacks = new Map();
let draggedObject = null;
let playCamera = null;
let playTransformSnapshot = null;
let playObjectSet = null;
let currentEnvironmentKey = 'none';
let currentEnvironmentTexture = null;
let saved2DEnvironment = null;
let environmentLoadToken = 0;
const materialTextureCache = new Map();
const originalMaterials = new WeakMap();
const materialRevision = new WeakMap();
let materialApplyCounter = 0;
const PBR_SETS = {
  aerial_rocks_02: { label: 'Aerial Rocks 02', size: '2K', base: '/assets/pbr/aerial_rocks_02/', maps: { color: 'diffuse.jpg', normal: 'normal.jpg', roughness: 'roughness.jpg' } },
  concrete_floor_02: { label: 'Concrete Floor 02', size: '2K', base: '/assets/pbr/concrete_floor_02/', maps: { color: 'diffuse.jpg', normal: 'normal.jpg', roughness: 'roughness.jpg' } },
  oak_wood_planks: { label: 'Oak Wood Planks', size: '1K', base: '/assets/pbr/oak_wood_planks/', maps: { color: 'diffuse.jpg', normal: 'normal.jpg', roughness: 'roughness.jpg' } },
  rusty_metal: { label: 'Rusty Metal', size: '1K', base: '/assets/pbr/rusty_metal/', maps: { color: 'diffuse.jpg', normal: 'normal.jpg', roughness: 'roughness.jpg' } },
  brick_4: { label: 'Brick 4', size: '1K', base: '/assets/pbr/brick_4/', maps: { color: 'diffuse.jpg', normal: 'normal.jpg', roughness: 'roughness.jpg' } },
  grass_ground: { label: 'Grass Ground', size: '1K', base: '/assets/pbr/grass_ground/', maps: { color: 'diffuse.jpg', normal: 'normal.jpg', roughness: 'roughness.jpg' } },
};
const ENVIRONMENTS = {
  brown_photostudio_02: { label: 'Warm Studio', url: '/assets/skies/brown_photostudio_02_2k.hdr' },
  autumn_forest_01: { label: 'Autumn Forest', url: '/assets/skies/autumn_forest_01_2k.hdr' },
};
const materialTextureLoader = new THREE.TextureLoader();
const soundPlayers = new Map();
let soundAudioContext=null;
let activeSoundNode = null;
const WORLD_DEFAULTS={ambient:2.1,ambientColor:'#e5efff',sunIntensity:3.1,skyBrightness:1,shadows:true,fogEnabled:false,fogColor:'#202329',fogNear:25,fogFar:75};
let activeWorldEnvironment=null;
let worldSettings={...WORLD_DEFAULTS};
const worldFogDefault=scene.fog;
let playStartTime = 0;
let lastFrameTime = 0;
let sceneSaveTimer = null;
let activeHudDrag = null;
let activeHudJoyPointer = null;
function scheduleSceneSave(){clearTimeout(sceneSaveTimer);sceneSaveTimer=setTimeout(()=>{if(typeof persistScene==='function')persistScene(false);},350);}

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
  resetJoystick();
  const showLegacyJoystick=isPlaying&&!hudObjects.some(item=>item.type==='joystick');
  joystickElement.style.display=showLegacyJoystick?'flex':'none';
  joystickElement.classList.toggle('visible',showLegacyJoystick);
}
function disableJoystick() {
  joystickEnabled = false;
  joystickElement.style.display='none';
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
  if (is2D) {
    const root = document.createElement('div'); root.className='two-d-root'; root.textContent='▾ 2D Scene'; list.append(root);
    for (const item of hudObjects) {
      const row=document.createElement('button'); row.className=`object-row hud-tree-row${selectedHud===item?' selected':''}`; row.style.paddingLeft='18px'; row.textContent=`${item.type==='button'?'Button':item.type==='joystick'?'Joystick':item.type==='image'?'Icon':'Text'} · ${item.text||item.name}`;
      row.onclick=()=>selectHud(item); list.append(row);
    }
    return;
  }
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
function selectHud(item) {
  selected=null;selectedHud=item;$('duplicateObjectBtn').style.display='none';$('resetTransformBtn').style.display='none';$('worldEnvironmentInspector').style.display='none';$('soundInspector').style.display='none';$('particleInspector').style.display='none';$('hudCanvas').style.display='block';$('hudEmptyState').style.display='none';
  transformControls.detach();selectionBox.visible=false;
  document.querySelectorAll('.hud-widget').forEach((node)=>node.classList.toggle('selected',node===item.element));
  $('transformInspector').style.display='none';$('materialInspector').style.display='none';$('hudInspector').style.display='block';$('scriptExports').style.display='none';$('modelAnimations').style.display='none';$('mainCameraBtn').style.display='none';$('objectScriptBtn').style.display='none';
  $('selectedName').textContent=item.name;$('hudTextValue').value=item.text||'';$('hudX').value=Number(item.x).toFixed(1);$('hudY').value=Number(item.y).toFixed(1);$('hudScale').value=item.scale||1;$('hudIconSelect').value=item.icon||'';
  $('hudIconField').style.display=item.type==='button'?'block':'none';$('hudTextField').style.display=['image','joystick'].includes(item.type)?'none':'block';
  refreshList();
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
function addGameCamera(options={}) {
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
  scene.add(cam); objects.push(cam); if(is2D&&!options.runtimeOwner){cam.visible=false;saved3DVisibility?.push([cam,true]);} if(options.runtimeOwner)trackLuaObject(options.runtimeOwner,cam);else choose(cam); refreshList();
  return cam;
}
function renderHudWidget(item) {
  const el=item.element; if(!el)return;el.replaceChildren();
  if(item.type==='joystick'){
    const ring=document.createElement('div');ring.className='hud-joystick-ring';const knob=document.createElement('div');knob.className='hud-joystick-knob';ring.append(knob);const label=document.createElement('small');label.className='hud-joystick-label';label.textContent='MOVER';el.append(ring,label);
  }else if(item.type==='button'&&item.icon&&HUD_ICONS[item.icon]){
    const icon=document.createElementNS('http://www.w3.org/2000/svg','svg');icon.setAttribute('viewBox','0 0 24 24');icon.setAttribute('aria-hidden','true');icon.innerHTML=HUD_ICONS[item.icon];const label=document.createElement('span');label.textContent=item.text||'BUTTON';el.append(icon,label);
  }else el.textContent=item.text||'';
  el.style.left=`${item.x}%`;el.style.top=`${item.y}%`;el.style.transform=`scale(${item.scale||1})`;applyHudStyle(item,item.style);el.classList.toggle('selected',selectedHud===item&&is2D);
}
function clampHudPosition(item,x,y){
  const rect=$('viewport').getBoundingClientRect();const el=item.element;
  const w=(el?.offsetWidth||40)*(item.scale||1),h=(el?.offsetHeight||28)*(item.scale||1);const sx=(w/Math.max(rect.width,1))*100,sy=(h/Math.max(rect.height,1))*100;
  item.x=THREE.MathUtils.clamp(x,0,Math.max(0,100-sx));item.y=THREE.MathUtils.clamp(y,0,Math.max(0,100-sy));
  el.style.left=`${item.x}%`;el.style.top=`${item.y}%`;
  if(selectedHud===item){$('hudX').value=item.x.toFixed(1);$('hudY').value=item.y.toFixed(1);}
}
function finishHudDrag(event){
  if(!activeHudDrag||event.pointerId!==activeHudDrag.pointerId)return;
  const {item,move}=activeHudDrag;window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',finishHudDrag);window.removeEventListener('pointercancel',finishHudDrag);window.removeEventListener('blur',cancelHudDrag);
  activeHudDrag=null;item.element?.classList.remove('dragging');scheduleSceneSave();
}
function cancelHudDrag(){if(!activeHudDrag)return;const {item,move}=activeHudDrag;window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',finishHudDrag);window.removeEventListener('pointercancel',finishHudDrag);window.removeEventListener('blur',cancelHudDrag);item.element?.classList.remove('dragging');activeHudDrag=null;scheduleSceneSave();}
function trackLuaCleanup(owner,cleanup){luaArtifactRegistry.track(owner,cleanup);}
function luaProxyGet(value,key){try{if(value&&typeof value.get==='function'&&typeof value.has==='function')return value.get(key);if(value&&typeof value==='object')return value[key];}catch{}return undefined;}
function luaObjectHandle(node,owner,removeOnCleanup=false){if(!node?.isObject3D)return node;node.userData||={};let id=node.userData.__magicLuaObjectHandle;if(!id){id=`node-${++luaHandleSequence}`;node.userData.__magicLuaObjectHandle=id;}node.__magicLuaObjectHandle=id;luaNodeHandleRegistry.set(id,node);if(owner)trackLuaCleanup(owner,()=>{luaNodeHandleRegistry.delete(id);if(node.userData.__magicLuaObjectHandle===id)delete node.userData.__magicLuaObjectHandle;if(node.__magicLuaObjectHandle===id)delete node.__magicLuaObjectHandle;if(removeOnCleanup){if(selected===node)choose(null);const idx=objects.indexOf(node);if(idx>=0)objects.splice(idx,1);node.parent?.remove(node);node.traverse(child=>{child.geometry?.dispose?.();for(const mat of(Array.isArray(child.material)?child.material:[child.material]))mat?.dispose?.();});}});return node;}
function resolveLuaNode(value){if(value?.isObject3D)return value;const id=luaProxyGet(value,'__magicLuaObjectHandle');return id?luaNodeHandleRegistry.get(id)||null:null;}
function luaVector3(value){if(value?.isVector3)return value;if(luaProxyGet(value,'isVector3'))return new THREE.Vector3(Number(luaProxyGet(value,'x')),Number(luaProxyGet(value,'y')),Number(luaProxyGet(value,'z')));return null;}
function luaColor(value){if(value?.isColor)return value;if(luaProxyGet(value,'isColor'))return new THREE.Color().setRGB(Number(luaProxyGet(value,'r')),Number(luaProxyGet(value,'g')),Number(luaProxyGet(value,'b')));return value;}
function luaHudHandle(item,owner=null){if(!item)return null;const id=`hud-${item.id}`;luaHudHandleRegistry.set(id,item);if(owner)trackLuaCleanup(owner,()=>luaHudHandleRegistry.delete(id));return {__magicHudHandle:id};}
function resolveLuaHud(value){if(value&&typeof value==='object'&&value.id&&value.element)return value;const id=luaProxyGet(value,'__magicHudHandle');return id?luaHudHandleRegistry.get(id)||null:null;}
function luaShaderHandle(material){if(!material?.isShaderMaterial)return null;const id=`shader-${++luaHandleSequence}`;luaShaderHandleRegistry.set(id,material);return {__magicShaderHandle:id};}
function resolveLuaShader(value){if(value?.isShaderMaterial)return value;const id=luaProxyGet(value,'__magicShaderHandle');return id?luaShaderHandleRegistry.get(id)||null:null;}
function trackLuaObject(owner,node){if(!node?.isObject3D)return node;node.userData.luaRuntimeOnly=true;luaObjectHandle(node,owner,true);return node;}
function cleanupLuaArtifacts(owner){try{luaArtifactRegistry.clear(owner);}catch(error){console.warn('Lua artifact cleanup',error);}refreshHudVisibility();refreshList();}
function applyHudStyle(item,style={}){if(!item?.element)return;const input=style&&typeof style==='object'?style:{};item.style={...(item.style||{}),...input};const el=item.element,s=item.style;for(const key of ['color','backgroundColor','borderColor','fontFamily','fontWeight','fontStyle','textShadow','boxShadow'])if(s[key]!=null)el.style[key==='backgroundColor'?'backgroundColor':key]=String(s[key]);if(s.opacity!=null)el.style.opacity=String(THREE.MathUtils.clamp(Number(s.opacity),0,1));if(s.fontSize!=null)el.style.fontSize=`${THREE.MathUtils.clamp(Number(s.fontSize)||14,7,72)}px`;if(s.radius!=null)el.style.borderRadius=`${THREE.MathUtils.clamp(Number(s.radius)||0,0,80)}px`;if(s.padding!=null)el.style.padding=`${THREE.MathUtils.clamp(Number(s.padding)||0,0,40)}px`;if(s.borderWidth!=null)el.style.borderWidth=`${THREE.MathUtils.clamp(Number(s.borderWidth)||0,0,8)}px`;if(s.accentColor)el.style.setProperty('--hud-accent',String(s.accentColor));}
function addHudWidget(type = 'text', text, icon = '', options={}) {
  const runtimeOwned=!!options.runtimeOwned;
  const item={id:`hud-${++serial}`,name:`${type==='button'?'HUD Button':type==='joystick'?'HUD Joystick':'HUD Text'} ${serial}`,kind:'hud',type,text:text||(type==='button'?'BUTTON':type==='joystick'?'':'Text'),icon,x:type==='joystick'?6:type==='button'?Math.max(4,78-(hudObjects.filter(o=>o.type==='button').length%5)*7):6,y:type==='joystick'?66:type==='button'?Math.max(8,82-(hudObjects.filter(o=>o.type==='button').length%5)*8):8+(hudObjects.filter(o=>o.type!=='button').length%6)*7,scale:1,element:null,runtimeOwned,style:options.style||{}};
  const el=document.createElement('div');el.className=`hud-widget${type==='button'?' hud-button':''}${type==='image'?' hud-image':''}${type==='joystick'?' hud-joystick':''}`;el.dataset.hudId=item.id;el.dataset.hud='true';item.element=el;renderHudWidget(item);
  if(type==='button')el.addEventListener('click',()=>{if(!isPlaying)return;for(const fn of(hudClickCallbacks.get(item.text)||[])){try{fn(item);}catch(error){console.error('HUD click callback error',error);}}});
  let hudJoystickPointerId=null;
  const moveHudJoystick=(event)=>{const ring=el.querySelector('.hud-joystick-ring');if(!ring)return;const rect=ring.getBoundingClientRect();const maxRadius=rect.width*0.31;let dx=event.clientX-(rect.left+rect.width/2),dy=event.clientY-(rect.top+rect.height/2);const length=Math.hypot(dx,dy);if(length>maxRadius){dx=dx/length*maxRadius;dy=dy/length*maxRadius;}joystickState.x=dx/maxRadius;joystickState.y=dy/maxRadius;joystickState.active=Math.hypot(dx,dy)>2;const knob=el.querySelector('.hud-joystick-knob');if(knob)knob.style.transform=`translate(${dx}px,${dy}px)`;};
  const releaseHudJoystick=(event)=>{if(hudJoystickPointerId!==event.pointerId)return;hudJoystickPointerId=null;joystickState.x=0;joystickState.y=0;joystickState.active=false;const knob=el.querySelector('.hud-joystick-knob');if(knob)knob.style.transform='translate(0px,0px)';};
  el.addEventListener('pointermove',event=>{if(type==='joystick'&&isPlaying&&event.pointerId===hudJoystickPointerId){event.preventDefault();moveHudJoystick(event);}});
  el.addEventListener('pointerup',releaseHudJoystick);el.addEventListener('pointercancel',releaseHudJoystick);el.addEventListener('lostpointercapture',releaseHudJoystick);
  el.addEventListener('pointerdown',(event)=>{
    if(type==='joystick'&&isPlaying&&event.button===0){event.preventDefault();event.stopPropagation();hudJoystickPointerId=event.pointerId;el.setPointerCapture?.(event.pointerId);joystickEnabled=true;moveHudJoystick(event);return;}
    if(!is2D||isPlaying||event.button!==0)return;
    event.preventDefault();event.stopPropagation();selectHud(item);el.classList.add('dragging');
    const rect=$('viewport').getBoundingClientRect();const startX=event.clientX,startY=event.clientY,startLeft=item.x,startTop=item.y;
    const move=(e)=>{if(!activeHudDrag||e.pointerId!==activeHudDrag.pointerId)return;e.preventDefault();clampHudPosition(item,startLeft+(e.clientX-startX)/Math.max(rect.width,1)*100,startTop+(e.clientY-startY)/Math.max(rect.height,1)*100);};
    activeHudDrag={item,pointerId:event.pointerId,move};window.addEventListener('pointermove',move,{passive:false});window.addEventListener('pointerup',finishHudDrag);window.addEventListener('pointercancel',finishHudDrag);window.addEventListener('blur',cancelHudDrag);
  });
  $('hudCanvas').append(el);hudObjects.push(item);
  if(is2D&&!runtimeOwned)selectHud(item);else if(!runtimeOwned)toast('HUD añadido: abre 2D / HUD para editarlo');
  refreshHudVisibility();refreshList();if(runtimeOwned){trackLuaCleanup(options.owner,()=>{const index=hudObjects.indexOf(item);if(index>=0)hudObjects.splice(index,1);item.element?.remove();if(selectedHud===item){selectedHud=null;$('hudInspector').style.display='none';}});}else scheduleSceneSave();return item;
}
function refreshHudVisibility() {
  const overlay=$('postFxOverlay');if(overlay)overlay.style.display=isPlaying&&postFxSettings.enabled?'block':'none';
  const visible=(is2D||isPlaying);const canvas=$('hudCanvas');canvas.style.display=visible?'block':'none';canvas.style.pointerEvents=is2D?'auto':'none';
  const legacyJoystickVisible=isPlaying&&joystickEnabled&&!hudObjects.some(item=>item.type==='joystick');$('touchJoystick').style.display=legacyJoystickVisible?'flex':'none';$('touchJoystick').classList.toggle('visible',legacyJoystickVisible);
  for(const item of hudObjects)if(item.element){item.element.style.display=visible&&!item.hidden?'':'none';item.element.style.zIndex=selectedHud===item&&is2D?'3':'1';}
  const empty=$('hudEmptyState');if(empty)empty.style.display=is2D&&hudObjects.length===0?'grid':'none';
}
function parentAndRefresh() { refreshList(); }

function appAssetUrl(path){return new URL(String(path).replace(/^\/+/,''),new URL(import.meta.env.BASE_URL,document.baseURI)).href;}
function getMaterialMeshes(object){const meshes=[];object?.traverse?.(node=>{if(node.isMesh&&node!==object.userData?.editorGlyph&&!node.name?.includes('gizmo'))meshes.push(node);});return meshes;}
function copyMaterialState(material){return { color:material?.color?.getHexString?.() ? `#${material.color.getHexString()}` : '#ffffff', roughness:material?.roughness??0.42, metalness:material?.metalness??0.08 };}
function updateMaterialInspector(object){
  const allowed=new Set(['box','sphere','plane','cylinder','cone','torus','2d','model']);const meshes=allowed.has(object?.userData?.kind)?getMaterialMeshes(object):[];const panel=$('materialInspector');panel.style.display=meshes.length?'block':'none';if(!meshes.length)return;
  const config=object.userData.materialOverride||{};const material=meshes[0].material;const first=Array.isArray(material)?material[0]:material;const state=config.color?config:copyMaterialState(first);
  $('materialColor').value=state.color||'#ffffff';$('materialMetalness').value=String(state.metalness??0.08);$('metalnessValue').textContent=Number(state.metalness??0.08).toFixed(2);$('materialRoughness').value=String(state.roughness??0.42);$('roughnessValue').textContent=Number(state.roughness??0.42).toFixed(2);$('pbrSetSelect').value=config.pbrSet||'none';
}
function loadMaterialTexture(setKey,mapKey){
  const set=PBR_SETS[setKey];const filename=set?.maps?.[mapKey];if(!filename)return Promise.resolve(null);
  const url=appAssetUrl(set.base+filename);if(materialTextureCache.has(url))return Promise.resolve(materialTextureCache.get(url));
  return new Promise((resolve,reject)=>materialTextureLoader.load(url,texture=>{texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.colorSpace=mapKey==='color'?THREE.SRGBColorSpace:THREE.NoColorSpace;materialTextureCache.set(url,texture);resolve(texture);},undefined,reject));
}
async function applyMaterialConfig(object,config,{save=true}={}){
  if(!object)return false;const meshes=getMaterialMeshes(object);if(!meshes.length)return false;
  const revision=++materialApplyCounter;materialRevision.set(object,revision);
  const normalized={color:config.color||'#ffffff',roughness:THREE.MathUtils.clamp(Number(config.roughness??0.42),0,1),metalness:THREE.MathUtils.clamp(Number(config.metalness??0.08),0,1),pbrSet:PBR_SETS[config.pbrSet]?config.pbrSet:'none'};
  object.userData.materialOverride=normalized;if(save)scheduleSceneSave();
  let maps={color:null,normal:null,roughness:null};
  try{if(normalized.pbrSet!=='none')maps=await Promise.all(['color','normal','roughness'].map(key=>loadMaterialTexture(normalized.pbrSet,key))).then(([color,normal,roughness])=>({color,normal,roughness}));}
  catch(error){console.error('PBR texture load failed',error);toast('No se pudo cargar el set PBR; verifica los archivos locales');return false;}
  if(materialRevision.get(object)!==revision||(!object.parent && !objects.includes(object)))return false;
  for(const mesh of meshes){
    if(!originalMaterials.has(mesh))originalMaterials.set(mesh,(Array.isArray(mesh.material)?mesh.material:[mesh.material]).map(m=>m?.clone?.()||new THREE.MeshStandardMaterial()));
    const base=originalMaterials.get(mesh);const output=base.map(source=>{
      let material=source.clone();if(!material.isMeshStandardMaterial&&!material.isMeshPhysicalMaterial){const replacement=new THREE.MeshStandardMaterial();replacement.copy(material);material=replacement;}
      material.color?.set(normalized.color);material.roughness=normalized.roughness;material.metalness=normalized.metalness;
      if(normalized.pbrSet!=='none'){material.map=maps.color;material.normalMap=maps.normal;material.roughnessMap=maps.roughness;}
      material.needsUpdate=true;return material;
    });
    mesh.material=Array.isArray(mesh.material)?output:output[0];
  }
  object.userData.materialOverride=normalized;
  updateMaterialInspector(object);
  if(save)scheduleSceneSave();return true;
}
async function setEnvironmentSky(key,notify=true){
  const token=++environmentLoadToken;const previousKey=currentEnvironmentKey;const name=ENVIRONMENTS[key]?key:'none';currentEnvironmentKey=name;
  if($('environmentSelect'))$('environmentSelect').value=name;if($('worldSkySelect'))$('worldSkySelect').value=name;
  if(name==='none'){
    currentEnvironmentTexture?.dispose?.();currentEnvironmentTexture=null;const background=new THREE.Color(0x202329);if(is2D&&!isPlaying){saved2DEnvironment={background,environment:null};scene.background=background;scene.environment=null;}else{scene.environment=null;scene.background=background;}scene.environmentIntensity=Number(worldSettings.skyBrightness??1);
    if(notify)toast('Cielo quitado');if(typeof persistScene==='function')scheduleSceneSave();return true;
  }
  try{
    const texture=await new RGBELoader().loadAsync(appAssetUrl(ENVIRONMENTS[name].url));if(token!==environmentLoadToken){texture.dispose();return false;}
    texture.mapping=THREE.EquirectangularReflectionMapping;texture.needsUpdate=true;
    currentEnvironmentTexture?.dispose?.();currentEnvironmentTexture=texture;if(is2D&&!isPlaying){saved2DEnvironment={background:texture,environment:texture};scene.background=new THREE.Color(0x202329);scene.environment=null;}else{scene.background=texture;scene.environment=texture;}scene.environmentIntensity=Number(worldSettings.skyBrightness??1);
    if(notify)toast(`Cielo aplicado: ${ENVIRONMENTS[name].label} 2K`);if(typeof persistScene==='function')scheduleSceneSave();return true;
  }catch(error){console.error('HDRI load failed',error);if(token===environmentLoadToken){currentEnvironmentKey=previousKey;if($('environmentSelect'))$('environmentSelect').value=previousKey;if($('worldSkySelect'))$('worldSkySelect').value=previousKey;toast('No se pudo cargar el HDRI');}return false;}
}
function snapshotPlayState(){
  const transforms=new Map();for(const root of objects)root.traverse(node=>{if(!transforms.has(node))transforms.set(node,{parent:node.parent,position:node.position.clone(),quaternion:node.quaternion.clone(),scale:node.scale.clone()});});
  playObjectSet=new Set(objects);playTransformSnapshot=transforms;
}
function restorePlayState(){
  if(playObjectSet){for(const object of [...objects])if(!playObjectSet.has(object)){object.parent?.remove(object);object.traverse(node=>{node.geometry?.dispose?.();for(const material of(Array.isArray(node.material)?node.material:[node.material]))material?.dispose?.();});objects.splice(objects.indexOf(object),1);}if(selected&&!playObjectSet.has(selected))selected=null;}
  if(playTransformSnapshot){for(const [node,state] of playTransformSnapshot){if(state.parent&&node.parent!==state.parent)state.parent.add(node);node.position.copy(state.position);node.quaternion.copy(state.quaternion);node.scale.copy(state.scale);node.updateMatrix();node.updateMatrixWorld(true);}}
  for(const {mixer} of animationMixers.values()){mixer.stopAllAction();mixer.setTime(0);}
  playObjectSet=null;playTransformSnapshot=null;selectionBox.visible=false;if(selected&&!is2D){selectionBox.setFromObject(selected);}
  refreshList();if(selected&&!is2D)updateInspector();else if(!selected)choose(null);
}
$('environmentSelect').onchange=()=>setEnvironmentSky($('environmentSelect').value);
$('materialColor').oninput=()=>{if(!selected)return;applyMaterialConfig(selected,{...(selected.userData.materialOverride||copyMaterialState(getMaterialMeshes(selected)[0]?.material)),color:$('materialColor').value,pbrSet:$('pbrSetSelect').value},{save:true});};
$('materialMetalness').oninput=()=>{if(!selected)return;$('metalnessValue').textContent=Number($('materialMetalness').value).toFixed(2);applyMaterialConfig(selected,{...(selected.userData.materialOverride||copyMaterialState(getMaterialMeshes(selected)[0]?.material)),metalness:Number($('materialMetalness').value),pbrSet:$('pbrSetSelect').value},{save:true});};
$('materialRoughness').oninput=()=>{if(!selected)return;$('roughnessValue').textContent=Number($('materialRoughness').value).toFixed(2);applyMaterialConfig(selected,{...(selected.userData.materialOverride||copyMaterialState(getMaterialMeshes(selected)[0]?.material)),roughness:Number($('materialRoughness').value),pbrSet:$('pbrSetSelect').value},{save:true});};
$('applyPbrSet').onclick=async()=>{if(!selected){toast('Selecciona un objeto 3D primero');return;}const config=selected.userData.materialOverride||copyMaterialState(getMaterialMeshes(selected)[0]?.material);const button=$('applyPbrSet');button.disabled=true;button.textContent='Cargando texturas…';const success=await applyMaterialConfig(selected,{...config,pbrSet:$('pbrSetSelect').value},{save:true});button.disabled=false;button.textContent='Aplicar texturas PBR';if(success)toast($('pbrSetSelect').value==='none'?'Texturas quitadas':'Material PBR aplicado');};

function updateInspector() {
  if (selectedHud) { selectHud(selectedHud); return; }
  if (!selected) return;
  $('transformInspector').style.display='block';$('hudInspector').style.display='none';$('materialInspector').style.display='none';$('worldEnvironmentInspector').style.display='none';$('postProcessInspector').style.display='none';$('soundInspector').style.display='none';$('particleInspector').style.display='none';$('objectScriptBtn').style.display='block';
  if(selected.userData.kind==='worldEnvironment'){renderWorldInspector(selected);$('soundInspector').style.display='none';$('particleInspector').style.display='none';$('materialInspector').style.display='none';$('objectScriptBtn').style.display='none';}
  else if(selected.userData.kind==='postProcess'){postFxSettings={...postFxSettings,...(selected.userData.postProcess||{})};$('postProcessInspector').style.display='block';$('postFxEnabled').checked=postFxSettings.enabled;$('postFxBloom').value=String(postFxSettings.bloom);$('postFxBloomValue').textContent=Number(postFxSettings.bloom).toFixed(2);$('postFxThreshold').value=String(postFxSettings.threshold);$('postFxThresholdValue').textContent=Number(postFxSettings.threshold).toFixed(2);$('postFxVignette').value=String(postFxSettings.vignette);$('postFxVignetteValue').textContent=Number(postFxSettings.vignette).toFixed(2);$('postFxGrain').value=String(postFxSettings.grain);$('postFxGrainValue').textContent=Number(postFxSettings.grain).toFixed(2);$('postFxSaturation').value=String(postFxSettings.saturation);$('postFxSaturationValue').textContent=Number(postFxSettings.saturation).toFixed(2);applyPostProcessing(postFxSettings,false);}
  else if(selected.userData.kind==='sound'){activeSoundNode=selected;$('soundInspector').style.display='block';$('objectScriptBtn').style.display='none';const sound=selected.userData.sound||{};$('soundFileName').textContent=sound.fileName||'Sin archivo de audio';$('soundVolume').value=String(sound.volume??1);$('soundVolumeValue').textContent=Number(sound.volume??1).toFixed(1);$('soundLoop').checked=!!sound.loop;$('materialInspector').style.display='none';}
  else if(selected.userData.kind==='particles'){updateParticleInspector(selected);$('particleInspector').style.display='block';$('objectScriptBtn').style.display='none';$('materialInspector').style.display='none';}
  $('selectedName').textContent = selected.name || 'Object';
  renderExportFields(selected);
  renderAnimations(selected);
  updateMaterialInspector(selected);
  for (const [id, axis] of [['posX','x'],['posY','y'],['posZ','z']]) $(id).value = selected.position[axis].toFixed(2);
  for (const [id, axis] of [['rotX','x'],['rotY','y'],['rotZ','z']]) $(id).value = THREE.MathUtils.radToDeg(selected.rotation[axis]).toFixed(0);
  for (const [id, axis] of [['scaleX','x'],['scaleY','y'],['scaleZ','z']]) $(id).value = selected.scale[axis].toFixed(2);
  selectionBox.setFromObject(selected);
}
function choose(object) {
  // Persist the previous object's editor contents before changing selection.
  if(selected&&$('codePanel').classList.contains('open')){writeLuaScript(selected,$('codeEditor').value);scheduleSceneSave();}
  selectedHud = null;$('duplicateObjectBtn').style.display=object&&!is2D?'block':'none';$('resetTransformBtn').style.display=object&&!is2D?'block':'none';
  $('transformInspector').style.display='block';$('hudInspector').style.display='none';$('materialInspector').style.display='none';$('worldEnvironmentInspector').style.display='none';$('postProcessInspector').style.display='none';$('soundInspector').style.display='none';$('particleInspector').style.display='none';$('objectScriptBtn').style.display='block';$('scriptExports').style.display='none';$('modelAnimations').style.display='none';
  document.querySelectorAll('.hud-widget').forEach((node) => node.classList.remove('selected'));
  selected = object;
  refreshList();
  if (!object) {
    transformControls?.detach();
    selectionBox.visible = false;
    $('mainCameraBtn').style.display = 'none';$('materialInspector').style.display='none';$('worldEnvironmentInspector').style.display='none';$('soundInspector').style.display='none';$('particleInspector').style.display='none';
    $('selectedName').textContent = 'Properties';
    $('scriptTarget').textContent = 'Lua 5.3 · selecciona un objeto';
    $('codeEditor').value = '';
    $('codeEditor').disabled = true;
    return;
  }
  $('codeEditor').disabled = false;
  $('mainCameraBtn').style.display = object.userData.kind === 'camera' ? 'block' : 'none';
  $('mainCameraBtn').textContent = object.userData.main ? '✓ Cámara de juego principal' : '◎ Usar como cámara de juego';
  updateInspector();
  $('scriptTarget').textContent=`Lua 5.3 · ${object.name||'Object'} · .lua`;$('objectScriptBtn').textContent='{} Script Lua de este objeto';$('luaTemplateBtn').style.display='inline-block';
  // The editor is object-scoped: switching hierarchy rows always loads that object's own script.
  $('codeEditor').value=readLuaScript(object);
  renderExportFields(object);updateCodeHighlight();
  selectionBox.visible = !isPlaying;
  if (!isPlaying) transformControls.attach(object);
  else transformControls.detach();
}
function addPrimitive(kind = 'box', name, options={}) {
  let geometry;
  let color = 0x8b91ff;
  if (kind === 'sphere') { geometry = new THREE.SphereGeometry(0.55, 24, 16); color = 0xa28cff; }
  else if (kind === 'plane') { geometry = new THREE.BoxGeometry(1.6, 0.1, 1.6); color = 0x9da7b5; }
  else if (kind === 'cylinder') { geometry = new THREE.CylinderGeometry(0.5, 0.5, 1, 24); color = 0x8b91ff; }
  else if (kind === 'cone') { geometry = new THREE.ConeGeometry(0.55, 1, 24); color = 0x8b91ff; }
  else if (kind === 'torus') { geometry = new THREE.TorusGeometry(0.48, 0.16, 12, 32); color = 0xa28cff; }
  else geometry = new THREE.BoxGeometry(0.9, 0.9, 0.9);
  const object = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, roughness: 0.42, metalness: 0.08 }));
  const labels={box:'Cube',sphere:'Sphere',plane:'Plane',cylinder:'Cylinder',cone:'Cone',torus:'Torus'};
  object.name = name || `${labels[kind]||'Mesh'} ${++serial}`;
  object.userData.kind = kind;
  object.position.set(0, kind === 'plane' ? 0.05 : 0.5, 0);
  object.castShadow = true;
  object.receiveShadow = true;
  scene.add(object);
  objects.push(object);
  if(is2D&&!options.runtimeOwner){object.visible=false;saved3DVisibility?.push([object,true]);}
  if(options.runtimeOwner)trackLuaObject(options.runtimeOwner,object);else choose(object);
  return object;
}
function setTool(mode) {
  activeTool = mode;
  transformControls.setMode(mode);
  transformControls.setTranslationSnap(snapEnabled ? 0.5 : null);
  if (selected && !isPlaying) transformControls.attach(selected);
  for (const id of ['moveTool','rotateTool','scaleTool']) $(id).classList.toggle('tool-selected', $(id).dataset.mode === mode);
}
function toggleSnap(){snapEnabled=!snapEnabled;transformControls.setTranslationSnap(snapEnabled?0.5:null);$('snapTool').classList.toggle('tool-selected',snapEnabled);$('snapTool').title=snapEnabled?'Snap 0.5 m activo':'Ajuste a cuadrícula desactivado';toast(snapEnabled?'Ajuste a cuadrícula: 0.5 m':'Ajuste a cuadrícula desactivado');}
function duplicateSelected(){
  if(!selected||isPlaying||is2D){toast('Selecciona un objeto 3D para duplicar');return;}
  let hasSkinned=false;selected.traverse(node=>{if(node.isSkinnedMesh)hasSkinned=true;});if(hasSkinned){toast('No se duplicó: este modelo usa esqueleto');return;}
  const source=selected;if(['model','camera','light'].includes(source.userData.kind)){toast('Duplicar está disponible para mallas básicas por ahora');return;}const copy=source.clone(true);copy.name=`${source.name||'Objeto'} copia`;let n=2;while(objects.some(o=>o.name===copy.name))copy.name=`${source.name||'Objeto'} copia ${n++}`;
  copy.traverse(node=>{if(node.isMesh){node.geometry=node.geometry?.clone?.()||node.geometry;node.material=Array.isArray(node.material)?node.material.map(m=>m?.clone?.()):node.material?.clone?.();}});
  if(source.animations)copy.animations=source.animations;copy.position.x+=0.5;
  if(source.parent&&source.parent!==scene)source.parent.add(copy);else scene.add(copy);
  objects.push(copy);copy.userData.materialOverride=source.userData.materialOverride?{...source.userData.materialOverride}:null;choose(copy);scheduleSceneSave();toast('Objeto duplicado');
}
function resetSelectedTransform(){if(!selected||isPlaying||is2D){toast('Selecciona un objeto 3D');return;}selected.position.set(0,selected.userData.kind==='plane'?0.05:0.5,0);selected.rotation.set(0,0,0);selected.scale.set(1,1,1);updateInspector();selectionBox.update();scheduleSceneSave();toast('Transformación restablecida');}
$('snapTool').onclick=toggleSnap;$('duplicateObjectBtn').onclick=duplicateSelected;$('resetTransformBtn').onclick=resetSelectedTransform;
window.addEventListener('keydown',event=>{if(event.ctrlKey&&event.key.toLowerCase()==='d'&&!['INPUT','TEXTAREA'].includes(document.activeElement?.tagName)){event.preventDefault();duplicateSelected();}});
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
  cancelHudDrag();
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
  savedSelected3D = selected;
  saved2DEnvironment={background:scene.background,environment:scene.environment};
  scene.background=new THREE.Color(0x202329);scene.environment=null;
  selected = null;
  saved3DVisibility = objects.map((o)=>[o,o.visible]);
  for(const o of objects) o.visible=false;
  selectionBox.visible=false;
  selectedHud=null;
  $('transformInspector').style.display='block';$('hudInspector').style.display='none';$('materialInspector').style.display='none';$('objectScriptBtn').style.display='block';
  $('mainCameraBtn').style.display='none';$('selectedName').textContent='2D Scene';
  grid3D.visible = false;
  axes3D.visible = false;
  grid2D.visible = true;
  bindControls();
  updateModeUI();
  refreshList();
  $('statusText').textContent = 'Modo 2D · Solo HUD y nodos 2D';
  $('objectsTab').click();
  choose(null);
  resize();
}
function exit2D() {
  if (!is2D || isPlaying) return;
  cancelHudDrag();
  disposeControls();
  is2D = false;
  camera = camera3D;
  if(saved2DEnvironment){scene.background=saved2DEnvironment.background;scene.environment=saved2DEnvironment.environment;saved2DEnvironment=null;}
  if (savedEditorView) {
    camera.position.copy(savedEditorView.position);
    camera.quaternion.copy(savedEditorView.quaternion);
  }
  if(saved3DVisibility) for(const [o,visible] of saved3DVisibility) o.visible=visible;
  saved3DVisibility=null;
  grid3D.visible = true;
  axes3D.visible = false;
  grid2D.visible = false;
  bindControls();
  if (savedEditorView) controls.target.copy(savedEditorView.target);
  controls.update();
  updateModeUI();
  $('statusText').textContent = 'Escena lista';
  const restoreSelection=savedSelected3D;savedSelected3D=null;choose(restoreSelection||null);refreshList();
  resize();
}

// New project starts empty; only the editor grid is visible.
function restoreScene() {
  try {
    const data = JSON.parse(localStorage.getItem('magicmobile3d-scene-v8') || 'null'); storedSceneData=data;
    if (!Array.isArray(data?.objects)) return false;
    currentEnvironmentKey=data.environment||'none';worldSettings={...WORLD_DEFAULTS,...(data.worldSettings||{})};postFxSettings={...postFxSettings,...(data.postFxSettings||{})};activeWorldEnvironment=null;
    for (const object of [...objects]) scene.remove(object);
    objects.length = 0;
    const parentLinks = [];
    for (const saved of data.objects) {
      let object;
      if (saved.kind === 'model') { pendingSavedModels.push(saved); continue; }
      if(saved.kind==='worldEnvironment'){object=new THREE.Group();object.name=saved.name||'WorldEnvironment3D';object.userData.kind='worldEnvironment';object.userData.worldSettings={...WORLD_DEFAULTS,...(saved.worldSettings||worldSettings)};const icon=new THREE.Mesh(new THREE.IcosahedronGeometry(0.22,1),new THREE.MeshBasicMaterial({color:0x8bdcff,wireframe:true}));icon.name='World Environment gizmo';object.add(icon);object.userData.editorGlyph=icon;scene.add(object);objects.push(object);activeWorldEnvironment=object;}
      else if(saved.kind==='sound'){object=new THREE.Group();object.name=saved.name||'Audio Source';object.userData.kind='sound';object.userData.sound=saved.sound||{assetId:'',fileName:'',volume:1,loop:false};const icon=new THREE.Mesh(new THREE.SphereGeometry(0.18,12,8),new THREE.MeshBasicMaterial({color:0x80d9ff,wireframe:true}));icon.name='Audio source gizmo';object.add(icon);object.userData.editorGlyph=icon;scene.add(object);objects.push(object);}
      else if(saved.kind==='particles'){const data=createParticleNodeData(saved.particles?.count||80,saved.particles?.speed??1,saved.particles?.size??0.08,saved.particles?.color||'#ffbb55',saved.particles?.preset||'fuego',saved.particles?.spread??1,saved.particles?.gravity??0);object=new THREE.Points(data.geometry,new THREE.PointsMaterial({color:data.config.color,map:getParticleSpriteTexture(),size:data.config.size,transparent:true,opacity:saved.particles?.opacity??0.9,depthWrite:false,sizeAttenuation:true,blending:saved.particles?.blending==='normal'?THREE.NormalBlending:THREE.AdditiveBlending,alphaTest:.02}));object.name=saved.name||'GPUParticles3D';object.userData.kind='particles';object.userData.particles=data.config;object.frustumCulled=false;scene.add(object);objects.push(object);}
      else if(saved.kind==='postProcess'){object=new THREE.Group();object.name=saved.name||'PostProcess';object.userData.kind='postProcess';object.userData.postProcess={...postFxSettings,...(saved.postProcess||{})};const glyph=new THREE.Mesh(new THREE.TorusGeometry(.22,.035,8,24),new THREE.MeshBasicMaterial({color:0xc083ff}));glyph.name='PostProcess gizmo';object.add(glyph);object.userData.editorGlyph=glyph;scene.add(object);objects.push(object);postFxSettings={...postFxSettings,...object.userData.postProcess};}
      else if(saved.kind==='area'){object=new THREE.Group();object.name=saved.name||'Area3D';object.userData.kind='area';object.userData.areaSize=saved.areaSize||[2,2,2];object.userData.areaCallbacks=[];object.userData.areaEntered=new Set();const visual=new THREE.Mesh(new THREE.BoxGeometry(...object.userData.areaSize),new THREE.MeshBasicMaterial({color:0x56d7d0,wireframe:true,transparent:true,opacity:.6}));visual.name='Area3D gizmo';object.add(visual);object.userData.editorGlyph=visual;scene.add(object);objects.push(object);}
      else if (saved.kind === 'camera') { object = addGameCamera(); }
      else if (saved.kind === 'light') { object = addPointLight(); }
      else if (saved.kind === 'hud') { addHudWidget(saved.type, saved.text, saved.icon||''); const h=hudObjects[hudObjects.length-1]; h.x=saved.x??h.x;h.y=saved.y??h.y;h.scale=saved.scale||1;h.name=saved.name||h.name;renderHudWidget(h); continue; }
      else if (saved.kind === '2d') {
        object = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: saved.color ?? 0x7d91ff, side: THREE.DoubleSide }));
        object.userData.kind = '2d';
        scene.add(object); objects.push(object);
      } else if (['box','sphere','plane','cylinder','cone','torus'].includes(saved.kind)) object = addPrimitive(saved.kind, saved.name);
      else continue;
      object.name = saved.name || object.name;
      if (saved.position) object.position.fromArray(saved.position);
      if (saved.rotation) object.rotation.fromArray(saved.rotation);
      if (saved.scale) object.scale.fromArray(saved.scale);
      if (saved.color !== undefined && object.material?.color) object.material.color.setHex(saved.color);
      object.userData.script = saved.script || '';object.userData.scriptLanguage=saved.scriptLanguage||'legacy';object.userData.scriptVariants=saved.scriptVariants||{};object.userData.scriptExports=saved.scriptExports||{};object.userData.materialOverride=saved.materialOverride||null;object.userData.assetId=saved.assetId||'';object.userData.assetExt=saved.assetExt||'';if(saved.sound)object.userData.sound=saved.sound;if(saved.kind==='worldEnvironment'){activeWorldEnvironment=object;object.userData.worldSettings={...WORLD_DEFAULTS,...(saved.worldSettings||worldSettings)};}
      if(saved.parent) parentLinks.push([object,saved.parent]);
      if(saved.main) object.userData.main=true;
    }
    for(const [child,parentName] of parentLinks){const parent=objects.find(o=>o.name===parentName);if(parent)parent.add(child);}
    const seenHud=new Set();let removedHudDuplicates=false;for(const h of(data.hud||[])){const key=JSON.stringify([h.type,h.text||'',h.icon||'',Number(h.x??-1),Number(h.y??-1),h.style||{}]);if(seenHud.has(key)){removedHudDuplicates=true;continue;}seenHud.add(key);const item=addHudWidget(h.type,h.text,h.icon||'');item.id=h.id||item.id;item.name=h.name||item.name;item.x=h.x??item.x;item.y=h.y??item.y;item.scale=h.scale||1;item.hidden=!!h.hidden;item.style=h.style||{};item.element.dataset.hudId=item.id;renderHudWidget(item);}
    if(removedHudDuplicates)scheduleSceneSave();refreshHudVisibility();
    return true;
  } catch (error) { console.warn('Could not restore scene', error); return false; }
}
if (restoreScene()) choose(objects[0] || null); else choose(null);
setEnvironmentSky(currentEnvironmentKey,false);applyWorldSettings(worldSettings);applyPostProcessing(postFxSettings,false);
for(const object of objects){if(object.userData.materialOverride)applyMaterialConfig(object,object.userData.materialOverride,{save:false});if(object.userData.kind==='sound'&&object.userData.sound?.assetId)loadSoundForNode(object);}

$('objectsToggle').onclick = () => $('drawer').classList.toggle('open');
$('objectsTab').onclick = () => { $('objectsTab').classList.add('active');$('assetsTab').classList.remove('active');$('objectPane').classList.add('active');$('assetPane').classList.remove('active'); };
$('assetsTab').onclick = () => { $('assetsTab').classList.add('active');$('objectsTab').classList.remove('active');$('assetPane').classList.add('active');$('objectPane').classList.remove('active'); };
function ensure3DMode(){if(is2D)exit2D();}
function applyPostProcessing(settings={},save=true){
  postFxSettings={...postFxSettings,...settings};postFxSettings.enabled=!!postFxSettings.enabled;
  postFxSettings.bloom=THREE.MathUtils.clamp(Number(postFxSettings.bloom??0.8),0,2);postFxSettings.threshold=THREE.MathUtils.clamp(Number(postFxSettings.threshold??0.75),0,1);postFxSettings.vignette=THREE.MathUtils.clamp(Number(postFxSettings.vignette??0.35),0,1);postFxSettings.grain=THREE.MathUtils.clamp(Number(postFxSettings.grain??0.08),0,0.5);postFxSettings.saturation=THREE.MathUtils.clamp(Number(postFxSettings.saturation??1),0,2);
  if(bloomPass){bloomPass.strength=postFxSettings.bloom;bloomPass.threshold=postFxSettings.threshold;bloomPass.radius=0.35;}renderer.domElement.style.filter=isPlaying&&postFxSettings.enabled?`saturate(${postFxSettings.saturation})`:'none';
  const overlay=$('postFxOverlay');if(overlay){overlay.style.setProperty('--vignette',String(postFxSettings.vignette));overlay.style.setProperty('--grain',String(postFxSettings.grain));overlay.style.display=isPlaying&&postFxSettings.enabled?'block':'none';overlay.style.background=`radial-gradient(ellipse at center, transparent 34%, rgba(0,0,0,${postFxSettings.vignette*.82}) 100%), repeating-linear-gradient(0deg,rgba(255,255,255,${postFxSettings.grain*.12}) 0 1px,transparent 1px 3px)`;}
  if(selected?.userData.kind==='postProcess')selected.userData.postProcess={...postFxSettings};
  if(save)scheduleSceneSave();return {...postFxSettings};
}
function createPostProcessNode(settings={},runtimeOwner=null){const node=new THREE.Group();node.name=`PostProcess ${++serial}`;node.userData.kind='postProcess';node.userData.postProcess={...postFxSettings,enabled:true,...settings};const glyph=new THREE.Mesh(new THREE.TorusGeometry(.22,.035,8,24),new THREE.MeshBasicMaterial({color:0xc083ff}));glyph.name='PostProcess gizmo';node.add(glyph);node.userData.editorGlyph=glyph;scene.add(node);objects.push(node);applyPostProcessing(node.userData.postProcess,false);if(runtimeOwner)trackLuaObject(runtimeOwner,node);else{choose(node);scheduleSceneSave();}return node;}
$('assetPostProcess').onclick=()=>{ensure3DMode();createPostProcessNode();};
$('postFxEnabled').onchange=()=>applyPostProcessing({enabled:$('postFxEnabled').checked});
for(const [id,key,out] of [['postFxBloom','bloom','postFxBloomValue'],['postFxThreshold','threshold','postFxThresholdValue'],['postFxVignette','vignette','postFxVignetteValue'],['postFxGrain','grain','postFxGrainValue'],['postFxSaturation','saturation','postFxSaturationValue']])$(id).oninput=()=>{const value=Number($(id).value);$(out).textContent=value.toFixed(2);applyPostProcessing({[key]:value});};
function createAreaNode(name=`Area3D ${++serial}`,runtimeOwner=null){const area=new THREE.Group();area.name=name;area.userData.kind='area';area.userData.areaSize=[2,2,2];area.userData.areaCallbacks=[];area.userData.areaEntered=new Set();const visual=new THREE.Mesh(new THREE.BoxGeometry(2,2,2),new THREE.MeshBasicMaterial({color:0x56d7d0,wireframe:true,transparent:true,opacity:.6}));visual.name='Area3D gizmo';area.add(visual);area.userData.editorGlyph=visual;area.position.y=1;scene.add(area);objects.push(area);if(runtimeOwner)trackLuaObject(runtimeOwner,area);else scheduleSceneSave();return area;}
$('assetArea3D').onclick=()=>{ensure3DMode();const area=createAreaNode();choose(area);toast('Area3D añadido: usa body_entered.connect(function(body) ... end) en Lua');};
function updateAreaNodes(){for(const area of objects.filter(o=>o.userData.kind==='area')){const size=area.userData.areaSize||[2,2,2],center=area.getWorldPosition(new THREE.Vector3()),half=new THREE.Vector3(size[0]/2,size[1]/2,size[2]/2),bounds=new THREE.Box3(center.clone().sub(half),center.clone().add(half));const entered=area.userData.areaEntered||=new Set(),next=new Set();for(const other of objects){if(other===area||other.userData.kind==='area'||['light','camera','worldEnvironment','postProcess','sound'].includes(other.userData.kind)||!other.visible)continue;const box=new THREE.Box3().setFromObject(other);if(box.isEmpty()||!bounds.intersectsBox(box))continue;next.add(other);if(!entered.has(other))for(const callback of area.userData.areaCallbacks||[]){try{callback(other);}catch(error){console.error('Area3D callback',error);setCodeOutput(`ERROR Area3D · ${error.message||error}`,'error');}}}area.userData.areaEntered=next;}}
for (const button of document.querySelectorAll('[data-asset="box"]')) button.onclick = () => {ensure3DMode();addPrimitive('box');};
for (const button of document.querySelectorAll('[data-asset="sphere"]')) button.onclick = () => {ensure3DMode();addPrimitive('sphere');};
for (const button of document.querySelectorAll('[data-asset="plane"]')) button.onclick = () => {ensure3DMode();addPrimitive('plane');};
for (const kind of ['cylinder','cone','torus']) for(const button of document.querySelectorAll(`[data-asset="${kind}"]`))button.onclick=()=>{ensure3DMode();addPrimitive(kind);};
$('assetImport').onclick = () => {ensure3DMode();$('fileInput').click();};
$('assetCamera').onclick = () => {ensure3DMode();addGameCamera();};
function applyWorldSettings(settings=worldSettings){
  worldSettings={...WORLD_DEFAULTS,...settings};hemisphere.intensity=Number(worldSettings.ambient)||0;hemisphere.color.set(worldSettings.ambientColor||'#e5efff');sun.intensity=Number(worldSettings.sunIntensity??3.1);scene.environmentIntensity=Number(worldSettings.skyBrightness??1);
  renderer.shadowMap.enabled=Boolean(worldSettings.shadows);renderer.shadowMap.type=THREE.PCFSoftShadowMap;sun.castShadow=Boolean(worldSettings.shadows);sun.shadow.mapSize.set(1024,1024);
  const c=new THREE.Color(worldSettings.fogColor||'#202329');if(worldSettings.fogEnabled){if(!(scene.fog instanceof THREE.Fog))scene.fog=new THREE.Fog(c,Number(worldSettings.fogNear)||25,Math.max(Number(worldSettings.fogFar)||75,(Number(worldSettings.fogNear)||25)+1));else{scene.fog.color.copy(c);scene.fog.near=Number(worldSettings.fogNear)||25;scene.fog.far=Math.max(Number(worldSettings.fogFar)||75,scene.fog.near+1);}}else scene.fog=null;
  if(activeWorldEnvironment)activeWorldEnvironment.userData.worldSettings={...worldSettings};
  if($('worldEnvironmentInspector')){ $('worldAmbient').value=String(worldSettings.ambient);$('worldAmbientValue').textContent=Number(worldSettings.ambient).toFixed(1);$('worldAmbientColor').value=worldSettings.ambientColor||'#e5efff';$('worldSunIntensity').value=String(worldSettings.sunIntensity);$('worldSunValue').textContent=Number(worldSettings.sunIntensity).toFixed(1);$('worldSkyBrightness').value=String(worldSettings.skyBrightness);$('worldSkyBrightnessValue').textContent=Number(worldSettings.skyBrightness).toFixed(1);$('worldShadows').checked=!!worldSettings.shadows;$('worldFogEnabled').checked=!!worldSettings.fogEnabled;$('worldFogColor').value=worldSettings.fogColor||'#202329';$('worldFogNear').value=String(worldSettings.fogNear);$('worldFogFar').value=String(worldSettings.fogFar);$('worldSkySelect').value=currentEnvironmentKey;}
  scheduleSceneSave();
}
function addWorldEnvironment(){
  if(activeWorldEnvironment){choose(activeWorldEnvironment);toast('WorldEnvironment3D seleccionado');return activeWorldEnvironment;}
  const node=new THREE.Group();node.name='WorldEnvironment3D';node.userData.kind='worldEnvironment';node.userData.worldSettings={...WORLD_DEFAULTS};
  const icon=new THREE.Mesh(new THREE.IcosahedronGeometry(0.22,1),new THREE.MeshBasicMaterial({color:0x8bdcff,wireframe:true}));icon.name='World Environment gizmo';node.add(icon);node.userData.editorGlyph=icon;
  scene.add(node);objects.push(node);activeWorldEnvironment=node;applyWorldSettings(node.userData.worldSettings);choose(node);toast('WorldEnvironment3D añadido');return node;
}
function renderWorldInspector(node){$('worldEnvironmentInspector').style.display=node?'block':'none';if(!node)return;worldSettings={...WORLD_DEFAULTS,...(node.userData.worldSettings||{})};$('worldSkySelect').value=currentEnvironmentKey;applyWorldSettings(worldSettings);}
function addSoundNode(){
  const node=new THREE.Group();node.name=`Audio Source ${++serial}`;node.userData.kind='sound';node.userData.sound={assetId:'',fileName:'',volume:1,loop:false};
  const icon=new THREE.Mesh(new THREE.SphereGeometry(0.18,12,8),new THREE.MeshBasicMaterial({color:0x80d9ff,wireframe:true}));icon.name='Audio source gizmo';node.add(icon);node.userData.editorGlyph=icon;
  node.position.set(0,1,0);scene.add(node);objects.push(node);choose(node);activeSoundNode=node;$('soundFileInput').click();scheduleSceneSave();return node;
}
let particleSpriteTexture=null;
function getParticleSpriteTexture(){if(particleSpriteTexture)return particleSpriteTexture;const canvas=document.createElement('canvas');canvas.width=canvas.height=64;const ctx=canvas.getContext('2d');const gradient=ctx.createRadialGradient(32,32,0,32,32,32);gradient.addColorStop(0,'rgba(255,255,255,1)');gradient.addColorStop(.18,'rgba(255,255,255,.9)');gradient.addColorStop(.58,'rgba(255,255,255,.28)');gradient.addColorStop(1,'rgba(255,255,255,0)');ctx.fillStyle=gradient;ctx.fillRect(0,0,64,64);particleSpriteTexture=new THREE.CanvasTexture(canvas);particleSpriteTexture.colorSpace=THREE.SRGBColorSpace;return particleSpriteTexture;}
function addParticleNode(options={}){
  const requestedName=String(options.name||`GPUParticles3D ${++serial}`),name=objects.some(item=>item.name===requestedName)?`${requestedName} ${++serial}`:requestedName,preset=String(options.preset||'fuego').toLowerCase(),dust=['dust','polvo','dust_motes','polvo_fino'].includes(preset),count=THREE.MathUtils.clamp(Math.round(Number(options.count??(dust?280:80))),1,2000),speed=THREE.MathUtils.clamp(Number(options.speed??(dust ? .35 : 1)),0,30),size=THREE.MathUtils.clamp(Number(options.size??(dust ? .16 : .08)),0.005,2),color=String(options.color||(dust?'#d7d1c0':'#ffbb55')),opacity=THREE.MathUtils.clamp(Number(options.opacity??(dust?0.58:0.9)),0,1),blending=String(options.blending||(dust?'normal':'additive')).toLowerCase()==='normal'?THREE.NormalBlending:THREE.AdditiveBlending;
  const data=createParticleNodeData(count,speed,size,color,preset,Number(options.spread??(dust?3:1)),Number(options.gravity??(dust?0.02:0)));const material=new THREE.PointsMaterial({color,map:getParticleSpriteTexture(),size,transparent:true,opacity,depthWrite:false,sizeAttenuation:true,blending,alphaTest:0.01});const node=new THREE.Points(data.geometry,material);
  node.name=name;node.userData.kind='particles';node.userData.particles=data.config;node.position.set(Number(options.x)||0,Number(options.y)||0,Number(options.z)||0);node.frustumCulled=false;if(options.parentNode?.isObject3D)options.parentNode.add(node);else scene.add(node);objects.push(node);if(options.runtimeOwner)node.userData.luaRuntimeOnly=true;if(!isPlaying&&!options.runtimeOwner)choose(node);if(!options.runtimeOwner)scheduleSceneSave();if(!isPlaying&&!options.runtimeOwner)toast('Sistema de partículas añadido');return node;
}
function updateParticleNode(node,delta){
  const cfg=node.userData.particles;if(!cfg)return;const attr=node.geometry.attributes.position;const speed=Number(cfg.speed)||0,down=['lluvia','nieve','snow','rain'].includes(cfg.preset),bound=Math.max(.2,Number(cfg.spread??1)*1.3);
  for(let i=0;i<attr.count;i++){let vy=cfg.velocities[i*3+1];if(cfg.gravity)vy=THREE.MathUtils.clamp(vy+cfg.gravity*delta,-30,30);let x=attr.getX(i)+cfg.velocities[i*3]*speed*delta,y=attr.getY(i)+vy*speed*delta,z=attr.getZ(i)+cfg.velocities[i*3+2]*speed*delta;if(down&&y< -bound*1.85){y=bound*1.85;vy=cfg.baseVelocities[i*3+1];}else if(!down&&y>bound*1.85){y=-bound;vy=cfg.baseVelocities[i*3+1];}if(Math.abs(x)>bound)x=-Math.sign(x)*bound;if(Math.abs(z)>bound)z=-Math.sign(z)*bound;cfg.velocities[i*3+1]=vy;attr.setY(i,y);attr.setX(i,x);attr.setZ(i,z);}
  attr.needsUpdate=true;
}
async function loadSoundForNode(node){
  const data=node?.userData?.sound;if(!data?.assetId)return false;let player=soundPlayers.get(node);if(player)return true;
  try{const blob=await getModelAsset(data.assetId);if(!blob)throw new Error('No se encuentra el audio guardado');const url=URL.createObjectURL(blob);const audio=new Audio(url);audio.preload='auto';audio.loop=!!data.loop;audio.volume=THREE.MathUtils.clamp(Number(data.volume??1),0,1);audio.addEventListener('ended',()=>{if(!audio.loop)audio.currentTime=0;});let panner=null;try{const Ctx=window.AudioContext||window.webkitAudioContext;if(Ctx){soundAudioContext||=new Ctx();const source=soundAudioContext.createMediaElementSource(audio);panner=soundAudioContext.createPanner();panner.panningModel='HRTF';panner.distanceModel='inverse';panner.refDistance=1;panner.maxDistance=45;panner.rolloffFactor=1;source.connect(panner);panner.connect(soundAudioContext.destination);}}catch(error){console.info('Spatial audio fallback to stereo',error);}soundPlayers.set(node,{audio,url,panner});$('soundFileName').textContent=data.fileName||'Audio importado';return true;}catch(error){console.warn('Audio unavailable',error);toast('No se pudo cargar el archivo de sonido');return false;}
}
function updateSpatialAudio(){if(!soundAudioContext)return;const listenerPosition=new THREE.Vector3();(isPlaying&&playCamera?playCamera:camera).getWorldPosition(listenerPosition);for(const [node,player] of soundPlayers){if(!player.panner)continue;const position=node.getWorldPosition(new THREE.Vector3());const p=player.panner;if(p.positionX){p.positionX.setTargetAtTime(position.x,soundAudioContext.currentTime,0.05);p.positionY.setTargetAtTime(position.y,soundAudioContext.currentTime,0.05);p.positionZ.setTargetAtTime(position.z,soundAudioContext.currentTime,0.05);p.orientationX.setTargetAtTime(listenerPosition.x-position.x,soundAudioContext.currentTime,0.05);p.orientationY.setTargetAtTime(listenerPosition.y-position.y,soundAudioContext.currentTime,0.05);p.orientationZ.setTargetAtTime(listenerPosition.z-position.z,soundAudioContext.currentTime,0.05);}else p.setPosition(position.x,position.y,position.z);}}
function stopAllSounds(){for(const {audio} of soundPlayers.values()){audio.pause();try{audio.currentTime=0;}catch{}}}
$('assetWorldEnvironment').onclick=()=>{ensure3DMode();addWorldEnvironment();};
$('assetSound').onclick=()=>{ensure3DMode();addSoundNode();};
$('assetParticles').onclick=()=>{ensure3DMode();addParticleNode();};
$('soundFileInput').onchange=async event=>{const file=event.target.files?.[0];if(!file||!activeSoundNode)return;const assetId=`audio-${Date.now()}-${Math.random().toString(36).slice(2,8)}`;await storeModelAsset(assetId,file);const old=soundPlayers.get(activeSoundNode);if(old){old.audio.pause();URL.revokeObjectURL(old.url);soundPlayers.delete(activeSoundNode);}activeSoundNode.userData.sound={...(activeSoundNode.userData.sound||{}),assetId,fileName:file.name};await loadSoundForNode(activeSoundNode);updateInspector();scheduleSceneSave();event.target.value='';};
$('chooseSoundFile').onclick=()=>{if(!selected||selected.userData.kind!=='sound'){toast('Selecciona un Audio Source');return;}activeSoundNode=selected;$('soundFileInput').click();};
$('soundVolume').oninput=()=>{if(!selected||selected.userData.kind!=='sound')return;const s=selected.userData.sound||{};s.volume=Number($('soundVolume').value);selected.userData.sound=s;$('soundVolumeValue').textContent=s.volume.toFixed(1);const p=soundPlayers.get(selected);if(p)p.audio.volume=s.volume;scheduleSceneSave();};
$('soundLoop').onchange=()=>{if(!selected||selected.userData.kind!=='sound')return;const s=selected.userData.sound||{};s.loop=$('soundLoop').checked;selected.userData.sound=s;const p=soundPlayers.get(selected);if(p)p.audio.loop=s.loop;scheduleSceneSave();};
$('previewSoundBtn').onclick=async()=>{if(!selected||selected.userData.kind!=='sound')return;const ok=await loadSoundForNode(selected);if(!ok)return;const p=soundPlayers.get(selected);try{await soundAudioContext?.resume?.();await p.audio.play();}catch(error){console.warn(error);toast('El navegador bloqueó el audio; toca Probar otra vez');}};
$('worldSkySelect').onchange=async()=>{if(!selected||selected.userData.kind!=='worldEnvironment')return;await setEnvironmentSky($('worldSkySelect').value);};
$('worldAmbient').oninput=()=>{worldSettings.ambient=Number($('worldAmbient').value);applyWorldSettings(worldSettings);};
$('worldAmbientColor').oninput=()=>{worldSettings.ambientColor=$('worldAmbientColor').value;applyWorldSettings(worldSettings);};
$('worldSunIntensity').oninput=()=>{worldSettings.sunIntensity=Number($('worldSunIntensity').value);applyWorldSettings(worldSettings);};
$('worldSkyBrightness').oninput=()=>{worldSettings.skyBrightness=Number($('worldSkyBrightness').value);applyWorldSettings(worldSettings);};
$('worldShadows').onchange=()=>{worldSettings.shadows=$('worldShadows').checked;applyWorldSettings(worldSettings);};
$('worldFogEnabled').onchange=()=>{worldSettings.fogEnabled=$('worldFogEnabled').checked;applyWorldSettings(worldSettings);};
$('worldFogColor').oninput=()=>{worldSettings.fogColor=$('worldFogColor').value;applyWorldSettings(worldSettings);};
for(const id of ['worldFogNear','worldFogFar'])$(id).onchange=()=>{worldSettings.fogNear=Number($('worldFogNear').value)||0;worldSettings.fogFar=Number($('worldFogFar').value)||1;applyWorldSettings(worldSettings);};
$('particleCount').oninput=()=>{if(!selected||selected.userData.kind!=='particles')return;const old=selected.userData.particles||{};const replacement=createParticleNodeData(Number($('particleCount').value),Number(old.speed??1),Number(old.size??0.08),old.color||'#ffbb55',old.preset||'fuego',old.spread??1,old.gravity??0);selected.geometry.dispose();selected.geometry=replacement.geometry;selected.userData.particles=replacement.config;updateParticleInspector(selected);scheduleSceneSave();};
$('particleSpeed').oninput=()=>{if(!selected||selected.userData.kind!=='particles')return;selected.userData.particles.speed=Number($('particleSpeed').value);$('particleSpeedValue').textContent=Number($('particleSpeed').value).toFixed(1);scheduleSceneSave();};
$('particleSize').oninput=()=>{if(!selected||selected.userData.kind!=='particles')return;selected.userData.particles.size=Number($('particleSize').value);selected.material.size=selected.userData.particles.size;scheduleSceneSave();};
$('particleColor').oninput=()=>{if(!selected||selected.userData.kind!=='particles')return;selected.userData.particles.color=$('particleColor').value;selected.material.color.set($('particleColor').value);scheduleSceneSave();};
function createParticleNodeData(count=80,speed=1,size=0.08,color='#ffbb55',preset='fuego',spread=1,gravity=0){
  preset=String(preset||'fuego').toLowerCase();spread=THREE.MathUtils.clamp(Number(spread)||1,.1,50);const isDust=['dust','polvo','dust_motes','polvo_fino'].includes(preset),positions=new Float32Array(count*3),velocities=[],down=['lluvia','nieve','snow','rain'].includes(preset);
  for(let i=0;i<count;i++){positions[i*3]=(Math.random()-.5)*2.6*spread;positions[i*3+1]=down?Math.random()*4.8*spread-2.4*spread:Math.random()*(isDust?3.6:1.8)*spread-(isDust?1.8:.2)*spread;positions[i*3+2]=(Math.random()-.5)*2.6*spread;const drift=(preset==='nieve'||preset==='snow'?0.18:isDust ? 0.13 : 0.45)*(1+spread*.15);velocities.push((Math.random()-.5)*drift,down?-(preset==='lluvia'||preset==='rain'?1.1+Math.random()*1.4:0.15+Math.random()*0.4):isDust?(Math.random()-.5)*.15:0.35+Math.random()*(preset==='chispas'||preset==='sparks'?2.3:0.8),(Math.random()-.5)*drift);}
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(positions,3));return {geometry,config:{count,speed,size,color,preset,spread,gravity,velocities,baseVelocities:velocities.slice()}};
}
function updateParticleInspector(node){if(!node)return;const p=node.userData.particles||{};$('particleCount').value=String(p.count||80);$('particleCountValue').textContent=String(p.count||80);$('particleSpeed').value=String(p.speed??1);$('particleSpeedValue').textContent=Number(p.speed??1).toFixed(1);$('particleSize').value=String(p.size??0.08);$('particleColor').value=p.color||'#ffbb55';}
function addPointLight() {
  const light = new THREE.PointLight(0xffd995, 20, 13);
  light.position.set(0, 2.5, 0);
  light.name = `Point Light ${++serial}`;
  light.userData.kind = 'light';
  const marker = new THREE.Mesh(new THREE.SphereGeometry(0.12, 14, 8), new THREE.MeshBasicMaterial({ color: 0xffdf9a }));
  light.add(marker); scene.add(light); objects.push(light); if(is2D){light.visible=false;saved3DVisibility?.push([light,true]);} choose(light); toast('Luz añadida'); return light;
}
$('assetLight').onclick = () => {ensure3DMode();addPointLight();};
$('assetHudText').onclick = () => { if(!is2D) enter2D(); addHudWidget('text','SCORE: 0'); refreshList(); };
$('assetHudButton').onclick = () => { if(!is2D) enter2D(); addHudWidget('button','START'); refreshList(); };
$('assetHudJoystick').onclick = () => { if(!is2D) enter2D(); if(hudObjects.some(item=>item.type==='joystick')){toast('Ya hay un joystick HUD; selecciónalo en la jerarquía');return;} addHudWidget('joystick'); refreshList(); toast('Joystick HUD añadido: arrástralo para colocarlo'); };
$('hudTextValue').oninput=()=>{if(!selectedHud)return;selectedHud.text=$('hudTextValue').value;renderHudWidget(selectedHud);refreshList();scheduleSceneSave();};
$('hudX').onchange=()=>{if(!selectedHud)return;clampHudPosition(selectedHud,Number($('hudX').value)||0,selectedHud.y);scheduleSceneSave();};
$('hudY').onchange=()=>{if(!selectedHud)return;clampHudPosition(selectedHud,selectedHud.x,Number($('hudY').value)||0);scheduleSceneSave();};
$('hudScale').oninput=()=>{if(!selectedHud)return;selectedHud.scale=THREE.MathUtils.clamp(Number($('hudScale').value)||1,0.5,3);renderHudWidget(selectedHud);scheduleSceneSave();};
$('hudIconSelect').onchange=()=>{if(!selectedHud||selectedHud.type!=='button')return;selectedHud.icon=$('hudIconSelect').value;renderHudWidget(selectedHud);scheduleSceneSave();};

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
  if (selectedHud && is2D) { selectedHud.element.remove(); hudObjects.splice(hudObjects.indexOf(selectedHud),1); selectedHud=null; $('hudInspector').style.display='none';$('transformInspector').style.display='block';$('selectedName').textContent='2D Scene';refreshHudVisibility();refreshList();scheduleSceneSave();toast('Elemento HUD eliminado'); return; }
  if (!selected) { toast('Selecciona un objeto para eliminarlo'); return; }
  transformControls.detach();const deleting=selected;if(deleting.userData.kind==='worldEnvironment'){activeWorldEnvironment=null;worldSettings={...WORLD_DEFAULTS};applyWorldSettings(worldSettings);}if(deleting.userData.kind==='sound'){const player=soundPlayers.get(deleting);if(player){player.audio.pause();URL.revokeObjectURL(player.url);soundPlayers.delete(deleting);}}if(['worldEnvironment','sound'].includes(deleting.userData.kind)){for(const child of [...deleting.children]){child.geometry?.dispose?.();for(const m of(Array.isArray(child.material)?child.material:[child.material]))m?.dispose?.();deleting.remove(child);}}else for(const child of [...deleting.children])scene.attach(child);scene.remove(deleting);objects.splice(objects.indexOf(deleting),1);
  selected=null;selectionBox.visible=false;choose(null);scheduleSceneSave();refreshList();toast('Objeto eliminado');
};

// Import GLB, GLTF, FBX and OBJ. FBX/OBJ are parsed from the chosen file; GLB is recommended for portable assets.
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
  scene.add(object); objects.push(object); if(is2D){object.visible=false;saved3DVisibility?.push([object,true]);} choose(object);
  controls.target.set(0, is2D ? 0 : 0.55, 0); controls.update();
}
$('fileInput').onchange = async (event) => {
  const file=event.target.files?.[0];if(!file)return;
  const name=file.name.replace(/\.(glb|gltf|fbx|obj)$/i,'')||'Imported Model';
  try {const assetId=`asset-${Date.now()}-${Math.random().toString(36).slice(2,8)}`;await storeModelAsset(assetId,file);await parseModelFile(file,name,assetId);persistScene(false);toast('Modelo importado y guardado en el proyecto y Assets');}
  catch(error){console.error('Model import error:',error);toast(`No se pudo importar ${file.name.split('.').pop().toUpperCase()}`);}
  event.target.value='';
};
restoreImportedModels();

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let downX = 0, downY = 0;
let cameraSwipe = null;
let savedPlayTouchAction = '';
renderer.domElement.addEventListener('pointerdown', (event) => {
  downX = event.clientX; downY = event.clientY;
  if (!isPlaying || event.button !== 0 || event.target.closest?.('[data-hud="true"]')) return;
  cameraSwipe = { pointerId: event.pointerId, x: event.clientX, y: event.clientY };
  renderer.domElement.setPointerCapture?.(event.pointerId);
  event.preventDefault();
}, { passive: false });
renderer.domElement.addEventListener('pointermove', (event) => {
  if (!isPlaying || !cameraSwipe || event.pointerId !== cameraSwipe.pointerId || !playCamera) return;
  const dx = event.clientX - cameraSwipe.x;
  const dy = event.clientY - cameraSwipe.y;
  cameraSwipe.x = event.clientX;
  cameraSwipe.y = event.clientY;
  const sensitivity = 0.005;
  const followTarget = playCamera.userData.followTarget;
  if (followTarget && playCamera.parent) {
    // Only update bounded yaw/pitch angles; the camera remains upright on the world Y axis.
    playCamera.userData.orbitYaw = (playCamera.userData.orbitYaw || 0) - dx * sensitivity;
    const firstPerson = !!playCamera.userData.firstPerson;
    playCamera.userData.orbitPitch = THREE.MathUtils.clamp(
      (playCamera.userData.orbitPitch ?? (firstPerson ? 0 : 0.28)) - dy * sensitivity,
      firstPerson ? -1.15 : 0.12,
      firstPerson ? 1.15 : 1.0
    );
  } else {
    // Keep manually placed cameras upright too: no roll and bounded vertical tilt.
    playCamera.rotation.order = 'YXZ';
    playCamera.rotation.y -= dx * sensitivity;
    playCamera.rotation.x = THREE.MathUtils.clamp(playCamera.rotation.x + dy * sensitivity, -1.0, 1.0);
    playCamera.rotation.z = 0;
  }
  event.preventDefault();
}, { passive: false });
function updateFollowCamera(cameraNode) {
  if (!cameraNode?.userData?.followTarget || !cameraNode.parent) return;
  const target = cameraNode.userData.followTarget;
  if (!target.parent && !objects.includes(target)) return;
  const center = target.getWorldPosition(new THREE.Vector3());
  const yaw = Number(cameraNode.userData.orbitYaw) || 0;
  const pitch = cameraNode.userData.firstPerson
    ? THREE.MathUtils.clamp(Number(cameraNode.userData.orbitPitch) || 0, -1.15, 1.15)
    : THREE.MathUtils.clamp(Number(cameraNode.userData.orbitPitch) || 0.28, 0.12, 1.0);

  if (cameraNode.userData.firstPerson) {
    const eye = center.clone();
    eye.y += Math.max(0.2, Number(cameraNode.userData.eyeHeight) || 1.45);
    cameraNode.parent.position.copy(eye);
    cameraNode.up.set(0, 1, 0);
    const cp = Math.cos(pitch);
    const direction = new THREE.Vector3(-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp);
    cameraNode.lookAt(eye.clone().add(direction));
    cameraNode.updateWorldMatrix(true, false);
    return;
  }

  center.y += Number(cameraNode.userData.followLookHeight) || 1;
  const distance = Math.max(0.5, Number(cameraNode.userData.followDistance) || 4.5);
  const horizontal = Math.cos(pitch) * distance;
  cameraNode.parent.position.set(
    center.x + Math.sin(yaw) * horizontal,
    center.y + Math.sin(pitch) * distance,
    center.z + Math.cos(yaw) * horizontal
  );
  cameraNode.up.set(0, 1, 0);
  cameraNode.lookAt(center);
  cameraNode.updateWorldMatrix(true, false);
}

function finishCameraSwipe(event) {
  if (!cameraSwipe || event.pointerId !== cameraSwipe.pointerId) return;
  cameraSwipe = null;
  try { renderer.domElement.releasePointerCapture?.(event.pointerId); } catch {}
}
renderer.domElement.addEventListener('pointerup', finishCameraSwipe);
renderer.domElement.addEventListener('pointercancel', finishCameraSwipe);
renderer.domElement.addEventListener('lostpointercapture', finishCameraSwipe);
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

function persistScene(showToast=true) {
  try {
    const data = { version: 19, environment: currentEnvironmentKey, worldSettings, postFxSettings, objects: objects.filter((object) => !object.userData.luaRuntimeOnly&&['box','sphere','plane','cylinder','cone','torus','2d','model','camera','light','worldEnvironment','sound','particles','postProcess','area'].includes(object.userData.kind)).map((object) => ({ name: object.name, kind: object.userData.kind, position: object.position.toArray(), rotation: object.rotation.toArray(), scale: object.scale.toArray(), color: object.material?.color?.getHex?.() ?? 0x8b91ff, script: object.userData.script || '', scriptLanguage:object.userData.scriptLanguage||(object.userData.script?.trim()?'legacy':'lua'),scriptVariants:object.userData.scriptVariants||{}, scriptExports:object.userData.scriptExports||{}, materialOverride:object.userData.materialOverride||null, assetId:object.userData.assetId||'', assetExt:object.userData.assetExt||'', sound:object.userData.sound||null, particles:object.userData.particles?{count:object.userData.particles.count,speed:object.userData.particles.speed,size:object.userData.particles.size,color:object.userData.particles.color,preset:object.userData.particles.preset,spread:object.userData.particles.spread,gravity:object.userData.particles.gravity,opacity:object.material?.opacity,blending:object.material?.blending===THREE.NormalBlending?'normal':'additive'}:null, worldSettings:object.userData.kind==='worldEnvironment'?object.userData.worldSettings:null, postProcess:object.userData.kind==='postProcess'?object.userData.postProcess:null, areaSize:object.userData.kind==='area'?object.userData.areaSize:null, parent: objects.includes(object.parent) ? object.parent.name : null, main: !!object.userData.main, intensity: object.intensity, distance: object.distance })) , hud: hudObjects.filter(item=>!item.runtimeOwned).map(({id,name,type,text,icon,x,y,scale,hidden,style})=>({id,name,type,text,icon,x,y,scale,hidden:!!hidden,style:style||{}})) };
    localStorage.setItem('magicmobile3d-scene-v8', JSON.stringify(data));
    if(showToast) toast('Escena, modelos y scripts guardados en este teléfono');
    return true;
  } catch { if(showToast) toast('No se pudo guardar la escena'); return false; }
}
$('saveBtn').onclick = () => persistScene(true);

// Colored JavaScript editor; textarea remains the actual editable surface.
function setCodeOutput(message,state='info'){
  const output=$('codeOutput');if(!output)return;output.textContent=String(message??'');output.classList.remove('is-error','is-success','is-info');output.classList.add(`is-${state}`);output.dataset.state=state;if(state==='error'&&isPlaying)$('codePanel').classList.add('open','expanded');
}
function updateCodeLineNumbers(){const count=Math.max(1,$('codeEditor').value.split('\n').length);$('codeLineNumbers').textContent=Array.from({length:count},(_,index)=>index+1).join('\n');}
function escapeHtml(text){return String(text).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');}
function updateCodeHighlight(){
  updateCodeLineNumbers();$('codeHighlight').style.visibility='visible';$('codeEditor').style.color='transparent';$('codeEditor').style.webkitTextFillColor='transparent';
  const text=$('codeEditor').value;const token=/--[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\b(?:and|break|do|else|elseif|end|false|for|function|goto|if|in|local|nil|not|or|repeat|return|then|true|until|while)\b|\b(?:self|Vector2|Vector3|Color|Input|Time|math|string|table|coroutine)\b|\b\d+(?:\.\d+)?\b|\b(?:add_hud_text|add_hud_button|add_hud_joystick|create_particles|create_light|set_post_process|set_world_environment|add_cube|add_sphere|add_cylinder|add_cone|add_torus|play_sound|play_animation|print)\b/g;
  let out='',last=0,m;while((m=token.exec(text))){out+=escapeHtml(text.slice(last,m.index));const t=m[0];let cls=t.startsWith('--')?'syn-comment':t.startsWith('"')||t.startsWith("'")?'syn-string':/^\d/.test(t)?'syn-number':/^(and|break|do|else|elseif|end|false|for|function|goto|if|in|local|nil|not|or|repeat|return|then|true|until|while)$/.test(t)?'syn-keyword':/^(self|Vector2|Vector3|Color|Input|Time|math|string|table|coroutine|add_hud_text|add_hud_button|add_hud_joystick|create_particles|create_light|set_post_process|set_world_environment|add_cube|add_sphere|add_cylinder|add_cone|add_torus|play_sound|play_animation|print)$/.test(t)?'syn-function':'syn-operator';out+=`<span class="${cls}">${escapeHtml(t)}</span>`;last=m.index+t.length;}
  out+=escapeHtml(text.slice(last));$('codeHighlightCode').innerHTML=text.length?out+'\n':'<span class="syn-comment">-- Escribe Lua 5.3 aquí…</span>\n';
}
$('codeEditor').addEventListener('scroll',()=>{const pre=$('codeHighlight');pre.scrollTop=$('codeEditor').scrollTop;pre.scrollLeft=$('codeEditor').scrollLeft;$('codeLineNumbers').scrollTop=$('codeEditor').scrollTop;});
$('expandCodeBtn').onclick=()=>{const expanded=$('codePanel').classList.toggle('expanded');$('expandCodeBtn').textContent=expanded?'⤡':'⛶';$('expandCodeBtn').title=expanded?'Reducir editor':'Ampliar editor';$('expandCodeBtn').setAttribute('aria-label',$('expandCodeBtn').title);};
updateCodeHighlight();
function parseExportDefaults(source) {
  const re=/^\s*@export(?:_range\([^)]*\)|_enum\([^)]*\))?\s+var\s+([A-Za-z_$][\w$]*)\s*:\s*(Variant|bool|int|float|String|StringName|Vector2|Vector3|Color|Array|Dictionary)\s*=\s*(.+?)\s*$/gm;
  const result=[];let m;while((m=re.exec(source))){let value=m[3].trim();if(['number','float','int','integer'].includes(m[2]))value=Number(value);else if(['boolean','bool'].includes(m[2]))value=value==='true';else {try{value=JSON.parse(value);}catch{value=value.replace(/^['"]|['"]$/g,'');}}result.push({name:m[1],type:m[2],defaultValue:value});}return result;
}
function renderExportFields(object) {
  const fields=$('exportFields');fields.replaceChildren();const entries=parseExportDefaults(object.userData.script||'');
  $('scriptExports').style.display=entries.length?'block':'none';object.userData.scriptExports ||= {};
  for(const entry of entries){const row=document.createElement('label');row.className='export-field';const title=document.createElement('span');title.textContent=entry.name;const input=document.createElement('input');const isBool=['boolean','bool'].includes(entry.type),isNumber=['number','float','int','integer'].includes(entry.type);input.type=isBool?'checkbox':isNumber?'number':'text';if(isBool)input.checked=object.userData.scriptExports[entry.name]??entry.defaultValue;else input.value=object.userData.scriptExports[entry.name]??entry.defaultValue;input.onchange=()=>{object.userData.scriptExports[entry.name]=isBool?input.checked:isNumber?Number(input.value):input.value;};row.append(title,input);fields.append(row);}
}
function renderAnimations(object) {
  const panel=$('modelAnimations'),list=$('animationList');list.replaceChildren();const clips=object.userData.animationClips||object.animations||[];panel.style.display=clips.length?'block':'none';
  for(const clip of clips){const row=document.createElement('div');row.className='animation-row';const name=document.createElement('span');name.textContent=clip.name||'Animation';const button=document.createElement('button');button.textContent='▶ Preview';button.onclick=()=>playModelAnimation(object,clip.name,{loop:false});row.append(name,button);list.append(row);}
}
function playModelAnimation(root,name,options={}) {
  const clips=root?.userData?.animationClips||root?.animations||[];const clip=clips.find(c=>c.name===name);if(!clip){toast(`Animación no encontrada: ${name}`);return false;}
  let entry=animationMixers.get(root);if(!entry){entry={mixer:new THREE.AnimationMixer(root),actions:new Map()};animationMixers.set(root,entry);}
  let action=entry.actions.get(name);if(!action){action=entry.mixer.clipAction(clip);entry.actions.set(name,action);}const previous=entry.activeAction;if(previous&&previous!==action){if((options.fade??0.15)>0)action.reset().crossFadeFrom(previous,options.fade??0.15,true);else previous.stop();}for(const other of entry.actions.values())if(other!==action&&other!==previous)other.stop();action.setLoop(options.loop===false?THREE.LoopOnce:THREE.LoopRepeat,options.loop===false?1:Infinity);action.clampWhenFinished=options.loop===false;action.play();entry.activeAction=action;return true;
}
async function openAssetDatabase() {return await new Promise((resolve,reject)=>{const req=indexedDB.open('MagicMobile3DAssets',1);req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains('models'))req.result.createObjectStore('models');};req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});}
async function storeModelAsset(id,blob) {try{const db=await openAssetDatabase();await new Promise((resolve,reject)=>{const tx=db.transaction('models','readwrite');tx.objectStore('models').put(blob,id);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);});db.close();}catch(error){console.error(error);toast('No se pudo guardar el archivo del modelo');}}
async function getModelAsset(id) {const db=await openAssetDatabase();return await new Promise((resolve,reject)=>{const tx=db.transaction('models','readonly');const req=tx.objectStore('models').get(id);req.onsuccess=()=>{db.close();resolve(req.result||null);};req.onerror=()=>{db.close();reject(req.error);};});}
async function parseModelFile(file,name,assetId='') {
  const ext=(file.name.split('.').pop()||'').toLowerCase();let model,clips=[];
  if(ext==='obj')model=new OBJLoader().parse(await file.text());
  else if(ext==='fbx'){model=new FBXLoader().parse(await file.arrayBuffer(),'');clips=model.animations||[];}
  else if(ext==='glb'||ext==='gltf'){const loader=new GLTFLoader();let result;if(ext==='glb'){const buffer=await file.arrayBuffer();result=await new Promise((resolve,reject)=>loader.parse(buffer,'',resolve,reject));}else{const url=URL.createObjectURL(file);try{result=await new Promise((resolve,reject)=>loader.load(url,resolve,undefined,reject));}finally{URL.revokeObjectURL(url);}}model=result.scene;clips=result.animations||[];}
  else throw new Error('Formato no compatible');
  model.userData.animationClips=clips;model.userData.assetId=assetId;model.userData.assetExt=ext;normalizeImported(model,name);renderAnimations(model);return model;
}
async function restoreImportedModels(){
  for(const saved of pendingSavedModels){if(!saved.assetId)continue;try{const blob=await getModelAsset(saved.assetId);if(!blob)continue;const file=new File([blob],`${saved.name||'model'}.${saved.assetExt||'glb'}`);const model=await parseModelFile(file,saved.name||'Imported Model',saved.assetId);if(saved.position)model.position.fromArray(saved.position);if(saved.rotation)model.rotation.fromArray(saved.rotation);if(saved.scale)model.scale.fromArray(saved.scale);model.userData.script=saved.script||'';model.userData.scriptLanguage=saved.scriptLanguage||'legacy';model.userData.scriptVariants=saved.scriptVariants||{};model.userData.scriptExports=saved.scriptExports||{};model.userData.materialOverride=saved.materialOverride||null;if(model.userData.materialOverride)await applyMaterialConfig(model,model.userData.materialOverride,{save:false});}catch(error){console.warn('Saved model unavailable',error);}}
  for(const saved of pendingSavedModels){const child=objects.find(o=>o.userData.assetId===saved.assetId);const parent=objects.find(o=>o.name===saved.parent);if(child&&parent)parent.add(child);}
  if(selected)choose(selected);refreshList();
}
$('codeEditor').oninput = () => {
  updateCodeLineNumbers();
  if($('codeOutput').dataset.state==='error')setCodeOutput('Editando script…','info');
  if(!selected)return;
  if(selected.userData.scriptLanguage!=='lua')adoptLuaScript(selected);writeLuaScript(selected,$('codeEditor').value);
  updateCodeHighlight();renderExportFields(selected);scheduleSceneSave();
};
function makeScriptApi(target) {
  return {
    object: target,
    THREE,
    exportValue: (name, defaultValue) => { target.userData.scriptExports ||= {}; if(!(name in target.userData.scriptExports)) target.userData.scriptExports[name]=defaultValue; return target.userData.scriptExports[name]; },
    getExport: (name, defaultValue) => { target.userData.scriptExports ||= {}; if(!(name in target.userData.scriptExports)) target.userData.scriptExports[name]=defaultValue; return target.userData.scriptExports[name]; },
    playAnimation: (objectOrName, maybeName, options={}) => { let root=target,name=objectOrName,opts=maybeName&&typeof maybeName==='object'?maybeName:options; if(objectOrName?.isObject3D){root=objectOrName;name=maybeName;} return playModelAnimation(root,String(name),opts); },
    animationNames: (object=target) => (object.userData.animationClips||object.animations||[]).map(c=>c.name),
    addCube: (name = 'Cube from script') => addPrimitive('box', String(name),{runtimeOwner:target}),
    addSphere: (name = 'Sphere from script') => addPrimitive('sphere', String(name),{runtimeOwner:target}),
    addCylinder: (name='Cylinder from script') => addPrimitive('cylinder',String(name),{runtimeOwner:target}),
    addCone: (name='Cone from script') => addPrimitive('cone',String(name),{runtimeOwner:target}),
    addTorus: (name='Torus from script') => addPrimitive('torus',String(name),{runtimeOwner:target}),
    addHudText: (text = 'HUD', x = 5, y = 5, style={}) => { const h=addHudWidget('text',String(text),'',{runtimeOwned:true,owner:target});h.x=Number(x);h.y=Number(y);h.element.style.left=`${h.x}%`;h.element.style.top=`${h.y}%`;applyHudStyle(h,style);refreshHudVisibility();return h; },
    addHudButton: (text = 'BUTTON', x = 75, y = 80, icon = '', style={}) => { const h=addHudWidget('button',String(text),HUD_ICONS[String(icon)]?String(icon):'',{runtimeOwned:true,owner:target});h.x=Number(x);h.y=Number(y);h.element.style.left=`${h.x}%`;h.element.style.top=`${h.y}%`;applyHudStyle(h,style);refreshHudVisibility();return h; },
    setHudStyle: (item,style={}) => {if(!item?.element)return false;applyHudStyle(item,style);if(!item.runtimeOwned)scheduleSceneSave();return true;},
    onHudClick: (buttonText, callback) => { if(typeof callback==='function'){const key=String(buttonText);const list=hudClickCallbacks.get(key)||[];list.push(callback);hudClickCallbacks.set(key,list);trackLuaCleanup(target,()=>{const current=hudClickCallbacks.get(key)||[];const next=current.filter(fn=>fn!==callback);if(next.length)hudClickCallbacks.set(key,next);else hudClickCallbacks.delete(key);});} },
    playSound: async (nodeOrName=target) => {const node=nodeOrName?.userData?.kind==='sound'?nodeOrName:objects.find(o=>o.userData.kind==='sound'&&(o.name===String(nodeOrName)||o.userData.sound?.fileName===String(nodeOrName)));if(!node)return false;const ok=await loadSoundForNode(node);if(!ok)return false;const player=soundPlayers.get(node);player.audio.loop=!!node.userData.sound.loop;player.audio.volume=Number(node.userData.sound.volume??1);await soundAudioContext?.resume?.();await player.audio.play();return true;},
    setWorldEnvironment: (settings={}) => {worldSettings={...worldSettings,...settings};applyWorldSettings(worldSettings);return {...worldSettings};},
    addParticles: (options={}) => trackLuaObject(target,addParticleNode({...options,runtimeOwner:target,parentNode:target})),
    move: (x = 0, y = 0, z = 0) => { target.position.set(Number(x), Number(y), Number(z)); if (selected === target) updateInspector(); },
    moveSelected: (x = 0, y = 0, z = 0) => { if (selected) { selected.position.set(Number(x), Number(y), Number(z)); updateInspector(); } },
    rotate: (x = 0, y = 0, z = 0) => target.rotation.set(THREE.MathUtils.degToRad(Number(x)), THREE.MathUtils.degToRad(Number(y)), THREE.MathUtils.degToRad(Number(z))),
    setColor: (hex = 0x8b91ff) => target.traverse((child) => { if (child.isMesh && child.material?.color) child.material.color.set(luaColor(hex)); }),
    onUpdate: (callback) => { if (typeof callback === 'function') runtimeCallbacks.push({ target, callback }); },
    enableJoystick,
    joystick: joystickState,
    log: (...args) => { setCodeOutput(args.map(String).join(' '),'info'); },
  };
}
function luaTableOptions(value,keys=['name','count','speed','size','color','preset','x','y','z','enabled','bloom','threshold','vignette','grain','saturation','ambient','ambientColor','sunIntensity','skyBrightness','shadows','fogEnabled','fogColor','fogNear','fogFar','distance','intensity','loop','volume','metalness','roughness']){if(!value||typeof value!=='function'||typeof value.get!=='function'||typeof value.has!=='function')return value||{};const out={};for(const key of keys)if(value.has(key))out[key]=value.get(key);return out;}
function luaCallback(callback){if(callback&&typeof callback.get==='function'&&typeof callback.has==='function'&&typeof callback.apply==='function')return(...args)=>callback.apply(args[0],args.slice(1));if(typeof callback==='function')return callback;if(callback&&typeof callback.apply==='function')return(...args)=>callback.apply(null,args);if(callback&&typeof callback.invoke==='function')return(...args)=>callback.invoke(null,args)?.[0];return null;}
const luaKeys=new Set();window.addEventListener('keydown',event=>{luaKeys.add(event.key.toLowerCase());for(const runtime of luaScriptRuntime.values())runtime.callbacks?.input?.({key:event.key,pressed:true});});window.addEventListener('keyup',event=>{luaKeys.delete(event.key.toLowerCase());for(const runtime of luaScriptRuntime.values())runtime.callbacks?.input?.({key:event.key,pressed:false});});
function createLuaAudioSource(name='Audio Source',owner=null) {const node=new THREE.Group();node.name=`${name} ${++serial}`;node.userData.kind='sound';node.userData.sound={assetId:'',fileName:'',volume:1,loop:false};const icon=new THREE.Mesh(new THREE.SphereGeometry(0.18,12,8),new THREE.MeshBasicMaterial({color:0x80d9ff,wireframe:true}));icon.name='Audio source gizmo';node.add(icon);node.userData.editorGlyph=icon;node.position.set(0,1,0);scene.add(node);objects.push(node);if(owner)trackLuaObject(owner,node);else scheduleSceneSave();return node;}
function createLuaHostApi(target){
  const find=name=>{const text=String(name);if(text==='.'||text==='self')return target;const parts=text.split('/').filter(Boolean);const key=parts.at(-1)||text;return objects.find(o=>o.name===key)||target.getObjectByName?.(key)||null;};
  const base=makeScriptApi(target);luaObjectHandle(target,target,false);const previousPostFx={...postFxSettings},previousWorld={...worldSettings};let postFxTouched=false,worldTouched=false;const shaderOriginals=new Map();const ownedShaders=new Set();let shaderCleanupRegistered=false;const registerShaderRestore=()=>{if(shaderCleanupRegistered)return;shaderCleanupRegistered=true;trackLuaCleanup(target,()=>{for(const [mesh,material] of shaderOriginals)if(mesh.material!==material)mesh.material=material;for(const material of ownedShaders){luaLiveShaders.delete(material);material.dispose?.();}for(const [id,material] of luaShaderHandleRegistry)if(ownedShaders.has(material))luaShaderHandleRegistry.delete(id);shaderOriginals.clear();ownedShaders.clear();});};const createShader=(vertexShader,fragmentShader)=>{if(typeof fragmentShader==='undefined'){const preset=String(vertexShader||'').toLowerCase();if(preset==='rainbow'||preset==='arcoiris'||preset==='rainbow_surface')return createRainbowShader();throw new Error('create_shader requiere vértice y fragmento GLSL; también acepta "rainbow".');}if(typeof vertexShader!=='string'||typeof fragmentShader!=='string'||vertexShader.length>24000||fragmentShader.length>24000)throw new Error('Shader inválido o demasiado grande (máximo 24 KB por etapa).');const material=new THREE.ShaderMaterial({vertexShader,fragmentShader,uniforms:{uTime:{value:0},uColor:{value:new THREE.Color(0x55c8ff)},uResolution:{value:new THREE.Vector2(Math.max(1,viewport.clientWidth),Math.max(1,viewport.clientHeight))}},transparent:true,depthWrite:true});ownedShaders.add(material);luaLiveShaders.add(material);registerShaderRestore();return luaShaderHandle(material);};const createRainbowShader=()=>createShader(`varying vec2 vUv;
void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,`uniform float uTime;
varying vec2 vUv;
void main(){
 float hue=fract(vUv.x*1.25+vUv.y*0.30+uTime*0.12);
 vec3 rgb=0.5+0.5*cos(6.2831853*(hue+vec3(0.0,0.3333,0.6667)));
 float bands=0.72+0.28*sin(vUv.y*22.0-uTime*2.0);
 gl_FragColor=vec4(rgb*bands,1.0);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`);const applyShader=reference=>{const material=resolveLuaShader(reference);if(!material)throw new Error('Shader no reconocido. Créalo con create_shader_material() o create_shader("rainbow").');registerShaderRestore();target.traverse(mesh=>{if(!mesh.isMesh)return;if(!shaderOriginals.has(mesh))shaderOriginals.set(mesh,mesh.material);mesh.material=material;});return true;};const resolveLuaUniform=value=>{if(value&&typeof value.get==='function'&&typeof value.has==='function'&&value.get('isColor'))return new THREE.Color().setRGB(Number(value.get('r')),Number(value.get('g')),Number(value.get('b')));if(value&&typeof value.get==='function'&&typeof value.has==='function'&&value.get('isVector2'))return new THREE.Vector2(Number(value.get('x')),Number(value.get('y')));return luaVector3(value)||luaColor(value);};const setUniform=(reference,name,value)=>{const material=resolveLuaShader(reference);if(!material)throw new Error('Shader no reconocido; conserva la referencia devuelta por create_shader_material().');const key=String(name);if(!material.uniforms[key])material.uniforms[key]={value:resolveLuaUniform(value)};else material.uniforms[key].value=resolveLuaUniform(value);material.uniformsNeedUpdate=true;return true;};const isActionPressed=action=>{const key=String(action).toLowerCase();const map={ui_left:['arrowleft','a'],move_left:['arrowleft','a'],left:['arrowleft','a'],ui_right:['arrowright','d'],move_right:['arrowright','d'],right:['arrowright','d'],ui_up:['arrowup','w'],move_forward:['arrowup','w'],forward:['arrowup','w'],ui_down:['arrowdown','s'],move_back:['arrowdown','s'],back:['arrowdown','s'],ui_accept:[' ','enter'],jump:[' ','enter']};const joy=key==='ui_left'||key==='move_left'||key==='left'?joystickState.x<-.15:key==='ui_right'||key==='move_right'||key==='right'?joystickState.x>.15:key==='ui_up'||key==='move_forward'||key==='forward'?joystickState.y<-.15:key==='ui_down'||key==='move_back'||key==='back'?joystickState.y>.15:false;return joy||(map[key]||[]).some(k=>luaKeys.has(k));};
  const input={is_action_pressed:isActionPressed,get_vector:(left,right,up,down)=>{let x=(isActionPressed(right)?1:0)-(isActionPressed(left)?1:0)+joystickState.x,y=(isActionPressed(down)?1:0)-(isActionPressed(up)?1:0)+joystickState.y;const length=Math.hypot(x,y);if(length>1){x/=length;y/=length;}return new THREE.Vector2(x,y);}};
  const areaSignal={connect:callback=>{const fn=luaCallback(callback);if(fn){target.userData.areaCallbacks||=[];target.userData.areaCallbacks.push(fn);}}};
  target.userData.luaVelocity||=new THREE.Vector3();let delta=0;
  return {self:target,Vector2:(x=0,y=0)=>new THREE.Vector2(Number(x),Number(y)),Vector3:(x=0,y=0,z=0)=>new THREE.Vector3(Number(x),Number(y),Number(z)),Color:value=>new THREE.Color(value??0xffffff),Input:input,Time:{get_ticks_msec:()=>performance.now(),get_ticks_usec:()=>performance.now()*1000},body_entered:areaSignal,
   add_cube:(name='Cube')=>base.addCube(name),add_sphere:(name='Sphere')=>base.addSphere(name),add_cylinder:(name='Cylinder')=>base.addCylinder(name),add_cone:(name='Cone')=>base.addCone(name),add_torus:(name='Torus')=>base.addTorus(name),
   add_hud_text:(text='HUD',x=5,y=5,style)=>luaHudHandle(base.addHudText(text,x,y,luaTableOptions(style,['color','backgroundColor','borderColor','fontFamily','fontWeight','fontStyle','textShadow','boxShadow','opacity','fontSize','radius','padding','borderWidth','accentColor'])),target),add_hud_button:(text='BUTTON',x=75,y=80,icon='',style)=>luaHudHandle(base.addHudButton(text,x,y,icon,luaTableOptions(style,['color','backgroundColor','borderColor','fontFamily','fontWeight','fontStyle','textShadow','boxShadow','opacity','fontSize','radius','padding','borderWidth','accentColor'])),target),add_hud_joystick:()=>{let widget=hudObjects.find(h=>h.type==='joystick');if(!widget)widget=addHudWidget('joystick','','',{runtimeOwned:true,owner:target});refreshHudVisibility();return luaHudHandle(widget,target);},on_hud_pressed:(label,callback)=>base.onHudClick(label,luaCallback(callback)),set_hud_style:(reference,style)=>{const widget=resolveLuaHud(reference);if(!widget)return false;return base.setHudStyle(widget,luaTableOptions(style,['color','backgroundColor','borderColor','fontFamily','fontWeight','fontStyle','textShadow','boxShadow','opacity','fontSize','radius','padding','borderWidth','accentColor']));},set_hud_text:(reference,text)=>{const widget=resolveLuaHud(reference);if(!widget)return false;widget.text=String(text??'');renderHudWidget(widget);if(!widget.runtimeOwned)scheduleSceneSave();return true;},set_hud_position:(reference,x,y)=>{const widget=resolveLuaHud(reference);if(!widget?.element)return false;widget.x=THREE.MathUtils.clamp(Number(x)||0,0,100);widget.y=THREE.MathUtils.clamp(Number(y)||0,0,100);widget.element.style.left=`${widget.x}%`;widget.element.style.top=`${widget.y}%`;if(!widget.runtimeOwned)scheduleSceneSave();return true;},
   create_particles:options=>base.addParticles({...luaTableOptions(options,['name','count','speed','size','color','preset','x','y','z','spread','gravity','opacity','blending']),runtimeOwner:target,parentNode:target}),create_dust:options=>base.addParticles({...luaTableOptions(options,['name','count','speed','size','color','x','y','z','spread','gravity','opacity','blending']),name:'Polvo',preset:'dust',count:280,speed:.35,size:.16,spread:4,gravity:.01,opacity:.58,blending:'normal',...luaTableOptions(options,['name','count','speed','size','color','x','y','z','spread','gravity','opacity','blending']),runtimeOwner:target}),create_light:(name='Light',color='#ffd995',intensity=20,distance=13,x=0,y=2.5,z=0)=>trackLuaObject(target,(()=>{const light=new THREE.PointLight(color,intensity,distance);light.name=name;light.userData.kind='light';light.position.set(x,y,z);scene.add(light);objects.push(light);return light;})()),
   create_shader_material:createShader,create_shader:createShader,create_rainbow_shader:createRainbowShader,apply_rainbow_shader:()=>applyShader(createRainbowShader()),apply_shader:applyShader,set_shader_material:applyShader,set_shader_uniform:setUniform,shader_uniform:(material,name,value)=>{const resolved=resolveLuaShader(material);if(!resolved)throw new Error('Shader no reconocido');const key=String(name);if(value===undefined)return resolved.uniforms[key]?.value;setUniform(material,key,value);return resolved.uniforms[key].value;},
   raycast:(origin,direction,maxDistance=100)=>{origin=luaVector3(origin);direction=luaVector3(direction);if(!origin||!direction)return null;const ray=new THREE.Raycaster(origin,direction.clone().normalize(),0,THREE.MathUtils.clamp(Number(maxDistance)||100,0,10000));const hits=ray.intersectObjects(objects,true).filter(hit=>!hit.object.userData.editorGlyph);return hits.length?hits[0]:null;},add_group:(name='Group')=>{const group=new THREE.Group();group.name=String(name);group.userData.kind='group';return group;},set_position:(reference,x=0,y=0,z=0)=>{const object=resolveLuaNode(reference)||target;const vector=luaVector3(x);if(vector)object.position.copy(vector);else object.position.set(Number(x)||0,Number(y)||0,Number(z)||0);return object.position;},translate:(reference,x=0,y=0,z=0)=>{const object=resolveLuaNode(reference)||target;const vector=luaVector3(x);if(vector)object.position.add(vector);else object.position.add(new THREE.Vector3(Number(x)||0,Number(y)||0,Number(z)||0));return object.position;},set_rotation:(reference,x=0,y=0,z=0)=>{const object=resolveLuaNode(reference)||target;const vector=luaVector3(x);if(vector)object.rotation.set(vector.x,vector.y,vector.z);else object.rotation.set(THREE.MathUtils.degToRad(Number(x)||0),THREE.MathUtils.degToRad(Number(y)||0),THREE.MathUtils.degToRad(Number(z)||0));return object.rotation;},set_scale:(reference,x=1,y=1,z=1)=>{const object=resolveLuaNode(reference)||target;const vector=luaVector3(x);if(vector)object.scale.copy(vector);else object.scale.set(Number(x)||1,Number(y)||1,Number(z)||1);return object.scale;},look_at:(reference,x=0,y=0,z=0)=>{const object=resolveLuaNode(reference)||target;object.lookAt(Number(x)||0,Number(y)||0,Number(z)||0);return true;},set_visible:(reference,visible=true)=>{const object=resolveLuaNode(reference)||target;object.visible=!!visible;return object.visible;},set_emission:(reference,color='#ffffff',intensity=1)=>{const object=resolveLuaNode(reference)||target;color=luaColor(color);object.traverse(child=>{if(child.isMesh)for(const mat of(Array.isArray(child.material)?child.material:[child.material])){if(mat?.emissive){mat.emissive.set(color);mat.emissiveIntensity=Math.max(0,Number(intensity)||0);mat.needsUpdate=true;}}});return true;},
   set_post_process:settings=>{if(!postFxTouched){postFxTouched=true;trackLuaCleanup(target,()=>applyPostProcessing(previousPostFx,false));}return applyPostProcessing(luaTableOptions(settings),false);},set_world_environment:settings=>{if(!worldTouched){worldTouched=true;trackLuaCleanup(target,()=>{worldSettings={...previousWorld};applyWorldSettings(worldSettings);});}worldSettings={...worldSettings,...luaTableOptions(settings)};applyWorldSettings(worldSettings);return worldSettings;},get_node:name=>luaObjectHandle(find(name),target,false),get_node_or_null:name=>luaObjectHandle(find(name),target,false),
   add_child:reference=>{const child=resolveLuaNode(reference);if(child&&child!==target){const isNew=!objects.includes(child);target.attach(child);if(isNew){objects.push(child);trackLuaObject(target,child);}else if(!child.userData.luaRuntimeOnly)scheduleSceneSave();}return luaObjectHandle(child,target,false);},queue_free:reference=>{const node=resolveLuaNode(reference)||target;if(objects.includes(node)){scene.remove(node);objects.splice(objects.indexOf(node),1);luaNodeHandleRegistry.delete(node.userData.__magicLuaObjectHandle);}else node.parent?.remove(node);if(!node.userData.luaRuntimeOnly)scheduleSceneSave();},
   play_sound:name=>base.playSound(name||target),play_animation:name=>base.playAnimation(target,String(name)),set_color:color=>base.setColor(luaColor(color)),enable_joystick:()=>enableJoystick(),joystick_x:()=>joystickState.x,joystick_y:()=>joystickState.y,camera_yaw:()=>{const activeCamera=isPlaying&&playCamera?playCamera:(objects.find(o=>o.userData.kind==='camera'&&o.userData.main)||camera);activeCamera.updateWorldMatrix(true,false);const forward=activeCamera.getWorldDirection(new THREE.Vector3());return Math.atan2(-forward.x,-forward.z);},
   move_toward:(from,to,amount)=>THREE.MathUtils.damp(Number(from),Number(to),Math.max(0,Number(amount)||0),Math.max(0,delta)),move_and_slide:()=>{target.position.addScaledVector(target.userData.luaVelocity,Math.max(0,delta));return false;},
   create_camera:()=>luaObjectHandle(addGameCamera({runtimeOwner:target}),target,false),create_follow_camera:(distance=4.5,height=2.2)=>{const cam=addGameCamera({runtimeOwner:target});for(const other of objects)if(other.userData.kind==='camera')other.userData.main=other===cam;const rig=new THREE.Group();rig.name=`FollowRig ${cam.name}`;rig.userData.luaRuntimeOnly=true;scene.add(rig);rig.add(cam);cam.position.set(0,0,0);cam.rotation.set(0,0,0);cam.up.set(0,1,0);cam.userData.followTarget=target;cam.userData.followDistance=Math.max(.5,Number(distance)||4.5);cam.userData.followLookHeight=Math.max(.1,Number(height)||2.2)*.45;target.updateWorldMatrix(true,false);const initialForward=target.getWorldDirection(new THREE.Vector3());cam.userData.orbitYaw=Math.atan2(-initialForward.x,-initialForward.z);cam.userData.orbitPitch=.28;cam.userData.firstPerson=false;trackLuaCleanup(target,()=>rig.removeFromParent());return luaObjectHandle(cam,target,false);},create_first_person_camera:(eyeHeight=1.45)=>{const cam=addGameCamera({runtimeOwner:target});for(const other of objects)if(other.userData.kind==='camera')other.userData.main=other===cam;const rig=new THREE.Group();rig.name=`FirstPersonRig ${cam.name}`;rig.userData.luaRuntimeOnly=true;scene.add(rig);rig.add(cam);cam.position.set(0,0,0);cam.rotation.set(0,0,0);cam.up.set(0,1,0);cam.userData.followTarget=target;cam.userData.firstPerson=true;cam.userData.eyeHeight=Math.max(.2,Number(eyeHeight)||1.45);target.updateWorldMatrix(true,false);const initialForward=target.getWorldDirection(new THREE.Vector3());cam.userData.orbitYaw=Math.atan2(-initialForward.x,-initialForward.z);cam.userData.orbitPitch=0;const hidden=[];target.traverse(child=>{if(child.isMesh){hidden.push([child,child.visible]);child.visible=false;}});trackLuaCleanup(target,()=>{for(const [mesh,visible] of hidden)mesh.visible=visible;});trackLuaCleanup(target,()=>rig.removeFromParent());return luaObjectHandle(cam,target,false);},create_audio_source:name=>luaObjectHandle(createLuaAudioSource(name||'Audio Source',target),target,false),create_post_process:settings=>{if(!postFxTouched){postFxTouched=true;trackLuaCleanup(target,()=>applyPostProcessing(previousPostFx,false));}return createPostProcessNode(luaTableOptions(settings),target);},create_area3d:(name)=>luaObjectHandle(createAreaNode(name||undefined,target),target,false),print:(...args)=>setCodeOutput(args.map(v=>String(v)).join(' '),'info'),bind_callbacks:()=>{},set_delta:value=>{delta=Number(value)||0;}
  };
}
async function runLuaObjectScript(object,showOutput=true){const source=object?.userData?.script||'';if(!source.trim())return;if(showOutput)setCodeOutput(`Ejecutando Lua 5.3: ${object.name}…`,'info');try{runtimeCallbacks=runtimeCallbacks.filter(entry=>entry.target!==object);luaScriptRuntime.get(object)?.dispose?.();cleanupLuaArtifacts(object);const instance=luaEngine.run(source,createLuaHostApi(object),`${object.name||'script'}.lua`);luaScriptRuntime.set(object,instance);renderExportFields(object);const slots=instance.callbacks;if(slots.process||slots.physics)runtimeCallbacks.push({target:object,callback:({delta})=>{slots.process?.(delta);slots.physics?.(delta);}});if(showOutput){setCodeOutput(`✓ Lua 5.3 ejecutado: ${object.name}`,'success');toast('Script Lua ejecutado');}return instance;}catch(error){cleanupLuaArtifacts(object);if(showOutput)setCodeOutput(`ERROR Lua · ${object.name}\n${error.message||error}`,'error');throw error;}}
function clearLuaScripts(){for(const [owner,runtime] of luaScriptRuntime){try{runtime.dispose?.();}catch(error){console.warn('Lua exit callback',error);}cleanupLuaArtifacts(owner);}luaScriptRuntime.clear();}
async function runObjectScript(object,showOutput=true){if(object?.userData?.scriptLanguage==='lua')return runLuaObjectScript(object,showOutput);if(object?.userData?.script?.trim()&&showOutput)setCodeOutput(`Este objeto tiene un script anterior ${object.userData.scriptLanguage||''}. Se conservó sin ejecutarlo; crea su versión Lua para usarlo.`,'info');}
$('mainCameraBtn').onclick = () => { if(!selected || selected.userData.kind!=='camera') return; for(const o of objects) if(o.userData.kind==='camera') o.userData.main = o===selected; $('mainCameraBtn').textContent='✓ Cámara de juego principal'; refreshList(); toast(`${selected.name} será la cámara de Play`); };
const playerTemplateSource = (mode) => {
  const firstPerson = mode === 'first';
  return `-- Controlador ${firstPerson ? 'primera' : 'tercera'} persona · Lua 5.3
local move_speed = 4.5
local acceleration = 14.0
local slide_friction = 3.2
local turn_speed = 12.0

local velocity_x = 0
local velocity_z = 0

function _ready()
    enable_joystick()
    ${firstPerson ? 'create_first_person_camera(1.45)' : 'create_follow_camera(5.5, 2.4)'}
end

function _process(delta)
    -- Arriba = hacia delante de la cámara; izquierda/derecha siguen su orientación.
    local yaw = camera_yaw()
    local stick_x = joystick_x()
    local forward = -joystick_y()

    local target_x = math.cos(yaw) * stick_x - math.sin(yaw) * forward
    local target_z = -math.sin(yaw) * stick_x - math.cos(yaw) * forward
    local magnitude = math.sqrt(target_x * target_x + target_z * target_z)

    if magnitude > 1.0 then
        target_x = target_x / magnitude
        target_z = target_z / magnitude
        magnitude = 1.0
    end

    if magnitude > 0.06 then
        target_x = target_x * move_speed
        target_z = target_z * move_speed
        local blend = math.min(acceleration * delta, 1.0)
        velocity_x = velocity_x + (target_x - velocity_x) * blend
        velocity_z = velocity_z + (target_z - velocity_z) * blend

        -- Orienta el cuerpo suavemente hacia el movimiento, sin invertir controles.
        local desired_yaw = math.atan(-velocity_x, -velocity_z)
        local difference = math.atan(
            math.sin(desired_yaw - self.rotation.y),
            math.cos(desired_yaw - self.rotation.y)
        )
        self.rotation.y = self.rotation.y + difference * math.min(turn_speed * delta, 1.0)
    else
        -- Suelta el joystick y el personaje frena con una inercia corta y controlable.
        local friction = math.exp(-slide_friction * delta)
        velocity_x = velocity_x * friction
        velocity_z = velocity_z * friction
        if math.abs(velocity_x) < 0.025 then velocity_x = 0 end
        if math.abs(velocity_z) < 0.025 then velocity_z = 0 end
    end

    self.position.x = self.position.x + velocity_x * delta
    self.position.z = self.position.z + velocity_z * delta
end
`;
};
const luaStarter = playerTemplateSource('third');
function saveCurrentScriptEditor(){if(!selected||!$('codePanel').classList.contains('open'))return;writeLuaScript(selected,$('codeEditor').value);}
function openLuaScript(){
  if(isPlaying)stopPlay();if(!selected){toast('Selecciona un objeto primero');return;}
  saveCurrentScriptEditor();const object=selected;const previousLanguage=object.userData.scriptLanguage||'legacy';const hadLegacy=previousLanguage!=='lua'&&!!object.userData.script?.trim();const source=adoptLuaScript(object);
  $('tabCoding').classList.add('active');$('codePanel').classList.add('open');$('codeEditor').value=source;$('codeEditor').disabled=false;
  $('scriptTarget').textContent=`Lua 5.3 · ${object.name} · .lua`;$('objectScriptBtn').textContent='{} Script Lua de este objeto';$('runCodeBtn').textContent='▶ Ejecutar Lua';$('codeEditor').placeholder='-- Lua 5.3\nfunction _ready()\nend';$('luaTemplateBtn').style.display='inline-block';updateCodeHighlight();renderExportFields(object);
  setCodeOutput(hadLegacy?`Este objeto tenía un script ${previousLanguage}; lo conservé en sus datos. Aquí comienza su script Lua independiente.`:'Script Lua 5.3 · VM Fengari integrada; usa la API de Magic para escena, HUD y efectos.','info');$('codeEditor').focus();scheduleSceneSave();
}
function openCode(){openLuaScript();}
$('objectScriptBtn').onclick=()=>{if(!selected){toast('Selecciona un objeto primero');return;}openLuaScript();};
const luaTemplateMenu=document.createElement('div');
luaTemplateMenu.id='luaTemplateMenu';
luaTemplateMenu.className='lua-template-menu';
luaTemplateMenu.setAttribute('role','menu');
luaTemplateMenu.innerHTML='<button type="button" role="menuitem" data-mode="third">🎥  Tercera persona<small>Cámara detrás del jugador</small></button><button type="button" role="menuitem" data-mode="first">👁  Primera persona<small>Cámara a la altura de los ojos</small></button>';
document.body.append(luaTemplateMenu);
function closeLuaTemplateMenu(){luaTemplateMenu.classList.remove('open');}
function loadPlayerTemplate(mode){
  if(!selected){toast('Selecciona primero el objeto del jugador');return;}
  const source=playerTemplateSource(mode);
  if(selected.userData.scriptLanguage!=='lua')adoptLuaScript(selected);
  writeLuaScript(selected,source);
  $('codeEditor').value=source;
  $('codePanel').classList.add('open');
  $('scriptTarget').textContent=`Lua 5.3 · ${selected.name} · ${mode==='first'?'Primera persona':'Tercera persona'}`;
  updateCodeHighlight();renderExportFields(selected);
  setCodeOutput(`Controlador ${mode==='first'?'de primera':'de tercera'} persona cargado. Al seleccionarlo, reemplaza el script Lua actual del objeto.`, 'info');
  closeLuaTemplateMenu();scheduleSceneSave();
}
$('luaTemplateBtn').onclick=(event)=>{
  if(!selected){toast('Selecciona primero el objeto del jugador');return;}
  const rect=$('luaTemplateBtn').getBoundingClientRect();
  luaTemplateMenu.style.left=`${Math.max(6,Math.min(window.innerWidth-210,rect.left))}px`;
  luaTemplateMenu.style.top=`${Math.min(window.innerHeight-130,rect.bottom+4)}px`;
  luaTemplateMenu.classList.toggle('open');
  event.stopPropagation();
};
luaTemplateMenu.addEventListener('click',event=>{
  const option=event.target.closest('button[data-mode]');
  if(option)loadPlayerTemplate(option.dataset.mode);
});
document.addEventListener('pointerdown',event=>{
  if(luaTemplateMenu.classList.contains('open')&&!luaTemplateMenu.contains(event.target)&&event.target!==$('luaTemplateBtn'))closeLuaTemplateMenu();
});
$('luaImportBtn').onclick=()=>{if(!selected){toast('Selecciona el objeto que recibirá el script .lua');return;}$('scriptFileInput').click();};
$('scriptFileInput').onchange=async event=>{const file=event.target.files?.[0];if(!file)return;try{const text=await file.text();openLuaScript();writeLuaScript(selected,text);$('codeEditor').value=text;updateCodeHighlight();renderExportFields(selected);scheduleSceneSave();toast(`Script Lua abierto: ${file.name}`);}catch(error){toast(`No se pudo abrir el script: ${error.message}`);}finally{event.target.value='';}};
$('luaExportBtn').onclick=()=>{if(!selected){toast('Selecciona un objeto para guardar su .lua');return;}saveCurrentScriptEditor();const blob=new Blob([selected.userData.script||''],{type:'text/plain;charset=utf-8'});const link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download=`${String(selected.name||'script').replace(/[^a-z0-9_-]+/gi,'_')}.lua`;link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);toast('Archivo .lua guardado');};
$('tabCoding').onclick=openCode;
$('closeCodeBtn').onclick=()=>{$('codePanel').classList.remove('open');};
$('runCodeBtn').onclick=async()=>{if(!selected){toast('Selecciona un objeto antes de ejecutar');return;}if(selected.userData.scriptLanguage!=='lua')adoptLuaScript(selected);writeLuaScript(selected,$('codeEditor').value);try{await runLuaObjectScript(selected,true);scheduleSceneSave();}catch(error){console.error(error);}};
async function enterPlay() {
  if (isPlaying) return;
  if(is2D)exit2D();
  cancelHudDrag();
  $('codePanel').classList.remove('open');
  disableJoystick();
  joystickEnabled=hudObjects.some(item=>item.type==='joystick');
  savedPlayTouchAction = renderer.domElement.style.touchAction;
  renderer.domElement.style.touchAction = 'none';
  runtimeCallbacks = [];
  clearLuaScripts();hudClickCallbacks.clear();for(const area of objects.filter(o=>o.userData.kind==='area')){area.userData.areaCallbacks=[];area.userData.areaEntered=new Set();}
  isPlaying = true;applyPostProcessing(postFxSettings,false);
  snapshotPlayState();
  savedEditorVisibility = { grid3D: grid3D.visible, grid2D: grid2D.visible, axes3D: axes3D.visible };
  if(is2D){savedPlayObjectVisibility=objects.map((o)=>[o,o.visible]);if(saved3DVisibility)for(const [o,visible] of saved3DVisibility)o.visible=visible;if(saved2DEnvironment){scene.background=saved2DEnvironment.background;scene.environment=saved2DEnvironment.environment;}}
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
  $('playBtn').innerHTML = `${editorSvg('play')}<span>■ Salir de Play</span>`;
  updateModeUI();
  playStartTime = performance.now();
  lastFrameTime = playStartTime;
  if(joystickEnabled)joystickElement.classList.add('visible');
  $('statusText').textContent = 'Ejecutando scripts de la escena';
  for(const node of objects.filter(o=>o.userData.kind==='sound'&&o.userData.sound?.assetId)){loadSoundForNode(node).then(async ok=>{if(ok&&isPlaying){const player=soundPlayers.get(node);player.audio.loop=!!node.userData.sound.loop;player.audio.volume=THREE.MathUtils.clamp(Number(node.userData.sound.volume??1),0,1);await soundAudioContext?.resume?.();return player.audio.play();}}).catch(error=>console.warn('Play audio failed',error));}
  for (const object of [...objects]) {
    if(object.userData.script?.trim()){try{await runObjectScript(object,false);}catch(error){console.error(error);setCodeOutput(`ERROR en ${object.name}\n${error.name||'Error'}: ${error.message||String(error)}${error.stack?`\n${String(error.stack).split('\n').slice(1,4).join('\n')}`:''}`,'error');toast(`Error en ${object.name}: ${String(error.message||error).slice(0,80)}`);}}
  }
  playCamera=objects.find(o=>o.userData.kind==='camera'&&o.userData.main)||playCamera;playCamera?.updateWorldMatrix(true,false);
}
function stopPlay() {
  if (!isPlaying) return;
  cancelHudDrag();
  isPlaying = false;applyPostProcessing(postFxSettings,false);
  cameraSwipe = null;
  renderer.domElement.style.touchAction = savedPlayTouchAction;
  runtimeCallbacks = [];
  clearLuaScripts();hudClickCallbacks.clear();for(const area of objects.filter(o=>o.userData.kind==='area')){area.userData.areaCallbacks=[];area.userData.areaEntered=new Set();}
  disableJoystick();
  stopAllSounds();
  restorePlayState();
  if(is2D&&saved2DEnvironment){scene.background=new THREE.Color(0x202329);scene.environment=null;}
  $('workspace').classList.remove('game-mode');
  $('app').classList.remove('game-mode');
  $('gameOverlay').classList.remove('open');
  $('playBtn').classList.remove('is-playing');
  $('playBtn').innerHTML = `${editorSvg('play')}<span>▶ Play</span>`;
  if (savedEditorVisibility) { grid3D.visible=savedEditorVisibility.grid3D; grid2D.visible=savedEditorVisibility.grid2D; axes3D.visible=savedEditorVisibility.axes3D; }
  for (const o of objects) if (o.userData.editorGlyph) o.userData.editorGlyph.visible = true;
  playCamera = null; if(is2D&&savedPlayObjectVisibility){for(const [o,visible] of savedPlayObjectVisibility)o.visible=visible;savedPlayObjectVisibility=null;} refreshHudVisibility();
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
  renderer.setSize(width, height, false);if(postComposer)postComposer.setSize(width,height);
}
new ResizeObserver(resize).observe(viewport);
window.addEventListener('orientationchange', () => setTimeout(resize, 180));
window.addEventListener('resize', resize);
requestAnimationFrame(resize);
function animate(now = performance.now()) {
  requestAnimationFrame(animate);
  controls.update();
  if (selectionBox.visible) selectionBox.update();
  {
    const delta = Math.min(0.05, Math.max(0, (now - lastFrameTime) / 1000));
    const time = (now - playStartTime) / 1000;
    lastFrameTime = now;
    for(const {mixer} of animationMixers.values()) mixer.update(delta);
    for(const material of luaLiveShaders){if(material.uniforms?.uTime)material.uniforms.uTime.value=now/1000;if(material.uniforms?.uResolution)material.uniforms.uResolution.value.set(Math.max(1,viewport.clientWidth),Math.max(1,viewport.clientHeight));}
    for(const object of objects)if(object.userData.kind==='particles')updateParticleNode(object,delta);
    if(isPlaying)updateAreaNodes();
    if(soundPlayers.size)updateSpatialAudio();
    if(isPlaying) for (const { target, callback } of runtimeCallbacks) {
      try { callback({ object: target, time, delta, THREE }); }
      catch (error) { console.error('onUpdate script error', error);setCodeOutput(`ERROR en actualización de ${target.name}\n${error.name||'Error'}: ${error.message||String(error)}`,'error'); }
    }
  }
  const renderCamera = isPlaying && playCamera ? playCamera : camera;
  if (isPlaying && playCamera?.userData?.followTarget) updateFollowCamera(playCamera);
  if (renderCamera !== camera) renderCamera.updateWorldMatrix(true,false);
  if(isPlaying&&postFxSettings.enabled){ensurePostComposer();postRenderPass.camera=renderCamera;bloomPass.strength=postFxSettings.bloom;bloomPass.threshold=postFxSettings.threshold;postComposer.render();}else renderer.render(scene, renderCamera);
}
updateModeUI();
animate();
refreshList();
refreshHudVisibility();
$('loading')?.remove();
const EDITOR_ICON_PATHS={cube:'<path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z"/><path d="m4 7.5 8 4.5 8-4.5M12 12v9"/>',sphere:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18"/>',plane:'<path d="m3 8 9-5 9 5-9 5-9-5Zm0 8 9 5 9-5M3 12l9 5 9-5"/>',cylinder:'<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',cone:'<path d="m12 3 9 18H3L12 3Z"/><ellipse cx="12" cy="20" rx="9" ry="2"/>',torus:'<ellipse cx="12" cy="12" rx="9" ry="5"/><ellipse cx="12" cy="12" rx="4" ry="2"/>',upload:'<path d="M12 16V4m-5 5 5-5 5 5"/><path d="M4 15v5h16v-5"/>',sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',camera:'<path d="M4 7h3l2-3h6l2 3h3a2 2 0 0 1 2 2v10H2V9a2 2 0 0 1 2-2Z"/><circle cx="12" cy="12" r="3.5"/>',audio:'<path d="M3 10v4m4-7v10m4-14v18m4-13v8m4-11v14m3-10v6"/>',spark:'<path d="m12 3 1.6 6.4L20 12l-6.4 1.6L12 20l-1.6-6.4L4 12l6.4-2.6L12 3Z"/><path d="m19 14 1 3 3 1-3 1-1 3-1-3-3-1 3-1 1-3Z"/>',aperture:'<circle cx="12" cy="12" r="9"/><path d="m14.5 4.5-5 6.2 3.1 9m7-13.3-8.4 1.5-6.1 7m16.7-1.5-7.8-3.3-7.6 5.4M5 7l5.6 6.6-1.1 6.8"/>',area:'<path d="m12 3 9 5v8l-9 5-9-5V8l9-5Z"/><path d="M12 3v18M3 8l9 5 9-5"/>',text:'<path d="M4 6V4h16v2M12 4v16m-4 0h8"/>',button:'<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M8 12h8"/>',joystick:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/><path d="M12 3v6m9 3h-6m-3 9v-6m-9-3h6"/>',move:'<path d="M12 3v18m-6-6 6 6 6-6M6 9l6-6 6 6M3 12h18m-6-6 6 6-6 6M9 6l-6 6 6 6"/>',rotate:'<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',scale:'<path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/><path d="m8 16 8-8m-7 0h7v7"/>',focus:'<circle cx="12" cy="12" r="3"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3"/>',grid:'<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18m6-18v18"/>',save:'<path d="M4 3h14l3 3v15H3V3h1Z"/><path d="M7 3v6h10V3M7 21v-8h10v8"/>',play:'<path d="m8 5 12 7-12 7z"/>',panel:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16M12 8h6m-6 4h6m-6 4h4"/>'};
function editorSvg(name){return `<svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${EDITOR_ICON_PATHS[name]||EDITOR_ICON_PATHS.spark}</svg>`;}
function initEditorIcons(){for(const button of document.querySelectorAll('.asset-item')){const holder=button.querySelector('.asset-icon');if(!holder)continue;const key=button.dataset.asset||button.id;const map={box:'cube',sphere:'sphere',plane:'plane',cylinder:'cylinder',cone:'cone',torus:'torus',assetImport:'upload',assetWorldEnvironment:'sun',assetPostProcess:'aperture',assetArea3D:'area',assetLight:'sun',assetCamera:'camera',assetSound:'audio',assetParticles:'spark',assetHudText:'text',assetHudButton:'button',assetHudJoystick:'joystick'};holder.innerHTML=editorSvg(map[key]);}for(const button of document.querySelectorAll('.viewport-toolbar button')){const map={moveTool:'move',rotateTool:'rotate',scaleTool:'scale',focusTool:'focus',snapTool:'grid'};button.innerHTML=editorSvg(map[button.id]||'focus');}for(const [id,key] of [['objectsToggle','panel'],['saveBtn','save'],['playBtn','play']]){const button=$(id);if(button){const label=button.textContent.trim();button.innerHTML=editorSvg(key)+`<span>${label}</span>`;}}for(const [id,key] of [['luaTemplateBtn','spark'],['luaImportBtn','upload'],['luaExportBtn','save'],['runCodeBtn','play']]){const button=$(id);if(button){const label=button.textContent.trim();button.innerHTML=editorSvg(key)+`<span>${label}</span>`;}}}
initEditorIcons();
