import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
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
let snapEnabled = false;
let htmlMode = false;
let spanishMode = false;
let pythonMode = false;
let pythonScriptSerial=0;
const pythonRuntimeCallbacks=[];
const pythonBridgeNames=new Set();
const pythonModules=[];
let htmlUiSource = '';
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
const uiActionCallbacks = new Map();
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
  $('selectedName').textContent=item.name;$('hudTextValue').value=item.text||'';$('hudX').value=Number(item.x).toFixed(1);$('hudY').value=Number(item.y).toFixed(1);$('hudScale').value=item.scale||1;$('hudIconUrl').value=item.iconUrl||'';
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
  scene.add(cam); objects.push(cam); if(is2D){cam.visible=false;saved3DVisibility?.push([cam,true]);} choose(cam); refreshList();
  return cam;
}
function renderHudWidget(item) {
  const el=item.element; if(!el)return;
  el.replaceChildren();
  if(item.type==='joystick'){
    const ring=document.createElement('div');ring.className='hud-joystick-ring';
    const knob=document.createElement('div');knob.className='hud-joystick-knob';ring.append(knob);
    const label=document.createElement('small');label.className='hud-joystick-label';label.textContent='MOVER';el.append(ring,label);
  } else if(item.type==='image'){
    const image=document.createElement('img');image.src=item.iconUrl||'';image.alt=item.name||'HUD icon';image.draggable=false;
    image.addEventListener('error',()=>{el.classList.add('hud-image-error');el.textContent='Icono no disponible';});
    image.addEventListener('load',()=>el.classList.remove('hud-image-error'));
    el.append(image);
  } else if(item.type==='button'&&item.iconUrl){
    const image=document.createElement('img');image.src=item.iconUrl;image.alt='';image.draggable=false;
    image.addEventListener('error',()=>{image.remove();});
    const label=document.createElement('span');label.textContent=item.text||'BUTTON';el.append(image,label);
  } else el.textContent=item.text||'';
  el.style.left=`${item.x}%`;el.style.top=`${item.y}%`;el.style.transform=`scale(${item.scale||1})`;
  el.classList.toggle('selected',selectedHud===item&&is2D);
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
function addHudWidget(type = 'text', text, iconUrl = '') {
  const item={id:`hud-${++serial}`,name:`${type==='button'?'HUD Button':type==='joystick'?'HUD Joystick':type==='image'?'HUD Image':'HUD Text'} ${serial}`,kind:'hud',type,text:text||(type==='button'?'BUTTON':type==='joystick'?'':'Text'),iconUrl,x:type==='joystick'?6:type==='button'?Math.max(4,78-(hudObjects.filter(o=>o.type==='button').length%5)*7):6,y:type==='joystick'?66:type==='button'?Math.max(8,82-(hudObjects.filter(o=>o.type==='button').length%5)*8):8+(hudObjects.filter(o=>o.type!=='button').length%6)*7,scale:1,element:null};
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
  if(is2D)selectHud(item);else toast('HUD añadido: abre 2D / HUD para editarlo');
  refreshHudVisibility();refreshList();scheduleSceneSave();return item;
}
function refreshHudVisibility() {
  const visible=(is2D||isPlaying);const canvas=$('hudCanvas');canvas.style.display=visible?'block':'none';canvas.style.pointerEvents=is2D?'auto':'none';
  const legacyJoystickVisible=isPlaying&&joystickEnabled&&!hudObjects.some(item=>item.type==='joystick');$('touchJoystick').style.display=legacyJoystickVisible?'flex':'none';$('touchJoystick').classList.toggle('visible',legacyJoystickVisible);
  for(const item of hudObjects)if(item.element){item.element.style.display=visible&&!item.hidden?'':'none';item.element.style.zIndex=selectedHud===item&&is2D?'3':'1';}
  const empty=$('hudEmptyState');if(empty)empty.style.display=is2D&&hudObjects.length===0?'grid':'none';
  if(typeof refreshHtmlUiVisibility==='function')refreshHtmlUiVisibility();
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
  $('transformInspector').style.display='block';$('hudInspector').style.display='none';$('materialInspector').style.display='none';$('worldEnvironmentInspector').style.display='none';$('soundInspector').style.display='none';$('particleInspector').style.display='none';$('objectScriptBtn').style.display='block';
  if(selected.userData.kind==='worldEnvironment'){renderWorldInspector(selected);$('soundInspector').style.display='none';$('particleInspector').style.display='none';$('materialInspector').style.display='none';$('objectScriptBtn').style.display='none';}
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
  selectedHud = null;$('duplicateObjectBtn').style.display=object&&!is2D?'block':'none';$('resetTransformBtn').style.display=object&&!is2D?'block':'none';
  $('transformInspector').style.display='block';$('hudInspector').style.display='none';$('materialInspector').style.display='none';$('worldEnvironmentInspector').style.display='none';$('soundInspector').style.display='none';$('particleInspector').style.display='none';$('objectScriptBtn').style.display='block';$('scriptExports').style.display='none';$('modelAnimations').style.display='none';
  document.querySelectorAll('.hud-widget').forEach((node) => node.classList.remove('selected'));
  selected = object;
  refreshList();
  if (!object) {
    transformControls?.detach();
    selectionBox.visible = false;
    $('mainCameraBtn').style.display = 'none';$('materialInspector').style.display='none';$('worldEnvironmentInspector').style.display='none';$('soundInspector').style.display='none';$('particleInspector').style.display='none';
    $('selectedName').textContent = 'Properties';
    $('scriptTarget').textContent = 'Python 3 · selecciona un objeto';
    $('codeEditor').value = '';
    $('codeEditor').disabled = true;
    return;
  }
  $('codeEditor').disabled = false;
  $('mainCameraBtn').style.display = object.userData.kind === 'camera' ? 'block' : 'none';
  $('mainCameraBtn').textContent = object.userData.main ? '✓ Cámara de juego principal' : '◎ Usar como cámara de juego';
  updateInspector();
  if(!(htmlMode&&$('codePanel').classList.contains('open'))){pythonMode=true;spanishMode=false;$('scriptTarget').textContent=`Python 3 · ${object.name||'Object'}`;$('objectScriptBtn').textContent='{} Python de este objeto';$('playerTemplateBtn').style.display='inline-block';$('htmlUiBtn').style.display='inline-block';$('htmlTemplateBtn').style.display='none';$('codeEditor').value=object.userData.scriptLanguage==='python'?(object.userData.scriptVariants?.python??object.userData.script??''):(object.userData.scriptVariants?.python??'');}
  updateCodeHighlight();
  selectionBox.visible = !isPlaying;
  if (!isPlaying) transformControls.attach(object);
  else transformControls.detach();
}
function addPrimitive(kind = 'box', name) {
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
  if(is2D){object.visible=false;saved3DVisibility?.push([object,true]);}
  choose(object);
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
  if(typeof refreshHtmlUiVisibility==='function')refreshHtmlUiVisibility();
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
    currentEnvironmentKey=data.environment||'none';htmlUiSource=data.htmlUi||'';worldSettings={...WORLD_DEFAULTS,...(data.worldSettings||{})};activeWorldEnvironment=null;
    for (const object of [...objects]) scene.remove(object);
    objects.length = 0;
    const parentLinks = [];
    for (const saved of data.objects) {
      let object;
      if (saved.kind === 'model') { pendingSavedModels.push(saved); continue; }
      if(saved.kind==='worldEnvironment'){object=new THREE.Group();object.name=saved.name||'WorldEnvironment3D';object.userData.kind='worldEnvironment';object.userData.worldSettings={...WORLD_DEFAULTS,...(saved.worldSettings||worldSettings)};const icon=new THREE.Mesh(new THREE.IcosahedronGeometry(0.22,1),new THREE.MeshBasicMaterial({color:0x8bdcff,wireframe:true}));icon.name='World Environment gizmo';object.add(icon);object.userData.editorGlyph=icon;scene.add(object);objects.push(object);activeWorldEnvironment=object;}
      else if(saved.kind==='sound'){object=new THREE.Group();object.name=saved.name||'Audio Source';object.userData.kind='sound';object.userData.sound=saved.sound||{assetId:'',fileName:'',volume:1,loop:false};const icon=new THREE.Mesh(new THREE.SphereGeometry(0.18,12,8),new THREE.MeshBasicMaterial({color:0x80d9ff,wireframe:true}));icon.name='Audio source gizmo';object.add(icon);object.userData.editorGlyph=icon;scene.add(object);objects.push(object);}
      else if(saved.kind==='particles'){const data=createParticleNodeData(saved.particles?.count||80,saved.particles?.speed??1,saved.particles?.size??0.08,saved.particles?.color||'#ffbb55',saved.particles?.preset||'fuego');object=new THREE.Points(data.geometry,new THREE.PointsMaterial({color:data.config.color,size:data.config.size,transparent:true,opacity:0.9,depthWrite:false,sizeAttenuation:true}));object.name=saved.name||'GPUParticles3D';object.userData.kind='particles';object.userData.particles=data.config;object.frustumCulled=false;scene.add(object);objects.push(object);}
      else if (saved.kind === 'camera') { object = addGameCamera(); }
      else if (saved.kind === 'light') { object = addPointLight(); }
      else if (saved.kind === 'hud') { addHudWidget(saved.type, saved.text, saved.iconUrl); const h=hudObjects[hudObjects.length-1]; h.x=saved.x??h.x;h.y=saved.y??h.y;h.scale=saved.scale||1;h.name=saved.name||h.name;renderHudWidget(h); continue; }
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
      object.userData.script = saved.script || '';object.userData.scriptLanguage=saved.scriptLanguage||'javascript';object.userData.scriptVariants=saved.scriptVariants||{};object.userData.scriptExports=saved.scriptExports||{};object.userData.materialOverride=saved.materialOverride||null;object.userData.assetId=saved.assetId||'';object.userData.assetExt=saved.assetExt||'';if(saved.sound)object.userData.sound=saved.sound;if(saved.kind==='worldEnvironment'){activeWorldEnvironment=object;object.userData.worldSettings={...WORLD_DEFAULTS,...(saved.worldSettings||worldSettings)};}
      if(saved.parent) parentLinks.push([object,saved.parent]);
      if(saved.main) object.userData.main=true;
    }
    for(const [child,parentName] of parentLinks){const parent=objects.find(o=>o.name===parentName);if(parent)parent.add(child);}
    for (const h of (data.hud || [])) { const item=addHudWidget(h.type,h.text,h.iconUrl); item.id=h.id||item.id;item.name=h.name||item.name;item.x=h.x??item.x;item.y=h.y??item.y;item.scale=h.scale||1;item.hidden=!!h.hidden;item.element.dataset.hudId=item.id;renderHudWidget(item); }
    refreshHudVisibility();
    return true;
  } catch (error) { console.warn('Could not restore scene', error); return false; }
}
if (restoreScene()) choose(objects[0] || null); else choose(null);
renderHtmlUi();setEnvironmentSky(currentEnvironmentKey,false);applyWorldSettings(worldSettings);
for(const object of objects){if(object.userData.materialOverride)applyMaterialConfig(object,object.userData.materialOverride,{save:false});if(object.userData.kind==='sound'&&object.userData.sound?.assetId)loadSoundForNode(object);}

$('objectsToggle').onclick = () => $('drawer').classList.toggle('open');
$('objectsTab').onclick = () => { $('objectsTab').classList.add('active');$('assetsTab').classList.remove('active');$('objectPane').classList.add('active');$('assetPane').classList.remove('active'); };
$('assetsTab').onclick = () => { $('assetsTab').classList.add('active');$('objectsTab').classList.remove('active');$('assetPane').classList.add('active');$('objectPane').classList.remove('active'); };
function ensure3DMode(){if(is2D)exit2D();}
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
function addParticleNode(options={}){
  const requestedName=String(options.name||`GPUParticles3D ${++serial}`),name=objects.some(item=>item.name===requestedName)?`${requestedName} ${++serial}`:requestedName,count=THREE.MathUtils.clamp(Math.round(Number(options.count)||80),1,500),speed=THREE.MathUtils.clamp(Number(options.speed??1),0,20),size=THREE.MathUtils.clamp(Number(options.size??0.08),0.005,1),color=String(options.color||'#ffbb55'),preset=String(options.preset||'fuego').toLowerCase();
  const data=createParticleNodeData(count,speed,size,color,preset),node=new THREE.Points(data.geometry,new THREE.PointsMaterial({color,size,transparent:true,opacity:0.9,depthWrite:false,sizeAttenuation:true}));
  node.name=name;node.userData.kind='particles';node.userData.particles=data.config;node.position.set(Number(options.x)||0,Number(options.y)||0,Number(options.z)||0);node.frustumCulled=false;scene.add(node);objects.push(node);if(!isPlaying)choose(node);scheduleSceneSave();if(!isPlaying)toast('Sistema de partículas añadido');return node;
}
function updateParticleNode(node,delta){
  const cfg=node.userData.particles;if(!cfg)return;const attr=node.geometry.attributes.position;const speed=Number(cfg.speed)||0,down=['lluvia','nieve','snow','rain'].includes(cfg.preset);
  for(let i=0;i<attr.count;i++){let x=attr.getX(i)+cfg.velocities[i*3]*speed*delta,y=attr.getY(i)+cfg.velocities[i*3+1]*speed*delta,z=attr.getZ(i)+cfg.velocities[i*3+2]*speed*delta;if(down&&y< -2.4)y=2.4;else if(!down&&y>2.4)y=-0.2;attr.setY(i,y);attr.setX(i,Math.abs(x)>1.3?-Math.sign(x)*1.3:x);attr.setZ(i,Math.abs(z)>1.3?-Math.sign(z)*1.3:z);}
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
$('particleCount').oninput=()=>{if(!selected||selected.userData.kind!=='particles')return;const old=selected.userData.particles||{};const replacement=createParticleNodeData(Number($('particleCount').value),Number(old.speed??1),Number(old.size??0.08),old.color||'#ffbb55');selected.geometry.dispose();selected.geometry=replacement.geometry;selected.userData.particles=replacement.config;updateParticleInspector(selected);scheduleSceneSave();};
$('particleSpeed').oninput=()=>{if(!selected||selected.userData.kind!=='particles')return;selected.userData.particles.speed=Number($('particleSpeed').value);$('particleSpeedValue').textContent=Number($('particleSpeed').value).toFixed(1);scheduleSceneSave();};
$('particleSize').oninput=()=>{if(!selected||selected.userData.kind!=='particles')return;selected.userData.particles.size=Number($('particleSize').value);selected.material.size=selected.userData.particles.size;scheduleSceneSave();};
$('particleColor').oninput=()=>{if(!selected||selected.userData.kind!=='particles')return;selected.userData.particles.color=$('particleColor').value;selected.material.color.set($('particleColor').value);scheduleSceneSave();};
function createParticleNodeData(count=80,speed=1,size=0.08,color='#ffbb55',preset='fuego'){
  preset=String(preset||'fuego').toLowerCase();const positions=new Float32Array(count*3),velocities=[],down=['lluvia','nieve','snow','rain'].includes(preset);
  for(let i=0;i<count;i++){positions[i*3]=(Math.random()-.5)*2.6;positions[i*3+1]=down?Math.random()*4.8-2.4:Math.random()*1.8-0.2;positions[i*3+2]=(Math.random()-.5)*2.6;const drift=preset==='nieve'||preset==='snow'?0.18:0.45;velocities.push((Math.random()-.5)*drift,down?-(preset==='lluvia'||preset==='rain'?1.1+Math.random()*1.4:0.15+Math.random()*0.4):0.35+Math.random()*(preset==='chispas'?2.3:0.8),(Math.random()-.5)*drift);}
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(positions,3));return {geometry,config:{count,speed,size,color,preset,velocities}};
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
$('assetWebIcon').onclick = () => { const raw=window.prompt('URL HTTPS directa del icono para el botón del HUD:','https://'); if(!raw)return; let url;try{url=new URL(raw.trim());}catch{toast('Pega una URL HTTPS válida');return;} if(url.protocol!=='https:'||!url.hostname){toast('Usa una URL HTTPS válida');return;} if(!is2D)enter2D(); const label=window.prompt('Texto del botón:','BUTTON')||'BUTTON'; addHudWidget('button',label,url.href); refreshHudVisibility(); };
$('hudTextValue').oninput=()=>{if(!selectedHud)return;selectedHud.text=$('hudTextValue').value;renderHudWidget(selectedHud);refreshList();scheduleSceneSave();};
$('hudX').onchange=()=>{if(!selectedHud)return;clampHudPosition(selectedHud,Number($('hudX').value)||0,selectedHud.y);scheduleSceneSave();};
$('hudY').onchange=()=>{if(!selectedHud)return;clampHudPosition(selectedHud,selectedHud.x,Number($('hudY').value)||0);scheduleSceneSave();};
$('hudScale').oninput=()=>{if(!selectedHud)return;selectedHud.scale=THREE.MathUtils.clamp(Number($('hudScale').value)||1,0.5,3);renderHudWidget(selectedHud);scheduleSceneSave();};
$('applyHudIcon').onclick=()=>{if(!selectedHud||selectedHud.type!=='button'){toast('Selecciona un botón HUD en el árbol 2D');return;}let url;try{url=new URL($('hudIconUrl').value.trim());}catch{toast('Pega una URL HTTPS válida');return;}if(url.protocol!=='https:'){toast('El icono debe usar HTTPS');return;}selectedHud.iconUrl=url.href;renderHudWidget(selectedHud);scheduleSceneSave();toast('Icono actualizado en el botón');};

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

function persistScene(showToast=true) {
  try {
    const data = { version: 15, environment: currentEnvironmentKey, worldSettings, htmlUi:htmlUiSource, objects: objects.filter((object) => ['box','sphere','plane','cylinder','cone','torus','2d','model','camera','light','worldEnvironment','sound','particles'].includes(object.userData.kind)).map((object) => ({ name: object.name, kind: object.userData.kind, position: object.position.toArray(), rotation: object.rotation.toArray(), scale: object.scale.toArray(), color: object.material?.color?.getHex?.() ?? 0x8b91ff, script: object.userData.script || '', scriptLanguage:object.userData.scriptLanguage||'javascript',scriptVariants:object.userData.scriptVariants||{}, scriptExports:object.userData.scriptExports||{}, materialOverride:object.userData.materialOverride||null, assetId:object.userData.assetId||'', assetExt:object.userData.assetExt||'', sound:object.userData.sound||null, particles:object.userData.particles?{count:object.userData.particles.count,speed:object.userData.particles.speed,size:object.userData.particles.size,color:object.userData.particles.color,preset:object.userData.particles.preset}:null, worldSettings:object.userData.kind==='worldEnvironment'?object.userData.worldSettings:null, parent: objects.includes(object.parent) ? object.parent.name : null, main: !!object.userData.main, intensity: object.intensity, distance: object.distance })) , hud: hudObjects.map(({id,name,type,text,iconUrl,x,y,scale,hidden})=>({id,name,type,text,iconUrl,x,y,scale,hidden:!!hidden})) };
    localStorage.setItem('magicmobile3d-scene-v8', JSON.stringify(data));
    if(showToast) toast('Escena, modelos y scripts guardados en este teléfono');
    return true;
  } catch { if(showToast) toast('No se pudo guardar la escena'); return false; }
}
$('saveBtn').onclick = () => persistScene(true);

// Colored JavaScript editor; textarea remains the actual editable surface.
function transpileSpanishGameScript(source){
  const lines=String(source||'').split(/\r?\n/);let context='init';let speed=4;const init=[],updates=[],events=[],errors=[];
  lines.forEach((raw,index)=>{const line=raw.trim();if(!line||line.startsWith('#')||line.startsWith('//'))return;let m;
    if(/^al iniciar:?$/i.test(line)||/^al comenzar:?$/i.test(line)){context='init';return;}
    if(/^al actualizar:?$/i.test(line)||/^en cada fotograma:?$/i.test(line)){context='update';return;}
    if((m=line.match(/^al tocar\s+["'](.+?)["']:?$/i))){context='event';events.push({button:m[1],code:[]});return;}
    if(/^fin$/i.test(line)){context='init';return;}
    if((m=line.match(/^velocidad\s+([0-9]+(?:\.[0-9]+)?)$/i))){speed=Number(m[1]);return;}
    let target=context==='update'?updates:context==='event'?(events[events.length-1]?.code||init):init;
    if(/^activar joystick$/i.test(line)||/^joystick activar$/i.test(line)){init.push('api.enableJoystick();');return;}
    if((m=line.match(/^mover\s+([xyz])\s+con\s+(joystick\.x|joystick\.y)$/i))){updates.push(`object.position.${m[1].toLowerCase()} += api.joystick.${m[2].slice(-1)} * velocidad * delta;`);return;}
    if((m=line.match(/^rotar\s+([xyz])\s+(-?[0-9]+(?:\.[0-9]+)?)\s+grados?$/i))){init.push(`object.rotation.${m[1].toLowerCase()} = THREE.MathUtils.degToRad(${Number(m[2])});`);return;}
    if((m=line.match(/^crear\s+(cubo|esfera|cilindro|cono|toroide)(?:\s+["'](.+?)["'])?$/i))){const fn={cubo:'addCube',esfera:'addSphere',cilindro:'addCylinder',cono:'addCone',toroide:'addTorus'}[m[1].toLowerCase()];init.push(`api.${fn}(${JSON.stringify(m[2]||m[1])});`);return;}
    if((m=line.match(/^mostrar\s+texto\s+["'](.+?)["']\s+en\s+x\s+(\d+(?:\.\d+)?)\s+y\s+(\d+(?:\.\d+)?)$/i))){init.push(`api.addHudText(${JSON.stringify(m[1])}, ${Number(m[2])}, ${Number(m[3])});`);return;}
    if((m=line.match(/^reproducir animaci[oó]n\s+["'](.+?)["']$/i))){init.push(`api.playAnimation(object, ${JSON.stringify(m[1])});`);return;}
    if((m=line.match(/^(?:mostrar|escribir) mensaje\s+["'](.+?)["']$/i))){target.push(`api.log(${JSON.stringify(m[1])});`);return;}
    errors.push(`Línea ${index+1}: no reconozco «${line}». Usa los ejemplos del panel.`);
  });
  if(errors.length)return {code:'',errors};
  const code=[`const velocidad = Number(api.exportValue('velocidad', ${speed}));`,...init];
  if(updates.length)code.push('api.onUpdate(({ object, delta }) => {',...updates.map(line=>'  '+line),'});');
  for(const event of events){if(!event.button)return;code.push(`api.onHudClick(${JSON.stringify(event.button)}, () => {`,...event.code.map(line=>'  '+line),'});');}
  return {code:code.join('\n'),errors:[]};
}
const spanishStarter=`# Controlador sencillo en Español Magic
# Las palabras de este archivo se traducen a JavaScript al ejecutar.
al iniciar
  activar joystick
  velocidad 4.5
fin
al actualizar
  mover x con joystick.x
  mover z con joystick.y
fin`;

function renderSpanishPreview(){if(!spanishMode)return;const result=transpileSpanishGameScript($('codeEditor').value);setCodeOutput(result.errors.length?result.errors.join(' | '):`Traducido a JavaScript:\n${result.code}`,result.errors.length?'error':'info');}

const htmlUiStarter=`<!-- Interfaz visual HTML. La lógica del juego se programa solo en Python. Botones usan data-action. -->
<div style="position:absolute;top:6%;left:50%;transform:translateX(-50%);padding:16px 22px;background:#10131ddd;border:1px solid #9bb8ff;border-radius:12px;color:white;text-align:center;font-family:Arial;min-width:190px">
  <h2 style="margin:0 0 10px">Mi juego</h2>
  <p style="margin:0 0 12px;color:#cad4e8">Interfaz creada con HTML</p>
  <button data-action="start" style="padding:9px 18px;background:#416fe0;color:white;border:0;border-radius:8px;font-weight:bold">JUGAR</button>
</div>`;
const safeHtmlTags=new Set(['DIV','SPAN','P','H1','H2','H3','STRONG','EM','SMALL','BUTTON','IMG','PROGRESS','SECTION','NAV','HR','BR']);
const safeStyleProps=new Set(['color','background','background-color','border','border-color','border-radius','border-width','border-style','box-shadow','display','position','top','right','bottom','left','inset','width','height','min-width','max-width','min-height','max-height','padding','padding-top','padding-right','padding-bottom','padding-left','margin','margin-top','margin-right','margin-bottom','margin-left','font-family','font-size','font-weight','text-align','line-height','opacity','gap','align-items','justify-content','flex-direction','flex-wrap','transform','pointer-events','object-fit']);
function cleanUiStyle(value){return String(value).split(';').map(rule=>{const i=rule.indexOf(':');if(i<1)return '';const key=rule.slice(0,i).trim().toLowerCase(),val=rule.slice(i+1).trim();if(!safeStyleProps.has(key)||/(url\s*\(|expression|javascript:|@import|\\)/i.test(val))return '';return `${key}:${val}`;}).filter(Boolean).join(';');}
function safeUiNode(node,parent){
  if(node.nodeType===Node.TEXT_NODE){parent.append(document.createTextNode(node.nodeValue||''));return;}
  if(node.nodeType!==Node.ELEMENT_NODE)return;const tag=node.tagName.toUpperCase();if(!safeHtmlTags.has(tag))return;
  const element=document.createElement(tag.toLowerCase());
  for(const attr of [...node.attributes]){const name=attr.name.toLowerCase(),value=attr.value;if(['class','id','title','alt','role','aria-label','data-action','type'].includes(name))element.setAttribute(name,value.slice(0,120));else if(name==='style'){const style=cleanUiStyle(value);if(style)element.setAttribute('style',style);}else if((name==='src'||name==='href')&&/^https:\/\//i.test(value)){element.setAttribute(name,value);}else if(['width','height','value','max'].includes(name)&&/^\d{1,4}$/.test(value))element.setAttribute(name,value);}
  parent.append(element);for(const child of node.childNodes)safeUiNode(child,element);
}
function renderHtmlUi(){
  const layer=$('htmlGameLayer');layer.replaceChildren();if(!htmlUiSource.trim())return;
  const parsed=new DOMParser().parseFromString(htmlUiSource,'text/html');for(const node of parsed.body.childNodes)safeUiNode(node,layer);
}
function refreshHtmlUiVisibility(){const layer=$('htmlGameLayer');const preview=htmlMode&&is2D&&$('codePanel').classList.contains('open');layer.style.display=(isPlaying||preview)?'block':'none';layer.style.pointerEvents='none';layer.classList.toggle('html-ui-preview',preview);}
function applyHtmlUi(showToast=true){htmlUiSource=$('codeEditor').value;renderHtmlUi();refreshHtmlUiVisibility();if(typeof persistScene==='function')scheduleSceneSave();if(showToast)toast('Interfaz HTML aplicada; botones envían acciones al juego');}
function openHtmlUi(){if(isPlaying)stopPlay();htmlMode=true;spanishMode=false;pythonMode=false;$('codePanel').classList.add('open');$('scriptTarget').textContent='HTML UI · interfaz visual, no gameplay';$('codeEditor').value=htmlUiSource;$('codeEditor').classList.add('html-code');$('codeEditor').disabled=false;$('playerTemplateBtn').style.display='none';$('htmlUiBtn').style.display='none';$('htmlTemplateBtn').style.display='inline-block';$('runCodeBtn').textContent='✓ Aplicar HTML';setCodeOutput('Este panel es solo para diseñar interfaz. El único lenguaje de gameplay es Python.','info');updateCodeHighlight();renderHtmlUi();refreshHtmlUiVisibility();}
$('htmlTemplateBtn').onclick=()=>{$('codeEditor').value=htmlUiStarter;applyHtmlUi(false);updateCodeHighlight();toast('Plantilla HTML lista para editar');};
$('htmlGameLayer').addEventListener('click',event=>{const button=event.target.closest('[data-action]');if(!button||!isPlaying)return;const action=button.dataset.action;window.dispatchEvent(new CustomEvent('magicmobile:ui-action',{detail:{action,text:button.textContent.trim()}}));for(const fn of(uiActionCallbacks.get(action)||[])){try{fn({action,text:button.textContent.trim()});}catch(error){console.error('UI action callback error',error);}}});
function escapeHtml(text){return String(text).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');}
function setCodeOutput(message,state='info'){
  const output=$('codeOutput');if(!output)return;output.textContent=String(message??'');output.classList.remove('is-error','is-success','is-info');output.classList.add(`is-${state}`);output.dataset.state=state;if(state==='error'&&isPlaying)$('codePanel').classList.add('open','expanded');
}
function updateCodeLineNumbers(){const count=Math.max(1,$('codeEditor').value.split('\n').length);$('codeLineNumbers').textContent=Array.from({length:count},(_,index)=>index+1).join('\n');}
function updateCodeHighlight(){
  updateCodeLineNumbers();
  if(htmlMode||spanishMode||pythonMode){$('codeHighlight').style.visibility='hidden';$('codeEditor').style.color=htmlMode?'#d7e4ff':'#d8e5ff';$('codeEditor').style.webkitTextFillColor=htmlMode?'#d7e4ff':'#d8e5ff';return;}
  $('codeHighlight').style.visibility='visible';$('codeEditor').style.color='transparent';$('codeEditor').style.webkitTextFillColor='transparent';
  const text=$('codeEditor').value;
  const token=/\/\*[\s\S]*?\*\/|\/\/[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b(?:const|let|var|function|return|if|else|for|while|new|true|false|null|async|await|class|this|throw|try|catch)\b|\b\d+(?:\.\d+)?\b|\b(?:api|Math|THREE)\b/g;
  let out='',last=0,m;
  while((m=token.exec(text))){out+=escapeHtml(text.slice(last,m.index));const t=m[0];let cls=t.startsWith('//')||t.startsWith('/*')?'syn-comment':t.startsWith('"')||t.startsWith("'")||t.startsWith('`')?'syn-string':/^\d/.test(t)?'syn-number':/^(const|let|var|function|return|if|else|for|while|new|true|false|null|async|await|class|this|throw|try|catch)$/.test(t)?'syn-keyword':/^(api|Math|THREE)$/.test(t)?'syn-function':'syn-operator';out+=`<span class="${cls}">${escapeHtml(t)}</span>`;last=m.index+t.length;}
  out+=escapeHtml(text.slice(last));$('codeHighlightCode').innerHTML=text.length?out+'\n':'<span class="syn-comment">// Escribe JavaScript aquí…</span>\n';
}
$('codeEditor').addEventListener('scroll',()=>{const pre=$('codeHighlight');pre.scrollTop=$('codeEditor').scrollTop;pre.scrollLeft=$('codeEditor').scrollLeft;$('codeLineNumbers').scrollTop=$('codeEditor').scrollTop;});
$('expandCodeBtn').onclick=()=>{const expanded=$('codePanel').classList.toggle('expanded');$('expandCodeBtn').textContent=expanded?'⤡':'⛶';$('expandCodeBtn').title=expanded?'Reducir editor':'Ampliar editor';$('expandCodeBtn').setAttribute('aria-label',$('expandCodeBtn').title);};
updateCodeHighlight();
function parseExportDefaults(source) {
  const re=/^\s*(?:\/\/|#)\s*@export\s+(?:var\s+)?([A-Za-z_$][\w$]*)\s*:\s*(number|float|int|integer|string|boolean|bool)\s*=\s*(.+?)\s*$/gm;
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
  for(const saved of pendingSavedModels){if(!saved.assetId)continue;try{const blob=await getModelAsset(saved.assetId);if(!blob)continue;const file=new File([blob],`${saved.name||'model'}.${saved.assetExt||'glb'}`);const model=await parseModelFile(file,saved.name||'Imported Model',saved.assetId);if(saved.position)model.position.fromArray(saved.position);if(saved.rotation)model.rotation.fromArray(saved.rotation);if(saved.scale)model.scale.fromArray(saved.scale);model.userData.script=saved.script||'';model.userData.scriptLanguage=saved.scriptLanguage||'javascript';model.userData.scriptVariants=saved.scriptVariants||{};model.userData.scriptExports=saved.scriptExports||{};model.userData.materialOverride=saved.materialOverride||null;if(model.userData.materialOverride)await applyMaterialConfig(model,model.userData.materialOverride,{save:false});}catch(error){console.warn('Saved model unavailable',error);}}
  for(const saved of pendingSavedModels){const child=objects.find(o=>o.userData.assetId===saved.assetId);const parent=objects.find(o=>o.name===saved.parent);if(child&&parent)parent.add(child);}
  if(selected)choose(selected);refreshList();
}
$('codeEditor').oninput = () => {
  updateCodeLineNumbers();
  if($('codeOutput').dataset.state==='error')setCodeOutput('Editando script…','info');
  if(htmlMode){htmlUiSource=$('codeEditor').value;renderHtmlUi();refreshHtmlUiVisibility();scheduleSceneSave();return;}
  if(!selected)return;
  pythonMode=true;spanishMode=false;selected.userData.scriptLanguage='python';selected.userData.script=$('codeEditor').value;selected.userData.scriptVariants||={};selected.userData.scriptVariants.python=selected.userData.script;
  renderExportFields(selected);scheduleSceneSave();
};
function makeScriptApi(target) {
  return {
    object: target,
    THREE,
    exportValue: (name, defaultValue) => { target.userData.scriptExports ||= {}; if(!(name in target.userData.scriptExports)) target.userData.scriptExports[name]=defaultValue; return target.userData.scriptExports[name]; },
    getExport: (name, defaultValue) => { target.userData.scriptExports ||= {}; if(!(name in target.userData.scriptExports)) target.userData.scriptExports[name]=defaultValue; return target.userData.scriptExports[name]; },
    playAnimation: (objectOrName, maybeName, options={}) => { let root=target,name=objectOrName,opts=maybeName&&typeof maybeName==='object'?maybeName:options; if(objectOrName?.isObject3D){root=objectOrName;name=maybeName;} return playModelAnimation(root,String(name),opts); },
    animationNames: (object=target) => (object.userData.animationClips||object.animations||[]).map(c=>c.name),
    addCube: (name = 'Cube from script') => addPrimitive('box', String(name)),
    addSphere: (name = 'Sphere from script') => addPrimitive('sphere', String(name)),
    addCylinder: (name='Cylinder from script') => addPrimitive('cylinder',String(name)),
    addCone: (name='Cone from script') => addPrimitive('cone',String(name)),
    addTorus: (name='Torus from script') => addPrimitive('torus',String(name)),
    addHudText: (text = 'HUD', x = 5, y = 5) => { const h=addHudWidget('text',String(text));h.x=Number(x);h.y=Number(y);h.element.style.left=`${h.x}%`;h.element.style.top=`${h.y}%`;refreshHudVisibility();return h; },
    addHudButton: (text = 'BUTTON', x = 75, y = 80, iconUrl = '') => { const h=addHudWidget('button',String(text),String(iconUrl));h.x=Number(x);h.y=Number(y);h.element.style.left=`${h.x}%`;h.element.style.top=`${h.y}%`;refreshHudVisibility();return h; },
    addHudImage: (url, x = 5, y = 5) => { const h=addHudWidget('image','',String(url));h.x=Number(x);h.y=Number(y);h.element.style.left=`${h.x}%`;h.element.style.top=`${h.y}%`;refreshHudVisibility();return h; },
    onHudClick: (buttonText, callback) => { if(typeof callback==='function'){const key=String(buttonText);const list=hudClickCallbacks.get(key)||[];list.push(callback);hudClickCallbacks.set(key,list);} },
    onUiAction: (action,callback) => {if(typeof callback==='function'){const key=String(action);const list=uiActionCallbacks.get(key)||[];list.push(callback);uiActionCallbacks.set(key,list);}},
    playSound: async (nodeOrName=target) => {const node=nodeOrName?.userData?.kind==='sound'?nodeOrName:objects.find(o=>o.userData.kind==='sound'&&(o.name===String(nodeOrName)||o.userData.sound?.fileName===String(nodeOrName)));if(!node)return false;const ok=await loadSoundForNode(node);if(!ok)return false;const player=soundPlayers.get(node);player.audio.loop=!!node.userData.sound.loop;player.audio.volume=Number(node.userData.sound.volume??1);await soundAudioContext?.resume?.();await player.audio.play();return true;},
    setWorldEnvironment: (settings={}) => {worldSettings={...worldSettings,...settings};applyWorldSettings(worldSettings);return {...worldSettings};},
    addParticles: (options={}) => addParticleNode(options),
    move: (x = 0, y = 0, z = 0) => { target.position.set(Number(x), Number(y), Number(z)); if (selected === target) updateInspector(); },
    moveSelected: (x = 0, y = 0, z = 0) => { if (selected) { selected.position.set(Number(x), Number(y), Number(z)); updateInspector(); } },
    rotate: (x = 0, y = 0, z = 0) => target.rotation.set(THREE.MathUtils.degToRad(Number(x)), THREE.MathUtils.degToRad(Number(y)), THREE.MathUtils.degToRad(Number(z))),
    setColor: (hex = 0x8b91ff) => target.traverse((child) => { if (child.isMesh && child.material?.color) child.material.color.set(hex); }),
    onUpdate: (callback) => { if (typeof callback === 'function') runtimeCallbacks.push({ target, callback }); },
    enableJoystick,
    joystick: joystickState,
    log: (...args) => { setCodeOutput(args.map(String).join(' '),'info'); },
  };
}
function pythonNumber(value, fallback=0){try{const converted=Sk.ffi.remapToJs(value);if(converted===null||converted===undefined)return fallback;const number=Number(converted);return Number.isFinite(number)?number:fallback;}catch{return fallback;}}
function pythonString(value, fallback=''){try{const converted=Sk.ffi.remapToJs(value);return converted==null?fallback:String(converted);}catch{return fallback;}}
function pythonCall(callback,args=[]){try{return Sk.misceval.callsimArray(callback,args);}catch(error){console.error('Python callback failed',error);setCodeOutput(`ERROR Python callback\n${error.toString()}`,'error');}}
async function runPythonObjectScript(object,showOutput=true){
  const source=object?.userData?.script||'';if(!source.trim())return;if(showOutput)setCodeOutput(`Ejecutando Python: ${object.name}…`,'info');
  if(!window.Sk||!Sk.builtinFiles?.files)throw new Error('No se cargó el intérprete Python local');
  const api=makeScriptApi(object),bridgeId=`m3d_${++pythonScriptSerial}`,moduleName=`magic_script_${pythonScriptSerial}`;
  const none=()=>Sk.builtin.none.none$;const toPy=value=>Sk.ffi.remapToPy(value);
  const expose=(name,fn)=>{const fullName=`__${bridgeId}_${name}`;pythonBridgeNames.add(fullName);Sk.builtins[fullName]=new Sk.builtin.func((...args)=>{try{return fn(...args);}catch(error){console.error('Python bridge error',error);throw error;}});return fullName;};
  const findHud=label=>hudObjects.find(item=>item.text===String(label)||item.name===String(label));const findObject=name=>objects.find(item=>item.name===String(name));
  const names={
    move:expose('move',(x,y,z)=>{object.position.x+=pythonNumber(x);object.position.y+=pythonNumber(y);object.position.z+=pythonNumber(z);if(selected===object)updateInspector();return none();}),
    moveTo:expose('move_to',(x,y,z)=>{object.position.set(pythonNumber(x),pythonNumber(y),pythonNumber(z));if(selected===object)updateInspector();return none();}),
    moveNamed:expose('mover_objeto',(name,x,y,z)=>{const target=findObject(pythonString(name));if(target){target.position.set(pythonNumber(x),pythonNumber(y),pythonNumber(z));if(selected===target)updateInspector();scheduleSceneSave();}return none();}),
    rotateNamed:expose('rotar_objeto',(name,x,y,z)=>{const target=findObject(pythonString(name));if(target){target.rotation.set(THREE.MathUtils.degToRad(pythonNumber(x)),THREE.MathUtils.degToRad(pythonNumber(y)),THREE.MathUtils.degToRad(pythonNumber(z)));scheduleSceneSave();}return none();}),
    scaleNamed:expose('escalar_objeto',(name,x,y,z)=>{const target=findObject(pythonString(name));if(target){const sx=pythonNumber(x,1);target.scale.set(sx,pythonNumber(y,sx),pythonNumber(z,sx));scheduleSceneSave();}return none();}),
    colorNamed:expose('color_objeto',(name,color)=>{const target=findObject(pythonString(name));if(target){const value=pythonString(color,'#ffffff');target.traverse(node=>{if(node.isMesh){const mats=Array.isArray(node.material)?node.material:[node.material];for(const mat of mats)if(mat?.color)mat.color.set(value);}});scheduleSceneSave();}return none();}),
    rotate:expose('rotate',(x,y,z)=>{object.rotation.set(THREE.MathUtils.degToRad(pythonNumber(x)),THREE.MathUtils.degToRad(pythonNumber(y)),THREE.MathUtils.degToRad(pythonNumber(z)));return none();}),
    exportValue:expose('valor_exportado',(name,defaultValue)=>{const key=pythonString(name);object.userData.scriptExports||={};if(!(key in object.userData.scriptExports))object.userData.scriptExports[key]=defaultValue===undefined?null:Sk.ffi.remapToJs(defaultValue);return toPy(object.userData.scriptExports[key]);}),
    scale:expose('scale',(x,y,z)=>{const sx=pythonNumber(x,1),sy=pythonNumber(y,sx),sz=pythonNumber(z,sx);object.scale.set(sx,sy,sz);return none();}),
    joyX:expose('joystick_x',()=>toPy(joystickState.x)),joyY:expose('joystick_y',()=>toPy(joystickState.y)),
    enableJoystick:expose('activar_joystick',()=>{api.enableJoystick();return none();}),
    update:expose('al_actualizar',callback=>{if(callback)pythonRuntimeCallbacks.push({target:object,callback});return none();}),
    hudClick:expose('al_tocar_hud',(label,callback)=>{if(callback)api.onHudClick(pythonString(label),()=>pythonCall(callback));return none();}),
    uiClick:expose('al_tocar_ui',(action,callback)=>{if(callback)api.onUiAction(pythonString(action),()=>pythonCall(callback));return none();}),
    cube:expose('crear_cubo',(name,x,y,z)=>{const mesh=api.addCube(pythonString(name,'Cubo'));mesh.position.set(pythonNumber(x),pythonNumber(y,0.5),pythonNumber(z));scheduleSceneSave();return toPy(mesh.name);}),
    sphere:expose('crear_esfera',(name,x,y,z)=>{const mesh=api.addSphere(pythonString(name,'Esfera'));mesh.position.set(pythonNumber(x),pythonNumber(y,0.5),pythonNumber(z));scheduleSceneSave();return toPy(mesh.name);}),
    cylinder:expose('crear_cilindro',(name,x,y,z)=>{const mesh=api.addCylinder(pythonString(name,'Cilindro'));mesh.position.set(pythonNumber(x),pythonNumber(y,0.5),pythonNumber(z));scheduleSceneSave();return toPy(mesh.name);}),
    cone:expose('crear_cono',(name,x,y,z)=>{const mesh=api.addCone(pythonString(name,'Cono'));mesh.position.set(pythonNumber(x),pythonNumber(y,0.5),pythonNumber(z));scheduleSceneSave();return toPy(mesh.name);}),
    torus:expose('crear_toroide',(name,x,y,z)=>{const mesh=api.addTorus(pythonString(name,'Toroide'));mesh.position.set(pythonNumber(x),pythonNumber(y,0.5),pythonNumber(z));scheduleSceneSave();return toPy(mesh.name);}),
    hudText:expose('texto_hud',(text,x,y)=>{const item=api.addHudText(pythonString(text,'HUD'),pythonNumber(x,5),pythonNumber(y,5));return toPy(item.name);}),
    hudButton:expose('boton_hud',(text,x,y)=>{const item=api.addHudButton(pythonString(text,'BOTON'),pythonNumber(x,75),pythonNumber(y,80));return toPy(item.name);}),
    hudJoystick:expose('joystick_hud',()=>{if(!hudObjects.some(item=>item.type==='joystick'))addHudWidget('joystick');scheduleSceneSave();refreshHudVisibility();return none();}),
    setHudText:expose('cambiar_texto_hud',(oldText,newText)=>{const item=findHud(pythonString(oldText));if(item){item.text=pythonString(newText);renderHudWidget(item);scheduleSceneSave();}return none();}),
    moveHud:expose('mover_hud',(label,x,y)=>{const item=findHud(pythonString(label));if(item){clampHudPosition(item,pythonNumber(x),pythonNumber(y));scheduleSceneSave();}return none();}),
    showHud:expose('mostrar_hud',(label,visible)=>{const item=findHud(pythonString(label));if(item){item.hidden=pythonString(visible,'True').toLowerCase()!=='false'&&pythonString(visible,'True')!=='0';refreshHudVisibility();scheduleSceneSave();}return none();}),
    particles:expose('crear_particulas',(name,count,speed,size,color,preset,x,y,z)=>{const node=addParticleNode({name:pythonString(name,'Particulas'),count:pythonNumber(count,100),speed:pythonNumber(speed,1),size:pythonNumber(size,0.08),color:pythonString(color,'#ffbb55'),preset:pythonString(preset,'fuego'),x:pythonNumber(x),y:pythonNumber(y),z:pythonNumber(z)});return toPy(node.name);}),
    configureParticles:expose('configurar_particulas',(name,count,speed,size,color,preset)=>{const node=objects.find(item=>item.userData.kind==='particles'&&item.name===pythonString(name));if(node){const old=node.userData.particles||{};const n=THREE.MathUtils.clamp(Math.round(pythonNumber(count,old.count||80)),1,500),sp=pythonNumber(speed,old.speed??1),sz=pythonNumber(size,old.size??0.08),col=pythonString(color,old.color||'#ffbb55'),type=pythonString(preset,old.preset||'fuego');const data=createParticleNodeData(n,sp,sz,col,type);node.geometry.dispose();node.geometry=data.geometry;node.userData.particles=data.config;node.material.size=sz;node.material.color.set(col);scheduleSceneSave();}return none();}),
    animate:expose('reproducir_animacion',name=>{api.playAnimation(object,pythonString(name));return none();}),
    sound:expose('reproducir_sonido',name=>{api.playSound(pythonString(name)).catch(error=>{setCodeOutput(`ERROR audio\n${error.message||error}`,'error');});return none();}),
    color:expose('cambiar_color',color=>{const value=pythonString(color,'#ffffff');object.traverse(node=>{if(node.isMesh){const mats=Array.isArray(node.material)?node.material:[node.material];for(const mat of mats)if(mat?.color)mat.color.set(value);}});scheduleSceneSave();return none();}),
    light:expose('crear_luz',(name,color,intensity,distance,x,y,z)=>{const light=new THREE.PointLight(pythonString(color,'#ffd995'),pythonNumber(intensity,20),pythonNumber(distance,13));light.name=pythonString(name,`Luz ${++serial}`);light.userData.kind='light';light.position.set(pythonNumber(x),pythonNumber(y,2.5),pythonNumber(z));const marker=new THREE.Mesh(new THREE.SphereGeometry(0.12,10,8),new THREE.MeshBasicMaterial({color:pythonString(color,'#ffd995')}));marker.name='Light marker';marker.visible=!isPlaying;light.add(marker);light.userData.editorGlyph=marker;scene.add(light);objects.push(light);scheduleSceneSave();return toPy(light.name);}),
    world:expose('configurar_mundo',(ambient,sunIntensity,ambientColor,fogEnabled,fogColor,fogNear,fogFar)=>{worldSettings={...worldSettings,ambient:pythonNumber(ambient,worldSettings.ambient),sunIntensity:pythonNumber(sunIntensity,worldSettings.sunIntensity),ambientColor:pythonString(ambientColor,worldSettings.ambientColor),fogEnabled:pythonString(fogEnabled,'False').toLowerCase()==='true'||pythonString(fogEnabled)==='1',fogColor:pythonString(fogColor,worldSettings.fogColor),fogNear:pythonNumber(fogNear,worldSettings.fogNear),fogFar:pythonNumber(fogFar,worldSettings.fogFar)};applyWorldSettings(worldSettings);return none();}),
    log:expose('mensaje',text=>{api.log(pythonString(text));return none();}),
    px:expose('posicion_x',()=>toPy(object.position.x)),py:expose('posicion_y',()=>toPy(object.position.y)),pz:expose('posicion_z',()=>toPy(object.position.z)),
    vibrate:expose('vibrar',milliseconds=>{try{navigator.vibrate?.(THREE.MathUtils.clamp(pythonNumber(milliseconds,40),0,1000));}catch{}return none();}),
  };
  const prelude=`def mover(dx=0, dy=0, dz=0):\n    return ${names.move}(dx, dy, dz)\ndef mover_a(x=0, y=0, z=0):\n    return ${names.moveTo}(x, y, z)\ndef mover_objeto(nombre, x=0, y=0, z=0):\n    return ${names.moveNamed}(nombre, x, y, z)\ndef rotar_objeto(nombre, x=0, y=0, z=0):\n    return ${names.rotateNamed}(nombre, x, y, z)\ndef escalar_objeto(nombre, x=1, y=None, z=None):\n    return ${names.scaleNamed}(nombre, x, y, z)\ndef color_objeto(nombre, color):\n    return ${names.colorNamed}(nombre, color)\ndef rotar(x=0, y=0, z=0):\n    return ${names.rotate}(x, y, z)\ndef valor_exportado(nombre, valor_por_defecto=None):\n    return ${names.exportValue}(nombre, valor_por_defecto)\ndef escalar(x=1, y=None, z=None):\n    return ${names.scale}(x, y, z)\ndef joystick_x():\n    return ${names.joyX}()\ndef joystick_y():\n    return ${names.joyY}()\ndef activar_joystick():\n    return ${names.enableJoystick}()\ndef al_actualizar(funcion):\n    return ${names.update}(funcion)\ndef al_tocar_hud(etiqueta, funcion):\n    return ${names.hudClick}(etiqueta, funcion)\ndef al_tocar_ui(accion, funcion):\n    return ${names.uiClick}(accion, funcion)\ndef crear_cubo(nombre='Cubo', x=0, y=0.5, z=0):\n    return ${names.cube}(nombre, x, y, z)\ndef crear_esfera(nombre='Esfera', x=0, y=0.5, z=0):\n    return ${names.sphere}(nombre, x, y, z)\ndef crear_cilindro(nombre='Cilindro', x=0, y=0.5, z=0):\n    return ${names.cylinder}(nombre, x, y, z)\ndef crear_cono(nombre='Cono', x=0, y=0.5, z=0):\n    return ${names.cone}(nombre, x, y, z)\ndef crear_toroide(nombre='Toroide', x=0, y=0.5, z=0):\n    return ${names.torus}(nombre, x, y, z)\ndef texto_hud(texto, x=5, y=5):\n    return ${names.hudText}(texto, x, y)\ndef boton_hud(texto, x=75, y=80):\n    return ${names.hudButton}(texto, x, y)\ndef joystick_hud():\n    return ${names.hudJoystick}()\ndef cambiar_texto_hud(etiqueta_actual, nuevo_texto):\n    return ${names.setHudText}(etiqueta_actual, nuevo_texto)\ndef mover_hud(etiqueta, x, y):\n    return ${names.moveHud}(etiqueta, x, y)\ndef mostrar_hud(etiqueta, visible=True):\n    return ${names.showHud}(etiqueta, visible)\ndef crear_particulas(nombre='Particulas', cantidad=100, velocidad=1.0, tamano=0.08, color='#ffbb55', tipo='fuego', x=0, y=0, z=0):\n    return ${names.particles}(nombre, cantidad, velocidad, tamano, color, tipo, x, y, z)\ndef configurar_particulas(nombre, cantidad=None, velocidad=None, tamano=None, color=None, tipo=None):\n    return ${names.configureParticles}(nombre, cantidad, velocidad, tamano, color, tipo)\ndef reproducir_animacion(nombre):\n    return ${names.animate}(nombre)\ndef reproducir_sonido(nombre):\n    return ${names.sound}(nombre)\ndef cambiar_color(color):\n    return ${names.color}(color)\ndef crear_luz(nombre='Luz', color='#ffd995', intensidad=20, alcance=13, x=0, y=2.5, z=0):\n    return ${names.light}(nombre, color, intensidad, alcance, x, y, z)\ndef configurar_mundo(ambiente=2.1, sol=3.1, color_ambiente='#e5efff', niebla=False, color_niebla='#202329', niebla_inicio=25, niebla_fin=75):\n    return ${names.world}(ambiente, sol, color_ambiente, niebla, color_niebla, niebla_inicio, niebla_fin)\ndef vibrar(milisegundos=40):\n    return ${names.vibrate}(milisegundos)\ndef mensaje(texto):\n    return ${names.log}(texto)\ndef posicion_x():\n    return ${names.px}()\ndef posicion_y():\n    return ${names.py}()\ndef posicion_z():\n    return ${names.pz}()\n`;
  Sk.configure({output:text=>{const out=$('codeOutput');out.textContent=(out.textContent+'\n'+text).slice(-4000);},read:path=>{const file=Sk.builtinFiles?.files?.[path];if(file===undefined)throw new Error(`Módulo Python no disponible: ${path}`);return file;},__future__:Sk.python3,execLimit:20000});
  try{await Sk.misceval.asyncToPromise(()=>Sk.importMainWithBody(moduleName,false,`${prelude}\n${source}`,true));pythonModules.push(moduleName);if(showOutput){setCodeOutput(`✓ Python 3 ejecutado: ${object.name}`,'success');toast('Script Python ejecutado');}}
  catch(error){if(showOutput)setCodeOutput(`ERROR Python · ${object.name}\n${error.toString()}`,'error');throw error;}
}
async function runObjectScript(object, showOutput = true) {
  const source = object?.userData?.script || '';
  if (!source.trim()) return;
  if(object.userData.scriptLanguage==='python')return runPythonObjectScript(object,showOutput);
  setCodeOutput('Este objeto conserva un script antiguo en otro lenguaje y no se ejecutará. Abre Coding para convertirlo en script Python.','error');
  return;
}
$('mainCameraBtn').onclick = () => { if(!selected || selected.userData.kind!=='camera') return; for(const o of objects) if(o.userData.kind==='camera') o.userData.main = o===selected; $('mainCameraBtn').textContent='✓ Cámara de juego principal'; refreshList(); toast(`${selected.name} será la cámara de Play`); };
$('objectScriptBtn').onclick = () => {
  if (!selected) { toast('Selecciona un objeto primero'); return; }
  openPythonScript();
};
$('playerTemplateBtn').onclick = () => {
  if (!selected) { toast('Selecciona primero el objeto que será el jugador'); return; }
  selected.userData.scriptLanguage='python';selected.userData.script=pythonStarter;selected.userData.scriptVariants||={};selected.userData.scriptVariants.python=pythonStarter;
  pythonMode=true;spanishMode=false;$('codeEditor').value=pythonStarter;$('codePanel').classList.add('open');
  updateCodeHighlight();renderExportFields(selected);$('scriptTarget').textContent=`Python 3 · ${selected.name}`;
  refreshList();setCodeOutput('Controlador Python listo: joystick, movimiento y animaciones. Pulsa Play para probar.','info');toast('Controlador Python listo');scheduleSceneSave();
};
const pythonStarter=`# Python 3 · controlador táctil del jugador
# @export velocidad: float = 4.5
activar_joystick()
velocidad = valor_exportado('velocidad', 4.5)

# Si agregas un HUD Joystick en modo 2D, este mismo script lo leerá.
def actualizar(delta, tiempo):
    mover(joystick_x() * velocidad * delta, 0, joystick_y() * velocidad * delta)

al_actualizar(actualizar)
`;
function saveCurrentScriptEditor(){if(!selected||htmlMode||!$('codePanel').classList.contains('open'))return;selected.userData.script=$('codeEditor').value;selected.userData.scriptLanguage='python';selected.userData.scriptVariants||={};selected.userData.scriptVariants.python=selected.userData.script;}
function openPythonScript(){
  if(isPlaying)stopPlay();if(!selected){toast('Selecciona primero un objeto para asignarle un script');return;}
  saveCurrentScriptEditor();const object=selected;object.userData.scriptVariants||={};
  const legacyLanguage=object.userData.scriptLanguage||'javascript';if(legacyLanguage!=='python'&&object.userData.script){object.userData.scriptVariants[legacyLanguage]=object.userData.script;}
  object.userData.script=object.userData.scriptVariants.python??(object.userData.scriptLanguage==='python'?object.userData.script:pythonStarter);
  object.userData.scriptLanguage='python';object.userData.scriptVariants.python=object.userData.script;
  htmlMode=false;spanishMode=false;pythonMode=true;$('tabCoding').classList.add('active');
  $('codePanel').classList.add('open');$('codeEditor').value=object.userData.script;$('codeEditor').classList.remove('html-code');$('codeEditor').disabled=false;
  $('playerTemplateBtn').style.display='inline-block';$('htmlUiBtn').style.display='inline-block';$('htmlTemplateBtn').style.display='none';
  $('scriptTarget').textContent=`Python 3 · ${object.name}`;$('runCodeBtn').textContent='▶ Ejecutar Python';$('codeEditor').placeholder='# Escribe Python para este objeto';
  updateCodeHighlight();renderExportFields(object);setCodeOutput('Python 3 · scripts de juego, HUD, joystick, partículas, objetos, audio y efectos.','info');refreshHtmlUiVisibility();$('codeEditor').focus();scheduleSceneSave();
}
function openCode(){openPythonScript();}
$('tabCoding').onclick=openCode;
$('htmlUiBtn').onclick=openHtmlUi;
$('closeCodeBtn').onclick = () => {$('codePanel').classList.remove('open');refreshHtmlUiVisibility();};
$('runCodeBtn').onclick = async () => {
  if(htmlMode){applyHtmlUi(true);return;}
  if (!selected) { toast('Selecciona un objeto antes de ejecutar'); return; }
  pythonMode=true;spanishMode=false;selected.userData.scriptLanguage='python';selected.userData.script=$('codeEditor').value;selected.userData.scriptVariants||={};selected.userData.scriptVariants.python=selected.userData.script;
  try { await runPythonObjectScript(selected, true); refreshList();scheduleSceneSave(); }
  catch (error) { console.error(error); }
};
async function enterPlay() {
  if (isPlaying) return;
  if(is2D)exit2D();
  cancelHudDrag();
  $('codePanel').classList.remove('open');
  disableJoystick();
  joystickEnabled=hudObjects.some(item=>item.type==='joystick');
  runtimeCallbacks = [];
  pythonRuntimeCallbacks.length=0;
  hudClickCallbacks.clear();uiActionCallbacks.clear();
  isPlaying = true;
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
  $('playBtn').textContent = '■ Salir de Play';
  updateModeUI();
  playStartTime = performance.now();
  lastFrameTime = playStartTime;
  if(joystickEnabled)joystickElement.classList.add('visible');
  $('statusText').textContent = 'Ejecutando scripts de la escena';
  for(const node of objects.filter(o=>o.userData.kind==='sound'&&o.userData.sound?.assetId)){loadSoundForNode(node).then(async ok=>{if(ok&&isPlaying){const player=soundPlayers.get(node);player.audio.loop=!!node.userData.sound.loop;player.audio.volume=THREE.MathUtils.clamp(Number(node.userData.sound.volume??1),0,1);await soundAudioContext?.resume?.();return player.audio.play();}}).catch(error=>console.warn('Play audio failed',error));}
  for (const object of [...objects]) {
    if(object.userData.script?.trim()){try{await runObjectScript(object,false);}catch(error){console.error(error);setCodeOutput(`ERROR en ${object.name}\n${error.name||'Error'}: ${error.message||String(error)}${error.stack?`\n${String(error.stack).split('\n').slice(1,4).join('\n')}`:''}`,'error');toast(`Error en ${object.name}: ${String(error.message||error).slice(0,80)}`);}}
  }
}
function stopPlay() {
  if (!isPlaying) return;
  cancelHudDrag();
  isPlaying = false;
  runtimeCallbacks = [];
  pythonRuntimeCallbacks.length=0;hudClickCallbacks.clear();uiActionCallbacks.clear();
  if(window.Sk)for(const name of pythonBridgeNames)delete Sk.builtins[name];pythonBridgeNames.clear();
  disableJoystick();
  stopAllSounds();
  restorePlayState();
  if(is2D&&saved2DEnvironment){scene.background=new THREE.Color(0x202329);scene.environment=null;}
  $('workspace').classList.remove('game-mode');
  $('app').classList.remove('game-mode');
  $('gameOverlay').classList.remove('open');
  $('playBtn').classList.remove('is-playing');
  $('playBtn').textContent = '▶ Play';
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
  {
    const delta = Math.min(0.05, Math.max(0, (now - lastFrameTime) / 1000));
    const time = (now - playStartTime) / 1000;
    lastFrameTime = now;
    for(const {mixer} of animationMixers.values()) mixer.update(delta);
    for(const object of objects)if(object.userData.kind==='particles')updateParticleNode(object,delta);
    if(soundPlayers.size)updateSpatialAudio();
    if(isPlaying) for (const { target, callback } of runtimeCallbacks) {
      try { callback({ object: target, time, delta, THREE }); }
      catch (error) { console.error('onUpdate script error', error);setCodeOutput(`ERROR en actualización de ${target.name}\n${error.name||'Error'}: ${error.message||String(error)}`,'error'); }
    }
    if(isPlaying&&window.Sk)for(const {target,callback} of pythonRuntimeCallbacks){try{Sk.misceval.callsimArray(callback,[new Sk.builtin.float_(delta),new Sk.builtin.float_(time)]);}catch(error){console.error('Python on_update error',error);setCodeOutput(`ERROR Python · ${target.name}\n${error.toString()}`,'error');toast(`Python ${target.name}: ${String(error.message||error).slice(0,70)}`);}}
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
