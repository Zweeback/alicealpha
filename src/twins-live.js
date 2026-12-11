import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {VRMLoaderPlugin,VRMUtils} from '@pixiv/three-vrm';
import {RealtimeChannel} from './core/realtime.js';
const $=id=>document.getElementById(id),stage=$('stage'),log=$('log');
const append=s=>{log.textContent=(log.textContent+'\n'+s).slice(-6000);log.scrollTop=log.scrollHeight;};
const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(36,1,.05,30);
const renderer=new THREE.WebGLRenderer({alpha:true,antialias:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.setClearColor(0,0);stage.prepend(renderer.domElement);
scene.add(new THREE.HemisphereLight(0xe4eaff,0x44405e,2));
const key=new THREE.DirectionalLight(0xffffff,2.1);key.position.set(1,3,4);scene.add(key);
for(const [x,c] of [[-2,0x4bd5ff],[2,0xf06fff]]){const light=new THREE.DirectionalLight(c,1.3);light.position.set(x,1,-1);scene.add(light);}
const loader=new GLTFLoader();loader.register(p=>new VRMLoaderPlugin(p));
const avatars={sami:{x:-.55,url:'./avatars/alice-fbx-source.vrm',energy:0,version:0},elisa:{x:.55,url:'./avatars/alice-designsheet-candidate.vrm',energy:0,version:0}};
async function load(role,url){const a=avatars[role],v=++a.version;try{
 const gltf=await loader.loadAsync(url),vrm=gltf.userData.vrm;if(!vrm)throw Error('Kein VRM-Humanoid erkannt');
 if(v!==a.version){VRMUtils.deepDispose(vrm.scene);return;}
 VRMUtils.rotateVRM0(vrm);const head=vrm.humanoid?.getNormalizedBoneNode('head');if(!head)throw Error('Kopfknochen fehlt');
 const group=new THREE.Group();group.add(vrm.scene);group.updateMatrixWorld(true);
 const hp=head.getWorldPosition(new THREE.Vector3()),box=new THREE.Box3().setFromObject(vrm.scene);const height=Math.max(.1,hp.y-box.min.y);group.scale.setScalar(1.34/height);group.position.set(a.x,-hp.y*group.scale.y+.35,0);
 if(a.group){scene.remove(a.group);VRMUtils.deepDispose(a.vrm.scene);}a.group=group;a.vrm=vrm;scene.add(group);append(role.toUpperCase()+': VRM geladen');
 }catch(e){if(v===a.version)append(role.toUpperCase()+': '+e.message);}}
for(const [role,a] of Object.entries(avatars)){load(role,a.url);$(role+'File').addEventListener('change',async e=>{const f=e.target.files?.[0];if(!f)return;const url=URL.createObjectURL(f);try{await load(role,url);}finally{URL.revokeObjectURL(url);}});}
function resize(){const w=stage.clientWidth,h=stage.clientHeight;renderer.setSize(w,h,false);camera.aspect=w/h;camera.position.set(0,.15,Math.max(2.2,2.5/Math.max(.7,camera.aspect)));camera.lookAt(0,.12,0);camera.updateProjectionMatrix();}new ResizeObserver(resize).observe(stage);resize();
const clock=new THREE.Clock();renderer.setAnimationLoop(()=>{const dt=Math.min(.05,clock.getDelta()),t=clock.elapsedTime;for(const [i,a] of Object.values(avatars).entries()){if(!a.vrm)continue;const h=a.vrm.humanoid.getNormalizedBoneNode('head');h.rotation.y=Math.sin(t*.65+i)*.065;h.rotation.x=Math.sin(t*.9+i)*.025;const chest=a.vrm.humanoid.getNormalizedBoneNode('chest');if(chest)chest.rotation.x=Math.sin(t*1.3+i)*.015;const expr=a.vrm.expressionManager;const blink=Math.max(0,1-Math.abs(((t+i*1.4)%4.5)-.12)/.12);expr?.setValue('blink',blink);expr?.setValue('aa',Math.min(1,a.energy*1.4));a.energy*=Math.pow(.1,dt);a.vrm.update(dt);}renderer.render(scene,camera);});
let active=null,channel=null,busy=false;
const controls=()=>{for(const r of ['sami','elisa']){$(r).disabled=busy;$(r).classList.toggle('active',active===r);}$('stop').disabled=busy;};
function stop(){const old=channel;channel=null;active=null;old?.disconnect();for(const a of Object.values(avatars))a.energy=0;$('status').textContent='Getrennt';controls();}
async function connect(role){if(busy)return;if(active===role&&channel?.connected)return;stop();busy=true;active=role;controls();let current;current=new RealtimeChannel({endpoint:'/api/realtime/session?role='+role,onState:s=>{if(channel===current)$('status').textContent=role.toUpperCase()+' · '+s;},onSpeechEnergy:e=>{if(channel===current)avatars[role].energy=e;},onTranscript:(t,done)=>{if(channel===current&&done)append(role.toUpperCase()+': '+t);},onUserTranscript:(t,done)=>{if(channel===current&&done)append('DU: '+t);},onError:e=>append('WebRTC: '+e.message),onTool:async()=>({ok:false,error:'Tools disabled in twin mode'})});channel=current;
try{await current.connect();}catch(e){append('Verbindung fehlgeschlagen: '+e.message);stop();}finally{busy=false;controls();}}
for(const r of ['sami','elisa'])$(r).onclick=()=>connect(r);$('stop').onclick=stop;$('interrupt').onclick=()=>channel?.interrupt();$('chat').onsubmit=e=>{e.preventDefault();const m=$('message');if(channel?.sendText(m.value)){append('DU: '+m.value);m.value='';}else append('Zuerst eine Figur verbinden.');};window.addEventListener('pagehide',()=>{channel?.disconnect();renderer.setAnimationLoop(null);});controls();