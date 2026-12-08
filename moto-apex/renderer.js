import * as THREE from 'three';

function buildRibbonGeometry(samples, halfStart, halfEnd, yOffset) {
  const n = samples.length;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= n; i++) {
    const s = samples[i % n];
    const x1 = s.x + s.nx * halfStart;
    const z1 = s.z + s.nz * halfStart;
    const x2 = s.x + s.nx * halfEnd;
    const z2 = s.z + s.nz * halfEnd;

    positions.push(x1, yOffset, z1, x2, yOffset, z2);
    const v = i / n;
    uvs.push(0, v * 28, 1, v * 28);
  }

  for (let i = 0; i < n; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    indices.push(a, b, c, b, d, c);
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

function buildSegmentRibbon(samples, startIdx, endIdx, halfStart, halfEnd, yOffset) {
  const n = samples.length;
  const count = endIdx - startIdx;
  if (count <= 0) return null;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let k = 0; k <= count; k++) {
    const s = samples[(startIdx + k) % n];
    const x1 = s.x + s.nx * halfStart;
    const z1 = s.z + s.nz * halfStart;
    const x2 = s.x + s.nx * halfEnd;
    const z2 = s.z + s.nz * halfEnd;
    positions.push(x1, yOffset, z1, x2, yOffset, z2);
    uvs.push(0, k / count, 1, k / count);
  }

  for (let k = 0; k < count; k++) {
    const a = k * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    indices.push(a, b, c, b, d, c);
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

function buildWallGeometry(samples, offset, height = 1.25, startIdx = 0, endIdx = samples.length, offsetFn = null) {
  const n = samples.length;
  const count = endIdx - startIdx;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let k = 0; k <= count; k++) {
    const idx = (startIdx + k) % n;
    const s = samples[idx];
    const off = offsetFn ? offsetFn(s, idx) : offset;
    const x = s.x + s.nx * off;
    const z = s.z + s.nz * off;
    positions.push(x, 0, z, x, height, z);
    const v = k / count;
    uvs.push(0, v * 28, 1, v * 28);
  }

  for (let k = 0; k < count; k++) {
    const a = k * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    indices.push(a, b, c, b, d, c);
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

function createKerbTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(0, 0, 64, 128);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 128, 64, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 3);
  return tex;
}

function createAsphaltTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#1e2430';
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 420; i++) {
    const shade = 24 + Math.floor(Math.random() * 20);
    ctx.fillStyle = `rgb(${shade},${shade + 4},${shade + 10})`;
    ctx.fillRect(Math.random() * 128, Math.random() * 128, 2, 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 6);
  return tex;
}

function createMotoMesh(colorHex) {
  const root = new THREE.Group();

  // Lean & pitch pivot sits at tire contact patch
  const leanPivot = new THREE.Group();
  root.add(leanPivot);

  const pitchPivot = new THREE.Group();
  leanPivot.add(pitchPivot);

  const paintMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.25, metalness: 0.35 });
  const carbonMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.45, metalness: 0.5 });
  const tireMat = new THREE.MeshStandardMaterial({ color: '#0b0f17', roughness: 0.85, metalness: 0.05 });
  const rotorMat = new THREE.MeshStandardMaterial({
    color: '#475569',
    roughness: 0.4,
    metalness: 0.7,
    emissive: new THREE.Color('#f97316'),
    emissiveIntensity: 0
  });
  const suitMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.55, metalness: 0.1 });
  const helmetMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.2, metalness: 0.3 });

  // Wheels
  const wheelGeo = new THREE.CylinderGeometry(0.31, 0.31, 0.19, 18);
  wheelGeo.rotateZ(Math.PI / 2);

  const frontWheel = new THREE.Mesh(wheelGeo, tireMat);
  frontWheel.position.set(0, 0.31, 0.72);
  frontWheel.castShadow = true;
  pitchPivot.add(frontWheel);

  const rotorGeo = new THREE.CylinderGeometry(0.19, 0.19, 0.21, 16);
  rotorGeo.rotateZ(Math.PI / 2);
  const frontRotor = new THREE.Mesh(rotorGeo, rotorMat);
  frontWheel.add(frontRotor);

  const rearWheel = new THREE.Mesh(wheelGeo, tireMat);
  rearWheel.position.set(0, 0.31, -0.72);
  rearWheel.castShadow = true;
  pitchPivot.add(rearWheel);

  // Frame & engine block
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.38, 1.05), carbonMat);
  chassis.position.set(0, 0.54, 0);
  chassis.castShadow = true;
  pitchPivot.add(chassis);

  // Tank & fairing
  const tank = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.26, 0.64), paintMat);
  tank.position.set(0, 0.78, 0.08);
  tank.castShadow = true;
  pitchPivot.add(tank);

  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.34, 0.52), paintMat);
  nose.position.set(0, 0.74, 0.58);
  nose.rotation.x = 0.28;
  nose.castShadow = true;
  pitchPivot.add(nose);

  // Front MotoGP winglets
  const wingletGeo = new THREE.BoxGeometry(0.62, 0.04, 0.14);
  const winglets = new THREE.Mesh(wingletGeo, carbonMat);
  winglets.position.set(0, 0.74, 0.68);
  pitchPivot.add(winglets);

  // Windscreen
  const screenMat = new THREE.MeshStandardMaterial({ color: '#38bdf8', transparent: true, opacity: 0.45, roughness: 0.1 });
  const windscreen = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.28), screenMat);
  windscreen.position.set(0, 0.94, 0.52);
  windscreen.rotation.x = -0.55;
  pitchPivot.add(windscreen);

  // Tail unit & exhaust
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.52), paintMat);
  tail.position.set(0, 0.78, -0.58);
  tail.rotation.x = -0.15;
  pitchPivot.add(tail);

  // Rider pivot (hangs off inside corner + tucks forward)
  const riderPivot = new THREE.Group();
  riderPivot.position.set(0, 0.78, -0.05);
  pitchPivot.add(riderPivot);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.48, 0.24), suitMat);
  torso.position.set(0, 0.28, 0.05);
  torso.rotation.x = 0.65;
  torso.castShadow = true;
  riderPivot.add(torso);

  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 12), helmetMat);
  helmet.position.set(0, 0.52, 0.28);
  helmet.castShadow = true;
  riderPivot.add(helmet);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, 0.12), carbonMat);
  visor.position.set(0, 0.52, 0.39);
  riderPivot.add(visor);

  return {
    root,
    leanPivot,
    pitchPivot,
    riderPivot,
    torso,
    helmet,
    visor,
    frontWheel,
    rearWheel,
    rotorMat
  };
}

export class MotoRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#0c1322');
    this.scene.fog = new THREE.FogExp2('#0c1322', 0.0014);

    this.camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.2, 1600);
    this.camPos = new THREE.Vector3(0, 8, -14);
    this.camTarget = new THREE.Vector3(0, 1, 0);
    this.camMode = 'chase';

    this.trackGroup = new THREE.Group();
    this.scene.add(this.trackGroup);

    this.bikeMeshes = new Map();
    this.roadMat = null;
    this.weatherId = 'dry';
    this.rainPoints = null;
    this.crowdMeshes = [];
    this.crowdTime = 0;

    this._setupLights();
    this._setupRain();
  }

  _setupRain() {
    const count = 700;
    const positions = new Float32Array(count * 6);
    for (let i = 0; i < count; i++) {
      const x = (Math.random() - 0.5) * 60;
      const y = Math.random() * 24;
      const z = (Math.random() - 0.5) * 60;
      positions[i * 6] = x;
      positions[i * 6 + 1] = y;
      positions[i * 6 + 2] = z;
      positions[i * 6 + 3] = x - 0.08;
      positions[i * 6 + 4] = y - 0.9;
      positions[i * 6 + 5] = z;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.LineBasicMaterial({
      color: '#93c5fd',
      transparent: true,
      opacity: 0.55
    });
    this.rainPoints = new THREE.LineSegments(geo, mat);
    this.rainPoints.visible = false;
    this.scene.add(this.rainPoints);
  }

  setWeather(weatherId) {
    this.weatherId = weatherId;
    if (weatherId === 'wet') {
      this.scene.background.set('#0a101d');
      this.scene.fog.color.set('#0a101d');
      this.scene.fog.density = 0.0028;
      if (this.roadMat) {
        this.roadMat.roughness = 0.25;
        this.roadMat.metalness = 0.28;
      }
      if (this.rainPoints) {
        this.rainPoints.visible = true;
        this.rainPoints.material.opacity = 0.72;
      }
    } else if (weatherId === 'damp') {
      this.scene.background.set('#141e30');
      this.scene.fog.color.set('#141e30');
      this.scene.fog.density = 0.0020;
      if (this.roadMat) {
        this.roadMat.roughness = 0.44;
        this.roadMat.metalness = 0.16;
      }
      if (this.rainPoints) {
        this.rainPoints.visible = true;
        this.rainPoints.material.opacity = 0.30;
      }
    } else {
      this.scene.background.set('#0c1322');
      this.scene.fog.color.set('#0c1322');
      this.scene.fog.density = 0.0014;
      if (this.roadMat) {
        this.roadMat.roughness = 0.72;
        this.roadMat.metalness = 0.05;
      }
      if (this.rainPoints) {
        this.rainPoints.visible = false;
      }
    }
  }

  _buildGrandstands(spline) {
    const halfW = spline.width * 0.5;
    // Place grandstands on straighter sections well outside the outer safety wall
    const standTs = [0.03, 0.36, 0.68, 0.90];
    const standColors = ['#ef4444', '#38bdf8', '#eab308', '#f8fafc', '#22c55e', '#f97316'];

    const baseMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.85 });
    const roofMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.5, metalness: 0.3 });
    const pillarMat = new THREE.MeshStandardMaterial({ color: '#64748b', metalness: 0.5, roughness: 0.4 });
    const personGeo = new THREE.BoxGeometry(0.42, 0.75, 0.32);
    const personMat = new THREE.MeshStandardMaterial({ roughness: 0.7 });

    for (const t of standTs) {
      const idx = Math.floor(t * spline.sampleCount) % spline.sampleCount;
      const s = spline.samples[idx];
      const side = -(spline.pitSide || -1);
      // Local +X of stand points in -n, so -side * tier steps AWAY from the track
      const dist = halfW + 15.0;

      const stand = new THREE.Group();
      stand.position.set(s.x + s.nx * side * dist, 0, s.z + s.nz * side * dist);
      stand.rotation.y = Math.atan2(s.tx, s.tz);

      for (let tier = 0; tier < 4; tier++) {
        const tierMesh = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.9 + tier * 0.9, 28), baseMat);
        tierMesh.position.set(-side * tier * 1.9, (0.9 + tier * 0.9) * 0.5, 0);
        tierMesh.castShadow = true;
        tierMesh.receiveShadow = true;
        stand.add(tierMesh);
      }

      const roof = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.35, 29), roofMat);
      roof.position.set(-side * 2.8, 6.2, 0);
      stand.add(roof);

      // Support pillars for canopy roof
      const pillarGeo = new THREE.BoxGeometry(0.35, 6.2, 0.35);
      for (const pz of [-13.5, 13.5]) {
        const pillar = new THREE.Mesh(pillarGeo, pillarMat);
        pillar.position.set(-side * 6.0, 3.1, pz);
        stand.add(pillar);
      }

      const count = 4 * 30;
      const crowd = new THREE.InstancedMesh(personGeo, personMat, count);
      const dummy = new THREE.Object3D();
      const color = new THREE.Color();
      let k = 0;
      for (let tier = 0; tier < 4; tier++) {
        for (let seat = 0; seat < 30; seat++) {
          const zPos = -13 + seat * 0.9 + (Math.random() - 0.5) * 0.25;
          const xPos = -side * tier * 1.9;
          const yPos = 1.25 + tier * 0.9;
          dummy.position.set(xPos, yPos, zPos);
          dummy.updateMatrix();
          crowd.setMatrixAt(k, dummy.matrix);
          color.set(standColors[(k + Math.floor(Math.random() * 6)) % standColors.length]);
          crowd.setColorAt(k, color);
          k++;
        }
      }
      crowd.instanceMatrix.needsUpdate = true;
      if (crowd.instanceColor) crowd.instanceColor.needsUpdate = true;
      stand.add(crowd);
      this.crowdMeshes.push(crowd);
      this.trackGroup.add(stand);
    }
  }

  _setupLights() {
    const hemi = new THREE.HemisphereLight('#bae6fd', '#0f172a', 0.85);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight('#fff7ed', 1.6);
    sun.position.set(140, 220, 90);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 20;
    sun.shadow.camera.far = 700;
    const d = 280;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    this.scene.add(sun);
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  toggleCamera() {
    this.camMode = this.camMode === 'chase' ? 'helmet' : 'chase';
    return this.camMode;
  }

  loadTrack(spline) {
    while (this.trackGroup.children.length > 0) {
      this.trackGroup.remove(this.trackGroup.children[0]);
    }
    this.bikeMeshes.clear();
    this.crowdMeshes = [];

    // Ground plane
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(2400, 2400),
      new THREE.MeshStandardMaterial({ color: '#14261c', roughness: 0.95 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.06;
    ground.receiveShadow = true;
    this.trackGroup.add(ground);

    const halfW = spline.width * 0.5;

    // Gravel runoff shoulders
    const runoffGeo = buildRibbonGeometry(spline.samples, -(halfW + 6.5), halfW + 6.5, -0.02);
    const runoffMesh = new THREE.Mesh(
      runoffGeo,
      new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.92 })
    );
    runoffMesh.receiveShadow = true;
    this.trackGroup.add(runoffMesh);

    // Asphalt track surface
    const roadGeo = buildRibbonGeometry(spline.samples, -halfW, halfW, 0.01);
    this.roadMat = new THREE.MeshStandardMaterial({
      map: createAsphaltTexture(),
      roughness: 0.72,
      metalness: 0.05
    });
    const roadMesh = new THREE.Mesh(roadGeo, this.roadMat);
    roadMesh.receiveShadow = true;
    this.trackGroup.add(roadMesh);

    // Red/white MotoGP kerbs
    const kerbTex = createKerbTexture();
    const kerbMat = new THREE.MeshStandardMaterial({ map: kerbTex, roughness: 0.65 });
    const leftKerb = new THREE.Mesh(buildRibbonGeometry(spline.samples, -halfW - 1.1, -halfW + 0.25, 0.025), kerbMat);
    const rightKerb = new THREE.Mesh(buildRibbonGeometry(spline.samples, halfW - 0.25, halfW + 1.1, 0.025), kerbMat);
    this.trackGroup.add(leftKerb, rightKerb);

    // Trackside safety walls (outer wall steps out around pit lane)
    const wallMat = new THREE.MeshStandardMaterial({
      color: '#94a3b8',
      roughness: 0.45,
      metalness: 0.4,
      side: THREE.DoubleSide
    });
    const pitSide = spline.pitSide || -1;
    const pitStartIdx = Math.floor(spline.sampleCount * (spline.pitStartT || 0.835));
    const pitEndIdx = Math.floor(spline.sampleCount * (spline.pitEndT || 0.975));

    const leftWall = new THREE.Mesh(
      buildWallGeometry(spline.samples, -(halfW + 7.5), 1.3, 0, spline.sampleCount, (s) => {
        const inPit = s.t >= spline.pitStartT && s.t <= spline.pitEndT;
        return pitSide < 0 && inPit ? -(halfW + 8.8) : -(halfW + 7.5);
      }),
      wallMat
    );
    const rightWall = new THREE.Mesh(
      buildWallGeometry(spline.samples, halfW + 7.5, 1.3, 0, spline.sampleCount, (s) => {
        const inPit = s.t >= spline.pitStartT && s.t <= spline.pitEndT;
        return pitSide > 0 && inPit ? halfW + 8.8 : halfW + 7.5;
      }),
      wallMat
    );
    this.trackGroup.add(leftWall, rightWall);

    // Pit Lane asphalt + Pit Box + Pit Wall Separator
    const pitInner = pitSide * (halfW + 1.35);
    const pitOuter = pitSide * (halfW + 8.6);
    const pitMin = Math.min(pitInner, pitOuter);
    const pitMax = Math.max(pitInner, pitOuter);
    const pitRoadGeo = buildSegmentRibbon(spline.samples, pitStartIdx, pitEndIdx, pitMin, pitMax, 0.015);
    if (pitRoadGeo) {
      const pitRoad = new THREE.Mesh(pitRoadGeo, new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.8 }));
      pitRoad.receiveShadow = true;
      this.trackGroup.add(pitRoad);
    }

    // Pit Box highlight
    const pitBoxCenterIdx = Math.floor((pitStartIdx + pitEndIdx) * 0.5);
    const boxInner = pitSide * (halfW + 3.2);
    const boxOuter = pitSide * (halfW + 6.8);
    const pitBoxGeo = buildSegmentRibbon(
      spline.samples,
      pitBoxCenterIdx - 4,
      pitBoxCenterIdx + 4,
      Math.min(boxInner, boxOuter),
      Math.max(boxInner, boxOuter),
      0.03
    );
    if (pitBoxGeo) {
      this.trackGroup.add(new THREE.Mesh(pitBoxGeo, new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.6 })));
    }

    // Pit Wall Separator between race track and pit lane (leaving entry & exit gaps)
    const pitWallStart = Math.floor(spline.sampleCount * (spline.pitStartT + 0.028));
    const pitWallEnd = Math.floor(spline.sampleCount * (spline.pitEndT - 0.028));
    const pitSepMat = new THREE.MeshStandardMaterial({
      color: '#ef4444',
      roughness: 0.4,
      metalness: 0.2,
      side: THREE.DoubleSide
    });
    const pitSepWall = new THREE.Mesh(
      buildWallGeometry(spline.samples, pitSide * (halfW + 1.25), 1.15, pitWallStart, pitWallEnd),
      pitSepMat
    );
    this.trackGroup.add(pitSepWall);

    // Start/Finish Gantry
    const startSample = spline.samples[0];
    const gantry = new THREE.Group();
    gantry.position.set(startSample.x, 0, startSample.z);
    gantry.rotation.y = Math.atan2(startSample.tx, startSample.tz);

    const pillarGeo = new THREE.BoxGeometry(0.8, 7.2, 0.8);
    const pillarMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.6, roughness: 0.3 });
    const leftPillar = new THREE.Mesh(pillarGeo, pillarMat);
    leftPillar.position.set(-halfW - 1.8, 3.6, 0);
    const rightPillar = new THREE.Mesh(pillarGeo, pillarMat);
    rightPillar.position.set(halfW + 1.8, 3.6, 0);

    const banner = new THREE.Mesh(
      new THREE.BoxGeometry(spline.width + 4.4, 1.8, 0.6),
      new THREE.MeshStandardMaterial({ color: '#e11d48', roughness: 0.35 })
    );
    banner.position.set(0, 6.4, 0);
    gantry.add(leftPillar, rightPillar, banner);
    this.trackGroup.add(gantry);

    this._buildGrandstands(spline);
    this.setWeather(this.weatherId);
  }

  syncBikes(bikes, playerId, dt) {
    for (const bike of bikes) {
      let mesh = this.bikeMeshes.get(bike.id);
      if (!mesh) {
        mesh = createMotoMesh(bike.color);
        this.trackGroup.add(mesh.root);
        this.bikeMeshes.set(bike.id, mesh);
      }

      mesh.root.position.set(bike.x, 0, bike.z);
      mesh.root.rotation.y = bike.yaw;

      // Lean & pitch (keep planted wheel on ground during wheelie or stoppie)
      mesh.leanPivot.rotation.z = bike.leanAngle;
      mesh.pitchPivot.rotation.x = -bike.pitchAngle;
      mesh.pitchPivot.position.y = Math.sin(Math.abs(bike.pitchAngle)) * 0.72;

      // Rider hang-off & tuck
      const hangOff = Math.sign(bike.leanAngle) * Math.min(0.28, Math.abs(bike.leanAngle) * 0.25);
      mesh.riderPivot.position.x = -hangOff;
      mesh.riderPivot.rotation.z = bike.leanAngle * 0.35;
      mesh.torso.rotation.x = 0.65 + bike.tuck * 0.42;
      mesh.helmet.position.y = 0.52 - bike.tuck * 0.16;
      mesh.helmet.position.z = 0.28 + bike.tuck * 0.12;
      mesh.visor.position.y = mesh.helmet.position.y;
      mesh.visor.position.z = mesh.helmet.position.z + 0.11;

      // Spin wheels
      const wheelSpin = (bike.speed / 0.31) * dt;
      mesh.frontWheel.rotation.x += wheelSpin;
      mesh.rearWheel.rotation.x += wheelSpin;

      // Glowing carbon brake rotors
      const glow = bike.brake > 0.35 && bike.speed > 15 ? Math.min(1.6, bike.brake * 1.6) : 0;
      mesh.rotorMat.emissiveIntensity += (glow - mesh.rotorMat.emissiveIntensity) * Math.min(1, dt * 10);

      // Hide player rider head/torso in helmet cam so it doesn't clip lens
      const hideRider = bike.id === playerId && this.camMode === 'helmet';
      mesh.riderPivot.visible = !hideRider;
    }

    const player = bikes.find((b) => b.id === playerId) || bikes[0];
    if (player) {
      this._updateCamera(player, dt);
      if (this.rainPoints && this.rainPoints.visible) {
        this.rainPoints.position.set(player.x, 0, player.z);
        const posAttr = this.rainPoints.geometry.getAttribute('position');
        const arr = posAttr.array;
        const speed = this.weatherId === 'wet' ? 38 : 24;
        for (let i = 0; i < arr.length; i += 6) {
          arr[i + 1] -= speed * dt;
          arr[i + 4] -= speed * dt;
          if (arr[i + 1] < 0) {
            arr[i + 1] = 24;
            arr[i + 4] = 23.1;
          }
        }
        posAttr.needsUpdate = true;
      }
    }

    // Subtle crowd cheer bobbing
    this.crowdTime += dt;
    const cheerOffset = Math.sin(this.crowdTime * 5.2) * 0.08;
    for (const c of this.crowdMeshes) {
      c.position.y = cheerOffset;
    }

    this.renderer.render(this.scene, this.camera);
  }

  _updateCamera(player, dt) {
    const fwdX = Math.sin(player.yaw);
    const fwdZ = Math.cos(player.yaw);

    if (this.camMode === 'helmet') {
      const eyeX = player.x + fwdX * 0.45;
      const eyeZ = player.z + fwdZ * 0.45;
      const eyeY = 1.18 - player.tuck * 0.16 + player.pitchAngle * 0.4;
      this.camera.position.set(eyeX, eyeY, eyeZ);

      const lookX = player.x + fwdX * 26;
      const lookZ = player.z + fwdZ * 26;
      this.camera.lookAt(lookX, 1.05 + player.pitchAngle * 6, lookZ);
      this.camera.rotateZ(-player.leanAngle * 0.72);
      this.camera.fov = 70 + (player.speed / 100) * 14;
      this.camera.updateProjectionMatrix();
      return;
    }

    // Horizon-locked dynamic chase camera
    const speedRatio = Math.min(1, player.speed / 95);
    const dist = 4.6 + speedRatio * 1.4;
    const height = 2.05 + speedRatio * 0.35;

    const desiredPos = new THREE.Vector3(
      player.x - fwdX * dist,
      height,
      player.z - fwdZ * dist
    );
    const desiredTarget = new THREE.Vector3(
      player.x + fwdX * 9,
      1.05,
      player.z + fwdZ * 9
    );

    const smooth = Math.min(1, dt * 11);
    this.camPos.lerp(desiredPos, smooth);
    this.camTarget.lerp(desiredTarget, smooth);

    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camTarget);
    this.camera.fov = 60 + speedRatio * 13;
    this.camera.updateProjectionMatrix();
  }
}
