import { ARENA_HALF_SIZE, canUnitSeeTarget, getMapDef, TEAMS } from '../shared/ArenaMap.js';
import { SKIN_MAP, SKINS } from '../shared/Skins.js';
import { AdaptiveQualityController, clampPixelRatio } from './QualityController.js';
import {
  createCommonTextures,
  createCubeGeometry,
  createCylinderGeometry,
  createMapThemeTextures,
  createQuadGeometry,
  createRingGeometry,
  createShaderProgram,
  createSphereGeometry,
  hexToRgb,
  mat4Create,
  mat4LookAt,
  mat4Model,
  mat4Mul,
  mat4Perspective,
  projectPoint,
} from './WebGL3D.js';

const EMOJI_GLYPHS = { thumbs: '👍', fire: '🔥', skull: '💀', laugh: '😂', target: '🎯' };

const VS_MESH = `#version 300 es
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNorm;
layout(location=2) in vec2 aUv;
uniform mat4 uVP;
uniform mat4 uModel;
uniform vec2 uUvScale;
out vec3 vNorm;
out vec2 vUv;
out vec3 vWorldPos;
void main() {
  vec4 wp = uModel * vec4(aPos, 1.0);
  vWorldPos = wp.xyz;
  vNorm = mat3(uModel) * aNorm;
  vUv = aUv * uUvScale;
  gl_Position = uVP * wp;
}`;

const FS_MESH = `#version 300 es
precision highp float;
in vec3 vNorm;
in vec2 vUv;
in vec3 vWorldPos;
uniform sampler2D uTex;
uniform vec3 uColor;
uniform vec3 uEmissive;
uniform float uEmissiveInt;
uniform vec3 uRimColor;
uniform float uRimPower;
uniform float uAlpha;
uniform vec3 uAmbient;
uniform vec3 uFogColor;
uniform vec3 uCamPos;
out vec4 fragColor;
void main() {
  vec3 texCol = texture(uTex, vUv).rgb * uColor;
  vec3 N = normalize(vNorm);
  vec3 L1 = normalize(vec3(0.45, 0.85, 0.35));
  vec3 L2 = normalize(vec3(-0.6, 0.45, -0.5));
  float diff1 = max(dot(N, L1), 0.0);
  float diff2 = max(dot(N, L2), 0.0) * 0.35;
  vec3 V = normalize(uCamPos - vWorldPos);
  vec3 H = normalize(L1 + V);
  float spec = pow(max(dot(N, H), 0.0), 26.0) * 0.32;
  float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.3) * uRimPower;
  vec3 lit = texCol * (uAmbient + vec3(diff1 * 0.72 + diff2)) + vec3(spec) + uEmissive * uEmissiveInt + uRimColor * fresnel;
  float dist = length(uCamPos - vWorldPos);
  float fog = clamp((dist - 40.0) / 70.0, 0.0, 0.45);
  vec3 finalCol = mix(lit, uFogColor, fog);
  fragColor = vec4(finalCol, uAlpha);
}`;

const VS_QUAD = `#version 300 es
layout(location=0) in vec2 aPos;
layout(location=1) in vec2 aUv;
out vec2 vUv;
void main() { vUv = aUv; gl_Position = vec4(aPos, 0.0, 1.0); }`;

const FS_BLUR = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uDir;
uniform float uThreshold;
out vec4 fragColor;
void main() {
  vec2 texel = uDir / vec2(textureSize(uTex, 0));
  float w[5] = float[](0.227027, 0.1945946, 0.1216216, 0.054054, 0.016216);
  vec3 sum = vec3(0.0);
  for (int i = -4; i <= 4; i++) {
    vec3 c = texture(uTex, vUv + texel * float(i)).rgb;
    if (uThreshold > 0.0) {
      float br = max(c.r, max(c.g, c.b));
      c *= smoothstep(uThreshold, uThreshold + 0.35, br);
    }
    sum += c * w[abs(i)];
  }
  fragColor = vec4(sum, 1.0);
}`;

const FS_COMPOSITE = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uScene;
uniform sampler2D uBloom;
uniform float uIntensity;
out vec4 fragColor;
void main() {
  fragColor = vec4(texture(uScene, vUv).rgb + texture(uBloom, vUv).rgb * uIntensity, 1.0);
}`;

const SKYLINE_TOWERS = [
  [-48, -42, 7, 18, 7], [-34, -48, 8, 24, 6], [-16, -47, 6, 15, 7], [14, -48, 9, 26, 7], [36, -46, 7, 20, 8], [48, -36, 7, 17, 7],
  [-48, -10, 6, 22, 8], [-48, 18, 8, 19, 7], [48, -6, 7, 23, 8], [48, 22, 8, 16, 7],
  [-42, 46, 8, 18, 7], [-14, 48, 7, 22, 6], [18, 48, 8, 24, 7], [44, 45, 7, 19, 7],
];

const POWERUP_COLORS = {
  orbit_shield: '#00f0ff',
  pulse_nova: '#ff2a85',
  overdrive: '#fbbf24',
  holo_decoy: '#c084fc',
  nano_regen: '#00ff9d',
};

export class SceneRenderer {
  constructor(container, qualityMode = 'auto') {
    this.quality = new AdaptiveQualityController(qualityMode);
    this.container = container;
    this.currentMapId = 'neon_plaza';
    this.mapDef = getMapDef(this.currentMapId);

    this.glCanvas = document.createElement('canvas');
    this.glCanvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;';
    container.appendChild(this.glCanvas);

    this.overlayCanvas = document.createElement('canvas');
    this.overlayCanvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;';
    container.appendChild(this.overlayCanvas);
    this.ctx2d = this.overlayCanvas.getContext('2d');

    this.gl = this.glCanvas.getContext('webgl2', { antialias: !this.quality.isMobile, powerPreference: 'high-performance' });
    if (!this.gl) throw new Error('WebGL2 unavailable');

    this.initGL();
    this.resize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);

    this.camPos = [0, 21.5, 14.5];
    this.camTarget = [0, 0, 0];
    this.vpMatrix = mat4Create();
    this.modelMatrix = mat4Create();
    this.projMatrix = mat4Create();
    this.viewMatrix = mat4Create();

    this.shakeAmount = 0;
    this.time = 0;
    this.recoilMap = new Map();
    this.particles = [];
    this.shockwaves = [];
    this.floatingTexts = [];
  }

  initGL() {
    const gl = this.gl;
    this.meshProg = createShaderProgram(gl, VS_MESH, FS_MESH);
    this.blurProg = createShaderProgram(gl, VS_QUAD, FS_BLUR);
    this.compProg = createShaderProgram(gl, VS_QUAD, FS_COMPOSITE);

    
    this.geo = {
      cube: createCubeGeometry(gl),
      sphere: createSphereGeometry(gl, 10, 8),
      cyl: createCylinderGeometry(gl, 10, 0.5, 0.5),
      torso: createCylinderGeometry(gl, 10, 0.56, 0.34), 
      cone: createCylinderGeometry(gl, 10, 0.01, 0.5),
      hex: createCylinderGeometry(gl, 6, 0.5, 0.5),
      ring: createRingGeometry(gl, 16, 0.78, 1.0),
      thickRing: createRingGeometry(gl, 16, 0.64, 1.0),
    };
    this.quad = createQuadGeometry(gl);

    const common = createCommonTextures(gl);
    this.texWhite = common.white;
    this.glowCanvas = common.glowCanvas;
    this.mapTextures = {};
    this.ensureMapTextures(this.mapDef);

    this.sceneFBO = this.createFBO(512, 512);
    this.bloomFBO1 = this.createFBO(256, 256);
    this.bloomFBO2 = this.createFBO(256, 256);
  }

  ensureMapTextures(mapDef) {
    if (!this.mapTextures[mapDef.id]) {
      this.mapTextures[mapDef.id] = createMapThemeTextures(this.gl, mapDef.theme);
    }
    return this.mapTextures[mapDef.id];
  }

  setMap(mapId) {
    this.currentMapId = mapId;
    this.mapDef = getMapDef(mapId);
    this.ensureMapTextures(this.mapDef);
  }

  createFBO(w, h) {
    const gl = this.gl;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    const rb = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, h);

    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { fbo, tex, rb, width: w, height: h };
  }

  resizeFBO(target, w, h) {
    const gl = this.gl;
    target.width = w;
    target.height = h;
    gl.bindTexture(gl.TEXTURE_2D, target.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindRenderbuffer(gl.RENDERBUFFER, target.rb);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, h);
  }

  resize(width, height) {
    if (width <= 0 || height <= 0) return;
    const dpr = clampPixelRatio(window.devicePixelRatio || 1, this.quality.isMobile);
    const pw = Math.max(1, Math.floor(width * dpr));
    const ph = Math.max(1, Math.floor(height * dpr));
    this.glCanvas.width = pw;
    this.glCanvas.height = ph;
    this.overlayCanvas.width = width;
    this.overlayCanvas.height = height;
    this.cssWidth = width;
    this.cssHeight = height;

    this.resizeFBO(this.sceneFBO, pw, ph);
    this.resizeFBO(this.bloomFBO1, Math.max(1, Math.floor(pw / 2)), Math.max(1, Math.floor(ph / 2)));
    this.resizeFBO(this.bloomFBO2, Math.max(1, Math.floor(pw / 2)), Math.max(1, Math.floor(ph / 2)));
  }

  addShake(amount) {
    this.shakeAmount = Math.min(0.75, this.shakeAmount + amount);
  }

  handleEvents(events, selfId) {
    for (const ev of events) {
      if (ev.type === 'shoot') {
        this.recoilMap.set(ev.actorId, 1.0);
        if (ev.actorId === selfId) {
          this.addShake(ev.weaponId === 'railjack' || ev.weaponId === 'breacher' ? 0.2 : 0.06);
        }
      } else if (ev.type === 'hit') {
        if (ev.actorId === selfId || ev.targetId === selfId) {
          this.floatingTexts.push({
            x: ev.x, y: 2.35, z: ev.z,
            text: ev.crit ? `CRIT ${ev.damage}` : `${ev.damage}`,
            color: ev.crit ? '#ffd700' : '#ffffff',
            size: ev.crit ? 18 : 13,
            life: 0.85,
          });
        }
      } else if (ev.type === 'shield_block') {
        this.spawnBurst(ev.x, ev.z, '#00f0ff', 10);
        this.shockwaves.push({ x: ev.x, z: ev.z, r: 0.8, maxR: 2.8, color: '#00f0ff', life: 0.35, maxLife: 0.35 });
        this.floatingTexts.push({
          x: ev.x, y: 2.7, z: ev.z,
          text: `🛡️ BLOCKED! (${ev.remaining})`,
          color: '#00f0ff',
          size: 14,
          life: 0.95,
        });
      } else if (ev.type === 'pulse_nova') {
        this.shockwaves.push({ x: ev.x, z: ev.z, r: 1.0, maxR: 8.5, color: '#ff2a85', life: 0.5, maxLife: 0.5 });
        this.spawnBurst(ev.x, ev.z, '#ff2a85', 16);
        this.addShake(0.32);
      } else if (ev.type === 'pickup_ready') {
        const col = POWERUP_COLORS[ev.kind] ?? '#00f0ff';
        this.shockwaves.push({ x: ev.x, z: ev.z, r: 0.6, maxR: 4.5, color: col, life: 0.75, maxLife: 0.75 });
      } else if (ev.type === 'kill') {
        this.spawnBurst(ev.x, ev.z, ev.crownBounty ? '#ffd700' : '#ff2a85', 14);
        if (ev.actorId === selfId) this.addShake(0.28);
      } else if (ev.type === 'turret_destroyed' || ev.type === 'decoy_pop') {
        this.spawnBurst(ev.x, ev.z, ev.type === 'decoy_pop' ? '#c084fc' : '#fbbf24', 12);
        this.shockwaves.push({ x: ev.x, z: ev.z, r: 0.5, maxR: 5.0, color: '#c084fc', life: 0.45, maxLife: 0.45 });
      } else if (ev.type === 'dash') {
        this.spawnBurst(ev.x, ev.z, '#00f0ff', 4);
      } else if (ev.type === 'orbital_boom') {
        this.spawnBurst(ev.x, ev.z, '#ff2a85', 18);
        this.shockwaves.push({ x: ev.x, z: ev.z, r: 1.0, maxR: 6.2, color: '#ff2a85', life: 0.55, maxLife: 0.55 });
        this.addShake(0.45);
      } else if (ev.type === 'emoji' && ev.emojiId) {
        this.spawnEmojiBubble(ev.x, ev.z, ev.emojiId);
      }
    }
  }

  spawnBurst(x, z, color, count) {
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= 140) break;
      const a = Math.random() * Math.PI * 2;
      const s = 3 + Math.random() * 6;
      this.particles.push({
        x, y: 0.9, z,
        vx: Math.cos(a) * s, vy: 3.5 + Math.random() * 4.5, vz: Math.sin(a) * s,
        color, size: 0.2, life: 0.58, maxLife: 0.58,
      });
    }
  }

  spawnEmojiBubble(x, z, emojiId) {
    this.floatingTexts.push({
      x, y: 3.3, z,
      text: EMOJI_GLYPHS[emojiId] || '👍',
      color: '#ffffff',
      size: 26,
      life: 1.35,
    });
  }

  drawShape(mesh, tx, ty, tz, rotY, rotZ, sx, sy, sz, colorHex, emissiveHex = '#000000', emissiveInt = 0, tex = null, uvScale = [1, 1], rimHex = '#000000', rimPow = 0, alpha = 1.0) {
    const gl = this.gl;
    gl.bindVertexArray(mesh.vao);
    mat4Model(this.modelMatrix, tx, ty, tz, rotY, rotZ, sx, sy, sz);
    gl.uniformMatrix4fv(this.locModel, false, this.modelMatrix);
    const c = hexToRgb(colorHex);
    const e = hexToRgb(emissiveHex);
    const r = hexToRgb(rimHex);
    gl.uniform3f(this.locColor, c[0], c[1], c[2]);
    gl.uniform3f(this.locEmissive, e[0], e[1], e[2]);
    gl.uniform1f(this.locEmissiveInt, emissiveInt);
    gl.uniform3f(this.locRimColor, r[0], r[1], r[2]);
    gl.uniform1f(this.locRimPower, rimPow);
    gl.uniform1f(this.locAlpha, alpha);
    gl.uniform2f(this.locUvScale, uvScale[0], uvScale[1]);
    gl.bindTexture(gl.TEXTURE_2D, tex || this.texWhite);
    gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
  }

  drawHero(c, isSelf, isHighContrast, alpha = 1.0) {
    const skin = SKIN_MAP[c.skinId] ?? SKINS[0];
    const teamColor = c.team ? TEAMS[c.team].color : null;
    const flash = c.hitFlashTimer > 0;
    const pCol = flash ? '#ffffff' : skin.primaryColor;
    const sCol = flash ? '#ffffff' : skin.secondaryColor;
    const eCol = flash ? '#ffffff' : (teamColor ?? skin.emissiveColor);
    const rimCol = teamColor ?? skin.emissiveColor;
    const eInt = flash ? 1.5 : 0.9;

    const rotY = -c.aimAngle;
    const dashTilt = c.dashTimer > 0 ? -0.28 : 0;
    const speed = Math.hypot(c.vx, c.vz);
    const stride = c.dashTimer > 0 ? 0.55 : speed > 0.8 ? Math.sin(this.time * 13) * 0.52 : 0;
    const bob = speed > 0.8 ? Math.abs(Math.sin(this.time * 13)) * 0.08 : Math.sin(this.time * 3) * 0.025;
    const cosA = Math.cos(c.aimAngle), sinA = Math.sin(c.aimAngle);
    const rightX = -sinA, rightZ = cosA;

    
    if (isHighContrast || isSelf || c.team) {
      if (isHighContrast) {
        this.drawShape(this.geo.thickRing, c.x, 0.03, c.z, 0, 0, 1.18, 1, 1.18, '#020617', '#020617', 0.2);
      }
      this.drawShape(this.geo.ring, c.x, 0.05, c.z, 0, 0, 1.02, 1, 1.02, eCol, eCol, isHighContrast ? 0.65 : 1.0);
    }

    
    if (c.regenTimer > 0) {
      const rp = 1.45 + Math.sin(this.time * 7) * 0.12;
      this.drawShape(this.geo.ring, c.x, 0.07, c.z, this.time * 2, 0, rp, 1, rp, '#00ff9d', '#00ff9d', 1.3);
    }

    
    if (c.overdriveTimer > 0) {
      this.drawShape(this.geo.ring, c.x, 0.09, c.z, -this.time * 4, 0, 1.35, 1, 1.35, '#ffd700', '#ffd700', 1.4);
    }

    
    this.drawShape(this.geo.cyl, c.x + rightX * 0.22, 0.34, c.z + rightZ * 0.22, rotY, stride, 0.22, 0.62, 0.22, sCol, '#000000', 0, null, [1, 1], rimCol, 0.35, alpha);
    this.drawShape(this.geo.cyl, c.x - rightX * 0.22, 0.34, c.z - rightZ * 0.22, rotY, -stride, 0.22, 0.62, 0.22, sCol, '#000000', 0, null, [1, 1], rimCol, 0.35, alpha);

    
    this.drawShape(this.geo.torso, c.x, 0.96 + bob, c.z, rotY, dashTilt, 0.72, 0.78, 0.66, pCol, '#000000', 0, null, [1, 1], rimCol, 0.65, alpha);
    this.drawShape(this.geo.sphere, c.x + cosA * 0.28, 1.02 + bob, c.z + sinA * 0.28, rotY, 0, 0.26, 0.26, 0.26, eCol, eCol, eInt, null, [1, 1], '#ffffff', 0.4, alpha);

    
    this.drawShape(this.geo.sphere, c.x + rightX * 0.44, 1.2 + bob, c.z + rightZ * 0.44, rotY, 0, 0.36, 0.32, 0.36, sCol, eCol, 0.22, null, [1, 1], rimCol, 0.7, alpha);
    this.drawShape(this.geo.sphere, c.x - rightX * 0.44, 1.2 + bob, c.z - rightZ * 0.44, rotY, 0, 0.36, 0.32, 0.36, sCol, eCol, 0.22, null, [1, 1], rimCol, 0.7, alpha);

    
    const bx = c.x - cosA * 0.34, bz = c.z - sinA * 0.34;
    this.drawShape(this.geo.cyl, bx + rightX * 0.16, 1.05 + bob, bz + rightZ * 0.16, rotY, dashTilt, 0.18, 0.46, 0.18, sCol, '#000000', 0, null, [1, 1], rimCol, 0.3, alpha);
    this.drawShape(this.geo.cyl, bx - rightX * 0.16, 1.05 + bob, bz - rightZ * 0.16, rotY, dashTilt, 0.18, 0.46, 0.18, sCol, '#000000', 0, null, [1, 1], rimCol, 0.3, alpha);
    if (c.dashTimer > 0) {
      this.drawShape(this.geo.cone, bx - cosA * 0.22, 0.85, bz - sinA * 0.22, rotY, Math.PI / 2, 0.32, 0.75, 0.32, '#00f0ff', '#00f0ff', 1.6);
    }

    
    this.drawShape(this.geo.sphere, c.x, 1.58 + bob, c.z, rotY, dashTilt, 0.62, 0.56, 0.62, pCol, '#000000', 0, null, [1, 1], rimCol, 0.8, alpha);
    this.drawShape(this.geo.sphere, c.x + cosA * 0.17, 1.6 + bob, c.z + sinA * 0.17, rotY, dashTilt, 0.46, 0.22, 0.48, eCol, eCol, eInt, null, [1, 1], '#ffffff', 0.5, alpha);
    this.drawShape(this.geo.cone, c.x - cosA * 0.1 + rightX * 0.24, 1.88 + bob, c.z - sinA * 0.1 + rightZ * 0.24, rotY, -0.25, 0.1, 0.32, 0.1, eCol, eCol, 0.85, null, [1, 1], rimCol, 0.3, alpha);

    
    const recoil = this.recoilMap.get(c.id) ?? 0;
    const wDist = 0.66 - recoil * 0.18;
    const wx = c.x + cosA * wDist + rightX * 0.26;
    const wz = c.z + sinA * wDist + rightZ * 0.26;
    const wLen = c.weaponId === 'railjack' ? 1.32 : c.weaponId === 'breacher' ? 0.85 : 1.0;
    this.drawShape(this.geo.cyl, wx, 0.98 + bob, wz, rotY, Math.PI / 2, 0.18, wLen, 0.18, sCol, skin.weaponTrimColor, 0.55, null, [1, 1], rimCol, 0.5, alpha);
    this.drawShape(this.geo.sphere, wx + cosA * (wLen * 0.48), 0.98 + bob, wz + sinA * (wLen * 0.48), 0, 0, 0.16, 0.16, 0.16, eCol, eCol, 1.25);

    
    const shieldCount = c.orbitShields ?? 0;
    for (let i = 0; i < shieldCount; i++) {
      const ang = this.time * 2.8 + (i * Math.PI * 2) / Math.max(1, shieldCount);
      const sx = c.x + Math.cos(ang) * 1.32;
      const sz = c.z + Math.sin(ang) * 1.32;
      if (isHighContrast) {
        this.drawShape(this.geo.hex, sx, 1.05, sz, -ang, 0, 0.62, 0.86, 0.16, '#020617', '#020617', 0.2);
      }
      this.drawShape(this.geo.hex, sx, 1.05, sz, -ang, 0, 0.54, 0.78, 0.14, '#00f0ff', '#00f0ff', 1.25, null, [1, 1], '#ffffff', 0.7, 0.88);
    }

    
    if (c.isCrown) {
      this.drawShape(this.geo.hex, c.x, 2.15 + Math.sin(this.time * 4) * 0.08, c.z, this.time * 2.5, 0, 0.42, 0.22, 0.42, '#ffd700', '#ffaa00', 1.35);
      this.drawShape(this.geo.cone, c.x, 2.34 + Math.sin(this.time * 4) * 0.08, c.z, this.time * 2.5, 0, 0.36, 0.22, 0.36, '#ffd700', '#ffd700', 1.4);
    }
    if (c.droneTimer > 0) {
      const dx = c.x + Math.cos(this.time * 2.6) * 1.2;
      const dz = c.z + Math.sin(this.time * 2.6) * 1.2;
      this.drawShape(this.geo.sphere, dx, 2.0 + Math.sin(this.time * 4) * 0.1, dz, this.time * 4, 0, 0.38, 0.32, 0.38, '#00ff9d', '#00ff9d', 1.3);
    }
  }

  renderWorld(state, selfUnit) {
    const gl = this.gl;
    const mapDef = this.mapDef;
    const theme = mapDef.theme;
    const mTex = this.ensureMapTextures(mapDef);
    const sky = hexToRgb(theme.sky);
    const fog = hexToRgb(theme.fog);

    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(sky[0], sky[1], sky[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    gl.useProgram(this.meshProg);
    this.locVP = gl.getUniformLocation(this.meshProg, 'uVP');
    this.locModel = gl.getUniformLocation(this.meshProg, 'uModel');
    this.locColor = gl.getUniformLocation(this.meshProg, 'uColor');
    this.locEmissive = gl.getUniformLocation(this.meshProg, 'uEmissive');
    this.locEmissiveInt = gl.getUniformLocation(this.meshProg, 'uEmissiveInt');
    this.locRimColor = gl.getUniformLocation(this.meshProg, 'uRimColor');
    this.locRimPower = gl.getUniformLocation(this.meshProg, 'uRimPower');
    this.locAlpha = gl.getUniformLocation(this.meshProg, 'uAlpha');
    this.locUvScale = gl.getUniformLocation(this.meshProg, 'uUvScale');
    this.locAmbient = gl.getUniformLocation(this.meshProg, 'uAmbient');
    this.locFogColor = gl.getUniformLocation(this.meshProg, 'uFogColor');
    this.locCamPos = gl.getUniformLocation(this.meshProg, 'uCamPos');

    gl.uniformMatrix4fv(this.locVP, false, this.vpMatrix);
    gl.uniform3f(this.locAmbient, theme.ambientLight[0], theme.ambientLight[1], theme.ambientLight[2]);
    gl.uniform3f(this.locFogColor, fog[0], fog[1], fog[2]);
    gl.uniform3f(this.locCamPos, this.camPos[0], this.camPos[1], this.camPos[2]);
    gl.activeTexture(gl.TEXTURE0);

    
    const floorSize = ARENA_HALF_SIZE * 2;
    this.drawShape(this.geo.cube, 0, -0.25, 0, 0, 0, floorSize, 0.5, floorSize, '#ffffff', '#000000', 0, mTex.floor, [16, 16]);

    
    const wt = 1.4;
    this.drawShape(this.geo.cube, 0, 1.5, -ARENA_HALF_SIZE - wt / 2, 0, 0, floorSize + wt * 2, 3, wt, '#ffffff', theme.wallAccent, 0.25, mTex.wall, [16, 1]);
    this.drawShape(this.geo.cube, 0, 1.5, ARENA_HALF_SIZE + wt / 2, 0, 0, floorSize + wt * 2, 3, wt, '#ffffff', theme.wallAccent, 0.25, mTex.wall, [16, 1]);
    this.drawShape(this.geo.cube, -ARENA_HALF_SIZE - wt / 2, 1.5, 0, 0, 0, wt, 3, floorSize, '#ffffff', theme.wallAccent, 0.25, mTex.wall, [16, 1]);
    this.drawShape(this.geo.cube, ARENA_HALF_SIZE + wt / 2, 1.5, 0, 0, 0, wt, 3, floorSize, '#ffffff', theme.wallAccent, 0.25, mTex.wall, [16, 1]);

    
    for (let i = 0; i < SKYLINE_TOWERS.length; i++) {
      const [tx, tz, tw, th, td] = SKYLINE_TOWERS[i];
      const sc = theme.skylineColors[i % theme.skylineColors.length];
      const sg = theme.skylineGlow[i % theme.skylineGlow.length];
      this.drawShape(this.geo.hex, tx, th * 0.4 - 4, tz, 0.3, 0, tw, th, td, sc, '#000000', 0);
      this.drawShape(this.geo.ring, tx, th * 0.85 - 4, tz, 0, 0, tw * 0.58, 1, td * 0.58, sg, sg, 0.9);
    }

    
    for (const box of mapDef.obstacles) {
      if (box.shape === 'pillar') {
        this.drawShape(this.geo.hex, box.x, box.height / 2, box.z, 0.26, 0, box.width, box.height, box.depth, '#ffffff', '#000000', 0, mTex.wall);
        this.drawShape(this.geo.hex, box.x, box.height + 0.14, box.z, 0.26, 0, box.width * 0.75, 0.24, box.depth * 0.75, box.emissive, box.emissive, 1.15);
      } else {
        this.drawShape(this.geo.cube, box.x, box.height / 2, box.z, 0, 0, box.width, box.height, box.depth, '#ffffff', '#000000', 0, mTex.wall);
        this.drawShape(this.geo.cube, box.x, box.height - 0.1, box.z, 0, 0, box.width + 0.12, 0.16, box.depth + 0.12, box.emissive, box.emissive, 1.1);
      }
    }

    
    for (const pad of mapDef.jumpPads) {
      this.drawShape(this.geo.cyl, pad.x, 0.08, pad.z, 0, 0, pad.radius * 1.9, 0.16, pad.radius * 1.9, '#0f172a', '#00ff9d', 0.3);
      this.drawShape(this.geo.ring, pad.x, 0.22 + Math.sin(this.time * 5) * 0.06, pad.z, this.time * 2, 0, pad.radius, 1, pad.radius, '#00ff9d', '#00ff9d', 1.3);
    }

    
    for (const z of state.captureZones ?? []) {
      const activeTeam = z.owner ?? z.risingTeam;
      const zCol = z.contested ? '#ffffff' : activeTeam ? TEAMS[activeTeam].color : '#94a3b8';
      
      if (mapDef.highContrastUI) {
        this.drawShape(this.geo.thickRing, z.x, 0.03, z.z, 0, 0, z.radius + 0.22, 1, z.radius + 0.22, '#020617', '#020617', 0.15);
      }
      this.drawShape(this.geo.ring, z.x, 0.06, z.z, 0, 0, z.radius, 1, z.radius, zCol, zCol, z.contested ? 1.4 : 0.95);

      
      this.drawShape(this.geo.hex, z.x, 0.18, z.z, 0, 0, 1.5, 0.36, 1.5, '#1e293b', zCol, 0.35);
      this.drawShape(this.geo.cyl, z.x, 2.3, z.z, 0, 0, 0.14, 4.4, 0.14, '#cbd5e1', '#000000', 0);

      
      if (z.progress > 0.03 && activeTeam) {
        const flagY = 0.75 + z.progress * 3.2;
        const fCol = TEAMS[activeTeam].color;
        this.drawShape(this.geo.cube, z.x + 0.65, flagY, z.z, Math.sin(this.time * 5) * 0.15, 0, 1.25, 0.68, 0.12, fCol, fCol, 1.15);
      }

      
      if (z.owner && z.turret && z.turret.hp > 0) {
        const tCol = TEAMS[z.owner].color;
        const tx = z.x + 1.45, tz = z.z;
        this.drawShape(this.geo.cyl, tx, 0.45, tz, 0, 0, 0.85, 0.9, 0.85, '#1e293b', tCol, 0.3);
        this.drawShape(this.geo.sphere, tx, 1.05, tz, -z.turret.aimAngle, 0, 0.65, 0.56, 0.65, tCol, tCol, 0.85);
        this.drawShape(
          this.geo.cyl,
          tx + Math.cos(z.turret.aimAngle) * 0.5,
          1.05,
          tz + Math.sin(z.turret.aimAngle) * 0.5,
          -z.turret.aimAngle,
          Math.PI / 2,
          0.16,
          0.85,
          0.16,
          '#e2e8f0',
          tCol,
          0.5,
        );
      }
    }

    
    for (const pk of state.pickups ?? []) {
      const col = POWERUP_COLORS[pk.kind] ?? '#00f0ff';
      
      this.drawShape(this.geo.hex, pk.x, 0.06, pk.z, 0, 0, 1.4, 0.12, 1.4, '#0f172a', col, pk.active ? 0.55 : 0.15);

      if (pk.active) {
        const y = 0.85 + Math.sin(this.time * 3.6) * 0.16;
        if (pk.kind === 'orbit_shield') {
          
          for (let i = 0; i < 3; i++) {
            const a = this.time * 2.5 + (i * Math.PI * 2) / 3;
            this.drawShape(this.geo.hex, pk.x + Math.cos(a) * 0.48, y, pk.z + Math.sin(a) * 0.48, -a, 0, 0.34, 0.48, 0.12, col, col, 1.3);
          }
        } else if (pk.kind === 'pulse_nova') {
          this.drawShape(this.geo.ring, pk.x, y, pk.z, this.time * 3, 0.4, 0.72, 1, 0.72, col, col, 1.4);
          this.drawShape(this.geo.sphere, pk.x, y, pk.z, 0, 0, 0.46, 0.46, 0.46, '#ffffff', col, 1.3);
        } else if (pk.kind === 'overdrive') {
          this.drawShape(this.geo.cone, pk.x, y + 0.16, pk.z, this.time * 3, 0, 0.6, 0.55, 0.6, col, col, 1.4);
          this.drawShape(this.geo.cone, pk.x, y - 0.18, pk.z, -this.time * 3, Math.PI, 0.6, 0.55, 0.6, col, col, 1.4);
        } else if (pk.kind === 'holo_decoy') {
          this.drawShape(this.geo.sphere, pk.x, y + 0.18, pk.z, this.time * 2, 0, 0.48, 0.48, 0.48, col, col, 1.3, null, [1, 1], '#ffffff', 0.6, 0.8);
          this.drawShape(this.geo.torso, pk.x, y - 0.2, pk.z, this.time * 2, 0, 0.5, 0.46, 0.5, col, col, 1.1, null, [1, 1], '#ffffff', 0.6, 0.75);
        } else {
          this.drawShape(this.geo.sphere, pk.x, y, pk.z, this.time * 2, 0, 0.6, 0.6, 0.6, col, col, 1.35);
          this.drawShape(this.geo.ring, pk.x, 0.14, pk.z, 0, 0, 1.15, 1, 1.15, col, col, 1.1);
        }
        
        if (pk.readyPulseTimer > 0) {
          const beamAlpha = Math.min(0.65, pk.readyPulseTimer * 0.55);
          this.drawShape(this.geo.cyl, pk.x, 5.5, pk.z, this.time * 3, 0, 0.9, 11.0, 0.9, col, col, 1.5, null, [1, 1], '#ffffff', 0, beamAlpha);
        }
      } else {
        
        const prog = Math.max(0.08, 1 - pk.respawnTimer / (pk.maxRespawn || 14));
        this.drawShape(this.geo.ring, pk.x, 0.12, pk.z, this.time * 1.5, 0, 0.35 + prog * 0.85, 1, 0.35 + prog * 0.85, col, col, 0.45);
      }
    }

    
    for (const dec of state.decoys ?? []) {
      this.drawHero(
        {
          id: dec.id, team: dec.team, skinId: dec.skinId, x: dec.x, z: dec.z, vx: dec.vx, vz: dec.vz,
          aimAngle: dec.aimAngle, weaponId: 'vanguard', dashTimer: 0, hitFlashTimer: 0, orbitShields: 0,
          regenTimer: 0, overdriveTimer: 0, droneTimer: 0, isCrown: false,
        },
        false,
        mapDef.highContrastUI,
        0.52,
      );
    }

    
    for (const c of state.combatants) {
      if (!c.alive) continue;
      if (selfUnit && !canUnitSeeTarget(selfUnit, c, mapDef)) continue;
      const isSelf = c.id === state.selfId;
      const alpha = c.inStealth ? 0.52 : 1.0;
      this.drawHero(c, isSelf, mapDef.highContrastUI, alpha);
    }

    
    for (const st of mapDef.stealthZones) {
      if (st.kind === 'foliage') {
        
        for (let i = 0; i < 5; i++) {
          const a = (i * Math.PI * 2) / 5 + 0.3;
          const ox = i === 0 ? 0 : Math.cos(a) * (st.radius * 0.48);
          const oz = i === 0 ? 0 : Math.sin(a) * (st.radius * 0.48);
          const sway = Math.sin(this.time * 2.2 + i) * 0.08;
          this.drawShape(this.geo.cone, st.x + ox, 0.95, st.z + oz, i, sway, 2.3, 1.9, 2.3, '#065f46', '#00ff9d', 0.38, null, [1, 1], '#00ff9d', 0.4, 0.72);
        }
      } else if (st.kind === 'steam') {
        
        this.drawShape(this.geo.ring, st.x, 0.06, st.z, 0, 0, st.radius * 0.88, 1, st.radius * 0.88, '#fbbf24', '#ff7b00', 0.55);
        for (let i = 0; i < 4; i++) {
          const a = (i * Math.PI) / 2 + this.time * 0.4;
          const ox = Math.cos(a) * (st.radius * 0.35);
          const oz = Math.sin(a) * (st.radius * 0.35);
          const sy = 0.8 + ((this.time * 0.7 + i * 0.4) % 1.2);
          this.drawShape(this.geo.sphere, st.x + ox, sy, st.z + oz, 0, 0, 2.6, 1.8, 2.6, '#f1f5f9', '#fed7aa', 0.25, null, [1, 1], '#ffffff', 0.2, 0.46);
        }
      } else {
        
        this.drawShape(this.geo.ring, st.x, 0.06, st.z, 0, 0, st.radius * 0.9, 1, st.radius * 0.9, '#0284c7', '#38bdf8', 0.65);
        for (let i = 0; i < 4; i++) {
          const a = (i * Math.PI) / 2 - this.time * 0.35;
          const ox = Math.cos(a) * (st.radius * 0.4);
          const oz = Math.sin(a) * (st.radius * 0.4);
          this.drawShape(this.geo.sphere, st.x + ox, 1.0 + Math.sin(this.time * 2 + i) * 0.15, st.z + oz, 0, 0, 2.5, 1.6, 2.5, '#7dd3fc', '#38bdf8', 0.35, null, [1, 1], '#ffffff', 0.35, 0.48);
        }
      }
    }

    
    for (const p of state.projectiles) {
      const ang = -Math.atan2(p.vz, p.vx);
      if (mapDef.highContrastUI) {
        this.drawShape(this.geo.cyl, p.x, 0.95, p.z, ang, Math.PI / 2, 0.24, 0.85, 0.24, '#020617', '#020617', 0.2);
      }
      this.drawShape(this.geo.cyl, p.x, 0.95, p.z, ang, Math.PI / 2, 0.16, 0.78, 0.16, '#ffffff', p.color, 1.5);
    }
    for (const sw of this.shockwaves) {
      const a = Math.max(0.05, sw.life / sw.maxLife);
      this.drawShape(this.geo.thickRing, sw.x, 0.2, sw.z, 0, 0, sw.r, 1, sw.r, sw.color, sw.color, 1.5, null, [1, 1], '#ffffff', 0, a * 0.85);
    }
    for (const orb of state.orbitals) {
      if (orb.detonated) {
        this.drawShape(this.geo.cyl, orb.x, 6, orb.z, this.time * 5, 0, 2.2, 12, 2.2, '#ffffff', '#ff2a85', 1.6);
      } else {
        const s = orb.radius * (0.9 + Math.sin(this.time * 18) * 0.1);
        this.drawShape(this.geo.thickRing, orb.x, 0.12, orb.z, 0, 0, s, 1, s, '#ff2a85', '#ff2a85', 1.4);
      }
    }
    for (const pt of this.particles) {
      const s = pt.size * Math.max(0.2, pt.life / pt.maxLife);
      this.drawShape(this.geo.sphere, pt.x, pt.y, pt.z, 0, 0, s, s, s, pt.color, pt.color, 1.2);
    }
  }

  renderFrame(state, dt) {
    this.time += dt;
    this.quality.recordFrame(dt);
    if (state.mapId && state.mapId !== this.currentMapId) {
      this.setMap(state.mapId);
    }

    for (const [id, r] of this.recoilMap) {
      const next = Math.max(0, r - dt * 5.0);
      if (next <= 0) this.recoilMap.delete(id);
      else this.recoilMap.set(id, next);
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) { this.particles.splice(i, 1); continue; }
      pt.vy -= 15 * dt; pt.x += pt.vx * dt; pt.y = Math.max(0.08, pt.y + pt.vy * dt); pt.z += pt.vz * dt;
    }
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life -= dt;
      if (sw.life <= 0) { this.shockwaves.splice(i, 1); continue; }
      sw.r = sw.maxR * (1 - sw.life / sw.maxLife);
    }
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life -= dt; ft.y += 1.6 * dt;
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }

    const selfUnit = state.combatants.find((c) => c.id === state.selfId) ?? null;
    if (selfUnit) {
      const lookAhead = 2.4;
      const aimX = Math.cos(selfUnit.aimAngle) * lookAhead;
      const aimZ = Math.sin(selfUnit.aimAngle) * lookAhead;
      const b = Math.min(1, dt * 9);
      this.camTarget[0] += (selfUnit.x + aimX - this.camTarget[0]) * b;
      this.camTarget[2] += (selfUnit.z + aimZ - this.camTarget[2]) * b;
      this.camPos[0] += (selfUnit.x + aimX * 0.65 - this.camPos[0]) * b;
      this.camPos[2] += (selfUnit.z + 14.0 + aimZ * 0.4 - this.camPos[2]) * b;
    } else {
      this.camTarget[0] = Math.sin(this.time * 0.2) * 9;
      this.camTarget[2] = Math.cos(this.time * 0.2) * 9;
      this.camPos[0] = this.camTarget[0];
      this.camPos[2] = this.camTarget[2] + 19;
    }

    this.shakeAmount = Math.max(0, this.shakeAmount - dt * 2.4);
    const sx = (Math.random() - 0.5) * this.shakeAmount;
    const sz = (Math.random() - 0.5) * this.shakeAmount;
    const eye = [this.camPos[0] + sx, 21.5, this.camPos[2] + sz];

    const aspect = (this.glCanvas.width || 1) / (this.glCanvas.height || 1);
    mat4Perspective(this.projMatrix, (48 * Math.PI) / 180, aspect, 0.5, 180);
    mat4LookAt(this.viewMatrix, eye, this.camTarget, [0, 1, 0]);
    mat4Mul(this.vpMatrix, this.projMatrix, this.viewMatrix);

    const gl = this.gl;
    if (this.quality.bloomEnabled && !this.mapDef.highContrastUI) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.sceneFBO.fbo);
      gl.viewport(0, 0, this.sceneFBO.width, this.sceneFBO.height);
      this.renderWorld(state, selfUnit);

      gl.disable(gl.DEPTH_TEST);
      gl.useProgram(this.blurProg);
      gl.bindVertexArray(this.quad.vao);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomFBO1.fbo);
      gl.viewport(0, 0, this.bloomFBO1.width, this.bloomFBO1.height);
      gl.bindTexture(gl.TEXTURE_2D, this.sceneFBO.tex);
      gl.uniform2f(gl.getUniformLocation(this.blurProg, 'uDir'), 1.8, 0.0);
      gl.uniform1f(gl.getUniformLocation(this.blurProg, 'uThreshold'), 0.72);
      gl.drawArrays(gl.TRIANGLES, 0, 6);

      gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomFBO2.fbo);
      gl.bindTexture(gl.TEXTURE_2D, this.bloomFBO1.tex);
      gl.uniform2f(gl.getUniformLocation(this.blurProg, 'uDir'), 0.0, 1.8);
      gl.uniform1f(gl.getUniformLocation(this.blurProg, 'uThreshold'), 0.0);
      gl.drawArrays(gl.TRIANGLES, 0, 6);

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, this.glCanvas.width, this.glCanvas.height);
      gl.useProgram(this.compProg);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.sceneFBO.tex);
      gl.uniform1i(gl.getUniformLocation(this.compProg, 'uScene'), 0);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.bloomFBO2.tex);
      gl.uniform1i(gl.getUniformLocation(this.compProg, 'uBloom'), 1);
      gl.uniform1f(gl.getUniformLocation(this.compProg, 'uIntensity'), 0.55);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    } else {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, this.glCanvas.width, this.glCanvas.height);
      this.renderWorld(state, selfUnit);
    }

    this.renderOverlay2D(state, selfUnit);
  }

  renderOverlay2D(state, selfUnit) {
    const ctx = this.ctx2d;
    const w = this.cssWidth || window.innerWidth;
    const h = this.cssHeight || window.innerHeight;
    const highContrast = this.mapDef.highContrastUI;
    ctx.clearRect(0, 0, w, h);

    
    if (selfUnit && selfUnit.alive) {
      const p0 = projectPoint(this.vpMatrix, selfUnit.x, 0.98, selfUnit.z, w, h);
      const p1 = projectPoint(
        this.vpMatrix,
        selfUnit.x + Math.cos(selfUnit.aimAngle) * 7.5,
        0.98,
        selfUnit.z + Math.sin(selfUnit.aimAngle) * 7.5,
        w,
        h,
      );
      ctx.strokeStyle = highContrast ? 'rgba(2, 132, 199, 0.55)' : 'rgba(0, 240, 255, 0.32)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    
    ctx.textAlign = 'center';
    for (const z of state.captureZones ?? []) {
      const pt = projectPoint(this.vpMatrix, z.x, 4.7, z.z, w, h);
      const col = z.contested ? '#ffffff' : z.owner ? TEAMS[z.owner].color : '#cbd5e1';
      ctx.fillStyle = 'rgba(2, 6, 23, 0.86)';
      ctx.strokeStyle = col;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = col;
      ctx.font = '900 13px system-ui, sans-serif';
      ctx.fillText(z.id, pt.x, pt.y + 4);

      if (z.progress > 0 && z.progress < 1) {
        ctx.fillStyle = 'rgba(2, 6, 23, 0.85)';
        ctx.fillRect(pt.x - 22, pt.y + 16, 44, 5);
        ctx.fillStyle = col;
        ctx.fillRect(pt.x - 21, pt.y + 17, 42 * z.progress, 3);
      }
      if (z.owner && z.turret && z.turret.hp > 0) {
        const tp = projectPoint(this.vpMatrix, z.x + 1.45, 1.85, z.z, w, h);
        ctx.fillStyle = '#020617';
        ctx.fillRect(tp.x - 18, tp.y, 36, 5);
        ctx.fillStyle = TEAMS[z.owner].color;
        ctx.fillRect(tp.x - 17, tp.y + 1, 34 * (z.turret.hp / z.turret.maxHp), 3);
      }
    }

    
    for (const c of state.combatants) {
      if (!c.alive) continue;
      if (selfUnit && !canUnitSeeTarget(selfUnit, c, this.mapDef)) continue;
      const pt = projectPoint(this.vpMatrix, c.x, 2.45, c.z, w, h);
      if (pt.x < -80 || pt.x > w + 80 || pt.y < -60 || pt.y > h + 60) continue;

      const isSelf = c.id === state.selfId;
      const teamCol = c.team ? TEAMS[c.team].color : null;
      const label = (c.inStealth ? '👁 ' : '') + (c.isCrown ? '👑 ' : '') + c.name;

      ctx.font = '800 12px system-ui, sans-serif';
      ctx.fillStyle = highContrast ? 'rgba(2, 6, 23, 0.92)' : 'rgba(2, 6, 23, 0.78)';
      ctx.fillRect(pt.x - 46, pt.y - 25, 92, 16);
      if (highContrast) {
        ctx.strokeStyle = '#020617';
        ctx.lineWidth = 2;
        ctx.strokeRect(pt.x - 46, pt.y - 25, 92, 16);
      }
      ctx.fillStyle = isSelf ? '#00f0ff' : teamCol ?? (c.isCrown ? '#ffd700' : '#f8fafc');
      ctx.fillText(label, pt.x, pt.y - 13);

      
      ctx.fillStyle = '#020617';
      ctx.fillRect(pt.x - 30, pt.y - 8, 60, 8);
      ctx.fillStyle = isSelf ? '#00ff9d' : teamCol ?? '#ff2a85';
      ctx.fillRect(pt.x - 28, pt.y - 6, Math.max(0, 56 * (c.hp / c.maxHp)), 4);
      if (c.shield > 0) {
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(pt.x - 28, pt.y - 1, Math.max(0, 56 * (c.shield / c.maxShield)), 2);
      }
    }

    
    for (const ft of this.floatingTexts) {
      const pt = projectPoint(this.vpMatrix, ft.x, ft.y, ft.z, w, h);
      ctx.globalAlpha = Math.min(1, ft.life * 1.5);
      ctx.font = `900 ${ft.size}px system-ui, sans-serif`;
      ctx.strokeStyle = '#020617';
      ctx.lineWidth = 4;
      ctx.strokeText(ft.text, pt.x, pt.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, pt.x, pt.y);
    }
    ctx.globalAlpha = 1;
  }

  projectToScreen(x, y, z) {
    return projectPoint(this.vpMatrix, x, y, z, this.cssWidth || window.innerWidth, this.cssHeight || window.innerHeight);
  }
}
