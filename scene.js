// 宣告全域變數儲存 Three.js 核心物件
let scene, camera, renderer;
// 宣告陣列存放需要移動的 NPC 與動物
let movingEntities = [];
// 宣告雪花／噴泉水花粒子陣列
let fountainDrops = [];
// 宣告冰湖水面網格物件
let waterMesh;
// 宣告障礙物碰撞清單（存放 {x, z, r} 供玩家碰撞檢測使用；雪花關卡圖案不列入，玩家可滑過去）
let obstacles = [];
// 宣告射線投射器與滑鼠向量，用來偵測滑鼠點擊的 3D 地面位置
let raycaster, mouseNDC;
// 宣告可點擊滑行的地面網格清單（長 300 x 寬 180 冰糖葫蘆滑雪場＋雪地平台）
let walkableMeshes = [];
// 宣告多加的方塊地面（雪地滑雪方塊）參考
let extraSkiBlockMesh = null;
// 宣告玩家角色相關變數
let player = null;
// 玩家角色放大倍率（加大 4.5 倍，本次保持不變）
const PLAYER_SCALE = 4.5;
// 寵物豬額外放大倍率（在玩家比例基礎上再變大 2 倍）
const PET_SCALE_MULTIPLIER = 2.0;
// 寵物豬額外微調倍率（縮小 5% = 0.95）
const PET_FINE_SCALE = 0.95;
// 動植物、花草、樹木微調倍率（縮小 5% = 0.95）
const NATURE_FINE_SCALE = 0.95;
// 小動物群微調倍率（變大 10% = 1.1）
const ANIMAL_FINE_SCALE = 1.1;
// 房子、路燈、噴泉微調倍率（變大 10% = 1.1）
const STRUCTURE_FINE_SCALE = 1.1;
// 椅子微調倍率（變大 10% = 1.1）
const BENCH_FINE_SCALE = 1.1;
// 闖關場地名稱常數
const COURSE_NAME = '冰糖葫蘆滑雪場';
// 角色初始暱稱常數
const DEFAULT_NICKNAME = '開心滑雪雪高手';
// 宣告玩家滑雪板群組（單板或雙板，遊戲開始即進入滑雪模式顯示）
let playerSkisGroup = null;
// 宣告玩家移動目標點
let playerTarget = new THREE.Vector3(-128, 0, 5);
// 宣告地面點擊目標光圈
let playerMarker = null;
// 宣告玩家滑行移動速度
let playerSpeed = 0.42;
// 宣告遊戲是否已經開始
let gameStarted = false;
// 宣告是否處於滑雪模式（遊戲開始闖關即為 true，完成 5 題後可加速慶祝）
let skiModeActive = false;
// 宣告是否已解鎖並正在滑雪慶祝（必須答對全部 5 題）
let skiCelebrationActive = false;
// 宣告玩家寵物豬
let playerPet = null;
// 宣告玩家頭頂暱稱 Sprite 物件
let nameSprite = null;
// 宣告攝影機平滑跟隨的焦點座標（遊戲開始前為場景中心，開始後平滑跟隨主角）
let cameraTarget = new THREE.Vector3(0, 0, 0);
// 宣告 5 個滑雪闖關雪花點資料陣列（依序 #1 -> #5）
let stampCheckpoints = [];
// 宣告目前正在作答的關卡索引（若無進行中題目則為 -1）
let activeCheckpointIndex = -1;

// 色調倍率常數（0.675 基礎上再調亮 20% = 0.81）
const DIM_FACTOR = 0.81;

// 「冰糖葫蘆滑雪場」範圍常數（長 300、寬 180，地面鋪滿積雪）
const SKI_RUNWAY = {
  length: 300,
  width: 180,
  minX: -150,
  maxX: 150,
  minZ: -90,
  maxZ: 90
};

// 雪花答題標記預設外觀設定（增加 5 倍大：1.45 * 5 = 7.25；100% 實心圖案；玩家可滑過去）
const SNOWFLAKE_MARKER_STYLE = {
  color: '#ffffff',
  accentColor: '#29b6f6',
  defaultRadius: 7.25,
  q3Radius: 7.975
};

// 將十六進位色碼依 DIM_FACTOR 調整後回傳 THREE.Color
function dimHexColor(hex, factor = DIM_FACTOR) {
  const col = new THREE.Color(hex);
  col.multiplyScalar(factor);
  return col;
}

// 相容圓角矩形繪製函式（避免部分環境缺少 ctx.roundRect 拋錯）
function drawRoundedRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, radius);
    return;
  }
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

// 移除畫面上「選擇視角」、「視角」與「重設鏡頭」控制項（若外部 UI 已建立則一併清理）
function removeCameraControlOptions() {
  const candidates = document.querySelectorAll('button, [role="button"], label, option, select');
  candidates.forEach(el => {
    const text = (el.textContent || '').trim();
    if (text.includes('選擇視角') || text.includes('視角') || text.includes('重設鏡頭')) {
      el.remove();
    }
  });
}

// 產生適合國小三年級的九九乘法四選一題庫（共 5 題）
function generateMultiplicationQuestions() {
  const rawQuestions = [
    { a: 7, b: 8, hint: '想一想：「七八五十六」，或是 7 個 8 相加（40 + 16）是多少？' },
    { a: 6, b: 9, hint: '想一想：「六九五十四」，也可以用 6 × 10 - 6 來算算看！' },
    { a: 8, b: 4, hint: '想一想：「四八三十二」，把 8 分成兩組 8×2 = 16，再加 16！' },
    { a: 9, b: 7, hint: '想一想：「七九六十三」，九九乘法中 9 乘以 7 的口訣是什麼呢？' },
    { a: 5, b: 8, hint: '想一想：「五八四十」，5 的乘法尾數不是 0 就是 5 喔！' }
  ];

  return rawQuestions.map((item, idx) => {
    const correct = item.a * item.b;
    const optionSet = new Set([correct]);
    const offsets = [-9, -6, -3, 3, 6, 9, 8, -8];
    for (let i = 0; i < offsets.length && optionSet.size < 4; i++) {
      const candidate = correct + offsets[i];
      if (candidate > 0 && candidate <= 81) {
        optionSet.add(candidate);
      }
    }
    let fallback = 12;
    while (optionSet.size < 4) {
      if (!optionSet.has(fallback)) optionSet.add(fallback);
      fallback += 5;
    }
    const options = Array.from(optionSet).sort(() => Math.random() - 0.5);
    return {
      id: idx + 1,
      question: `${item.a} × ${item.b} = ？`,
      answer: correct,
      options: options,
      hint: item.hint
    };
  });
}

// 繪製 100% 實心六角雪花圖案於 Canvas
function drawSnowflakeCanvas(canvas, mainColor = '#ffffff', accentColor = '#29b6f6') {
  const ctx = canvas.getContext('2d');
  const size = canvas.width;
  const cx = size / 2;
  const cy = size / 2;
  ctx.clearRect(0, 0, size, size);
  ctx.globalAlpha = 1.0;

  ctx.fillStyle = accentColor;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.44, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = mainColor;
  ctx.strokeStyle = mainColor;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const armLen = size * 0.37;
  const armHalfW = size * 0.045;

  for (let i = 0; i < 6; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 3);

    ctx.beginPath();
    ctx.moveTo(-armHalfW, 0);
    ctx.lineTo(-armHalfW * 0.75, -armLen);
    ctx.lineTo(0, -armLen - size * 0.03);
    ctx.lineTo(armHalfW * 0.75, -armLen);
    ctx.lineTo(armHalfW, 0);
    ctx.closePath();
    ctx.fill();

    [0.42, 0.7].forEach((ratio, bIdx) => {
      const by = -armLen * ratio;
      const bLen = size * (bIdx === 0 ? 0.12 : 0.085);
      const bThick = size * 0.028;

      [-1, 1].forEach(dir => {
        ctx.save();
        ctx.translate(0, by);
        ctx.rotate(dir * (Math.PI / 4));
        ctx.beginPath();
        ctx.rect(-bThick / 2, -bLen, bThick, bLen);
        ctx.fill();
        ctx.restore();
      });
    });

    ctx.restore();
  }

  ctx.beginPath();
  for (let k = 0; k < 6; k++) {
    const ang = (k * Math.PI) / 3 - Math.PI / 2;
    const px = Math.cos(ang) * (size * 0.11);
    const py = Math.sin(ang) * (size * 0.11);
    if (k === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

// 建立地面 100% 實心雪花圖案網格（抬高高度＋polygonOffset 消除 Z-fighting 閃爍）
function createSnowflakeCircleMesh(optionsOrIsStageThree = false) {
  const opts =
    typeof optionsOrIsStageThree === 'object' && optionsOrIsStageThree !== null
      ? optionsOrIsStageThree
      : { isStageThree: Boolean(optionsOrIsStageThree) };

  const isStageThree = Boolean(opts.isStageThree);
  const fallbackRadius = isStageThree
    ? SNOWFLAKE_MARKER_STYLE.q3Radius
    : SNOWFLAKE_MARKER_STYLE.defaultRadius;
  const radius =
    typeof opts.radius === 'number' && opts.radius > 0 ? opts.radius : fallbackRadius;
  const color = opts.color !== undefined ? opts.color : SNOWFLAKE_MARKER_STYLE.color;
  const accentColor = opts.accentColor !== undefined ? opts.accentColor : SNOWFLAKE_MARKER_STYLE.accentColor;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  drawSnowflakeCanvas(canvas, color, accentColor);

  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = renderer && renderer.capabilities ? renderer.capabilities.getMaxAnisotropy() : 4;
  const geo = new THREE.PlaneGeometry(radius * 2, radius * 2);
  const mat = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    opacity: 1.0,
    depthWrite: true,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    side: THREE.FrontSide
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.14;
  mesh.userData = { texture };
  return mesh;
}

// 繪製滑雪關卡上方標籤文字貼圖（含「冰糖葫蘆滑雪場」名稱）
function drawCheckpointBadgeCanvas(canvas, index, isCompleted) {
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.globalAlpha = 1.0;

  ctx.fillStyle = isCompleted ? 'rgba(20, 72, 28, 0.96)' : 'rgba(2, 68, 112, 0.96)';
  drawRoundedRect(ctx, 18, 18, 476, 102, 48);
  ctx.fill();

  ctx.strokeStyle = isCompleted ? '#7cb342' : '#4fc3f7';
  ctx.lineWidth = 5;
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 42px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const label = isCompleted
    ? `✅ ${COURSE_NAME} 第${index + 1}關`
    : `❄️ ${COURSE_NAME} 第${index + 1}關`;
  ctx.fillText(label, canvas.width / 2, canvas.height / 2 + 2);
}

// 建立關卡上方浮動標籤 Sprite
function createCheckpointSprite(x, z, index, isCompleted = false) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 138;
  drawCheckpointBadgeCanvas(canvas, index, isCompleted);

  const texture = new THREE.CanvasTexture(canvas);
  const mat = new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: true });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(9.4, 2.82, 1);
  sprite.position.set(x, 6.4, z);
  sprite.userData = { canvas, texture };
  return sprite;
}

// 更新指定關卡上方標籤的完成狀態
function updateCheckpointSprite(cp) {
  if (!cp || !cp.badgeSprite || !cp.badgeSprite.userData) return;
  const { canvas, texture } = cp.badgeSprite.userData;
  drawCheckpointBadgeCanvas(canvas, cp.index, cp.completed);
  texture.needsUpdate = true;
}

// 取得目前應挑戰的關卡索引（依序闖關 0 -> 4；若全數完成則回傳 5）
function getCurrentStageIndex() {
  for (let i = 0; i < stampCheckpoints.length; i++) {
    if (!stampCheckpoints[i].completed) return i;
  }
  return stampCheckpoints.length;
}

// 在長 300 x 寬 180「冰糖葫蘆滑雪場」上建立 5 個依序闖關雪花點
function createStampCheckpoints() {
  stampCheckpoints.forEach(cp => {
    if (cp.solidMesh) {
      scene.remove(cp.solidMesh);
      if (cp.solidMesh.userData && cp.solidMesh.userData.texture) {
        cp.solidMesh.userData.texture.dispose();
      }
      if (cp.solidMesh.geometry) cp.solidMesh.geometry.dispose();
      if (cp.solidMesh.material) cp.solidMesh.material.dispose();
    }
    if (cp.badgeSprite) {
      scene.remove(cp.badgeSprite);
      if (cp.badgeSprite.material && cp.badgeSprite.material.map) {
        cp.badgeSprite.material.map.dispose();
      }
      if (cp.badgeSprite.material) cp.badgeSprite.material.dispose();
    }
  });
  stampCheckpoints = [];
  activeCheckpointIndex = -1;

  const questions = generateMultiplicationQuestions();
  const coords = [
    { x: -108, z: 14 },
    { x: -54, z: -18 },
    { x: 36, z: 20 },
    { x: 92, z: -16 },
    { x: 134, z: 12 }
  ];

  coords.forEach((pt, idx) => {
    const isStageThree = idx === 2;
    const solidMesh = createSnowflakeCircleMesh({
      isStageThree: isStageThree,
      color: SNOWFLAKE_MARKER_STYLE.color,
      accentColor: SNOWFLAKE_MARKER_STYLE.accentColor,
      radius: isStageThree ? SNOWFLAKE_MARKER_STYLE.q3Radius : SNOWFLAKE_MARKER_STYLE.defaultRadius
    });
    solidMesh.position.set(pt.x, 0.14, pt.z);
    solidMesh.visible = true;
    scene.add(solidMesh);

    const badgeSprite = createCheckpointSprite(pt.x, pt.z, idx, false);
    scene.add(badgeSprite);

    stampCheckpoints.push({
      index: idx,
      x: pt.x,
      z: pt.z,
      completed: false,
      triggeredOnce: false,
      solidMesh: solidMesh,
      badgeSprite: badgeSprite,
      quiz: questions[idx]
    });
  });
}

// 重設全部 5 個滑雪雪花關卡並重新出題
function resetAllStampCheckpoints() {
  createStampCheckpoints();
}

// 當某一關答對時，推進至下一關
function markCheckpointCompleted(index) {
  if (index < 0 || index >= stampCheckpoints.length) return;
  const cp = stampCheckpoints[index];
  cp.completed = true;
  if (cp.solidMesh) cp.solidMesh.visible = true;
  updateCheckpointSprite(cp);
  activeCheckpointIndex = -1;

  if (getCompletedStampCount() >= stampCheckpoints.length && typeof onAllStampsCompleted === 'function') {
    onAllStampsCompleted();
  }
}

// 取得目前已完成闖關的數量
function getCompletedStampCount() {
  return stampCheckpoints.filter(cp => cp.completed).length;
}

// 取得是否已答對全部 5 題（解鎖通關滑雪慶祝條件）
function hasAnsweredAllFiveCorrectly() {
  const total = stampCheckpoints.length || 5;
  return getCompletedStampCount() >= total;
}

// 設定滑雪模式狀態（遊戲開始闖關即啟用滑雪模式）
function setSkiModeState(enabled) {
  skiModeActive = Boolean(enabled);
  updatePlayerSkisVisibility();
}

// 設定滑雪慶祝狀態：必須答對全部 5 題才可以啟動通關滑雪慶祝
function setSkiCelebrationState(enabled) {
  if (enabled && !hasAnsweredAllFiveCorrectly()) {
    skiCelebrationActive = false;
    updatePlayerSkisVisibility();
    return false;
  }
  skiCelebrationActive = Boolean(enabled);
  updatePlayerSkisVisibility();
  return skiCelebrationActive;
}

// 依照玩家選擇的「單板 (snowboard)」或「雙板 (skis)」建立並更新腳下滑雪板
function updatePlayerSkisVisibility() {
  if (!player) return;
  if (playerSkisGroup) {
    player.remove(playerSkisGroup);
    playerSkisGroup = null;
  }

  const boardType = (typeof playerSettings !== 'undefined' && playerSettings.boardType) || 'skis';
  playerSkisGroup = new THREE.Group();

  const boardMat = new THREE.MeshStandardMaterial({
    color: dimHexColor(boardType === 'snowboard' ? '#29b6f6' : '#ff7043'),
    roughness: 0.35,
    metalness: 0.2
  });
  const tipMat = new THREE.MeshStandardMaterial({
    color: dimHexColor('#ffe082'),
    roughness: 0.4
  });

  if (boardType === 'snowboard') {
    const singleBoard = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, 1.62), boardMat);
    singleBoard.position.set(0, 0.04, 0.06);
    singleBoard.castShadow = true;

    const frontTip = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, 0.24), tipMat);
    frontTip.position.set(0, 0.09, 0.94);
    frontTip.rotation.x = -0.28;
    frontTip.castShadow = true;

    const backTail = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, 0.22), tipMat);
    backTail.position.set(0, 0.09, -0.82);
    backTail.rotation.x = 0.25;
    backTail.castShadow = true;

    playerSkisGroup.add(singleBoard, frontTip, backTail);
  } else {
    [-0.18, 0.18].forEach(offsetX => {
      const board = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, 1.55), boardMat);
      board.position.set(offsetX, 0.04, 0.08);
      board.castShadow = true;

      const tip = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, 0.24), tipMat);
      tip.position.set(offsetX, 0.08, 0.92);
      tip.rotation.x = -0.28;
      tip.castShadow = true;

      playerSkisGroup.add(board, tip);
    });
  }

  player.add(playerSkisGroup);
  playerSkisGroup.visible = Boolean(gameStarted && (skiModeActive || skiCelebrationActive));
}

// 動態建立傍晚雪地條紋貼圖
function createStripeTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#807056';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#2f201c';
  for (let i = -128; i < 256; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 16, 0);
    ctx.lineTo(i - 112, 128);
    ctx.lineTo(i - 128, 128);
    ctx.closePath();
    ctx.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(4, 1);
  return texture;
}

// 建立相容 Three.js r128 的膠囊體幾何群組（圓柱＋上下兩顆球）
function createCapsuleMesh(radius, length, material) {
  const group = new THREE.Group();
  const cyl = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length, 10), material);
  cyl.castShadow = true;
  const top = new THREE.Mesh(new THREE.SphereGeometry(radius, 10, 10), material);
  top.position.y = length / 2;
  top.castShadow = true;
  const bot = new THREE.Mesh(new THREE.SphereGeometry(radius, 10, 10), material);
  bot.position.y = -length / 2;
  bot.castShadow = true;
  group.add(cyl, top, bot);
  return group;
}

// 建立頭頂 3D 暱稱標籤 Sprite（預設「開心滑雪雪高手」）
function createNicknameSprite(nickname = DEFAULT_NICKNAME) {
  const displayNickname = nickname || DEFAULT_NICKNAME;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = 'rgba(32, 18, 38, 0.84)';
  drawRoundedRect(ctx, 40, 22, 432, 84, 42);
  ctx.fill();

  ctx.strokeStyle = '#9e6b5b';
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.fillStyle = '#eceff1';
  ctx.font = 'bold 42px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(displayNickname, canvas.width / 2, canvas.height / 2 + 2);

  const texture = new THREE.CanvasTexture(canvas);
  const spriteMat = new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(spriteMat);
  sprite.scale.set(2.9, 0.72, 1);
  sprite.position.set(0, 2.72, 0);
  return sprite;
}

// 初始化 3D「冰糖葫蘆滑雪場」（色調再調亮 20%、長 300 x 寬 180）
function initThreeScene() {
  scene = new THREE.Scene();
  scene.background = dimHexColor('#4a2c5e');
  scene.fog = new THREE.FogExp2(dimHexColor('#69395d').getHex(), 0.0028);

  camera = new THREE.PerspectiveCamera(52, window.innerWidth / window.innerHeight, 0.1, 2000);
  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  document.body.appendChild(renderer.domElement);

  removeCameraControlOptions();

  raycaster = new THREE.Raycaster();
  mouseNDC = new THREE.Vector2();

  const ambientLight = new THREE.AmbientLight(dimHexColor('#d19fe8'), 0.78 * DIM_FACTOR);
  scene.add(ambientLight);
  const hemiLight = new THREE.HemisphereLight(dimHexColor('#ffab76'), dimHexColor('#2c3854'), 0.82 * DIM_FACTOR);
  scene.add(hemiLight);

  const dirLight = new THREE.DirectionalLight(dimHexColor('#ff8a50'), 1.55 * DIM_FACTOR);
  dirLight.position.set(-55, 45, -40);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.width = 2048;
  dirLight.shadow.mapSize.height = 2048;
  dirLight.shadow.camera.left = -165;
  dirLight.shadow.camera.right = 165;
  dirLight.shadow.camera.top = 100;
  dirLight.shadow.camera.bottom = -100;
  dirLight.shadow.bias = -0.0005;
  scene.add(dirLight);

  createWater();
  createPlatforms();
  populateForestPark();
  createStampCheckpoints();
  spawnAnimalsAndNPCs();
  createTargetMarker();
}

// 建立傍晚映照晚霞的冰湖水面
function createWater() {
  const waterGeo = new THREE.PlaneGeometry(760, 480, 20, 20);
  const waterMat = new THREE.MeshStandardMaterial({
    color: dimHexColor('#5c7cfa'),
    roughness: 0.2,
    metalness: 0.18,
    transparent: true,
    opacity: 0.88
  });
  waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.rotation.x = -Math.PI / 2;
  waterMesh.position.y = -0.9;
  waterMesh.receiveShadow = true;
  scene.add(waterMesh);
}

// 建立長 300 x 寬 180 鋪滿積雪的「冰糖葫蘆滑雪場」＋雪地平台與滑雪方塊（已刪除橋樑）
function createPlatforms() {
  const stripeTex = createStripeTexture();
  const sideMat = new THREE.MeshStandardMaterial({ map: stripeTex, roughness: 0.75 });
  const snowTopMat = new THREE.MeshStandardMaterial({ color: dimHexColor('#f7f2f8'), roughness: 0.85 });
  const bottomMat = new THREE.MeshStandardMaterial({ color: dimHexColor('#262335') });
  const materials = [sideMat, sideMat, snowTopMat, bottomMat, sideMat, sideMat];

  const runwayGeo = new THREE.BoxGeometry(SKI_RUNWAY.length, 1.6, SKI_RUNWAY.width);
  const runwayMesh = new THREE.Mesh(runwayGeo, materials);
  runwayMesh.position.set(0, -0.8, 0);
  runwayMesh.receiveShadow = true;
  runwayMesh.castShadow = true;
  scene.add(runwayMesh);
  walkableMeshes.push(runwayMesh);

  const snowBankGeo = new THREE.BoxGeometry(SKI_RUNWAY.length, 0.7, 1.4);
  const snowBankMat = new THREE.MeshStandardMaterial({ color: dimHexColor('#fff8f0'), roughness: 0.85 });
  const poleMat = new THREE.MeshStandardMaterial({ color: dimHexColor('#ff7043'), roughness: 0.5 });

  [-SKI_RUNWAY.width / 2 + 0.7, SKI_RUNWAY.width / 2 - 0.7].forEach(zEdge => {
    const bank = new THREE.Mesh(snowBankGeo, snowBankMat);
    bank.position.set(0, 0.35, zEdge);
    bank.castShadow = true;
    bank.receiveShadow = true;
    scene.add(bank);

    for (let gx = -140; gx <= 140; gx += 35) {
      const markerPole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1.6, 8), poleMat);
      markerPole.position.set(gx, 0.8, zEdge);
      markerPole.castShadow = true;
      scene.add(markerPole);
    }
  });

  const platGeo = new THREE.BoxGeometry(16, 1.6, 16);
  const plat1 = new THREE.Mesh(platGeo, materials);
  plat1.position.set(-14, -0.78, 0);
  plat1.receiveShadow = true;
  plat1.castShadow = true;
  scene.add(plat1);
  walkableMeshes.push(plat1);

  const plat2 = new THREE.Mesh(platGeo, materials);
  plat2.position.set(14, -0.78, 0);
  plat2.receiveShadow = true;
  plat2.castShadow = true;
  scene.add(plat2);
  walkableMeshes.push(plat2);

  const extraBlockGeo = new THREE.BoxGeometry(8.5, 1.6, 12.0);
  const skiSlopeMat = new THREE.MeshStandardMaterial({ color: dimHexColor('#ede7f6'), roughness: 0.75 });
  const extraMaterials = [sideMat, sideMat, skiSlopeMat, bottomMat, sideMat, sideMat];
  extraSkiBlockMesh = new THREE.Mesh(extraBlockGeo, extraMaterials);
  extraSkiBlockMesh.position.set(28, -0.76, 0);
  extraSkiBlockMesh.receiveShadow = true;
  extraSkiBlockMesh.castShadow = true;
  scene.add(extraSkiBlockMesh);
  walkableMeshes.push(extraSkiBlockMesh);
}

// 建立滑鼠點擊地面的目標提示光圈
function createTargetMarker() {
  const geo = new THREE.RingGeometry(0.45, 0.68, 24);
  const mat = new THREE.MeshBasicMaterial({ color: dimHexColor('#ffe082'), side: THREE.DoubleSide, transparent: true, opacity: 0.92 });
  playerMarker = new THREE.Mesh(geo, mat);
  playerMarker.rotation.x = -Math.PI / 2;
  playerMarker.position.y = 0.12;
  playerMarker.visible = false;
  scene.add(playerMarker);
}

// 建立覆雪針葉雪松（縮小 5%）並註冊碰撞半徑
function createTree(x, z, isPurple = false, scale = 1) {
  const treeScale = scale * 5 * NATURE_FINE_SCALE;
  const tree = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.34, 1.8, 8),
    new THREE.MeshStandardMaterial({ color: dimHexColor('#4e342e'), roughness: 0.9 })
  );
  trunk.position.y = 0.9;
  trunk.castShadow = true;
  tree.add(trunk);

  const c1 = dimHexColor(isPurple ? '#5e35b1' : '#1b5e20');
  const c2 = dimHexColor(isPurple ? '#7e57c2' : '#2e7d32');
  const snowCapMat = new THREE.MeshStandardMaterial({ color: dimHexColor('#fff8f0'), roughness: 0.72, flatShading: true });

  const l1 = new THREE.Mesh(new THREE.ConeGeometry(1.3, 1.55, 7), new THREE.MeshStandardMaterial({ color: c1, flatShading: true }));
  l1.position.set(0, 1.9, 0);
  l1.castShadow = true;
  const l2 = new THREE.Mesh(new THREE.ConeGeometry(1.0, 1.35, 7), new THREE.MeshStandardMaterial({ color: c2, flatShading: true }));
  l2.position.set(0, 2.75, 0);
  l2.castShadow = true;
  const snowTop = new THREE.Mesh(new THREE.ConeGeometry(0.65, 0.8, 7), snowCapMat);
  snowTop.position.set(0, 3.4, 0);
  snowTop.castShadow = true;
  tree.add(l1, l2, snowTop);

  tree.scale.setScalar(treeScale);
  tree.position.set(x, 0, z);
  scene.add(tree);
  obstacles.push({ x: x, z: z, r: 0.8 * treeScale });
}

// 建立冰糖葫蘆滑雪場原木雪屋／休息站（變大 10%）
function createHouse(x, z, wallColor = 0xd7ccc8, roofColor = 0xfff3e0, rotY = 0) {
  const houseScale = STRUCTURE_FINE_SCALE;
  const house = new THREE.Group();
  const base = new THREE.Mesh(
    new THREE.BoxGeometry(3.2, 2.4, 2.8),
    new THREE.MeshStandardMaterial({ color: dimHexColor(wallColor), roughness: 0.82 })
  );
  base.position.y = 1.2;
  base.castShadow = true;
  base.receiveShadow = true;
  house.add(base);

  const roof = new THREE.Mesh(
    new THREE.ConeGeometry(2.85, 1.85, 4),
    new THREE.MeshStandardMaterial({ color: dimHexColor(roofColor), roughness: 0.65 })
  );
  roof.position.y = 3.22;
  roof.rotation.y = Math.PI / 4;
  roof.castShadow = true;
  house.add(roof);

  const door = new THREE.Mesh(
    new THREE.BoxGeometry(0.8, 1.2, 0.1),
    new THREE.MeshStandardMaterial({ color: dimHexColor('#5d4037') })
  );
  door.position.set(0, 0.6, 1.41);
  house.add(door);

  const winMat = new THREE.MeshStandardMaterial({
    color: dimHexColor('#ffe082'),
    emissive: dimHexColor('#ffb300'),
    emissiveIntensity: 1.15 * DIM_FACTOR
  });
  const win1 = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.55, 0.1), winMat);
  win1.position.set(-0.9, 1.4, 1.41);
  const win2 = win1.clone();
  win2.position.x = 0.9;
  house.add(win1, win2);

  house.scale.setScalar(houseScale);
  house.position.set(x, 0, z);
  house.rotation.y = rotY;
  scene.add(house);
  obstacles.push({ x: x, z: z, r: 1.9 * houseScale });
}

// 建立雪地花草／雪堆裝飾（縮小 5%）並註冊碰撞半徑
function createFlowerPatch(x, z) {
  const patchScale = 5 * NATURE_FINE_SCALE;
  const patch = new THREE.Group();
  const colors = ['#fff8e1', '#ffe0b2', '#e1bee7', '#ffffff'];
  for (let i = 0; i < 4; i++) {
    const ox = (Math.random() - 0.5) * 1.3;
    const oz = (Math.random() - 0.5) * 1.3;
    const snowball = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 8, 8),
      new THREE.MeshStandardMaterial({
        color: dimHexColor(colors[Math.floor(Math.random() * colors.length)]),
        roughness: 0.6
      })
    );
    snowball.position.set(ox, 0.16, oz);
    snowball.castShadow = true;
    patch.add(snowball);
  }
  patch.scale.setScalar(patchScale);
  patch.position.set(x, 0, z);
  scene.add(patch);
  obstacles.push({ x: x, z: z, r: 0.65 * patchScale });
}

// 建立雪場休息長椅（在縮小 5% 基礎上再變大 10%）並註冊碰撞半徑
function createBench(x, z, rotY = 0) {
  const benchScale = 5 * NATURE_FINE_SCALE * BENCH_FINE_SCALE;
  const bench = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: dimHexColor('#8d6e63'), roughness: 0.8 });
  const legMat = new THREE.MeshStandardMaterial({ color: dimHexColor('#262626'), roughness: 0.5 });

  const seat = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.12, 0.7), woodMat);
  seat.position.y = 0.5;
  seat.castShadow = true;
  const back = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.5, 0.1), woodMat);
  back.position.set(0, 0.85, -0.32);
  back.rotation.x = -0.15;
  back.castShadow = true;
  bench.add(seat, back);

  [-0.85, 0.85].forEach(lx => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.5, 6), legMat);
    leg.position.set(lx, 0.25, 0);
    leg.castShadow = true;
    bench.add(leg);
  });

  bench.scale.setScalar(benchScale);
  bench.position.set(x, 0, z);
  bench.rotation.y = rotY;
  scene.add(bench);
  obstacles.push({ x: x, z: z, r: 0.85 * benchScale });
}

// 建立傍晚發光雪場照明燈柱（變大 10%）
function createLampPost(x, z) {
  const lampScale = STRUCTURE_FINE_SCALE;
  const lamp = new THREE.Group();
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.12, 3.8, 8),
    new THREE.MeshStandardMaterial({ color: dimHexColor('#37474f'), roughness: 0.4 })
  );
  pole.position.y = 1.9;
  pole.castShadow = true;
  lamp.add(pole);

  const bulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 12, 12),
    new THREE.MeshStandardMaterial({
      color: dimHexColor('#ffe082'),
      emissive: dimHexColor('#ffa000'),
      emissiveIntensity: 1.8 * DIM_FACTOR
    })
  );
  bulb.position.y = 3.85;
  lamp.add(bulb);

  const light = new THREE.PointLight(dimHexColor('#ffb74d'), 0.95 * DIM_FACTOR, 14);
  light.position.y = 3.85;
  lamp.add(light);

  lamp.scale.setScalar(lampScale);
  lamp.position.set(x, 0, z);
  scene.add(lamp);
  obstacles.push({ x: x, z: z, r: 0.35 * lampScale });
}

// 建立雪場景觀冰泉（變大 10%）
function createFountain(x, z) {
  const fountainScale = STRUCTURE_FINE_SCALE;
  const fountain = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({ color: dimHexColor('#f3e5f5'), roughness: 0.65 });
  const basin = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.0, 0.5, 16), stoneMat);
  basin.position.y = 0.25;
  basin.castShadow = true;
  basin.receiveShadow = true;
  fountain.add(basin);

  const poolWater = new THREE.Mesh(
    new THREE.CylinderGeometry(1.88, 1.88, 0.42, 16),
    new THREE.MeshStandardMaterial({ color: dimHexColor('#64b5f6'), transparent: true, opacity: 0.85 })
  );
  poolWater.position.y = 0.28;
  fountain.add(poolWater);

  const centerPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.5, 1.5, 12), stoneMat);
  centerPillar.position.y = 0.8;
  centerPillar.castShadow = true;
  fountain.add(centerPillar);

  const topBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.4, 0.3, 12), stoneMat);
  topBowl.position.y = 1.55;
  topBowl.castShadow = true;
  fountain.add(topBowl);

  const dropGeo = new THREE.SphereGeometry(0.1, 6, 6);
  const dropMat = new THREE.MeshBasicMaterial({ color: dimHexColor('#ffe0b2') });
  for (let i = 0; i < 16; i++) {
    const drop = new THREE.Mesh(dropGeo, dropMat);
    fountain.add(drop);
    fountainDrops.push({ mesh: drop, angle: (i / 16) * Math.PI * 2, phase: Math.random() * Math.PI * 2 });
  }

  fountain.scale.setScalar(fountainScale);
  fountain.position.set(x, 0, z);
  scene.add(fountain);
  obstacles.push({ x: x, z: z, r: 2.3 * fountainScale });
}

// 佈置長 300 x 寬 180「冰糖葫蘆滑雪場」物件
function populateForestPark() {
  createFountain(-20, -48);
  createHouse(-24, -66, 0xd7ccc8, 0xfff3e0, 0.45);
  createHouse(22, -66, 0xede7f6, 0xfff3e0, -0.4);
  createHouse(22, 66, 0xfff3e0, 0xffffff, -2.5);

  const treeList = [
    [-136, -64, false, 1.15], [-136, 64, true, 1.15],
    [-94, 68, true, 1.1], [-94, -68, false, 1.1],
    [-54, -68, false, 1.1], [-54, 68, true, 1.1],
    [-14, 72, true, 1.1], [14, -72, false, 1.1],
    [54, 68, false, 1.1], [54, -68, true, 1.1],
    [94, -68, true, 1.1], [94, 68, false, 1.1],
    [136, -62, true, 1.15], [136, 62, false, 1.15]
  ];
  treeList.forEach(t => createTree(t[0], t[1], t[2], t[3]));

  const benchList = [
    [-118, -42, 0], [-72, 46, Math.PI],
    [-26, -38, 0], [26, 38, Math.PI],
    [72, -46, 0], [118, 42, Math.PI]
  ];
  benchList.forEach(b => createBench(b[0], b[1], b[2]));

  const cols = 10;
  const rows = 5;
  const xStart = -132;
  const xStep = 264 / (cols - 1);
  const zStart = -74;
  const zStep = 148 / (rows - 1);

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const jitterX = (Math.random() - 0.5) * 9;
      const jitterZ = (Math.random() - 0.5) * 8;
      const fx = xStart + c * xStep + jitterX;
      const fz = zStart + r * zStep + jitterZ;

      const nearStart = Math.hypot(fx - (-128), fz - 5) < 16;
      const nearCheckpoint = [
        [-108, 14], [-54, -18], [36, 20], [92, -16], [134, 12]
      ].some(pt => Math.hypot(fx - pt[0], fz - pt[1]) < 16);

      if (!nearStart && !nearCheckpoint) {
        createFlowerPatch(fx, fz);
      }
    }
  }

  for (let lx = -120; lx <= 120; lx += 48) {
    createLampPost(lx, -52);
    createLampPost(lx, 52);
  }
}

// 建立可選擇男生／女生、單板／雙板與雪服裝備的 Q 版滑雪角色
function buildCuteCharacter(options) {
  const {
    gender = 'male',
    suitColor = '#ff7043',
    hairColor = '#3e2723',
    hasHat = true,
    hasBackpack = true,
    hasGoggles = true,
    hasPoles = true
  } = options;

  const isFemale = gender === 'female';
  const group = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({ color: dimHexColor('#ffdcc0'), roughness: 0.7 });
  const suitMat = new THREE.MeshStandardMaterial({ color: dimHexColor(suitColor), roughness: 0.55 });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: dimHexColor(isFemale ? '#455a64' : '#263238'),
    roughness: 0.75
  });
  const hairMat = new THREE.MeshStandardMaterial({ color: dimHexColor(hairColor), roughness: 0.8 });

  const body = createCapsuleMesh(0.33, 0.45, suitMat);
  body.position.y = 0.82;
  group.add(body);

  if (isFemale) {
    const skirtMat = new THREE.MeshStandardMaterial({ color: dimHexColor('#fff8e1'), roughness: 0.65 });
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.44, 0.28, 16), skirtMat);
    skirt.position.y = 0.64;
    skirt.castShadow = true;
    group.add(skirt);
  }

  const headGroup = new THREE.Group();
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.56, 20, 20), skinMat);
  head.position.y = 1.62;
  head.castShadow = true;
  headGroup.add(head);

  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.59, 18, 18, 0, Math.PI * 2, 0, Math.PI * 0.58),
    hairMat
  );
  hairCap.position.y = 1.64;
  hairCap.rotation.x = -0.15;
  hairCap.castShadow = true;
  headGroup.add(hairCap);

  if (isFemale) {
    [-0.58, 0.58].forEach(sideX => {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 12), hairMat);
      puff.position.set(sideX, 1.56, -0.08);
      puff.castShadow = true;
      headGroup.add(puff);
    });
  }

  if (hasGoggles) {
    const goggleFrameMat = new THREE.MeshStandardMaterial({ color: dimHexColor('#212121'), roughness: 0.4 });
    const lensMat = new THREE.MeshStandardMaterial({
      color: dimHexColor('#29b6f6'),
      emissive: dimHexColor('#0288d1'),
      emissiveIntensity: 0.35 * DIM_FACTOR,
      roughness: 0.2
    });
    const strap = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 0.14, 18), goggleFrameMat);
    strap.position.set(0, 1.72, 0);
    headGroup.add(strap);

    [-0.18, 0.18].forEach(gx => {
      const lens = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.08), lensMat);
      lens.position.set(gx, 1.72, 0.54);
      headGroup.add(lens);
    });
  }

  const eyeMat = new THREE.MeshBasicMaterial({ color: dimHexColor('#1a1a1a') });
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), eyeMat);
  eyeL.position.set(-0.18, 1.55, 0.5);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.18;
  headGroup.add(eyeL, eyeR);

  if (hasHat) {
    const hatGroup = new THREE.Group();
    const hatMat = new THREE.MeshStandardMaterial({
      color: dimHexColor(isFemale ? '#ff80ab' : '#ffb300'),
      roughness: 0.6
    });
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.08, 16), hatMat);
    brim.castShadow = true;
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.45, 0.35, 14), hatMat);
    crown.position.y = 0.2;
    crown.castShadow = true;
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), new THREE.MeshStandardMaterial({ color: dimHexColor('#ffffff') }));
    pom.position.y = 0.42;
    hatGroup.add(brim, crown, pom);
    hatGroup.position.y = 2.08;
    headGroup.add(hatGroup);
  }

  group.add(headGroup);

  if (hasBackpack) {
    const bag = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 0.5, 0.25),
      new THREE.MeshStandardMaterial({ color: dimHexColor('#8d6e63'), roughness: 0.7 })
    );
    bag.position.set(0, 0.9, -0.35);
    bag.castShadow = true;
    group.add(bag);
  }

  const poleMat = new THREE.MeshStandardMaterial({ color: dimHexColor('#e0e0e0'), metalness: 0.4, roughness: 0.3 });

  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.42, 1.0, 0);
  const leftArm = createCapsuleMesh(0.11, 0.35, suitMat);
  leftArm.position.y = -0.2;
  leftArmPivot.add(leftArm);
  if (hasPoles) {
    const lPole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.15, 6), poleMat);
    lPole.position.set(0, -0.55, 0.25);
    lPole.rotation.x = 0.35;
    leftArmPivot.add(lPole);
  }
  group.add(leftArmPivot);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.42, 1.0, 0);
  const rightArm = createCapsuleMesh(0.11, 0.35, suitMat);
  rightArm.position.y = -0.2;
  rightArmPivot.add(rightArm);
  if (hasPoles) {
    const rPole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.15, 6), poleMat);
    rPole.position.set(0, -0.55, 0.25);
    rPole.rotation.x = 0.35;
    rightArmPivot.add(rPole);
  }
  group.add(rightArmPivot);

  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(-0.18, 0.52, 0);
  const leftLeg = createCapsuleMesh(0.13, 0.32, pantsMat);
  leftLeg.position.y = -0.22;
  leftLegPivot.add(leftLeg);
  group.add(leftLegPivot);

  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(0.18, 0.52, 0);
  const rightLeg = createCapsuleMesh(0.13, 0.32, pantsMat);
  rightLeg.position.y = -0.22;
  rightLegPivot.add(rightLeg);
  group.add(rightLegPivot);

  group.userData = {
    headGroup,
    leftArmPivot,
    rightArmPivot,
    leftLegPivot,
    rightLegPivot,
    walkPhase: Math.random() * Math.PI * 2
  };
  return group;
}

// 視角選項已移除：保持主角頭部與暱稱標籤正常顯示
function setPlayerFirstPersonVisuals(_isFirstPerson) {
  if (!player) return;
  if (player.userData && player.userData.headGroup) {
    player.userData.headGroup.visible = true;
  }
  if (nameSprite) {
    nameSprite.visible = true;
  }
}

// 滑雪／走路擺動動畫
function animateCharacterWalk(charMesh, isMoving, speed = 0.25, isSkiing = false) {
  const ud = charMesh.userData;
  if (!ud || !ud.leftLegPivot) return;

  if (isMoving) {
    ud.walkPhase += speed;
    if (isSkiing) {
      const glide = Math.sin(ud.walkPhase * 0.55) * 0.16;
      ud.leftLegPivot.rotation.x = 0.24 + glide;
      ud.rightLegPivot.rotation.x = 0.24 - glide;
      ud.leftArmPivot.rotation.x = -0.45;
      ud.rightArmPivot.rotation.x = -0.45;
      ud.leftArmPivot.rotation.z = 0.45;
      ud.rightArmPivot.rotation.z = -0.45;
    } else {
      ud.leftArmPivot.rotation.z = 0;
      ud.rightArmPivot.rotation.z = 0;
      const swing = Math.sin(ud.walkPhase) * 0.65;
      ud.leftLegPivot.rotation.x = swing;
      ud.rightLegPivot.rotation.x = -swing;
      ud.leftArmPivot.rotation.x = -swing;
      ud.rightArmPivot.rotation.x = swing;
    }
  } else {
    ud.leftLegPivot.rotation.x *= 0.8;
    ud.rightLegPivot.rotation.x *= 0.8;
    ud.leftArmPivot.rotation.x *= 0.8;
    ud.rightArmPivot.rotation.x *= 0.8;
    ud.leftArmPivot.rotation.z *= 0.8;
    ud.rightArmPivot.rotation.z *= 0.8;
  }
}

// 依照設定建立主角角色（大小不變）、頭頂暱稱、單雙板滑雪板與縮小 5% 的寵物豬
function createPlayerFromSettings(settings = {}) {
  if (player) scene.remove(player);
  if (playerPet) scene.remove(playerPet);
  playerSkisGroup = null;

  const nickname = settings.nickname || DEFAULT_NICKNAME;

  player = buildCuteCharacter({
    gender: settings.gender || 'male',
    suitColor: settings.suitColor || '#ff7043',
    hairColor: settings.hairColor || '#3e2723',
    hasHat: settings.hasHat !== undefined ? settings.hasHat : true,
    hasBackpack: settings.hasBackpack !== undefined ? settings.hasBackpack : true,
    hasGoggles: settings.hasGoggles !== undefined ? settings.hasGoggles : true,
    hasPoles: settings.hasPoles !== undefined ? settings.hasPoles : true
  });
  player.scale.setScalar(PLAYER_SCALE);
  player.position.set(-128, 0, 5);
  playerTarget.copy(player.position);
  cameraTarget.copy(player.position);

  nameSprite = createNicknameSprite(nickname);
  player.add(nameSprite);
  scene.add(player);

  gameStarted = true;
  skiModeActive = true;
  updatePlayerSkisVisibility();
  setPlayerFirstPersonVisuals(false);

  if (settings.hasPet !== false) {
    playerPet = buildAnimalMesh('pig');
    playerPet.scale.multiplyScalar(PLAYER_SCALE * PET_SCALE_MULTIPLIER * PET_FINE_SCALE);
    playerPet.userData.hopPhase = 0;
    playerPet.position.set(player.position.x - 6.8, 0, player.position.z - 6.8);
    scene.add(playerPet);
  }
}

// 更新縮小 5% 的寵物豬隨時緊跟在玩家旁邊的移動、防碰撞與抵達轉圈動畫
function updatePetFollow(playerReachedDest = false) {
  if (!playerPet || !player) return;

  if (playerPet.userData.spinProgress === undefined) {
    playerPet.userData.spinProgress = 0;
    playerPet.userData.hasSpunAtDest = false;
  }

  const sideOffset = new THREE.Vector3(-6.8, 0, -7.2).applyAxisAngle(
    new THREE.Vector3(0, 1, 0),
    player.rotation.y
  );
  const desiredPos = player.position.clone().add(sideOffset);
  const toDesired = new THREE.Vector3().subVectors(desiredPos, playerPet.position);
  toDesired.y = 0;
  const distToDesired = toDesired.length();

  const distToPlayer = Math.hypot(
    player.position.x - playerPet.position.x,
    player.position.z - playerPet.position.z
  );

  const petObstacleRadius = 2.66;

  if (distToDesired > 0.6 || distToPlayer > 10.5) {
    playerPet.userData.hasSpunAtDest = false;
    playerPet.userData.spinProgress = 0;

    const moveTarget = distToPlayer > 10.5 ? player.position : desiredPos;
    const dir = new THREE.Vector3().subVectors(moveTarget, playerPet.position);
    dir.y = 0;
    if (dir.lengthSq() > 0.0001) dir.normalize();

    const petSpeed = Math.min(playerSpeed * 1.25, Math.max(playerSpeed * 0.95, distToDesired * 0.28));
    const nextX = playerPet.position.x + dir.x * petSpeed;
    const nextZ = playerPet.position.z + dir.z * petSpeed;

    if (isOnWalkableGround(nextX, nextZ) && !isBlockedByObstacle(nextX, nextZ, petObstacleRadius)) {
      playerPet.position.x = nextX;
      playerPet.position.z = nextZ;
    } else if (isOnWalkableGround(nextX, playerPet.position.z) && !isBlockedByObstacle(nextX, playerPet.position.z, petObstacleRadius)) {
      playerPet.position.x = nextX;
    } else if (isOnWalkableGround(playerPet.position.x, nextZ) && !isBlockedByObstacle(playerPet.position.x, nextZ, petObstacleRadius)) {
      playerPet.position.z = nextZ;
    }

    playerPet.lookAt(moveTarget.x, 0, moveTarget.z);
    playerPet.userData.hopPhase = (playerPet.userData.hopPhase || 0) + 0.34;
    playerPet.position.y = Math.abs(Math.sin(playerPet.userData.hopPhase)) * 0.45;
  } else {
    if (playerReachedDest && !playerPet.userData.hasSpunAtDest) {
      playerPet.userData.spinProgress = 0.01;
      playerPet.userData.hasSpunAtDest = true;
    }

    if (playerPet.userData.spinProgress > 0 && playerPet.userData.spinProgress < Math.PI * 2) {
      playerPet.userData.spinProgress += 0.22;
      const clampedSpin = Math.min(playerPet.userData.spinProgress, Math.PI * 2);
      playerPet.rotation.y += 0.22;
      playerPet.position.y = Math.abs(Math.sin((clampedSpin / (Math.PI * 2)) * Math.PI)) * 0.65;
      if (playerPet.userData.spinProgress >= Math.PI * 2) {
        playerPet.userData.spinProgress = 0;
        playerPet.position.y = 0;
      }
    } else {
      playerPet.position.y *= 0.75;
      playerPet.lookAt(player.position.x, 0, player.position.z);
    }
  }
}

// 建立動物網格
function buildAnimalMesh(type) {
  const g = new THREE.Group();
  if (type === 'pig') {
    const mat = new THREE.MeshStandardMaterial({ color: dimHexColor('#f48fb1') });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.5, 0.9), mat);
    body.position.y = 0.4;
    body.castShadow = true;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.45, 0.45), mat);
    head.position.set(0, 0.58, 0.55);
    head.castShadow = true;
    const snout = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.12, 0.15, 8),
      new THREE.MeshStandardMaterial({ color: dimHexColor('#f06292') })
    );
    snout.rotation.x = Math.PI / 2;
    snout.position.set(0, 0.55, 0.8);
    g.add(body, head, snout);
  } else if (type === 'dog') {
    const mat = new THREE.MeshStandardMaterial({ color: dimHexColor('#b8860b') });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.36, 0.75), mat);
    body.position.y = 0.38;
    body.castShadow = true;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.36, 0.38), mat);
    head.position.set(0, 0.65, 0.4);
    head.castShadow = true;
    g.add(body, head);
  } else if (type === 'cat') {
    const mat = new THREE.MeshStandardMaterial({ color: dimHexColor('#ffb74d') });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.6), mat);
    body.position.y = 0.28;
    body.castShadow = true;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 8), mat);
    head.position.set(0, 0.52, 0.32);
    head.castShadow = true;
    g.add(body, head);
  } else if (type === 'giraffe') {
    const mat = new THREE.MeshStandardMaterial({ color: dimHexColor('#fdd835') });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.65, 1.2), mat);
    body.position.y = 0.85;
    body.castShadow = true;
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 2.0, 8), mat);
    neck.position.set(0, 1.9, 0.45);
    neck.rotation.x = 0.15;
    neck.castShadow = true;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 0.55), mat);
    head.position.set(0, 2.95, 0.75);
    head.castShadow = true;
    g.add(body, neck, head);
  } else if (type === 'hippo') {
    const mat = new THREE.MeshStandardMaterial({ color: dimHexColor('#7e57c2') });
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.78, 1.5), mat);
    body.position.y = 0.5;
    body.castShadow = true;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.6, 0.75), mat);
    head.position.set(0, 0.6, 0.95);
    head.castShadow = true;
    g.add(body, head);
  }
  return g;
}

// 註冊移動實體（背景人物縮小 5%：4.75；小動物群在基礎上變大 10%）
function createMovingEntity(mesh, startPos, targetPos, speed, isCharacter = false, scaleMultiplier = 5 * NATURE_FINE_SCALE) {
  if (scaleMultiplier !== 1) {
    mesh.scale.multiplyScalar(scaleMultiplier);
  }
  mesh.position.copy(startPos);
  scene.add(mesh);
  movingEntities.push({
    mesh: mesh,
    start: startPos.clone(),
    target: targetPos.clone(),
    speed: speed,
    forward: true,
    isCharacter: isCharacter
  });
}

// 產生背景 NPC 與雪地動物群（NPC 縮小 5%、小動物群變大 10% 並落在長 300 x 寬 180 滑雪道內）
function spawnAnimalsAndNPCs() {
  const npcScale = 5 * NATURE_FINE_SCALE;
  const animalScale = 5 * NATURE_FINE_SCALE * ANIMAL_FINE_SCALE;

  createMovingEntity(
    buildCuteCharacter({ gender: 'male', suitColor: '#29b6f6', hairColor: '#212121', hasHat: true, hasBackpack: false, hasGoggles: true }),
    new THREE.Vector3(-82, 0, -14), new THREE.Vector3(-62, 0, -14), 0.05, true, npcScale
  );
  createMovingEntity(
    buildCuteCharacter({ gender: 'female', suitColor: '#ec407a', hairColor: '#795548', hasHat: false, hasBackpack: true, hasGoggles: true }),
    new THREE.Vector3(48, 0, -14), new THREE.Vector3(76, 0, -14), 0.055, true, npcScale
  );
  createMovingEntity(
    buildCuteCharacter({ gender: 'male', suitColor: '#66bb6a', hairColor: '#fbc02d', hasHat: true, hasBackpack: true, hasGoggles: false }),
    new THREE.Vector3(-24, 0, 8), new THREE.Vector3(24, 0, 8), 0.06, true, npcScale
  );

  createMovingEntity(buildAnimalMesh('pig'), new THREE.Vector3(-92, 0, 26), new THREE.Vector3(-76, 0, 26), 0.03, false, animalScale);
  createMovingEntity(buildAnimalMesh('dog'), new THREE.Vector3(-42, 0, -28), new THREE.Vector3(-28, 0, -28), 0.05, false, animalScale);
  createMovingEntity(buildAnimalMesh('dog'), new THREE.Vector3(52, 0, 26), new THREE.Vector3(70, 0, 26), 0.05, false, animalScale);
  createMovingEntity(buildAnimalMesh('cat'), new THREE.Vector3(82, 0, 22), new THREE.Vector3(96, 0, 22), 0.04, false, animalScale);
  createMovingEntity(buildAnimalMesh('giraffe'), new THREE.Vector3(105, 0, -24), new THREE.Vector3(118, 0, -24), 0.025, false, animalScale);
  createMovingEntity(buildAnimalMesh('hippo'), new THREE.Vector3(-115, 0, -24), new THREE.Vector3(-100, 0, -24), 0.02, false, animalScale);
}

// 判斷是否在長 300 x 寬 180「冰糖葫蘆滑雪場」雪道上
function isOnWalkableGround(x, z) {
  return (
    x >= SKI_RUNWAY.minX + 2.0 &&
    x <= SKI_RUNWAY.maxX - 2.0 &&
    z >= SKI_RUNWAY.minZ + 2.5 &&
    z <= SKI_RUNWAY.maxZ - 2.5
  );
}

// 判斷是否撞到固定障礙物（雪花關卡圖案不列入障礙物，玩家可滑過去）
function isBlockedByObstacle(x, z, entityRadius = 1.9) {
  for (let i = 0; i < obstacles.length; i++) {
    const o = obstacles[i];
    if (Math.hypot(x - o.x, z - o.z) < o.r + entityRadius) return true;
  }
  return false;
}

// 將任意點擊點吸附到長 300 x 寬 180 滑雪道內
function clampToWalkableArea(x, z) {
  return {
    x: THREE.MathUtils.clamp(x, SKI_RUNWAY.minX + 2.2, SKI_RUNWAY.maxX - 2.2),
    z: THREE.MathUtils.clamp(z, SKI_RUNWAY.minZ + 2.8, SKI_RUNWAY.maxZ - 2.8)
  };
}

// 處理滑鼠點擊地面設定玩家滑行目標位置
function handleGroundClick(clientX, clientY) {
  if (!gameStarted || !player || !camera || !raycaster || !renderer) return;
  const rect = renderer.domElement.getBoundingClientRect();
  if (!rect.width || !rect.height) return;

  mouseNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  mouseNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(mouseNDC, camera);

  const hits = raycaster.intersectObjects(walkableMeshes, false);
  let targetPt = null;

  if (hits.length > 0) {
    targetPt = hits[0].point;
  } else {
    const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const planeHit = new THREE.Vector3();
    if (raycaster.ray.intersectPlane(groundPlane, planeHit)) {
      targetPt = planeHit;
    }
  }

  if (targetPt) {
    const clamped = clampToWalkableArea(targetPt.x, targetPt.z);
    playerTarget.set(clamped.x, 0, clamped.z);
    if (playerMarker) {
      playerMarker.position.set(clamped.x, 0.12, clamped.z);
      playerMarker.visible = true;
    }
  }
}

// 檢查主角是否滑到目前應挑戰的雪花關卡上（依序闖關：第 1 關 -> 第 5 關）
function checkStampCheckpointTrigger() {
  if (!gameStarted || !player || activeCheckpointIndex !== -1) return;
  const expectedStageIndex = getCurrentStageIndex();
  if (expectedStageIndex >= stampCheckpoints.length) return;

  const currentCp = stampCheckpoints[expectedStageIndex];
  const triggerRadius = Math.max(
    5.2,
    currentCp.solidMesh && currentCp.solidMesh.geometry && currentCp.solidMesh.geometry.parameters
      ? currentCp.solidMesh.geometry.parameters.width * 0.45
      : 6.5
  );
  const distToCurrent = Math.hypot(player.position.x - currentCp.x, player.position.z - currentCp.z);
  if (distToCurrent < triggerRadius) {
    activeCheckpointIndex = expectedStageIndex;
    if (typeof openCheckpointQuiz === 'function') {
      openCheckpointQuiz(expectedStageIndex);
    }
    return;
  }

  for (let i = expectedStageIndex + 1; i < stampCheckpoints.length; i++) {
    const futureCp = stampCheckpoints[i];
    const distFuture = Math.hypot(player.position.x - futureCp.x, player.position.z - futureCp.z);
    if (distFuture < triggerRadius * 0.9 && !futureCp.triggeredOnce) {
      futureCp.triggeredOnce = true;
      if (typeof notifyStageOrderRequired === 'function') {
        notifyStageOrderRequired(expectedStageIndex + 1, i + 1);
      }
      break;
    }
  }
}

// 更新動畫、玩家滑雪滑行與平滑攝影機跟隨焦點
function updateThreeAnimations(time) {
  movingEntities.forEach(item => {
    const dest = item.forward ? item.target : item.start;
    const dir = new THREE.Vector3().subVectors(dest, item.mesh.position);
    const dist = dir.length();
    if (dist < 0.25) {
      item.forward = !item.forward;
    } else {
      dir.normalize();
      item.mesh.position.addScaledVector(dir, item.speed);
      item.mesh.lookAt(dest.x, item.mesh.position.y, dest.z);
      if (item.isCharacter) animateCharacterWalk(item.mesh, true, 0.16, false);
    }
  });

  if (gameStarted && player) {
    const isSkiingNow = skiModeActive || (skiCelebrationActive && hasAnsweredAllFiveCorrectly());
    const activeSpeed = (skiCelebrationActive && hasAnsweredAllFiveCorrectly())
      ? playerSpeed * 1.35
      : playerSpeed;

    const dx = playerTarget.x - player.position.x;
    const dz = playerTarget.z - player.position.z;
    const dist = Math.hypot(dx, dz);

    if (dist > 0.2) {
      const dirX = dx / dist;
      const dirZ = dz / dist;
      const step = Math.min(activeSpeed, dist);
      const nextX = player.position.x + dirX * step;
      const nextZ = player.position.z + dirZ * step;

      if (isOnWalkableGround(nextX, nextZ) && !isBlockedByObstacle(nextX, nextZ)) {
        player.position.x = nextX;
        player.position.z = nextZ;
        player.lookAt(playerTarget.x, player.position.y, playerTarget.z);
        animateCharacterWalk(player, true, 0.26, isSkiingNow);
      } else if (isOnWalkableGround(nextX, player.position.z) && !isBlockedByObstacle(nextX, player.position.z)) {
        player.position.x = nextX;
        player.lookAt(player.position.x + dirX, player.position.y, player.position.z);
        animateCharacterWalk(player, true, 0.24, isSkiingNow);
      } else if (isOnWalkableGround(player.position.x, nextZ) && !isBlockedByObstacle(player.position.x, nextZ)) {
        player.position.z = nextZ;
        player.lookAt(player.position.x, player.position.y, player.position.z + dirZ);
        animateCharacterWalk(player, true, 0.24, isSkiingNow);
      } else {
        const side1X = player.position.x - dirZ * step * 0.85;
        const side1Z = player.position.z + dirX * step * 0.85;
        const side2X = player.position.x + dirZ * step * 0.85;
        const side2Z = player.position.z - dirX * step * 0.85;

        if (isOnWalkableGround(side1X, side1Z) && !isBlockedByObstacle(side1X, side1Z)) {
          player.position.x = side1X;
          player.position.z = side1Z;
          player.lookAt(side1X, player.position.y, side1Z);
          animateCharacterWalk(player, true, 0.22, isSkiingNow);
        } else if (isOnWalkableGround(side2X, side2Z) && !isBlockedByObstacle(side2X, side2Z)) {
          player.position.x = side2X;
          player.position.z = side2Z;
          player.lookAt(side2X, player.position.y, side2Z);
          animateCharacterWalk(player, true, 0.22, isSkiingNow);
        } else {
          animateCharacterWalk(player, false, 0.2, isSkiingNow);
        }
      }
    } else {
      animateCharacterWalk(player, false, 0.2, isSkiingNow);
      if (playerMarker) playerMarker.visible = false;
    }

    if (skiCelebrationActive && hasAnsweredAllFiveCorrectly()) {
      player.position.y = Math.abs(Math.sin(time * 0.008)) * 0.35;
    } else {
      player.position.y *= 0.75;
    }

    checkStampCheckpointTrigger();

    cameraTarget.lerp(new THREE.Vector3(player.position.x, 1.5, player.position.z), 0.08);

    const reachedDest = dist <= 0.2;
    updatePetFollow(reachedDest);
  } else {
    cameraTarget.lerp(new THREE.Vector3(0, 0, 0), 0.08);
  }

  fountainDrops.forEach(drop => {
    const t = ((time * 0.0015 + drop.phase) % 1);
    const r = t * 1.35;
    const y = 1.65 + (1 - (2 * t - 1) ** 2) * 1.05;
    drop.mesh.position.set(Math.cos(drop.angle) * r, y, Math.sin(drop.angle) * r);
  });

  if (waterMesh) {
    waterMesh.position.y = -0.9 + Math.sin(time * 0.002) * 0.07;
  }
}