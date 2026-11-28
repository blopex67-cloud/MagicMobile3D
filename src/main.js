import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import './style.css';

const $=id=>document.getElementById(id), viewport=$('viewport');
const scene=new THREE.Scene(); scene.background=new THREE.Color(0x171b24);
const camera=new THREE.PerspectiveCamera(55,1,.1,500); camera.position.set(5,4,7);
const renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.75)); renderer.setSize(viewport.clientWidth,viewport.clientHeight); renderer.outputColorSpace=THREE.SRGBColorSpace; viewport.appendChild(renderer.domElement); $('loading').remove();
const controls=new OrbitControls(camera,renderer.domElement); controls.enableDamping=true; controls.target.set(0,.6,0); controls.maxPolarAngle=Math.PI*.49;
scene.add(new THREE.HemisphereLight(0xcbd8ff,0x34303a,2)); const key=new THREE.DirectionalLight(0xffffff,2.4); key.position.set(4,8,5); scene.add(key);
const grid=new THREE.GridHelper(30,30,0x555d70,0x303643); scene.add(grid);
const objects=[]; let selected=null, serial=0;
function addObject(kind='box',name){let g,m;if(kind==='sphere'){g=new THREE.SphereGeometry(.65,24,16);m=new THREE.MeshStandardMaterial({color:0x7d83ff,roughness:.55})}else if(kind==='plane'){g=new THREE.BoxGeometry(2,.12,2);m=new THREE.MeshStandardMaterial({color:0x85909e,roughness:.8})}else if(kind==='light'){const light=new THREE.PointLight(0xffe1a8,18,12);light.position.set(0,2.5,0);const marker=new THREE.Mesh(new THREE.SphereGeometry(.14,12,8),new THREE.MeshBasicMaterial({color:0xffdc86}));light.add(marker);scene.add(light);light.name=name||`Luz ${++serial}`;objects.push(light);choose(light);refreshList();return light}else{g=new THREE.BoxGeometry(1.2,1.2,1.2);m=new THREE.MeshStandardMaterial({color:0x7d83ff,roughness:.55,metalness:.05})}const o=new THREE.Mesh(g,m);o.name=name||`${kind==='sphere'?'Esfera':kind==='plane'?'Plano':'Cubo'} ${++serial}`;o.position.y=kind==='plane'?-.06:.6;o.castShadow=true;o.userData.kind=kind;scene.add(o);objects.push(o);choose(o);refreshList();return o}
addObject('box','Cubo 1');
function choose(o){selected=o;refreshList();if(!o)return;$('selectedName').textContent=o.name||'Modelo';$('posX').value=o.position.x.toFixed(2);$('posY').value=o.position.y.toFixed(2);$('posZ').value=o.position.z.toFixed(2)}
function refreshList(){const list=$('objectList');list.replaceChildren();for(const o of objects){const b=document.createElement('button');b.className='object-row'+(selected===o?' selected':'');b.textContent=(o.isLight?'☼ ':'▧ ')+(o.name||'Modelo');b.onclick=()=>{choose(o);$('inspector').classList.add('open')};list.append(b)}}
function toast(s){const t=$('toast');t.textContent=s;t.classList.add('show');clearTimeout(toast.timer);toast.timer=setTimeout(()=>t.classList.remove('show'),1900)}
$('[data-add="box"]').onclick=()=>addObject('box');$('[data-add="sphere"]').onclick=()=>addObject('sphere');$('[data-add="plane"]').onclick=()=>addObject('plane');$('lightsBtn').onclick=()=>addObject('light');
$('objectsBtn').onclick=$('menuBtn').onclick=()=>{$('drawer').classList.toggle('open');$('inspector').classList.remove('open')};$('closeDrawer').onclick=()=>$('drawer').classList.remove('open');$('closeInspector').onclick=()=>$('inspector').classList.remove('open');
for(const [id,axis] of [['posX','x'],['posY','y'],['posZ','z']])$(id).onchange=e=>{if(selected){selected.position[axis]=Number(e.target.value)||0;controls.update()}};
$('deleteBtn').onclick=()=>{if(!selected)return;scene.remove(selected);objects.splice(objects.indexOf(selected),1);selected=null;$('inspector').classList.remove('open');refreshList();toast('Objeto eliminado')};
$('importBtn').onclick=()=>$('fileInput').click();$('fileInput').onchange=async e=>{const f=e.target.files[0];if(!f)return;try{const url=URL.createObjectURL(f);new GLTFLoader().load(url,r=>{const o=r.scene;o.name=f.name.replace(/\.(glb|gltf)$/i,'');o.position.set(0,0,0);scene.add(o);objects.push(o);choose(o);refreshList();$('drawer').classList.remove('open');URL.revokeObjectURL(url);toast('Modelo importado')},undefined,err=>{console.error(err);toast('No se pudo abrir el modelo')})}catch(err){console.error(err);toast('Error al importar')}e.target.value=''};
const raycaster=new THREE.Raycaster(), pointer=new THREE.Vector2();renderer.domElement.addEventListener('dblclick',e=>{const r=renderer.domElement.getBoundingClientRect();pointer.set((e.clientX-r.left)/r.width*2-1,-((e.clientY-r.top)/r.height)*2+1);raycaster.setFromCamera(pointer,camera);const hits=raycaster.intersectObjects(objects.filter(o=>o.isMesh||o.isGroup),true);if(hits.length){let o=hits[0].object;while(o.parent!==scene&&o.parent)o=o.parent;if(objects.includes(o)){choose(o);$('inspector').classList.add('open')}}});
function sceneData(){return {version:1,objects:objects.filter(o=>!o.isLight).map(o=>({name:o.name,kind:o.userData.kind||'box',position:o.position.toArray(),rotation:o.rotation.toArray(),scale:o.scale.toArray(),color:o.material?.color?.getHex?.()??0x7d83ff}))}}
$('saveBtn').onclick=()=>{try{localStorage.setItem('magicmobile3d-scene',JSON.stringify(sceneData()));toast('Escena guardada en este teléfono')}catch{toast('No se pudo guardar')}};
function loadSaved(){try{const data=JSON.parse(localStorage.getItem('magicmobile3d-scene'));if(!data?.objects)return false;for(const o of [...objects])scene.remove(o);objects.length=0;for(const d of data.objects){const o=addObject(d.kind,d.name);o.position.fromArray(d.position);o.rotation.fromArray(d.rotation);o.scale.fromArray(d.scale);if(o.material?.color)o.material.color.setHex(d.color)}choose(objects[0]||null);return true}catch{return false}}
// Mantén guardado explícito; escena de inicio ligera.
function resize(){const w=viewport.clientWidth,h=viewport.clientHeight;camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h)}new ResizeObserver(resize).observe(viewport);
function animate(){requestAnimationFrame(animate);controls.update();renderer.render(scene,camera)}animate();refreshList();
