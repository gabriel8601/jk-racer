import { WORLD, RACE_TRACK, FENCE } from './data.js';

// DOM HUD：速度表 / 圈数 / 排位 / 计时 / 小地图 / 倒计时 / 结算
export class HUD {
  constructor() {
    this.elSpeed = document.getElementById('hud-speed');
    this.elUnit = document.getElementById('hud-unit');
    this.elLap = document.getElementById('hud-lap');
    this.elPos = document.getElementById('hud-pos');
    this.elTime = document.getElementById('hud-time');
    this.elBest = document.getElementById('hud-best');
    this.elLaptime = document.getElementById('hud-laptime');
    this.elCount = document.getElementById('countdown');
    this.elMsg = document.getElementById('center-msg');
    this.canvas = document.getElementById('minimap');
    this.ctx2d = this.canvas.getContext('2d');
    this.elResults = document.getElementById('results');
    this.elResultRows = document.getElementById('result-rows');
    this.elWrong = document.getElementById('wrong-way');

    // 小地图坐标换算
    const pad = 14;
    const cw = this.canvas.width, ch = this.canvas.height;
    this.mm = {
      s: Math.min((cw - pad * 2) / WORLD.W, (ch - pad * 2) / WORLD.H),
      ox: cw / 2, oy: ch / 2,
    };
    // 预计算轨迹/围栏像素路径
    this.trackPx = RACE_TRACK;
    this.fencePx = FENCE;
  }

  toPx(x, y) {
    const { s, ox, oy } = this.mm;
    return [ox + x * s, oy + y * s];
  }

  drawMinimap(bikes, playerIdx) {
    const g = this.ctx2d;
    const cw = this.canvas.width, ch = this.canvas.height;
    g.clearRect(0, 0, cw, ch);
    g.fillStyle = 'rgba(10,14,20,0.72)';
    g.strokeStyle = 'rgba(255,255,255,0.25)';
    g.lineWidth = 1;
    g.beginPath();
    g.roundRect(0.5, 0.5, cw - 1, ch - 1, 10);
    g.fill(); g.stroke();

    // 围栏
    g.strokeStyle = 'rgba(140,200,140,0.5)';
    g.beginPath();
    this.fencePx.forEach(([x, y], i) => {
      const [px, py] = this.toPx(x, y);
      i ? g.lineTo(px, py) : g.moveTo(px, py);
    });
    g.closePath();
    g.stroke();

    // 赛道
    g.strokeStyle = 'rgba(255,255,255,0.85)';
    g.lineWidth = 3.5;
    g.lineJoin = 'round';
    g.beginPath();
    this.trackPx.forEach(([x, y], i) => {
      const [px, py] = this.toPx(x, y);
      i ? g.lineTo(px, py) : g.moveTo(px, py);
    });
    g.closePath();
    g.stroke();

    // 起点线
    const [sx, sy] = this.toPx(RACE_TRACK[0][0], RACE_TRACK[0][1]);
    g.fillStyle = '#ffd75e';
    g.fillRect(sx - 2.5, sy - 2.5, 5, 5);

    // 车辆
    bikes.forEach((b, i) => {
      const [px, py] = this.toPx(b.x, -b.z);
      g.beginPath();
      g.arc(px, py, i === playerIdx ? 4.2 : 3, 0, Math.PI * 2);
      g.fillStyle = b.cssColor;
      g.fill();
      if (i === playerIdx) {
        g.strokeStyle = '#fff';
        g.lineWidth = 1.5;
        g.stroke();
      }
    });
  }

  setSpeed(kmh) { this.elSpeed.textContent = Math.max(0, Math.round(kmh)); }
  setLap(lap, total) { this.elLap.textContent = `${lap}/${total}`; }
  setPos(pos, total) {
    this.elPos.textContent = pos;
    this.elPos.className = 'val big ' + (pos === 1 ? 'gold' : pos === 2 ? 'silver' : pos === 3 ? 'bronze' : '');
  }
  setTime(t) { this.elTime.textContent = fmt(t); }
  setLaptime(t) { this.elLaptime.textContent = t == null ? '--:--.--' : fmt(t); }
  setBest(t) { this.elBest.textContent = t == null ? '--:--.--' : fmt(t); }

  countdown(n) {
    if (n == null) { this.elCount.classList.remove('show'); return; }
    this.elCount.textContent = n > 0 ? n : 'GO!';
    this.elCount.classList.toggle('go', n <= 0);
    this.elCount.classList.add('show');
    // 触发重绘动画
    this.elCount.style.animation = 'none';
    void this.elCount.offsetWidth;
    this.elCount.style.animation = 'pop 0.9s ease-out';
  }

  message(text, ms = 1500) {
    this.elMsg.textContent = text;
    this.elMsg.classList.add('show');
    clearTimeout(this._msgTimer);
    this._msgTimer = setTimeout(() => this.elMsg.classList.remove('show'), ms);
  }

  wrongWay(show) { this.elWrong.style.display = show ? 'block' : 'none'; }

  showResults(rows) {
    this.elResultRows.innerHTML = rows.map((r, i) => `
      <tr class="${r.you ? 'you' : ''}">
        <td>${i + 1}</td>
        <td style="color:${r.color}">${r.name}</td>
        <td>${r.time}</td>
        <td>${r.bestLap}</td>
      </tr>`).join('');
    this.elResults.classList.add('show');
  }
  hideResults() { this.elResults.classList.remove('show'); }
}

export function fmt(t) {
  if (t == null) return '--:--.--';
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  const cs = Math.floor((t * 100) % 100);
  return `${m}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}
