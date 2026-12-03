// ---- viewer.js ----
self.__ACC['viewer.js'] = (function () {
'use strict';
// Copied unchanged from apps/flatbed/src/viewer.js; shared until packages/ exists (README: Layout).
// viewer.js — small self-contained WebGL viewer (no external libraries).
// Z-up world, orbit/pan/zoom, perspective/ortho, flat-shaded meshes with per-vertex colour,
// translucent ghosts, feature-edge lines, points, X section plane, CSS labels, CPU picking.

const VS = `attribute vec3 aP; attribute vec3 aN; attribute vec3 aC;
uniform mat4 uMVP; uniform vec3 uOff; uniform mat4 uM;
varying vec3 vN; varying vec3 vC; varying vec3 vW;
void main(){ vec4 w = uM * vec4(aP,1.0); w.xyz += uOff; vW = w.xyz; vN = mat3(uM) * aN; vC = aC; gl_Position = uMVP * w; }`;
const FS = `precision mediump float;
varying vec3 vN; varying vec3 vC; varying vec3 vW;
uniform float uAlpha; uniform float uClip; uniform float uUseClip; uniform vec3 uTint; uniform float uTintAmt; uniform float uLit;
void main(){
  if (uUseClip > 0.5 && vW.x > uClip) discard;
  vec3 n = normalize(vN);
  float l = 1.0;
  if (uLit > 0.5) {
    float d1 = max(dot(n, normalize(vec3(0.45, 0.35, 0.82))), 0.0);
    float d2 = max(dot(n, normalize(vec3(-0.6, -0.5, 0.25))), 0.0);
    float d3 = abs(n.z) * 0.08;
    l = 0.36 + 0.62 * d1 + 0.22 * d2 + d3;
  }
  vec3 c = mix(vC, uTint, uTintAmt) * l;
  gl_FragColor = vec4(c, uAlpha);
}`;
const LVS = `attribute vec3 aP; uniform mat4 uMVP; uniform vec3 uOff; uniform mat4 uM; uniform float uPS; varying vec3 vW;
void main(){ vec4 w = uM * vec4(aP,1.0); w.xyz += uOff; vW = w.xyz; gl_Position = uMVP * w; gl_PointSize = uPS; }`;
const LFS = `precision mediump float; uniform vec4 uCol; uniform float uClip; uniform float uUseClip; varying vec3 vW;
void main(){ if (uUseClip > 0.5 && vW.x > uClip) discard; gl_FragColor = uCol; }`;

const I4 = () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
function mul4(a, b) { const o = new Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; }
function persp(fovy, asp, n, f) { const t = 1 / Math.tan(fovy / 2); return [t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, (2 * f * n) / (n - f), 0]; }
function ortho(w, h, n, f) { return [2 / w, 0, 0, 0, 0, 2 / h, 0, 0, 0, 0, -2 / (f - n), 0, 0, 0, -(f + n) / (f - n), 1]; }
function lookAt(e, t, u) {
  let zx = e[0] - t[0], zy = e[1] - t[1], zz = e[2] - t[2]; let l = Math.hypot(zx, zy, zz); zx /= l; zy /= l; zz /= l;
  let xx = u[1] * zz - u[2] * zy, xy = u[2] * zx - u[0] * zz, xz = u[0] * zy - u[1] * zx; l = Math.hypot(xx, xy, xz) || 1; xx /= l; xy /= l; xz /= l;
  const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
  return [xx, yx, zx, 0, xy, yy, zy, 0, xz, yz, zz, 0, -(xx * e[0] + xy * e[1] + xz * e[2]), -(yx * e[0] + yy * e[1] + yz * e[2]), -(zx * e[0] + zy * e[1] + zz * e[2]), 1];
}
const hex = (h) => { const n = parseInt(h.replace('#', ''), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };

const VIEWS = { iso: [148, 26], side: [-90, 0.01], top: [-90, 89.9], rear: [180, 6], front: [0, 6] }; // side/top: +X (forward) to the right, like the Drawing tab

class Viewer {
  constructor(canvas, labelEl) {
    this.canvas = canvas; this.labelEl = labelEl;
    const gl = canvas.getContext('webgl', { antialias: true, alpha: false, preserveDrawingBuffer: true });
    if (!gl) throw new Error('WebGL is not available in this browser.');
    this.gl = gl;
    this.prog = this._prog(VS, FS); this.lprog = this._prog(LVS, LFS);
    this.objs = new Map(); this.labels = [];
    this.cam = { yaw: VIEWS.iso[0], pitch: VIEWS.iso[1], dist: 650, target: [-230, 0, 70], ortho: false };
    this.clip = null; this.dirty = true; this.bg = [0.047, 0.07, 0.086];
    this._bindInput();
    const loop = () => { if (this.dirty) { this.dirty = false; this._draw(); } requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
    new ResizeObserver(() => { this.dirty = true; }).observe(canvas);
  }
  _prog(vs, fs) {
    const gl = this.gl; const p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh)); gl.attachShader(p, sh); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const loc = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const u = gl.getActiveUniform(p, i); loc[u.name] = gl.getUniformLocation(p, u.name); }
    for (const a of ['aP', 'aN', 'aC']) loc[a] = gl.getAttribLocation(p, a);
    return { p, loc };
  }
  // ---------- objects ----------
  // mesh: {pos, idx}; opts: {color, alpha, colors (Float32Array per vertex rgb), lit, group, pickable, mesh for picking}
  setMesh(id, mesh, o = {}) {
    this.remove(id);
    const gl = this.gl, n = mesh.idx.length;
    const P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 3);
    const base = hex(o.color || '#8899aa'); const pos = mesh.pos;
    for (let t = 0; t < n; t += 3) {
      const a = mesh.idx[t] * 3, b = mesh.idx[t + 1] * 3, c = mesh.idx[t + 2] * 3;
      const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      const vs = [a, b, c];
      for (let k = 0; k < 3; k++) {
        const q = (t + k) * 3, v = vs[k];
        P[q] = pos[v]; P[q + 1] = pos[v + 1]; P[q + 2] = pos[v + 2]; N[q] = nx; N[q + 1] = ny; N[q + 2] = nz;
        if (o.colors) { const vi = v / 3; C[q] = o.colors[vi * 3]; C[q + 1] = o.colors[vi * 3 + 1]; C[q + 2] = o.colors[vi * 3 + 2]; } else { C[q] = base[0]; C[q + 1] = base[1]; C[q + 2] = base[2]; }
      }
    }
    const buf = (arr) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, arr, gl.STATIC_DRAW); return b; };
    this.objs.set(id, { kind: 'mesh', id, bP: buf(P), bN: buf(N), bC: buf(C), count: n, alpha: o.alpha ?? 1, lit: o.lit !== false, group: o.group || id, visible: true, off: [0, 0, 0], M: o.M || I4(), pick: o.pickable ? mesh : null, tint: null, order: o.order ?? (o.alpha < 1 ? 10 : 0), depthWrite: o.depthWrite ?? (o.alpha ?? 1) >= 1 });
    this.dirty = true;
  }
  setLines(id, pts, o = {}) { this._prim(id, pts, 'lines', o); }
  setPoints(id, pts, o = {}) { this._prim(id, pts, 'points', o); }
  _prim(id, pts, kind, o) {
    this.remove(id);
    if (!pts || !pts.length) return;
    const gl = this.gl; const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, pts instanceof Float32Array ? pts : new Float32Array(pts), gl.STATIC_DRAW);
    const c = hex(o.color || '#ffffff');
    this.objs.set(id, { kind, id, bP: b, count: pts.length / 3, col: [...c, o.alpha ?? 1], size: o.size || 4, group: o.group || id, visible: true, off: [0, 0, 0], M: o.M || I4(), order: o.order ?? 20, depthTest: o.depthTest !== false });
    this.dirty = true;
  }
  remove(id) { const o = this.objs.get(id); if (!o) return; const gl = this.gl; for (const k of ['bP', 'bN', 'bC']) if (o[k]) gl.deleteBuffer(o[k]); this.objs.delete(id); this.dirty = true; }
  removePrefix(pre) { for (const id of [...this.objs.keys()]) if (id.startsWith(pre)) this.remove(id); }
  setGroupVisible(group, v) { for (const o of this.objs.values()) if (o.group === group) o.visible = v; this.dirty = true; }
  setOffset(id, off) { const o = this.objs.get(id); if (o) { o.off = off; this.dirty = true; } }
  setMatrix(id, M) { const o = this.objs.get(id); if (o) { o.M = M; this.dirty = true; } }
  setTint(id, rgb, amt) { const o = this.objs.get(id); if (o) { o.tint = rgb ? [rgb, amt] : null; this.dirty = true; } }
  setClip(x) { this.clip = x; this.dirty = true; }
  setLabels(list) { this.labels = list; this.labelEl.innerHTML = ''; for (const L of list) { const d = document.createElement('div'); d.className = 'dimLbl ' + (L.cls || ''); d.textContent = L.text; this.labelEl.appendChild(d); L.el = d; } this.dirty = true; }
  // ---------- camera ----------
  view(name, frame) {
    const v = VIEWS[name]; if (!v) return;
    const from = { ...this.cam }, to = { ...this.cam, yaw: v[0], pitch: v[1] };
    if (frame) Object.assign(to, frame);
    let dy = to.yaw - from.yaw; while (dy > 180) dy -= 360; while (dy < -180) dy += 360; to.yaw = from.yaw + dy;
    const t0 = performance.now(), dur = 380;
    const step = () => { const k = Math.min(1, (performance.now() - t0) / dur), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      this.cam.yaw = from.yaw + (to.yaw - from.yaw) * e; this.cam.pitch = from.pitch + (to.pitch - from.pitch) * e; this.cam.dist = from.dist + (to.dist - from.dist) * e;
      this.cam.target = from.target.map((v2, i) => v2 + (to.target[i] - v2) * e); this.dirty = true; if (k < 1) requestAnimationFrame(step); };
    step();
  }
  frameBox(mn, mx) { const c = mn.map((v, i) => (v + mx[i]) / 2); const r = Math.hypot(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]) / 2; return { target: c, dist: Math.max(120, r / Math.tan((35 * Math.PI) / 360) * 1.05) }; }
  setOrtho(v) { this.cam.ortho = v; this.dirty = true; }
  _matrices() {
    const c = this.cam, cw = this.canvas.clientWidth || 1, ch = this.canvas.clientHeight || 1;
    const yr = (c.yaw * Math.PI) / 180, pr = (c.pitch * Math.PI) / 180;
    const eye = [c.target[0] + c.dist * Math.cos(pr) * Math.cos(yr), c.target[1] + c.dist * Math.cos(pr) * Math.sin(yr), c.target[2] + c.dist * Math.sin(pr)];
    const up = Math.abs(c.pitch) > 89 ? [-Math.cos(yr), -Math.sin(yr), 0] : [0, 0, 1];
    const V = lookAt(eye, c.target, up);
    const fov = (35 * Math.PI) / 180, asp = cw / ch;
    const P = c.ortho ? ortho(2 * c.dist * Math.tan(fov / 2) * asp, 2 * c.dist * Math.tan(fov / 2), -5000, 5000) : persp(fov, asp, Math.max(1, c.dist / 100), c.dist * 20);
    return { V, P, VP: mul4(P, V), eye };
  }
  project(p) {
    const { VP } = this._mats || this._matrices(); const cw = this.canvas.clientWidth, ch = this.canvas.clientHeight;
    const x = VP[0] * p[0] + VP[4] * p[1] + VP[8] * p[2] + VP[12], y = VP[1] * p[0] + VP[5] * p[1] + VP[9] * p[2] + VP[13], w = VP[3] * p[0] + VP[7] * p[1] + VP[11] * p[2] + VP[15];
    if (w <= 0) return null; return [((x / w) * 0.5 + 0.5) * cw, (1 - ((y / w) * 0.5 + 0.5)) * ch];
  }
  // ---------- draw ----------
  _draw() {
    const gl = this.gl, cv = this.canvas, dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(cv.clientWidth * dpr), h = Math.round(cv.clientHeight * dpr);
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    gl.viewport(0, 0, w, h); gl.clearColor(...this.bg, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    const m = (this._mats = this._matrices());
    const list = [...this.objs.values()].filter((o) => o.visible).sort((a, b) => a.order - b.order);
    for (const o of list) {
      const MVP = m.VP;
      if (o.kind === 'mesh') {
        const { p, loc } = this.prog; gl.useProgram(p);
        gl.uniformMatrix4fv(loc.uMVP, false, MVP); gl.uniformMatrix4fv(loc.uM, false, o.M); gl.uniform3fv(loc.uOff, o.off);
        gl.uniform1f(loc.uAlpha, o.alpha); gl.uniform1f(loc.uLit, o.lit ? 1 : 0);
        gl.uniform1f(loc.uUseClip, this.clip == null ? 0 : 1); gl.uniform1f(loc.uClip, this.clip ?? 0);
        gl.uniform3fv(loc.uTint, o.tint ? o.tint[0] : [0, 0, 0]); gl.uniform1f(loc.uTintAmt, o.tint ? o.tint[1] : 0);
        gl.depthMask(o.depthWrite);
        for (const [a, b] of [['aP', o.bP], ['aN', o.bN], ['aC', o.bC]]) { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(loc[a]); gl.vertexAttribPointer(loc[a], 3, gl.FLOAT, false, 0, 0); }
        if (o.alpha < 1) { gl.enable(gl.CULL_FACE); gl.cullFace(gl.FRONT); gl.drawArrays(gl.TRIANGLES, 0, o.count); gl.cullFace(gl.BACK); gl.drawArrays(gl.TRIANGLES, 0, o.count); gl.disable(gl.CULL_FACE); }
        else { gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1, 1); gl.drawArrays(gl.TRIANGLES, 0, o.count); gl.disable(gl.POLYGON_OFFSET_FILL); }
        for (const a of ['aN', 'aC']) gl.disableVertexAttribArray(loc[a]);
        gl.depthMask(true);
      } else {
        const { p, loc } = this.lprog; gl.useProgram(p);
        gl.uniformMatrix4fv(loc.uMVP, false, MVP); gl.uniformMatrix4fv(loc.uM, false, o.M); gl.uniform3fv(loc.uOff, o.off);
        gl.uniform4fv(loc.uCol, o.col); gl.uniform1f(loc.uPS, o.size * dpr);
        gl.uniform1f(loc.uUseClip, this.clip == null ? 0 : 1); gl.uniform1f(loc.uClip, this.clip ?? 0);
        gl.bindBuffer(gl.ARRAY_BUFFER, o.bP); gl.enableVertexAttribArray(loc.aP); gl.vertexAttribPointer(loc.aP, 3, gl.FLOAT, false, 0, 0);
        if (!o.depthTest) gl.disable(gl.DEPTH_TEST);
        gl.depthMask(false);
        gl.drawArrays(o.kind === 'lines' ? gl.LINES : gl.POINTS, 0, o.count);
        gl.depthMask(true); gl.enable(gl.DEPTH_TEST);
      }
    }
    for (const L of this.labels) {
      if (!L.el) continue;
      if (L.group && this._hiddenGroup(L.group)) { L.el.style.display = 'none'; continue; }
      const s = this.project(L.pos);
      if (!s) { L.el.style.display = 'none'; continue; }
      L.el.style.display = ''; L.el.style.left = s[0] + 'px'; L.el.style.top = s[1] + 'px';
    }
  }
  _hiddenGroup(g) { for (const o of this.objs.values()) if (o.group === g) return !o.visible; return false; }
  // ---------- input ----------
  _bindInput() {
    const cv = this.canvas; let drag = null;
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
    cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture(e.pointerId); drag = { x: e.clientX, y: e.clientY, b: e.button, shift: e.shiftKey, moved: 0 }; });
    cv.addEventListener('pointermove', (e) => {
      if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy);
      if (drag.b === 2 || drag.b === 1 || drag.shift) this._pan(dx, dy);
      else { this.cam.yaw -= dx * 0.4; this.cam.pitch = Math.max(-89.9, Math.min(89.9, this.cam.pitch + dy * 0.4)); }
      this.dirty = true;
    });
    cv.addEventListener('pointerup', (e) => { if (drag && drag.moved < 4 && drag.b === 0 && this.onPick) { const r = cv.getBoundingClientRect(); this.lastPx = [e.clientX - r.left, e.clientY - r.top]; this.onPick(this.pick(e.clientX - r.left, e.clientY - r.top)); } drag = null; });
    cv.addEventListener('wheel', (e) => { e.preventDefault(); this.cam.dist = Math.max(40, Math.min(5000, this.cam.dist * Math.pow(1.0015, e.deltaY))); this.dirty = true; }, { passive: false });
  }
  _pan(dx, dy) {
    const c = this.cam, yr = (c.yaw * Math.PI) / 180, pr = (c.pitch * Math.PI) / 180;
    const k = (c.dist * Math.tan((35 * Math.PI) / 360) * 2) / (this.canvas.clientHeight || 1);
    const right = [-Math.sin(yr), Math.cos(yr), 0];
    const up = [-Math.sin(pr) * Math.cos(yr), -Math.sin(pr) * Math.sin(yr), Math.cos(pr)];
    for (let i = 0; i < 3; i++) c.target[i] += (-dx * right[i] + dy * up[i]) * k;
  }
  pick(sx, sy) {
    const m = this._mats || this._matrices(); const cw = this.canvas.clientWidth, ch = this.canvas.clientHeight;
    // inverse of VP via ray from two NDC points: solve with unproject using numeric inverse
    const inv = invert4(m.VP); if (!inv) return null;
    const nx = (sx / cw) * 2 - 1, ny = 1 - (sy / ch) * 2;
    const un = (z) => { const x = inv[0] * nx + inv[4] * ny + inv[8] * z + inv[12], y = inv[1] * nx + inv[5] * ny + inv[9] * z + inv[13], zz = inv[2] * nx + inv[6] * ny + inv[10] * z + inv[14], w = inv[3] * nx + inv[7] * ny + inv[11] * z + inv[15]; return [x / w, y / w, zz / w]; };
    const o = un(-1), f = un(1); const d = [f[0] - o[0], f[1] - o[1], f[2] - o[2]];
    let best = null, bt = Infinity;
    for (const ob of this.objs.values()) {
      if (!ob.visible || !ob.pick) continue; const { pos, idx } = ob.pick; const off = ob.off;
      for (let t = 0; t < idx.length; t += 3) {
        const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
        const A = [pos[a] + off[0], pos[a + 1] + off[1], pos[a + 2] + off[2]], B = [pos[b] + off[0], pos[b + 1] + off[1], pos[b + 2] + off[2]], C = [pos[c] + off[0], pos[c + 1] + off[1], pos[c + 2] + off[2]];
        const tt = rayTri(o, d, A, B, C); if (tt !== null && tt < bt) { bt = tt; best = ob.id; this.lastHit = [o[0] + d[0] * tt - off[0], o[1] + d[1] * tt - off[1], o[2] + d[2] * tt - off[2]]; }
      }
    }
    if (!best) this.lastHit = null;
    return best;
  }
  snapshot() { this._draw(); return this.canvas.toDataURL('image/png'); }
}
function rayTri(o, d, a, b, c) {
  const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const p = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]];
  const det = e1[0] * p[0] + e1[1] * p[1] + e1[2] * p[2]; if (Math.abs(det) < 1e-12) return null; const inv = 1 / det;
  const s = [o[0] - a[0], o[1] - a[1], o[2] - a[2]]; const u = (s[0] * p[0] + s[1] * p[1] + s[2] * p[2]) * inv; if (u < 0 || u > 1) return null;
  const q = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]]; const v = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) * inv; if (v < 0 || u + v > 1) return null;
  const t = (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) * inv; return t > 0 ? t : null;
}
function invert4(m) {
  const inv = new Array(16);
  inv[0] = m[5] * m[10] * m[15] - m[5] * m[11] * m[14] - m[9] * m[6] * m[15] + m[9] * m[7] * m[14] + m[13] * m[6] * m[11] - m[13] * m[7] * m[10];
  inv[4] = -m[4] * m[10] * m[15] + m[4] * m[11] * m[14] + m[8] * m[6] * m[15] - m[8] * m[7] * m[14] - m[12] * m[6] * m[11] + m[12] * m[7] * m[10];
  inv[8] = m[4] * m[9] * m[15] - m[4] * m[11] * m[13] - m[8] * m[5] * m[15] + m[8] * m[7] * m[13] + m[12] * m[5] * m[11] - m[12] * m[7] * m[9];
  inv[12] = -m[4] * m[9] * m[14] + m[4] * m[10] * m[13] + m[8] * m[5] * m[14] - m[8] * m[6] * m[13] - m[12] * m[5] * m[10] + m[12] * m[6] * m[9];
  inv[1] = -m[1] * m[10] * m[15] + m[1] * m[11] * m[14] + m[9] * m[2] * m[15] - m[9] * m[3] * m[14] - m[13] * m[2] * m[11] + m[13] * m[3] * m[10];
  inv[5] = m[0] * m[10] * m[15] - m[0] * m[11] * m[14] - m[8] * m[2] * m[15] + m[8] * m[3] * m[14] + m[12] * m[2] * m[11] - m[12] * m[3] * m[10];
  inv[9] = -m[0] * m[9] * m[15] + m[0] * m[11] * m[13] + m[8] * m[1] * m[15] - m[8] * m[3] * m[13] - m[12] * m[1] * m[11] + m[12] * m[3] * m[9];
  inv[13] = m[0] * m[9] * m[14] - m[0] * m[10] * m[13] - m[8] * m[1] * m[14] + m[8] * m[2] * m[13] + m[12] * m[1] * m[10] - m[12] * m[2] * m[9];
  inv[2] = m[1] * m[6] * m[15] - m[1] * m[7] * m[14] - m[5] * m[2] * m[15] + m[5] * m[3] * m[14] + m[13] * m[2] * m[7] - m[13] * m[3] * m[6];
  inv[6] = -m[0] * m[6] * m[15] + m[0] * m[7] * m[14] + m[4] * m[2] * m[15] - m[4] * m[3] * m[14] - m[12] * m[2] * m[7] + m[12] * m[3] * m[6];
  inv[10] = m[0] * m[5] * m[15] - m[0] * m[7] * m[13] - m[4] * m[1] * m[15] + m[4] * m[3] * m[13] + m[12] * m[1] * m[7] - m[12] * m[3] * m[5];
  inv[14] = -m[0] * m[5] * m[14] + m[0] * m[6] * m[13] + m[4] * m[1] * m[14] - m[4] * m[2] * m[13] - m[12] * m[1] * m[6] + m[12] * m[2] * m[5];
  inv[3] = -m[1] * m[6] * m[11] + m[1] * m[7] * m[10] + m[5] * m[2] * m[11] - m[5] * m[3] * m[10] - m[9] * m[2] * m[7] + m[9] * m[3] * m[6];
  inv[7] = m[0] * m[6] * m[11] - m[0] * m[7] * m[10] - m[4] * m[2] * m[11] + m[4] * m[3] * m[10] + m[8] * m[2] * m[7] - m[8] * m[3] * m[6];
  inv[11] = -m[0] * m[5] * m[11] + m[0] * m[7] * m[9] + m[4] * m[1] * m[11] - m[4] * m[3] * m[9] - m[8] * m[1] * m[7] + m[8] * m[3] * m[5];
  inv[15] = m[0] * m[5] * m[10] - m[0] * m[6] * m[9] - m[4] * m[1] * m[10] + m[4] * m[2] * m[9] + m[8] * m[1] * m[6] - m[8] * m[2] * m[5];
  let det = m[0] * inv[0] + m[1] * inv[4] + m[2] * inv[8] + m[3] * inv[12]; if (!det) return null; det = 1 / det;
  return inv.map((v) => v * det);
}

// Feature edges (crease > angleDeg, plus open boundaries) as a flat line list.
function featureEdges(mesh, angleDeg = 28) {
  const { pos, idx } = mesh; const K = 4194304; const E = new Map(); const nrm = [];
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nrm.push(nx / l, ny / l, nz / l);
    for (let e = 0; e < 3; e++) { const i = idx[t + e], j = idx[t + (e + 1) % 3]; const k = i < j ? i * K + j : j * K + i; const L = E.get(k); if (L) L.push(t / 3); else E.set(k, [t / 3]); }
  }
  const cs = Math.cos((angleDeg * Math.PI) / 180); const out = [];
  for (const [k, L] of E) {
    let edge = L.length !== 2;
    if (!edge) { const a = L[0] * 3, b = L[1] * 3; edge = nrm[a] * nrm[b] + nrm[a + 1] * nrm[b + 1] + nrm[a + 2] * nrm[b + 2] < cs; }
    if (edge) { const i = Math.floor(k / K), j = k % K; out.push(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2], pos[j * 3], pos[j * 3 + 1], pos[j * 3 + 2]); }
  }
  return new Float32Array(out);
}

return { featureEdges, VIEWS, Viewer, hexToRgb: hex };
})();

