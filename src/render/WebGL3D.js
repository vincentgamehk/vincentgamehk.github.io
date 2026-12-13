

export function mat4Create() {
  const m = new Float32Array(16);
  m[0] = m[5] = m[10] = m[15] = 1;
  return m;
}

export function mat4Perspective(out, fovyRad, aspect, near, far) {
  const f = 1.0 / Math.tan(fovyRad / 2);
  out.fill(0);
  out[0] = f / aspect;
  out[5] = f;
  out[10] = (far + near) / (near - far);
  out[11] = -1;
  out[14] = (2 * far * near) / (near - far);
  return out;
}

export function mat4LookAt(out, eye, center, up) {
  let zx = eye[0] - center[0];
  let zy = eye[1] - center[1];
  let zz = eye[2] - center[2];
  let len = Math.hypot(zx, zy, zz) || 1;
  zx /= len; zy /= len; zz /= len;

  let xx = up[1] * zz - up[2] * zy;
  let xy = up[2] * zx - up[0] * zz;
  let xz = up[0] * zy - up[1] * zx;
  len = Math.hypot(xx, xy, xz) || 1;
  xx /= len; xy /= len; xz /= len;

  const yx = zy * xz - zz * xy;
  const yy = zz * xx - zx * xz;
  const yz = zx * xy - zy * xx;

  out[0] = xx; out[1] = yx; out[2] = zx; out[3] = 0;
  out[4] = xy; out[5] = yy; out[6] = zy; out[7] = 0;
  out[8] = xz; out[9] = yz; out[10] = zz; out[11] = 0;
  out[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
  out[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
  out[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]);
  out[15] = 1;
  return out;
}

export function mat4Mul(out, a, b) {
  const r = new Float32Array(16);
  for (let col = 0; col < 4; col++) {
    for (let row = 0; row < 4; row++) {
      r[col * 4 + row] =
        a[0 * 4 + row] * b[col * 4 + 0] +
        a[1 * 4 + row] * b[col * 4 + 1] +
        a[2 * 4 + row] * b[col * 4 + 2] +
        a[3 * 4 + row] * b[col * 4 + 3];
    }
  }
  out.set(r);
  return out;
}

export function mat4Model(out, tx, ty, tz, rotY, rotZ, sx, sy, sz) {
  const cy = Math.cos(rotY);
  const syr = Math.sin(rotY);
  const cz = Math.cos(rotZ);
  const szr = Math.sin(rotZ);

  out[0] = cy * cz * sx;
  out[1] = szr * sx;
  out[2] = -syr * cz * sx;
  out[3] = 0;

  out[4] = -cy * szr * sy;
  out[5] = cz * sy;
  out[6] = syr * szr * sy;
  out[7] = 0;

  out[8] = syr * sz;
  out[9] = 0;
  out[10] = cy * sz;
  out[11] = 0;

  out[12] = tx;
  out[13] = ty;
  out[14] = tz;
  out[15] = 1;
  return out;
}

export function projectPoint(vp, x, y, z, width, height) {
  const cx = vp[0] * x + vp[4] * y + vp[8] * z + vp[12];
  const cy = vp[1] * x + vp[5] * y + vp[9] * z + vp[13];
  const cw = vp[3] * x + vp[7] * y + vp[11] * z + vp[15] || 1;
  return {
    x: ((cx / cw) * 0.5 + 0.5) * width,
    y: (-(cy / cw) * 0.5 + 0.5) * height,
  };
}

export function hexToRgb(hex) {
  const clean = String(hex || '#ffffff').replace('#', '');
  const n = parseInt(clean.length === 3 ? clean.replace(/(.)/g, '$1$1') : clean, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export function createShaderProgram(gl, vsSrc, fsSrc) {
  const compile = (type, src) => {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      throw new Error(gl.getShaderInfoLog(sh) || 'Shader compile failed');
    }
    return sh;
  };
  const vs = compile(gl.VERTEX_SHADER, vsSrc);
  const fs = compile(gl.FRAGMENT_SHADER, fsSrc);
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(prog) || 'Program link failed');
  }
  return prog;
}

function buildMeshVAO(gl, floats) {
  const data = new Float32Array(floats);
  const vao = gl.createVertexArray();
  const vbo = gl.createBuffer();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  const stride = 8 * 4;
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 12);
  gl.enableVertexAttribArray(2);
  gl.vertexAttribPointer(2, 2, gl.FLOAT, false, stride, 24);
  gl.bindVertexArray(null);
  return { vao, count: floats.length / 8 };
}

export function createCubeGeometry(gl) {
  const verts = [
    -0.5,-0.5,0.5,0,0,1,0,0, 0.5,-0.5,0.5,0,0,1,1,0, 0.5,0.5,0.5,0,0,1,1,1,
    -0.5,-0.5,0.5,0,0,1,0,0, 0.5,0.5,0.5,0,0,1,1,1, -0.5,0.5,0.5,0,0,1,0,1,
    0.5,-0.5,-0.5,0,0,-1,0,0, -0.5,-0.5,-0.5,0,0,-1,1,0, -0.5,0.5,-0.5,0,0,-1,1,1,
    0.5,-0.5,-0.5,0,0,-1,0,0, -0.5,0.5,-0.5,0,0,-1,1,1, 0.5,0.5,-0.5,0,0,-1,0,1,
    -0.5,0.5,0.5,0,1,0,0,0, 0.5,0.5,0.5,0,1,0,1,0, 0.5,0.5,-0.5,0,1,0,1,1,
    -0.5,0.5,0.5,0,1,0,0,0, 0.5,0.5,-0.5,0,1,0,1,1, -0.5,0.5,-0.5,0,1,0,0,1,
    -0.5,-0.5,-0.5,0,-1,0,0,0, 0.5,-0.5,-0.5,0,-1,0,1,0, 0.5,-0.5,0.5,0,-1,0,1,1,
    -0.5,-0.5,-0.5,0,-1,0,0,0, 0.5,-0.5,0.5,0,-1,0,1,1, -0.5,-0.5,0.5,0,-1,0,0,1,
    0.5,-0.5,0.5,1,0,0,0,0, 0.5,-0.5,-0.5,1,0,0,1,0, 0.5,0.5,-0.5,1,0,0,1,1,
    0.5,-0.5,0.5,1,0,0,0,0, 0.5,0.5,-0.5,1,0,0,1,1, 0.5,0.5,0.5,1,0,0,0,1,
    -0.5,-0.5,-0.5,-1,0,0,0,0, -0.5,-0.5,0.5,-1,0,0,1,0, -0.5,0.5,0.5,-1,0,0,1,1,
    -0.5,-0.5,-0.5,-1,0,0,0,0, -0.5,0.5,0.5,-1,0,0,1,1, -0.5,0.5,-0.5,-1,0,0,0,1,
  ];
  return buildMeshVAO(gl, verts);
}

export function createSphereGeometry(gl, segs = 10, rings = 8) {
  const v = [];
  const push = (x, y, z, u, tv) => {
    const l = Math.hypot(x, y, z) || 1;
    v.push(x * 0.5, y * 0.5, z * 0.5, x / l, y / l, z / l, u, tv);
  };
  for (let r = 0; r < rings; r++) {
    const p1 = (r / rings) * Math.PI;
    const p2 = ((r + 1) / rings) * Math.PI;
    for (let s = 0; s < segs; s++) {
      const t1 = (s / segs) * Math.PI * 2;
      const t2 = ((s + 1) / segs) * Math.PI * 2;
      const p = (phi, th) => [Math.sin(phi) * Math.cos(th), Math.cos(phi), Math.sin(phi) * Math.sin(th)];
      const a = p(p1, t1), b = p(p2, t1), c = p(p2, t2), d = p(p1, t2);
      push(a[0], a[1], a[2], s / segs, r / rings);
      push(b[0], b[1], b[2], s / segs, (r + 1) / rings);
      push(c[0], c[1], c[2], (s + 1) / segs, (r + 1) / rings);
      push(a[0], a[1], a[2], s / segs, r / rings);
      push(c[0], c[1], c[2], (s + 1) / segs, (r + 1) / rings);
      push(d[0], d[1], d[2], (s + 1) / segs, r / rings);
    }
  }
  return buildMeshVAO(gl, v);
}

export function createCylinderGeometry(gl, segs = 10, topR = 0.5, botR = 0.5) {
  const v = [];
  for (let i = 0; i < segs; i++) {
    const a1 = (i / segs) * Math.PI * 2;
    const a2 = ((i + 1) / segs) * Math.PI * 2;
    const c1 = Math.cos(a1), s1 = Math.sin(a1);
    const c2 = Math.cos(a2), s2 = Math.sin(a2);
    
    v.push(c1 * botR, -0.5, s1 * botR, c1, 0, s1, i / segs, 0);
    v.push(c2 * botR, -0.5, s2 * botR, c2, 0, s2, (i + 1) / segs, 0);
    v.push(c2 * topR, 0.5, s2 * topR, c2, 0, s2, (i + 1) / segs, 1);

    v.push(c1 * botR, -0.5, s1 * botR, c1, 0, s1, i / segs, 0);
    v.push(c2 * topR, 0.5, s2 * topR, c2, 0, s2, (i + 1) / segs, 1);
    v.push(c1 * topR, 0.5, s1 * topR, c1, 0, s1, i / segs, 1);

    
    if (topR > 0.001) {
      v.push(0, 0.5, 0, 0, 1, 0, 0.5, 0.5);
      v.push(c2 * topR, 0.5, s2 * topR, 0, 1, 0, 0.5 + c2 * 0.5, 0.5 + s2 * 0.5);
      v.push(c1 * topR, 0.5, s1 * topR, 0, 1, 0, 0.5 + c1 * 0.5, 0.5 + s1 * 0.5);
    }
    
    if (botR > 0.001) {
      v.push(0, -0.5, 0, 0, -1, 0, 0.5, 0.5);
      v.push(c1 * botR, -0.5, s1 * botR, 0, -1, 0, 0.5 + c1 * 0.5, 0.5 + s1 * 0.5);
      v.push(c2 * botR, -0.5, s2 * botR, 0, -1, 0, 0.5 + c2 * 0.5, 0.5 + s2 * 0.5);
    }
  }
  return buildMeshVAO(gl, v);
}

export function createRingGeometry(gl, segs = 16, innerR = 0.78, outerR = 1.0) {
  const v = [];
  for (let i = 0; i < segs; i++) {
    const a1 = (i / segs) * Math.PI * 2;
    const a2 = ((i + 1) / segs) * Math.PI * 2;
    const c1 = Math.cos(a1), s1 = Math.sin(a1);
    const c2 = Math.cos(a2), s2 = Math.sin(a2);
    v.push(c1 * innerR, 0, s1 * innerR, 0, 1, 0, 0, 0);
    v.push(c1 * outerR, 0, s1 * outerR, 0, 1, 0, 1, 0);
    v.push(c2 * outerR, 0, s2 * outerR, 0, 1, 0, 1, 1);

    v.push(c1 * innerR, 0, s1 * innerR, 0, 1, 0, 0, 0);
    v.push(c2 * outerR, 0, s2 * outerR, 0, 1, 0, 1, 1);
    v.push(c2 * innerR, 0, s2 * innerR, 0, 1, 0, 0, 1);
  }
  return buildMeshVAO(gl, v);
}

export function createQuadGeometry(gl) {
  const data = new Float32Array([
    -1, -1, 0, 0, 1, -1, 1, 0, 1, 1, 1, 1,
    -1, -1, 0, 0, 1, 1, 1, 1, -1, 1, 0, 1,
  ]);
  const vao = gl.createVertexArray();
  const vbo = gl.createBuffer();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 16, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 16, 8);
  gl.bindVertexArray(null);
  return { vao, count: 6 };
}

export function uploadCanvasTexture(gl, canvas, repeat = true) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  return tex;
}

export function createMapThemeTextures(gl, theme) {
  const floor = document.createElement('canvas');
  floor.width = 512; floor.height = 512;
  const fCtx = floor.getContext('2d');
  fCtx.fillStyle = theme.floorBase;
  fCtx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 32) {
    for (let x = 0; x < 512; x += 32) {
      fCtx.fillStyle = (x + y) % 64 === 0 ? theme.floorAlt : theme.floorBase;
      fCtx.fillRect(x + 2, y + 2, 28, 28);
    }
  }
  fCtx.strokeStyle = theme.floorGrid;
  fCtx.lineWidth = 4;
  fCtx.strokeRect(2, 2, 508, 508);
  fCtx.lineWidth = 1.5;
  for (let i = 128; i < 512; i += 128) {
    fCtx.beginPath();
    fCtx.moveTo(i, 0); fCtx.lineTo(i, 512);
    fCtx.moveTo(0, i); fCtx.lineTo(512, i);
    fCtx.stroke();
  }

  const wall = document.createElement('canvas');
  wall.width = 256; wall.height = 256;
  const wCtx = wall.getContext('2d');
  wCtx.fillStyle = theme.wallBase;
  wCtx.fillRect(0, 0, 256, 256);
  wCtx.strokeStyle = theme.wallBorder;
  wCtx.lineWidth = 10;
  wCtx.strokeRect(6, 6, 244, 244);
  for (let y = 18; y < 238; y += 8) {
    wCtx.fillStyle = y % 16 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)';
    wCtx.fillRect(16, y, 224, 3);
  }
  wCtx.fillStyle = 'rgba(2, 6, 23, 0.45)';
  wCtx.fillRect(42, 90, 172, 76);
  wCtx.strokeStyle = theme.wallAccent;
  wCtx.lineWidth = 3;
  wCtx.strokeRect(42, 90, 172, 76);

  return {
    floor: uploadCanvasTexture(gl, floor, true),
    wall: uploadCanvasTexture(gl, wall, true),
  };
}

export function createCommonTextures(gl) {
  const white = document.createElement('canvas');
  white.width = 4; white.height = 4;
  const wh = white.getContext('2d');
  wh.fillStyle = '#ffffff'; wh.fillRect(0, 0, 4, 4);

  const glow = document.createElement('canvas');
  glow.width = 128; glow.height = 128;
  const gCtx = glow.getContext('2d');
  const grad = gCtx.createRadialGradient(64, 64, 2, 64, 64, 62);
  grad.addColorStop(0, 'rgba(255,255,255,1.0)');
  grad.addColorStop(0.3, 'rgba(255,255,255,0.65)');
  grad.addColorStop(1, 'rgba(255,255,255,0.0)');
  gCtx.fillStyle = grad; gCtx.fillRect(0, 0, 128, 128);

  return {
    white: uploadCanvasTexture(gl, white, false),
    glowCanvas: glow,
  };
}
