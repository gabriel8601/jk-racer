import * as THREE from 'three';
import { CAMPUS_IMG, MAP_W, MAP_H } from './texture.js';
import {
  WORLD, FENCE, BUILDINGS, TRACK_FIELD, COURT, RACE_TRACK,
  TRACK_WIDTH, GATE, TREE_ZONES,
} from './data.js';

export function makeRng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function windowTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#9aa4ac'; g.fillRect(0, 0, 64, 64);
  const rng = makeRng(7);
  for (let j = 0; j < 6; j++) for (let i = 0; i < 4; i++) {
    const lit = rng() > 0.45;
    g.fillStyle = lit ? '#ffe9a8' : '#3d4a55';
    g.fillRect(6 + i * 15, 6 + j * 10, 9, 6);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// 采样闭合 CatmullRom 曲线，返回 {pts, tan, curv, length}
export function buildTrackSamples() {
  const pts3 = RACE_TRACK.map(([x, y]) => new THREE.Vector3(x, 0, -y));
  const curve = new THREE.CatmullRomCurve3(pts3, true, 'catmullrom', 0.5);
  const N = 600;
  const pts = [], tan = [], curv = [];
  for (let i = 0; i < N; i++) {
    pts.push(curve.getPointAt(i / N));
    tan.push(curve.getTangentAt(i / N).normalize());
  }
  let length = 0;
  for (let i = 0; i < N; i++) length += pts[i].distanceTo(pts[(i + 1) % N]);
  for (let i = 0; i < N; i++) {
    const a = tan[(i - 8 + N) % N], b = tan[(i + 8) % N];
    const ang = Math.acos(THREE.MathUtils.clamp(a.dot(b), -1, 1));
    curv.push(ang / (16 * length / N));
  }
  return { pts, tan, curv, length, N };
}

export function buildWorld(scene) {
  // ---- 天空与光 ----
  scene.background = new THREE.Color(0xbfd9ee);
  scene.fog = new THREE.Fog(0xc8dcec, 380, 900);
  const hemi = new THREE.HemisphereLight(0xdff0ff, 0x8a9a6a, 0.9);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff3dd, 1.6);
  sun.position.set(-160, 220, 120);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -320, right: 320, top: 320, bottom: -320, far: 700 });
  sun.shadow.bias = -0.0004;
  scene.add(sun);

  // ---- 卫星影像地面 ----
  const loader = new THREE.TextureLoader();
  const groundTex = loader.load(CAMPUS_IMG);
  groundTex.colorSpace = THREE.SRGBColorSpace;
  groundTex.anisotropy = 8;
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(WORLD.W, WORLD.H),
    new THREE.MeshLambertMaterial({ map: groundTex })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // ---- 赛道 ribbon ----
  const ts = buildTrackSamples();
  const half = TRACK_WIDTH / 2;
  const vpos = [], uv = [], idx = [];
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i <= ts.N; i++) {
    const k = i % ts.N;
    const p = ts.pts[k], t = ts.tan[k];
    const side = new THREE.Vector3().crossVectors(t, up).normalize().multiplyScalar(half);
    const l = p.clone().add(side), r = p.clone().sub(side);
    vpos.push(l.x, 0.06, l.z, r.x, 0.06, r.z);
    uv.push(0, i * 0.35, 1, i * 0.35);
    if (i < ts.N) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const tg = new THREE.BufferGeometry();
  tg.setAttribute('position', new THREE.Float32BufferAttribute(vpos, 3));
  tg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  tg.setIndex(idx);
  tg.computeVertexNormals();

  // 沥青纹理（程序化）
  const rc = document.createElement('canvas');
  rc.width = 128; rc.height = 128;
  const rg = rc.getContext('2d');
  rg.fillStyle = '#3c3f43'; rg.fillRect(0, 0, 128, 128);
  const rr = makeRng(42);
  for (let i = 0; i < 900; i++) {
    rg.fillStyle = `rgba(${120 + rr() * 60 | 0},${120 + rr() * 60 | 0},${125 + rr() * 60 | 0},0.12)`;
    rg.fillRect(rr() * 128, rr() * 128, 2, 2);
  }
  rg.fillStyle = '#e8e4d8';
  rg.fillRect(0, 2, 128, 3); rg.fillRect(0, 123, 128, 3); // 边线
  const roadTex = new THREE.CanvasTexture(rc);
  roadTex.wrapS = roadTex.wrapT = THREE.RepeatWrapping;
  roadTex.colorSpace = THREE.SRGBColorSpace;

  const road = new THREE.Mesh(tg, new THREE.MeshLambertMaterial({ map: roadTex }));
  road.receiveShadow = true;
  scene.add(road);

  // 起终点格纹
  const fc = document.createElement('canvas');
  fc.width = 128; fc.height = 32;
  const fg = fc.getContext('2d');
  for (let i = 0; i < 16; i++) for (let j = 0; j < 4; j++) {
    fg.fillStyle = (i + j) % 2 ? '#222' : '#eee';
    fg.fillRect(i * 8, j * 8, 8, 8);
  }
  const finTex = new THREE.CanvasTexture(fc);
  finTex.colorSpace = THREE.SRGBColorSpace;
  const fin = new THREE.Mesh(
    new THREE.PlaneGeometry(TRACK_WIDTH, 3),
    new THREE.MeshBasicMaterial({ map: finTex })
  );
  const p0 = ts.pts[0], t0 = ts.tan[0];
  fin.position.set(p0.x, 0.08, p0.z);
  fin.rotation.x = -Math.PI / 2;
  fin.rotation.z = Math.atan2(-t0.z, t0.x);
  scene.add(fin);

  // ---- 运动场（跑道 + 球场）----
  // ShapeGeometry 旋转 x=-90° 后：shapeY → 世界 -z，因此直接用 (x, y_m)
  const fieldShape = new THREE.Shape(TRACK_FIELD.map(([x, y]) => new THREE.Vector2(x, y)));
  const courtShape = new THREE.Path(COURT.map(([x, y]) => new THREE.Vector2(x, y)));
  fieldShape.holes.push(courtShape);
  const fieldMesh = new THREE.Mesh(
    new THREE.ShapeGeometry(fieldShape),
    new THREE.MeshLambertMaterial({ color: 0xb05a4a })
  );
  fieldMesh.rotation.x = -Math.PI / 2;
  fieldMesh.position.y = 0.04;
  scene.add(fieldMesh);
  const courtShape2 = new THREE.Shape(COURT.map(([x, y]) => new THREE.Vector2(x, y)));
  const courtMesh = new THREE.Mesh(
    new THREE.ShapeGeometry(courtShape2),
    new THREE.MeshLambertMaterial({ color: 0x3f7d46 })
  );
  courtMesh.rotation.x = -Math.PI / 2;
  courtMesh.position.y = 0.05;
  scene.add(courtMesh);
  // 足球场白线
  const lineMat = new THREE.LineBasicMaterial({ color: 0xffffff });
  const fpts = COURT.map(([x, y]) => new THREE.Vector3(x, 0.07, -y));
  fpts.push(fpts[0].clone());
  scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(fpts), lineMat));
  // 中圈
  const circle = new THREE.Mesh(
    new THREE.RingGeometry(6.5, 7.2, 32),
    new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide })
  );
  circle.rotation.x = -Math.PI / 2;
  circle.position.set(-27.5, 0.07, 135);
  scene.add(circle);

  // ---- 建筑 ----
  const winTex = windowTexture();
  const colliders = [];
  for (const b of BUILDINGS) {
    const g = new THREE.Group();
    const mat = new THREE.MeshLambertMaterial({ color: b.c });
    const body = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), mat);
    body.position.y = b.h / 2;
    body.castShadow = body.receiveShadow = true;
    g.add(body);
    const wmat = new THREE.MeshBasicMaterial({ map: winTex, transparent: true, opacity: 0.85 });
    const wm = wmat.clone();
    wm.map = winTex.clone();
    wm.map.needsUpdate = true;
    wm.map.repeat.set(Math.max(1, Math.round(b.w / 12)), Math.max(1, Math.round(b.h / 9)));
    const winPlane = new THREE.Mesh(new THREE.PlaneGeometry(b.w * 0.96, b.h * 0.9), wm);
    winPlane.position.set(0, b.h / 2, b.d / 2 + 0.06);
    g.add(winPlane);
    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(b.w * 0.6, 1.2, b.d * 0.5),
      new THREE.MeshLambertMaterial({ color: 0x8d8d88 })
    );
    roof.position.y = b.h + 0.6;
    g.add(roof);
    g.position.set(b.x, 0, -b.y);
    scene.add(g);
    colliders.push({ type: 'box', x: b.x, z: -b.y, hw: b.w / 2, hd: b.d / 2 });
  }

  // ---- 围栏（留校门缺口）----
  const fenceMat = new THREE.MeshLambertMaterial({ color: 0x2f6e3e });
  const postMat = new THREE.MeshLambertMaterial({ color: 0x4a5560 });
  const wallSegs = [];
  for (let i = 0; i < FENCE.length; i++) {
    const [x1, y1] = FENCE[i];
    const [x2, y2] = FENCE[(i + 1) % FENCE.length];
    // 校门缺口：(-49.2,39.4)→(-48.7,48.6)
    if (Math.abs(x1 + 49.2) < 0.3 && Math.abs(y1 - 39.4) < 0.3) continue;
    const dx = x2 - x1, dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    const seg = new THREE.Mesh(new THREE.BoxGeometry(len, 1.4, 0.3), fenceMat);
    seg.position.set((x1 + x2) / 2, 0.7, -(y1 + y2) / 2);
    seg.rotation.y = Math.atan2(dy, dx);
    seg.castShadow = true;
    scene.add(seg);
    const n = Math.max(2, Math.round(len / 8));
    for (let j = 0; j <= n; j++) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.25, 1.7, 0.25), postMat);
      post.position.set(x1 + dx * j / n, 0.85, -(y1 + dy * j / n));
      scene.add(post);
    }
    wallSegs.push({ x1, z1: -y1, x2, z2: -y2 });
  }

  // ---- 校门牌坊 ----
  const gate = new THREE.Group();
  const pillarMat = new THREE.MeshLambertMaterial({ color: 0xcfd6dc });
  for (const s of [-1, 1]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.1, 6.5, 1.1), pillarMat);
    pillar.position.set(s * GATE.w / 2, 3.25, 0);
    pillar.castShadow = true;
    gate.add(pillar);
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(GATE.w + 2.2, 1.3, 1.6),
    new THREE.MeshLambertMaterial({ color: 0x9e2b25 }));
  beam.position.y = 6.9;
  beam.castShadow = true;
  gate.add(beam);
  const cc = document.createElement('canvas');
  cc.width = 256; cc.height = 40;
  const cg = cc.getContext('2d');
  cg.fillStyle = '#9e2b25'; cg.fillRect(0, 0, 256, 40);
  cg.fillStyle = '#ffe9a8'; cg.font = 'bold 26px sans-serif';
  cg.textAlign = 'center'; cg.textBaseline = 'middle';
  cg.fillText('江西科技学院附属中学', 128, 21);
  const signTex = new THREE.CanvasTexture(cc);
  signTex.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(GATE.w, 1.15),
    new THREE.MeshBasicMaterial({ map: signTex }));
  sign.position.set(0, 6.9, 0.85);
  gate.add(sign);
  const sign2 = sign.clone();
  sign2.rotation.y = Math.PI;
  sign2.position.z = -0.85;
  gate.add(sign2);
  gate.position.set(GATE.x, 0, -GATE.y);
  scene.add(gate);
  // 门柱碰撞
  for (const s of [-1, 1]) {
    colliders.push({ type: 'box', x: GATE.x + s * GATE.w / 2, z: -GATE.y, hw: 0.7, hd: 0.7 });
  }

  // ---- 树木（避开赛道与建筑）----
  const treeGeoT = new THREE.ConeGeometry(2.2, 5.5, 7);
  const treeGeoC = new THREE.CylinderGeometry(0.32, 0.42, 2.4, 6);
  const leafMat = new THREE.MeshLambertMaterial({ color: 0x3e7c34 });
  const leafMat2 = new THREE.MeshLambertMaterial({ color: 0x568e3c });
  const trunkMat = new THREE.MeshLambertMaterial({ color: 0x6b4a2f });
  const rng = makeRng(2024);
  const trees = [];
  function tooClose(x, z) {
    for (const p of ts.pts) {
      const dx = p.x - x, dz = p.z - z;
      if (dx * dx + dz * dz < 64) return true;
    }
    for (const b of BUILDINGS) {
      if (Math.abs(x - b.x) < b.w / 2 + 3 && Math.abs(z + b.y) < b.d / 2 + 3) return true;
    }
    return false;
  }
  for (const [cx, cy, rx, ry, cnt] of TREE_ZONES) {
    for (let i = 0; i < cnt; i++) {
      const x = cx + (rng() * 2 - 1) * rx;
      const y = cy + (rng() * 2 - 1) * ry;
      const z = -y;
      if (tooClose(x, z)) continue;
      const s = 0.8 + rng() * 0.7;
      const t = new THREE.Group();
      const trunk = new THREE.Mesh(treeGeoC, trunkMat);
      trunk.position.y = 1.2;
      const leaf = new THREE.Mesh(treeGeoT, rng() > 0.5 ? leafMat : leafMat2);
      leaf.position.y = 4.4;
      trunk.castShadow = leaf.castShadow = true;
      t.add(trunk, leaf);
      t.scale.setScalar(s);
      t.position.set(x, 0, z);
      scene.add(t);
      trees.push({ x, z, r: 1.1 * s });
    }
  }
  const treeColliders = trees.map(t => ({ type: 'circle', x: t.x, z: t.z, r: t.r }));

  return { track: ts, colliders: [...colliders, ...treeColliders], wallSegs };
}
