import * as THREE from 'https://unpkg.com/three@0.153.0/build/three.module.js';

let scene, camera, renderer, points, geometry;
// slightly reduced particle count for smoother performance on low-end devices
const count = 9000;
let mouseX = 0, mouseY = 0;

init();

function init(){
  let canvas = document.getElementById('bg');
  if (!canvas){
    // create fallback canvas if missing
    canvas = document.createElement('canvas');
    canvas.id = 'bg';
    document.body.prepend(canvas);
  }
  renderer = new THREE.WebGLRenderer({ canvas, antialias:true, alpha:true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);

  scene = new THREE.Scene();
  // add subtle fog for depth
  scene.fog = new THREE.FogExp2(0x071032, 0.0018);

  camera = new THREE.PerspectiveCamera(60, window.innerWidth/window.innerHeight, 0.1, 1000);
  camera.position.z = 90;

  geometry = new THREE.BufferGeometry();
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  for(let i=0;i<count;i++){
    const i3 = i*3;
    const r = 30 + Math.random()*120;
    const theta = Math.acos(2*Math.random()-1);
    const phi = 2*Math.PI*Math.random();
    positions[i3] = r * Math.sin(theta) * Math.cos(phi);
    positions[i3+1] = r * Math.sin(theta) * Math.sin(phi);
    positions[i3+2] = r * Math.cos(theta);
    // color based on radius for a cooler gradient
    const t = (r - 30) / 120; // 0..1
    // lerp from cyan -> light purple
    colors[i3]   = 0.1 * (1 - t) + 0.4 * t; // r
    colors[i3+1] = 0.2 * (1 - t) + 0.5 * t; // g
    colors[i3+2] = 0.8 * (1 - t) + 0.85 * t; // b
  }
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  // store original base positions so we don't accumulate transforms
  geometry.userData = { basePositions: new Float32Array(positions) };

  const material = new THREE.PointsMaterial({ size: 1.1, vertexColors: true, opacity:0.35, transparent:true, sizeAttenuation: true });
  points = new THREE.Points(geometry, material);
  scene.add(points);

  window.addEventListener('resize', onWindowResize);
  document.addEventListener('pointermove', onPointerMove);
  animate();
}

function onWindowResize(){
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}

function onPointerMove(e){
  mouseX = (e.clientX - window.innerWidth/2) / window.innerWidth;
  mouseY = (e.clientY - window.innerHeight/2) / window.innerHeight;
}

function animate(t){
  requestAnimationFrame(animate);
  const time = t * 0.0005;
  // gentle rotation + mouse parallax
  points.rotation.y += 0.001 + mouseX * 0.02;
  points.rotation.x += 0.0006 + mouseY * 0.02;

  // subtle pulsation: move points slightly along their normals
  const pos = geometry.attributes.position.array;
  const base = geometry.userData.basePositions;
  for(let i=0;i<pos.length;i+=3){
    const bx = base[i], by = base[i+1], bz = base[i+2];
    const r = Math.sqrt(bx*bx + by*by + bz*bz);
    const f = 1 + 0.006 * Math.sin(time*6 + r*0.04);
    pos[i]   = bx * f;
    pos[i+1] = by * f;
    pos[i+2] = bz * f;
  }
  geometry.attributes.position.needsUpdate = true;

  renderer.render(scene, camera);
}

// small fallback if WebGL helper is available; guard to avoid throwing
try{
  if (THREE && THREE.WEBGL && THREE.WEBGL.isWebGLAvailable && !THREE.WEBGL.isWebGLAvailable()){
    document.body.classList.add('no-webgl');
  }
}catch(e){
  // ignore - missing helper shouldn't break the app
}

/* ----------------------
   Background audio (Web Audio API)
   - creates a warm drone + noise texture
   - starts on first user interaction or when toggle pressed
   - volume controlled by slider
   ---------------------- */

let audioState = {
  ctx: null,
  master: null,
  noise: null,
  osc: null,
  lfo: null,
  playing: false
};

function createAudio(){
  if (audioState.ctx) return;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  const ctx = new AudioCtx();
  const master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);

  // oscillator (warm sine) with slight detune
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.value = 110;
  const oscGain = ctx.createGain();
  oscGain.gain.value = 0.25;
  osc.connect(oscGain);

  // gentle LFO to modulate oscillator amplitude
  const lfo = ctx.createOscillator();
  lfo.type = 'sine';
  lfo.frequency.value = 0.08; // slow
  const lfoGain = ctx.createGain();
  lfoGain.gain.value = 0.18;
  lfo.connect(lfoGain);
  lfoGain.connect(oscGain.gain);

  // noise buffer for texture
  const bufSize = ctx.sampleRate * 2.0;
  const buffer = ctx.createBuffer(1, bufSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufSize; i++) data[i] = (Math.random() * 2 - 1) * 0.35;
  const noise = ctx.createBufferSource();
  noise.buffer = buffer;
  noise.loop = true;
  const noiseFilter = ctx.createBiquadFilter();
  noiseFilter.type = 'lowpass';
  noiseFilter.frequency.value = 1200;
  const noiseGain = ctx.createGain();
  noiseGain.gain.value = 0.06;
  noise.connect(noiseFilter);
  noiseFilter.connect(noiseGain);

  // mix to master
  oscGain.connect(master);
  noiseGain.connect(master);

  audioState = { ctx, master, noise, osc, lfo, playing: false };
  audioState.oscGain = oscGain;
  audioState.noiseGain = noiseGain;
  audioState.lfoGain = lfoGain;
}

function startAudio(){
  if (!audioState.ctx) createAudio();
  const { ctx, osc, lfo, noise } = audioState;
  if (audioState.playing) return;
  // some browsers require resume
  if (ctx.state === 'suspended') ctx.resume();

  // start sources if not started
  try{
    // oscillator and LFO are created but not started yet
    osc.start?.();
  }catch(e){}
  try{ lfo.start?.(); }catch(e){}
  try{
    noise.start?.(0);
  }catch(e){}
  audioState.playing = true;
  updateToggleButton(true);
}

function stopAudio(){
  if (!audioState.ctx) return;
  const { ctx } = audioState;
  if (ctx.state === 'running') ctx.suspend();
  audioState.playing = false;
  updateToggleButton(false);
}

function updateToggleButton(on){
  const btn = document.getElementById('audio-toggle');
  if (!btn) return;
  btn.setAttribute('aria-pressed', on ? 'true' : 'false');
  btn.textContent = on ? '🔊' : '🔈';
}

// wire UI
const vol = document.getElementById('volume-slider');
const toggle = document.getElementById('audio-toggle');
if (vol) vol.addEventListener('input', (e)=>{
  if (!audioState.master) createAudio();
  const v = parseFloat(e.target.value);
  audioState.master.gain.value = v;
});
if (toggle) toggle.addEventListener('click', (e)=>{
  if (!audioState.ctx) createAudio();
  if (!audioState.playing) startAudio(); else stopAudio();
});

// Start audio on first user gesture if user didn't toggle explicitly
function resumeOnInteraction(){
  if (!audioState.ctx) createAudio();
  startAudio();
}
document.addEventListener('pointerdown', resumeOnInteraction, { once: true });

