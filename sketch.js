let gameStarted = false; // 記錄玩家是否已經建立角色開始遊戲。
const sketch = new p5((p) => { // 以 p5.js 實例模式建立主迴圈，所有 p5 功能都透過 p 呼叫。
  let isDraggingCamera = false; // 記錄是否正在用左鍵拖曳旋轉攝影機。
  let pressX = 0; // 記錄滑鼠按下時的 x 座標，用來分辨「點擊」和「拖曳」。
  let pressY = 0; // 記錄滑鼠按下時的 y 座標。
  let dragAmount = 0; // 累計這次按下後滑鼠移動的距離。
  let settingPanel; // 儲存角色設定面板。
  let nicknameInput; // 儲存暱稱輸入框。
  let lookSelect; // 儲存角色選單（角色編號 0～5，其他玩家看到的就是這個角色）。
  let shirtPicker; // 儲存上衣顏色選擇器。
  let hairPicker; // 儲存頭髮顏色選擇器。
  let hatCheckbox; // 儲存「戴帽子」勾選框。
  let backpackCheckbox; // 儲存「背背包」勾選框。
  let petCheckbox; // 儲存「帶寵物」勾選框。
  let editButton; // 儲存「編輯角色」按鈕。
  let settingVisible = true; // 記錄角色設定面板是否打開。
  p.setup = () => { // 初始化 p5.js 畫布、3D 場景與角色設定面板。
    p.createCanvas(p.windowWidth, p.windowHeight); // 建立填滿視窗的透明 2D 畫布（畫標籤與介面）。
    p.clear(); // 清除畫布背景以顯示下方的 three.js 場景。
    createScene3D(); // 建立水面、平台、造景與行人。
    createStampPoints(); // 在地圖上建立 5 個答題點。
    createQuizPanel(p); // 建立數學選擇題面板。
    window.addEventListener("wheel", handleSceneZoom, { passive: false }); // 接收滾輪縮放操作。
    document.body.style.cursor = "grab"; // 提示使用者可以拖曳旋轉場景。
    createSettingPanel(); // 建立玩家角色設定面板。
    initNetwork(); // 連線到多人伺服器並建立排行榜。
  }; // 結束初始化程序。
  p.draw = () => { // 主迴圈：每個影格讀取輸入、更新 3D 場景，再畫 2D 介面。
    p.clear(); // 保持 p5.js 畫布透明。
    readArrowKeys(); // 讀取方向鍵並換算成斜視角方向。
    updateNetwork(Math.min(p.deltaTime / 1000, 0.1)); // 更新其他玩家位置，並把自己的位置送給伺服器。
    renderScene3D(p.deltaTime / 1000); // 更新人物、攝影機並繪製 three.js 畫面。
    updateStampPoints(p); // 檢查玩家是否走進集章圓圈。
    const hoverLabel = drawStampLabels(p); // 畫出集章點的白色膠囊標籤。
    drawNetworkLabels(p); // 畫出其他玩家的名牌與伺服器提示。
    drawPlayerName(); // 在玩家頭頂畫出暱稱。
    if (gameStarted) { // 開始遊戲後才顯示答題資訊。
      if (!settingVisible) { drawStampProgress(p); } // 左上角顯示答題進度（設定面板打開時讓位）。
      drawStampInfo(p); // 站在已答對的圓圈內時，下方顯示題目與答案。
      drawStampComplete(p); // 全部答對時顯示完成訊息。
    } // 結束答題資訊繪製。
    if (!isDraggingCamera) { document.body.style.cursor = hoverLabel && gameStarted ? "pointer" : "grab"; } // 滑鼠停在標籤上時顯示手指游標。
  }; // 結束主迴圈。
  function readArrowKeys() { // 讀取方向鍵，換算成相對於攝影機的移動方向。
    const typing = document.activeElement && document.activeElement.tagName === "INPUT"; // 正在輸入暱稱時不移動角色。
    if (!gameStarted || typing) { setPlayerKeyInput(0, 0); return; } // 還沒開始或正在打字就不移動。
    const right = (p.keyIsDown(p.RIGHT_ARROW) ? 1 : 0) - (p.keyIsDown(p.LEFT_ARROW) ? 1 : 0); // 右鍵 +1、左鍵 -1。
    const forward = (p.keyIsDown(p.UP_ARROW) ? 1 : 0) - (p.keyIsDown(p.DOWN_ARROW) ? 1 : 0); // 上鍵 +1（往畫面深處）、下鍵 -1。
    setPlayerKeyInput(right, forward); // 交給玩家程式換算成世界方向。
  } // 結束方向鍵讀取。
  p.keyPressed = () => { // 按下按鍵時，阻止方向鍵捲動網頁。
    const typing = document.activeElement && document.activeElement.tagName === "INPUT"; // 正在輸入暱稱時讓按鍵正常運作。
    if (!typing && [p.UP_ARROW, p.DOWN_ARROW, p.LEFT_ARROW, p.RIGHT_ARROW].includes(p.keyCode)) { return false; } // 回傳 false 代表取消瀏覽器預設行為。
  }; // 結束按鍵處理。
  function createSettingPanel() { // 用 p5 的 DOM 元件建立角色設定面板。
    settingPanel = p.createDiv(); // 建立面板外框。
    settingPanel.addClass("setting-panel"); // 套用面板樣式。
    p.createElement("h2", "建立你的角色").parent(settingPanel); // 加上面板標題。
    nicknameInput = addSettingRow("暱稱", p.createInput("旅人")); // 建立暱稱輸入框。
    nicknameInput.attribute("maxlength", "12"); // 限制暱稱最多 12 個字。
    lookSelect = addSettingRow("角色", p.createSelect()); // 建立角色選單。
    LOOK_PRESETS.forEach((preset, index) => lookSelect.option(preset.name, String(index))); // 加入 6 個角色選項。
    lookSelect.changed(applyLookPreset); // 換角色時，帶入該角色的預設造型。
    shirtPicker = addSettingRow("上衣顏色", p.createColorPicker("#4c88b9")); // 建立上衣顏色選擇器。
    hairPicker = addSettingRow("頭髮顏色", p.createColorPicker("#3b2a20")); // 建立頭髮顏色選擇器。
    hatCheckbox = p.createCheckbox("戴帽子", false).parent(settingPanel); // 建立「戴帽子」勾選框。
    backpackCheckbox = p.createCheckbox("背背包", false).parent(settingPanel); // 建立「背背包」勾選框。
    petCheckbox = p.createCheckbox("帶寵物（小狗）", false).parent(settingPanel); // 建立「帶寵物」勾選框。
    applyLookPreset(); // 一開始先帶入第一個角色的造型。
    p.createP("其他玩家看到的是你選的「角色」；顏色與配件的調整只有你自己看得到。").addClass("setting-hint").parent(settingPanel); // 說明哪些設定會同步給其他人。
    const startButton = p.createButton("開始遊戲").parent(settingPanel); // 建立確認按鈕。
    startButton.addClass("start-button"); // 套用按鈕樣式。
    startButton.mousePressed(applyPlayerSettings); // 按下後套用設定。
    p.createP("方向鍵移動・點地面或標籤走過去・拖曳旋轉視角・滾輪縮放").addClass("setting-hint").parent(settingPanel); // 加上操作說明。
    editButton = p.createButton("編輯角色"); // 建立遊戲中重新設定角色的按鈕。
    editButton.addClass("edit-button"); // 套用按鈕樣式。
    editButton.mousePressed(() => { settingPanel.show(); editButton.hide(); settingVisible = true; }); // 按下後重新打開設定面板。
    editButton.hide(); // 一開始先隱藏。
  } // 結束設定面板建立程序。
  function applyLookPreset() { // 依選到的角色，把上衣、頭髮、帽子、背包設定成該角色的造型。
    const preset = LOOK_PRESETS[clampLook(lookSelect.value())].options; // 取得角色預設造型。
    const toHex = (value) => "#" + value.toString(16).padStart(6, "0"); // 數字顏色轉成 #rrggbb。
    shirtPicker.value(toHex(preset.shirtColor)); // 設定上衣顏色。
    hairPicker.value(toHex(preset.hairColor)); // 設定頭髮顏色。
    hatCheckbox.checked(!!preset.hat); // 設定是否戴帽子。
    backpackCheckbox.checked(!!preset.backpack); // 設定是否背背包。
  } // 結束角色造型帶入。
  function addSettingRow(labelText, control) { // 建立「文字標籤 + 控制元件」的一列。
    const row = p.createDiv().parent(settingPanel); // 建立一列容器。
    row.addClass("setting-row"); // 套用列樣式。
    p.createSpan(labelText).parent(row); // 加上文字標籤。
    control.parent(row); // 把控制元件放進這一列。
    return control; // 回傳控制元件，方便之後讀取數值。
  } // 結束設定列建立程序。
  function applyPlayerSettings() { // 讀取面板設定並建立玩家角色。
    const nickname = nicknameInput.value().trim() || "玩家"; // 讀取暱稱，空白時使用預設名稱。
    const look = clampLook(lookSelect.value()); // 讀取角色編號。
    const preset = LOOK_PRESETS[look].options; // 取得角色預設造型（褲子、帽子顏色、馬尾、眼鏡等）。
    createPlayer(Object.assign({}, preset, { // 以角色造型為基礎，再套用自己調整的設定。
      nickname: nickname, // 暱稱。
      shirtColor: shirtPicker.value(), // 上衣顏色（#rrggbb 字串）。
      hairColor: hairPicker.value(), // 頭髮顏色。
      hat: hatCheckbox.checked(), // 是否戴帽子。
      backpack: backpackCheckbox.checked(), // 是否背背包。
      pet: petCheckbox.checked() // 是否帶寵物。
    })); // 結束角色設定。
    joinNetwork(nickname, look); // 用暱稱與角色編號加入多人伺服器。
    settingPanel.hide(); // 關閉設定面板。
    settingVisible = false; // 記錄設定面板已關閉。
    editButton.show(); // 顯示「編輯角色」按鈕。
    document.activeElement.blur(); // 移開按鈕焦點，方向鍵才會直接控制角色。
    if (!gameStarted) { targetViewSize = 14; } // 第一次開始時把鏡頭拉近，方便跟著角色。
    gameStarted = true; // 標記遊戲已開始。
  } // 結束設定套用程序。
  function drawPlayerName() { // 用 p5 在玩家頭頂畫出暱稱名牌。
    const label = getPlayerLabelPosition(); // 取得頭頂在螢幕上的位置。
    if (!label) { return; } // 沒有玩家或看不到時不畫。
    p.textSize(15); // 設定文字大小。
    p.textAlign(p.CENTER, p.CENTER); // 文字置中對齊。
    const boxWidth = p.textWidth(label.text) + 18; // 依文字寬度決定名牌寬度。
    p.noStroke(); // 名牌不畫外框。
    p.fill(255, 255, 255, 220); // 設定半透明白色底。
    p.rect(label.x - boxWidth / 2, label.y - 13, boxWidth, 26, 13); // 畫出圓角名牌。
    p.fill(40, 52, 60); // 設定深色文字。
    p.text(label.text, label.x, label.y); // 畫出暱稱。
  } // 結束暱稱繪製程序。
  function isSceneEvent(event) { // 判斷滑鼠事件是否發生在 3D 場景上（而不是面板或按鈕）。
    return event && event.target === renderer3D.domElement; // 只有點在 3D 畫布上才算。
  } // 結束場景事件判斷程序。
  p.mousePressed = (event) => { // 滑鼠按下時記錄位置，準備判斷是點擊還是拖曳。
    if (p.mouseButton !== p.LEFT || !isSceneEvent(event)) { return; } // 只處理在場景上按下的左鍵。
    isDraggingCamera = true; // 開始拖曳。
    pressX = p.mouseX; // 記錄按下的位置。
    pressY = p.mouseY; // 記錄按下的位置。
    dragAmount = 0; // 重設拖曳距離。
    document.body.style.cursor = "grabbing"; // 切換成抓取中的游標。
  }; // 結束滑鼠按下處理程序。
  p.mouseDragged = () => { // 滑鼠拖曳時旋轉攝影機。
    if (!isDraggingCamera) { return; } // 沒有在場景上按住左鍵時不調整攝影機。
    dragAmount += Math.abs(p.movedX) + Math.abs(p.movedY); // 累計滑鼠移動量。
    if (dragAmount < 6) { return; } // 移動太少視為點擊，先不轉動攝影機。
    rotateCameraBy(p.movedX); // 左右拖曳：環繞場景旋轉。
    tiltCameraBy(p.movedY); // 上下拖曳：調整俯視角（15 到 50 度）。
  }; // 結束拖曳處理程序。
  p.mouseReleased = () => { // 放開滑鼠時判斷：幾乎沒移動就是點擊。
    if (isDraggingCamera && dragAmount < 6 && gameStarted) { // 是點擊而不是拖曳。
      const stampIndex = findStampLabelAt(pressX, pressY); // 先檢查是否點到集章標籤。
      if (stampIndex >= 0) { // 點到標籤：走向那個集章點。
        movePlayerToWorldPoint([STAMP_POINTS[stampIndex].x, STAMP_POINTS[stampIndex].z]); // 讓角色走到集章圓圈中央。
      } else { // 沒點到標籤：用 Raycaster 找出點到的地面。
        movePlayerToScreenPoint(pressX, pressY); // 讓玩家角色走到點擊的位置。
      } // 結束點擊目標判斷。
    } // 結束點擊判斷。
    isDraggingCamera = false; // 結束拖曳。
    document.body.style.cursor = "grab"; // 恢復可拖曳的游標。
  }; // 結束滑鼠放開處理程序。
  function handleSceneZoom(event) { // 依滾輪方向調整場景檢視大小。
    if (!isSceneEvent(event)) { return; } // 在設定面板上滾動時不縮放場景。
    event.preventDefault(); // 避免滾輪同時捲動網頁。
    updateSceneViewSize(event.deltaY); // 將滾輪位移交給 3D 場景縮放。
  } // 結束縮放事件處理程序。
  p.windowResized = () => { // 視窗尺寸改變時同步調整畫布與攝影機。
    p.resizeCanvas(p.windowWidth, p.windowHeight); // 讓 p5.js 畫布維持滿版。
    resizeScene3D(p.windowWidth, p.windowHeight); // 更新 three.js 渲染器與透視攝影機。
  }; // 結束視窗尺寸處理程序。
}); // 結束 p5 實例模式主程式。
