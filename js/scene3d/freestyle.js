/* SwimCoach 3D scene: freestyle (front crawl) swimmer, hand-tuned keyframes.
 * Classic script (works from file://). Loads three.min.js from the same folder.
 * Registers SwimCoach.registerScene('freestyle', { create(containerEl, opts) }).
 *
 * World axes: x = forward (swim direction), y = up, z = swimmer's right.
 * Water surface y = 0. Hips at x = z = 0. Swimmer stays in place; pool scrolls.
 */
(function () {
  'use strict';

  var SCRIPT_SRC = (document.currentScript && document.currentScript.src) || '';
  var BASE = SCRIPT_SRC.replace(/[^\/]*$/, '');

  var FREE_DURATION = 1.4; // one full stroke cycle (right + left arm), seconds
  var FREE_SPEED = 1.5;         // m/s, pool scroll speed (SPEED * DURATION = 2.1 m)
  var TILE = 0.35;         // floor tile / float spacing; 2.1 / 0.35 = 6 → seamless loop
  var TAU = Math.PI * 2;

  // ---------- phases (fraction of cycle, right arm) ----------
  var FREE_PHASES = [
    { id: 'entry', f: 0.00 },
    { id: 'catch', f: 0.18 }, // start of the catch (EVF complete at 0.25)
    { id: 'pull', f: 0.34 },
    { id: 'push', f: 0.43 },
    { id: 'exit', f: 0.56 },
    { id: 'recovery', f: 0.63 }
  ];

  // ---------- keyframes ----------
  // Arm keys, in a water-aligned frame around the shoulder joint (body roll is removed at runtime,
  // so 'down' always means toward the pool floor): out = lateral away from the midline,
  // fwd = toward the head, down = toward the pool floor (negative = up toward / above the surface).
  // E = elbow position (m, rescaled to the upper-arm length), F = forearm direction,
  // P = desired palm direction, wr = wrist flexion toward the palm (rad). Solved with 2-bone IK.
  var ARM_KEYS = [
    //  p      Eout   Efwd   Edown   Fout   Ffwd   Fdown   Pout  Pfwd  Pdown   wr
    [0.00,  0.03,  0.26, -0.10,   0.02,  1.00,  0.12,   0.3,  0.0,  1.0,  0.30], // entry: fingertips first, in line with the shoulder, elbow above hand
    [0.08,  0.02,  0.30, -0.04,   0.00,  1.00,  0.02,   0.0,  0.0,  1.0,  0.05], // extend forward just under the surface
    [0.13,  0.03,  0.295, 0.00,   0.02,  0.99,  0.10,   0.0, -0.3,  1.0,  0.15], // catch begins: wrist flexes, elbow starts to bend
    [0.19,  0.05,  0.28,  0.04,   0.00,  0.75,  0.66,   0.0, -0.7,  0.7,  0.15], // mid catch: forearm tipping down, elbow stays high
    [0.26,  0.08,  0.22,  0.08,  -0.08,  0.22,  0.97,   0.0, -1.0,  0.05, 0.10], // catch done: EVF, forearm vertical, elbow starting back
    [0.31,  0.11,  0.15,  0.12,  -0.25, -0.18,  0.95,   0.0, -1.0,  0.0,  0.05], // into the pull: elbow and hand move back together
    [0.37,  0.13,  0.02,  0.17,  -0.33, -0.40,  0.85,   0.0, -1.0,  0.0,  0.05], // pull: elbow ~100°, hand under the chest, elbow above hand
    [0.44,  0.12, -0.14,  0.19,  -0.30, -0.62,  0.72,   0.0, -1.0, -0.2,  0.00], // push: hand under the stomach, accelerating back
    [0.52,  0.10, -0.28,  0.06,   0.04, -1.00,  0.23,   0.2, -0.6, -0.6,  0.00], // finish: thumb passes the thigh
    [0.58,  0.12, -0.24, -0.10,  -0.04, -1.00,  0.42,  -1.0,  0.0,  0.0,  0.20], // exit: elbow first, palm to the thigh
    [0.63,  0.17, -0.20, -0.19,   0.30, -0.85,  0.33,  -0.5, -0.7,  0.0, -0.10], // early recovery: elbow leads out, hand trails just above the water
    [0.68,  0.18, -0.12, -0.27,   0.45, -0.50,  0.30,  -0.6, -0.6,  0.2, -0.10], // elbow rises, forearm hangs relaxed
    [0.73,  0.15, -0.04, -0.30,   0.70,  0.10,  0.26,  -0.6, -0.4,  0.3, -0.10], // elbow highest, hand below it, passing the shoulder
    [0.79,  0.14,  0.05, -0.29,   0.40,  0.65,  0.22,  -0.2, -0.2,  0.8, -0.05], // forearm swings forward under the elbow
    [0.88,  0.11,  0.20, -0.27,  -0.15,  0.90,  0.18,   0.3,  0.0,  1.0,  0.05], // hand passes the head, still below the elbow
    [0.95,  0.06,  0.26, -0.16,  -0.08,  0.95,  0.08,   0.3,  0.0,  1.0,  0.25], // reach for the entry
    [1.00,  0.03,  0.26, -0.10,   0.02,  1.00,  0.12,   0.3,  0.0,  1.0,  0.30]
  ];

  function cyclic(keys, col, p) {
    // periodic Catmull-Rom over [0,1); last key = first key (+ offset for wrapping angles)
    p = ((p % 1) + 1) % 1;
    var n = keys.length;
    var wrap = keys[n - 1][col] - keys[0][col];
    var i = 0;
    while (i < n - 2 && p >= keys[i + 1][0]) i++;
    function K(j) {
      if (j < 0) return [keys[n - 1 + j][0] - 1, keys[n - 1 + j][col] - wrap];
      if (j > n - 1) return [keys[j - n + 1][0] + 1, keys[j - n + 1][col] + wrap];
      return [keys[j][0], keys[j][col]];
    }
    var k0 = K(i - 1), k1 = K(i), k2 = K(i + 1), k3 = K(i + 2);
    var h = k2[0] - k1[0];
    var s = (p - k1[0]) / h;
    var m1 = (k2[1] - k0[1]) / (k2[0] - k0[0]) * h;
    var m2 = (k3[1] - k1[1]) / (k3[0] - k1[0]) * h;
    var s2 = s * s, s3 = s2 * s;
    return (2 * s3 - 3 * s2 + 1) * k1[1] + (s3 - 2 * s2 + s) * m1 + (-2 * s3 + 3 * s2) * k2[1] + (s3 - s2) * m2;
  }

  function bump(p, center, width) {
    // smooth periodic bump, 1 at center, 0 beyond ±width
    var d = ((p - center) % 1 + 1.5) % 1 - 0.5;
    var x = Math.abs(d) / width;
    if (x >= 1) return 0;
    return 0.5 + 0.5 * Math.cos(Math.PI * x);
  }

  // Full pose for cycle fraction p (right-arm phase). Angles in radians.
  function freePoseAt(p) {
    var L = (p + 0.5) % 1;
    var arm = function (q) {
      var c = function (i) { return cyclic(ARM_KEYS, i, q); };
      return { E: [c(1), c(2), c(3)], F: [c(4), c(5), c(6)], P: [c(7), c(8), c(9)], wr: c(10), a: 0, el: 0 };
    };
    // body roll, + = right shoulder down. Max right roll while right arm extends / left arm exits.
    var flat = function (c) { return c * (1.3 - 0.3 * c * c); }; // flatter peaks: stay on the side longer, turn over faster
    var hipRoll = 0.58 * flat(Math.cos(TAU * (p - 0.17)));
    var torsoExtra = 0.23 * flat(Math.cos(TAU * (p - 0.14)));
    // breathe to the right every cycle (2-stroke breathing) as the right arm finishes its push
    var breath = bump(p, 0.56, 0.15);
    var headRel = -0.74 * breath - 0.25 * (hipRoll + torsoExtra) * (1 - breath); // head stays still when not breathing
    // six-beat kick: three kicks per leg per cycle
    var legs = function (off) {
      var ph = TAU * 3 * p + off;
      var hip = 0.04 + 0.20 * Math.sin(ph);
      var k = 0.5 - 0.5 * Math.sin(ph + 0.7);
      return { hip: hip, knee: 0.08 + 0.40 * k * k, ankle: 0.15 + 0.12 * Math.sin(ph - 0.9) };
    };
    return {
      p: p,
      right: arm(p), left: arm(L),
      hipRoll: hipRoll, torsoRoll: torsoExtra, headRel: headRel, breath: breath,
      pitch: -0.045 + 0.008 * Math.sin(TAU * 2 * p), // slightly head-up: crown near the surface
      bob: -0.075 + 0.01 * Math.cos(TAU * 2 * (p - 0.1)),
      rightLeg: legs(0), leftLeg: legs(Math.PI)
    };
  }

  // helpers handed to error-demo variants (js/scene3d/freestyle-errors.js)
  var VARIANT_HELPERS = { ARM_KEYS: ARM_KEYS, cyclic: cyclic, bump: bump, TAU: TAU };

  // ---------- three.js loader ----------
  var threePromise = null;
  function loadScript(file, ready) {
    if (ready()) return Promise.resolve();
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = BASE + file;
      s.onload = function () { resolve(); };
      s.onerror = function () { reject(new Error('无法加载 ' + s.src)); };
      document.head.appendChild(s);
    });
  }
  var DEFAULT_MODEL = 'male';   // 'male' | 'female' (swimmer-<model>.js)
  function loadThree(model) {
    var key = model + 'Body';
    return Promise.all([
      threePromise || (threePromise = loadScript('three.min.js', function () { return !!window.THREE; })),
      loadScript('swimmer-' + model + '.js', function () { return !!(window.SwimCoach3D && window.SwimCoach3D[key]); })
    ]).then(function () { return window.THREE; });
  }

  // ---------- scene ----------
  function build(THREE, container, opts) {
    opts = opts || {};
    // other strokes (e.g. breaststroke.js) reuse this scene with their own motion:
    // { duration, speed, poseAt(p), phases:[{id,f}], distAt(p)? (0..1 of the cycle distance), waterY(x,z,p,dist)? }
    var MO = opts.motion || null;
    var DURATION = MO ? MO.duration : FREE_DURATION, SPEED = MO ? MO.speed : FREE_SPEED;
    var poseAt = MO ? MO.poseAt : freePoseAt, PHASES = MO ? MO.phases : FREE_PHASES;
    var CYC = SPEED * DURATION; // metres per cycle (must stay 2.1 so the pool loops seamlessly)
    // distance travelled at cycle fraction q (q may be < 0 or > 1: whole cycles are added)
    function distAt(q) {
      var n = Math.floor(q), f = q - n;
      return n * CYC + (MO && MO.distAt ? MO.distAt(f) : f) * CYC;
    }
    var V3 = THREE.Vector3;

    var renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: !!opts.preserveDrawingBuffer });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    if ('outputColorSpace' in renderer) renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';
    container.appendChild(renderer.domElement);

    var scene = new THREE.Scene();
    var BG_AIR = new THREE.Color(0x0b1524), BG_WATER = new THREE.Color(0x07344a), BG_PLAIN = new THREE.Color(0x151b26);
    var fogWater = new THREE.FogExp2(0x0a4a63, 0.11);
    scene.background = BG_AIR.clone();

    var camera = new THREE.PerspectiveCamera(40, 1, 0.05, 200);

    // lights
    scene.add(new THREE.HemisphereLight(0xcfe8ff, 0x1a3346, 0.9));
    var sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.position.set(2, 8, 3);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    var sc = sun.shadow.camera; sc.left = -3; sc.right = 3; sc.top = 3; sc.bottom = -3; sc.near = 1; sc.far = 20;
    scene.add(sun);
    var fill = new THREE.DirectionalLight(0x9fd4ff, 0.5); fill.position.set(-3, -2, -2); scene.add(fill);

    // ---- pool ----
    var pool = new THREE.Group(); scene.add(pool);
    var floorTex = (function () {
      var c = document.createElement('canvas'); c.width = 256; c.height = 256;
      var g = c.getContext('2d');
      g.fillStyle = '#5fb8d6'; g.fillRect(0, 0, 256, 256);
      g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 6; g.strokeRect(0, 0, 256, 256);
      var t = new THREE.CanvasTexture(c);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      if ('colorSpace' in t) t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 4;
      return t;
    })();
    var FLOOR_W = 42, FLOOR_D = 10.5;
    floorTex.repeat.set(FLOOR_W / TILE, FLOOR_D / TILE);
    var floor = new THREE.Mesh(new THREE.PlaneGeometry(FLOOR_W, FLOOR_D), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.9 }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = -2.0; floor.receiveShadow = true;
    pool.add(floor);
    // black lane line on the floor (continuous along x, no scrolling needed) + T marks every 2.1 m
    var laneLine = new THREE.Mesh(new THREE.PlaneGeometry(FLOOR_W, 0.25), new THREE.MeshStandardMaterial({ color: 0x10202c, roughness: 0.9 }));
    laneLine.rotation.x = -Math.PI / 2; laneLine.position.y = -1.995; laneLine.receiveShadow = true;
    pool.add(laneLine);
    var marks = new THREE.Group(); pool.add(marks);
    for (var mi = -10; mi <= 10; mi++) {
      var mk = new THREE.Mesh(new THREE.PlaneGeometry(0.08, 0.9), laneLine.material);
      mk.rotation.x = -Math.PI / 2; mk.position.set(mi * 2.1, -1.994, 0); mk.receiveShadow = true; marks.add(mk);
    }
    // lane ropes at z = ±1.25, floats every TILE, colour pattern period 2 floats
    var floatGeo = new THREE.CylinderGeometry(0.07, 0.07, TILE * 0.9, 14); floatGeo.rotateZ(Math.PI / 2);
    var NF = 80;
    var ropes = []; // [side][colour]; side 0 = right (z>0), 1 = left
    [1, -1].forEach(function (zs) {
      var pair = [0xd8433b, 0xf2f2f2].map(function (col) {
        var inst = new THREE.InstancedMesh(floatGeo, new THREE.MeshStandardMaterial({ color: col, roughness: 0.5 }), NF / 2);
        pool.add(inst); return inst;
      });
      pair.zs = zs; ropes.push(pair);
    });
    var dummy = new THREE.Object3D();

    // ---- water surface ----
    var WAT_W = 30, WAT_D = 12, WSX = 150, WSZ = 60;
    var waterGeo = new THREE.PlaneGeometry(WAT_W, WAT_D, WSX, WSZ); waterGeo.rotateX(-Math.PI / 2);
    var waterBase = waterGeo.attributes.position.array.slice();
    var water = new THREE.Mesh(waterGeo, new THREE.MeshPhongMaterial({
      color: 0x2f9ccc, specular: 0xbfe9ff, shininess: 90, transparent: true, opacity: 0.42,
      side: THREE.DoubleSide, depthWrite: false, flatShading: false
    }));
    water.renderOrder = 2;
    scene.add(water);

    // ---- swimmer (baked smooth body, skinned to the rig below) ----
    var BODY = window.SwimCoach3D[(opts.model || DEFAULT_MODEL) + 'Body'];
    var isMale = BODY.sex === 'male';
    var M = {
      body: new THREE.MeshStandardMaterial({ color: isMale ? 0xe0ac8a : 0xedc0a4, roughness: 0.5 }),
      cap: new THREE.MeshPhysicalMaterial({ color: isMale ? 0xf0f2f5 : 0xe8426f, roughness: 0.32, clearcoat: 0.6, clearcoatRoughness: 0.3 }),
      gog: new THREE.MeshStandardMaterial({ color: 0x14171c, roughness: 0.35 }),
      gogLens: new THREE.MeshPhysicalMaterial({ color: 0x1b4fd6, roughness: 0.05, metalness: 0.6, clearcoat: 1 })
    };
    var suitUniform = { value: new THREE.Color(isMale ? 0x101a33 : 0x152a57) };
    M.body.onBeforeCompile = function (sh) {
      sh.uniforms.suitColor = suitUniform;
      sh.vertexShader = 'attribute float suitF;\nvarying float vSuit;\n' +
        sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vSuit = suitF;');
      sh.fragmentShader = 'varying float vSuit;\nuniform vec3 suitColor;\n' +
        sh.fragmentShader
          .replace('#include <color_fragment>', '#include <color_fragment>\n  float sw = max(fwidth(vSuit), 1e-4);\n  float suitM = smoothstep(-sw, sw, vSuit);\n  diffuseColor.rgb = mix(diffuseColor.rgb, suitColor, suitM);')
          .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(roughnessFactor, 0.45, suitM);');
    };
    var clay = new THREE.MeshStandardMaterial({ color: 0xc9c4bc, roughness: 0.8 });
    var meshes = [];
    function mesh(geo, mat) { var m = new THREE.Mesh(geo, mat); m.castShadow = true; m.userData.mat = mat; meshes.push(m); return m; }

    var root = new THREE.Group(); scene.add(root);           // position (bob)
    var orient = new THREE.Group(); root.add(orient);       // standing frame → swim frame
    orient.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new V3(0, 0, -1), new V3(1, 0, 0), new V3(0, -1, 0)));
    // standing frame: +Y head, +Z chest (faces the pool floor), -X = swimmer's right
    var pitchG = new THREE.Group(); orient.add(pitchG);

    // bones from the baked rig (bind pose = arms/legs abducted by bindRotZ)
    var bones = {}, boneList = [];
    BODY.bones.forEach(function (b) {
      var bone = new THREE.Bone(); bone.name = b.name;
      bone.position.fromArray(b.offset); bone.rotation.z = b.bindRotZ;
      (b.parent ? bones[b.parent] : pitchG).add(bone);
      bones[b.name] = bone; boneList.push(bone);
    });
    var rollG = bones.hips, torso = bones.torso, neck = bones.neck, head = bones.head;

    function b64(s) { var bin = atob(s), u = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; }
    var bodyGeo = (function () {
      var n = BODY.count, q = new Uint16Array(b64(BODY.pos).buffer), pos = new Float32Array(n * 3);
      for (var i = 0; i < n; i++) for (var k = 0; k < 3; k++) pos[i * 3 + k] = BODY.bmin[k] + q[i * 3 + k] / 65535 * BODY.span[k];
      var sb = b64(BODY.suit), sf = new Float32Array(n);
      for (i = 0; i < n; i++) sf[i] = (sb[i] - 128) / 127;
      var sw = b64(BODY.skinWeight), wf = new Float32Array(n * 4);
      for (i = 0; i < n * 4; i++) wf[i] = sw[i] / 255;
      var g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('suitF', new THREE.BufferAttribute(sf, 1));
      g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(Array.from(b64(BODY.skinIndex)), 4));
      g.setAttribute('skinWeight', new THREE.BufferAttribute(wf, 4));
      g.setIndex(new THREE.BufferAttribute(new Uint16Array(b64(BODY.idx).buffer), 1));
      g.computeVertexNormals();
      return g;
    })();
    root.updateMatrixWorld(true);
    var skeleton = new THREE.Skeleton(boneList);
    var body = new THREE.SkinnedMesh(bodyGeo, M.body);
    body.castShadow = true; body.frustumCulled = false; body.userData.mat = M.body; meshes.push(body);
    pitchG.add(body);
    body.add(bones.hips); // keep the bone tree under the mesh's parent chain
    pitchG.updateMatrixWorld(true);
    body.bind(skeleton);

    // swim cap with a bun, goggles (rigid, on the head bone)
    var HC = BODY.headCenter, HR = BODY.headRadii;
    var capM = mesh(new THREE.SphereGeometry(1, 40, 24, 0, TAU, 0, 1.62), M.cap);
    capM.position.set(HC[0], HC[1] + 0.004, HC[2] - 0.004); capM.rotation.x = -0.5;
    capM.scale.set(HR[0] + 0.007, HR[1] + 0.008, HR[2] + 0.008); head.add(capM);
    var bun = mesh(new THREE.SphereGeometry(1, 24, 16), M.cap);
    bun.position.set(0, HC[1] + 0.035, HC[2] - HR[2] + 0.004); bun.scale.set(0.032, 0.03, 0.026); if (!isMale) head.add(bun);
    var face = new THREE.Object3D(); face.position.set(0, isMale ? 0.103 : 0.098, HC[2] + HR[2] - 0.004); head.add(face);
    [-1, 1].forEach(function (s) {
      var lens = mesh(new THREE.SphereGeometry(1, 20, 12, 0, TAU, 0, 1.2), M.gogLens);
      lens.scale.set(0.02, 0.013, 0.014); lens.rotation.set(Math.PI / 2, 0, 0); lens.rotation.order = 'YXZ'; lens.rotation.y = 0.32 * s;
      lens.position.set(0.032 * s, 0, -0.006 - 0.012 * Math.abs(s) * 0); face.add(lens);
      var rim = mesh(new THREE.TorusGeometry(1, 0.18, 8, 24), M.gog);
      rim.scale.set(0.021, 0.014, 0.02); rim.rotation.y = 0.32 * s; rim.position.set(0.032 * s, 0, -0.008); face.add(rim);
    });
    var bridge = mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.02, 6), M.gog); bridge.rotation.z = Math.PI / 2; bridge.position.set(0, 0.002, 0.004); face.add(bridge);
    var strap = mesh(new THREE.TorusGeometry(1, 0.06, 6, 48), M.gog);
    strap.rotation.x = Math.PI / 2 + 0.08; strap.position.set(HC[0], isMale ? 0.103 : 0.098, HC[2] - 0.005); strap.scale.set(HR[0] + 0.011, HR[2] + 0.011, 0.1); head.add(strap);
    var headMark = new THREE.Object3D(); headMark.position.fromArray(HC); head.add(headMark);
    var mouthMark = new THREE.Object3D(); mouthMark.position.set(0, HC[1] - 0.075, HC[2] + HR[2] - 0.012); head.add(mouthMark);

    function marker(parent, y) { var o = new THREE.Object3D(); o.position.y = y; parent.add(o); return o; }
    var R = { arm: { sh: bones.R_sh, el: bones.R_el, wr: bones.R_wr, tip: marker(bones.R_wr, isMale ? -0.2 : -0.185) },
              leg: { hp: bones.R_hip, kn: bones.R_kn, an: bones.R_an, toe: marker(bones.R_an, isMale ? -0.2 : -0.19) } };
    var Lf = { arm: { sh: bones.L_sh, el: bones.L_el, wr: bones.L_wr, tip: marker(bones.L_wr, isMale ? -0.2 : -0.185) },
               leg: { hp: bones.L_hip, kn: bones.L_kn, an: bones.L_an, toe: marker(bones.L_an, isMale ? -0.2 : -0.19) } };

    // 2-bone arm IK. side: -1 right (out = -X), +1 left (out = +X). Torso frame: +Y fwd, +Z down.
    var _d1 = new V3(), _d2 = new V3(), _n = new V3(), _e = new V3(), _w = new V3(), _p = new V3(), _h = new V3(), _m = new THREE.Matrix4(),
        _c = new V3(), _ax = new V3(), _q = new THREE.Quaternion(), _bx = new V3(), _by = new V3();
    var _roll = 0;
    var SHOULDER_BACK_LIMIT = 0.0; // sin of the max angle behind the shoulder line
    // error demo (常见错误): a variant rewrites the correct pose; null = correct technique (unchanged)
    var variant = null;
    function pose(p) {
      var P = poseAt(p);
      if (variant && variant.pose) P = variant.pose(P, p, VARIANT_HELPERS) || P;
      return P;
    }
    function toTorso(v, arr, side) { // water frame → torso frame (undo body roll about the long axis)
      var x = arr[0] * side, z = arr[2], c = Math.cos(-_roll), sn = Math.sin(-_roll);
      return v.set(x * c + z * sn, arr[1], -x * sn + z * c);
    }
    function perp(v, axis) { return v.addScaledVector(axis, -v.dot(axis)); }
    function applyArm(A, s, side) {
      var L1 = A.el.position.length(), L2 = A.wr.position.length();
      toTorso(_e, s.E, side); toTorso(_p, s.P, side).normalize();
      _d1.copy(_e).normalize();
      // shoulder safety: the upper arm never goes behind the line of the shoulders (torso -Z = the back);
      // the height of the recovery comes from body roll, not from horizontally extending the shoulder
      // (only matters while the arm is out to the side; once it reaches forward, above the back is normal flexion)
      var bl = variant && variant.shoulderBackLimit !== undefined ? variant.shoulderBackLimit : SHOULDER_BACK_LIMIT;
      if (typeof bl === 'object') bl = side < 0 ? bl.right : bl.left; // error variants may limit one side only
      var zLim = bl - 0.9 * Math.max(0, _d1.y);
      if (_d1.z < zLim) {
        var hz = Math.sqrt(Math.max(1e-6, 1 - zLim * zLim) / Math.max(1e-6, _d1.x * _d1.x + _d1.y * _d1.y));
        _d1.set(_d1.x * hz, _d1.y * hz, zLim);
      }
      toTorso(_d2, s.F, side).normalize();
      var cosEl = Math.max(-1, Math.min(1, _d1.dot(_d2))), el = Math.acos(cosEl);
      // flexion plane normal n (forearm side of the upper arm); fall back to "down" / "back" for a straight arm
      _n.copy(_d2); perp(_n, _d1);
      _h.set(0, 0, 1); if (Math.abs(_d1.z) > 0.9) _h.set(0, -1, 0); perp(_h, _d1).normalize();
      var sw = Math.min(1, Math.max(0, (el - 0.05) / 0.3));
      if (_n.lengthSq() < 1e-8) _n.copy(_h); else _n.normalize().multiplyScalar(sw).addScaledVector(_h, 1 - sw);
      _n.normalize();
      // shoulder rotation: local -Y → d1, local +Z → n
      _by.copy(_d1).negate(); _bx.crossVectors(_by, _n);
      _m.makeBasis(_bx, _by, _n);
      A.sh.quaternion.setFromRotationMatrix(_m);
      // elbow flexion, then forearm twist so the palm (wrist local -Z) faces P
      A.el.rotation.set(-el, 0, 0);
      A.el.updateMatrixWorld(true);
      A.sh.parent.updateMatrixWorld(true);
      // work in torso space: elbow-local axes after flexion
      _q.copy(A.sh.quaternion).multiply(A.el.quaternion);
      _c.set(0, 0, -1).applyQuaternion(_q);              // current palm normal
      _ax.set(0, 1, 0).applyQuaternion(_q);              // twist axis (= -forearm direction)
      perp(_p, _ax); var tw = 0;
      if (_p.lengthSq() > 1e-6) { _p.normalize(); tw = Math.atan2(_h.crossVectors(_c, _p).dot(_ax), _c.dot(_p)); }
      A.el.rotation.set(-el, tw, 0);
      A.wr.rotation.set(s.wr, 0, 0);
      s.el = el;
      var a = Math.atan2(_d1.z, _d1.y); s.a = (a + TAU) % TAU;
    }
    function applyLeg(G, s, side) {
      // abd: legs swung sideways (error variants, breaststroke kick); rot: hip internal rotation (+ = knee turns in, foot swings out);
      // twist: foot turned out about the shin axis (+ = toes out); both only set by breaststroke. side: -1 right, +1 left
      G.hp.rotation.order = 'XZY'; // twist about the thigh first, then abduct, then flex
      G.hp.rotation.set(-s.hip, -side * (s.rot || 0), s.abd || 0);
      G.kn.rotation.set(s.knee, 0, 0);
      G.an.rotation.order = 'YXZ'; // flex the ankle first, then turn the foot about the shin
      G.an.rotation.set(-s.ankle, side * (s.twist || 0), 0);
    }
    function applyPose(P) {
      root.position.set(P.shiftX || 0, P.bob, P.shiftZ || 0); // shiftX/shiftZ only set by error variants (hips pushed sideways)
      root.rotation.y = P.yaw || 0; // only error variants set yaw (body snaking)
      pitchG.rotation.x = P.pitch;
      rollG.rotation.y = P.hipRoll;
      torso.rotation.set(P.torsoPitch || 0, P.torsoRoll, 0); // torsoPitch only set by breaststroke (chest lifts over the hips)
      neck.rotation.order = P.headOrder || 'XYZ'; // error variants only: 'YXZ' nods the head about its own turned axis (look toward the feet)
      neck.rotation.set(P.headPitch !== undefined ? P.headPitch : -0.08, P.headRel, 0); // head stays in line with the spine: it rotates to breathe, never lifts (headPitch only set by error variants)
      _roll = P.hipRoll + P.torsoRoll;
      applyArm(R.arm, P.right, -1); applyArm(Lf.arm, P.left, 1);
      applyLeg(R.leg, P.rightLeg, -1); applyLeg(Lf.leg, P.leftLeg, 1);
      root.updateMatrixWorld(true);
    }

    // ---- hand path table (body frame, sampled over one cycle) ----
    var NS = 120;
    var tmp = new V3();
    function buildHandTable() {
      var tab = { right: [], left: [] };
      var vs = varScale();
      var ns = (variant && variant.hideTrails === true && !(variant && variant.legTrails)) ? 2 : Math.round(NS * vs);
      placeProps();
      for (var i = 0; i < ns; i++) {
        applyPose(pose(i / ns));
        tab.right.push(R.arm.tip.getWorldPosition(new V3()));
        tab.left.push(Lf.arm.tip.getWorldPosition(new V3()));
        if (variant && variant.legTrails) { // drills: right knee + toe paths (whip kick close-up)
          (tab.rKnee = tab.rKnee || []).push(R.leg.kn.getWorldPosition(new V3()));
          (tab.rToe = tab.rToe || []).push(R.leg.toe.getWorldPosition(new V3()));
        }
      }
      return tab;
    }
    var handTable = buildHandTable();
    var refTable = handTable; // correct-technique paths, drawn faintly while an error variant is shown
    function sampleTable(tab, p) {
      var n = tab.length, f = (((p % 1) + 1) % 1) * n, i0 = Math.floor(f) % n, i1 = (i0 + 1) % n, u = f - Math.floor(f);
      return tmp.copy(tab[i0]).lerp(tab[i1], u);
    }
    var TRAIL_N = 100;
    function makeTrail(color) {
      var geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TRAIL_N * 3), 3));
      var cols = new Float32Array(TRAIL_N * 3), c = new THREE.Color(color), bg = new THREE.Color(0x0b1524);
      for (var k = 0; k < TRAIL_N; k++) { var cc = bg.clone().lerp(c, Math.pow(k / (TRAIL_N - 1), 0.7)); cols[k * 3] = cc.r; cols[k * 3 + 1] = cc.g; cols[k * 3 + 2] = cc.b; }
      geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
      var line = new THREE.Line(geo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.95 }));
      line.frustumCulled = false; line.renderOrder = 3;
      scene.add(line); return line;
    }
    // hand path colours, the same everywhere: left hand blue, right hand green; an error variant's own paths orange
    var stdTrails = { right: makeTrail(0x59ff8a), left: makeTrail(0x40d8ff) };
    var errTrails = { right: makeTrail(0xffa040), left: makeTrail(0xffa040) };
    var trails = stdTrails;
    var refTrails = { right: makeTrail(0x59ff8a), left: makeTrail(0x40d8ff) };
    refTrails.right.material.opacity = refTrails.left.material.opacity = 1;
    var legTrails = { rKnee: makeTrail(0xc89bff), rToe: makeTrail(0xffd27a) }; // drills only (variant.legTrails)
    legTrails.rKnee.visible = legTrails.rToe.visible = false;
    var showTrails = opts.trails !== false;

    // ---- drill props (分解练习, js/scene3d/freestyle-drills.js): kickboard held by both hands ----
    var board = (function () {
      var Lb = 0.46, Wb = 0.30, r = 0.11, sh = new THREE.Shape();
      // outline in (x = forward, y = across); rounded front, square-ish back
      sh.moveTo(-Lb / 2, -Wb / 2); sh.lineTo(Lb / 2 - r, -Wb / 2);
      sh.quadraticCurveTo(Lb / 2, -Wb / 2, Lb / 2, -Wb / 2 + r); sh.lineTo(Lb / 2, Wb / 2 - r);
      sh.quadraticCurveTo(Lb / 2, Wb / 2, Lb / 2 - r, Wb / 2); sh.lineTo(-Lb / 2 + 0.03, Wb / 2);
      sh.quadraticCurveTo(-Lb / 2, Wb / 2, -Lb / 2, Wb / 2 - 0.03); sh.lineTo(-Lb / 2, -Wb / 2 + 0.03);
      sh.quadraticCurveTo(-Lb / 2, -Wb / 2, -Lb / 2 + 0.03, -Wb / 2);
      var g = new THREE.ExtrudeGeometry(sh, { depth: 0.035, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.008, bevelSegments: 2, curveSegments: 10 });
      g.rotateX(-Math.PI / 2); g.translate(0, -0.0175, 0); // flat, centred on its thickness; shape y → world -z
      var mat = new THREE.MeshStandardMaterial({ color: 0xffb21e, roughness: 0.55 });
      var m = mesh(g, mat); m.visible = false; scene.add(m);
      return m;
    })();
    var _hm = new V3();
    function varScale() { return variant && variant.cycleScale ? variant.cycleScale : 1; }
    function placeProps() {
      var fistOn = !!(variant && variant.prop === 'fist');
      var fx = fistOn ? 0.88 : 1, fy = fistOn ? 0.45 : 1, fz = fistOn ? 2.1 : 1;
      R.arm.wr.scale.set(fx, fy, fz);
      Lf.arm.wr.scale.set(fx, fy, fz);
      var on = !!(variant && variant.prop === 'kickboard');
      if (!board) return;
      board.visible = on;
      if (!on) return;
      R.arm.tip.getWorldPosition(_hm); var lx = _hm.x, ly = _hm.y, lz = _hm.z;
      Lf.arm.tip.getWorldPosition(_hm);
      // hands rest on the back half of the board; the board floats with its top at the hands
      board.position.set((lx + _hm.x) / 2 + 0.13, Math.min((ly + _hm.y) / 2 - 0.028, 0.0), (lz + _hm.z) / 2);
    }
    // pool scroll: drills swim slower (kick only). Keep speed * DURATION * cycleScale a multiple of 0.7 m (2 floats) so the loop is seamless
    function drillSpeed() { return variant && variant.isDrill && variant.speed ? variant.speed : 0; }
    function poolSpeed() { return drillSpeed() || SPEED; }
    function poolDist(q) { var ds = drillSpeed(), vs = varScale(); return ds ? ds * DURATION * vs * q : distAt(q * vs); } // metres travelled at cycle fraction q

    // ---- state ----
    var curT = 0, curPose = poseAt(0);
    var view = 'side', display = 'full';
    var W = 1, H = 1;

    function setTime(t) {
      var vs = varScale(), D = DURATION * vs;
      curT = ((t % D) + D) % D;
      var p = curT / D;
      curPose = pose(p);
      applyPose(curPose);
      placeProps();
      var dist = poolDist(p);            // metres travelled in this cycle (0..2.1 at race speed)
      // floor + marks + ropes scroll backward
      floorTex.offset.x = dist / TILE;
      marks.position.x = -dist;
      marks.visible = !drillSpeed() || Math.abs(drillSpeed() * D / 2.1 - Math.round(drillSpeed() * D / 2.1)) < 1e-6; // T marks every 2.1 m only loop at matching distances
      var shift = dist % (TILE * 2);
      ropes.forEach(function (pair) {
        var counts = [0, 0];
        for (var k = 0; k < NF; k++) {
          var x = (k - NF / 2) * TILE - shift;
          var ci = k % 2;
          dummy.position.set(x, 0.01 * Math.sin(TAU * (x + dist) / 2.1 * 3), 1.25 * pair.zs);
          dummy.updateMatrix();
          pair[ci].setMatrixAt(counts[ci]++, dummy.matrix);
        }
        pair[0].instanceMatrix.needsUpdate = pair[1].instanceMatrix.needsUpdate = true;
      });
      updateWater(p * vs, distAt(p * vs)); // water waves keep the stroke's own rhythm
      updateTrails(p);
      requestRender();
    }

    // water surface height at swimmer-relative (x, z) for cycle fraction p
    function waterY(x, z, p, dist) { return MO && MO.waterY ? MO.waterY(x, z, p, dist) : freeWaterY(x, z, p, dist); }
    function freeWaterY(x, z, p, dist) {
      var ph = TAU * p, xw = x + dist; // world-water coordinates (static water, swimmer moves)
      var y = 0.018 * Math.sin(TAU * xw / 2.1 * 2 + ph * 1) +
              0.012 * Math.sin(TAU * (xw / 2.1 * 3 + z * 0.6) - ph * 2) +
              0.008 * Math.sin(TAU * (z / 1.3) + ph * 3);
      var az = Math.abs(z);
      // bow wave pushed up in front of the head
      y += 0.04 * Math.exp(-((x - 0.95) * (x - 0.95) * 10 + z * z * 25));
      // troughs beside the head (where the swimmer breathes) and beside the shoulders
      y -= 0.14 * Math.exp(-((x - 0.70) * (x - 0.70) * 30 + (az - 0.17) * (az - 0.17) * 60));
      y -= 0.035 * Math.exp(-((x - 0.42) * (x - 0.42) * 8 + (az - 0.35) * (az - 0.35) * 30));
      // wake behind
      if (x < 0.3) y += 0.012 * Math.exp(-z * z * 3) * Math.sin(TAU * (x * 1.6 - p * 3)) * Math.exp((x - 0.3) * 0.5);
      return y;
    }
    function updateWater(p, dist) {
      var pos = waterGeo.attributes.position.array;
      for (var i = 0; i < pos.length; i += 3) pos[i + 1] = waterY(waterBase[i], waterBase[i + 2], p, dist);
      waterGeo.attributes.position.needsUpdate = true;
      waterGeo.computeVertexNormals();
    }

    function updateTrails(p) {
      ['rKnee', 'rToe'].forEach(function (k) {
        var on = !!(variant && variant.legTrails && handTable[k]);
        legTrails[k].visible = showTrails && on;
        if (on) fillTrail(legTrails[k], handTable[k], p);
      });
      var errOn = !!(variant && variant.pose && !variant.isTiming && !variant.isDrill); // stroke-timing variants and drills are correct technique
      trails = errOn ? errTrails : stdTrails;
      ['right', 'left'].forEach(function (s) {
        (errOn ? stdTrails : errTrails)[s].visible = false;
        var refOn = !!(variant && variant.refTrail && variant.refTrail.indexOf(s) >= 0);
        refTrails[s].visible = showTrails && refOn;
        if (refOn) fillTrail(refTrails[s], refTable[s], p);
        var hide = !!(variant && variant.hideTrails && (variant.hideTrails === true || variant.hideTrails.indexOf(s) >= 0)); // drills: hands that only hold still
        trails[s].visible = showTrails && !hide && !(refOn && variant.refOnly); // refOnly: correct demo of an error, its path drawn green
        fillTrail(trails[s], handTable[s], p);
      });
    }
    function fillTrail(line, table, p) {
      {
        var arr = line.geometry.attributes.position.array;
        for (var k = 0; k < TRAIL_N; k++) {
          var back = (TRAIL_N - 1 - k) / (TRAIL_N - 1); // 1 cycle ago .. now
          var v = sampleTable(table, p - back);
          arr[k * 3] = v.x - (poolDist(p) - poolDist(p - back)); // path relative to still water
          arr[k * 3 + 1] = v.y + (root.position.y - (-0.17)) * 0;
          arr[k * 3 + 2] = v.z;
        }
        line.geometry.attributes.position.needsUpdate = true;
      }
    }

    // ---- views ----
    var TARGET = new V3(-0.05, -0.22, 0);
    var orbit = { az: 0.9, el: 0.25, r: 4.2 };
    var zoomK = { side: 1, under: 1, front: 1, top: 1, legs: 1 }; // per-view wheel zoom (dolly toward the look point)
    function viewSpec(name) {
      var s = baseViewSpec(name), k = zoomK[name];
      if (k && k !== 1) s.pos = s.look.clone().add(s.pos.clone().sub(s.look).multiplyScalar(k));
      return s;
    }
    function baseViewSpec(name) {
      switch (name) {
        case 'under': return { pos: new V3(-0.1, -1.95, 0.001), look: new V3(-0.1, -0.15, 0), up: new V3(0, 0, 1), fov: 42 }; // straight up from below, swimmer across the frame
        case 'front': return { pos: new V3(2.2, -0.14, 0.0), look: new V3(0.1, -0.2, 0), up: new V3(0, 1, 0), fov: 44 }; // just under the surface
        case 'top': return { pos: new V3(-0.1, 3.9, 0.001), look: new V3(-0.1, -0.2, 0), up: new V3(0, 0, -1), fov: 38 };
        case 'free': return { pos: orbitPos(), look: TARGET.clone(), up: new V3(0, 1, 0), fov: 40 };
        case 'legs': return { pos: new V3(-0.8, -0.2, 2.0), look: new V3(-0.8, -0.12, 0), up: new V3(0, 1, 0), fov: 36 }; // drills: side close-up of the legs, from the right
        default: return { pos: new V3(-0.05, 0.85, 3.3), look: new V3(-0.05, -0.2, 0), up: new V3(0, 1, 0), fov: 40 }; // side, from above the water
      }
    }
    function orbitPos() {
      return new V3(
        TARGET.x + orbit.r * Math.cos(orbit.el) * Math.sin(orbit.az) * -1 + 0,
        TARGET.y + orbit.r * Math.sin(orbit.el),
        TARGET.z + orbit.r * Math.cos(orbit.el) * Math.cos(orbit.az)
      );
    }
    var camState = viewSpec('side');
    var tween = null;
    function applyCam(s) {
      camera.position.copy(s.pos); camera.up.copy(s.up); camera.fov = s.fov; camera.updateProjectionMatrix(); camera.lookAt(s.look);
    }
    applyCam(camState);
    function setView(name) {
      if (['side', 'under', 'front', 'top', 'free', 'legs'].indexOf(name) < 0) name = 'side';
      if (name === 'free' && view !== 'free') {
        // start the orbit from the current camera position
        var d = camera.position.clone().sub(TARGET);
        orbit.r = Math.min(9, Math.max(1.5, d.length()));
        orbit.el = Math.max(-1.45, Math.min(1.45, Math.asin(d.y / d.length())));
        orbit.az = orbitAz(d);
      }
      view = name;
      var from = { pos: camera.position.clone(), look: currentLook.clone(), up: camera.up.clone(), fov: camera.fov };
      var to = viewSpec(name);
      tween = { from: from, to: to, t0: performance.now(), dur: 650 };
      requestRender();
    }
    var currentLook = camState.look.clone();
    function stepTween(now) {
      if (!tween) return false;
      var u = Math.min(1, (now - tween.t0) / tween.dur);
      var e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
      var f = tween.from, t = tween.to;
      camera.position.lerpVectors(f.pos, t.pos, e);
      // keep the camera away from the water surface skin while flying through it
      currentLook.lerpVectors(f.look, t.look, e);
      camera.up.lerpVectors(f.up, t.up, e).normalize();
      camera.fov = f.fov + (t.fov - f.fov) * e; camera.updateProjectionMatrix();
      camera.lookAt(currentLook);
      if (u >= 1) tween = null;
      return !!tween;
    }

    // free orbit interaction (drag in any view switches to free)
    var drag = null;
    var el = renderer.domElement;
    function onDown(ev) { drag = { x: ev.clientX, y: ev.clientY }; el.setPointerCapture && el.setPointerCapture(ev.pointerId); }
    function onMove(ev) {
      if (!drag) return;
      var dx = ev.clientX - drag.x, dy = ev.clientY - drag.y;
      if (view !== 'free') { if (Math.abs(dx) + Math.abs(dy) < 4) return; tween = null; setViewImmediateFree(); }
      drag.x = ev.clientX; drag.y = ev.clientY;
      orbit.az += dx * 0.008; orbit.el = Math.max(-1.45, Math.min(1.45, orbit.el + dy * 0.006));
      applyCam(viewSpec('free')); currentLook.copy(TARGET); requestRender();
    }
    function onUp() { drag = null; }
    function onWheel(ev) {
      ev.preventDefault();
      var f = Math.exp(ev.deltaY * 0.001);
      if (view !== 'free') {
        // zoom inside the current preset view; keep its orientation
        tween = null;
        zoomK[view] = Math.max(0.35, Math.min(view === 'under' ? 1 : 2.5, (zoomK[view] || 1) * f)); // under: camera already sits just above the pool floor
        var vs = viewSpec(view); applyCam(vs); currentLook.copy(vs.look); requestRender();
        return;
      }
      orbit.r = Math.max(1.2, Math.min(10, orbit.r * f));
      applyCam(viewSpec('free')); currentLook.copy(TARGET); requestRender();
    }
    // azimuth for the free orbit; from straight above/below the azimuth is undefined,
    // so use 0 (camera on the +z side) which keeps the swimmer across the screen
    function orbitAz(d) {
      var h = Math.sqrt(d.x * d.x + d.z * d.z);
      return h < 0.3 * d.length() ? 0 : Math.atan2(-d.x, d.z);
    }
    function setViewImmediateFree() {
      var d = camera.position.clone().sub(TARGET);
      orbit.r = Math.min(9, Math.max(1.5, d.length()));
      orbit.el = Math.max(-1.45, Math.min(1.45, Math.asin(d.y / d.length())));
      orbit.az = orbitAz(d);
      view = 'free';
      if (opts.onViewChange) try { opts.onViewChange('free'); } catch (e) {}
    }
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    el.addEventListener('wheel', onWheel, { passive: false });

    // ---- display modes ----
    function setDisplay(name) {
      if (['full', 'body', 'clay'].indexOf(name) < 0) name = 'full';
      display = name;
      var withWater = name === 'full';
      water.visible = withWater; pool.visible = withWater;
      meshes.forEach(function (m) { m.material = name === 'clay' ? clay : m.userData.mat; });
      requestRender();
    }

    // ---- render ----
    var raf = 0, disposed = false;
    function requestRender() { if (!raf && !disposed) raf = requestAnimationFrame(frame); }
    function frame(now) {
      raf = 0;
      var more = stepTween(now);
      var underwater = camera.position.y < (display === 'full' ? 0.0 : -999);
      if (display !== 'full') { scene.background.copy(BG_PLAIN); scene.fog = null; }
      else if (underwater) { scene.background.copy(BG_WATER); scene.fog = fogWater; }
      else { scene.background.copy(BG_AIR); scene.fog = null; }
      ropes.forEach(function (pair) {
        var hide = camera.position.z * pair.zs > 1.4 || view === 'legs'; // leg close-up: no ropes behind the legs
        pair[0].visible = pair[1].visible = !hide;
      });
      renderer.render(scene, camera);
      if (more) requestRender();
    }

    function resize(w, h) {
      W = Math.max(1, w | 0); H = Math.max(1, h | 0);
      renderer.setSize(W, H, false);
      camera.aspect = W / H; camera.updateProjectionMatrix();
      requestRender();
    }

    // ---- metrics (x forward, y up, z right; degrees / metres) ----
    var wp = new V3();
    function worldOf(o) { return o.getWorldPosition(wp).clone(); }
    function deg(r) { return r * 180 / Math.PI; }
    function getMetrics(t) {
      if (t !== undefined && Math.abs(t - curT) > 1e-6) { var keep = curT; setTime(t); var m = getMetrics(); setTime(keep); return m; }
      var P = curPose;
      var hipsX = 0, hipsZ = 0; // hips at origin
      var re = worldOf(R.arm.el), le = worldOf(Lf.arm.el), rw = worldOf(R.arm.wr), lw = worldOf(Lf.arm.wr);
      var rh = worldOf(R.arm.tip), lh = worldOf(Lf.arm.tip), rf = worldOf(R.leg.toe), lf = worldOf(Lf.leg.toe);
      var hd = worldOf(headMark);
      var rs = worldOf(R.arm.sh), ls = worldOf(Lf.arm.sh), rk = worldOf(R.leg.kn), lk = worldOf(Lf.leg.kn);
      var rhp = worldOf(R.leg.hp), lhp = worldOf(Lf.leg.hp), nk = worldOf(neck), fc = worldOf(face);
      function armM(s, tip) {
        var a = ((s.a % TAU) + TAU) % TAU;
        return { shoulder: deg(a), elbow: 180 - deg(s.el), handDepth: -tip.y };
      }
      function legM(s, toe) { return { knee: 180 - deg(s.knee), footDepth: -toe.y, hip: deg(s.hip) }; }
      return {
        t: curT, phase: P.p,
        bodyRoll: deg(P.hipRoll + P.torsoRoll),
        hipRoll: deg(P.hipRoll),
        headYaw: deg(-(P.hipRoll + P.torsoRoll + P.headRel)),
        breathing: P.breath > 0.5,
        speed: poolSpeed(),
        arms: { left: armM(P.left, lh), right: armM(P.right, rh) },
        legs: { left: legM(P.leftLeg, lf), right: legM(P.rightLeg, rf) },
        top: {
          head: [hd.x - hipsX, hd.z - hipsZ], leftHand: [lh.x, lh.z], rightHand: [rh.x, rh.z],
          leftFoot: [lf.x, lf.z], rightFoot: [rf.x, rf.z], leftElbow: [le.x, le.z], rightElbow: [re.x, re.z]
        },
        side: { leftHand: [lh.x, lh.y], rightHand: [rh.x, rh.y], leftElbow: [le.x, le.y], rightElbow: [re.x, re.y], leftWrist: [lw.x, lw.y], rightWrist: [rw.x, rw.y] },
        joints: { rightElbow: re.toArray(), rightWrist: rw.toArray(), rightTip: rh.toArray(), leftElbow: le.toArray(), leftWrist: lw.toArray(), leftTip: lh.toArray(),
                  rightShoulder: rs.toArray(), leftShoulder: ls.toArray(), rightHip: rhp.toArray(), leftHip: lhp.toArray(),
                  rightKnee: rk.toArray(), leftKnee: lk.toArray(), rightToe: rf.toArray(), leftToe: lf.toArray(),
                  neck: nk.toArray(), head: hd.toArray(), face: fc.toArray() },
        goggles: goggleInfo(),
        mouth: (function () { var v = worldOf(mouthMark), pw = curT / DURATION; return { pos: v.toArray(), aboveWater: v.y - waterY(v.x, v.z, pw, distAt(pw)) }; })(),
        variant: variant ? variant.id || true : null
      };
    }

    // goggle lenses: world position of each lens and whether it is above the local water surface
    var lensObjs = face.children.filter(function (o) { return o.material === M.gogLens; });
    function goggleInfo() {
      var pw = curT / DURATION, dist = distAt(pw);
      return lensObjs.map(function (o) {
        var v = o.getWorldPosition(new V3()), w = waterY(v.x, v.z, pw, dist);
        return { pos: v.toArray(), depth: -v.y, surfaceY: w, aboveWater: v.y - w };
      });
    }

    function setVariant(v) {
      variant = v || null;
      placeProps();
      handTable = variant && variant.pose ? buildHandTable() : refTable;
      setTime(curT);
    }

    function dispose() {
      disposed = true;
      if (raf) cancelAnimationFrame(raf);
      el.removeEventListener('pointerdown', onDown); el.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp); el.removeEventListener('wheel', onWheel);
      scene.traverse(function (o) {
        if (o.geometry) o.geometry.dispose();
        if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(function (m) { if (m.map) m.map.dispose(); m.dispose(); });
      });
      clay.dispose(); skeleton.dispose(); Object.keys(M).forEach(function (k) { M[k].dispose(); });
      renderer.dispose();
      if (el.parentNode) el.parentNode.removeChild(el);
    }

    var rect = container.getBoundingClientRect();
    resize(rect.width || container.clientWidth || 800, rect.height || container.clientHeight || 450);
    setDisplay(opts.display || 'full');
    if (opts.view) { view = opts.view; camState = viewSpec(opts.view); applyCam(camState); currentLook.copy(camState.look); }
    setTime(0);

    return {
      duration: DURATION,
      phases: PHASES.map(function (ph) { return { id: ph.id, t: +(ph.f * DURATION).toFixed(3) }; }),
      setTime: setTime,
      setView: setView,
      setDisplay: setDisplay,
      setTrails: function (on) { showTrails = !!on; setTime(curT); },
      setVariant: setVariant,   // error demo: object from SwimCoach3D.freestyleErrors, or null for correct technique
      resize: resize,
      getMetrics: getMetrics,
      dispose: dispose,
      get view() { return view; }
    };
  }

  var sceneDef = {
    duration: FREE_DURATION,
    create: function (containerEl, opts) {
      opts = opts || {};
      return loadThree(opts.model || DEFAULT_MODEL).then(function (THREE) { return build(THREE, containerEl, opts); });
    }
  };

  window.SwimCoach3D = window.SwimCoach3D || {};
  window.SwimCoach3D.freestyle = sceneDef;
  window.SwimCoach3D.poseAt = freePoseAt;
  if (window.SwimCoach && typeof window.SwimCoach.registerScene === 'function') {
    window.SwimCoach.registerScene('freestyle', sceneDef);
  }
})();
