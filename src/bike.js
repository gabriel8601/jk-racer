import * as THREE from 'three';

// ---------- 摩托车程序化建模 ----------
export function buildBikeMesh(color) {
  const g = new THREE.Group();          // 世界定位 + 朝向
  const lean = new THREE.Group();       // 过弯侧倾
  g.add(lean);
  const mat = (c, r = 0.6) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: 0.25 });
  const bodyMat = mat(color, 0.35);
  const darkMat = mat(0x23262a, 0.8);
  const chromeMat = mat(0xb8bcc2, 0.25);
  const tireMat = mat(0x151719, 0.95);

  function wheel() {
    const w = new THREE.Group();
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.14, 18), tireMat);
    tire.rotation.z = Math.PI / 2;
    tire.castShadow = true;
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.15, 12), chromeMat);
    rim.rotation.z = Math.PI / 2;
    w.add(tire, rim);
    return w;
  }
  const fw = wheel(), bw = wheel();
  fw.position.set(0, 0.34, 0.72);
  bw.position.set(0, 0.34, -0.68);
  lean.add(fw, bw);
  g.userData.frontWheel = fw;
  g.userData.wheels = [fw, bw];

  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.3, 1.15), bodyMat);
  frame.position.set(0, 0.62, -0.02);
  const tank = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.22, 0.5), bodyMat);
  tank.position.set(0, 0.82, 0.12);
  tank.rotation.x = 0.12;
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.12, 0.55), darkMat);
  seat.position.set(0, 0.8, -0.42);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.16, 0.3), bodyMat);
  tail.position.set(0, 0.9, -0.72);
  tail.rotation.x = -0.25;
  const engine = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 0.45), darkMat);
  engine.position.set(0, 0.45, -0.05);
  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.7, 8), chromeMat);
  exhaust.rotation.x = Math.PI / 2 - 0.08;
  exhaust.position.set(0.16, 0.38, -0.45);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0xfff2b0, emissive: 0xffe28a, emissiveIntensity: 1.4 }));
  lamp.position.set(0, 0.78, 0.62);

  // 前叉 + 车把
  const fork = new THREE.Group();
  for (const s of [-1, 1]) {
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.62, 6), chromeMat);
    tube.position.set(s * 0.09, 0.28, 0);
    tube.rotation.x = 0.42;
    fork.add(tube);
  }
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.56, 6), darkMat);
  bar.rotation.z = Math.PI / 2;
  bar.position.y = 0.6;
  fork.add(bar);
  fork.position.set(0, 0, 0.72);
  lean.add(fork);
  g.userData.fork = fork;

  lean.add(frame, tank, seat, tail, engine, exhaust, lamp);

  // ---------- 车手 ----------
  const rider = new THREE.Group();
  const suitMat = mat(color, 0.7);
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.5, 0.24), suitMat);
  torso.position.set(0, 1.12, -0.28);
  torso.rotation.x = 0.55;
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 10),
    new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.3 }));
  helmet.position.set(0, 1.42, -0.1);
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.08, 0.06), darkMat);
  visor.position.set(0, 1.42, 0.03);
  const hips = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.18, 0.26), darkMat);
  hips.position.set(0, 0.92, -0.4);
  rider.add(torso, helmet, visor, hips);
  for (const s of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.42, 0.09), suitMat);
    arm.position.set(s * 0.2, 1.12, -0.05);
    arm.rotation.x = 1.0; arm.rotation.z = s * -0.12;
    const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.34, 0.13), darkMat);
    thigh.position.set(s * 0.2, 0.82, -0.34);
    const shin = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.3, 0.11), darkMat);
    shin.position.set(s * 0.22, 0.56, -0.18);
    shin.rotation.x = -0.7;
    rider.add(arm, thigh, shin);
  }
  lean.add(rider);

  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return g;
}

// ---------- 街机物理 ----------
export class Bike {
  constructor(color, opts = {}) {
    this.mesh = buildBikeMesh(color);
    this.isAI = !!opts.isAI;
    this.name = opts.name || '车手';
    this.maxSpeed = opts.maxSpeed || 46;   // m/s
    this.accel = opts.accel || 15;
    this.grip = opts.grip || 5.2;

    this.x = 0; this.z = 0;
    this.heading = 0;                      // 世界系 yaw（绕 y 轴）
    this.vx = 0; this.vz = 0;
    this.steerVis = 0; this.leanVis = 0; this.wheelSpin = 0;
    this.finished = false; this.finishTime = 0;
    this.reset(0, 0, 0);
  }

  reset(x, z, heading) {
    this.x = x; this.z = z;
    this.heading = heading;
    this.vx = 0; this.vz = 0;
    this.steerVis = 0; this.leanVis = 0;
  }

  get speed() { return Math.hypot(this.vx, this.vz); }
  get speedKmh() { return this.speed * 3.6; }

  step(dt, input, world, onHit) {
    const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    let vf = this.vx * fx + this.vz * fz;
    let vlx = this.vx - fx * vf, vlz = this.vz - fz * vf;
    let vlat = Math.hypot(vlx, vlz) * Math.sign(vlx * (-fz) + vlz * fx || 1);

    // 动力 / 制动 / 阻力
    const throttle = input.throttle, brake = input.brake;
    if (throttle > 0) vf += this.accel * throttle * dt * (vf < 0 ? 2 : 1);
    if (brake > 0) {
      if (vf > 0.5) vf -= 30 * brake * dt;
      else vf -= 8 * brake * dt; // 倒车
    }
    if (throttle === 0 && brake === 0) vf -= Math.sign(vf) * 3.5 * dt;
    vf -= vf * 0.22 * dt; // 空气阻力
    vf = Math.max(vf, -9);
    if (vf > this.maxSpeed) vf = this.maxSpeed;

    // 转向（速度越高越钝）
    const spd = this.speed;
    const steerAuth = spd > 0.5 ? 1 / (1 + Math.pow(spd / 16, 1.35)) : 0;
    const yawRate = input.steer * 2.6 * steerAuth * Math.min(1, spd / 4) * Math.sign(vf >= 0 ? 1 : -1);
    this.heading += yawRate * dt;

    // 侧向抓地（漂移：空格 / 草地降低抓地）
    const offRoad = world && world.offRoadDist ? world.offRoadDist(this.x, this.z) : 0;
    const grass = offRoad > 0;
    let grip = this.grip * (grass ? 0.42 : 1);
    if (input.drift) grip *= 0.3;
    vlat *= Math.max(0, 1 - grip * dt);
    if (grass && vf > 17) vf -= 26 * dt;

    const nfx = Math.sin(this.heading), nfz = Math.cos(this.heading);
    this.vx = nfx * vf + (-nfz) * vlat;
    this.vz = nfz * vf + (nfx) * vlat;

    this.x += this.vx * dt;
    this.z += this.vz * dt;

    // 碰撞
    if (world && world.colliders) {
      for (const c of world.colliders) {
        if (c.type === 'box') {
          const dx = this.x - c.x, dz = this.z - c.z;
          const ox = c.hw + 0.9 - Math.abs(dx), oz = c.hd + 0.9 - Math.abs(dz);
          if (ox > 0 && oz > 0) {
            if (ox < oz) this.x += Math.sign(dx || 1) * ox;
            else this.z += Math.sign(dz || 1) * oz;
            this.vx *= -0.25; this.vz *= -0.25;
            if (onHit) onHit(Math.min(1, spd / 30));
          }
        } else {
          const dx = this.x - c.x, dz = this.z - c.z;
          const d = Math.hypot(dx, dz), min = c.r + 0.9;
          if (d < min && d > 0.001) {
            this.x += dx / d * (min - d);
            this.z += dz / d * (min - d);
            this.vx *= 0.55; this.vz *= 0.55;
            if (onHit) onHit(Math.min(1, spd / 40) * 0.6);
          }
        }
      }
    }

    // 视觉：前轮转向 / 车身侧倾 / 轮转
    this.steerVis += (input.steer * 0.42 - this.steerVis) * Math.min(1, dt * 10);
    const targetLean = THREE.MathUtils.clamp(-yawRate * spd * 0.028, -0.55, 0.55);
    this.leanVis += (targetLean - this.leanVis) * Math.min(1, dt * 6);
    this.wheelSpin += vf * dt / 0.34;

    this.mesh.position.set(this.x, 0, this.z);
    this.mesh.rotation.y = this.heading;
    this.mesh.userData.frontWheel.rotation.y = this.steerVis;
    for (const w of this.mesh.userData.wheels) w.rotation.x = this.wheelSpin;
    const lg = this.mesh.children[0];
    if (lg) lg.rotation.z = this.leanVis;

    return { vf, vlat, yawRate, grass, offRoad };
  }
}
