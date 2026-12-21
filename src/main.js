import * as THREE from 'three';
import { buildWorld } from './world.js';
import { Bike } from './bike.js';
import { AIController } from './ai.js';
import { Input } from './input.js';
import { Sound } from './audio.js';
import { HUD, fmt } from './hud.js';
import { TRACK_WIDTH } from './data.js';

const LAPS = 3;

// ---------- 渲染基础 ----------
const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 1500);

const world = buildWorld(scene);
const track = world.track;
const { pts, tan, curv, N, length } = track;
const segLen = length / N;

const input = new Input();
input.bindTouch();
const sound = new Sound();
const hud = new HUD();

// ---------- 车手 ----------
const TEAMS = [
  { name: '你', color: 0x2e7bd6, css: '#4d9be8', maxSpeed: 47, accel: 16 },
  { name: '赤焰', color: 0xc42b2b, css: '#e85a4f', maxSpeed: 45, accel: 15 },
  { name: '疾风', color: 0x18a08c, css: '#3ecfae', maxSpeed: 45.5, accel: 15.5 },
  { name: '雷霆', color: 0xd6a018, css: '#f0c04a', maxSpeed: 44.5, accel: 15 },
];

let playerColor = Number(localStorage.getItem('jk-racer-color') ?? 0);
if (!(playerColor >= 0 && playerColor < TEAMS.length)) playerColor = 0;

let player, racers = [], ais = [];

function setupRacers() {
  racers.forEach(r => scene.remove(r.bike.mesh));
  player = null; racers = []; ais = [];

  const others = TEAMS.map((t, i) => ({ t, i })).filter(o => o.i !== playerColor);
  // 发车顺序：AI 占 P1-P3，玩家 P4（末位发车）
  const lineup = [
    { team: others[0].t, slot: 0, isAI: true },
    { team: others[1].t, slot: 1, isAI: true },
    { team: others[2].t, slot: 2, isAI: true },
    { team: TEAMS[playerColor], slot: 3, isAI: false },
  ];

  lineup.forEach(({ team, slot, isAI }) => {
    const bike = new Bike(team.color, {
      name: team.name, isAI,
      maxSpeed: team.maxSpeed, accel: team.accel,
    });
    bike.cssColor = team.css;
    const si = (N - Math.round(10 + slot * 7)) % N; // 网格位置（起点线后方）
    const p = pts[si], t = tan[si];
    const lat = (slot % 2 === 0 ? -1 : 1) * 2.1;
    const px = p.x + (-t.z) * lat, pz = p.z + t.x * lat;
    const heading = Math.atan2(t.x, t.z);
    bike.reset(px, pz, heading);
    scene.add(bike.mesh);
    racers.push({
      bike, team, isAI,
      sample: si,
      progress: -(10 + slot * 7),   // 起点线后方为负，跨线后从 0 起算
      lap: 0, lapStart: 0, lapTimes: [], bestLap: null,
      finished: false, finishTime: 0,
    });
    if (isAI) ais.push(new AIController(bike, track, { skill: 0.88 + slot * 0.06 }));
    else player = racers[racers.length - 1];
  });
  const tag = document.getElementById('team-tag');
  tag.textContent = TEAMS[playerColor].name;
  tag.style.color = TEAMS[playerColor].css;
}

// ---------- 摄像机 ----------
const CAMS = ['chase', 'far', 'top'];
let camMode = 0;
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
let shake = 0;

function updateCamera(dt) {
  const b = player.bike;
  const fx = Math.sin(b.heading), fz = Math.cos(b.heading);
  if (CAMS[camMode] === 'top') {
    camPos.set(b.x - fx * 4, 70, b.z - fz * 4);
    camLook.set(b.x, 0, b.z);
  } else {
    const d = CAMS[camMode] === 'chase' ? 8.2 : 12.5;
    const h = CAMS[camMode] === 'chase' ? 3.4 : 5.2;
    camPos.set(b.x - fx * d, h, b.z - fz * d);
    camLook.set(b.x + fx * 7, 1.2, b.z + fz * 7);
  }
  camera.position.lerp(camPos, Math.min(1, dt * 5.5));
  if (shake > 0) {
    camera.position.x += (Math.random() - 0.5) * shake;
    camera.position.y += (Math.random() - 0.5) * shake * 0.6;
    camera.position.z += (Math.random() - 0.5) * shake;
    shake = Math.max(0, shake - dt * 2.2);
  }
  camera.lookAt(camLook);
}

// ---------- 进度 / 圈数 ----------
function updateProgress(r, now) {
  const b = r.bike;
  let best = r.sample, bd = Infinity;
  for (let o = -30; o <= 60; o++) {
    const i = (r.sample + o + N) % N;
    const p = pts[i];
    const d = (p.x - b.x) ** 2 + (p.z - b.z) ** 2;
    if (d < bd) { bd = d; best = i; }
  }
  let delta = best - r.sample;
  if (delta > N / 2) delta -= N;
  if (delta < -N / 2) delta += N;
  r.sample = best;
  r.progress += delta;

  if (r.progress >= N * (r.lap + 1) && r.lap < LAPS) {
    const lt = now - r.lapStart;
    r.lapTimes.push(lt);
    if (r.bestLap == null || lt < r.bestLap) r.bestLap = lt;
    r.lap++;
    r.lapStart = now;
    if (r === player && r.lap < LAPS) {
      hud.message(`第 ${r.lap + 1} 圈  ${fmt(lt)}`, 1800);
      sound.beep(880, 0.12, 0.3);
    }
    if (r.lap >= LAPS && !r.finished) {
      r.finished = true;
      r.finishTime = now;
      if (r === player) finishRace();
    }
  }
}

function offRoadDist(x, z) {
  let best = 1e9, bi = 0;
  for (let i = 0; i < N; i += 6) {
    const p = pts[i];
    const d = (p.x - x) ** 2 + (p.z - z) ** 2;
    if (d < best) { best = d; bi = i; }
  }
  for (let o = -6; o <= 6; o++) {
    const i = (bi + o + N) % N;
    const p = pts[i];
    const d = (p.x - x) ** 2 + (p.z - z) ** 2;
    if (d < best) { best = d; bi = i; }
  }
  return Math.sqrt(best) - TRACK_WIDTH / 2;
}
world.offRoadDist = offRoadDist;

function standings() {
  return [...racers].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
}

// ---------- 比赛状态 ----------
let state = 'menu';   // menu | countdown | racing | finished | paused
let raceTime = 0, countdownT = 0, countLast = -1;
let wrongWayT = 0, goTimer = -1;

function startRace() {
  setupRacers();
  hud.hideResults();
  raceTime = 0;
  countdownT = 3.0;
  countLast = -1;
  goTimer = -1;
  wrongWayT = 0;
  state = 'countdown';
  hud.setLap(1, LAPS);
  hud.setLaptime(null);
  const best = localStorage.getItem('jk-racer-best');
  hud.setBest(best ? Number(best) : null);
}

function finishRace() {
  state = 'finished';
  sound.beep(660, 0.5, 0.4);
  const saved = localStorage.getItem('jk-racer-best');
  if (player.bestLap != null && (saved == null || player.bestLap < Number(saved))) {
    localStorage.setItem('jk-racer-best', String(player.bestLap));
    hud.setBest(player.bestLap);
    hud.message('★ 新纪录！', 2500);
  }
  const rows = standings().map(r => ({
    name: r.team.name + (r.isAI ? '' : ' ★'),
    color: r.team.css,
    you: r === player,
    time: r.finished ? fmt(r.finishTime) : '未完赛',
    bestLap: r.bestLap != null ? fmt(r.bestLap) : '--',
  }));
  hud.showResults(rows);
}

// ---------- 主循环 ----------
const clock = new THREE.Clock();

function loop() {
  requestAnimationFrame(loop);
  const dt = Math.min(clock.getDelta(), 0.05);

  const pausedOrMenu = state === 'paused' || state === 'menu';
  if (!pausedOrMenu) {
    if (state === 'countdown') {
      countdownT -= dt;
      const n = Math.ceil(countdownT);
      if (n !== countLast && n > 0) {
        countLast = n;
        hud.countdown(n);
        sound.beep(440, 0.18, 0.5);
      }
      if (countdownT <= 0) {
        state = 'racing';
        goTimer = 0.9;
        hud.countdown(0);
        sound.beep(880, 0.4, 0.5);
      }
    }
    const racing = state === 'racing';
    if (racing) {
      raceTime += dt;
      if (goTimer > 0) { goTimer -= dt; if (goTimer <= 0) hud.countdown(null); }
    }

    // 玩家
    const inp = input.sample();
    let pIn;
    if (racing && !player.finished) pIn = inp;
    else pIn = { throttle: 0, brake: 0, steer: 0, drift: false };
    const st = player.bike.step(dt, pIn, world, f => { shake = Math.max(shake, f * 0.55); });
    updateProgress(player, raceTime);

    // AI
    const playerProgM = Math.max(0, player.progress) * segLen;
    for (const r of racers) {
      if (!r.isAI) continue;
      const ai = ais.find(a => a.bike === r.bike);
      const aiIn = racing && !r.finished
        ? ai.update(dt, playerProgM)
        : { throttle: 0, brake: 0, steer: 0, drift: false };
      r.bike.step(dt, aiIn, world, null);
      updateProgress(r, raceTime);
    }

    // 逆行检测
    if (racing && !player.finished) {
      const fx = Math.sin(player.bike.heading), fz = Math.cos(player.bike.heading);
      const t = tan[player.sample];
      const dot = fx * t.x + fz * t.z;
      wrongWayT = (dot < -0.35 && player.bike.speed > 4) ? wrongWayT + dt : 0;
      hud.wrongWay(wrongWayT > 1.2);
    } else hud.wrongWay(false);

    // HUD
    hud.setSpeed(player.bike.speedKmh);
    hud.setTime(raceTime);
    hud.setLap(Math.min(player.lap + 1, LAPS), LAPS);
    hud.setLaptime(state === 'finished' ? player.lapTimes[player.lapTimes.length - 1] : raceTime - player.lapStart);
    const pos = standings().indexOf(player) + 1;
    hud.setPos(pos, racers.length);
    hud.drawMinimap(racers.map(r => r.bike), racers.indexOf(player));

    // 声音
    const sliding = Math.abs(st.vlat) > 3.2 || st.grass;
    if (state === 'racing' || state === 'countdown') sound.engine(player.bike.speed, pIn.throttle, sliding);
    else sound.idleOff();
  }

  updateCamera(dt);
  renderer.render(scene, camera);
}

// ---------- 布局 ----------
function resize() {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

// ---------- UI ----------
document.getElementById('btn-start').addEventListener('click', () => {
  sound.init();
  document.getElementById('menu').classList.remove('show');
  startRace();
});
document.getElementById('btn-restart').addEventListener('click', () => {
  hud.hideResults();
  startRace();
});
document.getElementById('btn-menu').addEventListener('click', () => {
  hud.hideResults();
  document.getElementById('menu').classList.add('show');
  state = 'menu';
});

function renderTeams() {
  const box = document.getElementById('team-picker');
  box.innerHTML = '';
  TEAMS.forEach((t, i) => {
    const b = document.createElement('button');
    b.className = 'team-btn' + (i === playerColor ? ' sel' : '');
    b.style.setProperty('--c', t.css);
    b.textContent = t.name;
    b.onclick = () => {
      playerColor = i;
      localStorage.setItem('jk-racer-color', String(i));
      renderTeams();
      setupRacers();
    };
    box.appendChild(b);
  });
}
renderTeams();

addEventListener('keydown', e => {
  if (e.code === 'KeyC') camMode = (camMode + 1) % CAMS.length;
  if (e.code === 'KeyM') sound.toggleMute();
  if (e.code === 'KeyR' && state === 'racing') {
    const i = player.sample;
    const p = pts[i], t = tan[i];
    player.bike.reset(p.x, p.z, Math.atan2(t.x, t.z));
  }
  if (e.code === 'Escape' || e.code === 'KeyP') {
    if (state === 'racing') { state = 'paused'; hud.message('已暂停 · 按 P 继续', 999999); }
    else if (state === 'paused') { state = 'racing'; hud.elMsg.classList.remove('show'); clock.getDelta(); }
  }
});

setupRacers();
updateCamera(10); // 首帧摄像机就位

// 调试/自动化测试：?autostart 直接开赛，&silent 跳过音频，&fast 关阴影（无头软渲染）
const debugParams = new URLSearchParams(location.search);
if (debugParams.has('fast')) renderer.shadowMap.enabled = false;
if (debugParams.has('autostart')) {
  if (!debugParams.has('silent')) sound.init();
  document.getElementById('menu').classList.remove('show');
  startRace();
  if (debugParams.has('skipcd')) countdownT = 0.05;
}

loop();
