// ==== Sunlit Earth Globe app using local earth.jpg ====
const deg2rad = d => d*Math.PI/180;
function julianDay(date){ return date.getTime()/86400000 + 2440587.5; }
function julianCenturies(jd){ return (jd - 2451545.0)/36525.0; }
function sunVectorECEF(date){
  const jd = julianDay(date); const T = julianCenturies(jd);
  let L0 = 280.46646 + T*(36000.76983 + 0.0003032*T); L0 = ((L0%360)+360)%360;
  const M = 357.52911 + T*(35999.05029 - 0.0001537*T);
  const omega = 125.04 - 1934.136*T;
  const C = (1.914602 - T*(0.004817 + 0.000014*T))*Math.sin(deg2rad(M))
          + (0.019993 - 0.000101*T)*Math.sin(deg2rad(2*M))
          + 0.000289*Math.sin(deg2rad(3*M));
  const trueLong = L0 + C;
  const lambda = trueLong - 0.00569 - 0.00478*Math.sin(deg2rad(omega));
  const U = T/100;
  let eps0 = 23 + (26 + (21.448 - U*(46.815 + U*(0.00059 - U*0.001813)))/60)/60;
  const eps = eps0 + 0.00256*Math.cos(deg2rad(omega));
  const lam = deg2rad(lambda), eR = deg2rad(eps);
  const alpha = Math.atan2(Math.cos(eR)*Math.sin(lam), Math.cos(lam));
  const delta = Math.asin(Math.sin(eR)*Math.sin(lam));
  const T0 = (jd - 2451545.0)/36525.0;
  const GMST = deg2rad((280.46061837 + 360.98564736629*(jd - 2451545) + 0.000387933*T0*T0 - (T0*T0*T0)/38710000)%360);
  let subLon = GMST - alpha; subLon = ((subLon + Math.PI)%(2*Math.PI)) - Math.PI;
  const subLat = delta;
  const x = Math.cos(subLat)*Math.cos(subLon);
  const y = Math.cos(subLat)*Math.sin(subLon);
  const z = Math.sin(subLat);
  const v = new THREE.Vector3(x,y,z); v.normalize(); return v;
}

// DOM
const container = document.getElementById('canvas');
const loading = document.getElementById('loading');
const banner = document.getElementById('banner');

// Scene
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b1020);
const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 1000);
const renderer = new THREE.WebGLRenderer({antialias:true});
container.appendChild(renderer.domElement);
const controls = new THREE.OrbitControls(camera, renderer.domElement);
controls.enableDamping = true; controls.enablePan = false; controls.autoRotate = true; controls.autoRotateSpeed = 0.4;
camera.position.set(0,0,3.2);
scene.add(new THREE.AmbientLight(0xffffff, 0.2));

// Stars
(function(){
  const starCount=2000; const geo=new THREE.BufferGeometry();
  const pos=new Float32Array(starCount*3);
  for(let i=0;i<starCount;i++){
    const r=50+Math.random()*50; const t=Math.acos(2*Math.random()-1); const p=2*Math.PI*Math.random();
    pos[i*3+0]=r*Math.sin(t)*Math.cos(p);
    pos[i*3+1]=r*Math.sin(t)*Math.sin(p);
    pos[i*3+2]=r*Math.cos(t);
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos,3));
  const pts=new THREE.Points(geo, new THREE.PointsMaterial({size:0.005}));
  scene.add(pts);
})();

// Shaded Earth
const vertexShader = `
  varying vec2 vUv; varying vec3 vNormal; 
  void main(){ vUv=uv; vNormal = normalMatrix * normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }
`;
const fragmentShader = `
  varying vec2 vUv; varying vec3 vNormal; uniform sampler2D uMap; uniform vec3 uSunDir; 
  void main(){
    vec3 N = normalize(vNormal);
    float day = clamp(dot(N, normalize(uSunDir)), 0.0, 1.0);
    vec4 tex = texture2D(uMap, vUv);
    float twilight = smoothstep(0.0, 0.2, day);
    vec3 color = tex.rgb * (0.2 + 0.8*day);
    color += 0.10 * tex.rgb * (1.0 - twilight);
    gl_FragColor = vec4(color, 1.0);
  }
`;
const uniforms = { uMap:{value:null}, uSunDir:{value:new THREE.Vector3(1,0,0)} };
const globeMat = new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms });
const globe = new THREE.Mesh(new THREE.SphereGeometry(1,128,128), globeMat);
scene.add(globe);

const atmosphere = new THREE.Mesh(new THREE.SphereGeometry(1.02,64,64), new THREE.MeshBasicMaterial({color:0x5ea9ff, transparent:true, opacity:0.08, side:THREE.BackSide}));
scene.add(atmosphere);

// Load local earth.jpg (bundled in repo)
new THREE.TextureLoader().load('./earth.jpg', tex=>{
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  uniforms.uMap.value = tex;
  loading.style.display='none';
  banner.style.display='block';
}, undefined, err=>{
  loading.textContent = 'Failed to load earth.jpg';
  console.error(err);
});

// Resize
function resize(){
  const rect = container.getBoundingClientRect();
  const w = Math.max(320, rect.width || window.innerWidth);
  const h = Math.max(240, (rect.height|| (window.innerHeight-64)));
  renderer.setSize(w,h,false); camera.aspect = w/h; camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize); resize();

// UI controls
const dateInput = document.getElementById('dateInput');
const timeInput = document.getElementById('timeInput');
const nowBtn = document.getElementById('nowBtn');
const autoChk = document.getElementById('autoChk');
const replaceBtn = document.getElementById('replaceBtn');

function pad(n){ return String(n).padStart(2,'0'); }
function setDateInputs(d){ dateInput.value = d.toISOString().slice(0,10); timeInput.value = `${pad(d.getHours())}:${pad(d.getMinutes())}`; }
function parseInputs(){ const ds=dateInput.value, ts=timeInput.value||'00:00'; if(!ds) return null; const [y,m,da]=ds.split('-').map(n=>+n); const [hh,mm]=ts.split(':').map(n=>+n); if([y,m,da,hh,mm].some(isNaN)) return null; return new Date(y,m-1,da,hh,mm,0); }
let activeDate = new Date(); setDateInputs(activeDate);

dateInput.addEventListener('change', ()=>{ const d=parseInputs(); if(d) activeDate=d; });
timeInput.addEventListener('change', ()=>{ const d=parseInputs(); if(d) activeDate=d; });
nowBtn.addEventListener('click', ()=>{ const d=new Date(); setDateInputs(d); activeDate=d; });
autoChk.addEventListener('change', ()=>{ controls.autoRotate = autoChk.checked; });

// Replace local earth.jpg with a user-provided image
replaceBtn.addEventListener('click', ()=>{
  const input=document.createElement('input'); input.type='file'; input.accept='image/*';
  input.onchange = ()=>{
    const f=input.files && input.files[0]; if(!f) return;
    const reader=new FileReader(); reader.onload=e=>{
      const dataUrl=e.target.result;
      new THREE.TextureLoader().load(dataUrl, tex=>{
        tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
        uniforms.uMap.value = tex;
        // Also offer to download it as earth.jpg so user can overwrite in repo (optional step)
        const a=document.createElement('a'); a.href=dataUrl; a.download='earth.jpg'; a.click();
        banner.textContent = 'Using your custom map. Replace earth.jpg in the repo to keep it.';
        banner.style.display='block';
      }, undefined, err=>{ alert('Could not load that image. Try a 2K equirectangular JPG/PNG.'); console.error(err); });
    };
    reader.readAsDataURL(f);
  };
  input.click();
});

// Animate
function animate(){
  uniforms.uSunDir.value.copy(sunVectorECEF(activeDate));
  controls.update();
  renderer.render(scene,camera);
  requestAnimationFrame(animate);
}
animate();

// Double‑click to reset view
renderer.domElement.addEventListener('dblclick', ()=> controls.reset());
