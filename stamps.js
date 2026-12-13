const STAMP_RADIUS = 0.82; // 設定答題圓圈的半徑，角色走進這個範圍就會出題。
const STAMP_POINTS = [ // 設定 6 個答題點的名稱、位置與數學選擇題（answer 是正確選項的索引，從 0 開始）。
  { name: "耶誕廣場", x: -8, z: -5, question: "耶誕廣場掛了 3 排燈串，每排 8 顆燈，再加上 6 顆星星燈，一共有幾顆燈？", options: ["26", "30", "33", "42"], answer: 1 }, // 第一座平台中央。
  { name: "星光橋", x: 0, z: -5, question: "星光橋長 16 公尺，從頭到尾每 2 公尺掛一個鈴鐺（兩端都要掛），共要幾個？", options: ["16", "8", "17", "9"], answer: 3 }, // 第一座橋中央。
  { name: "薑餅屋島", x: 8, z: -5, question: "薑餅屋島是邊長 9 公尺的正方形，它的周長是多少公尺？", options: ["36", "18", "81", "27"], answer: 0 }, // 第二座平台中央。
  { name: "馴鹿橋", x: 4, z: 2, question: "馴鹿早上跑了 1/2 公里，下午跑了 1/3 公里，一共跑了幾公里？", options: ["2/5", "1/6", "2/3", "5/6"], answer: 3 }, // 第二座橋中央。
  { name: "禮物庭園", x: 0, z: 9, question: "庭園有 4 種顏色的耶誕樹，每種 5 棵，後來又種了 7 棵，現在共有幾棵？", options: ["20", "35", "27", "16"], answer: 2 }, // 第三座平台中央。
  { name: "雪人橋", x: -4, z: 2, question: "耶誕老人有 48 份禮物，平均分給 6 戶人家，每戶可以拿到幾份？", options: ["6", "8", "9", "12"], answer: 1 } // 第三座橋中央（第 6 題）。
]; // 結束答題點設定。
let stampRings = []; // 儲存每個答題點在 3D 場景中的圓圈。
let stampLabelRects = []; // 儲存每個標籤在螢幕上的範圍，用來判斷有沒有點到。
let activeStampIndex = -1; // 記錄玩家目前站在哪個答題點裡（-1 表示不在任何圓圈內）。
let quizIndex = -1; // 記錄目前顯示的是哪一題（-1 表示沒有顯示題目）。
let stampCompleteTime = null; // 記錄全部答對的時間，用來顯示完成訊息。
let quizPanel; // 儲存題目面板。
let quizTitle; // 儲存題目面板的地點標題。
let quizQuestion; // 儲存題目文字。
let quizButtons = []; // 儲存四個選項按鈕。
let quizFeedback; // 儲存答對或答錯的提示文字。
const STAMP_ORANGE = 0xff7a45; // 設定圓圈的橘色。
function createStampPoints() { // 在地面上建立 5 個答題圓圈：未答對是空心，答對後變實心。
  STAMP_POINTS.forEach((point) => { // 逐一建立答題點。
    point.solved = false; // 一開始都還沒答對。
    point.wrong = false; // 記錄是否答錯過（答對前左上角顯示打叉）。
    point.solvedAt = 0; // 記錄答對的時間，用來做彈跳動畫。
    const group = new THREE.Group(); // 建立答題點群組。
    group.position.set(point.x, DECK_TOP + 0.015, point.z); // 貼在步道或橋面上方一點點。
    scene3D.add(group); // 將答題點加入場景。
    const ring = new THREE.Mesh(new THREE.RingGeometry(STAMP_RADIUS - 0.13, STAMP_RADIUS, 40), new THREE.MeshBasicMaterial({ color: STAMP_ORANGE, side: THREE.DoubleSide })); // 建立空心的橘色圓圈。
    ring.rotation.x = -Math.PI / 2; // 讓圓圈平躺在地面上。
    group.add(ring); // 將圓圈加入群組。
    const disc = new THREE.Mesh(new THREE.CircleGeometry(STAMP_RADIUS, 40), new THREE.MeshBasicMaterial({ color: STAMP_ORANGE })); // 建立答對後顯示的實心橘色圓形。
    disc.rotation.x = -Math.PI / 2; // 讓實心圓平躺在地面上。
    disc.position.y = 0.005; // 略高於圓圈外框，避免閃爍。
    disc.visible = false; // 答對前先隱藏。
    group.add(disc); // 將實心圓加入群組。
    stampRings.push({ group: group, ring: ring, disc: disc }); // 記錄圓圈以便之後切換。
  }); // 結束答題點建立。
} // 結束答題點建立程序。
function createQuizPanel(p) { // 用 p5 的 DOM 元件建立題目面板（含四個選項按鈕）。
  quizPanel = p.createDiv(); // 建立面板外框。
  quizPanel.addClass("quiz-panel"); // 套用面板樣式。
  quizTitle = p.createDiv("").addClass("quiz-title").parent(quizPanel); // 建立地點標題。
  quizQuestion = p.createDiv("").addClass("quiz-question").parent(quizPanel); // 建立題目文字。
  const grid = p.createDiv().addClass("quiz-options").parent(quizPanel); // 建立放選項的格子。
  for (let i = 0; i < 4; i += 1) { // 建立四個選項按鈕。
    const button = p.createButton("").addClass("quiz-option").parent(grid); // 建立選項按鈕。
    button.mousePressed(() => answerQuiz(i)); // 按下時檢查答案。
    quizButtons.push(button); // 記錄按鈕。
  } // 結束選項建立。
  quizFeedback = p.createDiv("").addClass("quiz-feedback").parent(quizPanel); // 建立答對或答錯的提示。
  quizPanel.hide(); // 一開始先隱藏。
} // 結束題目面板建立程序。
function showQuiz(index) { // 顯示某個答題點的題目。
  const point = STAMP_POINTS[index]; // 取得答題點資料。
  quizIndex = index; // 記錄目前的題目。
  quizTitle.html((index + 1) + ". " + point.name); // 顯示地點名稱。
  quizQuestion.html(point.question); // 顯示題目。
  quizButtons.forEach((button, i) => { // 重設四個選項按鈕。
    button.html(["A", "B", "C", "D"][i] + ". " + point.options[i]); // 顯示選項文字。
    button.removeClass("correct"); // 清除答對樣式。
    button.removeClass("wrong"); // 清除答錯樣式。
    button.removeAttribute("disabled"); // 讓按鈕可以再按。
  }); // 結束按鈕重設。
  quizFeedback.html("請選出正確答案"); // 顯示作答提示。
  quizFeedback.removeClass("wrong"); // 清除答錯樣式。
  quizFeedback.removeClass("correct"); // 清除答對樣式。
  quizPanel.show(); // 顯示題目面板。
} // 結束出題程序。
function hideQuiz() { // 收起題目面板。
  quizIndex = -1; // 標記目前沒有題目。
  quizPanel.hide(); // 隱藏面板。
} // 結束收起題目程序。
function answerQuiz(choice) { // 玩家按下選項時檢查答案。
  if (quizIndex < 0) { return; } // 沒有題目時不處理。
  const point = STAMP_POINTS[quizIndex]; // 取得目前題目。
  if (point.solved) { return; } // 已經答對就不再處理。
  if (choice === point.answer) { // 答對了。
    point.solved = true; // 標記答對。
    point.solvedAt = performance.now(); // 記錄答對時間。
    stampRings[quizIndex].disc.visible = true; // 地上的圓圈變成實心橘色。
    quizButtons[choice].addClass("correct"); // 正確選項變綠色。
    quizButtons[choice].html("✓ " + quizButtons[choice].html()); // 在正確選項前加上打勾。
    quizButtons.forEach((button) => button.attribute("disabled", "")); // 答對後鎖住所有按鈕。
    quizFeedback.html("✓ 答對了！"); // 顯示答對提示。
    quizFeedback.removeClass("wrong"); // 清除答錯樣式。
    quizFeedback.addClass("correct"); // 套用答對樣式。
    if (getStampCount() === STAMP_POINTS.length && stampCompleteTime === null) { stampCompleteTime = performance.now(); } // 全部答對時記錄完成時間。
    sendProgress(); // 把答對題數與第一次就答對的題數送到伺服器。
    const answered = quizIndex; // 記住剛答對的是哪一題。
    setTimeout(() => { if (quizIndex === answered) { hideQuiz(); } }, 1400); // 1.4 秒後自動收起題目。
  } else { // 答錯了。
    point.wrong = true; // 標記答錯過，左上角顯示打叉。
    quizButtons[choice].addClass("wrong"); // 錯誤選項變紅色。
    quizButtons[choice].html("✗ " + ["A", "B", "C", "D"][choice] + ". " + point.options[choice]); // 在錯誤選項前加上打叉。
    quizButtons[choice].attribute("disabled", ""); // 這個選項不能再按。
    quizFeedback.html("✗ 答錯了，再試一次！"); // 顯示答錯提示。
    quizFeedback.removeClass("correct"); // 清除答對樣式。
    quizFeedback.addClass("wrong"); // 套用答錯樣式。
  } // 結束答案判斷。
} // 結束作答程序。
function updateStampPoints(p) { // 每格檢查玩家是否走進圓圈，並更新圓圈動畫。
  const now = performance.now(); // 取得目前時間（毫秒）。
  const previous = activeStampIndex; // 記錄上一格所在的答題點。
  activeStampIndex = -1; // 先假設玩家不在任何圓圈內。
  STAMP_POINTS.forEach((point, index) => { // 逐一檢查答題點。
    if (player && Math.hypot(player.group.position.x - point.x, player.group.position.z - point.z) <= STAMP_RADIUS) { activeStampIndex = index; } // 玩家站在圓圈內。
    const visual = stampRings[index]; // 取得這個點的 3D 圓圈。
    const scale = point.solved ? 1 + 0.35 * Math.exp(-(now - point.solvedAt) / 160) : 1 + Math.sin(now / 300 + index) * 0.06; // 答對時彈一下，未答對時輕輕呼吸。
    visual.group.scale.set(scale, 1, scale); // 套用圓圈大小。
  }); // 結束答題點檢查。
  if (activeStampIndex !== previous) { // 玩家走進或走出圓圈。
    if (activeStampIndex >= 0 && !STAMP_POINTS[activeStampIndex].solved) { showQuiz(activeStampIndex); } // 走進還沒答對的圓圈就出題。
    else if (quizIndex >= 0 && !(quizIndex === activeStampIndex)) { hideQuiz(); } // 走出圓圈就收起題目。
  } // 結束進出判斷。
} // 結束答題點更新程序。
function getFirstTryCount() { // 計算第一次就答對（沒答錯過）的題數。
  return STAMP_POINTS.filter((point) => point.solved && !point.wrong).length; // 答對而且沒答錯過才算。
} // 結束第一次答對數量計算。
function resetQuizState() { // 老師開新一局時，清空所有答題狀態。
  STAMP_POINTS.forEach((point, index) => { // 逐題重設。
    point.solved = false; // 清除答對狀態。
    point.wrong = false; // 清除答錯紀錄。
    stampRings[index].disc.visible = false; // 地上的圓圈變回空心。
  }); // 結束逐題重設。
  stampCompleteTime = null; // 清除完成時間。
  hideQuiz(); // 收起題目面板。
} // 結束答題狀態重設程序。
function getStampCount() { // 計算已經答對幾題。
  return STAMP_POINTS.filter((point) => point.solved).length; // 回傳答對數量。
} // 結束答對數量計算。
function drawStampLabels(p) { // 用 p5 在每個答題點上方畫白色膠囊標籤，回傳滑鼠是否停在標籤上。
  stampLabelRects = []; // 清空上一格的標籤範圍。
  const labels = STAMP_POINTS.map((point, index) => { // 計算每個標籤在螢幕上的位置。
    const isActive = index === activeStampIndex; // 玩家是否正站在這個圓圈裡。
    const projected = new THREE.Vector3(point.x, DECK_TOP + (isActive ? 3.1 : 1.7), point.z).project(camera3D); // 平常放在圓圈上方；玩家站在裡面時移到頭頂之上，避免和暱稱重疊。
    const lift = isActive ? 16 : 0; // 再往上留一點空間。
    return { index: index, x: (projected.x + 1) / 2 * p.width, y: (1 - projected.y) / 2 * p.height - lift, depth: projected.z }; // 換算成螢幕座標並保留深度。
  }).filter((label) => label.depth < 1).sort((a, b) => b.depth - a.depth); // 去掉攝影機後方的標籤，並先畫遠的、後畫近的。
  p.textFont("Microsoft JhengHei, Noto Sans TC, sans-serif"); // 使用中文字型。
  p.textSize(14); // 設定標籤文字大小。
  p.textStyle(p.BOLD); // 使用粗體。
  let hovering = false; // 記錄滑鼠是否停在某個標籤上。
  labels.forEach((label) => { // 逐一畫出標籤。
    const point = STAMP_POINTS[label.index]; // 取得答題點資料。
    const boxHeight = 30; // 設定膠囊高度。
    const boxWidth = p.textWidth(point.name) + 52; // 依名稱長度決定膠囊寬度（左側留給編號圓點）。
    const left = label.x - boxWidth / 2; // 計算膠囊左邊位置。
    const top = label.y - boxHeight / 2; // 計算膠囊上方位置。
    const isHover = p.mouseX >= left && p.mouseX <= left + boxWidth && p.mouseY >= top && p.mouseY <= top + boxHeight; // 判斷滑鼠是否在膠囊上。
    if (isHover) { hovering = true; } // 記錄有標籤被滑鼠停留。
    p.stroke(255); // 設定指向線顏色。
    p.strokeWeight(2); // 設定指向線粗細。
    p.line(label.x, top + boxHeight, label.x, top + boxHeight + 10); // 畫一小段往下指向圓圈的線。
    p.noStroke(); // 膠囊本身不畫外框。
    p.fill(0, 0, 0, 40); // 設定淡淡的陰影。
    p.rect(left + 1, top + 3, boxWidth, boxHeight, boxHeight / 2); // 畫膠囊陰影。
    p.fill(255, 255, 255, isHover ? 255 : 235); // 白色膠囊，滑鼠停留時更亮。
    p.rect(left, top, boxWidth, boxHeight, boxHeight / 2); // 畫出白色膠囊。
    if (point.solved) { p.fill(255, 122, 69); p.noStroke(); } else { p.fill(255); p.stroke(255, 122, 69); p.strokeWeight(2); } // 答對是實心橘色，未答對是空心橘框（與地上的圓圈一致）。
    p.circle(left + 16, label.y, 21); // 畫左側的編號圓點。
    p.noStroke(); // 文字不畫外框。
    p.fill(point.solved ? 255 : p.color(255, 122, 69)); // 設定編號文字顏色。
    p.textAlign(p.CENTER, p.CENTER); // 編號置中。
    p.text(point.solved ? "✓" : label.index + 1, left + 16, label.y + 1); // 未答對顯示編號，答對顯示勾勾。
    p.fill(40, 52, 60); // 設定名稱文字顏色。
    p.textAlign(p.LEFT, p.CENTER); // 名稱靠左對齊。
    p.text(point.name, left + 33, label.y + 1); // 畫出答題點名稱。
    stampLabelRects.push({ index: label.index, left: left, top: top, right: left + boxWidth, bottom: top + boxHeight }); // 記錄標籤範圍以便判斷點擊。
  }); // 結束標籤繪製。
  p.textStyle(p.NORMAL); // 恢復一般字重。
  return hovering; // 回傳滑鼠是否停在標籤上。
} // 結束標籤繪製程序。
function findStampLabelAt(x, y) { // 找出螢幕座標 (x, y) 點到的是哪個標籤。
  for (let i = stampLabelRects.length - 1; i >= 0; i -= 1) { // 從最上層（最近的）標籤開始檢查。
    const rectInfo = stampLabelRects[i]; // 取得標籤範圍。
    if (x >= rectInfo.left && x <= rectInfo.right && y >= rectInfo.top && y <= rectInfo.bottom) { return rectInfo.index; } // 點在範圍內就回傳編號。
  } // 結束標籤檢查。
  return -1; // 沒點到任何標籤。
} // 結束標籤點擊判斷程序。
function drawStampProgress(p) { // 在左上角畫出答題進度：答對打勾、答錯打叉、未作答顯示編號。
  const count = getStampCount(); // 取得答對數量。
  p.noStroke(); // 不畫外框。
  p.fill(255, 255, 255, 235); // 設定白色底。
  p.rect(16, 16, 250, 70, 14); // 畫出進度卡片。
  p.fill(40, 52, 60); // 設定文字顏色。
  p.textAlign(p.LEFT, p.TOP); // 文字靠左上對齊。
  p.textSize(15); // 設定文字大小。
  p.textStyle(p.BOLD); // 使用粗體。
  p.text(count === STAMP_POINTS.length ? "全部答對！" : "答題進度 " + count + " / " + STAMP_POINTS.length, 30, 26); // 顯示進度文字。
  p.textStyle(p.NORMAL); // 恢復一般字重。
  STAMP_POINTS.forEach((point, index) => { // 逐一畫出每題的小圓點。
    const cx = 42 + index * 37; // 計算圓點位置。
    let mark = String(index + 1); // 預設顯示題號。
    if (point.solved) { p.fill(255, 122, 69); p.noStroke(); mark = "✓"; } // 答對：橘色實心加打勾。
    else if (point.wrong) { p.fill(229, 72, 77); p.noStroke(); mark = "✗"; } // 答錯過：紅色實心加打叉。
    else { p.noFill(); p.stroke(255, 122, 69); p.strokeWeight(2); } // 未作答：橘色空心。
    p.circle(cx, 64, 24); // 畫出圓點。
    p.noStroke(); // 文字不畫外框。
    p.fill(point.solved || point.wrong ? 255 : p.color(255, 122, 69)); // 設定符號顏色。
    p.textAlign(p.CENTER, p.CENTER); // 符號置中。
    p.textSize(13); // 設定符號大小。
    p.text(mark, cx, 65); // 畫出打勾、打叉或題號。
  }); // 結束圓點繪製。
} // 結束進度繪製程序。
function drawStampInfo(p) { // 站在已答對的圓圈裡時，在畫面下方顯示題目與正確答案。
  if (activeStampIndex < 0 || quizIndex >= 0) { return; } // 不在圓圈內或題目面板正在顯示時不畫。
  const point = STAMP_POINTS[activeStampIndex]; // 取得目前所在的答題點。
  if (!point.solved) { return; } // 還沒答對時由題目面板負責。
  const boxWidth = Math.min(520, p.width - 32); // 設定提示框寬度。
  const left = (p.width - boxWidth) / 2; // 讓提示框水平置中。
  const top = p.height - 104; // 放在畫面下方。
  p.noStroke(); // 不畫外框。
  p.fill(255, 255, 255, 240); // 設定白色底。
  p.rect(left, top, boxWidth, 84, 16); // 畫出提示框（高度可放兩行題目）。
  p.fill(255, 122, 69); // 設定橘色。
  p.textAlign(p.LEFT, p.TOP); // 文字靠左上對齊。
  p.textSize(15); // 設定標題大小。
  p.textStyle(p.BOLD); // 使用粗體。
  p.text("✓ " + (activeStampIndex + 1) + ". " + point.name + "　已答對", left + 20, top + 12); // 顯示已答對。
  p.textStyle(p.NORMAL); // 恢復一般字重。
  p.fill(70, 84, 92); // 設定說明文字顏色。
  p.textSize(13); // 設定說明文字大小。
  p.text(point.question + "　答案：" + point.options[point.answer], left + 20, top + 36, boxWidth - 40, 44); // 顯示題目與正確答案（自動換行）。
} // 結束已答對提示繪製程序。
function drawStampComplete(p) { // 全部答對後在畫面中央顯示完成訊息 6 秒。
  if (stampCompleteTime === null) { return; } // 還沒全部答對就不顯示。
  const elapsed = performance.now() - stampCompleteTime; // 計算完成後經過的時間。
  if (elapsed > 6000) { return; } // 6 秒後收起完成訊息。
  const alpha = Math.min(1, elapsed / 300, (6000 - elapsed) / 500); // 淡入淡出的透明度。
  const popScale = 1 + 0.15 * Math.exp(-elapsed / 150); // 出現時稍微彈一下。
  p.push(); // 保存目前的繪圖設定。
  p.translate(p.width / 2, p.height * 0.38); // 把原點移到畫面中央偏上。
  p.scale(popScale); // 套用彈跳大小。
  p.noStroke(); // 不畫外框。
  p.fill(255, 255, 255, 245 * alpha); // 設定白色底。
  p.rect(-210, -62, 420, 124, 22); // 畫出完成卡片。
  p.fill(255, 122, 69, 255 * alpha); // 設定橘色。
  p.textAlign(p.CENTER, p.CENTER); // 文字置中。
  p.textSize(26); // 設定標題大小。
  p.textStyle(p.BOLD); // 使用粗體。
  p.text("★ 全部答對 ★", 0, -22); // 顯示完成標題。
  p.textStyle(p.NORMAL); // 恢復一般字重。
  p.fill(40, 52, 60, 255 * alpha); // 設定文字顏色。
  p.textSize(16); // 設定文字大小。
  const myRank = getMyRank(); // 取得伺服器排行榜上的名次（離線時為 null）。
  p.text("恭喜 " + (player ? player.nickname : "玩家") + " 答對全部 " + STAMP_POINTS.length + " 題！" + (myRank ? "排行榜第 " + myRank + " 名" : ""), 0, 22); // 顯示恭喜訊息與名次。
  p.pop(); // 恢復原本的繪圖設定。
} // 結束完成訊息繪製程序。
