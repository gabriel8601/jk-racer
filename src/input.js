// 键盘 + 触屏统一输入
export class Input {
  constructor() {
    this.keys = {};
    this.touch = { left: false, right: false, gas: false, brake: false, drift: false };
    this.state = { throttle: 0, brake: 0, steer: 0, drift: false };

    addEventListener('keydown', e => {
      this.keys[e.code] = true;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    });
    addEventListener('keyup', e => { this.keys[e.code] = false; });
  }

  bindTouch() {
    const bind = (id, prop) => {
      const el = document.getElementById(id);
      if (!el) return;
      const on = e => { e.preventDefault(); this.touch[prop] = true; el.classList.add('active'); };
      const off = e => { this.touch[prop] = false; el.classList.remove('active'); };
      el.addEventListener('pointerdown', on);
      el.addEventListener('pointerup', off);
      el.addEventListener('pointerleave', off);
      el.addEventListener('pointercancel', off);
    };
    bind('t-left', 'left'); bind('t-right', 'right');
    bind('t-gas', 'gas'); bind('t-brake', 'brake'); bind('t-drift', 'drift');
  }

  sample() {
    const k = this.keys, t = this.touch;
    const gas = k.KeyW || k.ArrowUp || t.gas;
    const bk = k.KeyS || k.ArrowDown || t.brake;
    const lf = k.KeyA || k.ArrowLeft || t.left;
    const rt = k.KeyD || k.ArrowRight || t.right;
    this.state.throttle = gas ? 1 : 0;
    this.state.brake = bk ? 1 : 0;
    this.state.steer = (lf ? -1 : 0) + (rt ? 1 : 0);
    this.state.drift = !!(k.Space || t.drift);
    return this.state;
  }
}
