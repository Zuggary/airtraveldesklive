import * as T from 'three';
import {squashAmount, squashScale} from './mods/lib/departure.js';
import {drawPaper} from './wrap.js';
import {buildTagAtlasCanvas} from './tagatlas.js';
import {flagIdFor} from './flagid.js';
import {rules, reachParcel} from './logic.js';

const POOL = 40;
export const layout = {
  beltY: 1.0, beltZ: 0, beltHalfZ: .62,
  parcel: [1.0, .8, .9],
  sleigh: new T.Vector3(2.6, 0, -3.3), sleighMouth: new T.Vector3(2.4, 1.9, -3.2),
  bin: new T.Vector3(2.8, .4, 2.5),
  plane: new T.Vector3(5.5, 2.2, -11)
};

function merge(parts) {
  const pos = [], nor = [], col = [], c = new T.Color(), nm = new T.Matrix3();
  for (const {geo, m, color} of parts) {
    const g = (geo.index ? geo.toNonIndexed() : geo.clone()).applyMatrix4(m);
    if (!g.attributes.normal) g.computeVertexNormals();
    c.set(color);
    const p = g.attributes.position.array, n = g.attributes.normal.array;
    for (let i = 0; i < p.length; i++) { pos.push(p[i]); nor.push(n[i]); }
    for (let i = 0; i < p.length / 3; i++) col.push(c.r, c.g, c.b);
    g.dispose();
  }
  const out = new T.BufferGeometry();
  out.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  out.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  return out;
}
const M = (x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, ry = 0, rx = 0, rz = 0) =>
  new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), new T.Vector3(sx, sy, sz));
const box = new T.BoxGeometry(), cone = new T.ConeGeometry(.5, 1, 7), cyl = new T.CylinderGeometry(.5, .5, 1, 10);

function sleighShape() {
  const s = new T.Shape();
  s.moveTo(-2.0, 1.49);
  s.bezierCurveTo(-2.25, 1.94, -1.84, 2.18, -1.67, 1.86);
  s.bezierCurveTo(-1.43, 1.23, -.88, 1.16, -.4, 1.22);
  s.bezierCurveTo(.5, 1.24, .74, 1.52, 1.08, 2.0);
  s.bezierCurveTo(1.36, 2.38, 1.75, 2.29, 1.68, 1.96);
  s.lineTo(1.48, .88); s.quadraticCurveTo(.12, .56, -1.35, .90); s.closePath();
  return new T.ExtrudeGeometry(s, {depth: .12, bevelEnabled: false, curveSegments: 4});
}

function staticWorld(paint) {
  const P = [], add = (geo, m, color) => P.push({geo, m, color});
  add(new T.PlaneGeometry(80, 60), M(0, 0, -10, 1, 1, 1, 0, -Math.PI / 2), '#dfe8f0');
  add(box, M(.5, -.05, 0, 18, .2, 4.2), '#6f7d8c');
  for (const z of [-.7, .7]) add(box, M(-.5, .93, z, 16, .22, .12), '#3e4a57');
  for (let x = -8; x <= 7; x += 2.5) for (const z of [-.6, .6]) add(box, M(x, .45, z, .14, .9, .14), '#2d3640');
  for (const z of [-.95, .95]) add(box, M(0, 1.6, z, .3, 1.5, .25), '#8a2b2b');
  add(box, M(0, 2.42, 0, 1.4, .24, 2.3), '#a8322f');
  add(box, M(0, 2.6, 0, 1.0, .12, 1.9), '#d9b35b');
  const sg = sleighShape(), sp = layout.sleigh;
  for (const z of [-.73, .73]) add(sg, M(sp.x, sp.y, sp.z + z), '#aa282a');
  add(box, M(sp.x - .1, sp.y + .95, sp.z, 3.0, .12, 1.5), '#542d29');
  for (const z of [-.8, .8]) add(box, M(sp.x - .1, sp.y + .12, sp.z + z, 4.0, .08, .1), '#dba956');
  add(cyl, M(sp.x, .01, sp.z, 4.2, .02, 2.2), '#b9c6d3');
  const b = layout.bin;
  add(box, M(b.x, b.y, b.z, 1.6, .8, 1.2), '#425466');
  add(box, M(b.x, b.y + .42, b.z, 1.7, .08, 1.3), '#c43d3d');
  const {x: px, y: py, z: pz} = layout.plane;
  add(cyl, M(px, py, pz, 1.7, 9, 1.7, 0, 0, Math.PI / 2), paint.body);
  add(cone, M(px + 5.4, py, pz, 1.7, 1.8, 1.7, 0, 0, -Math.PI / 2), paint.body);
  add(cone, M(px - 5.2, py + .25, pz, 1.5, 1.6, 1.3, 0, 0, Math.PI / 2), paint.body);
  add(box, M(px + .5, py - .2, pz, 2.2, .18, 13), paint.accent);
  add(box, M(px - 4.6, py + 1.6, pz, 1.9, 2.4, .16, 0, 0, -.25), paint.accent);
  add(box, M(px - 4.6, py + .3, pz, 1.3, .12, 4.4), paint.accent);
  add(box, M(px, py - .9, pz, 7, .1, .3), paint.accent);
  for (const [x, z] of [[px + 3.6, pz], [px - .3, pz - 1.2], [px - .3, pz + 1.2]]) add(cyl, M(x, .35, z, .55, .55, .3, 0, Math.PI / 2), '#22262b');
  add(cyl, M(px, .01, pz, 11, .02, 6), '#c4d0dc');
  add(box, M(0, 4, -20, 34, 8, 1), '#4b3a33');
  add(box, M(0, 8.6, -20, 36, 1.2, 1.6), '#2b3542');
  add(box, M(-9, 3, -19.4, 7, 6, .2), '#2e2420');
  for (let i = 0; i < 14; i++) {
    const x = -24 + i * 3.6 + (i % 3) * .7, z = -16 + (i % 4) * 1.3, h = 2.6 + (i % 5) * .5;
    add(cone, M(x, h / 2 + .2, z, 1.4 + (i % 2) * .4, h, 1.4), i % 2 ? '#1f4a3a' : '#25543f');
    add(cone, M(x, h * .82 + .2, z, .9, h * .45, .9), '#eef4f8');
  }
  return merge(P);
}

function glowWorld() {
  const P = [], add = (geo, m, color) => P.push({geo, m, color});
  add(box, M(0, 2.28, 0, 1.5, .06, 2.0), '#ffe6a6');
  add(box, M(0, 1.115, 0, .44, .01, 1.2), '#ffd27a');
  for (const x of [-.95, .95]) add(box, M(x, 1.115, 0, .05, .01, 1.24), '#ff9f5a');
  for (let i = 0; i < 6; i++) add(box, M(-6 + i * 3.2, 6.2, -19.4, 1.6, 1.0, .1), '#ffcf86');
  for (let i = 0; i < 24; i++) add(new T.SphereGeometry(.09, 5, 4), M(-11 + i, 7.9 - Math.sin(i / 23 * Math.PI) * .7, -19.2),
    ['#ff5a4e', '#ffd25a', '#5cd7b7', '#7fc2ff'][i % 4]);
  return merge(P);
}

export function createScene(canvas, {atlas, atlasMeta, places = [], paint, mobile, reduced = false}) {
  const renderer = new T.WebGLRenderer({canvas, antialias: !mobile, powerPreference: 'high-performance'});
  renderer.outputColorSpace = T.SRGBColorSpace;
  const scene = new T.Scene();
  scene.background = new T.Color('#1d2c47');
  scene.fog = new T.Fog('#1d2c47', 18, 46);
  const camera = new T.PerspectiveCamera(40, 1, .5, 120);
  scene.add(new T.HemisphereLight('#cfe0ff', '#5a6170', 1.6));
  const sun = new T.DirectionalLight('#ffe2b8', 1.8); sun.position.set(4, 10, 7); scene.add(sun);

  scene.add(new T.Mesh(staticWorld(paint), new T.MeshLambertMaterial({vertexColors: true})));
  scene.add(new T.Mesh(glowWorld(), new T.MeshBasicMaterial({vertexColors: true, fog: false})));

  const bc = document.createElement('canvas'); bc.width = bc.height = 64;
  const bx = bc.getContext('2d'); bx.fillStyle = '#2a2f36'; bx.fillRect(0, 0, 64, 64);
  bx.fillStyle = '#3b424c'; bx.fillRect(0, 0, 10, 64);
  const beltTex = new T.CanvasTexture(bc); beltTex.wrapS = beltTex.wrapT = T.RepeatWrapping; beltTex.repeat.set(16, 1);
  beltTex.colorSpace = T.SRGBColorSpace;
  const belt = new T.Mesh(new T.PlaneGeometry(16, 1.3), new T.MeshLambertMaterial({map: beltTex}));
  belt.rotation.x = -Math.PI / 2; belt.position.set(-.5, 1.1, 0); scene.add(belt);

  const pc = document.createElement('canvas'); pc.width = pc.height = 256;
  const paperTex = new T.CanvasTexture(pc); paperTex.colorSpace = T.SRGBColorSpace;
  const roll = new T.Mesh(new T.CylinderGeometry(.22, .22, 1.9, 10), new T.MeshLambertMaterial({map: paperTex}));
  roll.rotation.x = Math.PI / 2; roll.position.set(0, 2.85, 0); scene.add(roll);

  const pgeo = new T.BoxGeometry(...layout.parcel);
  const raw = new T.InstancedMesh(pgeo, new T.MeshLambertMaterial({color: '#ffffff'}), POOL);
  const wrapped = new T.InstancedMesh(pgeo, new T.MeshLambertMaterial({map: paperTex}), POOL);
  const [pw, ph, pd] = layout.parcel;
  const ribbonGeo = merge([
    {geo: box, m: M(0, 0, 0, pw + .04, ph + .04, .18), color: '#ffe27a'},
    {geo: box, m: M(0, 0, 0, .18, ph + .04, pd + .04), color: '#ffe27a'}
  ]);
  const ribbons = new T.InstancedMesh(ribbonGeo, new T.MeshBasicMaterial({vertexColors: true, fog: false}), POOL);
  const colKraft = new T.Color('#b98b57'), colRushRaw = new T.Color('#f0c24b'), colGoldenRaw = new T.Color('#ffe066');
  const colWhite = new T.Color('#ffffff'), colRushWrap = new T.Color('#ffe484'), colGoldenWrap = new T.Color('#fff2a8');
  const colActiveGlow = new T.Color('#fff1c2'), tmpCol = new T.Color();
  for (const m of [raw, wrapped, ribbons]) { m.instanceMatrix.setUsage(T.DynamicDrawUsage); m.count = 0; m.frustumCulled = false; scene.add(m); }

  atlas.colorSpace = T.SRGBColorSpace; atlas.minFilter = T.LinearFilter; atlas.generateMipmaps = false;
  const [cw, ch] = atlasMeta.cell, [aw, ah] = atlasMeta.size;
  const tagAtlas = buildTagAtlasCanvas(atlas.image, atlasMeta, places);
  const tagTex = new T.CanvasTexture(tagAtlas.canvas);
  tagTex.colorSpace = T.SRGBColorSpace; tagTex.minFilter = T.LinearFilter; tagTex.generateMipmaps = false;
  const [tcw, tch] = tagAtlas.meta.cell, [taw, tah] = tagAtlas.meta.size;
  const tagGeo = new T.PlaneGeometry(1.52, 1.0);
  const cell = new T.InstancedBufferAttribute(new Float32Array(POOL * 2), 2); cell.setUsage(T.DynamicDrawUsage);
  tagGeo.setAttribute('cell', cell);
  const tagMat = new T.ShaderMaterial({
    uniforms: {map: {value: tagTex}, cellSize: {value: new T.Vector2(tcw / taw, tch / tah)}, inset: {value: new T.Vector2(.5 / tcw, .5 / tch)}},
    vertexShader: `attribute vec2 cell; uniform vec2 cellSize; uniform vec2 inset; varying vec2 vUv;
      void main(){ vec2 u = inset + uv * (1.0 - 2.0 * inset);
        vUv = vec2((cell.x + u.x) * cellSize.x, 1.0 - (cell.y + 1.0 - u.y) * cellSize.y);
        vec4 c = modelViewMatrix * instanceMatrix * vec4(0.,0.,0.,1.); float s = length(instanceMatrix[0].xyz);
        c.xy += position.xy * s; gl_Position = projectionMatrix * c; }`,
    fragmentShader: `uniform sampler2D map; varying vec2 vUv;
      void main(){ gl_FragColor = texture2D(map, vUv);
      #include <colorspace_fragment>
      }`
  });
  const tags = new T.InstancedMesh(tagGeo, tagMat, POOL);
  tags.instanceMatrix.setUsage(T.DynamicDrawUsage); tags.count = 0; tags.frustumCulled = false; scene.add(tags);

  const decalGeo = new T.PlaneGeometry(1.5, 1.0), decalUv0 = decalGeo.attributes.uv.array.slice();
  const decal = new T.Mesh(decalGeo, new T.MeshBasicMaterial({map: atlas}));
  decal.position.set(layout.plane.x - 4.7, layout.plane.y + 1.8, layout.plane.z + .1); decal.rotation.z = -.25; scene.add(decal);

  const SNOW = 420, sp = new Float32Array(SNOW * 3), seed = new Float32Array(SNOW);
  for (let i = 0; i < SNOW; i++) { sp[i * 3] = Math.random() * 30 - 15; sp[i * 3 + 1] = Math.random() * 12; sp[i * 3 + 2] = Math.random() * 18 - 12; seed[i] = Math.random(); }
  const snowGeo = new T.BufferGeometry();
  snowGeo.setAttribute('position', new T.BufferAttribute(sp, 3)); snowGeo.setAttribute('seed', new T.BufferAttribute(seed, 1));
  const snowMat = new T.ShaderMaterial({
    uniforms: {time: {value: 0}, scale: {value: 300}},
    vertexShader: `attribute float seed; uniform float time, scale;
      void main(){ vec3 p = position;
        p.y = mod(p.y - time * (.6 + seed * .5), 12.0);
        p.x += sin(time + seed * 9.0) * .2;
        vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_PointSize = .09 * scale / -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `void main(){ gl_FragColor = vec4(1.0, 1.0, 1.0, .85); }`,
    transparent: true, depthWrite: false
  });
  const snow = new T.Points(snowGeo, snowMat);
  snow.frustumCulled = false; scene.add(snow);
  let snowTime = 0;

  const tmp = new T.Object3D(), v = new T.Vector3();
  let snowShare = 1;

  function setPlace(place) {
    const ctx = pc.getContext('2d'); drawPaper(ctx, 256, place.wrap, place.motif); paperTex.needsUpdate = true;
    const n = atlasMeta.index[flagIdFor(place)] ?? 0, col = n % atlasMeta.cols, row = Math.floor(n / atlasMeta.cols);
    const u0 = (col * cw + .5) / aw, u1 = ((col + 1) * cw - .5) / aw;
    const vTop = 1 - (row * ch + .5) / ah, vBot = 1 - ((row + 1) * ch - .5) / ah;
    const uv = decalGeo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + decalUv0[i * 2] * (u1 - u0), vBot + decalUv0[i * 2 + 1] * (vTop - vBot));
    uv.needsUpdate = true;
  }

  function resize(w, h, dpr) {
    renderer.setPixelRatio(dpr); renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const portrait = h > w;
    const cx = portrait ? 1.55 : 1.3, half = portrait ? 4.65 : 8.5;
    const hfov = 2 * Math.atan(Math.tan(T.MathUtils.degToRad(camera.fov / 2)) * camera.aspect);
    const d = Math.max(9, half / Math.tan(hfov / 2));
    camera.position.set(cx, 1.2 + d * .62, d * .8);
    camera.lookAt(cx, portrait ? .2 : 1.2, portrait ? -4 : -3);
    snowMat.uniforms.scale.value = h * dpr / 2;
    camera.updateProjectionMatrix();
  }

  function placeParcel(p, g, now) {
    const [, ph] = layout.parcel;
    let x = p.x, y = layout.beltY + .1 + ph / 2, z = layout.beltZ, s = 1, sx = 1, sy = 1, sz = 1;
    const nowT = g.animT ?? g.t;
    const since = nowT - p.since;
    if (p.state === 'loaded') {
      const u = Math.min(1, since / .45), m = layout.sleighMouth;
      x = p.x + (m.x - p.x) * u; z = (m.z) * u; y = y + (m.y - y) * u + Math.sin(u * Math.PI) * 2.2; s = 1 - .5 * u * u;
      if (u >= 1) return null;
    } else if (p.state === 'rejected') {
      const u = Math.min(1, since / .4), b = layout.bin;
      x = p.x + (b.x - p.x) * u; z = b.z * u; y = y + (b.y + .3 - y) * u + Math.sin(u * Math.PI) * .8; s = 1 - .45 * u;
      if (u >= 1) return null;
    } else if (p.state === 'fell') {
      const u = Math.min(1, since / .6);
      x = p.x + u * 1.2; y = y - u * u * 2.2; s = 1 - u * .6;
      if (u >= 1) return null;
    }
    if (p.wrap && p.wrappedAt !== undefined) {
      const a = squashAmount(nowT - p.wrappedAt - .12) * 12;
      [sx, sy, sz] = squashScale(a);
    }
    return {x, y, z, s, sx, sy, sz};
  }

  function update(g, dt, now) {
    const beltStopped = g.over || g.paused || g.tutorial?.waiting;
    if (!reduced) beltTex.offset.x = (beltTex.offset.x - dt * (beltStopped ? 0 : g.speed ?? 2)) % 1;
    const activeP = reachParcel(g);
    const activeId = activeP && Math.abs(activeP.x) <= rules.hoodHalf ? activeP.id : -1;
    const glowMix = reduced ? .28 : .22 + .14 * (.5 + .5 * Math.sin(now * .008));
    let nr = 0, nw = 0, nt = 0, ng = 0;
    for (const p of g.parcels) {
      if (nr + nw >= POOL) break;
      const q = placeParcel(p, g, now);
      if (!q) continue;
      tmp.position.set(q.x, q.y, q.z); tmp.rotation.set(0, 0, 0);
      tmp.scale.set(q.s * q.sx, q.s * q.sy, q.s * q.sz); tmp.updateMatrix();
      const isGlow = p.state === 'belt' && p.id === activeId;
      if (p.wrap) {
        wrapped.setMatrixAt(nw, tmp.matrix);
        const base = p.golden ? colGoldenWrap : p.rush ? colRushWrap : colWhite;
        wrapped.setColorAt(nw, isGlow ? tmpCol.copy(base).lerp(colActiveGlow, glowMix) : base);
        nw++;
      } else {
        raw.setMatrixAt(nr, tmp.matrix);
        const base = p.golden ? colGoldenRaw : p.rush ? colRushRaw : colKraft;
        raw.setColorAt(nr, isGlow ? tmpCol.copy(base).lerp(colActiveGlow, glowMix) : base);
        nr++;
      }
      if ((p.rush || p.golden) && ng < POOL) ribbons.setMatrixAt(ng++, tmp.matrix);
      if (p.state === 'belt' && nt < POOL) {
        tmp.position.set(q.x, q.y + 1.02, q.z + .1); tmp.scale.setScalar(q.s); tmp.updateMatrix();
        tags.setMatrixAt(nt, tmp.matrix);
        const n = tagAtlas.meta.index[p.flag] ?? 0;
        cell.setXY(nt, n % tagAtlas.meta.cols, Math.floor(n / tagAtlas.meta.cols));
        nt++;
      }
    }
    raw.count = nr; wrapped.count = nw; ribbons.count = ng; tags.count = nt;
    for (const m of [raw, wrapped, ribbons, tags]) m.instanceMatrix.needsUpdate = true;
    if (raw.instanceColor) raw.instanceColor.needsUpdate = true;
    if (wrapped.instanceColor) wrapped.instanceColor.needsUpdate = true;
    cell.needsUpdate = true;
    snowTime += dt;
    snowMat.uniforms.time.value = snowTime;
    snowGeo.setDrawRange(0, reduced ? 0 : Math.floor(SNOW * snowShare));
    if (!reduced) roll.rotation.y += dt * (beltStopped ? 0 : 1.5);
    renderer.render(scene, camera);
  }

  function project(x, y, z, w, h) {
    v.set(x, y, z).project(camera);
    return [(v.x + 1) / 2 * w, (1 - v.y) / 2 * h];
  }

  return {renderer, setPlace, resize, update, project, setSnow: s => { snowShare = s; }, info: () => renderer.info.render};
}
