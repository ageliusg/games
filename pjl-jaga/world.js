import * as THREE from './vendor/three.module.min.js';

function makeCanvasTexture(width, height, draw, repeatX = 1, repeatY = 1) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  draw(ctx, width, height);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  return { tex, canvas, ctx };
}

function makeAsphaltTexture() {
  return makeCanvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#2c3137';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 4500; i++) {
      const v = 36 + Math.floor(Math.random() * 26);
      ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
      ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }
    // Subtle tire wear bands
    ctx.fillStyle = 'rgba(20,24,28,0.28)';
    ctx.fillRect(42, 0, 44, h);
    ctx.fillRect(170, 0, 44, h);
  }, 1, 18).tex;
}

function makeBallastTexture() {
  return makeCanvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#656058';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 3200; i++) {
      const shade = 70 + Math.floor(Math.random() * 58);
      ctx.fillStyle = `rgb(${shade},${shade - 3},${shade - 8})`;
      const s = 2 + Math.random() * 3.5;
      ctx.fillRect(Math.random() * w, Math.random() * h, s, s);
    }
  }, 36, 2).tex;
}

function makeGrassTexture() {
  return makeCanvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#4e6f3b';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 3600; i++) {
      const g = 88 + Math.floor(Math.random() * 44);
      ctx.fillStyle = `rgb(${Math.floor(g * 0.68)},${g},${Math.floor(g * 0.52)})`;
      ctx.fillRect(Math.random() * w, Math.random() * h, 3, 2);
    }
  }, 34, 26).tex;
}

function makePlasterTexture() {
  return makeCanvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#e7e0cf';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 2200; i++) {
      const alpha = Math.random() * 0.06;
      ctx.fillStyle = Math.random() > 0.5 ? `rgba(110,95,75,${alpha})` : `rgba(255,255,255,${alpha})`;
      ctx.fillRect(Math.random() * w, Math.random() * h, 6, 6);
    }
  }, 2, 1).tex;
}

function makeTileFloorTexture() {
  return makeCanvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#5a6063';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#3c4246';
    ctx.lineWidth = 4;
    for (let x = 0; x <= w; x += 64) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    for (let y = 0; y <= h; y += 64) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }
  }, 4, 4).tex;
}

function makeWoodTexture() {
  return makeCanvasTexture(256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#744e30';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 4) {
      ctx.fillStyle = y % 8 === 0 ? 'rgba(42,24,12,0.18)' : 'rgba(165,118,74,0.12)';
      ctx.fillRect(0, y, w, 3);
    }
  }, 2, 1).tex;
}

function makeStripeTexture() {
  return makeCanvasTexture(512, 64, (ctx, w, h) => {
    ctx.fillStyle = '#f1efe7';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#c4231c';
    for (let x = -h; x < w + h; x += 96) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 48, 0);
      ctx.lineTo(x + 48 - h * 0.45, h);
      ctx.lineTo(x - h * 0.45, h);
      ctx.closePath();
      ctx.fill();
    }
  }).tex;
}

function makeYellowBlackTexture() {
  return makeCanvasTexture(256, 64, (ctx, w, h) => {
    ctx.fillStyle = '#f2b90c';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#181c20';
    for (let x = -h; x < w + h; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 0); ctx.lineTo(x + 32, 0);
      ctx.lineTo(x + 32 - h * 0.4, h); ctx.lineTo(x - h * 0.4, h);
      ctx.closePath(); ctx.fill();
    }
  }).tex;
}

function makeWarungSignTexture() {
  return makeCanvasTexture(512, 128, (ctx, w, h) => {
    ctx.fillStyle = '#1d4f73';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#f2b90c';
    ctx.fillRect(0, h - 18, w, 18);
    ctx.fillStyle = '#f1efe7';
    ctx.font = 'bold 46px system-ui, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('WARUNG KOPI & SOTO', w / 2, 58);
    ctx.font = 'bold 22px system-ui, Arial, sans-serif';
    ctx.fillStyle = '#ffe58f';
    ctx.fillText('BUKA 24 JAM  -  ES TEH  -  GORENGAN', w / 2, 96);
  }).tex;
}

function makeSkyTexture(topHex, midHex, botHex, stars = false) {
  return makeCanvasTexture(512, 256, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, topHex);
    grad.addColorStop(0.58, midHex);
    grad.addColorStop(1, botHex);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    if (stars) {
      ctx.fillStyle = 'rgba(255,250,235,0.85)';
      for (let i = 0; i < 160; i++) {
        const s = Math.random() > 0.85 ? 2 : 1.2;
        ctx.fillRect(Math.random() * w, Math.random() * h * 0.52, s, s);
      }
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      for (let i = 0; i < 18; i++) {
        ctx.beginPath();
        ctx.ellipse(Math.random() * w, 36 + Math.random() * 90, 26 + Math.random() * 44, 8 + Math.random() * 10, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }).tex;
}

function makeSignTexture(title, sub) {
  return makeCanvasTexture(512, 160, (ctx, w, h) => {
    ctx.fillStyle = '#14191d';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#f2b90c';
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = '#f2b90c';
    ctx.font = 'bold 54px system-ui, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, w / 2, h * 0.4);
    ctx.fillStyle = '#f1efe7';
    ctx.font = 'bold 28px system-ui, Arial, sans-serif';
    ctx.fillText(sub, w / 2, h * 0.75);
  }).tex;
}

function makeSopTexture() {
  return makeCanvasTexture(384, 512, (ctx, w, h) => {
    ctx.fillStyle = '#f1efe7';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#14191d';
    ctx.fillRect(0, 0, w, 72);
    ctx.fillStyle = '#f2b90c';
    ctx.font = 'bold 28px system-ui, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('URUTAN DINAS PJL', w / 2, 46);
    ctx.fillStyle = '#14191d';
    ctx.textAlign = 'left';
    ctx.font = 'bold 20px system-ui, Arial, sans-serif';
    const lines = [
      '1. Dengar Genta (S.55)',
      '2. Jawab telepon & Toa',
      '3. Tutup palang pintu',
      '4. Tunjuk Sebut & S.21',
      '5. Cek papasan & as panas',
      '6. Buka palang & catat',
      '7. Bersihkan alur rel',
    ];
    lines.forEach((line, i) => ctx.fillText(line, 24, 118 + i * 44));
    ctx.fillStyle = '#c4231c';
    ctx.font = 'bold 18px system-ui, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('GENTA: 1x TIMUR  2x BARAT  4x BATAL', w / 2, h - 54);
    ctx.fillText('BAHAYA: SEMBOYAN 3 / HT', w / 2, h - 24);
  }).tex;
}

function makePanelLabelTexture() {
  return makeCanvasTexture(256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#2d353c';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#6c7780';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.fillStyle = '#f1efe7';
    ctx.font = 'bold 20px system-ui, Arial, sans-serif';
    ctx.fillText('PALANG', 18, 34);
    ctx.fillStyle = '#f2b90c';
    ctx.font = 'bold 16px system-ui, Arial, sans-serif';
    ctx.fillText('T   B', 112, 34);
    ctx.fillStyle = '#b9c0be';
    ctx.fillText('STATUS', 176, 34);
  }).tex;
}

function createWhiteboard() {
  const { tex, canvas, ctx } = makeCanvasTexture(512, 340, () => {});
  const draw = (schedule) => {
    ctx.fillStyle = '#f4f2ea';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#1d2b36';
    ctx.fillRect(0, 0, canvas.width, 50);
    ctx.fillStyle = '#f2b90c';
    ctx.font = 'bold 24px system-ui, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('JADWAL KERETA JPL 412', canvas.width / 2, 32);
    ctx.textAlign = 'left';
    ctx.font = 'bold 18px system-ui, Arial, sans-serif';
    ctx.fillStyle = '#333b40';
    ctx.fillText('JAM', 18, 80);
    ctx.fillText('KA', 94, 80);
    ctx.fillText('ARAH', 298, 80);
    ctx.fillText('STATUS', 418, 80);
    ctx.strokeStyle = '#9aa3a8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(16, 90);
    ctx.lineTo(496, 90);
    ctx.stroke();

    const visible = schedule.filter((t) => !t.klb || t.revealed).slice(0, 6);
    visible.forEach((tr, i) => {
      const y = 122 + i * 35;
      ctx.fillStyle = tr.cancelRevealed ? '#8a4b00' : tr.logged ? '#1c5f36' : tr.klb ? '#c4231c' : '#14191d';
      ctx.font = 'bold 18px system-ui, Arial, sans-serif';
      ctx.fillText(tr.timeLabel, 18, y);
      ctx.fillText(`${tr.code} ${tr.name}`, 94, y);
      ctx.fillText(tr.dir > 0 ? 'TIMUR' : 'BARAT', 298, y);
      ctx.fillText(tr.cancelRevealed ? 'BATAL' : tr.logged ? 'YA' : '-', 422, y);
    });
    tex.needsUpdate = true;
  };
  return { tex, draw };
}

function addBox(parent, w, h, d, mat, x, y, z, rx = 0, ry = 0, rz = 0, cast = false, recv = true) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  if (rx || ry || rz) mesh.rotation.set(rx, ry, rz);
  mesh.castShadow = cast;
  mesh.receiveShadow = recv;
  parent.add(mesh);
  return mesh;
}

function tagInteractable(group, id) {
  group.traverse((obj) => {
    if (obj.isMesh) obj.userData.interactId = id;
  });
}

function createTrainRig(darkMetal, isKlb = false) {
  const group = new THREE.Group();
  const locoBody = new THREE.MeshStandardMaterial({ color: isKlb ? '#f2b90c' : '#f1efe7', roughness: 0.38, metalness: 0.15 });
  const locoStripe = new THREE.MeshStandardMaterial({ color: isKlb ? '#c4231c' : '#f27d16', roughness: 0.4 });
  const coachStripe = new THREE.MeshStandardMaterial({ color: isKlb ? '#c4231c' : '#24527a', roughness: 0.42 });
  const roofSilver = new THREE.MeshStandardMaterial({ color: '#8f98a0', metalness: 0.45, roughness: 0.45 });
  const cabGlass = new THREE.MeshStandardMaterial({ color: '#18242e', metalness: 0.65, roughness: 0.15 });
  const coachWinMat = new THREE.MeshStandardMaterial({
    color: '#20303d',
    emissive: '#ffcf78',
    emissiveIntensity: 0.05,
    metalness: 0.4,
    roughness: 0.2,
  });

  // Indonesian CC206-inspired locomotive with sloped nose, bogies, AC pods, and twin headlights
  const loco = new THREE.Group();
  addBox(loco, 11.4, 2.55, 2.48, locoBody, -0.3, 1.9, 0, 0, 0, 0, true, true);
  addBox(loco, 1.6, 1.95, 2.38, locoBody, 5.75, 1.6, 0, 0, 0, -0.18, true, true);
  addBox(loco, 12.6, 0.58, 2.52, locoStripe, 0.2, 1.24, 0);
  addBox(loco, 12.8, 0.36, 2.54, darkMetal, 0.2, 0.54, 0, 0, 0, 0, true, true);
  addBox(loco, 10.6, 0.22, 2.1, roofSilver, -0.3, 3.28, 0);
  addBox(loco, 2.0, 0.84, 2.18, cabGlass, 4.75, 2.5, 0);
  // Bogies
  for (const bx of [-3.4, 3.2]) {
    addBox(loco, 2.8, 0.48, 2.2, darkMetal, bx, 0.34, 0);
  }
  for (const hz of [-0.6, 0.6]) {
    const hl = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), new THREE.MeshBasicMaterial({ color: '#fff4b8' }));
    hl.position.set(6.55, 1.45, hz);
    loco.add(hl);
  }
  const topLamp = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), new THREE.MeshBasicMaterial({ color: '#fff8d4' }));
  topLamp.position.set(5.45, 2.98, 0);
  loco.add(topLamp);

  const beam = new THREE.SpotLight('#fff0ba', 0, 56, Math.PI * 0.26, 0.5, 1.2);
  beam.position.set(6.6, 2.0, 0);
  beam.target.position.set(26, 0.3, 0);
  loco.add(beam);
  loco.add(beam.target);
  group.add(loco);

  const coaches = isKlb ? 2 : 4;
  for (let i = 1; i <= coaches; i++) {
    const cx = -i * 14.2;
    addBox(group, 13.1, 2.52, 2.42, locoBody, cx, 1.88, 0, 0, 0, 0, true, true);
    addBox(group, 13.2, 0.52, 2.46, coachStripe, cx, 1.12, 0);
    addBox(group, 13.2, 0.32, 2.46, darkMetal, cx, 0.52, 0);
    addBox(group, 12.6, 0.2, 2.0, roofSilver, cx, 3.22, 0);
    addBox(group, 3.4, 0.26, 1.45, roofSilver, cx, 3.4, 0);
    // Individual coach windows for realistic rhythm
    for (let w = -4.8; w <= 4.8; w += 1.6) {
      addBox(group, 1.12, 0.66, 2.46, coachWinMat, cx + w, 2.15, 0);
    }
    for (const bx of [-4.2, 4.2]) {
      addBox(group, 2.4, 0.44, 2.15, darkMetal, cx + bx, 0.32, 0);
    }
  }

  // Semboyan 21: red tail markers on rear of final coach
  const tailX = -coaches * 14.2 - 6.6;
  const s21Group = new THREE.Group();
  for (const lz of [-0.88, 0.88]) {
    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.22, 0.08, 12),
      new THREE.MeshBasicMaterial({ color: '#ff2419' })
    );
    disc.rotation.z = Math.PI / 2;
    disc.position.set(tailX, 2.35, lz);
    s21Group.add(disc);
  }
  const s21Light = new THREE.PointLight('#ff2419', 1.6, 14);
  s21Light.position.set(tailX - 0.5, 2.35, 0);
  s21Group.add(s21Light);
  group.add(s21Group);

  // As panas (hotbox wheel spark) anomaly under Coach 2
  const sparkGroup = new THREE.Group();
  sparkGroup.position.set(-28.4, 0.45, 0);
  sparkGroup.add(new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), new THREE.MeshBasicMaterial({ color: '#ff8a1f' })));
  sparkGroup.add(new THREE.PointLight('#ff7a14', 4.5, 16));
  sparkGroup.visible = false;
  group.add(sparkGroup);

  group.visible = false;
  return { group, beam, coachWinMat, s21Group, sparkGroup, length: 6.5 + coaches * 14.2 + 6.5 };
}

function addTree(scene, x, z, scale = 1) {
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#5c4028', roughness: 0.95 });
  const leafDark = new THREE.MeshStandardMaterial({ color: '#2b5829', roughness: 0.9 });
  const leafMid = new THREE.MeshStandardMaterial({ color: '#3b7034', roughness: 0.88 });
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22 * scale, 0.32 * scale, 2.6 * scale, 7), trunkMat);
  trunk.position.y = 1.3 * scale;
  trunk.castShadow = true;
  g.add(trunk);

  // Clustered canopy spheres feel much more organic than single cones
  const blobs = [
    [0, 3.3, 0, 1.55, leafDark],
    [-0.95, 2.9, 0.4, 1.1, leafMid],
    [0.9, 3.0, -0.35, 1.15, leafMid],
    [0.2, 4.15, 0.15, 1.05, leafMid],
  ];
  for (const [bx, by, bz, r, mat] of blobs) {
    const m = new THREE.Mesh(new THREE.DodecahedronGeometry(r * scale, 1), mat);
    m.position.set(bx * scale, by * scale, bz * scale);
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
  }
  scene.add(g);
}

export function buildWorld(scene, camera, schedule) {
  // Gradient sky dome
  const skyTextures = {
    pagi: makeSkyTexture('#4c88c4', '#9ec7e6', '#f2e0c4', false),
    sore: makeSkyTexture('#2f3d4b', '#556776', '#8d8b85', false),
    malam: makeSkyTexture('#070d18', '#0f1b2e', '#1c2a3f', true),
  };
  const skyMat = new THREE.MeshBasicMaterial({ map: skyTextures.pagi, side: THREE.BackSide, fog: false });
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(210, 24, 16), skyMat);
  scene.add(skyDome);

  scene.fog = new THREE.Fog('#9ec2dc', 62, 195);

  const hemi = new THREE.HemisphereLight('#e4f2ff', '#5c5546', 0.9);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight('#fff0d2', 1.45);
  sun.position.set(28, 42, 22);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.near = 10;
  sun.shadow.camera.far = 110;
  sun.shadow.camera.left = -28;
  sun.shadow.camera.right = 28;
  sun.shadow.camera.top = 28;
  sun.shadow.camera.bottom = -28;
  sun.shadow.bias = -0.0006;
  scene.add(sun);

  const postLight = new THREE.PointLight('#ffebc2', 0.45, 11, 1.5);
  postLight.position.set(-8.2, 2.65, -8.2);
  scene.add(postLight);

  const streetLights = [];
  for (const [lx, lz] of [[5.6, -7.2], [-5.6, 7.2]]) {
    const sl = new THREE.PointLight('#ffdca3', 0, 28, 1.35);
    sl.position.set(lx, 5.2, lz);
    scene.add(sl);
    streetLights.push(sl);
  }

  // Camera-mounted flashlight
  const flashLight = new THREE.SpotLight('#fff6d6', 0, 48, Math.PI * 0.24, 0.45, 1.25);
  flashLight.position.set(0.22, -0.18, -0.2);
  flashLight.target.position.set(0, -0.2, -10);
  camera.add(flashLight);
  camera.add(flashLight.target);

  // Semboyan 3 handheld signal: red flag (day) / glowing red Handsein lantern + red SpotLight (dark)
  const semboyanGroup = new THREE.Group();
  semboyanGroup.position.set(0.36, -0.26, -0.62);
  addBox(semboyanGroup, 0.03, 0.56, 0.03, new THREE.MeshStandardMaterial({ color: '#7a5436' }), 0, 0, 0);
  const flagCloth = addBox(semboyanGroup, 0.36, 0.24, 0.02, new THREE.MeshBasicMaterial({ color: '#d9261c' }), 0.18, 0.16, 0);

  const lanternHousing = new THREE.Group();
  lanternHousing.position.set(0, 0.18, 0);
  addBox(lanternHousing, 0.15, 0.2, 0.15, new THREE.MeshStandardMaterial({ color: '#22282d', roughness: 0.5 }), 0, 0, 0);
  const lanternLens = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 10), new THREE.MeshBasicMaterial({ color: '#ff2b1f' }));
  lanternLens.position.set(0, 0.01, -0.06);
  lanternHousing.add(lanternLens);
  lanternHousing.visible = false;
  semboyanGroup.add(lanternHousing);

  const lanternGlow = new THREE.PointLight('#ff2b1f', 0, 8);
  lanternGlow.position.set(0, 0.2, -0.1);
  semboyanGroup.add(lanternGlow);

  const semboyanSpot = new THREE.SpotLight('#ff2b1f', 0, 44, Math.PI * 0.28, 0.45, 1.15);
  semboyanSpot.position.set(0.32, -0.05, -0.4);
  semboyanSpot.target.position.set(0, -0.2, -12);
  camera.add(semboyanSpot);
  camera.add(semboyanSpot.target);

  semboyanGroup.visible = false;
  camera.add(semboyanGroup);
  scene.add(camera);

  // Materials with procedural textures
  const grassMat = new THREE.MeshStandardMaterial({ map: makeGrassTexture(), roughness: 0.95 });
  const gravelMat = new THREE.MeshStandardMaterial({ map: makeBallastTexture(), roughness: 0.95 });
  const asphaltMat = new THREE.MeshStandardMaterial({ map: makeAsphaltTexture(), roughness: 0.88 });
  const lineMat = new THREE.MeshStandardMaterial({ color: '#e8c43f', roughness: 0.75 });
  const railMat = new THREE.MeshStandardMaterial({ color: '#7b858e', metalness: 0.75, roughness: 0.28 });
  const tieMat = new THREE.MeshStandardMaterial({ color: '#563a24', roughness: 0.92 });
  const wallMat = new THREE.MeshStandardMaterial({ map: makePlasterTexture(), roughness: 0.85 });
  const wallLowerMat = new THREE.MeshStandardMaterial({ color: '#5c6f73', roughness: 0.82 });
  const roofMat = new THREE.MeshStandardMaterial({ color: '#8f3f2c', roughness: 0.78 });
  const floorMat = new THREE.MeshStandardMaterial({ map: makeTileFloorTexture(), roughness: 0.72 });
  const darkMetal = new THREE.MeshStandardMaterial({ color: '#22292f', metalness: 0.45, roughness: 0.48 });
  const woodMat = new THREE.MeshStandardMaterial({ map: makeWoodTexture(), roughness: 0.75 });
  const stripeMat = new THREE.MeshStandardMaterial({ map: makeStripeTexture(), roughness: 0.5 });
  const ybMat = new THREE.MeshStandardMaterial({ map: makeYellowBlackTexture(), roughness: 0.5 });

  // Ground
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(360, 280), grassMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // Distant Javanese hills silhouette for depth
  const hillMat = new THREE.MeshStandardMaterial({ color: '#45605a', roughness: 0.95 });
  for (const [hx, hz, r, hh] of [[-75, 115, 52, 26], [15, 128, 66, 34], [95, 110, 48, 22], [-90, -110, 56, 24], [85, -120, 60, 28]]) {
    const hill = new THREE.Mesh(new THREE.ConeGeometry(r, hh, 9), hillMat);
    hill.position.set(hx, hh * 0.45, hz);
    scene.add(hill);
  }

  // Double tracks along X axis
  addBox(scene, 300, 0.14, 9.4, gravelMat, 0, 0.05, 0, 0, 0, 0, false, true);
  for (const tz of [-2.2, 2.2]) {
    for (let x = -110; x <= 110; x += 1.35) {
      addBox(scene, 0.24, 0.08, 2.1, tieMat, x, 0.12, tz, 0, 0, 0, false, true);
    }
    addBox(scene, 260, 0.11, 0.12, railMat, 0, 0.2, tz - 0.54, 0, 0, 0, false, true);
    addBox(scene, 260, 0.11, 0.12, railMat, 0, 0.2, tz + 0.54, 0, 0, 0, false, true);
  }

  // Asphalt road along Z axis + yellow crossing hazard strips
  addBox(scene, 8.6, 0.16, 160, asphaltMat, 0, 0.07, 0, 0, 0, 0, false, true);
  addBox(scene, 8.6, 0.06, 9.2, new THREE.MeshStandardMaterial({ color: '#394047', roughness: 0.9 }), 0, 0.16, 0, 0, 0, 0, false, true);
  for (let z = -66; z <= 66; z += 4.5) {
    if (Math.abs(z) < 6.8) continue;
    addBox(scene, 0.16, 0.02, 2.2, lineMat, 0, 0.16, z);
  }
  addBox(scene, 8.2, 0.02, 0.42, new THREE.MeshStandardMaterial({ color: '#f1efe7', roughness: 0.8 }), 0, 0.16, -6.7);
  addBox(scene, 8.2, 0.02, 0.42, new THREE.MeshStandardMaterial({ color: '#f1efe7', roughness: 0.8 }), 0, 0.16, 6.7);
  // Yellow-black road edge curbs near crossing
  for (const cx of [-4.5, 4.5]) {
    addBox(scene, 0.35, 0.24, 10, ybMat, cx, 0.18, -11.5);
    addBox(scene, 0.35, 0.24, 10, ybMat, cx, 0.18, 11.5);
  }

  // Guard post (Pos Jaga JPL 412)
  const colliders = [];
  const registerBox = (xMin, xMax, zMin, zMax) => colliders.push({ xMin, xMax, zMin, zMax });

  const post = new THREE.Group();
  scene.add(post);
  addBox(post, 5.4, 0.2, 4.6, floorMat, -8.2, 0.08, -8.2, 0, 0, 0, false, true);
  // Overhanging pitched roof look
  addBox(post, 6.1, 0.22, 5.3, roofMat, -8.2, 3.04, -8.2, 0, 0, 0, true, true);
  addBox(post, 5.3, 0.32, 4.5, roofMat, -8.2, 3.3, -8.2, 0, 0, 0, true, false);
  // North wall
  addBox(post, 5.2, 2.9, 0.2, wallMat, -8.2, 1.5, -10.4, 0, 0, 0, true, true);
  addBox(post, 5.2, 1.0, 0.22, wallLowerMat, -8.2, 0.55, -10.4);
  registerBox(-10.9, -5.5, -10.55, -10.25);
  // West wall
  addBox(post, 0.2, 2.9, 4.4, wallMat, -10.8, 1.5, -8.2, 0, 0, 0, true, true);
  addBox(post, 0.22, 1.0, 4.4, wallLowerMat, -10.8, 0.55, -8.2);
  registerBox(-10.95, -10.65, -10.5, -5.9);
  // South wall with framed window
  addBox(post, 5.2, 1.0, 0.2, wallLowerMat, -8.2, 0.55, -6.0, 0, 0, 0, true, true);
  addBox(post, 5.2, 0.65, 0.2, wallMat, -8.2, 2.68, -6.0, 0, 0, 0, true, true);
  addBox(post, 0.65, 1.35, 0.2, wallMat, -10.45, 1.7, -6.0, 0, 0, 0, true, true);
  addBox(post, 0.85, 1.35, 0.2, wallMat, -6.0, 1.7, -6.0, 0, 0, 0, true, true);
  // Window sill & slim wooden frame trim
  addBox(post, 3.85, 0.08, 0.28, woodMat, -8.22, 1.04, -6.0);
  addBox(post, 3.85, 0.07, 0.26, woodMat, -8.22, 2.34, -6.0);
  registerBox(-10.9, -5.5, -6.15, -5.85);
  // East wall with doorway
  addBox(post, 0.2, 2.9, 2.15, wallMat, -5.6, 1.5, -9.32, 0, 0, 0, true, true);
  addBox(post, 0.22, 1.0, 2.15, wallLowerMat, -5.6, 0.55, -9.32);
  registerBox(-5.75, -5.45, -10.5, -8.25);
  addBox(post, 0.2, 2.9, 0.65, wallMat, -5.6, 1.5, -6.32, 0, 0, 0, true, true);
  addBox(post, 0.2, 0.65, 1.6, wallMat, -5.6, 2.68, -7.45, 0, 0, 0, true, true);
  registerBox(-5.75, -5.45, -6.65, -5.9);

  // Signage & whiteboard
  const signMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 0.82),
    new THREE.MeshBasicMaterial({ map: makeSignTexture('POS JPL 412', 'UTAMAKAN KESELAMATAN') })
  );
  signMesh.position.set(-8.2, 3.06, -5.52);
  post.add(signMesh);

  const sopMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.95, 1.25),
    new THREE.MeshStandardMaterial({ map: makeSopTexture(), roughness: 0.7 })
  );
  sopMesh.position.set(-9.6, 1.85, -10.28);
  post.add(sopMesh);

  const whiteboard = createWhiteboard();
  whiteboard.draw(schedule);
  const wbMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1.75, 1.1),
    new THREE.MeshStandardMaterial({ map: whiteboard.tex, roughness: 0.45 })
  );
  wbMesh.position.set(-7.6, 1.85, -10.28);
  post.add(wbMesh);

  // West wall: Catu Daya cabinet, Palang Darurat box, interactive gear rack
  const batteryGroup = new THREE.Group();
  batteryGroup.position.set(-10.35, 0.52, -9.2);
  addBox(batteryGroup, 0.55, 0.95, 1.1, darkMetal, 0, 0, 0, 0, 0, 0, true, true);
  addBox(batteryGroup, 0.02, 0.16, 0.4, ybMat, 0.28, -0.1, 0);
  const batteryLed = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 8), new THREE.MeshBasicMaterial({ color: '#2ecc71' }));
  batteryLed.position.set(0.29, 0.26, 0);
  batteryGroup.add(batteryLed);
  tagInteractable(batteryGroup, 'battery');
  post.add(batteryGroup);

  const jamGroup = new THREE.Group();
  jamGroup.position.set(-10.58, 1.66, -7.8);
  addBox(jamGroup, 0.22, 0.44, 0.34, new THREE.MeshStandardMaterial({ color: '#6b7780', roughness: 0.45 }), 0, 0, 0, 0, 0, 0, true, true);
  const alarmLed = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 8), new THREE.MeshBasicMaterial({ color: '#3b1514' }));
  alarmLed.position.set(0.13, 0.1, 0);
  jamGroup.add(alarmLed);
  addBox(jamGroup, 0.05, 0.08, 0.08, new THREE.MeshStandardMaterial({ color: '#c4231c' }), 0.12, -0.08, 0);
  tagInteractable(jamGroup, 'jam_reset');
  post.add(jamGroup);

  const gearRackGroup = new THREE.Group();
  const gearMeshes = {
    cap: addBox(gearRackGroup, 0.24, 0.14, 0.26, new THREE.MeshStandardMaterial({ color: '#1b2024' }), -10.32, 1.07, -9.5),
    flashlight: addBox(gearRackGroup, 0.14, 0.08, 0.34, new THREE.MeshStandardMaterial({ color: '#2b2f33' }), -10.32, 1.04, -8.95),
    vest: addBox(gearRackGroup, 0.08, 0.72, 0.45, new THREE.MeshStandardMaterial({ color: '#f26a1b', roughness: 0.65 }), -10.62, 1.8, -9.5),
    raincoat: addBox(gearRackGroup, 0.08, 0.8, 0.42, new THREE.MeshStandardMaterial({ color: '#e6c229', roughness: 0.38 }), -10.62, 1.76, -8.85),
  };
  tagInteractable(gearRackGroup, 'gear_rack');
  post.add(gearRackGroup);

  // Desk along south wall
  addBox(post, 4.1, 0.08, 0.78, woodMat, -8.1, 0.86, -6.55, 0, 0, 0, true, true);
  addBox(post, 0.1, 0.82, 0.65, darkMetal, -9.98, 0.44, -6.55);
  addBox(post, 0.1, 0.82, 0.65, darkMetal, -6.22, 0.44, -6.55);
  registerBox(-10.12, -6.08, -6.98, -6.12);

  // Desk interactables spaced cleanly for crisp Raycaster aiming
  const coffeeGroup = new THREE.Group();
  coffeeGroup.position.set(-9.76, 0.9, -6.55);
  const mug = new THREE.Mesh(
    new THREE.CylinderGeometry(0.065, 0.058, 0.15, 14),
    new THREE.MeshStandardMaterial({ color: '#f1efe7', roughness: 0.3 })
  );
  mug.position.y = 0.075;
  mug.castShadow = true;
  coffeeGroup.add(mug);
  const coffeeTop = new THREE.Mesh(
    new THREE.CylinderGeometry(0.054, 0.054, 0.01, 12),
    new THREE.MeshBasicMaterial({ color: '#3b2010' })
  );
  coffeeTop.position.y = 0.152;
  coffeeGroup.add(coffeeTop);
  tagInteractable(coffeeGroup, 'coffee');
  post.add(coffeeGroup);

  const phoneGroup = new THREE.Group();
  phoneGroup.position.set(-9.2, 0.9, -6.55);
  addBox(phoneGroup, 0.3, 0.14, 0.24, new THREE.MeshStandardMaterial({ color: '#c4231c', roughness: 0.35 }), 0, 0.07, 0, 0, 0, 0, true, true);
  addBox(phoneGroup, 0.35, 0.07, 0.09, new THREE.MeshStandardMaterial({ color: '#8f1914', roughness: 0.35 }), 0, 0.16, 0, 0, 0, 0, true, true);
  const phoneLed = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), new THREE.MeshBasicMaterial({ color: '#332222' }));
  phoneLed.position.set(0, 0.11, 0.13);
  phoneGroup.add(phoneLed);
  tagInteractable(phoneGroup, 'phone');
  post.add(phoneGroup);

  const toaGroup = new THREE.Group();
  toaGroup.position.set(-8.64, 0.9, -6.55);
  addBox(toaGroup, 0.18, 0.05, 0.18, darkMetal, 0, 0.025, 0, 0, 0, 0, true, true);
  addBox(toaGroup, 0.035, 0.22, 0.035, darkMetal, 0, 0.14, 0);
  addBox(toaGroup, 0.1, 0.1, 0.14, new THREE.MeshStandardMaterial({ color: '#f2b90c', roughness: 0.4 }), 0, 0.26, 0.04, 0, 0, 0, true, true);
  tagInteractable(toaGroup, 'toa');
  post.add(toaGroup);

  const panelGroup = new THREE.Group();
  panelGroup.position.set(-7.9, 0.9, -6.55);
  const panelTopTex = makePanelLabelTexture();
  addBox(panelGroup, 0.58, 0.18, 0.36, new THREE.MeshStandardMaterial({ color: '#38424a', roughness: 0.45 }), 0, 0.09, 0, 0, 0, 0, true, true);
  const panelLabel = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.32), new THREE.MeshBasicMaterial({ map: panelTopTex }));
  panelLabel.rotation.x = -Math.PI / 2;
  panelLabel.position.y = 0.182;
  panelGroup.add(panelLabel);
  const gateLed = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8), new THREE.MeshBasicMaterial({ color: '#2ecc71' }));
  gateLed.position.set(0.18, 0.2, 0.03);
  panelGroup.add(gateLed);
  const trackEastLed = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), new THREE.MeshBasicMaterial({ color: '#253036' }));
  trackEastLed.position.set(-0.02, 0.2, 0.05);
  panelGroup.add(trackEastLed);
  const trackWestLed = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), new THREE.MeshBasicMaterial({ color: '#253036' }));
  trackWestLed.position.set(0.07, 0.2, 0.05);
  panelGroup.add(trackWestLed);
  addBox(panelGroup, 0.11, 0.06, 0.11, new THREE.MeshStandardMaterial({ color: '#c4231c' }), -0.17, 0.2, 0.03);
  tagInteractable(panelGroup, 'gate');
  post.add(panelGroup);

  const bookGroup = new THREE.Group();
  bookGroup.position.set(-7.06, 0.9, -6.55);
  addBox(bookGroup, 0.4, 0.05, 0.3, new THREE.MeshStandardMaterial({ color: '#2a4d69', roughness: 0.8 }), 0, 0.025, 0, 0, 0, 0, true, true);
  addBox(bookGroup, 0.35, 0.02, 0.25, new THREE.MeshStandardMaterial({ color: '#f4f1e4', roughness: 0.85 }), 0, 0.055, 0);
  tagInteractable(bookGroup, 'book');
  post.add(bookGroup);

  const htGroup = new THREE.Group();
  htGroup.position.set(-6.45, 0.9, -6.55);
  addBox(htGroup, 0.14, 0.28, 0.1, darkMetal, 0, 0.14, 0, 0, 0, 0, true, true);
  addBox(htGroup, 0.025, 0.24, 0.025, darkMetal, 0.03, 0.36, 0);
  const htLed = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), new THREE.MeshBasicMaterial({ color: '#223322' }));
  htLed.position.set(0, 0.24, 0.055);
  htGroup.add(htLed);
  tagInteractable(htGroup, 'ht');
  post.add(htGroup);

  // Subtle 3D selection ring placed dynamically under the targeted prop
  const hoverRing = new THREE.Mesh(
    new THREE.RingGeometry(0.18, 0.23, 24),
    new THREE.MeshBasicMaterial({ color: '#f2b90c', side: THREE.DoubleSide })
  );
  hoverRing.rotation.x = -Math.PI / 2;
  hoverRing.visible = false;
  scene.add(hoverRing);

  // Crossing gates + Indonesian St. Andrew Crossbuck + outdoor manual crank
  const gates = [];
  const warningLights = [];
  const crankGroup = new THREE.Group();
  for (const [idx, cfg] of [{ x: 4.7, z: -5.8, armDir: -1 }, { x: -4.7, z: 5.8, armDir: 1 }].entries()) {
    const motorBox = addBox(scene, 0.5, 1.38, 0.5, darkMetal, cfg.x, 0.72, cfg.z, 0, 0, 0, true, true);
    addBox(scene, 0.54, 0.26, 0.54, ybMat, cfg.x, 0.24, cfg.z);
    if (idx === 0) motorBox.userData.interactId = 'crank';

    const pivot = new THREE.Group();
    pivot.position.set(cfg.x, 1.2, cfg.z);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(9.0, 0.16, 0.14), stripeMat);
    arm.position.set(cfg.armDir * 4.5, 0, 0);
    arm.castShadow = true;
    pivot.add(arm);
    // Counterweight behind pivot
    addBox(pivot, 0.65, 0.28, 0.28, darkMetal, -cfg.armDir * 0.65, 0, 0, 0, 0, 0, true, false);
    scene.add(pivot);
    gates.push({ pivot, arm, dir: cfg.armDir });

    const poleX = cfg.x + cfg.armDir * -0.5;
    addBox(scene, 0.16, 3.9, 0.16, darkMetal, poleX, 1.95, cfg.z, 0, 0, 0, true, true);
    // Indonesian yellow-black Crossbuck (Rambu Silang Datar)
    addBox(scene, 1.15, 0.18, 0.05, ybMat, poleX, 3.62, cfg.z - cfg.armDir * 0.1, 0, 0, 0.62);
    addBox(scene, 1.15, 0.18, 0.05, ybMat, poleX, 3.62, cfg.z - cfg.armDir * 0.1, 0, 0, -0.62);

    for (const off of [-0.28, 0.28]) {
      const mat = new THREE.MeshBasicMaterial({ color: '#3b1514' });
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 10), mat);
      lamp.position.set(poleX + off, 2.95, cfg.z - cfg.armDir * 0.12);
      scene.add(lamp);
      warningLights.push(mat);
    }
  }
  const crankHandle = addBox(crankGroup, 0.38, 0.1, 0.1, new THREE.MeshStandardMaterial({ color: '#f2b90c' }), 4.7, 1.05, -6.14, 0, 0, 0, true, true);
  tagInteractable(crankGroup, 'crank');
  scene.add(crankGroup);

  // Streetlight poles + Indonesian Warung Kopi + PLN utility poles + trees
  for (const [lx, lz] of [[5.6, -7.2], [-5.6, 7.2]]) {
    addBox(scene, 0.16, 5.5, 0.16, darkMetal, lx, 2.75, lz, 0, 0, 0, true, true);
    addBox(scene, 0.9, 0.12, 0.24, darkMetal, lx - Math.sign(lx) * 0.38, 5.45, lz);
  }
  // Warung across the tracks
  const warung = new THREE.Group();
  warung.position.set(8.8, 0, 9.8);
  addBox(warung, 5.8, 2.8, 4.4, new THREE.MeshStandardMaterial({ color: '#d8c8a8', roughness: 0.88 }), 0, 1.4, 0, 0, 0, 0, true, true);
  addBox(warung, 6.4, 0.32, 5.1, new THREE.MeshStandardMaterial({ color: '#2b6182', roughness: 0.7 }), 0, 2.95, 0, 0, 0, 0, true, false);
  const wSign = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 1.05), new THREE.MeshBasicMaterial({ map: makeWarungSignTexture() }));
  wSign.position.set(0, 2.45, -2.24);
  wSign.rotation.y = Math.PI;
  warung.add(wSign);
  addBox(warung, 3.6, 1.15, 0.18, woodMat, 0, 0.72, -2.26);
  scene.add(warung);

  // Utility poles along tracks
  for (const px of [-36, -18, 18, 36]) {
    addBox(scene, 0.18, 7.2, 0.18, darkMetal, px, 3.6, 6.2, 0, 0, 0, true, false);
    addBox(scene, 0.12, 0.12, 1.5, darkMetal, px, 6.8, 6.2);
  }

  for (const [tx, tz, sc] of [
    [-16, -12, 1.05], [-23, -16, 1.2], [15, -13, 1.0], [23, -11, 1.15],
    [-15, 13, 1.1], [-24, 18, 1.25], [17, 15, 1.0], [25, 13, 1.1],
    [-34, -14, 1.3], [34, -15, 1.2], [-32, 14, 1.2], [36, 14, 1.25],
  ]) {
    addTree(scene, tx, tz, sc);
  }

  // Dual train rigs + KLB rig
  const trainRigs = [
    createTrainRig(darkMetal, false),
    createTrainRig(darkMetal, false),
    createTrainRig(darkMetal, true),
  ];
  for (const rig of trainRigs) scene.add(rig.group);

  // NPC Pak Ogah
  const pakOgah = new THREE.Group();
  addBox(pakOgah, 0.5, 0.72, 0.28, new THREE.MeshStandardMaterial({ color: '#e67e22' }), 0, 1.15, 0, 0, 0, 0, true, true);
  addBox(pakOgah, 0.44, 0.75, 0.26, new THREE.MeshStandardMaterial({ color: '#2c3e50' }), 0, 0.42, 0, 0, 0, 0, true, true);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), new THREE.MeshStandardMaterial({ color: '#d4a373' }));
  head.position.set(0, 1.72, 0);
  pakOgah.add(head);
  const pakArm = addBox(pakOgah, 0.14, 0.56, 0.14, new THREE.MeshStandardMaterial({ color: '#d4a373' }), 0.34, 1.42, 0);
  pakOgah.position.set(-4.6, 0.08, -7.8);
  pakOgah.visible = false;
  scene.add(pakOgah);

  // High-visibility Stuck Becak
  const becakGroup = new THREE.Group();
  const wheelMat = new THREE.MeshStandardMaterial({ color: '#1b1f23', roughness: 0.7 });
  for (const [wx, wz] of [[-0.64, 0.45], [0.64, 0.45], [0, -0.78]]) {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.1, 12), wheelMat);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(wx, 0.36, wz);
    becakGroup.add(wheel);
  }
  addBox(becakGroup, 1.24, 0.64, 1.5, new THREE.MeshStandardMaterial({ color: '#2d7dd2', roughness: 0.45 }), 0, 0.72, 0.22, 0, 0, 0, true, true);
  addBox(becakGroup, 1.32, 0.76, 1.05, new THREE.MeshStandardMaterial({ color: '#f2b90c', roughness: 0.4 }), 0, 1.4, 0.34, 0, 0, 0, true, true);
  addBox(becakGroup, 1.34, 0.14, 1.1, new THREE.MeshBasicMaterial({ color: '#e63928' }), 0, 1.82, 0.34);
  addBox(becakGroup, 0.46, 0.68, 0.28, new THREE.MeshStandardMaterial({ color: '#f1efe7' }), 0, 1.16, -0.68);
  const bHead = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), new THREE.MeshStandardMaterial({ color: '#d4a373' }));
  bHead.position.set(0, 1.68, -0.68);
  becakGroup.add(bHead);
  const becakArmL = addBox(becakGroup, 0.13, 0.54, 0.13, new THREE.MeshStandardMaterial({ color: '#d4a373' }), -0.34, 1.56, -0.68);
  const becakArmR = addBox(becakGroup, 0.13, 0.54, 0.13, new THREE.MeshStandardMaterial({ color: '#d4a373' }), 0.34, 1.56, -0.68);
  const becakLamp = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), new THREE.MeshBasicMaterial({ color: '#ffe07d' }));
  becakLamp.position.set(0, 1.98, 0.88);
  becakGroup.add(becakLamp);
  const becakLight = new THREE.PointLight('#ffcf75', 3.2, 13, 1.4);
  becakLight.position.set(0, 2.2, 0.6);
  becakGroup.add(becakLight);
  tagInteractable(becakGroup, 'becak');
  becakGroup.visible = false;
  scene.add(becakGroup);

  // Alur Rel debris pile
  const debrisGroup = new THREE.Group();
  const rockMat = new THREE.MeshStandardMaterial({ color: '#d6d0c4', roughness: 0.9 });
  addBox(debrisGroup, 0.42, 0.24, 0.34, rockMat, -0.22, 0.12, 0, 0, 0, 0, true, true);
  addBox(debrisGroup, 0.36, 0.28, 0.28, new THREE.MeshStandardMaterial({ color: '#9c7853' }), 0.2, 0.14, 0.1, 0, 0, 0, true, true);
  addBox(debrisGroup, 0.28, 0.2, 0.32, rockMat, 0.0, 0.1, -0.18);
  const debrisBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), new THREE.MeshBasicMaterial({ color: '#f2b90c' }));
  debrisBeacon.position.set(0, 0.42, 0);
  debrisGroup.add(debrisBeacon);
  debrisGroup.position.set(-0.6, 0.16, -2.2);
  tagInteractable(debrisGroup, 'debris');
  debrisGroup.visible = false;
  scene.add(debrisGroup);

  // 3D Rain streaks
  const rainCount = 320;
  const rainPos = new Float32Array(rainCount * 3);
  for (let i = 0; i < rainCount; i++) {
    rainPos[i * 3] = (Math.random() - 0.5) * 44;
    rainPos[i * 3 + 1] = Math.random() * 16;
    rainPos[i * 3 + 2] = (Math.random() - 0.5) * 44;
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rainPoints = new THREE.Points(
    rainGeo,
    new THREE.PointsMaterial({ color: '#c8dceb', size: 0.14, transparent: true, opacity: 0.68 })
  );
  rainPoints.visible = false;
  scene.add(rainPoints);

  const interactables = [
    { id: 'coffee', position: new THREE.Vector3(-9.76, 0.98, -6.55), radius: 2.8, group: coffeeGroup },
    { id: 'phone', position: new THREE.Vector3(-9.2, 1.0, -6.55), radius: 2.8, group: phoneGroup },
    { id: 'toa', position: new THREE.Vector3(-8.64, 1.05, -6.55), radius: 2.8, group: toaGroup },
    { id: 'gate', position: new THREE.Vector3(-7.9, 1.02, -6.55), radius: 2.8, group: panelGroup },
    { id: 'book', position: new THREE.Vector3(-7.06, 0.95, -6.55), radius: 2.8, group: bookGroup },
    { id: 'ht', position: new THREE.Vector3(-6.45, 1.05, -6.55), radius: 2.8, hold: true, group: htGroup },
    { id: 'battery', position: new THREE.Vector3(-10.2, 0.85, -9.2), radius: 2.6, group: batteryGroup },
    { id: 'jam_reset', position: new THREE.Vector3(-10.45, 1.65, -7.8), radius: 2.6, group: jamGroup },
    { id: 'gear_rack', position: new THREE.Vector3(-10.35, 1.45, -9.15), radius: 2.6, group: gearRackGroup },
    { id: 'crank', position: new THREE.Vector3(4.7, 1.05, -6.1), radius: 2.9, hold: true, group: crankGroup },
  ];

  const vehicleColors = ['#d94136', '#2e72b8', '#e5e7eb', '#3b8c52', '#e0a82e'];
  function createVehicleMesh(kind) {
    const g = new THREE.Group();
    if (kind === 'ambulance') {
      addBox(g, 1.95, 1.3, 4.2, new THREE.MeshStandardMaterial({ color: '#f1efe7', roughness: 0.35 }), 0, 0.88, 0, 0, 0, 0, true, true);
      addBox(g, 2.0, 0.25, 4.24, new THREE.MeshStandardMaterial({ color: '#c4231c' }), 0, 0.72, 0);
      const beaconL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.22), new THREE.MeshBasicMaterial({ color: '#ff2626' }));
      beaconL.position.set(-0.32, 1.62, -0.7);
      const beaconR = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.22), new THREE.MeshBasicMaterial({ color: '#267dff' }));
      beaconR.position.set(0.32, 1.62, -0.7);
      g.add(beaconL, beaconR);
      g.userData.beacons = [beaconL.material, beaconR.material];
    } else if (kind === 'truck') {
      addBox(g, 2.2, 1.6, 1.7, new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.45 }), 0, 1.0, -1.65, 0, 0, 0, true, true);
      addBox(g, 2.35, 2.4, 4.2, new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.65 }), 0, 1.55, 1.2, 0, 0, 0, true, true);
      addBox(g, 2.1, 0.75, 3.6, new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.85 }), 0, 3.05, 1.2);
    } else if (kind === 'bike' || kind === 'terobos_bike') {
      const isTerobos = kind === 'terobos_bike';
      const bodyCol = isTerobos ? '#ff3b30' : vehicleColors[Math.floor(Math.random() * vehicleColors.length)];
      addBox(g, 0.58, 0.85, 1.7, new THREE.MeshStandardMaterial({ color: bodyCol, roughness: 0.4 }), 0, 0.62, 0, 0, 0, 0, true, true);
      addBox(g, 0.44, 0.52, 0.44, new THREE.MeshStandardMaterial({ color: isTerobos ? '#f2b90c' : '#222' }), 0, 1.28, -0.1);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), new THREE.MeshBasicMaterial({ color: '#fff3a8' }));
      lamp.position.set(0, 0.95, -0.9);
      g.add(lamp);
    } else {
      const color = vehicleColors[Math.floor(Math.random() * vehicleColors.length)];
      addBox(g, 1.75, 0.78, 3.6, new THREE.MeshStandardMaterial({ color, roughness: 0.42 }), 0, 0.68, 0, 0, 0, 0, true, true);
      addBox(g, 1.55, 0.62, 1.9, new THREE.MeshStandardMaterial({ color: '#e9eef2', roughness: 0.3 }), 0, 1.32, -0.2, 0, 0, 0, true, true);
      for (const hx of [-0.58, 0.58]) {
        const hl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.08), new THREE.MeshBasicMaterial({ color: '#fff3b8' }));
        hl.position.set(hx, 0.72, -1.82);
        g.add(hl);
      }
    }
    scene.add(g);
    return g;
  }

  let currentAtmosphere = 'pagi';
  let currentBlackout = false;

  return {
    colliders,
    interactables,
    phoneLed,
    gateLed,
    trackEastLed,
    trackWestLed,
    batteryLed,
    alarmLed,
    htLed,
    gearMeshes,
    crankHandle,
    hoverRing,
    trainRigs,
    pakOgah,
    pakArm,
    becakGroup,
    becakArms: [becakArmL, becakArmR],
    debrisGroup,
    whiteboard,
    createVehicleMesh,
    setHoverTarget(item) {
      if (!item) {
        hoverRing.visible = false;
        return;
      }
      hoverRing.position.set(item.position.x, Math.max(0.18, item.position.y - 0.08), item.position.z);
      hoverRing.visible = true;
    },
    setAtmosphere(kind, blackout = false) {
      currentAtmosphere = kind;
      currentBlackout = blackout;
      const isNight = kind === 'malam';
      const isRain = kind === 'sore';
      skyMat.map = skyTextures[kind] || skyTextures.pagi;
      skyMat.needsUpdate = true;

      if (kind === 'pagi') {
        scene.fog.color.set('#b2cde0');
        hemi.intensity = 0.92;
        sun.intensity = 1.45;
      } else if (isRain) {
        scene.fog.color.set('#556776');
        hemi.intensity = 0.56;
        sun.intensity = 0.4;
      } else {
        scene.fog.color.set('#101a2a');
        hemi.intensity = 0.22;
        sun.intensity = 0.1;
      }
      postLight.intensity = blackout ? 0 : isNight ? 1.55 : isRain ? 0.85 : 0.35;
      for (const sl of streetLights) {
        sl.intensity = blackout ? 0 : isNight ? 2.6 : isRain ? 1.0 : 0;
      }
      for (const rig of trainRigs) {
        rig.beam.intensity = isNight || isRain ? 6.5 : 0.6;
        rig.coachWinMat.emissiveIntensity = isNight ? 0.85 : isRain ? 0.45 : 0.05;
      }
      rainPoints.visible = isRain;
    },
    updateRain(dt, playerPos) {
      if (!rainPoints.visible) return;
      const pos = rainGeo.attributes.position.array;
      for (let i = 0; i < rainCount; i++) {
        pos[i * 3 + 1] -= 22 * dt;
        if (pos[i * 3 + 1] < 0.2) {
          pos[i * 3] = playerPos.x + (Math.random() - 0.5) * 34;
          pos[i * 3 + 1] = 14 + Math.random() * 4;
          pos[i * 3 + 2] = playerPos.z + (Math.random() - 0.5) * 34;
        }
      }
      rainGeo.attributes.position.needsUpdate = true;
    },
    setGearVisual(gear, darkSemboyan = false) {
      gearMeshes.cap.visible = !gear.cap;
      gearMeshes.vest.visible = !gear.vest;
      gearMeshes.raincoat.visible = !gear.raincoat;
      gearMeshes.flashlight.visible = !gear.flashlight;
      flashLight.intensity = gear.flashlight ? 5.0 : 0;
      semboyanGroup.visible = gear.semboyan;
      const useLantern = darkSemboyan || currentAtmosphere === 'malam' || currentBlackout;
      flagCloth.visible = !useLantern;
      lanternHousing.visible = useLantern;
      lanternGlow.intensity = gear.semboyan && useLantern ? 2.4 : 0;
      semboyanSpot.intensity = gear.semboyan && useLantern ? 7.5 : 0;
    },
    animateSemboyan(timeSec) {
      if (!semboyanGroup.visible) return;
      const swing = Math.sin(timeSec * 8.5) * 0.48;
      semboyanGroup.rotation.z = swing;
      semboyanSpot.target.position.x = Math.sin(timeSec * 8.5) * 2.2;
    },
    setGateVisual(openRatio, northSnapped = false) {
      const angle = openRatio * (Math.PI * 0.46);
      gates.forEach((gate, idx) => {
        if (idx === 0 && northSnapped) {
          gate.pivot.rotation.z = 0.28;
          gate.pivot.rotation.y = 0.65;
        } else {
          gate.pivot.rotation.y = 0;
          gate.pivot.rotation.z = gate.dir === -1 ? -angle : angle;
        }
      });
    },
    setLights(isWarning, timeSec, blackout) {
      const blink = Math.floor(timeSec * 2.2) % 2 === 0;
      warningLights.forEach((mat, idx) => {
        const lit = !blackout && isWarning && (idx % 2 === 0 ? blink : !blink);
        mat.color.set(lit ? '#ff2a1f' : '#3b1514');
      });
    },
  };
}
