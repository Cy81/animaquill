// 后面的软件：一块往远处倒下去的时间轴（三条轨道、朱红的播放头），前面立着预览。真的 3D，光从输入框的上沿照过去。
// 坐标就是屏幕的像素：x 往右，y 往上，画面正中是 0，z = 0 的面和屏幕一样大。
import * as THREE from "three";
import { random } from "../../code/motion.js";
import { boxOf } from "../../code/things.js";

/** 眼睛离画面多远。 */
const EYE = 1900;
/** 片段、预览上的荧光绿。 */
const GREEN = "#c8e98c";
/** 画面上的一点（左上角是 0, 0），前后在 z，换成这个世界里的位置。 */
const at = (px, py, z = 0) => new THREE.Vector3(px - 540, 960 - py, z);

/** 圆角的板，边上有一圈倒角接光；贴图铺满正面。 */
function plate(w, h, depth, radius, material, bevel = 3) {
  const shape = new THREE.Shape();
  const [x, y, r] = [w / 2 - bevel, h / 2 - bevel, radius];
  shape
    .moveTo(-x + r, -y)
    .lineTo(x - r, -y)
    .absarc(x - r, -y + r, r, -Math.PI / 2, 0)
    .lineTo(x, y - r)
    .absarc(x - r, y - r, r, 0, Math.PI / 2)
    .lineTo(-x + r, y)
    .absarc(-x + r, y - r, r, Math.PI / 2, Math.PI)
    .lineTo(-x, -y + r)
    .absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5);
  const solid = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
    curveSegments: 10,
  });
  const { position, uv } = solid.attributes;
  for (let i = 0; i < position.count; i++)
    uv.setXY(i, position.getX(i) / w + 0.5, position.getY(i) / h + 0.5);
  const mesh = new THREE.Mesh(solid, material);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
/** 画在一张画布上当贴图。scale 是一个单位画几个像素。 */
function paint(w, h, draw, scale = 2) {
  const canvas = document.createElement("canvas");
  canvas.width = w * scale;
  canvas.height = h * scale;
  const g = canvas.getContext("2d");
  g.scale(scale, scale);
  draw(g, w, h);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

/* ---------- 片段的样子：每一段是一个不同的镜头，段里一格一格地往前走 ---------- */
/** 片段里画的墨和纸。 */
const INK = "#0d0f0a";
const PAPER = "#eef0e8";
/** 胶片一格多宽，和片段上面那条名字栏多高。 */
const CELL = 78;
const BAR = 16;
/** 一个实心的圆。 */
const disc = (g, x, y, r, fill) => {
  g.fillStyle = fill;
  g.beginPath();
  g.arc(x, y, r, 0, 7);
  g.fill();
};
/** 一格的画面：(g, 宽, 高, 走到第几成)。 */
const SHOTS = {
  circle(g, w, h, p) {
    g.fillStyle = GREEN;
    g.fillRect(0, 0, w, h);
    disc(g, w * (0.32 + 0.36 * p), h / 2, h * 0.34, INK);
  },
  city(g, w, h, p) {
    g.fillStyle = INK;
    g.fillRect(0, 0, w, h);
    disc(g, w * 0.54, h * 0.44, h * 0.3, GREEN);
    g.fillStyle = "#55653f";
    for (const [x, up, wide] of [
      [4, 0.8, 18],
      [26, 0.42, 20],
      [58, 0.6, 18],
    ]) {
      const v = h * Math.min(up * (0.55 + 0.6 * p), 0.95);
      g.fillRect(x, h - v, wide, v);
    }
  },
  poster(g, w, h, p) {
    g.fillStyle = PAPER;
    g.fillRect(0, 0, w, h);
    g.fillStyle = INK;
    const k = 0.28 + 0.4 * p;
    g.fillRect(8, 9, w * k, h * k * 1.2);
    g.fillRect(w - 26, h - 20, 18, 4);
    g.fillRect(w - 26, h - 12, 11, 4);
  },
  slash(g, w, h, p) {
    g.fillStyle = INK;
    g.fillRect(0, 0, w, h);
    const x = w * (0.75 - 0.75 * p);
    g.fillStyle = GREEN;
    g.beginPath();
    g.moveTo(x, h);
    g.lineTo(x + 34, 0);
    g.lineTo(x + 78, 0);
    g.lineTo(x + 44, h);
    g.fill();
  },
};
/** 一段画面：上面一条名字栏，下面一格一格的胶片。 */
const picture = (shot) => (g, w, h) => {
  g.fillStyle = "#59634a";
  g.fillRect(0, 0, w, h);
  g.fillStyle = GREEN;
  g.fillRect(0, 0, w, 4);
  g.fillStyle = "rgb(255 255 255 / .55)";
  g.beginPath();
  g.roundRect(12, 8, 58, 5, 2.5);
  g.fill();
  const n = Math.ceil(w / CELL);
  for (let i = 0; i < n; i++) {
    g.save();
    g.translate(i * CELL, BAR);
    g.beginPath();
    g.rect(0, 0, CELL - 2, h - BAR);
    g.clip();
    SHOTS[shot](g, CELL - 2, h - BAR, n > 1 ? i / (n - 1) : 0);
    g.restore();
  }
};
/** 预览里正在放的那一帧：夜里的楼群后面，一轮荧光绿的太阳。只有上面四分之三看得见，下面藏在输入框后头。 */
const film = (g, w, h) => {
  g.beginPath();
  g.roundRect(0, 0, w, h, 16);
  g.clip();
  const [sunX, sunY, sunR] = [w * 0.5, 146, 88];
  const night = g.createLinearGradient(0, 0, 0, 340);
  night.addColorStop(0, "#040603");
  night.addColorStop(1, "#1f3010");
  g.fillStyle = night;
  g.fillRect(0, 0, w, h);
  const air = g.createRadialGradient(sunX, sunY, sunR * 0.9, sunX, sunY, sunR * 2.1);
  air.addColorStop(0, "rgb(170 215 100 / .62)");
  air.addColorStop(0.4, "rgb(120 170 60 / .2)");
  air.addColorStop(1, "rgb(120 170 60 / 0)");
  g.fillStyle = air;
  g.fillRect(0, 0, w, h);
  const sun = g.createLinearGradient(0, sunY - sunR, 0, sunY + sunR);
  sun.addColorStop(0, "#ecffc6");
  sun.addColorStop(0.5, GREEN);
  sun.addColorStop(1, "#93c24a");
  disc(g, sunX, sunY, sunR, sun);
  // 楼一高一低，左右不对称；向着太阳的一侧有一道亮边
  for (const [x, top, wide, rim] of [
    [0, 236, 36, 1],
    [36, 192, 30, 1],
    [70, 252, 44, 0],
    [118, 226, 26, -1],
    [150, 262, 30, 0],
    [184, 158, 38, -1],
    [226, 214, 40, -1],
  ]) {
    g.fillStyle = "#060804";
    g.fillRect(x, top, wide, h);
    if (rim) {
      g.fillStyle = "rgb(200 233 140 / .7)";
      g.fillRect(rim > 0 ? x + wide - 2 : x, top, 2, h);
    }
  }
  g.fillStyle = g.strokeStyle = INK;
  g.lineJoin = "round";
  g.lineWidth = 9;
  g.beginPath();
  g.moveTo(sunX - 17, sunY - 36);
  g.lineTo(sunX + 29, sunY - 8);
  g.lineTo(sunX - 17, sunY + 20);
  g.closePath();
  g.fill();
  g.stroke();
  g.fillStyle = "rgb(255 255 255 / .32)";
  g.beginPath();
  g.roundRect(24, 283, w - 48, 6, 3);
  g.fill();
  g.fillStyle = "#fff";
  g.beginPath();
  g.roundRect(24, 283, 142, 6, 3);
  g.fill();
  disc(g, 166, 286, 9, "#fff");
};
/** 一段音乐：中间一排跟着拍子起落的竖条。 */
const sound = (seed) => (g, w, h) => {
  g.fillStyle = "#1d2a12";
  g.fillRect(0, 0, w, h);
  g.fillStyle = GREEN;
  g.fillRect(0, 0, w, 4);
  const roll = random(seed);
  g.fillStyle = GREEN;
  for (let x = 12; x < w - 10; x += 15) {
    const beat = Math.exp(-((x / 120) % 1) * 2.2);
    const high = (0.16 + 0.8 * beat) * (0.75 + 0.25 * roll()) * (h * 0.42);
    g.beginPath();
    g.roundRect(x, h / 2 - high, 9, high * 2, 4.5);
    g.fill();
  }
};
/** 一段字幕：中间一道浅色的横线。 */
const words = (g, w, h) => {
  g.fillStyle = "#3e423a";
  g.fillRect(0, 0, w, h);
  g.fillStyle = "#b9beb1";
  g.beginPath();
  g.roundRect(24, h / 2 - 7, w - 48, 14, 7);
  g.fill();
};

/**
 * 搭好这个世界。edge 是输入框上沿的两头，things 里是能挪的几样东西（code/things.js 的 thing）。
 * 给回场景和镜头；others 是除了挡光的机身以外看得见的东西；place() 说时间轴和预览在哪、把它们挪到位，light() 让灯跟上输入框。
 */
export async function createDesk({ edge, things }) {
  await Promise.all([
    document.fonts.load('900 30px "Noto Sans SC"', "AI"),
    document.fonts.load('700 34px "AQ B612"', "0:03"),
  ]).catch(() => {});
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(
    (2 * Math.atan(960 / EYE) * 180) / Math.PI,
    1080 / 1920,
    100,
    6000,
  );
  camera.position.z = EYE;
  const [left, right] = edge;
  const slope = Math.atan2(left[1] - right[1], right[0] - left[0]); // 和输入框的上沿一样斜

  /* ---------- 时间轴 ---------- */
  const timeline = new THREE.Group();
  scene.add(timeline);
  const board = new THREE.Group();
  board.position.copy(at((left[0] + right[0]) / 2, (left[1] + right[1]) / 2, -40));
  board.rotation.set(0, 0, slope);
  board.rotateX(-0.46);
  timeline.add(board);
  const floor = plate(
    1500,
    480,
    14,
    12,
    new THREE.MeshStandardMaterial({ color: "#171915", roughness: 0.95 }),
    4,
  );
  const [ROW, GAP] = [94, 13]; // 一条轨道多高，隔多远
  const rowY = (i) => 6 + ROW / 2 + i * (ROW + GAP); // 0 是最近的一条
  /** 片段的材质：屏幕上的东西，自己也亮一点。 */
  const skin = (map) =>
    new THREE.MeshStandardMaterial({
      map,
      roughness: 0.42,
      emissive: "#fff",
      emissiveMap: map,
      emissiveIntensity: 0.42,
    });
  for (let i = 0; i < 3; i++) {
    const lane = plate(
      1500,
      ROW,
      2,
      4,
      new THREE.MeshStandardMaterial({ color: "#2a2e27", roughness: 0.9 }),
      1,
    );
    lane.position.set(0, rowY(i), -4);
    board.add(lane);
  }
  // 刻度尺和面板的上沿：一眼看出是一整块时间轴
  const TOP = rowY(2) + ROW / 2 + 10;
  const RULER = 36;
  floor.position.set(0, TOP + RULER + 10 - 240, -22);
  board.add(floor);
  const ruler = new THREE.Mesh(
    new THREE.PlaneGeometry(1500, RULER),
    new THREE.MeshBasicMaterial({
      transparent: true,
      map: paint(1500, RULER, (g, w, h) => {
        g.fillStyle = "rgb(214 226 196 / .55)";
        for (let x = 10, i = 0; x < w; x += 17.5, i++) {
          const tall = i % 5 ? 8 : 18;
          g.fillRect(x, h - tall - 4, i % 5 ? 2 : 3, tall);
        }
      }),
    }),
  );
  ruler.position.set(0, TOP + RULER / 2, 1);
  board.add(ruler);
  const lip = new THREE.Mesh(
    new THREE.PlaneGeometry(1500, 2.5),
    new THREE.MeshBasicMaterial({ color: "#e6f5cc", transparent: true, opacity: 0.35 }),
  );
  lip.position.set(0, TOP + RULER + 6, 2);
  board.add(lip);
  /** 在第几条轨道上放一段，从哪到哪；lift 是翘起来多高，turn 是歪多少。 */
  const clip = (row, from, to, draw, lift = 0, turn = 0) => {
    const w = to - from;
    const block = plate(w - 8, ROW - 6, 16, 9, skin(paint(w, ROW, draw)));
    block.position.set((from + to) / 2, rowY(row) + lift * 0.1, lift);
    block.rotation.set(turn * -3, 0, turn);
    board.add(block);
  };
  clip(2, -640, -330, picture("slash"), 4);
  clip(2, -330, -60, picture("circle"), 30, 0.03);
  clip(2, -60, 215, picture("city"), 4);
  clip(2, 215, 480, picture("poster"), 30, -0.02);
  clip(2, 480, 740, picture("city"), 4);
  clip(1, -640, 105, sound(3), 4);
  clip(1, 105, 740, sound(8), 4);
  clip(0, -560, -300, words, 4);
  clip(0, -280, -90, words, 4);
  clip(0, 160, 330, words, 4);
  clip(0, 350, 600, words, 4);

  // 播放头：贯穿三条轨道
  const now = new THREE.MeshBasicMaterial({ color: "#ff6a45" });
  const PLAY = 300; // 停在哪
  const stem = plate(9, 480, 6, 2, now, 1);
  stem.position.set(PLAY, 80, 118);
  stem.castShadow = false;
  board.add(stem);
  const flag = new THREE.Shape();
  flag.moveTo(-24, 26).lineTo(24, 26).lineTo(24, -6).lineTo(0, -30).lineTo(-24, -6).closePath();
  const head = new THREE.Mesh(
    new THREE.ExtrudeGeometry(flag, {
      depth: 8,
      bevelSize: 2,
      bevelThickness: 2,
      bevelSegments: 2,
    }),
    now,
  );
  head.position.set(PLAY, 326, 118);
  board.add(head);
  // 正好停在第 3 秒
  const clock = new THREE.Mesh(
    new THREE.PlaneGeometry(120, 48),
    new THREE.MeshBasicMaterial({
      transparent: true,
      map: paint(
        120,
        48,
        (g) => {
          g.fillStyle = "#ff6a45";
          g.font = '700 38px "AQ B612"';
          g.textBaseline = "middle";
          g.fillText("0:03", 4, 25);
        },
        3,
      ),
    }),
  );
  clock.position.set(PLAY + 100, 334, 118);
  board.add(clock);
  const ember = new THREE.PointLight("#ff6a45", 9000);
  ember.position.set(PLAY, 170, 160);
  board.add(ember);

  /* ---------- 预览 ---------- */
  const preview = new THREE.Group();
  scene.add(preview);
  const monitor = new THREE.Group();
  preview.add(monitor);
  monitor.position.copy(at(540, 522, 60));
  monitor.rotation.set(-0.06, -0.1, slope);
  const [W, H] = [262, 420];
  const shell = plate(
    W + 22,
    H + 22,
    18,
    26,
    new THREE.MeshStandardMaterial({ color: "#10120e", roughness: 0.35 }),
    4,
  );
  monitor.add(shell);
  const rim = plate(W + 27, H + 27, 8, 28, new THREE.MeshBasicMaterial({ color: GREEN }), 1);
  rim.castShadow = false;
  monitor.add(rim);
  const screen = new THREE.Group();
  screen.position.copy(monitor.position);
  screen.rotation.copy(monitor.rotation);
  preview.add(screen); // 屏幕上的东西不挡光，和机身分开放
  /** 屏幕上的一块画面：多大、画什么、在哪。 */
  const pane = (w, h, draw, x, y, z) => {
    const sheet = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ transparent: true, map: paint(w, h, draw, 3) }),
    );
    sheet.position.set(x, y, z);
    sheet.renderOrder = z;
    screen.add(sheet);
  };
  pane(W, H, film, 0, 0, 23);
  // 真软件里 AI 正在做的画面就是这样标的：一块荧光绿的 AI
  pane(
    64,
    40,
    (g, w, h) => {
      g.fillStyle = GREEN;
      g.beginPath();
      g.roundRect(0, 0, w, h, 8);
      g.fill();
      g.fillStyle = INK;
      g.font = '900 30px "Noto Sans SC"';
      g.textAlign = "center";
      g.textBaseline = "alphabetic";
      g.fillText("AI", w / 2, 31);
    },
    -W / 2 + 22,
    H / 2 - 18,
    40,
  );

  /* ---------- 光：一排灯贴着输入框的上沿，跟着它走；只有一盏管影子 ---------- */
  const lamps = new THREE.Group();
  scene.add(new THREE.HemisphereLight("#dfe8d4", "#0a0c08", 0.45), lamps);
  for (let i = 0; i < 3; i++) {
    const k = (i + 0.5) / 3;
    const lamp = new THREE.PointLight("#d9ff9a", 70000);
    const [x, y] = [0, 1].map((side) => left[side] + (right[side] - left[side]) * k);
    lamp.position.copy(at(x, y + 24, 40));
    lamps.add(lamp);
  }
  const key = new THREE.SpotLight("#e9ffc4", 520000, 0, 1.25, 0.6);
  key.position.copy(at(540, 800, 190));
  key.target.position.copy(at(540, 300, -120));
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.near = 60;
  key.shadow.camera.far = 1500;
  key.shadow.radius = 5;
  key.shadow.bias = -0.002;
  key.shadow.normalBias = 2;
  lamps.add(key, key.target);

  /** 一块板的四个角在画面上占多大：w、h 是板的大小，middle 是板的正中。 */
  const boxOfPlate = (group, w, h, [x, y]) => {
    group.updateWorldMatrix(true, false);
    const corners = [-0.5, 0.5].flatMap((a) =>
      [-0.5, 0.5].map((b) =>
        new THREE.Vector3(x + a * w, y + b * h, 0).applyMatrix4(group.matrixWorld),
      ),
    );
    return boxOf(corners, camera);
  };
  const timelineBox = boxOfPlate(board, 1500, 480, [0, TOP + RULER + 10 - 240]);
  const previewBox = boxOfPlate(monitor, W + 27, H + 27, [0, 0]);
  /** 下半截藏在输入框后面，框只套露出来的；它或者输入框挪走了，就套整个。 */
  const shown = (each, [x0, y0, x1, y1]) => [
    x0,
    y0,
    x1,
    each.moved() || things.box.moved() ? y1 : Math.min(y1, (left[1] + right[1]) / 2),
  ];
  const middle = ([x0, y0, x1, y1]) => [(x0 + x1) / 2, (y0 + y1) / 2];
  const place = () => {
    things.timeline.at(shown(things.timeline, timelineBox), middle(timelineBox));
    things.preview.at(shown(things.preview, previewBox), middle(previewBox));
    things.timeline.carry(timeline, camera);
    things.preview.carry(preview, camera);
  };
  /** 灯跟着输入框走。输入框的位置定了以后调用。 */
  const light = () => things.box.carry(lamps, camera);
  return { scene, camera, others: [timeline, screen], place, light };
}
