// Three.js scene for the Eclipse studio: Earth, Moon, Sun, stars, orbit, shadow cones.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Line2 } from 'three/examples/jsm/lines/Line2.js';
import { LineGeometry } from 'three/examples/jsm/lines/LineGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { ECL, SUN, moonPos, type V3 } from '../../physics';
import { MARIA, BRIGHT, selenoDir, shadowCones, D2R } from './model';
import * as S from './shaders';

/** The Sun is drawn nearer than the model value, at its true apparent size seen from the Earth. */
const SUN_SHOW = 13;
const v3 = (a: V3) => new THREE.Vector3(a[0], a[1], a[2]);

export type CamPreset = 'default' | 'side' | 'top' | 'close' | 'moon';
const PRESETS: Record<CamPreset, { pos: [number, number, number]; target: [number, number, number] }> = {
  default: { pos: [-4.5, 12, 19], target: [-2.2, -0.6, 0] },
  side: { pos: [-3, 1.0, 27], target: [-3, 0, 0] },
  top: { pos: [-3, 28, 0.01], target: [-3, 0, 0] },
  close: { pos: [-3.3, 0.9, 1.0], target: [0, 0, 0] },
  moon: { pos: [0, 0, 0], target: [0, 0, 0] }, // computed from the Moon's position
};

export type Labels = Record<'sun' | 'earth' | 'moon' | 'place' | 'plane' | 'full' | 'partial', HTMLElement>;

export class EclipseScene {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(40, 1, 0.02, 3000);
  controls: OrbitControls;
  dirty = true;
  private earthU: Record<string, THREE.IUniform>;
  private moonU: Record<string, THREE.IUniform>;
  private sunU: Record<string, THREE.IUniform>;
  private planeU: Record<string, THREE.IUniform>;
  private moon: THREE.Mesh;
  private place: THREE.Group;
  private orbit: Line2;
  private orbitMat: LineMaterial;
  private drop: THREE.LineSegments;
  private nodes: THREE.Points;
  private cones = new THREE.Group();
  private coneMeshes: THREE.Mesh[] = [];
  private sunLine: THREE.Line;
  private dotTex: THREE.CanvasTexture;
  private anim: { from: THREE.Vector3; to: THREE.Vector3; tf: THREE.Vector3; tt: THREE.Vector3; t0: number } | null = null;
  private w = 1; private h = 1;
  moonPos: V3 = [0, 0, 0];
  placeDir = new THREE.Vector3(-1, 0, 0);
  showCones = false;
  /** Camera moves with the Moon ("Close to the Moon"). */
  follow = false;
  private narrow = false;
  private preset: CamPreset = 'default';
  /** The student has turned the view by hand. */
  touched = false;

  constructor(private canvasHost: HTMLElement, private labels: Labels) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.setClearColor(0x02040a, 1);
    canvasHost.prepend(this.renderer.domElement);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true; this.controls.dampingFactor = 0.09;
    this.controls.enablePan = false; this.controls.minDistance = 1.8; this.controls.maxDistance = 38;
    this.controls.rotateSpeed = 0.7; this.controls.zoomSpeed = 0.8;
    this.controls.addEventListener('change', () => (this.dirty = true));
    this.controls.addEventListener('start', () => (this.touched = true));
    this.setPreset('default', false);

    const sunU = { uSun: { value: v3(SUN) }, uSunR: { value: ECL.sunR } };
    // ---- Earth ----
    this.earthU = { ...sunU, uMoon: { value: new THREE.Vector3() }, uMoonR: { value: ECL.moonR }, uTime: { value: 0 }, uSpin: { value: 2.0 } }; // turns the made-up continents so land faces the Sun
    const earth = new THREE.Mesh(new THREE.SphereGeometry(ECL.earthR, 128, 96), new THREE.ShaderMaterial({ vertexShader: S.EARTH_VERT, fragmentShader: S.EARTH_FRAG, uniforms: this.earthU }));
    // Drawn in the transparent pass after the orbit plane, so the faint plane never washes over the Earth or Moon.
    (earth.material as THREE.ShaderMaterial).transparent = true; earth.renderOrder = 0;
    this.scene.add(earth);
    const atmo = new THREE.Mesh(new THREE.SphereGeometry(ECL.earthR * 1.045, 96, 64), new THREE.ShaderMaterial({
      vertexShader: S.ATMO_VERT, fragmentShader: S.ATMO_FRAG, uniforms: { uSun: { value: v3(SUN) }, uR0: { value: ECL.earthR }, uR1: { value: ECL.earthR * 1.045 } },
      side: THREE.BackSide, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
    atmo.renderOrder = 1;
    this.scene.add(atmo);

    // ---- Moon ----
    const maria = MARIA.map(([la, lo, r]) => { const d = selenoDir(la, lo); return new THREE.Vector4(d[0], d[1], d[2], r * D2R); });
    const bright = BRIGHT.map(([la, lo, r]) => { const d = selenoDir(la, lo); return new THREE.Vector4(d[0], d[1], d[2], r * D2R); });
    this.moonU = { ...sunU, uMoon: { value: new THREE.Vector3() }, uEarthR: { value: ECL.earthR }, uMaria: { value: maria }, uBright: { value: bright }, uRot: { value: new THREE.Matrix3() } };
    this.moon = new THREE.Mesh(new THREE.SphereGeometry(ECL.moonR, 96, 64), new THREE.ShaderMaterial({ vertexShader: S.MOON_VERT, fragmentShader: S.MOON_FRAG, uniforms: this.moonU }));
    (this.moon.material as THREE.ShaderMaterial).transparent = true; this.moon.renderOrder = 0;
    this.scene.add(this.moon);

    // ---- Sun (drawn nearer, same direction and apparent size as the model Sun) ----
    const sunDir = v3(SUN).normalize();
    const sunRadius = SUN_SHOW * Math.tan(Math.asin(ECL.sunR / ECL.sunDist));
    this.sunU = { uSize: { value: sunRadius * 7 }, uRadius: { value: sunRadius }, uTime: { value: 0 } };
    const sun = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      vertexShader: S.SUN_VERT, fragmentShader: S.SUN_FRAG, uniforms: this.sunU,
      blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
    sun.position.copy(sunDir.clone().multiplyScalar(SUN_SHOW)); sun.frustumCulled = false; sun.renderOrder = -3;
    this.scene.add(sun);

    // ---- stars and a faint band of the galaxy ----
    this.scene.add(this.makeStars());

    // ---- plane of the Earth's orbit and the Sun-Earth line ----
    const planeR = 12;
    this.planeU = { uR: { value: planeR }, uMoon: { value: new THREE.Vector3() } };
    const plane = new THREE.Mesh(new THREE.CircleGeometry(planeR, 128), new THREE.ShaderMaterial({
      vertexShader: S.PLANE_VERT, fragmentShader: S.PLANE_FRAG, uniforms: this.planeU,
      transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    plane.rotation.x = -Math.PI / 2;
    plane.renderOrder = -1;
    this.scene.add(plane);
    const lineG = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-SUN_SHOW + 1.2, 0, 0), new THREE.Vector3(3, 0, 0)]);
    this.sunLine = new THREE.Line(lineG, new THREE.LineDashedMaterial({ color: 0xffd27a, dashSize: 0.35, gapSize: 0.3, transparent: true, opacity: 0.35 }));
    this.sunLine.computeLineDistances();
    this.scene.add(this.sunLine);

    // ---- Moon orbit, drop line and crossing points ----
    this.orbitMat = new LineMaterial({ vertexColors: true, linewidth: 2, transparent: true, opacity: 0.9, worldUnits: false, depthWrite: false });
    this.orbit = new Line2(new LineGeometry(), this.orbitMat);
    this.orbit.renderOrder = 2;
    this.scene.add(this.orbit);
    this.drop = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineDashedMaterial({ color: 0x9fc4ff, dashSize: 0.12, gapSize: 0.1, transparent: true, opacity: 0.6 }));
    this.scene.add(this.drop);
    const dot = document.createElement('canvas'); dot.width = dot.height = 32;
    const dc = dot.getContext('2d')!; dc.fillStyle = '#fff'; dc.beginPath(); dc.arc(16, 16, 11, 0, Math.PI * 2); dc.fill();
    dc.strokeStyle = 'rgba(255,255,255,0.5)'; dc.lineWidth = 3; dc.beginPath(); dc.arc(16, 16, 14, 0, Math.PI * 2); dc.stroke();
    this.dotTex = new THREE.CanvasTexture(dot);
    this.nodes = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ color: 0xbfd6ff, map: this.dotTex, size: 9, sizeAttenuation: false, transparent: true, depthWrite: false }));
    this.scene.add(this.nodes);

    // ---- your place marker ----
    this.place = new THREE.Group();
    const accent = new THREE.MeshBasicMaterial({ color: 0xffcf33 });
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.16, 8), accent); pin.position.y = 0.08;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.026, 16, 12), accent); head.position.y = 0.17;
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.075, 0.087, 48), new THREE.MeshBasicMaterial({ color: 0xffcf33, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.003;
    this.place.add(pin, head, ring);
    this.scene.add(this.place);
    this.setPlace([-1, 0, 0]);

    this.cones.renderOrder = 3;
    this.scene.add(this.cones);
  }

  private makeStars() {
    const N = 5200, pos = new Float32Array(N * 3), size = new Float32Array(N), col = new Float32Array(N * 3);
    let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const band = new THREE.Vector3(0.3, 0.85, 0.42).normalize();
    for (let i = 0; i < N; i++) {
      let d: THREE.Vector3;
      if (i < 2200) {
        // galaxy band: points near a great circle
        const a = rnd() * Math.PI * 2, off = (rnd() + rnd() + rnd() - 1.5) * 0.18;
        const u = new THREE.Vector3(1, 0, 0).cross(band).normalize(), w = band.clone().cross(u);
        d = u.multiplyScalar(Math.cos(a)).add(w.multiplyScalar(Math.sin(a))).add(band.clone().multiplyScalar(off)).normalize();
        size[i] = 0.7 + rnd() * 1.1;
      } else {
        d = new THREE.Vector3(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1);
        if (d.lengthSq() > 1 || d.lengthSq() < 0.01) { i--; continue; }
        d.normalize();
        size[i] = 1.0 + Math.pow(rnd(), 6) * 4.5;
      }
      pos.set([d.x * 900, d.y * 900, d.z * 900], i * 3);
      const t = rnd(), b = i < 2200 ? 0.25 + rnd() * 0.35 : 0.45 + rnd() * 0.55;
      const c = t < 0.15 ? [1, 0.8, 0.6] : t < 0.35 ? [0.75, 0.85, 1] : [1, 0.97, 0.92];
      col.set([c[0] * b, c[1] * b, c[2] * b], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    g.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    const pts = new THREE.Points(g, new THREE.ShaderMaterial({ vertexShader: S.STAR_VERT, fragmentShader: S.STAR_FRAG, uniforms: { uPx: { value: this.renderer.getPixelRatio() * 1.6 } }, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
    pts.frustumCulled = false; pts.renderOrder = -4;
    return pts;
  }

  resize(w: number, h: number) {
    this.w = w; this.h = h;
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = w + 'px'; this.renderer.domElement.style.height = h + 'px';
    this.camera.aspect = w / h;
    // keep the whole scene in view on tall, narrow screens
    const narrow = w / h < 1.15;
    this.camera.fov = narrow ? 58 : 46;
    this.camera.updateProjectionMatrix();
    if (narrow !== this.narrow) { this.narrow = narrow; if (!this.touched) this.setPreset(this.preset, false); }
    this.orbitMat.resolution.set(w, h);
    this.dirty = true;
  }

  setPreset(p: CamPreset, animate = true) {
    const pr = PRESETS[p];
    this.preset = p;
    let to = new THREE.Vector3(...pr.pos), tt = new THREE.Vector3(...pr.target);
    // tall, narrow screens (phones): step back so the Sun, the Moon and the Earth all fit
    if (this.narrow && (p === 'default' || p === 'side' || p === 'top')) { tt.x += 1.2; if (p !== 'top') tt.y += 0.8; to.sub(tt).multiplyScalar(p === 'top' ? 1.15 : 1.3).add(tt); }
    this.follow = p === 'moon';
    if (p === 'moon') {
      // stand a little way from the Moon on the Earth's side, slightly above and to the side
      const m = v3(this.moonPos), toEarth = m.clone().negate().normalize();
      const side = new THREE.Vector3(0, 1, 0).cross(toEarth).normalize();
      tt = m.clone();
      to = m.clone().addScaledVector(toEarth, 1.25).addScaledVector(side, 0.55).add(new THREE.Vector3(0, 0.45, 0));
    }
    if (!animate) { this.camera.position.copy(to); this.controls.target.copy(tt); this.controls.update(); this.dirty = true; return; }
    this.anim = { from: this.camera.position.clone(), to, tf: this.controls.target.clone(), tt, t0: performance.now() };
  }

  setPlace(dir: V3) {
    this.placeDir.set(dir[0], dir[1], dir[2]).normalize();
    this.place.position.copy(this.placeDir).multiplyScalar(ECL.earthR);
    this.place.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), this.placeDir);
    this.dirty = true;
  }

  /** Update the Moon, its orbit and the shadow cones for a new state. */
  setState(phase: number, node: number, tilt: boolean, dist: number) {
    const m = moonPos(phase, node, tilt, dist);
    const mv = v3(m);
    if (this.follow) {
      const delta = mv.clone().sub(v3(this.moonPos));
      this.camera.position.add(delta); this.controls.target.add(delta);
      if (this.anim) { this.anim.to.add(delta); this.anim.tt.add(delta); }
    }
    this.moonPos = m;
    this.moon.position.copy(mv);
    this.moon.up.set(0, 1, 0); this.moon.lookAt(0, 0, 0); // the same face always looks at the Earth
    this.moon.updateMatrixWorld(); (this.moonU.uRot.value as THREE.Matrix3).setFromMatrix4(this.moon.matrixWorld);
    (this.earthU.uMoon.value as THREE.Vector3).copy(mv);
    (this.moonU.uMoon.value as THREE.Vector3).copy(mv);
    (this.planeU.uMoon.value as THREE.Vector3).copy(mv);

    const key = `${node}|${tilt}|${dist}`;
    if (key !== this.orbitKey) { this.orbitKey = key; this.buildOrbit(node, tilt, dist); }
    // drop line from the Moon to the plane
    const dg = new THREE.BufferGeometry().setFromPoints([mv, new THREE.Vector3(m[0], 0, m[2])]);
    this.drop.geometry.dispose(); this.drop.geometry = dg; this.drop.computeLineDistances();
    this.drop.visible = Math.abs(m[1]) > 0.02;
    this.buildCones();
    this.dirty = true;
  }

  private orbitKey = '';
  private buildOrbit(node: number, tilt: boolean, dist: number) {
    // orbit ring: brighter above the plane of the Earth's orbit, dimmer below
    const pts: number[] = [], cols: number[] = [];
    for (let i = 0; i <= 256; i++) {
      const p = moonPos((i / 256) * 360, node, tilt, dist);
      pts.push(p[0], p[1], p[2]);
      const above = p[1] >= -1e-6;
      const c = above ? [0.55, 0.78, 1.0] : [0.22, 0.32, 0.5];
      cols.push(c[0], c[1], c[2]);
    }
    const g = new LineGeometry(); g.setPositions(pts); g.setColors(cols);
    this.orbit.geometry.dispose(); this.orbit.geometry = g; this.orbit.computeLineDistances();

    // the two points where the orbit crosses the plane
    const n1 = moonPos(node, node, tilt, dist), n2 = moonPos(node + 180, node, tilt, dist);
    const ng = new THREE.BufferGeometry().setFromPoints([v3(n1), v3(n2)]);
    this.nodes.geometry.dispose(); this.nodes.geometry = ng; this.nodes.visible = tilt;
  }

  setCones(on: boolean) { this.showCones = on; this.buildCones(); this.dirty = true; }

  private buildCones() {
    for (const c of this.coneMeshes) { c.geometry.dispose(); (c.material as THREE.Material).dispose(); }
    this.cones.clear(); this.coneMeshes = [];
    this.cones.visible = this.showCones;
    if (!this.showCones) return;
    const add = (start: THREE.Vector3, axis: THREE.Vector3, r0: number, r1: number, len: number, color: number, alpha: number, fade: boolean) => {
      const geo = new THREE.CylinderGeometry(r1, r0, len, 72, 1, true);
      const mat = new THREE.ShaderMaterial({ vertexShader: S.CONE_VERT, fragmentShader: S.CONE_FRAG,
        uniforms: { uColor: { value: new THREE.Color(color) }, uAlpha: { value: alpha }, uLen: { value: len }, uFadeEnd: { value: fade ? 1 : 0 } },
        transparent: true, depthWrite: false, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis);
      mesh.position.copy(start).addScaledVector(axis, len / 2);
      this.cones.add(mesh); this.coneMeshes.push(mesh);
    };
    // behind the Moon
    const m = this.moonPos, mv = v3(m);
    const mc = shadowCones(m, ECL.moonR), ma = v3(mc.axis);
    const reach = mv.length() + 1.6;
    add(mv, ma, ECL.moonR, mc.umbraRadiusAt(Math.min(mc.umbraLen, reach)), Math.min(mc.umbraLen, reach), 0x6a4fd8, 0.34, false);
    if (mc.umbraLen < reach) add(mv.clone().addScaledVector(ma, mc.umbraLen), ma, 0, mc.umbraRadiusAt(reach), reach - mc.umbraLen, 0x6a4fd8, 0.16, true);
    add(mv, ma, ECL.moonR, mc.penumbraRadiusAt(reach), reach, 0xb8c6e6, 0.11, true);
    // behind the Earth
    const ec = shadowCones([0, 0, 0], ECL.earthR), ea = v3(ec.axis), elen = 9.5;
    add(new THREE.Vector3(), ea, ECL.earthR, ec.umbraRadiusAt(elen), elen, 0x6a4fd8, 0.3, true);
    add(new THREE.Vector3(), ea, ECL.earthR, ec.penumbraRadiusAt(elen), elen, 0xb8c6e6, 0.1, true);
  }

  /** Ray from a pointer position (CSS px inside the canvas). */
  ray(x: number, y: number) {
    const rc = new THREE.Raycaster();
    rc.setFromCamera(new THREE.Vector2((x / this.w) * 2 - 1, -(y / this.h) * 2 + 1), this.camera);
    return rc.ray;
  }
  hitEarth(x: number, y: number): THREE.Vector3 | null {
    return this.ray(x, y).intersectSphere(new THREE.Sphere(new THREE.Vector3(), ECL.earthR), new THREE.Vector3());
  }
  hitMoon(x: number, y: number): boolean {
    const r = this.ray(x, y);
    // generous target: at least 0.45 units or about 22 pixels
    const dist = this.camera.position.distanceTo(this.moon.position);
    const px = (2 * dist * Math.tan((this.camera.fov * D2R) / 2)) / this.h;
    return r.distanceToPoint(this.moon.position) < Math.max(ECL.moonR * 1.6, 22 * px);
  }
  /** Orbit angle under the pointer (projected onto the plane of the Earth's orbit). */
  phaseAt(x: number, y: number): number | null {
    const r = this.ray(x, y);
    let p: THREE.Vector3 | null = null;
    if (Math.abs(r.direction.y) > 0.12) p = r.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3());
    if (!p) { const n = this.camera.getWorldDirection(new THREE.Vector3()); p = r.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(n, new THREE.Vector3()), new THREE.Vector3()); }
    if (!p) return null;
    return ((Math.atan2(p.z, -p.x) / D2R) + 360) % 360;
  }

  /** Labels of this frame, in priority order: screen centre, or null when hidden. */
  private queue: { el: HTMLElement; x: number; y: number; vis: boolean }[] = [];
  private lsize = new Map<HTMLElement, { w: number; h: number }>();
  private project(p: THREE.Vector3, el: HTMLElement, show = true, dy = 0, dx = 0) {
    const q = p.clone().project(this.camera);
    const vis = show && q.z < 1 && q.x > -1.1 && q.x < 1.1 && q.y > -1.1 && q.y < 1.1;
    this.queue.push({ el, x: ((q.x + 1) / 2) * this.w + dx, y: ((1 - q.y) / 2) * this.h + dy, vis });
  }
  /** Place the queued labels. The labels are solid tags, so a later one that would cover an earlier one
   *  is moved up or down until it is clear. */
  private placeLabels() {
    const done: { x: number; y: number; w: number; h: number }[] = [];
    // fixed tags in the view (hint, "Not to scale") are obstacles too
    const hr = this.canvasHost.getBoundingClientRect();
    this.canvasHost.querySelectorAll<HTMLElement>('[data-label-obstacle]').forEach(o => {
      const r = o.getBoundingClientRect();
      if (r.width) done.push({ x: r.left - hr.left + r.width / 2, y: r.top - hr.top + r.height / 2, w: r.width, h: r.height });
    });
    for (const l of this.queue) {
      l.el.style.display = l.vis ? '' : 'none';
      if (!l.vis) continue;
      let sz = this.lsize.get(l.el);
      if (!sz) { sz = { w: l.el.offsetWidth, h: l.el.offsetHeight }; if (sz.w) this.lsize.set(l.el, sz); }
      // keep the whole tag inside the view (narrow phone screens)
      l.x = Math.min(Math.max(l.x, sz.w / 2 + 4), this.w - sz.w / 2 - 4);
      let y = l.y;
      for (let it = 0; it < 8; it++) {
        const hit = done.find(d => Math.abs(l.x - d.x) < (sz!.w + d.w) / 2 + 2 && Math.abs(y - d.y) < (sz!.h + d.h) / 2 + 2);
        if (!hit) break;
        y = hit.y + (y >= hit.y ? 1 : -1) * ((sz.h + hit.h) / 2 + 3);
      }
      done.push({ x: l.x, y, w: sz.w, h: sz.h });
      l.el.style.transform = `translate(${l.x}px, ${y}px) translate(-50%, -50%)`;
    }
    this.queue = [];
  }

  frame(t: number) {
    if (this.anim) {
      const k = Math.min(1, (t - this.anim.t0) / 900), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      this.camera.position.lerpVectors(this.anim.from, this.anim.to, e);
      this.controls.target.lerpVectors(this.anim.tf, this.anim.tt, e);
      if (k >= 1) this.anim = null;
      this.dirty = true;
    }
    if (this.controls.update()) this.dirty = true;
    if (!this.dirty) return;
    this.dirty = false;
    const s = t / 1000;
    this.earthU.uTime.value = s; this.sunU.uTime.value = s;
    this.renderer.render(this.scene, this.camera);
    // labels
    const L = this.labels, cam = this.camera;
    const lift = (p: THREE.Vector3, r: number) => p.clone().add(new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1).multiplyScalar(r));
    // pixel radius of a ball on screen, so labels sit just above it
    const pxR = (p: THREE.Vector3, r: number) => (r / Math.max(1e-6, p.distanceTo(cam.position)) / Math.tan((cam.fov * D2R) / 2)) * (this.h / 2);
    const sunP = v3(SUN).normalize().multiplyScalar(SUN_SHOW);
    this.project(sunP, L.sun, true, -(pxR(sunP, this.sunU.uRadius.value as number) * 2.2 + 18));
    this.project(new THREE.Vector3(), L.earth, true, -(pxR(new THREE.Vector3(), ECL.earthR * 1.05) + 18));
    this.project(this.moon.position, L.moon, true, -(pxR(this.moon.position, ECL.moonR) + 18));
    // "Your place": next to the marker, pushed away from the Earth's centre on the screen
    const placeVisible = this.placeDir.dot(cam.position.clone().sub(this.place.position)) > 0 && pxR(new THREE.Vector3(), ECL.earthR) > 30;
    const pc = new THREE.Vector3().project(cam), pp = this.placeDir.clone().multiplyScalar(ECL.earthR + 0.17).project(cam);
    let ox = (pp.x - pc.x) * this.w, oy = -(pp.y - pc.y) * this.h; const ol = Math.hypot(ox, oy);
    if (ol < 1e-3) { ox = 0; oy = 1; } else { ox /= ol; oy /= ol; }
    this.project(this.placeDir.clone().multiplyScalar(ECL.earthR + 0.17), L.place, placeVisible, oy * 20, ox * 64); // the square tag is wider than the old text
    this.project(new THREE.Vector3(1.5, 0, 10.6), L.plane);
    const mc = shadowCones(this.moonPos, ECL.moonR);
    const ax = v3(mc.axis);
    this.project(this.moon.position.clone().addScaledVector(ax, Math.min(mc.umbraLen, this.moon.position.length()) * 0.55), L.full, this.showCones);
    this.project(this.moon.position.clone().addScaledVector(ax, this.moon.position.length() * 0.6).add(lift(new THREE.Vector3(), 0.9)), L.partial, this.showCones);
    this.placeLabels();
  }

  invalidate() { this.dirty = true; }

  dispose() {
    this.controls.dispose();
    this.scene.traverse(o => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach(x => x.dispose()); else mat?.dispose();
    });
    this.dotTex.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}
