const HEAD_RADIUS = 0.25; // 設定頭部球體半徑（頭高 0.5）。
const BODY_HEIGHT = HEAD_RADIUS * 2 * 1.5; // 身體膠囊高度 = 頭高 × 1.5，頭身比例 1:1.5。
const BODY_RADIUS = 0.2; // 設定身體膠囊半徑。
const THIGH_LENGTH = 0.36; // 設定大腿長度（髖關節到膝關節）。
const SHIN_LENGTH = 0.32; // 設定小腿長度（膝關節到腳踝）。
const SHOE_HALF_HEIGHT = 0.05; // 設定鞋子的一半高度。
const HIP_HEIGHT = THIGH_LENGTH + SHIN_LENGTH + SHOE_HALF_HEIGHT; // 計算髖關節離地高度，讓腳底剛好踩在地面。
const UPPER_ARM_LENGTH = 0.3; // 設定上臂長度（肩關節到肘關節）。
const FOREARM_LENGTH = 0.27; // 設定前臂長度（肘關節到手）。
const CHARACTER_DEFAULTS = { // 設定人物外觀的預設值，沒指定的項目就用這些。
  shirtColor: 0x4c88b9, // 上衣顏色。
  hairColor: 0x3b2a20, // 頭髮顏色。
  pantsColor: 0x344c68, // 褲子顏色。
  skinColor: 0xf1c5a5, // 膚色。
  shoeColor: 0x3a3430, // 鞋子顏色。
  hat: false, // 是否戴帽子。
  hatColor: 0xe0534a, // 帽子顏色。
  backpack: false, // 是否背背包。
  backpackColor: 0x6aa84f, // 背包顏色。
  pet: false, // 是否帶寵物。
  petColor: 0xc8925a // 寵物毛色。
}; // 結束外觀預設值。
function addCapsule(parent, length, radius, color) { // 在關節下方掛一段膠囊（頂端對齊關節）。
  const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(radius, Math.max(0.01, length - radius * 2), 4, 8), makeMaterial(color)); // 建立總長為 length 的膠囊。
  mesh.position.y = -length / 2; // 往下移半個長度，讓膠囊從關節往下延伸。
  mesh.castShadow = true; // 讓膠囊投射陰影。
  parent.add(mesh); // 將膠囊加入關節群組。
  return mesh; // 回傳膠囊網格。
} // 結束膠囊建立程序。
function addSphere(parent, radius, position, color, scale = [1, 1, 1]) { // 建立一顆低多邊形球體。
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 12, 8), makeMaterial(color)); // 建立球體網格。
  mesh.position.set(position[0], position[1], position[2]); // 設定球體位置。
  mesh.scale.set(scale[0], scale[1], scale[2]); // 設定球體壓扁或拉長的比例。
  mesh.castShadow = true; // 讓球體投射陰影。
  parent.add(mesh); // 將球體加入父群組。
  return mesh; // 回傳球體網格。
} // 結束球體建立程序。
function addJoint(parent, position) { // 建立一個關節群組，子物件會繞著它旋轉。
  const joint = new THREE.Group(); // 建立關節群組。
  joint.position.set(position[0], position[1], position[2]); // 把關節放在指定位置。
  parent.add(joint); // 將關節加入父群組。
  return joint; // 回傳關節群組。
} // 結束關節建立程序。
function createCharacter(parent, options = {}) { // 建立面向 +x 方向的人物，回傳外觀設定與所有關節。
  const look = Object.assign({}, CHARACTER_DEFAULTS, options); // 合併預設值與自訂外觀。
  const character = new THREE.Group(); // 建立人物最外層群組，原點在兩腳之間的地面。
  parent.add(character); // 將人物加入父群組。
  const waist = addJoint(character, [0, HIP_HEIGHT, 0]); // 建立腰部關節，上半身（身體、頭、手）都掛在這裡，可整體前傾。
  const torso = addCapsule(waist, BODY_HEIGHT, BODY_RADIUS, look.shirtColor); // 建立上衣顏色的身體膠囊。
  torso.position.y = BODY_HEIGHT / 2 - 0.05; // 讓身體從腰部往上長，並稍微蓋住髖部。
  const neck = addJoint(waist, [0, BODY_HEIGHT - 0.05, 0]); // 建立頸部關節，位在身體頂端。
  createHead(neck, look); // 在頸部上方建立頭、頭髮、五官與帽子。
  if (look.backpack) { createBackpack(waist, look.backpackColor); } // 需要時在背後加上背包。
  const shoulderY = BODY_HEIGHT - 0.19; // 計算肩關節的高度。
  const leftShoulder = addJoint(waist, [0, shoulderY, -(BODY_RADIUS + 0.07)]); // 建立左肩關節（人物面向 +x，左側在 -z）。
  const rightShoulder = addJoint(waist, [0, shoulderY, BODY_RADIUS + 0.07]); // 建立右肩關節。
  const leftElbow = createArm(leftShoulder, look); // 在左肩下建立上臂、左肘關節、前臂與手。
  const rightElbow = createArm(rightShoulder, look); // 在右肩下建立上臂、右肘關節、前臂與手。
  const leftHip = addJoint(character, [0, HIP_HEIGHT, -0.1]); // 建立左髖關節。
  const rightHip = addJoint(character, [0, HIP_HEIGHT, 0.1]); // 建立右髖關節。
  const leftKnee = createLeg(leftHip, look); // 在左髖下建立大腿、左膝關節、小腿與鞋子。
  const rightKnee = createLeg(rightHip, look); // 在右髖下建立大腿、右膝關節、小腿與鞋子。
  const joints = { waist, neck, leftShoulder, leftElbow, rightShoulder, rightElbow, leftHip, leftKnee, rightHip, rightKnee }; // 整理所有關節群組。
  character.userData.joints = joints; // 把關節存在人物群組上，方便之後做動畫。
  return { group: character, joints: joints, look: look }; // 回傳人物群組、關節與外觀設定。
} // 結束人物建立程序。
function createHead(neck, look) { // 建立球形頭部與頭髮、眼睛、帽子。
  const head = addSphere(neck, HEAD_RADIUS, [0, HEAD_RADIUS, 0], look.skinColor); // 建立膚色的球形頭部。
  const hair = new THREE.Mesh(new THREE.SphereGeometry(HEAD_RADIUS * 1.07, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), makeMaterial(look.hairColor)); // 建立蓋住頭頂的半球頭髮。
  hair.position.y = HEAD_RADIUS; // 頭髮與頭部同中心。
  hair.rotation.z = 0.45; // 把頭髮往後腦勺傾斜，露出額頭與臉。
  hair.castShadow = true; // 讓頭髮投射陰影。
  neck.add(hair); // 將頭髮加入頸部關節。
  [-0.085, 0.085].forEach((z) => addSphere(neck, 0.032, [HEAD_RADIUS * 0.92, HEAD_RADIUS + 0.02, z], 0x222222)); // 在臉部前方加上兩顆眼睛。
  if (look.hat) { // 需要時戴上棒球帽。
    const crown = new THREE.Mesh(new THREE.SphereGeometry(HEAD_RADIUS * 1.12, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), makeMaterial(look.hatColor)); // 建立半球帽頂。
    crown.position.y = HEAD_RADIUS + 0.04; // 讓帽頂蓋在頭髮上方。
    crown.castShadow = true; // 讓帽頂投射陰影。
    neck.add(crown); // 將帽頂加入頸部關節。
    addBox(neck, [0.24, 0.03, 0.34], [HEAD_RADIUS + 0.06, HEAD_RADIUS + 0.06, 0], look.hatColor); // 建立朝前方伸出的帽簷。
  } // 結束帽子建立。
  return head; // 回傳頭部網格。
} // 結束頭部建立程序。
function createBackpack(waist, color) { // 在身體背後建立背包與前胸背帶。
  addBox(waist, [0.17, 0.4, 0.32], [-(BODY_RADIUS + 0.08), BODY_HEIGHT * 0.5, 0], color); // 建立背包主體。
  addBox(waist, [0.06, 0.14, 0.26], [-(BODY_RADIUS + 0.18), BODY_HEIGHT * 0.42, 0], color); // 建立背包外側小口袋。
  [-0.1, 0.1].forEach((z) => addBox(waist, [0.03, 0.42, 0.05], [BODY_RADIUS - 0.01, BODY_HEIGHT * 0.55, z], 0x3a3430)); // 在胸前加上兩條背帶。
} // 結束背包建立程序。
function createArm(shoulder, look) { // 從肩關節往下建立整隻手臂，回傳肘關節。
  addCapsule(shoulder, UPPER_ARM_LENGTH, 0.07, look.shirtColor); // 建立上衣顏色的上臂（短袖）。
  const elbow = addJoint(shoulder, [0, -UPPER_ARM_LENGTH + 0.04, 0]); // 在上臂末端建立肘關節。
  addCapsule(elbow, FOREARM_LENGTH, 0.06, look.skinColor); // 建立膚色前臂。
  addSphere(elbow, 0.07, [0, -FOREARM_LENGTH, 0], look.skinColor); // 在前臂末端加上手掌。
  return elbow; // 回傳肘關節。
} // 結束手臂建立程序。
function createLeg(hip, look) { // 從髖關節往下建立整條腿，回傳膝關節。
  addCapsule(hip, THIGH_LENGTH + 0.04, 0.085, look.pantsColor); // 建立褲子顏色的大腿。
  const knee = addJoint(hip, [0, -THIGH_LENGTH, 0]); // 在大腿末端建立膝關節。
  addCapsule(knee, SHIN_LENGTH, 0.075, look.pantsColor); // 建立小腿。
  addSphere(knee, 0.075, [0.05, -SHIN_LENGTH, 0], look.shoeColor, [1.6, 0.7, 1.1]); // 在小腿末端加上朝前的鞋子。
  return knee; // 回傳膝關節。
} // 結束腿部建立程序。
function animateWalk(joints, phase) { // 依步伐週期讓手腳前後擺動（正角度 = 往前）。
  const swing = Math.sin(phase); // 計算擺動量，-1 到 1。
  const lift = Math.cos(phase); // 計算腿正在往前還是往後收。
  joints.leftHip.rotation.z = swing * 0.5; // 左腿前後擺動。
  joints.rightHip.rotation.z = -swing * 0.5; // 右腿與左腿相反。
  joints.leftKnee.rotation.z = -Math.max(0, lift) * 0.8; // 左腿往前跨時膝蓋向後彎。
  joints.rightKnee.rotation.z = -Math.max(0, -lift) * 0.8; // 右腿往前跨時膝蓋向後彎。
  joints.leftShoulder.rotation.z = -swing * 0.5; // 左手與左腿相反方向擺動。
  joints.rightShoulder.rotation.z = swing * 0.5; // 右手與右腿相反方向擺動。
  joints.leftElbow.rotation.z = 0.25 + Math.max(0, -swing) * 0.4; // 左手往前時手肘多彎一點。
  joints.rightElbow.rotation.z = 0.25 + Math.max(0, swing) * 0.4; // 右手往前時手肘多彎一點。
} // 結束走路動畫程序。
function setRidingPose(joints) { // 設定騎腳踏車的固定姿勢：身體前傾、雙手握把手。
  joints.waist.rotation.z = -0.5; // 上半身往前傾。
  joints.leftShoulder.rotation.z = 1.35; // 左手往前伸向把手。
  joints.rightShoulder.rotation.z = 1.35; // 右手往前伸向把手。
  joints.leftElbow.rotation.z = 0.25; // 左手肘微彎。
  joints.rightElbow.rotation.z = 0.25; // 右手肘微彎。
} // 結束騎乘姿勢設定。
function animatePedal(joints, phase) { // 讓坐著的雙腳交替踩踏板。
  joints.leftHip.rotation.z = 1.15 + Math.sin(phase) * 0.3; // 左大腿抬起放下。
  joints.leftKnee.rotation.z = -1.25 - Math.sin(phase) * 0.35; // 大腿抬高時膝蓋彎得更多。
  joints.rightHip.rotation.z = 1.15 - Math.sin(phase) * 0.3; // 右大腿與左腿相反。
  joints.rightKnee.rotation.z = -1.25 + Math.sin(phase) * 0.35; // 右膝與左膝相反。
} // 結束踩踏動畫程序。
function createPet(color) { // 建立一隻面向 +x 的低多邊形小狗，四腳與尾巴都有關節。
  const pet = new THREE.Group(); // 建立寵物群組，原點在地面。
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.32, 4, 8), makeMaterial(color)); // 建立膠囊身體。
  body.rotation.z = Math.PI / 2; // 把膠囊轉成橫躺。
  body.position.y = 0.36; // 設定身體高度。
  body.castShadow = true; // 讓身體投射陰影。
  pet.add(body); // 將身體加入寵物群組。
  const neck = addJoint(pet, [0.26, 0.42, 0]); // 建立頸部關節。
  addSphere(neck, 0.14, [0.06, 0.1, 0], color); // 建立球形頭部。
  addSphere(neck, 0.07, [0.18, 0.06, 0], 0xf3e3cf, [1.2, 0.9, 1]); // 建立淺色鼻口。
  addSphere(neck, 0.025, [0.25, 0.08, 0], 0x222222); // 建立黑色鼻頭。
  [-0.06, 0.06].forEach((z) => addSphere(neck, 0.022, [0.17, 0.15, z], 0x222222)); // 建立兩顆眼睛。
  [-0.09, 0.09].forEach((z) => addSphere(neck, 0.05, [0.02, 0.2, z], 0x7a4f2e, [0.6, 1.3, 0.8])); // 建立兩隻深色耳朵。
  const legs = [[0.17, -0.08], [0.17, 0.08], [-0.17, -0.08], [-0.17, 0.08]].map((spot) => { // 依前左、前右、後左、後右建立四隻腳。
    const hip = addJoint(pet, [spot[0], 0.3, spot[1]]); // 建立腿的關節。
    addCapsule(hip, 0.3, 0.045, color); // 建立膠囊腿，腳底剛好碰到地面。
    return hip; // 回傳腿關節。
  }); // 結束四腳建立。
  const tail = addJoint(pet, [-0.3, 0.42, 0]); // 建立尾巴根部關節（左右搖擺用）。
  const tailTilt = addJoint(tail, [0, 0, 0]); // 建立讓尾巴翹起來的內層關節。
  tailTilt.rotation.z = -2.4; // 把尾巴往後上方翹起。
  addCapsule(tailTilt, 0.22, 0.03, color); // 建立膠囊尾巴。
  pet.userData.joints = { neck, legs, tail }; // 把關節存在寵物群組上。
  return pet; // 回傳寵物群組。
} // 結束寵物建立程序。
function animatePet(pet, phase) { // 讓小狗四腳交替擺動、尾巴左右搖。
  const joints = pet.userData.joints; // 取得寵物關節。
  const swing = Math.sin(phase) * 0.55; // 計算腳的擺動量。
  joints.legs[0].rotation.z = swing; // 前左腳。
  joints.legs[3].rotation.z = swing; // 後右腳與前左腳同步（對角線步伐）。
  joints.legs[1].rotation.z = -swing; // 前右腳。
  joints.legs[2].rotation.z = -swing; // 後左腳與前右腳同步。
  joints.tail.rotation.y = Math.sin(phase * 2) * 0.5; // 尾巴快速左右搖。
  joints.neck.rotation.z = Math.sin(phase) * 0.05; // 頭隨步伐輕輕點動。
} // 結束寵物動畫程序。
