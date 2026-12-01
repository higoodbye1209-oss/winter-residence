'use strict';
const $ = selector => document.querySelector(selector);
const stage = $('#stage');
const scene = $('.scene');
const width = 1672, height = 941;
const lights = new Map([...document.querySelectorAll('[data-plate]')].map(el => [el.dataset.plate, true]));
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let pan = .23, overflow = 0, sceneWidth = 0, drag = null, didDrag = false;
const slider = $('#pan');
function positionStage() {
  stage.style.left = -pan * overflow + 'px';
  slider.value = Math.round(pan * 100);
}
function layout() {
  const s = Math.max(scene.clientWidth / width, scene.clientHeight / height);
  sceneWidth = width * s;
  overflow = Math.max(0, sceneWidth - scene.clientWidth);
  stage.style.width = sceneWidth + 'px';
  stage.style.height = height * s + 'px';
  // Favor the ceiling lights when a wide display crops the lower edge.
  stage.style.top = Math.min(0, Math.max(48 - height * s * .126, (scene.clientHeight - height * s) * .30)) + 'px';
  positionStage();
  const canPan = overflow > 12;
  $('.pan-strip').hidden = !canPan;
  scene.classList.toggle('pannable', canPan);
  $('#hint').textContent = canPan ? '左右拖动看全景 · 轻点开关灯光' : '轻点光标，开关灯光';
}
new ResizeObserver(layout).observe(scene);
layout();
slider.oninput = () => { pan = +slider.value / 100; positionStage(); };
scene.addEventListener('pointerdown', e => {
  if (overflow < 12 || e.button !== 0 || e.target.closest('button')) return;
  drag = {x:e.clientX, pan};
  didDrag = false;
  scene.setPointerCapture(e.pointerId);
});
scene.addEventListener('pointermove', e => {
  if (!drag) return;
  const dx = e.clientX - drag.x;
  if (Math.abs(dx) > 3) didDrag = true;
  if (didDrag) {
    scene.classList.add('dragging');
    pan = Math.max(0, Math.min(1, drag.pan - dx / overflow));
    positionStage();
  }
});
for (const event of ['pointerup','pointercancel','lostpointercapture']) {
  scene.addEventListener(event, () => { drag = null; scene.classList.remove('dragging'); });
}
function focusLight(key) {
  if (overflow < 12) return;
  const marker = $('.hotspot[data-light="' + key + '"]');
  const x = parseFloat(marker.style.getPropertyValue('--x')) / 100 * sceneWidth;
  if (x - pan * overflow < 30 || x - pan * overflow > scene.clientWidth - 30) {
    pan = Math.max(0, Math.min(1,(x - scene.clientWidth * .5) / overflow));
    positionStage();
  }
}
document.querySelectorAll('[data-light]').forEach(btn => {
  btn.addEventListener('click', () => {
    const key = btn.dataset.light, on = !lights.get(key);
    lights.set(key, on);
    document.querySelectorAll('[data-light="' + key + '"]').forEach(el => el.setAttribute('aria-pressed', on));
    $('[data-plate="' + key + '"]').classList.toggle('off', !on);
    if (btn.classList.contains('light-btn')) focusLight(key);
    $('#count').textContent = [...lights.values()].filter(Boolean).length + ' / 5 已点亮';
    $('#status').textContent = btn.getAttribute('aria-label') + (on ? '已点亮' : '已关闭');
    if (key === 'hearth' && audioCtx) fireGain.gain.setTargetAtTime(on ? .13 : 0, audioCtx.currentTime, .1);
    scheduleFrame();
  });
});
const ctx = $('#weather').getContext('2d');
const glass = new Path2D();
function pane(points) {
  glass.moveTo(...points[0]);
  points.slice(1).forEach(pt => glass.lineTo(...pt));
  glass.closePath();
}
// Trace the visible panes around the frames, trees, mantel and furnishings.
[
 [[38,0],[106,0],[106,84],[38,67]],[[38,91],[105,107],[105,323],[68,401],[38,497]],
 [[123,0],[191,17],[187,62],[158,100],[123,90]],[[124,110],[164,120],[126,220]],
 [[724,175],[788,197],[788,248],[723,234]],[[724,248],[787,263],[787,553],[760,555],[758,507],[722,505],[734,466],[734,436],[753,399],[754,365],[724,368]],
 [[802,202],[892,222],[892,271],[802,251]],[[803,266],[892,281],[892,514],[876,537],[870,519],[857,524],[855,542],[837,541],[837,553],[804,554]],
 [[906,227],[981,245],[981,282],[906,271]],[[908,282],[982,293],[982,523],[958,521],[945,505],[937,524],[910,522]],
 [[994,248],[1062,263],[1062,294],[994,281]],[[996,295],[1062,309],[1062,396],[1048,427],[1032,463],[1021,495],[1020,511],[996,513]],
 [[1076,267],[1109,275],[1098,295],[1077,294]],[[1076,308],[1095,314],[1076,361]],
 [[1246,346],[1270,349],[1270,370],[1246,369]],[[1246,375],[1269,376],[1269,453],[1248,468]],
 [[1275,351],[1300,355],[1300,373],[1275,370]],[[1275,377],[1300,380],[1300,454],[1276,462]],
 [[1306,356],[1331,358],[1331,375],[1306,373]],[[1306,381],[1330,384],[1330,449],[1306,453]],
 [[1395,355],[1435,351],[1435,395],[1395,406]]
].forEach(pane);
const flakes = Array.from({length:470}, () => {
  const depth = Math.random();
  return {x:Math.random()*width,y:Math.random()*height,r:.8+depth*2.3,speed:14+depth*47,phase:Math.random()*6.283,alpha:.28+depth*.56};
});
let snow = 1, frame = 0, last = 0, time = 0;
function draw(now) {
  frame = 0;
  if (document.hidden || !ctx) return;
  const moving = !reduced.matches;
  const dt = last && moving ? Math.min((now-last)/1000,.07) : 0;
  if (moving && now-last < 32) { scheduleFrame(); return; }
  last = now;
  time += dt;
  ctx.clearRect(0,0,width,height);
  if (snow) {
    ctx.save();
    ctx.clip(glass);
    const count = snow === 2 ? flakes.length : 208;
    for (let i=0; i<count; i++) {
      const f = flakes[i];
      f.x = (f.x + dt*(11+8*Math.sin(time*.35+f.phase)) + width)%width;
      f.y = (f.y + dt*f.speed*(snow===2?1.3:1))%height;
      ctx.beginPath();
      ctx.fillStyle = 'rgba(255,253,247,' + f.alpha + ')';
      ctx.ellipse(f.x,f.y,f.r*.82,f.r*1.17,-.22,0,Math.PI*2);
      ctx.fill();
    }
    ctx.restore();
  }
  if (moving && lights.get('hearth')) {
    const glow=ctx.createRadialGradient(541,545,0,541,545,61);
    glow.addColorStop(0,'rgba(255,207,99,'+(.065+.045*Math.sin(time*7)+.02*Math.sin(time*17))+')');
    glow.addColorStop(1,'rgba(255,168,52,0)');
    ctx.fillStyle=glow;ctx.fillRect(480,484,122,122);
  }
  if (moving && (snow || lights.get('hearth'))) scheduleFrame();
}
function scheduleFrame() { if (!frame && !document.hidden) frame = requestAnimationFrame(draw); }
document.querySelectorAll('[data-snow]').forEach(btn => {
  btn.onclick = () => {
    snow = Number(btn.dataset.snow);
    document.querySelectorAll('[data-snow]').forEach(el => el.setAttribute('aria-pressed',Number(el.dataset.snow)===snow));
    $('#status').textContent = '窗外已切换为' + btn.textContent;
    scheduleFrame();
  };
});
reduced.addEventListener('change',scheduleFrame);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {cancelAnimationFrame(frame);frame=0;}
  else { last=0; scheduleFrame(); }
  if (audioCtx && audioEnabled) {
    (document.hidden ? audioCtx.suspend() : audioCtx.resume()).catch(()=>{});
  }
});
scheduleFrame();

let audioCtx, master, fireGain, audioEnabled = false, audioBusy = false;
function buildAmbience() {
  const Audio = window.AudioContext || window.webkitAudioContext;
  audioCtx = new Audio();
  const seconds=9, samples=Math.ceil(audioCtx.sampleRate*seconds);
  master = audioCtx.createGain(); master.gain.value = 0; master.connect(audioCtx.destination);
  const wind=audioCtx.createBuffer(1,samples,audioCtx.sampleRate);
  const coals=audioCtx.createBuffer(1,samples,audioCtx.sampleRate);
  const w=wind.getChannelData(0), c=coals.getChannelData(0);
  let smooth=0, crackle=0;
  for (let i=0;i<samples;i++) {
    const n=Math.random()*2-1;
    smooth=(smooth+.023*n)/1.023;
    w[i]=smooth*(.95+.22*Math.sin(i/samples*4*Math.PI));
    if(Math.random()<.00022) crackle=.2+Math.random()*.55;
    crackle*=.994;
    c[i]=n*crackle;
  }
  const air=audioCtx.createBufferSource(); air.buffer=wind; air.loop=true; air.connect(master); air.start();
  const fire=audioCtx.createBufferSource(); fire.buffer=coals; fire.loop=true;
  fireGain=audioCtx.createGain(); fireGain.gain.value=lights.get('hearth')?.13:0;
  fire.connect(fireGain); fireGain.connect(master); fire.start();
}
$('#audio').onclick = async () => {
  if (audioBusy) return;
  audioBusy=true;
  try {
    if (!audioCtx) buildAmbience();
    const next=!audioEnabled;
    if(next) await audioCtx.resume();
    master.gain.setTargetAtTime(next?.56:0,audioCtx.currentTime,.09);
    audioEnabled=next;
    $('#audio').setAttribute('aria-pressed',next);
    $('#audio use').setAttribute('href',next?'#i-sound':'#i-mute');
    $('#status').textContent=next?'环境声已开启':'环境声已静音';
  } catch { $('#status').textContent='此浏览器暂时无法播放环境声'; }
  finally { audioBusy=false; }
};
function exitImmersion() {
  if(!document.body.classList.contains('immersive')) return;
  document.body.classList.remove('immersive');
  if(document.fullscreenElement) document.exitFullscreen().catch(()=>{});
  layout(); $('#immerse').focus();
}
$('#immerse').onclick = async () => {
  document.body.classList.add('immersive');
  layout(); $('#leave').focus();
  try { if(document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen(); }
  catch { /* The edge-to-edge page also works without native fullscreen. */ }
};
$('#leave').onclick=exitImmersion;
document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement) exitImmersion();});
document.addEventListener('keydown',e=>{if(e.key==='Escape')exitImmersion();});

