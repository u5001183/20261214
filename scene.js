let scene3D; // 儲存 three.js 場景。
let camera3D; // 儲存透視攝影機。
let renderer3D; // 儲存 three.js 渲染器。
let sceneActors = []; // 儲存沿環狀路線移動的行人與騎士。
let viewSize = 28; // 儲存場景縮放值，數字越小視野越近。
let targetViewSize = 28; // 儲存滾輪指定的目標縮放值，viewSize 會平滑追上它。
let obstacleColliders = []; // 儲存樹木、長椅、路燈的圓形碰撞範圍（世界座標），角色會被擋住並沿邊滑過。
const platformCenters = [[-8, -5], [8, -5], [0, 9]]; // 設定三座方形平台在水面上的位置（依序首尾相連）。
const PLATFORM_HALF = 4.5; // 設定方形平台的半寬。
const DECK_TOP = 0.64; // 設定平台步道與橋面共用的地面高度，讓兩者無縫銜接。
const LANE_OFFSET = 0.5; // 設定行人道與單車道偏離中心線的距離。
let walkLoop; // 儲存步行者的環狀路線。
let cycleLoop; // 儲存騎士的環狀路線。
let walkableMeshes = []; // 儲存可以點擊行走的地面（平台步道與橋面），給滑鼠射線偵測用。
let bridgeInfos = []; // 儲存每座橋的位置與方向，給玩家尋路用。
const cameraTarget = new THREE.Vector3(0, 0.5, 0); // 設定攝影機環繞與注視的中心點。
const CAMERA_RADIUS = 40.8; // 設定攝影機與中心點的距離。
const MIN_ELEVATION = THREE.MathUtils.degToRad(15); // 設定最低俯視角 15 度。
const MAX_ELEVATION = THREE.MathUtils.degToRad(50); // 設定最高俯視角 50 度。
let cameraAzimuth = Math.atan2(19, 27); // 儲存攝影機水平環繞角度（沿用原本右上方的視角）。
let cameraElevation = THREE.MathUtils.degToRad(36); // 儲存目前的俯視角度。
let targetElevation = cameraElevation; // 儲存滑鼠指定的目標俯視角度。
function createScene3D() { // 建立整個 three.js 低多邊形場景。
  scene3D = new THREE.Scene(); // 建立新的 3D 場景容器。
  scene3D.background = new THREE.Color(0xdbe8f5); // 設定冬天的淡藍灰天空。
  scene3D.fog = new THREE.Fog(0xdbe8f5, 46, 100); // 以冬季霧氣柔化遠景。
  camera3D = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 180); // 建立透視攝影機。
  updateCameraPosition(); // 依環繞角度與俯視角度放置攝影機。
  applySceneZoom(); // 依畫面比例與 viewSize 設定初始視野。
  camera3D.updateProjectionMatrix(); // 套用攝影機的初始投影設定。
  renderer3D = new THREE.WebGLRenderer({ antialias: true, alpha: false }); // 建立平滑的 WebGL 渲染器。
  renderer3D.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); // 限制像素比例以平衡畫質與效能。
  renderer3D.setSize(window.innerWidth, window.innerHeight); // 將渲染畫面設為視窗大小。
  renderer3D.shadowMap.enabled = true; // 啟用柔和陰影。
  renderer3D.shadowMap.type = THREE.PCFSoftShadowMap; // 使用柔化後的陰影邊緣。
  renderer3D.outputColorSpace = THREE.SRGBColorSpace; // 使用正確的螢幕色彩空間。
  renderer3D.domElement.className = "three-canvas"; // 指定 3D 畫布的版面樣式類別。
  document.body.appendChild(renderer3D.domElement); // 將 3D 畫布加入網頁。
  const ambient = new THREE.HemisphereLight(0xeaf7ff, 0x7d8b72, 2.1); // 建立明亮柔和的天空環境光。
  scene3D.add(ambient); // 將天空環境光加入場景。
  const sunlight = new THREE.DirectionalLight(0xfff1d2, 3.2); // 建立帶有暖色的方向光。
  sunlight.position.set(-16, 28, 12); // 從左上方照亮平台與造景。
  sunlight.castShadow = true; // 讓方向光投射物件陰影。
  sunlight.shadow.mapSize.set(2048, 2048); // 提高陰影貼圖解析度。
  sunlight.shadow.camera.left = -34; // 設定陰影攝影機左側範圍。
  sunlight.shadow.camera.right = 34; // 設定陰影攝影機右側範圍。
  sunlight.shadow.camera.top = 34; // 設定陰影攝影機上側範圍。
  sunlight.shadow.camera.bottom = -34; // 設定陰影攝影機下側範圍。
  sunlight.shadow.bias = -0.00025; // 降低陰影表面產生的條紋瑕疵。
  scene3D.add(sunlight); // 將方向光加入場景。
  walkLoop = createLoopPath(offsetLoop(platformCenters, LANE_OFFSET)); // 步行者沿平台順序繞行，走在路線的一側。
  cycleLoop = createLoopPath(offsetLoop(platformCenters.slice().reverse(), LANE_OFFSET)); // 騎士反方向繞行，走在路線的另一側。
  createWater(); // 建立淡藍色水面。
  createBridges(); // 建立首尾相連的三座黃色欄杆橋。
  platformCenters.forEach((center, index) => createPlatform(center, index)); // 建立三座平台及其造景。
  createSceneActors(); // 建立在三座平台間繞行的路人。
  createSnowfall(); // 建立飄落的雪花，營造耶誕城市氣氛。
} // 結束場景建立程序。
function makeMaterial(color, roughness = 0.82) { // 建立符合低多邊形風格的霧面材質。
  return new THREE.MeshStandardMaterial({ color: color, roughness: roughness, metalness: 0.02 }); // 回傳標準霧面材質。
} // 結束材質建立程序。
function addBox(parent, size, position, color, options = {}) { // 建立方塊並加入指定群組。
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(size[0], size[1], size[2]), makeMaterial(color)); // 建立方塊網格。
  mesh.position.set(position[0], position[1], position[2]); // 設定方塊位置。
  mesh.castShadow = options.castShadow !== false; // 預設讓方塊投射陰影。
  mesh.receiveShadow = options.receiveShadow !== false; // 預設讓方塊接收陰影。
  parent.add(mesh); // 將方塊加入父群組。
  return mesh; // 回傳方塊以便調整方向或其他屬性。
} // 結束方塊建立程序。
function addCylinderBetween(parent, start, end, radius, color, segments = 8) { // 在兩點之間建立圓柱。
  const from = new THREE.Vector3(start[0], start[1], start[2]); // 建立圓柱起點向量。
  const to = new THREE.Vector3(end[0], end[1], end[2]); // 建立圓柱終點向量。
  const direction = new THREE.Vector3().subVectors(to, from); // 計算圓柱的方向與長度。
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, direction.length(), segments), makeMaterial(color)); // 建立低多邊形圓柱。
  mesh.position.copy(from).add(to).multiplyScalar(0.5); // 將圓柱放在兩端點的中間。
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize()); // 將圓柱旋轉至兩端點方向。
  mesh.castShadow = true; // 讓圓柱投射陰影。
  mesh.receiveShadow = true; // 讓圓柱接收陰影。
  parent.add(mesh); // 將圓柱加入父群組。
  return mesh; // 回傳圓柱網格。
} // 結束兩點圓柱建立程序。
function createWater() { // 建立場景底部的淡藍色水面。
  const water = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), makeMaterial(0x91d9e8, 0.34)); // 建立大面積水面。
  water.rotation.x = -Math.PI / 2; // 將平面轉為水平。
  water.position.y = -0.34; // 將水面放在平台下方。
  water.receiveShadow = true; // 讓水面承接平台與橋的陰影。
  scene3D.add(water); // 將水面加入場景。
  const waterLine = new THREE.GridHelper(180, 90, 0x9fe0e8, 0x9fe0e8); // 建立極淡的水面波紋格線。
  waterLine.position.y = -0.325; // 將波紋格線貼近水面。
  waterLine.material.transparent = true; // 讓格線保持半透明效果。
  waterLine.material.opacity = 0.16; // 降低格線對水面的干擾。
  scene3D.add(waterLine); // 將水面波紋加入場景。
} // 結束水面建立程序。
function createPlatform(center, index) { // 建立一座方形浮台及其公園設施。
  const group = new THREE.Group(); // 建立平台專屬群組。
  group.position.set(center[0], 0, center[1]); // 將平台群組移至指定水面位置。
  scene3D.add(group); // 將平台群組加入場景。
  const base = addBox(group, [9, 0.9, 9], [0, 0.12, 0], 0xe9dfbd); // 建立厚實的淺沙色方形平台。
  base.receiveShadow = true; // 讓平台表面接收物件陰影。
  addBox(group, [9.05, 0.12, 9.05], [0, -0.39, 0], 0x637b80); // 製作平台底部深色浮體。
  createHazardStripes(group); // 在平台四周側面貼上黃黑斜條紋。
  const walkway = addBox(group, [8.72, 0.06, 8.72], [0, DECK_TOP - 0.03, 0], 0xd8d0b1, { castShadow: false }); // 加上平台頂部的淺色步道，頂面高度與橋面相同。
  walkableMeshes.push(walkway); // 把步道登記為可以點擊行走的地面。
  createSnowPatches(group, index); // 在步道上鋪幾片白色積雪。
  createParkFurniture(group, index); // 在不擋路的位置安置樹木、耶誕樹、長椅與路燈。
} // 結束方形平台建立程序。
function createHazardStripes(group) { // 在平台側面排列交錯的黃黑斜條紋。
  const stripeColors = [0xf5c842, 0x26343a]; // 設定警示條紋的黃色與深黑色。
  for (let side = 0; side < 4; side += 1) { // 依序處理平台的四個側面。
    for (let index = 0; index < 24; index += 1) { // 在每個側面放置二十四條斜紋。
      const offset = -4.25 + index * 0.37; // 計算每條斜紋沿邊的位置。
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.84, 0.055), makeMaterial(stripeColors[index % 2])); // 建立一條立體警示斜紋。
      if (side === 0) { stripe.position.set(offset, 0.12, 4.54); stripe.rotation.z = 0.48; } // 設定前側斜紋位置與傾斜角度。
      if (side === 1) { stripe.position.set(offset, 0.12, -4.54); stripe.rotation.z = -0.48; } // 設定後側斜紋位置與傾斜角度。
      if (side === 2) { stripe.position.set(4.54, 0.12, offset); stripe.rotation.z = -0.48; stripe.rotation.y = Math.PI / 2; } // 設定右側斜紋位置與方向。
      if (side === 3) { stripe.position.set(-4.54, 0.12, offset); stripe.rotation.z = 0.48; stripe.rotation.y = Math.PI / 2; } // 設定左側斜紋位置與方向。
      stripe.castShadow = false; // 避免細小警示條紋產生過多陰影。
      group.add(stripe); // 將斜紋加入平台群組。
    } // 結束單側斜紋排列。
  } // 結束四側斜紋排列。
} // 結束警示條紋建立程序。
function createBridges() { // 依平台順序首尾相連架橋，形成一個環。
  platformCenters.forEach((center, index) => { // 逐一處理每座平台。
    const next = platformCenters[(index + 1) % platformCenters.length]; // 取得下一座平台（最後一座接回第一座）。
    createBridge(center, next, index, (index + 1) % platformCenters.length); // 建立連接兩座平台的橋。
  }); // 結束環狀架橋。
} // 結束橋梁建立程序。
function edgeDistance(localX, localZ, dirX, dirZ) { // 計算從平台內某點沿方向走到平台邊緣的距離。
  const tx = dirX === 0 ? Infinity : ((dirX > 0 ? PLATFORM_HALF : -PLATFORM_HALF) - localX) / dirX; // 計算碰到左右邊緣所需距離。
  const tz = dirZ === 0 ? Infinity : ((dirZ > 0 ? PLATFORM_HALF : -PLATFORM_HALF) - localZ) / dirZ; // 計算碰到前後邊緣所需距離。
  return Math.min(tx, tz); // 先碰到的邊緣就是出口。
} // 結束邊緣距離計算程序。
function createBridge(startCenter, endCenter, startIndex, endIndex) { // 依據兩座平台中心建立一座剛好接上平台邊緣的橋。
  const dx = endCenter[0] - startCenter[0]; // 計算橋梁的水平向量。
  const dz = endCenter[1] - startCenter[1]; // 計算橋梁的深度向量。
  const fullLength = Math.hypot(dx, dz); // 計算平台中心之間的距離。
  const ux = dx / fullLength; // 計算橋梁方向的單位向量 x 分量。
  const uz = dz / fullLength; // 計算橋梁方向的單位向量 z 分量。
  const nx = -uz; // 計算橋梁側向（橋寬方向）的 x 分量。
  const nz = ux; // 計算橋梁側向（橋寬方向）的 z 分量。
  const bridge = new THREE.Group(); // 建立橋梁群組。
  bridge.position.set((startCenter[0] + endCenter[0]) / 2, 0, (startCenter[1] + endCenter[1]) / 2); // 將橋梁放在兩平台之間。
  bridge.rotation.y = -Math.atan2(dz, dx); // 讓橋梁的 x 軸沿著平台連線方向。
  scene3D.add(bridge); // 將橋梁群組加入場景。
  const spanAt = (side) => { // 計算橋寬某一側在兩座平台邊緣之間的起訖位置。
    const startX = edgeDistance(nx * side, nz * side, ux, uz) - fullLength / 2; // 從起點平台內沿橋方向走到邊緣。
    const endX = fullLength / 2 - edgeDistance(nx * side, nz * side, -ux, -uz); // 從終點平台內反向走到邊緣。
    return [startX, endX]; // 回傳該側橋身的起訖座標。
  }; // 結束起訖位置計算。
  const center = spanAt(0); // 取得橋中心線在兩邊緣之間的範圍。
  const deckStart = center[0] - 1; // 橋面多伸入起點平台一公尺，藏在步道下方避免斜接處出現縫隙。
  const deckEnd = center[1] + 1; // 橋面多伸入終點平台一公尺。
  const deck = addBox(bridge, [deckEnd - deckStart, 0.34, 2.25], [(deckStart + deckEnd) / 2, DECK_TOP - 0.01 - 0.17, 0], 0xd6b77c); // 建立淡木色橋面，頂面與平台步道同高。
  deck.receiveShadow = true; // 讓橋面接收行人與欄杆的陰影。
  walkableMeshes.push(deck); // 把橋面登記為可以點擊行走的地面。
  const midX = (startCenter[0] + endCenter[0]) / 2; // 取得橋中心的 x 座標。
  const midZ = (startCenter[1] + endCenter[1]) / 2; // 取得橋中心的 z 座標。
  bridgeInfos.push({ // 記錄這座橋的資料，給玩家尋路使用。
    platforms: [startIndex, endIndex], // 這座橋連接的兩座平台編號。
    mid: [midX, midZ], // 橋的中心點。
    dir: [ux, uz], // 橋的方向（單位向量）。
    side: [nx, nz], // 橋的側向（單位向量）。
    span: center, // 橋中心線在兩座平台邊緣之間的範圍。
    ends: [[midX + ux * center[0], midZ + uz * center[0]], [midX + ux * center[1], midZ + uz * center[1]]] // 橋兩端接上平台邊緣的點。
  }); // 結束橋資料記錄。
  addBox(bridge, [center[1] - center[0], 0.08, 0.12], [(center[0] + center[1]) / 2, DECK_TOP - 0.39, 0.72], 0x9b865e); // 加上橋面右側的深色側樑。
  addBox(bridge, [center[1] - center[0], 0.08, 0.12], [(center[0] + center[1]) / 2, DECK_TOP - 0.39, -0.72], 0x9b865e); // 加上橋面左側的深色側樑。
  [1.02, -1.02].forEach((side) => { // 在橋的左右兩側各建立一排欄杆。
    const span = spanAt(side); // 取得這一側欄杆剛好落在兩座平台邊緣之間的範圍。
    const railLength = span[1] - span[0]; // 計算這一側欄杆長度。
    const railCenter = (span[0] + span[1]) / 2; // 計算這一側欄杆的中心位置。
    addBox(bridge, [railLength, 0.11, 0.18], [railCenter, DECK_TOP + 0.74, side], 0xe5bd43); // 加上黃色扶手橫桿。
    addBox(bridge, [railLength, 0.07, 0.1], [railCenter, DECK_TOP + 0.36, side], 0xe5bd43); // 加上黃色中段橫桿。
    const postCount = Math.max(3, Math.floor(railLength / 1.65)); // 依欄杆長度決定立柱數量。
    for (let index = 0; index <= postCount; index += 1) { // 沿欄杆均勻排列立柱。
      const x = span[0] + (railLength * index) / postCount; // 計算立柱沿橋面的位置。
      addBox(bridge, [0.12, 0.78, 0.12], [x, DECK_TOP + 0.39, side], 0xf0c94e); // 建立黃色欄杆立柱。
    } // 結束立柱排列。
    const bulbCount = Math.floor(railLength / 0.45); // 依扶手長度決定耶誕燈串的燈泡數量。
    for (let index = 0; index <= bulbCount; index += 1) { // 沿扶手掛上一顆顆彩色燈泡。
      const bulb = new THREE.Mesh(LIGHT_BULB_GEOMETRY, LIGHT_BULB_MATERIALS[index % LIGHT_BULB_MATERIALS.length]); // 輪流使用紅、綠、金、藍四種燈泡。
      bulb.position.set(span[0] + (railLength * index) / bulbCount, DECK_TOP + 0.64 - Math.abs(Math.sin(index * 1.3)) * 0.04, side); // 掛在扶手下方，高低略有起伏。
      bridge.add(bulb); // 將燈泡加入橋梁群組。
    } // 結束燈串建立。
  }); // 結束兩側欄杆建立。
} // 結束單座橋梁建立程序。
function createParkFurniture(group, platformIndex) { // 在平台上避開人行路線安排公園造景。
  const center = platformCenters[platformIndex]; // 取得平台中心的世界座標。
  const placed = []; // 記錄已放置的設施，避免彼此重疊。
  const xmasSpots = [[-2.2, 2.2], [2.2, -2.2], [2.2, 2.2], [-2.2, -2.2], [-3.4, 1.6], [3.4, -1.6], [1.6, 3.4], [-1.6, -3.4]]; // 列出耶誕樹的候選位置（步道旁）。
  let xmasCount = 0; // 計算這座平台已放的耶誕樹數量（先放耶誕樹，確保它們有位置）。
  xmasSpots.forEach((spot) => { // 逐一檢查候選位置。
    if (xmasCount >= 2 || !isSpotClear(center, [spot], 0.8, placed)) { return; } // 已放滿或擋到路線就略過。
    createChristmasTree(group, spot[0], spot[1], platformIndex + xmasCount); // 建立耶誕樹。
    placed.push({ x: spot[0], z: spot[1], radius: 1.1 }); // 記錄耶誕樹占用的範圍。
    obstacleColliders.push({ x: center[0] + spot[0], z: center[1] + spot[1], r: 0.8 }); // 登記耶誕樹的碰撞範圍（含底下的禮物）。
    xmasCount += 1; // 增加已放耶誕樹數量。
  }); // 結束耶誕樹配置。
  const treeSpots = [[-3.3, -3.3], [3.3, -3.3], [-3.3, 3.3], [3.3, 3.3], [-3.5, 0], [3.5, 0], [0, -3.5], [0, 3.5], [-1.4, -3.5], [1.4, 3.5]]; // 列出可以種樹的候選位置。
  let treeCount = 0; // 計算這座平台已種下的樹木數量。
  treeSpots.forEach((spot) => { // 逐一檢查候選位置。
    if (treeCount >= 3 || !isSpotClear(center, [spot], 0.75, placed)) { return; } // 已種滿（每座 3 棵，留空間給耶誕樹）或擋到路線就略過。
    createLowPolyTree(group, spot[0], spot[1], (platformIndex + treeCount) % 4); // 建立低多邊形樹。
    placed.push({ x: spot[0], z: spot[1], radius: 1.1 }); // 記錄樹木占用的範圍。
    obstacleColliders.push({ x: center[0] + spot[0], z: center[1] + spot[1], r: 0.45 }); // 登記樹幹的碰撞範圍。
    treeCount += 1; // 增加已種樹數量。
  }); // 結束植樹程序。
  const benchSpots = [[0, -3.0, 0], [0, 3.0, Math.PI], [-3.0, 0, Math.PI / 2], [3.0, 0, -Math.PI / 2], [-1.6, -3.0, 0], [1.6, 3.0, Math.PI]]; // 列出長椅候選位置與朝向（面向平台中央）。
  let benchCount = 0; // 計算已放置的長椅數量。
  benchSpots.forEach((spot) => { // 逐一檢查長椅候選位置。
    const ax = Math.cos(spot[2]) * 0.83; // 計算長椅左右兩端的 x 偏移。
    const az = -Math.sin(spot[2]) * 0.83; // 計算長椅左右兩端的 z 偏移。
    const ends = [[spot[0], spot[1]], [spot[0] + ax, spot[1] + az], [spot[0] - ax, spot[1] - az]]; // 檢查長椅中央與兩端。
    if (benchCount >= 2 || !isSpotClear(center, ends, 0.45, placed)) { return; } // 已放滿或擋路就略過。
    createBench(group, spot[0], spot[1], spot[2]); // 建立長椅。
    ends.forEach((end) => placed.push({ x: end[0], z: end[1], radius: 0.5 })); // 記錄長椅占用的範圍。
    [-0.55, 0, 0.55].forEach((k) => obstacleColliders.push({ x: center[0] + spot[0] + ax / 0.83 * k, z: center[1] + spot[1] + az / 0.83 * k, r: 0.36 })); // 用三個圓登記長椅的碰撞範圍。
    benchCount += 1; // 增加已放長椅數量。
  }); // 結束長椅配置。
  const lightSpots = [[-1.9, -1.9], [1.9, -1.9], [-1.9, 1.9], [1.9, 1.9], [-2.2, 0], [2.2, 0], [0, -2.2], [0, 2.2]]; // 列出路燈候選位置。
  let lightCount = 0; // 計算已安裝的路燈數量。
  lightSpots.forEach((spot) => { // 逐一檢查路燈候選位置。
    if (lightCount >= 2 || !isSpotClear(center, [spot], 0.35, placed)) { return; } // 已裝滿或擋路就略過。
    createStreetLight(group, spot[0], spot[1]); // 建立路燈。
    placed.push({ x: spot[0], z: spot[1], radius: 0.6 }); // 記錄路燈占用的範圍。
    obstacleColliders.push({ x: center[0] + spot[0], z: center[1] + spot[1], r: 0.18 }); // 登記燈柱的碰撞範圍。
    lightCount += 1; // 增加已裝路燈數量。
  }); // 結束路燈配置。
} // 結束平台設施配置程序。
function isSpotClear(center, points, radius, placed) { // 檢查設施位置是否避開路線、橋頭與其他設施。
  const laneSegments = walkLoop.segments.concat(cycleLoop.segments); // 取得行人道與單車道的所有線段。
  return points.every((point) => { // 每個檢查點都必須通過。
    const wx = center[0] + point[0]; // 換算檢查點的世界 x 座標。
    const wz = center[1] + point[1]; // 換算檢查點的世界 z 座標。
    const awayFromLanes = laneSegments.every((seg) => distanceToSegment(wx, wz, seg) >= radius + 0.55); // 與路線保持人物身寬加上設施半徑的距離。
    const awayFromBridges = platformCenters.every((from, index) => { // 與每座橋的中心線保持距離，避免擋住橋頭。
      const to = platformCenters[(index + 1) % platformCenters.length]; // 取得這座橋的另一端。
      return distanceToSegment(wx, wz, { start: from, end: to }) >= radius + 1.25; // 留出橋寬一半加上設施半徑。
    }); // 結束橋頭檢查。
    const awayFromOthers = placed.every((item) => Math.hypot(point[0] - item.x, point[1] - item.z) >= radius + item.radius); // 與已放置的設施保持距離。
    return awayFromLanes && awayFromBridges && awayFromOthers; // 三項都通過才算空位。
  }); // 結束檢查點檢查。
} // 結束空位檢查程序。
function distanceToSegment(x, z, seg) { // 計算一點到線段的最短距離。
  const sx = seg.end[0] - seg.start[0]; // 計算線段 x 方向長度。
  const sz = seg.end[1] - seg.start[1]; // 計算線段 z 方向長度。
  const t = THREE.MathUtils.clamp(((x - seg.start[0]) * sx + (z - seg.start[1]) * sz) / (sx * sx + sz * sz), 0, 1); // 找出線段上最接近該點的位置。
  return Math.hypot(x - (seg.start[0] + sx * t), z - (seg.start[1] + sz * t)); // 回傳兩點距離。
} // 結束點線距離計算程序。
function createLowPolyTree(parent, x, z, colorVariant) { // 以圓柱樹幹與五顆多面球組成低多邊形樹。
  const tree = new THREE.Group(); // 建立樹木專屬群組。
  tree.position.set(x, DECK_TOP + 0.02, z); // 將樹木放置於平台表面。
  parent.add(tree); // 將樹木加入平台群組。
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.4, 2.45, 6), makeMaterial(0x8d5b3e)); // 建立六邊形樹幹。
  trunk.position.y = 1.42; // 將樹幹立於平台上。
  trunk.castShadow = true; // 讓樹幹投射陰影。
  tree.add(trunk); // 將樹幹加入樹木群組。
  const palettes = [[0x4c9c64, 0x67b96c, 0x3e8455, 0x7bc46b, 0x58a852], [0x8754aa, 0xb569bc, 0x7742a0, 0xd18acb, 0x9a62bd], [0xe47c9a, 0xf1a0a9, 0xd96886, 0xf2b2bd, 0xe98eaf], [0xe5b83f, 0xf1d05c, 0xd69b32, 0xf4dc78, 0xe8c34d]]; // 設定綠、紫、粉與黃四色樹冠。
  const crownColors = palettes[colorVariant]; // 依樹木種類選取樹冠色盤。
  const crownLayout = [[0, 2.62, 0, 0.88], [-0.53, 3.05, 0.08, 0.7], [0.52, 3.18, -0.1, 0.68], [-0.18, 3.76, -0.18, 0.62], [0.26, 4.2, 0.14, 0.52]]; // 設定五顆大小不同的樹冠位置與半徑。
  crownLayout.forEach((part, index) => { // 逐一建立樹冠多面球體。
    const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(part[3], 1), makeMaterial(index >= 3 ? 0xf4f8fb : crownColors[index])); // 建立低面數二十面體樹冠，最上面兩顆是白色積雪。
    crown.position.set(part[0], part[1], part[2]); // 設定樹冠在樹幹周圍的位置。
    crown.rotation.set(index * 0.21, index * 0.47, index * 0.16); // 稍微轉動各顆樹冠以增加自然感。
    crown.castShadow = true; // 讓樹冠投射柔和陰影。
    tree.add(crown); // 將樹冠加入樹木群組。
  }); // 結束五顆樹冠建立程序。
} // 結束低多邊形樹木建立程序。
function createBench(parent, x, z, rotation) { // 使用方塊拼成公園長椅。
  const bench = new THREE.Group(); // 建立長椅群組。
  bench.position.set(x, DECK_TOP + 0.03, z); // 將長椅放在平台表面。
  bench.rotation.y = rotation; // 設定長椅朝向。
  parent.add(bench); // 將長椅加入平台群組。
  addBox(bench, [1.65, 0.18, 0.58], [0, 0.63, 0], 0xc98e52); // 建立木製座椅。
  addBox(bench, [1.65, 0.66, 0.16], [0, 1.02, -0.22], 0xb77945); // 建立木製椅背。
  addBox(bench, [0.13, 0.62, 0.13], [-0.58, 0.31, 0], 0x59666a); // 建立左側椅腳。
  addBox(bench, [0.13, 0.62, 0.13], [0.58, 0.31, 0], 0x59666a); // 建立右側椅腳。
} // 結束長椅建立程序。
function createStreetLight(parent, x, z) { // 以圓柱與方塊組成簡潔路燈。
  const lamp = new THREE.Group(); // 建立路燈群組。
  lamp.position.set(x, DECK_TOP + 0.03, z); // 將路燈放在平台上。
  lamp.rotation.y = Math.atan2(-z, x); // 讓燈罩朝平台外側伸出，不伸進步道上方。
  parent.add(lamp); // 將路燈加入平台群組。
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.12, 2.55, 7), makeMaterial(0x58666b)); // 建立低多邊形路燈柱。
  pole.position.y = 1.28; // 將燈柱立於平台表面。
  pole.castShadow = true; // 讓燈柱投射陰影。
  lamp.add(pole); // 將燈柱加入路燈群組。
  addBox(lamp, [0.72, 0.17, 0.36], [0.25, 2.58, 0], 0x59666b); // 建立向外延伸的燈罩。
  const bulb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.2, 0), new THREE.MeshStandardMaterial({ color: 0xffe6a3, emissive: 0xffc957, emissiveIntensity: 0.45, roughness: 0.4 })); // 建立暖黃色多面燈泡。
  bulb.position.set(0.45, 2.43, 0); // 將燈泡放在燈罩下方。
  lamp.add(bulb); // 將燈泡加入路燈群組。
} // 結束路燈建立程序。
function segmentNormal(start, end) { // 計算線段的側向單位法向量。
  const length = Math.hypot(end[0] - start[0], end[1] - start[1]); // 計算線段長度。
  return [-(end[1] - start[1]) / length, (end[0] - start[0]) / length]; // 回傳與行進方向垂直的向量。
} // 結束法向量計算程序。
function offsetLoop(points, offset) { // 把環狀路線整體往一側平移，產生不互撞的車道。
  return points.map((point, index) => { // 逐一計算新的轉角點。
    const prev = points[(index + points.length - 1) % points.length]; // 取得前一個轉角點。
    const next = points[(index + 1) % points.length]; // 取得下一個轉角點。
    const n1 = segmentNormal(prev, point); // 取得進入這個轉角時的側向量。
    const n2 = segmentNormal(point, next); // 取得離開這個轉角時的側向量。
    const scale = offset / (1 + n1[0] * n2[0] + n1[1] * n2[1]); // 計算轉角處需要的平移量，讓兩段車道剛好接上。
    return [point[0] + (n1[0] + n2[0]) * scale, point[1] + (n1[1] + n2[1]) * scale]; // 回傳平移後的轉角點。
  }); // 結束轉角點計算。
} // 結束車道平移程序。
function createLoopPath(points) { // 把轉角點組成首尾相連的環狀路線。
  const segments = points.map((start, index) => { // 逐段建立路線。
    const end = points[(index + 1) % points.length]; // 最後一點接回第一點。
    return { start: start, end: end, length: Math.hypot(end[0] - start[0], end[1] - start[1]) }; // 記錄線段起訖與長度。
  }); // 結束線段建立。
  const total = segments.reduce((sum, seg) => sum + seg.length, 0); // 計算整圈路線長度。
  return { segments: segments, total: total }; // 回傳環狀路線資料。
} // 結束環狀路線建立程序。
function sampleLoop(loop, distance) { // 依已走距離取得環狀路線上的位置與方向。
  let remaining = ((distance % loop.total) + loop.total) % loop.total; // 把距離換算成一圈內的位置。
  for (const seg of loop.segments) { // 逐段尋找目前所在線段。
    if (remaining <= seg.length) { // 找到所在線段。
      const t = remaining / seg.length; // 計算在線段中的比例。
      return { x: seg.start[0] + (seg.end[0] - seg.start[0]) * t, z: seg.start[1] + (seg.end[1] - seg.start[1]) * t, directionX: seg.end[0] - seg.start[0], directionZ: seg.end[1] - seg.start[1] }; // 回傳座標與行進方向。
    } // 結束線段判斷。
    remaining -= seg.length; // 扣掉這段長度繼續往下找。
  } // 結束線段搜尋。
  const last = loop.segments[loop.segments.length - 1]; // 浮點誤差時退回最後一段終點。
  return { x: last.end[0], z: last.end[1], directionX: last.end[0] - last.start[0], directionZ: last.end[1] - last.start[1] }; // 回傳最後位置。
} // 結束環狀路線取樣程序。
const LIGHT_BULB_GEOMETRY = new THREE.SphereGeometry(0.06, 8, 6); // 耶誕燈串燈泡的共用形狀（共用可以節省記憶體）。
const LIGHT_BULB_MATERIALS = [0xff4d4d, 0x3fd16b, 0xffd23f, 0x4da6ff].map((color) => new THREE.MeshStandardMaterial({ color: color, emissive: color, emissiveIntensity: 0.9, roughness: 0.3 })); // 紅、綠、金、藍四種會發光的燈泡材質。
let snowflakes = null; // 儲存雪花粒子。
function createSnowfall() { // 建立在場景上方飄落的雪花。
  const count = 700; // 設定雪花數量。
  const positions = new Float32Array(count * 3); // 每片雪花有 x、y、z 三個座標。
  for (let i = 0; i < count; i += 1) { // 隨機放置每片雪花。
    positions[i * 3] = Math.random() * 50 - 25; // 隨機 x 位置。
    positions[i * 3 + 1] = Math.random() * 22; // 隨機高度。
    positions[i * 3 + 2] = Math.random() * 48 - 22; // 隨機 z 位置。
  } // 結束雪花放置。
  const geometry = new THREE.BufferGeometry(); // 建立粒子幾何。
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3)); // 設定雪花座標。
  snowflakes = new THREE.Points(geometry, new THREE.PointsMaterial({ color: 0xffffff, size: 0.14, transparent: true, opacity: 0.9, depthWrite: false })); // 建立白色雪花粒子。
  scene3D.add(snowflakes); // 將雪花加入場景。
} // 結束雪花建立程序。
function updateSnowfall(step) { // 讓雪花緩緩飄落並左右搖擺。
  if (!snowflakes) { return; } // 還沒建立雪花就略過。
  const positions = snowflakes.geometry.attributes.position; // 取得雪花座標陣列。
  const time = performance.now() / 1000; // 取得目前秒數，用來計算搖擺。
  for (let i = 0; i < positions.count; i += 1) { // 逐片更新雪花。
    let y = positions.getY(i) - step * (0.9 + (i % 7) * 0.12); // 每片雪花下落速度略有不同。
    if (y < -0.3) { y += 22; } // 落到水面就回到天空重新飄落。
    positions.setY(i, y); // 更新高度。
    positions.setX(i, positions.getX(i) + Math.sin(time + i) * step * 0.25); // 左右輕輕飄動。
  } // 結束雪花更新。
  positions.needsUpdate = true; // 通知 three.js 座標已改變。
} // 結束雪花更新程序。
function createSnowPatches(group, platformIndex) { // 在平台步道上鋪幾片白色積雪。
  const spots = [[-3.6, -1.2, 0.7], [3.7, 1.8, 0.55], [-1.4, 3.8, 0.5], [2.4, -3.7, 0.65], [0.8, 1.2, 0.35], [-2.6, -3.5, 0.4]]; // 積雪位置與大小。
  spots.forEach((spot, index) => { // 逐片建立積雪。
    const patch = new THREE.Mesh(new THREE.CircleGeometry(spot[2], 10), makeMaterial(0xf6f9fc, 0.9)); // 建立低多邊形的白色圓片。
    patch.rotation.x = -Math.PI / 2; // 讓積雪平躺。
    patch.rotation.z = platformIndex + index; // 每片轉不同角度，看起來比較自然。
    patch.scale.set(1.3, 1, 1); // 拉成橢圓形。
    patch.position.set(spot[0], DECK_TOP + 0.004, spot[1]); // 貼在步道上方。
    patch.receiveShadow = true; // 讓積雪接收陰影。
    group.add(patch); // 將積雪加入平台群組。
  }); // 結束積雪建立。
} // 結束積雪建立程序。
function createChristmasTree(parent, x, z, variant) { // 用三層圓錐、星星、彩球與禮物盒組成耶誕樹。
  const tree = new THREE.Group(); // 建立耶誕樹群組。
  tree.position.set(x, DECK_TOP, z); // 放在步道上。
  parent.add(tree); // 將耶誕樹加入平台群組。
  addBox(tree, [0.24, 0.5, 0.24], [0, 0.25, 0], 0x7a4a2c); // 建立樹幹。
  const layers = [[0.85, 0.95, 0.75], [0.68, 0.85, 1.35], [0.48, 0.75, 1.9]]; // 三層樹冠的半徑、高度與位置。
  layers.forEach((layer, index) => { // 由下往上建立三層樹冠。
    const cone = new THREE.Mesh(new THREE.ConeGeometry(layer[0], layer[1], 8), makeMaterial(index % 2 === 0 ? 0x2f7d4f : 0x3a9a5c)); // 建立深淺交錯的綠色圓錐。
    cone.position.y = layer[2]; // 設定這一層的高度。
    cone.castShadow = true; // 讓樹冠投射陰影。
    tree.add(cone); // 將樹冠加入耶誕樹。
    const ornamentCount = 6 - index; // 越往上彩球越少。
    for (let k = 0; k < ornamentCount; k += 1) { // 在這一層邊緣掛上彩球。
      const angle = (k / ornamentCount) * Math.PI * 2 + index * 0.6 + variant; // 計算彩球的角度。
      const radius = layer[0] * 0.78; // 彩球掛在圓錐下緣附近。
      const ball = new THREE.Mesh(LIGHT_BULB_GEOMETRY, LIGHT_BULB_MATERIALS[(k + index + variant) % LIGHT_BULB_MATERIALS.length]); // 使用會發光的彩色材質。
      ball.scale.setScalar(1.3); // 彩球比燈泡大一點。
      ball.position.set(Math.cos(angle) * radius, layer[2] - layer[1] * 0.3, Math.sin(angle) * radius); // 放在圓錐表面。
      tree.add(ball); // 將彩球加入耶誕樹。
    } // 結束彩球建立。
  }); // 結束樹冠建立。
  const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.17, 0), new THREE.MeshStandardMaterial({ color: 0xffd23f, emissive: 0xffc21a, emissiveIntensity: 0.8, roughness: 0.3 })); // 建立樹頂的金色星星。
  star.position.y = 2.38; // 放在樹頂。
  star.scale.set(1, 1.3, 0.55); // 壓扁成星星的樣子。
  tree.add(star); // 將星星加入耶誕樹。
  const gifts = [[0.55, 0.35, 0xd62f2f, 0xf2c230], [-0.5, 0.45, 0x4da6ff, 0xf7f7f7], [0.1, -0.6, 0x3fd16b, 0xd62f2f]]; // 禮物盒的位置、盒子顏色與緞帶顏色。
  gifts.forEach((gift, index) => { // 在樹下擺放禮物盒。
    const size = 0.26 + index * 0.04; // 每個禮物盒大小略不同。
    addBox(tree, [size, size, size], [gift[0], size / 2, gift[1]], gift[2]); // 建立禮物盒。
    addBox(tree, [size + 0.02, size + 0.02, 0.05], [gift[0], size / 2, gift[1]], gift[3], { castShadow: false }); // 建立直向緞帶。
    addBox(tree, [0.05, size + 0.02, size + 0.02], [gift[0], size / 2, gift[1]], gift[3], { castShadow: false }); // 建立橫向緞帶。
  }); // 結束禮物盒建立。
} // 結束耶誕樹建立程序。
function createSceneActors() { // 建立在三座平台間繞行的路人，每個人都可以設定外觀。
  addActor(false, 0, 1.25, { shirtColor: 0x4c88b9, hairColor: 0x3b2a20, hat: true, hatColor: 0xe0534a, pet: true, petColor: 0xc8925a }); // 第一位步行者：藍上衣、戴紅帽、帶小狗。
  addActor(false, 1 / 3, 1.25, { shirtColor: 0xe2739a, hairColor: 0xd9a441, backpack: true, backpackColor: 0x5aa0d8 }); // 第二位步行者：粉上衣、金髮、背藍背包。
  addActor(false, 2 / 3, 1.25, { shirtColor: 0x6cb86a, hairColor: 0x1f1f24, hat: true, hatColor: 0x2f5d8a, backpack: true, pet: true, petColor: 0xf2efe8 }); // 第三位步行者：綠上衣、戴藍帽、背包、帶白色小狗。
  addActor(true, 0.15, 3.2, { shirtColor: 0xef8f4b, hairColor: 0x5a3a24, hat: true, hatColor: 0xf5c842 }); // 第一位騎士：橘上衣、戴黃帽。
  addActor(true, 0.65, 3.2, { shirtColor: 0x8a6cc9, hairColor: 0x2b2b2b, backpack: true, backpackColor: 0xe5bd43 }); // 第二位騎士：紫上衣、背黃背包。
  addActor(false, 1 / 6, 1.25, { santa: true }); // 耶誕老人裝扮的路人（步行）。
  addActor(false, 5 / 6, 1.25, { santa: true, pet: true, petColor: 0x9a6b44 }); // 帶著小狗散步的耶誕老人。
  addActor(true, 0.4, 3.2, { santa: true }); // 騎腳踏車的耶誕老人。
} // 結束路人建立程序。
function addActor(cycling, phase, speed, look) { // 建立一位行人或腳踏車騎士（look 為外觀設定）。
  const group = new THREE.Group(); // 建立路人最外層群組。
  scene3D.add(group); // 將路人加入場景。
  let person; // 儲存人物模型與關節。
  if (cycling) { // 騎士：先建腳踏車，再讓人物坐上去。
    createBicycle(group); // 建立腳踏車。
    person = createCharacter(group, look); // 建立人物。
    person.group.position.set(-0.3, 0.95 - HIP_HEIGHT, 0); // 讓人物的髖部剛好坐在座墊上。
    setRidingPose(person.joints); // 擺出前傾握把手的姿勢。
  } else { // 步行者：直接建立人物。
    person = createCharacter(group, look); // 建立人物。
  } // 結束人物建立。
  const loop = cycling ? cycleLoop : walkLoop; // 騎士與步行者使用各自的車道。
  const actor = { group: group, loop: loop, cycling: cycling, speed: speed, distance: phase * loop.total, heading: null, baseY: cycling ? DECK_TOP + 0.03 : DECK_TOP, wheels: group.userData.wheels || [], joints: person.joints, pet: null }; // 保存路線與動畫資訊。
  if (person.look.pet) { // 設定要帶寵物時，建立一隻跟在後面的小狗。
    const petGroup = createPet(person.look.petColor); // 建立小狗模型。
    scene3D.add(petGroup); // 將小狗加入場景。
    actor.pet = { group: petGroup, behind: cycling ? 1.7 : 1.1, heading: null }; // 記錄小狗與主人的距離。
  } // 結束寵物建立。
  sceneActors.push(actor); // 加入路人清單。
} // 結束路人建立程序。
function createBicycle(parent) { // 以圓環與圓柱建立腳踏車（車頭朝 +x）。
  const wheelMaterial = makeMaterial(0x34454c, 0.58); // 設定輪胎的深灰色材質。
  const wheels = []; // 儲存可旋轉的腳踏車輪子。
  [-0.66, 0.66].forEach((x) => { // 在車架前後位置建立兩個輪子。
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.39, 0.055, 6, 12), wheelMaterial); // 建立低多邊形環狀輪胎。
    wheel.position.set(x, 0.42, 0); // 將輪胎放在車架下方。
    wheel.castShadow = true; // 讓輪胎投射陰影。
    parent.add(wheel); // 將輪胎加入群組。
    wheels.push(wheel); // 記錄輪子以供動畫更新。
  }); // 結束輪胎建立程序。
  addCylinderBetween(parent, [-0.66, 0.42, 0], [-0.18, 0.42, 0], 0.035, 0xd95654, 6); // 建立後下叉。
  addCylinderBetween(parent, [-0.18, 0.42, 0], [-0.3, 0.86, 0], 0.035, 0xd95654, 6); // 建立座管。
  addCylinderBetween(parent, [-0.3, 0.86, 0], [-0.66, 0.42, 0], 0.035, 0xd95654, 6); // 建立後上叉。
  addCylinderBetween(parent, [-0.18, 0.42, 0], [0.48, 0.85, 0], 0.035, 0xd95654, 6); // 建立下管。
  addCylinderBetween(parent, [-0.3, 0.86, 0], [0.48, 0.85, 0], 0.035, 0xd95654, 6); // 建立上管。
  addCylinderBetween(parent, [0.66, 0.42, 0], [0.48, 0.85, 0], 0.035, 0xd95654, 6); // 建立前叉。
  addCylinderBetween(parent, [0.48, 0.85, 0], [0.42, 1.12, 0], 0.03, 0x343b3e, 6); // 建立把手立管。
  addCylinderBetween(parent, [0.42, 1.12, -0.32], [0.42, 1.12, 0.32], 0.03, 0x343b3e, 6); // 建立橫向把手。
  addCylinderBetween(parent, [-0.42, 0.91, 0], [-0.18, 0.91, 0], 0.06, 0x3a3430, 6); // 建立座墊。
  parent.userData.wheels = wheels; // 儲存輪胎以便後續轉動。
} // 結束腳踏車建立程序。
function renderScene3D(deltaSeconds) { // 更新攝影機、路人位置並繪製場景。
  if (!renderer3D) { return; } // 場景尚未初始化時不進行繪製。
  const step = Math.min(deltaSeconds, 0.1); // 限制單格時間，避免切換分頁回來時人物瞬移。
  sceneActors.forEach((actor) => updateActor(actor, step)); // 逐一更新每位路人。
  updatePlayer(step); // 更新玩家角色的移動與動作。
  updateSnowfall(step); // 讓雪花飄落。
  updateCameraFollow(step); // 讓攝影機的注視點平滑跟著玩家。
  cameraElevation += (targetElevation - cameraElevation) * Math.min(1, step * 6); // 讓俯視角平滑追上拖曳指定的角度。
  viewSize += (targetViewSize - viewSize) * Math.min(1, step * 6); // 讓縮放平滑追上滾輪指定的大小。
  applySceneZoom(); // 依目前縮放值更新攝影機視野。
  camera3D.updateProjectionMatrix(); // 套用新的攝影機投影設定。
  updateCameraPosition(); // 依最新角度與注視點更新攝影機位置。
  renderer3D.render(scene3D, camera3D); // 以透視攝影機繪製目前場景。
} // 結束場景更新與繪製程序。
function updateActor(actor, step) { // 讓一位路人沿環狀路線前進並播放動作。
  actor.distance += actor.speed * step; // 依速度累加已走距離。
  const point = sampleLoop(actor.loop, actor.distance); // 取得目前位置與行進方向。
  actor.heading = turnToward(actor.heading, point, step); // 在轉角處平滑轉身。
  actor.group.rotation.y = actor.heading; // 套用面向角度。
  let bob = 0; // 預設不上下起伏。
  if (actor.cycling) { // 騎士播放踩踏動畫。
    animatePedal(actor.joints, actor.distance * 2.2); // 依前進距離踩踏板。
    actor.wheels.forEach((wheel) => { wheel.rotation.z -= (actor.speed * step) / 0.39; }); // 依前進距離轉動輪胎。
  } else { // 步行者播放擺手走路動畫。
    const phase = actor.distance * 4.2; // 依走過的距離計算步伐週期。
    animateWalk(actor.joints, phase); // 手腳前後擺動。
    bob = Math.abs(Math.cos(phase)) * 0.04; // 每一步身體微微起伏。
  } // 結束動作更新。
  actor.group.position.set(point.x, actor.baseY + bob, point.z); // 讓人物雙腳或輪胎貼齊步道與橋面。
  if (actor.pet) { // 有寵物時讓牠跟在主人後面。
    const petDistance = actor.distance - actor.pet.behind; // 計算寵物在路線上的位置。
    const petPoint = sampleLoop(actor.loop, petDistance); // 取得寵物位置與方向。
    actor.pet.heading = turnToward(actor.pet.heading, petPoint, step); // 讓寵物平滑轉向。
    actor.pet.group.rotation.y = actor.pet.heading; // 套用寵物面向。
    actor.pet.group.position.set(petPoint.x, DECK_TOP, petPoint.z); // 讓寵物站在地面上。
    animatePet(actor.pet.group, petDistance * 7); // 播放寵物走路與搖尾巴動畫。
  } // 結束寵物更新。
} // 結束路人更新程序。
function turnToward(current, point, step) { // 讓面向角度平滑轉到行進方向。
  const target = -Math.atan2(point.directionZ, point.directionX); // 計算應面向的角度。
  if (current === null) { return target; } // 第一次直接面向前方。
  const turn = Math.atan2(Math.sin(target - current), Math.cos(target - current)); // 取最短的轉向方向。
  return current + turn * Math.min(1, step * 8); // 每格轉一部分，形成平滑轉身。
} // 結束轉向計算程序。
function updateCameraPosition() { // 依環繞角與俯視角把攝影機放在以中心點為圓心的球面上。
  const horizontal = CAMERA_RADIUS * Math.cos(cameraElevation); // 計算攝影機在水平面上的距離。
  camera3D.position.set(cameraTarget.x + horizontal * Math.sin(cameraAzimuth), cameraTarget.y + CAMERA_RADIUS * Math.sin(cameraElevation), cameraTarget.z + horizontal * Math.cos(cameraAzimuth)); // 換算成攝影機座標。
  camera3D.lookAt(cameraTarget); // 讓攝影機持續看向場景中央。
} // 結束攝影機位置更新程序。
function tiltCameraBy(deltaY) { // 依左鍵拖曳的上下位移調整俯視角。
  targetElevation = THREE.MathUtils.clamp(targetElevation - deltaY * 0.005, MIN_ELEVATION, MAX_ELEVATION); // 往上拖角度變大、往下拖角度變小，並限制在 15 到 50 度之間。
} // 結束俯視角調整程序。
function rotateCameraBy(deltaX) { // 依左鍵拖曳的水平位移旋轉攝影機。
  cameraAzimuth -= deltaX * 0.008; // 往右拖曳時場景跟著往右轉。
} // 結束攝影機旋轉程序。
function updateSceneViewSize(wheelDelta) { // 依照滾輪位移更新 viewSize 縮放值。
  targetViewSize = THREE.MathUtils.clamp(targetViewSize + wheelDelta * 0.018, 10, 48); // 設定目標縮放值並限制在合理範圍（跟隨角色時可以拉得更近）。
} // 結束滾輪縮放更新程序。
function applySceneZoom() { // 依視窗比例保留完整場景的構圖。
  camera3D.zoom = (28 / viewSize) * Math.min(1, camera3D.aspect / 0.9); // 窄版畫面適度縮小視野以容納三座平台。
} // 結束場景縮放計算程序。
function resizeScene3D(width, height) { // 依視窗尺寸更新渲染器與透視攝影機。
  if (!renderer3D || !camera3D) { return; } // 場景尚未建立時略過尺寸更新。
  renderer3D.setSize(width, height); // 更新 three.js 渲染畫布大小。
  camera3D.aspect = width / height; // 更新攝影機的畫面寬高比例。
  applySceneZoom(); // 視窗比例改變時重新調整場景縮放。
  camera3D.updateProjectionMatrix(); // 套用新的攝影機投影設定。
} // 結束場景尺寸更新程序。
