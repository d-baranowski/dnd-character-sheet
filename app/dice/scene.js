// Physics dice roller over the whole window.
//
// Uses the app's own numbered dice meshes (the hit dice menu's, three.js r67)
// and cannon-es for real collisions: dice bounce off each other and the window
// edges and come to rest on an invisible floor that still catches their
// shadows.
//
// The result is decided before the throw (crypto RNG). The throw is simulated
// first; then each die's mesh is turned by one of its own symmetries so the
// face that physically lands up carries the chosen number. The shape doesn't
// change under a symmetry, so the motion is exactly what physics produced.
import * as CANNON from 'cannon-es';
import THREE from '../home-page/character-sheet/page-one/elements/hit-dice/3d/libs/three.min';
import createDie from '../home-page/character-sheet/page-one/elements/hit-dice/3d/dice/diceMeshCreator';
import { clack } from './sounds';

const COLORS = {
  d20: { marble: true, dieColor: '#661017', labelColor: '#f3d27a', veinColor: 'rgba(255,170,150,0.22)' },
  damage: { marble: true, dieColor: '#2a2468', labelColor: '#ece6ff', veinColor: 'rgba(190,170,255,0.25)' },
  main: { marble: true, dieColor: '#e9dfc2', labelColor: '#3a2410', veinColor: 'rgba(120,90,50,0.22)' },
  dropped: { marble: true, dieColor: '#4a4b50', labelColor: '#c4c4c9', veinColor: 'rgba(255,255,255,0.12)' }
};

const STEP = 1 / 120;
const MAX_SIM_SECONDS = 7;
const RECORD_EVERY = 2; // record at 60 fps

// d4 faces print three corner numbers; the face lying on the table is the one
// without the result.
const D4_LABELS = [[], [0, 0, 0], [2, 4, 3], [1, 3, 4], [2, 1, 4], [1, 2, 3]];

const resultMaterialIndex = (type, value) => {
  if (type === 'd4') {
    for (let m = 2; m <= 5; m += 1) if (D4_LABELS[m].indexOf(value) === -1) return m;
    return 2;
  }
  if (type === 'd10') return (value % 10) + 1;
  if (type === 'd100') return Math.floor((value % 100) / 10) + 1;
  return value + 1;
};

// d100 shows as a tens die plus a units d10.
const expand = specs =>
  specs.reduce((list, spec) => {
    if (spec.sides === 100) {
      const v = spec.value % 100;
      list.push({ ...spec, type: 'd100', value: v - (v % 10) });
      list.push({ ...spec, type: 'd10', value: v % 10 === 0 ? 10 : v % 10 });
    } else {
      list.push({ ...spec, type: `d${spec.sides}` });
    }
    return list;
  }, []);

// ---- geometry helpers (plain math on r67 geometry) --------------------------

// Faces of the die grouped by label (materialIndex): outward normal, centroid
// and the polygon's vertex positions.
const labelledFaces = geometry => {
  const groups = {};
  geometry.faces.forEach(face => {
    if (!groups[face.materialIndex]) {
      groups[face.materialIndex] = { normal: face.normal.clone(), indices: [] };
    }
    const g = groups[face.materialIndex];
    [face.a, face.b, face.c].forEach(i => {
      if (g.indices.indexOf(i) === -1) g.indices.push(i);
    });
  });
  Object.keys(groups).forEach(key => {
    const g = groups[key];
    g.points = g.indices.map(i => geometry.vertices[i]);
    g.centroid = g.points.reduce((c, p) => c.add(p), new THREE.Vector3()).divideScalar(g.points.length);
    if (g.normal.dot(g.centroid) < 0) g.normal.negate();
    g.normal.normalize();
  });
  return groups;
};

const frameMatrix = (normal, centroid, vertex) => {
  const x = new THREE.Vector3().subVectors(vertex, centroid);
  x.sub(normal.clone().multiplyScalar(x.dot(normal))).normalize();
  const y = new THREE.Vector3().crossVectors(normal, x);
  return new THREE.Matrix4().set(
    x.x, y.x, normal.x, 0,
    x.y, y.y, normal.y, 0,
    x.z, y.z, normal.z, 0,
    0, 0, 0, 1
  );
};

// A rotation of the die onto itself that carries face `from` onto face `to`.
const symmetryBetween = (geometry, groups, from, to) => {
  if (from === to) return new THREE.Quaternion();
  const a = groups[from];
  const b = groups[to];
  if (!a || !b) return null;
  const eps = a.centroid.length() * 0.03;
  const Fa = frameMatrix(a.normal, a.centroid, a.points[0]);
  const FaT = new THREE.Matrix4().copy(Fa).transpose();
  for (let i = 0; i < b.points.length; i += 1) {
    const Fb = frameMatrix(b.normal, b.centroid, b.points[i]);
    const R = new THREE.Matrix4().multiplyMatrices(Fb, FaT);
    const ok = geometry.vertices.every(v => {
      const p = v.clone().applyMatrix4(R);
      return geometry.vertices.some(w => w.distanceTo(p) < eps);
    });
    if (ok) return new THREE.Quaternion().setFromRotationMatrix(R);
  }
  return null;
};

const toConvex = geometry => {
  const vertices = geometry.vertices.map(v => new CANNON.Vec3(v.x, v.y, v.z));
  const faces = geometry.faces.map(f => {
    const a = geometry.vertices[f.a];
    const b = geometry.vertices[f.b];
    const c = geometry.vertices[f.c];
    const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a));
    const centre = new THREE.Vector3().add(a).add(b).add(c);
    return n.dot(centre) >= 0 ? [f.a, f.b, f.c] : [f.a, f.c, f.b];
  });
  return new CANNON.ConvexPolyhedron({ vertices, faces });
};

// ---- shadow catcher -----------------------------------------------------------

// Invisible floor that only draws the shadows falling on it (r67 has no
// ShadowMaterial, so use its shadow map shader chunks directly).
const shadowCatcherMaterial = opacity =>
  new THREE.ShaderMaterial({
    // lights: true makes the renderer fill the light uniforms, so declare them.
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.lights,
      THREE.UniformsLib.shadowmap,
      { opacity: { type: 'f', value: opacity } }
    ]),
    vertexShader: [
      THREE.ShaderChunk.shadowmap_pars_vertex,
      'void main() {',
      '  vec4 worldPosition = modelMatrix * vec4( position, 1.0 );',
      THREE.ShaderChunk.shadowmap_vertex,
      '  gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );',
      '}'
    ].join('\n'),
    fragmentShader: [
      'uniform float opacity;',
      THREE.ShaderChunk.shadowmap_pars_fragment,
      'void main() {',
      '  gl_FragColor = vec4( 1.0 );',
      THREE.ShaderChunk.shadowmap_fragment,
      '  gl_FragColor = vec4( 0.0, 0.0, 0.0, ( 1.0 - gl_FragColor.r ) * opacity );',
      '}'
    ].join('\n'),
    transparent: true,
    depthWrite: false,
    lights: true
  });

// ---- the scene ----------------------------------------------------------------

export default class DiceScene {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.shadowMapEnabled = true;
    this.renderer.shadowMapType = THREE.PCFSoftShadowMap;
    this.scene = new THREE.Scene();
    this.scene.add(new THREE.AmbientLight(0x4c4c4c));
    this.key = new THREE.DirectionalLight(0xfff3e0, 1.05);
    this.key.castShadow = true;
    this.key.shadowMapWidth = 2048;
    this.key.shadowMapHeight = 2048;
    this.key.shadowDarkness = 0.75;
    this.key.shadowBias = -0.0006;
    this.scene.add(this.key);
    this.scene.add(this.key.target);
    const fill = new THREE.DirectionalLight(0xffc98a, 0.35);
    fill.position.set(0.8, -0.5, 0.6);
    this.scene.add(fill);
    this.floor = null;
    this.dice = [];
    this.running = false;
    this.layout();
  }

  // Camera and light for the current window; at z = 0 one unit = one CSS px.
  layout() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.w = w;
    this.h = h;
    this.renderer.setSize(w, h);
    const dist = h / 2 / Math.tan((10 * Math.PI) / 180);
    if (!this.camera) this.camera = new THREE.PerspectiveCamera(20, w / h, 1, dist * 3);
    this.camera.aspect = w / h;
    this.camera.far = dist * 3;
    this.camera.position.set(0, 0, dist);
    this.camera.lookAt(new THREE.Vector3(0, 0, 0));
    this.camera.updateProjectionMatrix();

    const reach = Math.max(w, h);
    this.key.position.set(-reach * 0.45, reach * 0.6, reach * 1.6);
    this.key.target.position.set(0, 0, 0);
    this.key.shadowCameraLeft = -reach * 0.75;
    this.key.shadowCameraRight = reach * 0.75;
    this.key.shadowCameraTop = reach * 0.75;
    this.key.shadowCameraBottom = -reach * 0.75;
    this.key.shadowCameraNear = 1;
    this.key.shadowCameraFar = reach * 5;
    // Rebuilt with the new bounds on the next render.
    this.key.shadowMap = null;
    this.key.shadowCamera = null;

    if (this.floor) {
      this.scene.remove(this.floor);
      this.floor.geometry.dispose();
      this.floor.material.dispose();
    }
    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.2, h * 1.2), shadowCatcherMaterial(0.55));
    this.floor.receiveShadow = true;
    this.scene.add(this.floor);
  }

  resize() {
    // Only between rolls: a running throw's walls were set for the old window.
    if (!this.dice.length) this.layout();
  }

  clear() {
    this.dice.forEach(d => {
      this.scene.remove(d.mesh);
      d.mesh.geometry.dispose();
      d.mesh.material.materials.forEach(m => {
        if (m.map) m.map.dispose();
        m.dispose();
      });
    });
    this.dice = [];
  }

  // Simulate one throw. Returns per-die recorded frames, contact sounds, the
  // face each die landed on, and whether every die came to rest flat.
  simulate(dice, size) {
    const world = new CANNON.World({ gravity: new CANNON.Vec3(0, 0, -size * 32) });
    world.broadphase = new CANNON.SAPBroadphase(world);
    world.allowSleep = true;
    world.solver.iterations = 14;

    const diceMat = new CANNON.Material('dice');
    const floorMat = new CANNON.Material('floor');
    const wallMat = new CANNON.Material('wall');
    world.addContactMaterial(new CANNON.ContactMaterial(diceMat, floorMat, { friction: 0.32, restitution: 0.38 }));
    world.addContactMaterial(new CANNON.ContactMaterial(diceMat, wallMat, { friction: 0.1, restitution: 0.62 }));
    world.addContactMaterial(new CANNON.ContactMaterial(diceMat, diceMat, { friction: 0.12, restitution: 0.45 }));

    const floor = new CANNON.Body({ mass: 0, material: floorMat });
    floor.addShape(new CANNON.Plane());
    world.addBody(floor);

    // The window edges are walls (planes facing inwards).
    const margin = size * 0.4;
    const hw = this.w / 2 - margin;
    const hh = this.h / 2 - margin;
    [
      [[-hw, 0, 0], [0, Math.PI / 2, 0]],
      [[hw, 0, 0], [0, -Math.PI / 2, 0]],
      [[0, -hh, 0], [-Math.PI / 2, 0, 0]],
      [[0, hh, 0], [Math.PI / 2, 0, 0]]
    ].forEach(([p, euler]) => {
      const wall = new CANNON.Body({ mass: 0, material: wallMat });
      wall.position.set(p[0], p[1], p[2]);
      wall.addShape(new CANNON.Plane());
      wall.quaternion.setFromEuler(euler[0], euler[1], euler[2]);
      world.addBody(wall);
    });

    const dir = Math.random() < 0.5 ? 1 : -1;
    const bodies = dice.map((d, i) => {
      const body = new CANNON.Body({
        mass: 1,
        material: diceMat,
        linearDamping: 0.08,
        angularDamping: 0.12,
        sleepSpeedLimit: size * 0.12,
        sleepTimeLimit: 0.25,
        allowSleep: true
      });
      body.addShape(d.shape);
      const row = i % 4;
      body.position.set(
        -dir * (hw - size * (1.6 + Math.floor(i / 4) * 2.3)),
        (row - 1.5) * size * 2.3 + (Math.random() - 0.5) * size,
        size * (2.5 + Math.random() * 2)
      );
      body.quaternion.setFromEuler(Math.random() * 6.28, Math.random() * 6.28, Math.random() * 6.28);
      body.velocity.set(dir * size * (11 + Math.random() * 6), (Math.random() - 0.5) * size * 8, -size * (1 + Math.random() * 2));
      body.angularVelocity.set((Math.random() - 0.5) * 40, (Math.random() - 0.5) * 40, (Math.random() - 0.5) * 30);
      world.addBody(body);
      return body;
    });

    const frames = bodies.map(() => []);
    const sounds = [];
    const lastSound = {};
    let time = 0;
    bodies.forEach(body => {
      body.addEventListener('collide', event => {
        const impact = Math.abs(event.contact.getImpactVelocityAlongNormal());
        const last = lastSound[body.id] === undefined ? -1 : lastSound[body.id];
        if (impact > size * 1.2 && time - last > 0.05) {
          lastSound[body.id] = time;
          sounds.push({ time, strength: Math.min(1, impact / (size * 14)) });
        }
      });
    });

    const steps = Math.ceil(MAX_SIM_SECONDS / STEP);
    let restFor = 0;
    for (let s = 0; s < steps; s += 1) {
      world.step(STEP);
      time += STEP;
      if (s % RECORD_EVERY === 0) {
        bodies.forEach((b, i) => {
          frames[i].push([b.position.x, b.position.y, b.position.z, b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w]);
        });
      }
      const resting = bodies.every(
        b => b.sleepState === CANNON.Body.SLEEPING || (b.velocity.length() < size * 0.05 && b.angularVelocity.length() < 0.05)
      );
      restFor = resting ? restFor + STEP : 0;
      if (restFor > 0.15) break;
    }
    // Final resting pose as the last frame.
    bodies.forEach((b, i) => {
      frames[i].push([b.position.x, b.position.y, b.position.z, b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w]);
    });

    // Which labelled face ended up facing up (for a d4: down)?
    let flat = true;
    const landed = bodies.map((b, i) => {
      const inverse = new THREE.Quaternion(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w).inverse();
      const look = new THREE.Vector3(0, 0, dice[i].type === 'd4' ? -1 : 1).applyQuaternion(inverse);
      let best = null;
      let bestDot = -2;
      Object.keys(dice[i].groups).forEach(key => {
        const dot = dice[i].groups[key].normal.dot(look);
        if (dot > bestDot) {
          bestDot = dot;
          best = parseInt(key, 10);
        }
      });
      if (bestDot < 0.985) flat = false;
      return best;
    });
    const inside = bodies.every(b => Math.abs(b.position.x) < hw && Math.abs(b.position.y) < hh);
    return { frames, sounds, landed, ok: flat && inside };
  }

  /** Throw dice: [{ sides, value, group, kept }]. Resolves once all are still. */
  throw(diceSpecs) {
    this.clear();
    this.layout();
    const specs = expand(diceSpecs);
    const n = specs.length;
    const size = Math.max(34, Math.min(this.h / 9, this.w / 14, Math.sqrt((this.w * this.h) / (n * 30))));

    const dice = specs.map(spec => {
      const colors = COLORS[spec.kept === false ? 'dropped' : spec.group] || COLORS.main;
      const mesh = createDie(spec.type, size, colors);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      return { spec, type: spec.type, mesh, groups: labelledFaces(mesh.geometry), shape: toConvex(mesh.geometry) };
    });

    // Throw again (a few times at most) if a die ends cocked or escapes.
    let sim = null;
    for (let attempt = 0; attempt < 6; attempt += 1) {
      sim = this.simulate(dice, size);
      if (sim.ok) break;
    }

    dice.forEach((d, i) => {
      const wanted = resultMaterialIndex(d.type, d.spec.value);
      d.symmetry = symmetryBetween(d.mesh.geometry, d.groups, wanted, sim.landed[i]) || new THREE.Quaternion();
      d.frames = sim.frames[i];
      this.scene.add(d.mesh);
      this.applyFrame(d, 0);
    });
    this.dice = dice;
    this.lastResult = dice.map((d, i) => ({ type: d.type, value: d.spec.value, landed: sim.landed[i], ok: sim.ok }));
    this.sounds = sim.sounds.slice();
    this.duration = (sim.frames[0].length - 1) / 60;

    this.startTime = performance.now() / 1000;
    return new Promise(resolve => {
      this.onSettled = resolve;
      if (!this.running) {
        this.running = true;
        requestAnimationFrame(this.tick);
      }
    });
  }

  applyFrame(d, index) {
    const f = d.frames[Math.min(index, d.frames.length - 1)];
    d.mesh.position.set(f[0], f[1], f[2]);
    const q = new THREE.Quaternion(f[3], f[4], f[5], f[6]);
    d.mesh.quaternion.multiplyQuaternions(q, d.symmetry);
  }

  tick = () => {
    if (!this.running) return;
    const elapsed = performance.now() / 1000 - this.startTime;
    const index = Math.floor(elapsed * 60);
    this.dice.forEach(d => this.applyFrame(d, index));
    while (this.sounds.length && this.sounds[0].time <= elapsed) {
      clack(this.sounds.shift().strength);
    }
    this.renderer.render(this.scene, this.camera);

    if (elapsed >= this.duration && this.onSettled) {
      const cb = this.onSettled;
      this.onSettled = null;
      cb();
    }
    requestAnimationFrame(this.tick);
  };

  /**
   * Self-check: for each die as currently drawn, the number on the face
   * pointing at the viewer (d4: the number missing from the face on the
   * floor), next to the number that was rolled.
   */
  readFaces() {
    return this.dice.map(d => {
      const inverse = d.mesh.quaternion.clone().inverse();
      const look = new THREE.Vector3(0, 0, d.type === 'd4' ? -1 : 1).applyQuaternion(inverse);
      let best = null;
      let bestDot = -2;
      Object.keys(d.groups).forEach(key => {
        const dot = d.groups[key].normal.dot(look);
        if (dot > bestDot) {
          bestDot = dot;
          best = parseInt(key, 10);
        }
      });
      return {
        type: d.type,
        rolled: d.spec.value,
        shows: best === resultMaterialIndex(d.type, d.spec.value) ? d.spec.value : `material ${best}`,
        flatness: Math.round(bestDot * 1000) / 1000
      };
    });
  }

  stop() {
    this.running = false;
    this.clear();
    this.renderer.render(this.scene, this.camera);
  }
}
