let player = null; // 儲存玩家角色的所有資料。
const PLAYER_SPEED = 2.6; // 設定玩家走路速度（每秒幾個單位）。
const PLAYER_RADIUS = 0.3; // 設定玩家身體的碰撞半徑。
const PET_FOLLOW_DISTANCE = 1.1; // 設定寵物跟在玩家後面的距離。
const raycaster = new THREE.Raycaster(); // 建立射線，用來找出滑鼠點到的地面位置。
let targetMarker = null; // 儲存目的地的圓圈標記。
let keyInput = { x: 0, z: 0 }; // 儲存方向鍵換算後的世界移動方向。
function createPlayer(look) { // 依玩家設定建立（或重新建立）玩家角色。
  const start = player ? player.group.position.clone() : new THREE.Vector3(-9.6, DECK_TOP, -6.4); // 重新設定外觀時留在原地，第一次則出生在第一座平台。
  const heading = player ? player.heading : 0; // 保留原本的面向。
  removePlayer(); // 先移除舊的玩家角色。
  const group = new THREE.Group(); // 建立玩家最外層群組。
  group.position.copy(start); // 放到出生位置。
  group.rotation.y = heading; // 設定面向。
  scene3D.add(group); // 將玩家加入場景。
  const person = createCharacter(group, look); // 用與路人相同的方式建立人物。
  player = { group: group, joints: person.joints, look: person.look, nickname: look.nickname || "玩家", heading: heading, route: [], walkDistance: 0, stuckTime: 0, pet: null, trail: [] }; // 保存玩家資料。
  if (person.look.pet) { // 有勾選寵物時建立小狗。
    const petGroup = createPet(person.look.petColor); // 建立小狗模型。
    petGroup.position.set(start.x - 1, DECK_TOP, start.z); // 放在玩家旁邊。
    scene3D.add(petGroup); // 將小狗加入場景。
    player.pet = { group: petGroup, heading: heading, walkDistance: 0 }; // 保存小狗資料。
  } // 結束寵物建立。
  if (!targetMarker) { createTargetMarker(); } // 第一次建立目的地標記。
} // 結束玩家建立程序。
function removePlayer() { // 從場景移除玩家與寵物。
  if (!player) { return; } // 沒有玩家就不用處理。
  scene3D.remove(player.group); // 移除玩家模型。
  if (player.pet) { scene3D.remove(player.pet.group); } // 移除寵物模型。
} // 結束玩家移除程序。
function createTargetMarker() { // 建立點擊地面後顯示的目的地圓圈。
  targetMarker = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.4, 24), new THREE.MeshBasicMaterial({ color: 0xff7a45, transparent: true, opacity: 0.85, side: THREE.DoubleSide })); // 建立橘色圓環。
  targetMarker.rotation.x = -Math.PI / 2; // 讓圓環平躺在地面上。
  targetMarker.visible = false; // 一開始先隱藏。
  scene3D.add(targetMarker); // 將圓環加入場景。
} // 結束目的地標記建立程序。
function movePlayerToScreenPoint(screenX, screenY) { // 用 Raycaster 找出滑鼠點到的地面，讓角色走過去。
  if (!player) { return false; } // 還沒建立角色時不處理。
  const pointer = new THREE.Vector2((screenX / window.innerWidth) * 2 - 1, -(screenY / window.innerHeight) * 2 + 1); // 把螢幕座標換成 -1 到 1 的標準座標。
  raycaster.setFromCamera(pointer, camera3D); // 從攝影機往滑鼠方向射出射線。
  const hits = raycaster.intersectObjects(walkableMeshes, false); // 只檢查平台步道與橋面，點到水面就不會有結果。
  if (hits.length === 0) { return false; } // 點到水面或天空就不移動。
  return movePlayerToWorldPoint([hits[0].point.x, hits[0].point.z]); // 讓角色走到點到的地面位置。
} // 結束點擊移動程序。
function movePlayerToWorldPoint(point) { // 讓玩家走到地圖上的指定位置（點地面或點集章標籤都會用到）。
  if (!player) { return false; } // 還沒建立角色時不處理。
  const goal = findStandingSpot(point[0], point[1]); // 把目的地移到可以站的位置（不在水上、不在樹裡）。
  player.route = findRoute([player.group.position.x, player.group.position.z], goal); // 計算經過橋梁的路線。
  player.stuckTime = 0; // 重設卡住計時。
  const end = player.route[player.route.length - 1] || goal; // 路線的最後一點才是實際會走到的地方。
  targetMarker.position.set(end[0], DECK_TOP + 0.04, end[1]); // 把標記放到實際目的地。
  targetMarker.visible = true; // 顯示目的地標記。
  return true; // 回報已設定目的地。
} // 結束指定位置移動程序。
function bridgeLocal(bridge, x, z) { // 把世界座標換算成橋的長度方向 t 與寬度方向 s。
  const dx = x - bridge.mid[0]; // 計算與橋中心的 x 差距。
  const dz = z - bridge.mid[1]; // 計算與橋中心的 z 差距。
  return { t: dx * bridge.dir[0] + dz * bridge.dir[1], s: dx * bridge.side[0] + dz * bridge.side[1] }; // 投影到橋的兩個方向。
} // 結束橋座標換算程序。
function clampToWalkArea(x, z) { // 把位置限制在平台或橋面上；超出時移到最近的邊緣，形成沿邊滑動。
  const limit = PLATFORM_HALF - PLAYER_RADIUS - 0.05; // 平台可站範圍（離邊緣留一點距離）。
  let best = null; // 記錄最近的可站位置。
  let bestDistance = Infinity; // 記錄最近距離。
  const consider = (cx, cz) => { // 比較一個候選位置是否更近。
    const distance = Math.hypot(cx - x, cz - z); // 計算與原位置的距離。
    if (distance < bestDistance) { bestDistance = distance; best = [cx, cz]; } // 更近就記錄下來。
  }; // 結束候選比較。
  platformCenters.forEach((c) => { // 每座平台都是一個方形可走區域。
    consider(THREE.MathUtils.clamp(x, c[0] - limit, c[0] + limit), THREE.MathUtils.clamp(z, c[1] - limit, c[1] + limit)); // 方形內最近的點。
  }); // 結束平台檢查。
  bridgeInfos.forEach((bridge) => { // 每座橋都是一個長方形可走區域（兩端伸進平台，讓上下橋順暢）。
    const local = bridgeLocal(bridge, x, z); // 換算成橋的座標。
    const t = THREE.MathUtils.clamp(local.t, bridge.span[0] - 1, bridge.span[1] + 1); // 限制在橋的長度內。
    const s = THREE.MathUtils.clamp(local.s, -0.7, 0.7); // 限制在欄杆內側。
    consider(bridge.mid[0] + bridge.dir[0] * t + bridge.side[0] * s, bridge.mid[1] + bridge.dir[1] * t + bridge.side[1] * s); // 長方形內最近的點。
  }); // 結束橋面檢查。
  return best; // 原位置可走時距離為 0，會直接回傳原位置。
} // 結束可走範圍限制程序。
function pushOutOfObstacles(x, z) { // 如果撞進樹、長椅或路燈，就沿著碰撞方向推出去（只留下貼著邊的移動，形成滑動）。
  obstacleColliders.forEach((c) => { // 逐一檢查障礙物。
    const dx = x - c.x; // 計算與障礙物中心的 x 差距。
    const dz = z - c.z; // 計算與障礙物中心的 z 差距。
    const distance = Math.hypot(dx, dz); // 計算距離。
    const minDistance = c.r + PLAYER_RADIUS; // 兩者最近只能靠到這個距離。
    if (distance >= minDistance) { return; } // 沒撞到就略過。
    const nx = distance > 0.0001 ? dx / distance : 1; // 推出方向的 x 分量。
    const nz = distance > 0.0001 ? dz / distance : 0; // 推出方向的 z 分量。
    x = c.x + nx * minDistance; // 推到障礙物邊緣。
    z = c.z + nz * minDistance; // 推到障礙物邊緣。
  }); // 結束障礙物檢查。
  return [x, z]; // 回傳推出後的位置。
} // 結束障礙物推出程序。
function resolvePosition(x, z) { // 同時處理障礙物與可走範圍，反覆幾次讓兩者都滿足。
  let point = [x, z]; // 從想去的位置開始。
  for (let i = 0; i < 3; i += 1) { // 推出障礙物後可能又超出範圍，所以多做幾次。
    point = pushOutOfObstacles(point[0], point[1]); // 推出障礙物。
    point = clampToWalkArea(point[0], point[1]); // 拉回平台或橋面。
  } // 結束反覆修正。
  return point; // 回傳可以站的位置。
} // 結束位置修正程序。
function isBlocked(x, z) { // 檢查這個位置是否仍然卡在障礙物裡。
  return obstacleColliders.some((c) => Math.hypot(x - c.x, z - c.z) < c.r + PLAYER_RADIUS - 0.001); // 與任何障礙物重疊就算卡住。
} // 結束卡住檢查程序。
function slideMove(x, z, wantX, wantZ) { // 嘗試移動；被擋住時沿邊滑動，真的過不去就停在原地。
  const tries = [[wantX, wantZ], [wantX, 0], [0, wantZ]]; // 依序嘗試：原方向、只走 x、只走 z。
  for (const attempt of tries) { // 逐一嘗試。
    if (attempt[0] === 0 && attempt[1] === 0) { continue; } // 沒有移動量就跳過。
    const point = resolvePosition(x + attempt[0], z + attempt[1]); // 套用障礙物與邊界修正。
    if (!isBlocked(point[0], point[1])) { return point; } // 找到可以站的位置就採用。
  } // 結束嘗試。
  return [x, z]; // 都不行就留在原地（例如擠進樹和平台邊緣之間的窄縫）。
} // 結束滑動移動程序。
function findStandingSpot(x, z) { // 找出離 (x, z) 最近、角色真的站得下的位置。
  const first = resolvePosition(x, z); // 先做一般的修正。
  if (!isBlocked(first[0], first[1])) { return first; } // 站得下就直接使用。
  for (let radius = 0.2; radius <= 2; radius += 0.2) { // 由近到遠一圈一圈找。
    for (let k = 0; k < 16; k += 1) { // 每圈檢查 16 個方向。
      const a = (k / 16) * Math.PI * 2; // 計算方向角度。
      const point = resolvePosition(x + Math.cos(a) * radius, z + Math.sin(a) * radius); // 修正候選位置。
      if (!isBlocked(point[0], point[1])) { return point; } // 找到站得下的位置就使用。
    } // 結束一圈的檢查。
  } // 結束搜尋。
  return first; // 找不到時退回原本的結果。
} // 結束站立位置搜尋程序。
function setPlayerKeyInput(right, forward) { // 把方向鍵（右、前）換算成斜視角下的世界方向。
  const forwardX = -Math.sin(cameraAzimuth); // 畫面「往上」對應的世界方向（從攝影機看向場景）x 分量。
  const forwardZ = -Math.cos(cameraAzimuth); // 畫面「往上」對應的世界方向 z 分量。
  const rightX = Math.cos(cameraAzimuth); // 畫面「往右」對應的世界方向 x 分量。
  const rightZ = -Math.sin(cameraAzimuth); // 畫面「往右」對應的世界方向 z 分量。
  const x = rightX * right + forwardX * forward; // 合成世界 x 方向。
  const z = rightZ * right + forwardZ * forward; // 合成世界 z 方向。
  const length = Math.hypot(x, z); // 計算長度。
  keyInput = length > 0 ? { x: x / length, z: z / length } : { x: 0, z: 0 }; // 斜向按兩個鍵時速度不會變快。
} // 結束方向鍵換算程序。
const GRID_CELL = 0.25; // 設定尋路網格每一格的大小。
const GRID_MIN_X = -13; // 設定網格涵蓋範圍的最小 x。
const GRID_MIN_Z = -10; // 設定網格涵蓋範圍的最小 z。
const GRID_COLS = 105; // 設定網格的欄數（涵蓋 x 從 -13 到 13）。
const GRID_ROWS = 97; // 設定網格的列數（涵蓋 z 從 -10 到 14）。
let walkGrid = null; // 儲存每一格是否可以站立（第一次尋路時才建立）。
function canStand(x, z) { // 檢查角色能不能站在這個位置：要在平台或橋面上，而且沒撞到障礙物。
  const q = clampToWalkArea(x, z); // 找出最近的可走位置。
  return Math.hypot(q[0] - x, q[1] - z) < 0.001 && !isBlocked(x, z); // 原位置就可走、也沒卡在障礙物裡。
} // 結束站立檢查程序。
function buildWalkGrid() { // 把整張地圖切成小格，標記每一格能不能走。
  walkGrid = new Uint8Array(GRID_COLS * GRID_ROWS); // 每格用 0 或 1 表示。
  for (let row = 0; row < GRID_ROWS; row += 1) { // 逐列檢查。
    for (let col = 0; col < GRID_COLS; col += 1) { // 逐欄檢查。
      walkGrid[row * GRID_COLS + col] = canStand(GRID_MIN_X + col * GRID_CELL, GRID_MIN_Z + row * GRID_CELL) ? 1 : 0; // 記錄這格能不能站。
    } // 結束一列。
  } // 結束網格建立。
} // 結束網格建立程序。
function nearestWalkableCell(x, z) { // 找出離 (x, z) 最近的可走格子。
  const col0 = Math.round((x - GRID_MIN_X) / GRID_CELL); // 換算成欄號。
  const row0 = Math.round((z - GRID_MIN_Z) / GRID_CELL); // 換算成列號。
  for (let r = 0; r < 12; r += 1) { // 由近到遠一圈一圈找。
    let best = -1; // 記錄這一圈最近的格子。
    let bestDistance = Infinity; // 記錄最近距離。
    for (let row = row0 - r; row <= row0 + r; row += 1) { // 掃描這一圈。
      for (let col = col0 - r; col <= col0 + r; col += 1) { // 掃描這一圈。
        if (Math.max(Math.abs(row - row0), Math.abs(col - col0)) !== r) { continue; } // 只看這一圈的外框。
        if (row < 0 || col < 0 || row >= GRID_ROWS || col >= GRID_COLS || !walkGrid[row * GRID_COLS + col]) { continue; } // 超出範圍或不能走就跳過。
        const distance = Math.hypot(GRID_MIN_X + col * GRID_CELL - x, GRID_MIN_Z + row * GRID_CELL - z); // 計算距離。
        if (distance < bestDistance) { bestDistance = distance; best = row * GRID_COLS + col; } // 記錄最近的格子。
      } // 結束欄掃描。
    } // 結束列掃描。
    if (best >= 0) { return best; } // 找到就回傳格子編號。
  } // 結束搜尋。
  return -1; // 找不到可走格子。
} // 結束最近格子搜尋程序。
function hasClearPath(ax, az, bx, bz) { // 檢查兩點之間能不能直線走過去（沿線每 0.1 檢查一次）。
  const steps = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.1); // 計算要檢查幾個點。
  for (let i = 1; i <= steps; i += 1) { // 沿線逐點檢查。
    const t = i / steps; // 計算沿線比例。
    if (!canStand(ax + (bx - ax) * t, az + (bz - az) * t)) { return false; } // 有一點站不下就不能直線走。
  } // 結束逐點檢查。
  return true; // 整條線都能走。
} // 結束直線檢查程序。
function findRoute(start, goal) { // 用 A* 演算法在網格上找出繞過障礙物、經過橋梁的路線。
  if (!walkGrid) { buildWalkGrid(); } // 第一次尋路時建立網格。
  if (hasClearPath(start[0], start[1], goal[0], goal[1])) { return [goal]; } // 可以直線走到就不用繞路。
  const startCell = nearestWalkableCell(start[0], start[1]); // 起點所在格子。
  const goalCell = nearestWalkableCell(goal[0], goal[1]); // 終點所在格子。
  if (startCell < 0 || goalCell < 0) { return [goal]; } // 找不到格子時直接走向終點。
  const cellX = (cell) => GRID_MIN_X + (cell % GRID_COLS) * GRID_CELL; // 由格子編號算出 x 座標。
  const cellZ = (cell) => GRID_MIN_Z + Math.floor(cell / GRID_COLS) * GRID_CELL; // 由格子編號算出 z 座標。
  const guess = (cell) => Math.hypot(cellX(cell) - cellX(goalCell), cellZ(cell) - cellZ(goalCell)); // 估計到終點的剩餘距離。
  const cost = new Float64Array(GRID_COLS * GRID_ROWS).fill(Infinity); // 記錄從起點走到每格的距離（用 64 位元，避免四捨五入造成路線打結）。
  const from = new Int32Array(GRID_COLS * GRID_ROWS).fill(-1); // 記錄每格是從哪一格走來的。
  const open = [[guess(startCell), startCell]]; // 待檢查清單（最小堆積），存 [預估總距離, 格子]。
  cost[startCell] = 0; // 起點距離為 0。
  const pushOpen = (item) => { open.push(item); let i = open.length - 1; while (i > 0) { const parent = (i - 1) >> 1; if (open[parent][0] <= open[i][0]) { break; } [open[parent], open[i]] = [open[i], open[parent]]; i = parent; } }; // 加入堆積並往上調整。
  const popOpen = () => { const top = open[0]; const last = open.pop(); if (open.length > 0) { open[0] = last; let i = 0; while (true) { const l = i * 2 + 1; const r = l + 1; let m = i; if (l < open.length && open[l][0] < open[m][0]) { m = l; } if (r < open.length && open[r][0] < open[m][0]) { m = r; } if (m === i) { break; } [open[m], open[i]] = [open[i], open[m]]; i = m; } } return top; }; // 取出最小值並往下調整。
  const moves = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]]; // 八個方向與步長。
  while (open.length > 0) { // 還有待檢查的格子就繼續。
    const [estimate, cell] = popOpen(); // 取出預估總距離最小的格子。
    if (estimate > cost[cell] + guess(cell) + 1e-9) { continue; } // 這是已經被更短路線取代的舊紀錄，略過。
    if (cell === goalCell) { break; } // 抵達終點格子就停止。
    const col = cell % GRID_COLS; // 目前格子的欄號。
    const row = Math.floor(cell / GRID_COLS); // 目前格子的列號。
    moves.forEach(([dc, dr, length]) => { // 檢查八個鄰居。
      const nc = col + dc; // 鄰居欄號。
      const nr = row + dr; // 鄰居列號。
      if (nc < 0 || nr < 0 || nc >= GRID_COLS || nr >= GRID_ROWS) { return; } // 超出網格就跳過。
      const next = nr * GRID_COLS + nc; // 鄰居格子編號。
      if (!walkGrid[next]) { return; } // 不能走就跳過。
      if (dc !== 0 && dr !== 0 && (!walkGrid[row * GRID_COLS + nc] || !walkGrid[nr * GRID_COLS + col])) { return; } // 斜走時不能切過障礙物的角。
      const newCost = cost[cell] + length * GRID_CELL; // 計算經過目前格子的距離。
      if (newCost < cost[next]) { cost[next] = newCost; from[next] = cell; pushOpen([newCost + guess(next), next]); } // 找到更短的路就更新。
    }); // 結束鄰居檢查。
  } // 結束 A* 搜尋。
  let endCell = goalCell; // 實際要走到的格子。
  let endPoint = goal; // 實際要走到的位置。
  if (from[goalCell] < 0 && goalCell !== startCell) { // 終點被圍住、走不到（例如樹和平台邊緣之間的小角落）。
    let bestDistance = Infinity; // 找出走得到的格子中，離終點最近的一格。
    cost.forEach((value, cell) => { if (value < Infinity) { const d = Math.hypot(cellX(cell) - goal[0], cellZ(cell) - goal[1]); if (d < bestDistance) { bestDistance = d; endCell = cell; } } }); // 逐格比較距離。
    endPoint = [cellX(endCell), cellZ(endCell)]; // 改成走到這個最近的位置。
  } // 結束走不到的處理。
  const cells = []; // 從終點往回推出經過的格子。
  for (let cell = endCell, guard = 0; cell !== -1 && guard < GRID_COLS * GRID_ROWS; cell = from[cell], guard += 1) { cells.unshift([cellX(cell), cellZ(cell)]); } // 依序加入格子座標（guard 防止意外無限迴圈）。
  cells.push(endPoint); // 最後加上實際的終點。
  const route = []; // 把鋸齒狀的格子路線拉直，只留下轉彎點。
  let current = start; // 從起點開始。
  let index = 0; // 目前檢查到的格子位置。
  while (index < cells.length - 1) { // 還沒到終點就繼續。
    let farthest = index + 1; // 至少能走到下一格。
    for (let k = cells.length - 1; k > index + 1; k -= 1) { // 從最遠的點往回找。
      if (hasClearPath(current[0], current[1], cells[k][0], cells[k][1])) { farthest = k; break; } // 找到能直線走到的最遠點。
    } // 結束最遠點搜尋。
    route.push(cells[farthest]); // 加入這個轉彎點。
    current = cells[farthest]; // 從轉彎點繼續。
    index = farthest; // 更新檢查位置。
  } // 結束路線拉直。
  return route; // 回傳路線點陣列。
} // 結束尋路程序。
function updatePlayer(step) { // 每格依方向鍵或點擊路線移動玩家，並處理碰撞與動作。
  if (!player) { return; } // 還沒建立玩家時略過。
  const position = player.group.position; // 取得玩家目前位置。
  let wantX = 0; // 這一格想移動的 x 距離。
  let wantZ = 0; // 這一格想移動的 z 距離。
  const usingKeys = keyInput.x !== 0 || keyInput.z !== 0; // 是否正在按方向鍵。
  if (usingKeys) { // 方向鍵優先：取消點擊路線。
    player.route = []; // 清除點擊路線。
    targetMarker.visible = false; // 隱藏目的地標記。
    wantX = keyInput.x * PLAYER_SPEED * step; // 依方向鍵方向移動。
    wantZ = keyInput.z * PLAYER_SPEED * step; // 依方向鍵方向移動。
  } else if (player.route.length > 0) { // 沒按方向鍵時沿點擊路線前進。
    const next = player.route[0]; // 取得下一個路線點。
    const dx = next[0] - position.x; // 計算 x 方向距離。
    const dz = next[1] - position.z; // 計算 z 方向距離。
    const distance = Math.hypot(dx, dz); // 計算與下一點的距離。
    const stepLength = Math.min(distance, PLAYER_SPEED * step); // 這一格最多走到下一點。
    if (distance > 0.0001) { wantX = (dx / distance) * stepLength; wantZ = (dz / distance) * stepLength; } // 朝下一點前進。
  } // 結束移動意圖判斷。
  const wanted = Math.hypot(wantX, wantZ); // 想移動的距離。
  let resolved = slideMove(position.x, position.z, wantX, wantZ); // 套用碰撞：撞到障礙物或邊緣就沿邊滑動。
  if (!usingKeys && wanted > 0 && Math.hypot(resolved[0] - position.x, resolved[1] - position.z) < wanted * 0.5) { // 點擊路線正面撞到障礙物時，試著繞過去。
    resolved = steerAround(position.x, position.z, wantX, wantZ, wanted, resolved); // 改走左右偏轉的方向。
  } // 結束繞路判斷。
  const movedX = resolved[0] - position.x; // 實際移動的 x 距離。
  const movedZ = resolved[1] - position.z; // 實際移動的 z 距離。
  const moved = Math.hypot(movedX, movedZ); // 實際移動距離。
  position.x = resolved[0]; // 更新位置。
  position.z = resolved[1]; // 更新位置。
  if (player.route.length > 0) { // 檢查點擊路線的進度。
    const next = player.route[0]; // 取得下一個路線點。
    if (Math.hypot(next[0] - position.x, next[1] - position.z) < 0.08) { player.route.shift(); } // 抵達就換下一點。
    player.stuckTime = wanted > 0 && moved < wanted * 0.3 ? player.stuckTime + step : 0; // 幾乎走不動時開始計時。
    if (player.stuckTime > 0.6) { player.route = []; } // 卡住太久（例如目標被障礙物擋住）就停下來。
  } // 結束路線進度檢查。
  if (moved > 0.0005) { // 正在移動時面向移動方向並播放走路動畫。
    player.heading = turnToward(player.heading, { directionX: movedX, directionZ: movedZ }, step); // 平滑轉向實際移動方向。
    player.walkDistance += moved; // 累加總步行距離。
    const phase = player.walkDistance * 4.2; // 依步行距離計算步伐週期。
    animateWalk(player.joints, phase); // 手腳前後擺動。
    position.y = DECK_TOP + Math.abs(Math.cos(phase)) * 0.04; // 每一步身體微微起伏。
    player.trail.push([position.x, position.z]); // 記錄足跡，讓寵物沿著走過的路跟上。
  } else { // 停下來時慢慢回到站姿。
    relaxPose(player.joints, step); // 手腳回到自然下垂。
    position.y = DECK_TOP; // 站在地面上。
  } // 結束動作更新。
  if (player.route.length === 0 && !usingKeys) { targetMarker.visible = false; } // 抵達或停下後隱藏目的地標記。
  player.group.rotation.y = player.heading; // 套用玩家面向。
  updatePlayerPet(step); // 更新寵物跟隨。
} // 結束玩家更新程序。
function steerAround(x, z, wantX, wantZ, wanted, fallback) { // 正面撞到障礙物時，依序嘗試往左右偏轉的方向繞過去。
  const side = player.steerSide || 1; // 優先使用上次成功的方向，避免左右搖擺。
  const angles = [35, 70, 100].flatMap((deg) => [deg * side, -deg * side]); // 準備要嘗試的偏轉角度。
  for (const deg of angles) { // 逐一嘗試。
    const a = THREE.MathUtils.degToRad(deg); // 把角度換成弧度。
    const tryX = wantX * Math.cos(a) - wantZ * Math.sin(a); // 旋轉後的 x 移動量。
    const tryZ = wantX * Math.sin(a) + wantZ * Math.cos(a); // 旋轉後的 z 移動量。
    const point = slideMove(x, z, tryX, tryZ); // 用旋轉後的方向移動。
    if (Math.hypot(point[0] - x, point[1] - z) >= wanted * 0.6) { player.steerSide = Math.sign(deg); return point; } // 走得動就採用，並記住這個方向。
  } // 結束嘗試。
  return fallback; // 全部都走不動就用原本的結果。
} // 結束繞路程序。
function updateCameraFollow(step) { // 讓攝影機的注視點平滑跟著玩家。
  if (!player) { return; } // 還沒建立玩家時維持看向場景中央。
  const follow = 1 - Math.exp(-step * 4); // 依時間計算追趕比例，畫面更新快慢不同時效果一致。
  cameraTarget.x += (player.group.position.x - cameraTarget.x) * follow; // 注視點的 x 慢慢追上玩家。
  cameraTarget.z += (player.group.position.z - cameraTarget.z) * follow; // 注視點的 z 慢慢追上玩家。
  cameraTarget.y += (0.9 - cameraTarget.y) * follow; // 注視點高度對準玩家身體。
} // 結束攝影機跟隨程序。
function relaxPose(joints, step) { // 讓所有關節慢慢轉回 0 度，回到站姿。
  Object.values(joints).forEach((joint) => { joint.rotation.z += (0 - joint.rotation.z) * Math.min(1, step * 10); }); // 每個關節逐漸歸零。
} // 結束站姿恢復程序。
function updatePlayerPet(step) { // 讓寵物沿著玩家的足跡跟在後面。
  if (!player.pet) { return; } // 沒帶寵物就不用處理。
  const pet = player.pet.group; // 取得寵物模型。
  const owner = [player.group.position.x, player.group.position.z]; // 取得主人位置。
  const trail = player.trail; // 取得玩家足跡。
  while (trail.length > 1 && Math.hypot(trail[0][0] - pet.position.x, trail[0][1] - pet.position.z) < 0.05) { trail.shift(); } // 丟掉寵物已經走過的足跡點。
  let pathLength = 0; // 計算寵物沿足跡到主人的距離。
  let from = [pet.position.x, pet.position.z]; // 從寵物目前位置開始算。
  trail.concat([owner]).forEach((point) => { pathLength += Math.hypot(point[0] - from[0], point[1] - from[1]); from = point; }); // 累加每段足跡長度。
  let budget = Math.min(PLAYER_SPEED * 1.15 * step, Math.max(0, pathLength - PET_FOLLOW_DISTANCE)); // 只在落後太多時前進，最多比主人快一點。
  let moved = 0; // 記錄寵物這一格走了多遠。
  while (budget > 0.0001) { // 沿著足跡前進。
    const next = trail.length > 0 ? trail[0] : owner; // 下一個要去的足跡點。
    const dx = next[0] - pet.position.x; // 計算 x 方向距離。
    const dz = next[1] - pet.position.z; // 計算 z 方向距離。
    const distance = Math.hypot(dx, dz); // 計算距離。
    if (distance < 0.0001) { if (trail.length > 0) { trail.shift(); continue; } break; } // 已經在這個點上就換下一點。
    player.pet.heading = turnToward(player.pet.heading, { directionX: dx, directionZ: dz }, step); // 平滑轉向前進方向。
    const stepLength = Math.min(distance, budget); // 這次能走的距離。
    pet.position.x += (dx / distance) * stepLength; // 往足跡點前進。
    pet.position.z += (dz / distance) * stepLength; // 往足跡點前進。
    budget -= stepLength; // 扣掉已走距離。
    moved += stepLength; // 累加走過距離。
    if (stepLength >= distance && trail.length > 0) { trail.shift(); } // 抵達足跡點就換下一點。
  } // 結束寵物前進。
  pet.rotation.y = player.pet.heading; // 套用寵物面向。
  if (moved > 0) { player.pet.walkDistance += moved; animatePet(pet, player.pet.walkDistance * 7); } // 移動時播放走路動畫。
  else { pet.userData.joints.legs.forEach((leg) => { leg.rotation.z *= 0.8; }); pet.userData.joints.tail.rotation.y = Math.sin(performance.now() / 120) * 0.5; } // 停下時站好，尾巴繼續搖。
} // 結束寵物跟隨程序。
function getPlayerLabelPosition() { // 計算玩家頭頂在螢幕上的位置，給 p5 畫暱稱用。
  if (!player) { return null; } // 沒有玩家就不顯示。
  const point = player.group.position.clone(); // 從玩家位置開始。
  point.y += 2.35; // 往上移到頭頂上方。
  point.project(camera3D); // 投影到攝影機畫面。
  if (point.z > 1) { return null; } // 在攝影機後方就不顯示。
  return { x: (point.x + 1) / 2 * window.innerWidth, y: (1 - point.y) / 2 * window.innerHeight, text: player.nickname }; // 換算成螢幕像素座標。
} // 結束暱稱位置計算程序。
