import * as THREE from 'three';

// AI 沿赛道中心线行驶：前瞻取目标点，按前方曲率调速，带轻微橡皮筋
export class AIController {
  constructor(bike, track, opts = {}) {
    this.bike = bike;
    this.track = track;
    this.idx = 0;
    this.skill = opts.skill ?? 1.0;       // 0.85 ~ 1.05
    this.input = { throttle: 0, brake: 0, steer: 0, drift: false };
    this._v = new THREE.Vector3();
  }

  nearestIdx() {
    const { pts, N } = this.track;
    let best = this.idx, bd = Infinity;
    for (let o = -20; o <= 40; o++) {
      const i = (this.idx + o + N) % N;
      const p = pts[i];
      const d = (p.x - this.bike.x) ** 2 + (p.z - this.bike.z) ** 2;
      if (d < bd) { bd = d; best = i; }
    }
    // 距离过大时全局搜索（复位/抄近路后）
    if (bd > 90 * 90) {
      for (let i = 0; i < N; i += 4) {
        const p = pts[i];
        const d = (p.x - this.bike.x) ** 2 + (p.z - this.bike.z) ** 2;
        if (d < bd) { bd = d; best = i; }
      }
    }
    this.idx = best;
    return best;
  }

  update(dt, playerProgressM) {
    const b = this.bike, { pts, tan, curv, N, length } = this.track;
    const i = this.nearestIdx();
    const spd = b.speed;

    // 前瞻目标点
    const look = 8 + spd * 0.55;
    const li = (i + Math.round(look / (length / N))) % N;
    const tp = pts[li];
    const dx = tp.x - b.x, dz = tp.z - b.z;

    // 期望航向 vs 当前航向
    const target = Math.atan2(dx, dz);
    let diff = target - b.heading;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.input.steer = THREE.MathUtils.clamp(diff * 2.2, -1, 1);

    // 前方最大曲率 → 目标速度
    let maxCurv = 0;
    for (let o = 6; o < 60; o++) {
      const c = curv[(i + o) % N];
      if (c > maxCurv) maxCurv = c;
    }
    let vTarget = Math.min(b.maxSpeed * this.skill, Math.sqrt(11 / Math.max(maxCurv, 0.0015)));
    vTarget = Math.min(vTarget, 42);

    // 橡皮筋：以玩家沿赛道距离为参照
    if (playerProgressM != null) {
      const myProg = i * (length / N);
      let gap = playerProgressM - myProg;
      while (gap > length / 2) gap -= length;
      while (gap < -length / 2) gap += length;
      if (gap > 50) vTarget *= 1.10;
      else if (gap < -80) vTarget *= 0.90;
    }

    if (spd < vTarget - 1) { this.input.throttle = 1; this.input.brake = 0; }
    else if (spd > vTarget + 2.5) { this.input.throttle = 0; this.input.brake = 0.75; }
    else { this.input.throttle = 0.45; this.input.brake = 0; }

    // 急弯 + 超速时漂移
    this.input.drift = maxCurv > 0.045 && spd > vTarget * 1.05;
    return this.input;
  }
}
