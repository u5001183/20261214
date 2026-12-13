// ===================== 連線設定 =====================
const SERVER_URL = 'https://cfchen58.synology.me:3443'; // 多人連線伺服器（老師的主機）。
const ROOM = ''; // 房間名稱：留空＝伺服器自動用自己的 GitHub 帳號分房；想和別組一起玩就填同一個名稱（英文、數字）。
// ====================================================
const QUESTION_TOTAL = 6; // 伺服器以「六題全對」排名。
const NET = { // 儲存多人連線的所有狀態。
  socket: null, // socket.io 連線物件。
  joined: false, // 是否已按「開始遊戲」加入。
  myId: null, // 伺服器給我的玩家 id。
  name: "玩家", // 我的暱稱。
  look: 0, // 我的角色編號（0～5）。
  roster: new Map(), // 伺服器送來的名冊：短代號 → { id, name, look }。
  others: new Map(), // 其他玩家在場景中的模型與狀態：id → 資料。
  rank: [], // 排行榜資料。
  online: 0, // 線上人數。
  status: "連線中…", // 連線狀態文字。
  lastSent: "", // 上一次送出的位置（沒變就不重送）。
  sendAt: 0, // 上一次送出位置的時間。
  teacherKey: new URLSearchParams(location.search).get("teacher"), // 網址加上 ?teacher=密碼 才會出現「開新一局」按鈕。
  resetArm: 0, // 老師按第一下「開新一局」的時間（要在 4 秒內再按一次才會送出）。
  toast: "", // 畫面上方的提示訊息。
  toastUntil: 0, // 提示訊息顯示到什麼時候。
  panel: null, // 排行榜面板（DOM 元素）。
  list: null, // 排行榜清單（DOM 元素）。
  statusLine: null, // 連線狀態文字（DOM 元素）。
  resetButton: null // 老師的「開新一局」按鈕（DOM 元素）。
}; // 結束連線狀態。
function initNetwork() { // 建立排行榜面板，並從伺服器載入 socket.io 程式後連線。
  createRankPanel(); // 建立右上角的排行榜面板。
  const script = document.createElement("script"); // 建立 script 標籤。
  script.src = SERVER_URL + "/socket.io/socket.io.min.js"; // 從伺服器載入相同版本的 socket.io 用戶端程式。
  script.onload = connectNetwork; // 載入成功就開始連線。
  script.onerror = goOffline; // 載入失敗就改成單人模式。
  document.head.appendChild(script); // 把 script 加進網頁開始下載。
  setTimeout(() => { if (!NET.socket || !NET.socket.connected) { goOffline(); } }, 6000); // 6 秒內沒連上就顯示單人模式。
} // 結束連線初始化。
function connectNetwork() { // 連上伺服器並設定所有事件。
  NET.socket = window.io(SERVER_URL); // 建立連線。
  NET.socket.on("connect", () => { // 連線成功（包含斷線後重新連上）。
    setStatus("已連線"); // 更新狀態文字。
    if (NET.joined) { emitJoin(); } // 已經加入過就重新加入（斷線重連時需要）。
  }); // 結束 connect 事件。
  NET.socket.on("disconnect", () => setStatus("連線中斷，重新連線中…")); // 斷線時更新狀態。
  NET.socket.on("welcome", (data) => { // 加入成功，伺服器送來我的資料。
    if (!data) { return; } // 沒有資料就略過。
    NET.myId = data.id; // 記下我的玩家 id。
    if (typeof data.name === "string" && player) { player.nickname = data.name.slice(0, 12); NET.name = player.nickname; } // 使用伺服器整理後的暱稱。
    setStatus("已連線" + (data.room ? "・房間 " + String(data.room).slice(0, 20) : "")); // 顯示房間名稱。
    sendProgress(); // 把目前的答題進度送給伺服器（重新連線時不會遺失）。
  }); // 結束 welcome 事件。
  NET.socket.on("roster", (list) => { // 伺服器送來名冊（短代號對應玩家資料）。
    NET.roster = new Map((Array.isArray(list) ? list : []).map((q) => [q[0], { id: q[1], name: q[2], look: q[3] }])); // 整理成 Map 方便查詢。
  }); // 結束 roster 事件。
  NET.socket.on("p", (arr) => { // 伺服器每 0.1 秒送來精簡的位置資料：[短代號, x, z, 面向, 答對題數, 是否完成]。
    if (!Array.isArray(arr)) { return; } // 格式不對就略過。
    onPlayers(arr.map((q) => { const who = NET.roster.get(q[0]) || {}; return { id: who.id, name: who.name, look: who.look, x: q[1], z: q[2], r: q[3], n: q[4], done: !!q[5] }; }).filter((q) => q.id)); // 對照名冊後更新其他玩家。
  }); // 結束 p 事件。
  NET.socket.on("players", (list) => onPlayers(list)); // 相容完整格式的玩家清單。
  NET.socket.on("rank", (list) => { NET.rank = Array.isArray(list) ? list : []; renderRankBoard(); }); // 排行榜有變化就重畫。
  NET.socket.on("newRound", startNewRound); // 老師開新一局。
  NET.socket.on("notice", (message) => showToast(String(message).slice(0, 60))); // 伺服器的提示訊息。
} // 結束連線設定。
function goOffline() { // 連不上伺服器時改成單人模式。
  if (NET.socket && NET.socket.connected) { return; } // 已經連上就不用處理。
  setStatus("單人模式（連不上伺服器，不會出現在排行榜）"); // 顯示單人模式。
  NET.list.textContent = "沒有連上伺服器"; // 排行榜顯示離線。
} // 結束單人模式處理。
function emitJoin() { // 送出 join（暱稱、角色編號、房間）。
  const room = ROOM || new URLSearchParams(location.search).get("room") || ""; // 房間：程式設定優先，其次是網址的 ?room=。
  NET.socket.emit("join", { name: NET.name, look: NET.look, room: room }); // 送出加入資料。
} // 結束 join 送出。
function joinNetwork(name, look) { // 玩家按「開始遊戲」或修改角色後加入伺服器。
  const changed = !NET.joined || name !== NET.name || look !== NET.look; // 第一次加入，或暱稱、角色有變才需要送。
  NET.name = String(name).slice(0, 12); // 暱稱最多 12 個字。
  NET.look = clampLook(look); // 角色編號限制在 0～5。
  NET.joined = true; // 標記已加入。
  if (changed && NET.socket && NET.socket.connected) { emitJoin(); } // 已連線就立刻送出；還沒連上的話，連上時會自動送。
} // 結束加入程序。
function sendProgress() { // 把答對題數與第一次就答對的題數送到伺服器。
  if (!NET.socket || !NET.socket.connected || !NET.joined) { return; } // 沒連線或還沒加入就不送。
  NET.socket.emit("progress", { n: getStampCount(), firstTry: getFirstTryCount() }); // 送出進度。
} // 結束進度送出。
function startNewRound() { // 老師開新一局：清空答題狀態並重新開始。
  resetQuizState(); // 清空所有題目的答對、答錯狀態。
  showToast("老師開了新的一局！重新開始計時"); // 提示玩家。
  sendProgress(); // 回報歸零後的進度。
} // 結束新一局處理。
function onPlayers(list) { // 依伺服器資料新增、更新、移除其他玩家。
  if (!Array.isArray(list)) { return; } // 格式不對就略過。
  const seen = new Set(); // 記錄這次出現的玩家。
  list.forEach((q) => { // 逐一處理玩家。
    if (!q || !q.id || q.id === NET.myId) { return; } // 跳過自己與無效資料。
    seen.add(q.id); // 記錄出現過。
    const look = clampLook(q.look); // 檢查角色編號。
    let other = NET.others.get(q.id); // 取得已存在的模型。
    if (!other || other.look !== look) { // 新玩家或換了角色就重建模型。
      if (other) { scene3D.remove(other.group); } // 移除舊模型。
      const group = new THREE.Group(); // 建立這位玩家的群組。
      group.position.set(toNumber(q.x), DECK_TOP, toNumber(q.z)); // 放到目前位置。
      scene3D.add(group); // 加入場景。
      const person = createCharacter(group, LOOK_PRESETS[look].options); // 依角色編號建立人物。
      other = { group: group, joints: person.joints, look: look, walk: 0, heading: toNumber(q.r) - Math.PI / 2 }; // 記錄模型資料。
      NET.others.set(q.id, other); // 加入其他玩家清單。
    } // 結束模型建立。
    other.tx = toNumber(q.x); // 目標 x 座標。
    other.tz = toNumber(q.z); // 目標 z 座標。
    other.targetHeading = toNumber(q.r) - Math.PI / 2; // 伺服器的面向以 +z 為正面，我們的模型以 +x 為正面，所以減 90 度。
    other.n = Math.max(0, Math.min(QUESTION_TOTAL, toNumber(q.n))); // 答對題數。
    other.done = !!q.done; // 是否已完成。
    other.name = String(q.name || "玩家").slice(0, 12); // 暱稱最多 12 個字。
  }); // 結束玩家處理。
  NET.others.forEach((other, id) => { if (!seen.has(id)) { scene3D.remove(other.group); NET.others.delete(id); } }); // 這次沒出現的玩家就移除（已離線）。
  NET.online = list.length; // 記錄線上人數。
  setStatus("已連線・線上 " + NET.online + " 人"); // 更新狀態文字。
} // 結束玩家更新。
function toNumber(value) { // 把收到的值轉成有效數字，無效就當 0。
  return typeof value === "number" && Number.isFinite(value) ? value : 0; // 回傳數字。
} // 結束數字檢查。
function updateNetwork(step) { // 每格讓其他玩家平滑移動，並把自己的位置送給伺服器。
  NET.others.forEach((other) => { // 逐一更新其他玩家。
    const position = other.group.position; // 取得目前位置。
    const dx = other.tx - position.x; // 與目標的 x 差距。
    const dz = other.tz - position.z; // 與目標的 z 差距。
    const distance = Math.hypot(dx, dz); // 與目標的距離。
    if (distance > 8) { position.x = other.tx; position.z = other.tz; } // 差太遠（例如剛出現）就直接移過去。
    else { const k = 1 - Math.pow(0.0005, step); position.x += dx * k; position.z += dz * k; } // 平滑追上目標位置。
    let turn = other.targetHeading - other.heading; // 計算要轉的角度。
    turn = Math.atan2(Math.sin(turn), Math.cos(turn)); // 取最短的轉向。
    other.heading += turn * Math.min(1, step * 10); // 平滑轉向。
    other.group.rotation.y = other.heading; // 套用面向。
    if (distance > 0.03) { other.walk += Math.min(distance, 2.6 * step); animateWalk(other.joints, other.walk * 4.2); } // 移動中播放走路動畫。
    else { relaxPose(other.joints, step); } // 停下時回到站姿。
  }); // 結束其他玩家更新。
  if (!player || !NET.joined || !NET.socket || !NET.socket.connected) { return; } // 還沒加入或沒連線就不送位置。
  const now = performance.now(); // 取得目前時間。
  const state = { x: Math.round(player.group.position.x * 100) / 100, z: Math.round(player.group.position.z * 100) / 100, r: Math.round((player.heading + Math.PI / 2) * 100) / 100 }; // 面向加 90 度，換成伺服器使用的 +z 正面。
  const key = JSON.stringify(state); // 轉成文字方便比較。
  if (key !== NET.lastSent && now - NET.sendAt > 100) { NET.lastSent = key; NET.sendAt = now; NET.socket.emit("move", state); } // 有變化才送，最多每 0.1 秒一次。
} // 結束連線更新。
function getMyRank() { // 取得我在排行榜上的名次（還沒完成就回傳 null）。
  const index = NET.rank.findIndex((r) => r.id === NET.myId && r.done); // 找出我的完成紀錄。
  if (index < 0) { return null; } // 還沒完成。
  return NET.rank[index].rank || index + 1; // 優先使用伺服器給的名次。
} // 結束名次查詢。
function formatTime(ms) { // 把毫秒換成「分:秒」。
  const total = Math.max(0, Math.round(toNumber(ms) / 1000)); // 換算成秒。
  return Math.floor(total / 60) + ":" + String(total % 60).padStart(2, "0"); // 組成分:秒。
} // 結束時間格式化。
function createRankPanel() { // 建立右上角的排行榜面板（用原生 DOM，名字用 textContent 顯示，避免網頁被注入程式碼）。
  NET.panel = document.createElement("div"); // 建立面板外框。
  NET.panel.className = "rank-panel"; // 套用樣式。
  const title = document.createElement("div"); // 建立標題。
  title.className = "rank-title"; // 套用標題樣式。
  title.textContent = "🏆 排行榜（六題全對先後）"; // 標題文字。
  NET.statusLine = document.createElement("div"); // 建立連線狀態文字。
  NET.statusLine.className = "rank-status"; // 套用狀態樣式。
  NET.statusLine.textContent = NET.status; // 顯示目前狀態。
  NET.list = document.createElement("div"); // 建立排行榜清單。
  NET.list.className = "rank-list"; // 套用清單樣式。
  NET.list.textContent = "還沒有人加入，搶第一名吧！"; // 預設文字。
  NET.panel.append(title, NET.statusLine, NET.list); // 組合面板。
  if (NET.teacherKey) { // 網址有 ?teacher= 才顯示老師按鈕。
    NET.resetButton = document.createElement("button"); // 建立按鈕。
    NET.resetButton.className = "rank-reset"; // 套用按鈕樣式。
    NET.resetButton.textContent = "🔄 開新一局（清空排行榜）"; // 按鈕文字。
    NET.resetButton.addEventListener("click", teacherReset); // 按下時處理重設。
    NET.panel.append(NET.resetButton); // 加入面板。
  } // 結束老師按鈕。
  document.body.appendChild(NET.panel); // 把面板加入網頁。
} // 結束排行榜面板建立。
function setStatus(text) { // 更新連線狀態文字。
  NET.status = text; // 記錄狀態。
  if (NET.statusLine) { NET.statusLine.textContent = "● " + text; } // 更新畫面。
} // 結束狀態更新。
function renderRankBoard() { // 依排行榜資料重畫清單。
  NET.list.textContent = ""; // 清空舊內容。
  if (NET.rank.length === 0) { NET.list.textContent = "還沒有人加入，搶第一名吧！"; return; } // 沒有資料時顯示提示。
  NET.rank.slice(0, 12).forEach((r, index) => { // 最多顯示 12 位。
    const row = document.createElement("div"); // 建立一列。
    row.className = "rank-row" + (r.id === NET.myId ? " me" : ""); // 自己那一列加上醒目樣式。
    const place = document.createElement("span"); // 名次欄。
    place.className = "rank-place"; // 套用名次樣式。
    place.textContent = r.done ? (["🥇", "🥈", "🥉"][index] || String(index + 1)) : "–"; // 完成的人顯示名次，前三名顯示獎牌。
    const dot = document.createElement("span"); // 角色顏色圓點。
    dot.className = "rank-dot"; // 套用圓點樣式。
    dot.style.background = "#" + LOOK_PRESETS[clampLook(r.look)].options.shirtColor.toString(16).padStart(6, "0"); // 用角色的上衣顏色。
    const name = document.createElement("span"); // 暱稱欄。
    name.className = "rank-name"; // 套用暱稱樣式。
    name.textContent = String(r.name || "玩家").slice(0, 12) + (r.id === NET.myId ? "（你）" : ""); // 用 textContent 顯示，避免被注入程式碼。
    const score = document.createElement("span"); // 成績欄。
    score.className = "rank-score"; // 套用成績樣式。
    score.textContent = r.done ? "✓ " + formatTime(r.used) + "・一次對 " + toNumber(r.firstTry) : toNumber(r.n) + " / " + QUESTION_TOTAL; // 完成顯示用時，未完成顯示進度。
    row.append(place, dot, name, score); // 組合這一列。
    NET.list.append(row); // 加入清單。
  }); // 結束清單繪製。
} // 結束排行榜繪製。
function teacherReset() { // 老師按「開新一局」：4 秒內要再按一次才會送出，避免誤按。
  if (Date.now() - NET.resetArm > 4000) { // 第一次按。
    NET.resetArm = Date.now(); // 記錄時間。
    NET.resetButton.textContent = "確定開新一局？再按一次"; // 提示再按一次。
    setTimeout(() => { NET.resetButton.textContent = "🔄 開新一局（清空排行榜）"; }, 4000); // 4 秒後恢復文字。
    return; // 先不送出。
  } // 結束第一次按。
  NET.resetArm = 0; // 重設計時。
  NET.resetButton.textContent = "🔄 開新一局（清空排行榜）"; // 恢復文字。
  if (NET.socket) { NET.socket.emit("reset", NET.teacherKey); } // 送出重設要求與密碼（伺服器會檢查）。
} // 結束老師重設。
function showToast(text) { // 在畫面上方顯示提示訊息 3 秒。
  NET.toast = text; // 記錄訊息。
  NET.toastUntil = performance.now() + 3000; // 3 秒後消失。
} // 結束提示訊息設定。
function drawNetworkLabels(p) { // 用 p5 在其他玩家頭上畫暱稱與答題進度，並畫出提示訊息。
  NET.others.forEach((other) => { // 逐一畫其他玩家的名牌。
    const point = other.group.position.clone(); // 從玩家位置開始。
    point.y += 2.35; // 移到頭頂上方。
    point.project(camera3D); // 投影到畫面。
    if (point.z > 1) { return; } // 在攝影機後方就不畫。
    const x = (point.x + 1) / 2 * p.width; // 換算螢幕 x。
    const y = (1 - point.y) / 2 * p.height; // 換算螢幕 y。
    const label = other.name + (other.done ? " ★完成" : " " + other.n + "/" + QUESTION_TOTAL); // 名牌文字：暱稱＋進度。
    p.textSize(13); // 設定文字大小。
    p.textStyle(p.BOLD); // 使用粗體。
    const w = p.textWidth(label) + 28; // 計算名牌寬度。
    p.noStroke(); // 不畫外框。
    p.fill(38, 38, 44, 200); // 深色半透明底（和自己的白色名牌區分）。
    p.rect(x - w / 2, y - 12, w, 24, 12); // 畫出名牌。
    p.fill("#" + LOOK_PRESETS[other.look].options.shirtColor.toString(16).padStart(6, "0")); // 用角色上衣顏色畫圓點。
    p.circle(x - w / 2 + 12, y, 10); // 畫出圓點。
    p.fill(255); // 白色文字。
    p.textAlign(p.LEFT, p.CENTER); // 靠左對齊。
    p.text(label, x - w / 2 + 21, y + 1); // 畫出名牌文字。
    p.textStyle(p.NORMAL); // 恢復一般字重。
  }); // 結束名牌繪製。
  if (NET.toast && performance.now() < NET.toastUntil) { // 有提示訊息時畫在畫面上方。
    p.textSize(16); // 設定文字大小。
    const w = p.textWidth(NET.toast) + 40; // 計算寬度。
    p.noStroke(); // 不畫外框。
    p.fill(38, 38, 44, 220); // 深色底。
    p.rect(p.width / 2 - w / 2, 18, w, 38, 19); // 畫出提示框。
    p.fill(255); // 白色文字。
    p.textAlign(p.CENTER, p.CENTER); // 置中。
    p.text(NET.toast, p.width / 2, 37); // 畫出訊息。
  } // 結束提示訊息。
} // 結束連線相關繪製。
