import { SKIN_MAP, SKINS } from '../shared/Skins.js';
import {
  createCylinderGeometry,
  createRingGeometry,
  createShaderProgram,
  createSphereGeometry,
  hexToRgb,
  mat4Create,
  mat4LookAt,
  mat4Model,
  mat4Mul,
  mat4Perspective,
} from './WebGL3D.js';

const VS = `#version 300 es
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNorm;
layout(location=2) in vec2 aUv;
uniform mat4 uVP;
uniform mat4 uModel;
out vec3 vNorm;
out vec3 vW;
void main() {
  vec4 wp = uModel * vec4(aPos, 1.0);
  vW = wp.xyz;
  vNorm = mat3(uModel) * aNorm;
  gl_Position = uVP * wp;
}`;

const FS = `#version 300 es
precision highp float;
in vec3 vNorm;
in vec3 vW;
uniform vec3 uColor;
uniform vec3 uEmissive;
uniform vec3 uRim;
out vec4 fragColor;
void main() {
  vec3 N = normalize(vNorm);
  vec3 L = normalize(vec3(0.5, 0.85, 0.65));
  vec3 V = normalize(vec3(0.0, 1.35, 3.6) - vW);
  float d = max(dot(N, L), 0.0);
  float rim = pow(1.0 - max(dot(N, V), 0.0), 2.2) * 0.65;
  vec3 col = uColor * (0.4 + d * 0.72) + uEmissive + uRim * rim;
  fragColor = vec4(col, 1.0);
}`;

export class ShowcaseRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.gl = canvas.getContext('webgl2', { alpha: true, antialias: true });
    this.weaponId = 'vanguard';
    this.skinId = 'cyber_cadet';
    this.angle = 0.5;
    this.dragging = false;
    this.lastX = 0;
    this.disposed = false;

    if (!this.gl) return;
    canvas.width = canvas.clientWidth || 320;
    canvas.height = canvas.clientHeight || 195;

    this.prog = createShaderProgram(this.gl, VS, FS);
    this.geo = {
      sphere: createSphereGeometry(this.gl, 12, 9),
      cyl: createCylinderGeometry(this.gl, 12, 0.5, 0.5),
      torso: createCylinderGeometry(this.gl, 12, 0.56, 0.34),
      cone: createCylinderGeometry(this.gl, 10, 0.01, 0.5),
      hex: createCylinderGeometry(this.gl, 6, 0.5, 0.5),
      ring: createRingGeometry(this.gl, 20, 0.76, 1.0),
    };

    this.proj = mat4Create();
    this.view = mat4Create();
    this.vp = mat4Create();
    this.model = mat4Create();

    canvas.addEventListener('pointerdown', (e) => {
      this.dragging = true;
      this.lastX = e.clientX;
    });
    this.onUp = () => { this.dragging = false; };
    this.onMove = (e) => {
      if (!this.dragging) return;
      this.angle += (e.clientX - this.lastX) * 0.016;
      this.lastX = e.clientX;
    };
    window.addEventListener('pointerup', this.onUp);
    window.addEventListener('pointermove', this.onMove);

    this.rafId = requestAnimationFrame(this.animate);
  }

  setItem(weaponId, skinId) {
    this.weaponId = weaponId;
    this.skinId = skinId;
  }

  drawPart(mesh, tx, ty, tz, ry, rz, sx, sy, sz, colHex, emHex, rimHex) {
    const gl = this.gl;
    gl.bindVertexArray(mesh.vao);
    mat4Model(this.model, tx, ty, tz, ry, rz, sx, sy, sz);
    gl.uniformMatrix4fv(this.locM, false, this.model);
    const c = hexToRgb(colHex);
    const e = hexToRgb(emHex);
    const r = hexToRgb(rimHex);
    gl.uniform3f(this.locC, c[0], c[1], c[2]);
    gl.uniform3f(this.locE, e[0] * 0.75, e[1] * 0.75, e[2] * 0.75);
    gl.uniform3f(this.locR, r[0], r[1], r[2]);
    gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
  }

  animate = () => {
    if (this.disposed || !this.gl) return;
    this.rafId = requestAnimationFrame(this.animate);
    if (!this.dragging) this.angle += 0.014;

    const gl = this.gl;
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.enable(gl.DEPTH_TEST);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    mat4Perspective(this.proj, (40 * Math.PI) / 180, (this.canvas.width || 1) / (this.canvas.height || 1), 0.1, 20);
    mat4LookAt(this.view, [0, 1.35, 3.65], [0, 0.92, 0], [0, 1, 0]);
    mat4Mul(this.vp, this.proj, this.view);

    gl.useProgram(this.prog);
    this.locVP = gl.getUniformLocation(this.prog, 'uVP');
    this.locM = gl.getUniformLocation(this.prog, 'uModel');
    this.locC = gl.getUniformLocation(this.prog, 'uColor');
    this.locE = gl.getUniformLocation(this.prog, 'uEmissive');
    this.locR = gl.getUniformLocation(this.prog, 'uRim');
    gl.uniformMatrix4fv(this.locVP, false, this.vp);

    const skin = SKIN_MAP[this.skinId] ?? SKINS[0];
    const p = skin.primaryColor;
    const s = skin.secondaryColor;
    const em = skin.emissiveColor;
    const wt = skin.weaponTrimColor;
    const bob = Math.sin(this.angle * 2) * 0.03;

    
    this.drawPart(this.geo.hex, 0, -0.05, 0, this.angle * 0.4, 0, 1.75, 0.1, 1.75, '#0f172a', '#000000', em);
    this.drawPart(this.geo.ring, 0, 0.02, 0, -this.angle, 0, 1.05, 1, 1.05, em, em, '#ffffff');

    const cos = Math.cos(this.angle), sin = Math.sin(this.angle);
    const place = (mesh, ox, oy, oz, rz, sx, sy, sz, col, e) => {
      const rx = ox * cos + oz * sin;
      const rzPos = -ox * sin + oz * cos;
      this.drawPart(mesh, rx, oy + bob, rzPos, -this.angle, rz, sx, sy, sz, col, e, em);
    };

    
    place(this.geo.cyl, 0, 0.34, 0.2, 0, 0.22, 0.65, 0.22, s, '#000000');
    place(this.geo.cyl, 0, 0.34, -0.2, 0, 0.22, 0.65, 0.22, s, '#000000');
    
    place(this.geo.torso, 0, 0.96, 0, 0, 0.72, 0.78, 0.66, p, '#000000');
    place(this.geo.sphere, 0.28, 1.02, 0, 0, 0.26, 0.26, 0.26, em, em);
    
    place(this.geo.sphere, 0, 1.2, 0.44, 0, 0.36, 0.32, 0.36, s, em);
    place(this.geo.sphere, 0, 1.2, -0.44, 0, 0.36, 0.32, 0.36, s, em);
    
    place(this.geo.sphere, 0, 1.58, 0, 0, 0.62, 0.56, 0.62, p, '#000000');
    place(this.geo.sphere, 0.17, 1.6, 0, 0, 0.46, 0.22, 0.48, em, em);
    place(this.geo.cone, -0.08, 1.88, 0.22, -0.2, 0.1, 0.32, 0.1, em, em);
    
    place(this.geo.cyl, -0.34, 1.05, 0.16, 0, 0.18, 0.46, 0.18, s, '#000000');
    place(this.geo.cyl, -0.34, 1.05, -0.16, 0, 0.18, 0.46, 0.18, s, '#000000');
    
    const wLen = this.weaponId === 'railjack' ? 1.35 : this.weaponId === 'breacher' ? 0.88 : 1.02;
    place(this.geo.cyl, 0.62, 0.98, 0.32, Math.PI / 2, 0.18, wLen, 0.18, s, wt);
    
    const sa = this.angle * 2.2;
    this.drawPart(this.geo.hex, Math.cos(sa) * 1.15, 1.02 + bob, Math.sin(sa) * 1.15, -sa, 0, 0.42, 0.6, 0.12, '#00f0ff', '#00f0ff', '#ffffff');
  };

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('pointerup', this.onUp);
    window.removeEventListener('pointermove', this.onMove);
  }
}
