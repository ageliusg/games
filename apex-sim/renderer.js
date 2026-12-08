import * as THREE from 'three';

export class RaceRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = false;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#0b1324');
    this.scene.fog = new THREE.Fog('#0b1324', 140, 480);

    this.camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.3, 650);
    this.camMode = 'chase';
    this.camPos = new THREE.Vector3(0, 6, -12);
    this.camTarget = new THREE.Vector3(0, 1, 10);

    this.trackGroup = new THREE.Group();
    this.carsGroup = new THREE.Group();
    this.scene.add(this.trackGroup);
    this.scene.add(this.carsGroup);

    this.carMeshes = new Map();
    this._setupLightsAndGround();

    this._onResize = () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    };
    window.addEventListener('resize', this._onResize);
  }

  _setupLightsAndGround() {
    const hemi = new THREE.HemisphereLight('#cbd5e1', '#1e293b', 0.95);
    this.scene.add(hemi);

    const dir = new THREE.DirectionalLight('#fff7ed', 1.35);
    dir.position.set(120, 220, 80);
    this.scene.add(dir);

    const groundGeo = new THREE.PlaneGeometry(2400, 2400);
    const groundMat = new THREE.MeshLambertMaterial({ color: '#14261c' });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.08;
    this.scene.add(ground);
  }

  toggleCamera() {
    this.camMode = this.camMode === 'chase' ? 'hood' : 'chase';
    return this.camMode;
  }

  _clearGroup(group) {
    while (group.children.length > 0) {
      const obj = group.children[0];
      group.remove(obj);
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    }
  }

  buildTrack(spline) {
    this._clearGroup(this.trackGroup);
    const { samples, sampleCount, width } = spline;
    const halfW = width * 0.5;

    // 1. Main asphalt ribbon
    const roadPositions = [];
    const roadIndices = [];
    for (let i = 0; i <= sampleCount; i++) {
      const s = samples[i % sampleCount];
      roadPositions.push(s.x - s.nx * halfW, 0.02, s.z - s.nz * halfW);
      roadPositions.push(s.x + s.nx * halfW, 0.02, s.z + s.nz * halfW);
      if (i < sampleCount) {
        const b = i * 2;
        roadIndices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
      }
    }
    const roadGeo = new THREE.BufferGeometry();
    roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(roadPositions, 3));
    roadGeo.setIndex(roadIndices);
    roadGeo.computeVertexNormals();
    const roadMat = new THREE.MeshLambertMaterial({ color: '#272c35', side: THREE.DoubleSide });
    this.trackGroup.add(new THREE.Mesh(roadGeo, roadMat));

    // 2. Kerbs (red/white alternating)
    const kerbPositions = [];
    const kerbColors = [];
    const kerbIndices = [];
    let vertOffset = 0;
    for (const side of [-1, 1]) {
      const inner = halfW;
      const outer = halfW + 1.1;
      for (let i = 0; i <= sampleCount; i++) {
        const s = samples[i % sampleCount];
        const isRed = Math.floor(i / 2) % 2 === 0;
        const r = isRed ? 0.92 : 0.95;
        const g = isRed ? 0.16 : 0.95;
        const b = isRed ? 0.16 : 0.95;

        kerbPositions.push(s.x + s.nx * side * inner, 0.035, s.z + s.nz * side * inner);
        kerbPositions.push(s.x + s.nx * side * outer, 0.035, s.z + s.nz * side * outer);
        kerbColors.push(r, g, b, r, g, b);

        if (i < sampleCount) {
          const base = vertOffset + i * 2;
          kerbIndices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
        }
      }
      vertOffset += (sampleCount + 1) * 2;
    }
    const kerbGeo = new THREE.BufferGeometry();
    kerbGeo.setAttribute('position', new THREE.Float32BufferAttribute(kerbPositions, 3));
    kerbGeo.setAttribute('color', new THREE.Float32BufferAttribute(kerbColors, 3));
    kerbGeo.setIndex(kerbIndices);
    kerbGeo.computeVertexNormals();
    const kerbMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
    this.trackGroup.add(new THREE.Mesh(kerbGeo, kerbMat));

    // 3. Guardrails (with F1-style outer pit lane opening)
    for (const side of [-1, 1]) {
      const railPos = [];
      const railIdx = [];
      for (let i = 0; i <= sampleCount; i++) {
        const s = samples[i % sampleCount];
        const inPitOpening =
          side === spline.pitSide &&
          s.t >= spline.pitStartT - 0.02 &&
          s.t <= spline.pitEndT + 0.02;
        const railOffset = inPitOpening ? halfW + 12.4 : halfW + 5.0;
        const rx = s.x + s.nx * side * railOffset;
        const rz = s.z + s.nz * side * railOffset;
        railPos.push(rx, 0, rz);
        railPos.push(rx, 1.05, rz);
        if (i < sampleCount) {
          const b = i * 2;
          railIdx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
        }
      }
      const railGeo = new THREE.BufferGeometry();
      railGeo.setAttribute('position', new THREE.Float32BufferAttribute(railPos, 3));
      railGeo.setIndex(railIdx);
      railGeo.computeVertexNormals();
      const railMat = new THREE.MeshLambertMaterial({ color: '#475569', side: THREE.DoubleSide });
      this.trackGroup.add(new THREE.Mesh(railGeo, railMat));
    }

    // 3b. F1 Pit Wall Divider separating raceway from outer pitlane/paddock
    const divPos = [];
    const divIdx = [];
    let divCount = 0;
    for (let i = 0; i < sampleCount; i++) {
      const s = samples[i];
      if (s.t >= spline.pitStartT + 0.032 && s.t <= spline.pitEndT - 0.032) {
        const wx = s.x + s.nx * spline.pitSide * (halfW + 2.2);
        const wz = s.z + s.nz * spline.pitSide * (halfW + 2.2);
        divPos.push(wx, 0, wz);
        divPos.push(wx, 1.15, wz);
        if (divCount > 0) {
          const b = (divCount - 1) * 2;
          divIdx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
        }
        divCount++;
      }
    }
    if (divCount > 1) {
      const divGeo = new THREE.BufferGeometry();
      divGeo.setAttribute('position', new THREE.Float32BufferAttribute(divPos, 3));
      divGeo.setIndex(divIdx);
      divGeo.computeVertexNormals();
      const divMat = new THREE.MeshLambertMaterial({ color: '#ef4444', side: THREE.DoubleSide });
      this.trackGroup.add(new THREE.Mesh(divGeo, divMat));
    }

    // 4. Outer F1 pit lane corridor, pit wall divider, entry gantry, garages & pit box beacon
    const pitPositions = [];
    const pitIndices = [];
    let pitCount = 0;
    let pitEntrySample = null;
    for (let i = 0; i < sampleCount; i++) {
      const s = samples[i];
      if (s.t >= spline.pitStartT && s.t <= spline.pitEndT) {
        if (!pitEntrySample) pitEntrySample = s;
        const inner = spline.pitSide * (halfW + 2.8);
        const outer = spline.pitSide * (halfW + 11.6);
        pitPositions.push(s.x + s.nx * inner, 0.03, s.z + s.nz * inner);
        pitPositions.push(s.x + s.nx * outer, 0.03, s.z + s.nz * outer);
        if (pitCount > 0) {
          const b = (pitCount - 1) * 2;
          pitIndices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
        }
        pitCount++;
      }
    }
    if (pitCount > 1) {
      const pitGeo = new THREE.BufferGeometry();
      pitGeo.setAttribute('position', new THREE.Float32BufferAttribute(pitPositions, 3));
      pitGeo.setIndex(pitIndices);
      pitGeo.computeVertexNormals();
      const pitMat = new THREE.MeshLambertMaterial({ color: '#0f3a4a', side: THREE.DoubleSide });
      this.trackGroup.add(new THREE.Mesh(pitGeo, pitMat));
    }

    if (pitEntrySample) {
      const entryArch = new THREE.Mesh(
        new THREE.BoxGeometry(8.5, 0.75, 0.75),
        new THREE.MeshBasicMaterial({ color: '#10b981' })
      );
      entryArch.position.set(
        pitEntrySample.x + pitEntrySample.nx * spline.pitSide * (halfW + 7.2),
        4.4,
        pitEntrySample.z + pitEntrySample.nz * spline.pitSide * (halfW + 7.2)
      );
      entryArch.rotation.y = Math.atan2(pitEntrySample.tx, pitEntrySample.tz);
      this.trackGroup.add(entryArch);
    }

    const pitBoxIdx = Math.floor(((spline.pitStartT + spline.pitEndT) * 0.5) * sampleCount);
    const pb = samples[pitBoxIdx];
    const pbX = pb.x + pb.nx * spline.pitSide * (halfW + 7.2);
    const pbZ = pb.z + pb.nz * spline.pitSide * (halfW + 7.2);
    const pitBoxMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(5.2, 10.0),
      new THREE.MeshBasicMaterial({ color: '#10b981', transparent: true, opacity: 0.85, side: THREE.DoubleSide })
    );
    pitBoxMesh.rotation.x = -Math.PI / 2;
    pitBoxMesh.rotation.z = -Math.atan2(pb.tx, pb.tz);
    pitBoxMesh.position.set(pbX, 0.06, pbZ);
    this.trackGroup.add(pitBoxMesh);

    const pitBeacon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.45, 11, 10),
      new THREE.MeshBasicMaterial({ color: '#34d399', transparent: true, opacity: 0.45 })
    );
    pitBeacon.position.set(pbX, 5.5, pbZ);
    this.trackGroup.add(pitBeacon);

    // F1-style Pit Garage building along outer pit edge
    const garageMesh = new THREE.Mesh(
      new THREE.BoxGeometry(5.5, 4.2, 46),
      new THREE.MeshLambertMaterial({ color: '#1e293b' })
    );
    garageMesh.position.set(
      pb.x + pb.nx * spline.pitSide * (halfW + 15.6),
      2.1,
      pb.z + pb.nz * spline.pitSide * (halfW + 15.6)
    );
    garageMesh.rotation.y = Math.atan2(pb.tx, pb.tz);
    this.trackGroup.add(garageMesh);

    // 5. Start/Finish line & gantry
    const s0 = samples[0];
    const startLine = new THREE.Mesh(
      new THREE.PlaneGeometry(width, 2.2),
      new THREE.MeshBasicMaterial({ color: '#f8fafc', side: THREE.DoubleSide })
    );
    startLine.rotation.x = -Math.PI / 2;
    startLine.rotation.z = -Math.atan2(s0.tx, s0.tz);
    startLine.position.set(s0.x, 0.04, s0.z);
    this.trackGroup.add(startLine);

    const gantryGroup = new THREE.Group();
    const postGeo = new THREE.BoxGeometry(0.6, 6, 0.6);
    const gantryMat = new THREE.MeshLambertMaterial({ color: '#e2e8f0' });
    const leftPost = new THREE.Mesh(postGeo, gantryMat);
    leftPost.position.set(-halfW - 0.5, 3, 0);
    const rightPost = new THREE.Mesh(postGeo, gantryMat);
    rightPost.position.set(halfW + 0.5, 3, 0);
    const crossbar = new THREE.Mesh(new THREE.BoxGeometry(width + 1.8, 1.1, 0.8), new THREE.MeshLambertMaterial({ color: '#dc2626' }));
    crossbar.position.set(0, 5.8, 0);
    gantryGroup.add(leftPost, rightPost, crossbar);
    gantryGroup.position.set(s0.x, 0, s0.z);
    gantryGroup.rotation.y = Math.atan2(s0.tx, s0.tz);
    this.trackGroup.add(gantryGroup);
  }

  syncCars(cars) {
    this._clearGroup(this.carsGroup);
    this.carMeshes.clear();

    for (const car of cars) {
      const group = new THREE.Group();
      const bodyMat = new THREE.MeshLambertMaterial({ color: car.color });
      const darkMat = new THREE.MeshLambertMaterial({ color: '#0f172a' });

      // Main chassis
      const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.55, 4.3), bodyMat);
      chassis.position.y = 0.48;
      group.add(chassis);

      // Cockpit
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.42, 1.85), darkMat);
      cabin.position.set(0, 0.88, -0.2);
      group.add(cabin);

      // Rear wing
      const wing = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.1, 0.45), darkMat);
      wing.position.set(0, 1.02, -1.95);
      group.add(wing);

      // Brake lights
      const brakeMat = new THREE.MeshBasicMaterial({ color: '#7f1d1d' });
      const tailLights = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.14, 0.08), brakeMat);
      tailLights.position.set(0, 0.54, -2.16);
      group.add(tailLights);

      // Wheels
      const wheelGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.28, 12);
      wheelGeo.rotateZ(Math.PI / 2);
      const wheelMat = new THREE.MeshLambertMaterial({ color: '#111827' });
      const wheelOffsets = [
        [-0.95, 0.34, 1.35],
        [0.95, 0.34, 1.35],
        [-0.95, 0.34, -1.35],
        [0.95, 0.34, -1.35]
      ];
      const wheels = wheelOffsets.map(([wx, wy, wz]) => {
        const w = new THREE.Mesh(wheelGeo, wheelMat);
        w.position.set(wx, wy, wz);
        group.add(w);
        return w;
      });

      this.carsGroup.add(group);
      this.carMeshes.set(car.id, { group, wheels, brakeMat });
    }
  }

  render(cars, playerCar, dt) {
    for (const car of cars) {
      const entry = this.carMeshes.get(car.id);
      if (!entry) continue;
      entry.group.position.set(car.x, 0, car.z);
      entry.group.rotation.y = car.yaw;
      entry.brakeMat.color.set(car.brake > 0.1 ? '#ff2a2a' : '#5c1212');

      // Spin & steer wheels
      for (let i = 0; i < 4; i++) {
        if (i < 2) entry.wheels[i].rotation.y = car.steerAngle;
        entry.wheels[i].rotation.x += car.speed * dt * 2.6;
      }
    }

    if (playerCar) {
      const fwdX = Math.sin(playerCar.yaw);
      const fwdZ = Math.cos(playerCar.yaw);

      if (this.camMode === 'hood') {
        this.camera.position.set(playerCar.x + fwdX * 0.7, 1.25, playerCar.z + fwdZ * 0.7);
        this.camera.lookAt(playerCar.x + fwdX * 25, 1.0, playerCar.z + fwdZ * 25);
      } else {
        const desiredPos = new THREE.Vector3(
          playerCar.x - fwdX * 9.5,
          4.1,
          playerCar.z - fwdZ * 9.5
        );
        const desiredTarget = new THREE.Vector3(
          playerCar.x + fwdX * 11,
          1.2,
          playerCar.z + fwdZ * 11
        );
        this.camPos.lerp(desiredPos, Math.min(1, dt * 8.5));
        this.camTarget.lerp(desiredTarget, Math.min(1, dt * 11));
        this.camera.position.copy(this.camPos);
        this.camera.lookAt(this.camTarget);
      }
    }

    this.renderer.render(this.scene, this.camera);
  }
}
