"use strict"; // 使用嚴格模式，讓常見錯誤更早被發現。
const path = require("path"); // 載入 Node.js 內建的路徑工具，用來組出 public 資料夾的位置。
const http = require("http"); // 載入 Node.js 內建的 HTTP 模組，讓 express 和 socket.io 共用同一個伺服器。
const crypto = require("crypto"); // 載入 Node.js 內建的加密模組，用來安全地比對老師密碼。
const express = require("express"); // 載入 express，負責提供網頁檔案。
const { Server } = require("socket.io"); // 載入 socket.io 的伺服器類別，負責即時連線。

const PORT = Number(process.env.PORT) || 3000; // 埠號：使用環境變數 PORT，沒有設定就用 3000。
const TEACHER_KEY = process.env.TEACHER_KEY || ""; // 老師密碼：使用環境變數 TEACHER_KEY，沒有設定就無法重設。
const ALLOW_ORIGINS = (process.env.ALLOW_ORIGIN || "") // 允許跨網域連線的網址（例如 GitHub Pages），可用逗號分隔多個。
  .split(",") // 依逗號切開成多個網址。
  .map((origin) => origin.trim().replace(/\/+$/, "")) // 去掉前後空白與結尾的斜線。
  .filter((origin) => origin.length > 0); // 去掉空字串。

const QUESTION_COUNT = 6; // 一局共有 6 題，全部答對才算完成。
const MAX_NAME_LENGTH = 12; // 暱稱最多 12 個字。
const CHARACTER_COUNT = 8; // 角色編號可用 0 到 7，共 8 種。
const WORLD = { minX: -14, maxX: 14, minZ: -11, maxZ: 15 }; // 地圖範圍：玩家座標必須在這個範圍內。
const BROADCAST_INTERVAL = 100; // 每 100 毫秒（0.1 秒）廣播一次所有玩家位置。
const MIN_MOVE_INTERVAL = 30; // 同一位玩家兩次 move 之間至少間隔 30 毫秒，避免灌爆伺服器。
const MAX_RESET_TRIES = 5; // 每條連線最多只能猜錯 5 次老師密碼。

const app = express(); // 建立 express 應用程式。
app.use(express.static(path.join(__dirname, "public"))); // 提供 public 資料夾裡的網頁、程式與圖片。
const server = http.createServer(app); // 用 express 建立 HTTP 伺服器。

const io = new Server(server, { // 建立 socket.io 伺服器並掛在同一個 HTTP 伺服器上。
  cors: ALLOW_ORIGINS.length > 0 ? { origin: ALLOW_ORIGINS, methods: ["GET", "POST"] } : undefined, // 有設定 ALLOW_ORIGIN 時才允許那些網址跨網域連線。
  maxHttpBufferSize: 10000 // 單一訊息最大 10 KB，避免有人送超大資料。
}); // 結束 socket.io 設定。

const players = new Map(); // 用 Map 儲存所有在線玩家，鍵是連線 id。
let finishers = []; // 本局完成全部題目的玩家清單（依完成順序排列）。
let round = 1; // 目前是第幾局。
let roundStart = Date.now(); // 本局開始的伺服器時間。

function cleanName(value) { // 檢查並整理暱稱。
  if (typeof value !== "string") { return "玩家"; } // 不是文字就用預設暱稱。
  const text = value.replace(/[\u0000-\u001f\u007f<>]/g, "").trim(); // 去掉控制字元和角括號，並去掉前後空白。
  const limited = Array.from(text).slice(0, MAX_NAME_LENGTH).join(""); // 以「字」為單位截成最多 12 個字（中文、表情符號都算一個字）。
  return limited.length > 0 ? limited : "玩家"; // 空白暱稱改用預設值。
} // 結束暱稱整理。

function cleanInteger(value, min, max, fallback) { // 檢查整數是否在範圍內。
  const number = Number(value); // 轉成數字。
  if (!Number.isInteger(number)) { return fallback; } // 不是整數就用預設值。
  return Math.min(max, Math.max(min, number)); // 超出範圍就拉回最小或最大值。
} // 結束整數檢查。

function cleanNumber(value, min, max) { // 檢查小數是否為有效數字並限制範圍。
  const number = Number(value); // 轉成數字。
  if (!Number.isFinite(number)) { return null; } // NaN 或無限大都視為無效。
  return Math.min(max, Math.max(min, number)); // 超出範圍就拉回邊界。
} // 結束數字檢查。

function cleanHeading(value) { // 檢查面向角度（弧度）。
  const number = Number(value); // 轉成數字。
  if (!Number.isFinite(number)) { return null; } // 無效數字就不接受。
  return Math.atan2(Math.sin(number), Math.cos(number)); // 換算到 -π 到 π 之間。
} // 結束面向檢查。

function safeEqual(a, b) { // 用固定時間比對兩段文字，避免被用回應時間猜密碼。
  const hashA = crypto.createHash("sha256").update(String(a)).digest(); // 把第一段文字轉成固定長度的雜湊值。
  const hashB = crypto.createHash("sha256").update(String(b)).digest(); // 把第二段文字轉成固定長度的雜湊值。
  return crypto.timingSafeEqual(hashA, hashB); // 以固定時間比對兩個雜湊值。
} // 結束安全比對。

function reply(callback, data) { // 如果用戶端有附回呼函式，就把結果回傳給它。
  if (typeof callback === "function") { callback(data); } // 確認是函式才呼叫。
} // 結束回覆。

function buildRank() { // 整理排行榜資料。
  const playing = Array.from(players.values()) // 取出所有在線玩家。
    .filter((player) => player.joined && player.finishedAt === null) // 只留下已加入、還沒完成的玩家。
    .map((player) => ({ name: player.name, character: player.character, correct: player.correct, firstTry: player.firstTry })) // 只公開需要的欄位。
    .sort((a, b) => b.correct - a.correct || b.firstTry - a.firstTry); // 答對多的排前面，同分時第一次就答對多的排前面。
  return { round: round, questionCount: QUESTION_COUNT, finished: finishers, playing: playing }; // 回傳本局排行榜。
} // 結束排行榜整理。

function broadcastRank() { // 排行榜有變化時廣播給所有人。
  io.emit("rank", buildRank()); // 送出 rank 事件。
} // 結束排行榜廣播。

io.on("connection", (socket) => { // 有新的連線進來。
  players.set(socket.id, { // 先為這條連線建立一筆玩家資料（還沒 join 前不會出現在地圖上）。
    id: socket.id, // 玩家 id（使用連線 id）。
    joined: false, // 是否已送出 join。
    name: "玩家", // 暱稱。
    character: 0, // 角色編號。
    x: 0, // x 座標。
    z: 0, // z 座標。
    heading: 0, // 面向角度。
    correct: 0, // 答對題數。
    firstTry: 0, // 第一次就答對的題數。
    startedAt: Date.now(), // 開始作答的伺服器時間（用來計算用時）。
    finishedAt: null, // 完成全部題目的伺服器時間。
    lastMoveAt: 0, // 上一次接受 move 的時間。
    resetTries: 0 // 猜錯老師密碼的次數。
  }); // 結束玩家資料建立。

  socket.on("join", (data, callback) => { // 玩家送出 join（暱稱、角色編號）。
    const player = players.get(socket.id); // 取得這條連線的玩家資料。
    if (!player || typeof data !== "object" || data === null) { reply(callback, { ok: false, message: "資料格式錯誤" }); return; } // 資料不是物件就拒絕。
    player.name = cleanName(data.name); // 檢查並設定暱稱（最多 12 個字）。
    player.character = cleanInteger(data.character, 0, CHARACTER_COUNT - 1, 0); // 檢查並設定角色編號。
    if (!player.joined) { player.startedAt = Date.now(); } // 第一次加入時，以伺服器時間開始計時。
    player.joined = true; // 標記已加入。
    reply(callback, { ok: true, id: socket.id, name: player.name, character: player.character, round: round, questionCount: QUESTION_COUNT, serverTime: Date.now() }); // 回傳加入結果（包含整理後的暱稱）。
    broadcastRank(); // 有新玩家加入，排行榜跟著更新。
  }); // 結束 join 處理。

  socket.on("move", (data) => { // 玩家送出 move（x、z、面向）。
    const player = players.get(socket.id); // 取得玩家資料。
    if (!player || !player.joined || typeof data !== "object" || data === null) { return; } // 還沒加入或資料錯誤就忽略。
    const now = Date.now(); // 取得目前伺服器時間。
    if (now - player.lastMoveAt < MIN_MOVE_INTERVAL) { return; } // 送太快就忽略這一次。
    const x = cleanNumber(data.x, WORLD.minX, WORLD.maxX); // 檢查 x 座標範圍。
    const z = cleanNumber(data.z, WORLD.minZ, WORLD.maxZ); // 檢查 z 座標範圍。
    const heading = cleanHeading(data.heading); // 檢查面向角度。
    if (x === null || z === null || heading === null) { return; } // 有任何無效數字就整筆忽略。
    player.x = x; // 更新 x 座標。
    player.z = z; // 更新 z 座標。
    player.heading = heading; // 更新面向。
    player.lastMoveAt = now; // 記錄這次更新的時間。
  }); // 結束 move 處理。

  socket.on("progress", (data, callback) => { // 玩家送出 progress（答對題數、第一次就答對題數）。
    const player = players.get(socket.id); // 取得玩家資料。
    if (!player || !player.joined || typeof data !== "object" || data === null) { reply(callback, { ok: false, message: "請先加入遊戲" }); return; } // 還沒加入就拒絕。
    if (player.finishedAt !== null) { reply(callback, { ok: true, finished: true }); return; } // 已經完成的玩家不再更新。
    const correct = Number(data.correct); // 取出答對題數。
    const firstTry = Number(data.firstTry); // 取出第一次就答對的題數。
    if (!Number.isInteger(correct) || correct < 0 || correct > QUESTION_COUNT) { reply(callback, { ok: false, message: "答對題數必須是 0 到 " + QUESTION_COUNT + " 的整數" }); return; } // 答對題數超出範圍就整筆拒絕（分數不自動修正，避免被灌分）。
    if (!Number.isInteger(firstTry) || firstTry < 0 || firstTry > correct) { reply(callback, { ok: false, message: "第一次就答對的題數必須在 0 到答對題數之間" }); return; } // 第一次就答對的題數不能超過答對題數。
    if (correct < player.correct || firstTry < player.firstTry) { reply(callback, { ok: false, message: "進度不能倒退" }); return; } // 進度只能增加，不能減少。
    const changed = correct !== player.correct || firstTry !== player.firstTry; // 檢查進度是否有變化。
    player.correct = correct; // 更新答對題數。
    player.firstTry = firstTry; // 更新第一次就答對的題數。
    if (player.correct === QUESTION_COUNT) { // 六題全對。
      player.finishedAt = Date.now(); // 用伺服器時間記下完成時間。
      finishers.push({ // 加入完成名單（陣列順序就是完成順序）。
        order: finishers.length + 1, // 完成名次。
        name: player.name, // 暱稱。
        character: player.character, // 角色編號。
        firstTry: player.firstTry, // 第一次就答對的題數。
        timeMs: player.finishedAt - player.startedAt, // 用時（毫秒），全部以伺服器時間計算。
        finishedAt: player.finishedAt // 完成的伺服器時間。
      }); // 結束完成紀錄。
    } // 結束完成判斷。
    reply(callback, { ok: true, correct: player.correct, firstTry: player.firstTry, finished: player.finishedAt !== null }); // 回傳整理後的進度。
    if (changed) { broadcastRank(); } // 進度有變化才廣播排行榜。
  }); // 結束 progress 處理。

  socket.on("reset", (data, callback) => { // 老師送出 reset 並附上密碼。
    const player = players.get(socket.id); // 取得這條連線的資料。
    if (!player) { return; } // 找不到連線資料就忽略。
    if (!TEACHER_KEY) { reply(callback, { ok: false, message: "伺服器沒有設定 TEACHER_KEY，無法重設" }); return; } // 沒設定密碼時一律不能重設。
    if (player.resetTries >= MAX_RESET_TRIES) { reply(callback, { ok: false, message: "密碼錯誤次數太多" }); return; } // 猜錯太多次就鎖住。
    const key = data && typeof data.key === "string" ? data.key.slice(0, 100) : ""; // 取出密碼（最多 100 字）。
    if (!safeEqual(key, TEACHER_KEY)) { player.resetTries += 1; reply(callback, { ok: false, message: "密碼錯誤" }); return; } // 密碼錯誤就拒絕並記錄次數。
    round += 1; // 開新一局。
    roundStart = Date.now(); // 記錄新一局的開始時間。
    finishers = []; // 清空完成名單。
    players.forEach((each) => { // 重設每位在線玩家的進度。
      each.correct = 0; // 答對題數歸零。
      each.firstTry = 0; // 第一次就答對題數歸零。
      each.finishedAt = null; // 清除完成時間。
      each.startedAt = roundStart; // 從新一局開始重新計時。
    }); // 結束玩家重設。
    reply(callback, { ok: true, round: round }); // 回覆老師重設成功。
    io.emit("reset", { round: round, serverTime: roundStart }); // 通知所有人開新一局（用戶端要清空自己的答題狀態）。
    broadcastRank(); // 廣播清空後的排行榜。
  }); // 結束 reset 處理。

  socket.on("disconnect", () => { // 玩家離線。
    const player = players.get(socket.id); // 取得玩家資料。
    players.delete(socket.id); // 從在線名單移除。
    io.emit("leave", { id: socket.id }); // 通知大家這位玩家離開了。
    if (player && player.joined) { broadcastRank(); } // 已加入的玩家離開時，更新排行榜的進行中名單。
  }); // 結束離線處理。
}); // 結束連線處理。

setInterval(() => { // 每 0.1 秒執行一次。
  const list = []; // 準備要廣播的玩家位置清單。
  players.forEach((player) => { // 逐一檢查玩家。
    if (!player.joined) { return; } // 還沒加入的連線不出現在地圖上。
    list.push({ id: player.id, name: player.name, character: player.character, x: Math.round(player.x * 100) / 100, z: Math.round(player.z * 100) / 100, heading: Math.round(player.heading * 1000) / 1000 }); // 位置取到小數兩位，減少傳輸量。
  }); // 結束玩家整理。
  if (list.length > 0) { io.emit("players", { serverTime: Date.now(), players: list }); } // 有玩家時才廣播所有人的位置。
}, BROADCAST_INTERVAL); // 設定廣播間隔。

server.listen(PORT, () => { // 啟動伺服器並開始監聽埠號。
  console.log("浮島公園多人伺服器已啟動：http://localhost:" + PORT); // 顯示網址。
  console.log("允許跨網域：" + (ALLOW_ORIGINS.length > 0 ? ALLOW_ORIGINS.join(", ") : "（未設定，只允許同網域）")); // 顯示跨網域設定。
  console.log("老師重設：" + (TEACHER_KEY ? "已設定密碼" : "未設定 TEACHER_KEY，無法重設")); // 顯示是否可以重設。
}); // 結束啟動。
