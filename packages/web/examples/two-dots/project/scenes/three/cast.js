// 演员：台上唱歌的“人”、躺椅、前排几个有性格的，都是正对镜头的薄片，画在自己的小画布上；龙的姿势也在这里排。
// 人没有嘴，唱得多投入全靠身子、眼睛和话筒。画的时候单位是“人”字的千分之一（字高 949），脚下是原点，y 向上。
import * as THREE from "three";
import { clamp, ease, keys, lerp, seg, smooth, spring } from "../../code/motion.js";
import { air, crouch, mix, paintRen, proud, REN_TALL, shape, STAND } from "../../code/ren.js";
import { fromLive, PEAK } from "./heap.js";
import { BEAT, LIGHT, LINES, STOP, SUNG, sungAt } from "./times.js";

/** 一张薄片。set 里 draw(ctx) 可以在人的前后加东西（单位同上）。size 是画布多大，h 是人有多高（世界单位）。 */
export function createActor(size = 768) {
  const canvas = Object.assign(document.createElement("canvas"), { width: size, height: size }),
    ctx = canvas.getContext("2d"),
    map = new THREE.CanvasTexture(canvas),
    mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({
        map,
        transparent: true,
        alphaTest: 0.03,
        side: THREE.DoubleSide,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
      }),
    ),
    SPAN = 2.4, // 画布一边是几个字高
    k = size / SPAN / REN_TALL;
  Object.assign(map, {
    colorSpace: THREE.SRGBColorSpace,
    premultiplyAlpha: true,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
    anisotropy: 4,
  });
  return {
    mesh,
    /** at 是脚下那一点；sx、sy 压扁拉长；tint 是台上的光染在它身上的颜色 [左, 右]。 */
    set({
      at,
      h = 1,
      pose = STAND,
      rot = 0,
      sx = 1,
      sy = 1,
      look = [0, 0],
      mood = "plain",
      blink = 0,
      fill = "#f7f7f7",
      tint,
      behind,
      front,
      camera,
      show = true,
      order = 6,
    }) {
      mesh.visible = show;
      if (!show) return;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, size, size);
      ctx.translate(size / 2, size * 0.78);
      ctx.scale(k, -k);
      const head = shape(pose).head;
      behind?.(ctx, head);
      ctx.save();
      ctx.translate(0, 450);
      ctx.rotate((-rot * Math.PI) / 180);
      ctx.scale(sx, sy);
      ctx.translate(0, -450);
      ctx.save();
      ctx.scale(1, -1);
      paintRen(ctx, { x: 0, y: 0, h: REN_TALL, pose, look, mood, blink, fill });
      ctx.restore();
      front?.(ctx, head);
      ctx.restore();
      if (tint) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalCompositeOperation = "source-atop";
        const g = ctx.createLinearGradient(size * 0.3, 0, size * 0.7, 0);
        g.addColorStop(0, `${tint[0]}66`);
        g.addColorStop(0.35, `${tint[0]}08`);
        g.addColorStop(0.65, `${tint[1]}08`);
        g.addColorStop(1, `${tint[1]}66`);
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, size, size);
        ctx.globalCompositeOperation = "source-over";
      }
      map.needsUpdate = true;
      mesh.renderOrder = order;
      mesh.position.set(...at);
      // 只绕着竖轴转向镜头：仰着拍的时候人还是站直的
      const e = camera.position;
      mesh.rotation.set(0, Math.atan2(e.x - at[0], e.z - at[2]), 0);
      mesh.scale.setScalar(h * SPAN);
      mesh.position.y += h * SPAN * 0.28;
    },
  };
}

/* ---------- 小道具 ---------- */
const line = (ctx, points, width, color) => {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  Object.assign(ctx, { lineWidth: width, strokeStyle: color, lineCap: "round", lineJoin: "round" });
  ctx.stroke();
};
/** 脑袋上的一点：a 往旁边，b 从头顶往下。 */
const onHead = ({ top, up }, a, b) => [
  top[0] + up[1] * a - up[0] * b,
  top[1] - up[0] * a - up[1] * b,
];

/** 墨镜。drop 是离脸还有多高（0 就戴好了）。 */
const shades =
  (drop = 0, tilt = 0) =>
  (ctx, head) => {
    ctx.save();
    ctx.translate(...onHead(head, 0, 88 - drop));
    ctx.rotate(-Math.atan2(head.up[0], head.up[1]) + tilt);
    ctx.fillStyle = "#101018";
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.roundRect(s * 47 - 46, -40, 92, 72, [28, 28, 10, 10]);
      ctx.fill();
    }
    line(
      ctx,
      [
        [-98, 26],
        [98, 26],
      ],
      17,
      "#101018",
    );
    for (const x of [-62, 32])
      line(
        ctx,
        [
          [x - 14, -18],
          [x + 14, 14],
        ],
        10,
        "#ffffffc0",
      );
    ctx.restore();
  };
/** 话筒架：foot 是架子底在哪，头跟着脸走。lift 是人离地多高（架子还在地上）。 */
const micStand =
  (foot, side, lift, reach = 150) =>
  (ctx, head) => {
    const at = onHead(head, side * reach, 150),
      bottom = [foot, -lift];
    line(ctx, [bottom, at], 19, "#cfd3e6");
    line(
      ctx,
      [
        [bottom[0] - 105, bottom[1]],
        [bottom[0] + 105, bottom[1]],
      ],
      26,
      "#cfd3e6",
    );
    const to = onHead(head, side * (reach - 62), 118),
      d = Math.atan2(to[1] - at[1], to[0] - at[0]);
    line(ctx, [at, [at[0] - Math.cos(d) * 74, at[1] - Math.sin(d) * 74]], 38, "#34324c");
    ctx.fillStyle = "#ffc24d";
    ctx.beginPath();
    ctx.arc(at[0] + Math.cos(d) * 16, at[1] + Math.sin(d) * 16, 42, 0, 7);
    ctx.fill();
    ctx.fillStyle = "#fff3cf";
    ctx.beginPath();
    ctx.arc(at[0] + Math.cos(d) * 16 - 12, at[1] + Math.sin(d) * 16 + 14, 13, 0, 7);
    ctx.fill();
  };

/* ---------- 躺椅、喝茶 ---------- */
const lounge = (t) => {
  // 用一只脚端着茶，2.35 到 2.85 送到脸边抿一口
  const sip = seg(t, 2.3, 2.5, ease.inOutCubic) * (1 - seg(t, 2.8, 2.95, ease.inOutCubic)),
    wag = Math.sin((t / BEAT) * Math.PI) * 18;
  return {
    ...STAND,
    hip: [-60, 330],
    top: [-300 - 10 * sip, 510 + 14 * sip],
    fl: [560, 372 + wag],
    fr: [lerp(300, -40, sip), lerp(735, 725, sip)],
    bl: -0.1,
    br: lerp(-0.7, -1, sip),
    flatl: 0,
    flatr: 0,
    sip,
  };
};
const chair = (ctx) => {
  for (const [a, b] of [
    [
      [-250, 40],
      [120, 330],
    ],
    [
      [60, 40],
      [-160, 330],
    ],
    [
      [430, 40],
      [430, 270],
    ],
  ])
    line(ctx, [a, b], 34, "#a8683a");
  line(
    ctx,
    [
      [-480, 600],
      [-120, 250],
      [620, 262],
    ],
    78,
    "#f2efe6",
  );
  for (let i = 0; i < 12; i++) {
    const q = i / 11.5,
      p =
        q < 0.4
          ? [lerp(-480, -120, q / 0.4), lerp(600, 250, q / 0.4)]
          : [lerp(-120, 620, (q - 0.4) / 0.6), lerp(250, 262, (q - 0.4) / 0.6)];
    if (i % 2) continue;
    ctx.fillStyle = "#ff6f91";
    ctx.save();
    ctx.translate(...p);
    ctx.rotate(q < 0.36 ? -0.78 : 0);
    ctx.fillRect(-30, -39, 60, 78);
    ctx.restore();
  }
};
const cup = (t) => (ctx, head) => {
  const p = lounge(t),
    [x, y] = [p.fr[0], p.fr[1] + 44];
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(0.75 * p.sip);
  ctx.fillStyle = "#ffb02e";
  ctx.beginPath();
  ctx.moveTo(-78, 100);
  ctx.lineTo(78, 100);
  ctx.quadraticCurveTo(70, 0, 0, 0);
  ctx.quadraticCurveTo(-70, 0, -78, 100);
  ctx.fill();
  line(
    ctx,
    [
      [76, 82],
      [116, 70],
      [106, 34],
      [62, 30],
    ],
    16,
    "#ffb02e",
  );
  ctx.fillStyle = "#7a3a12";
  ctx.beginPath();
  ctx.ellipse(0, 100, 74, 15, 0, 0, 7);
  ctx.fill();
  ctx.restore();
  for (const s of [-1, 0, 1]) {
    const w = Array.from({ length: 9 }, (_, i) => [
      x + s * 36 + Math.sin(i * 0.9 - t * 9 + s) * 13,
      y + 130 + i * 17,
    ]);
    line(ctx, w, 9, `rgb(255 255 255 / ${0.4 - 0.1 * Math.abs(s)})`);
  }
  if (t > 1.8)
    shades(
      t < 1.98
        ? 900 * (1 - ease.inQuad(clamp((t - 1.8) / 0.18)))
        : 26 * Math.exp(-(t - 1.98) * 14) * Math.abs(Math.sin((t - 1.98) * 26)),
    )(ctx, head);
};

/* ---------- 跳舞 ---------- */
/** 左右扭：每拍换一边，拍子落下时往下一沉，另一条腿踢出去。k 是第几拍（小数）。 */
function groove(k, kick = 1) {
  const n = Math.floor(k),
    f = k - n,
    side = n % 2 ? 1 : -1,
    s = lerp(-side, side, ease.outBack(clamp(f * 2), 1.4)),
    dip = Math.sin(clamp(f * 1.7) * Math.PI) * 78,
    out = Math.sin(clamp((f - 0.08) / 0.8) * Math.PI) * kick,
    y = 660 - dip;
  const free = side < 0 ? "r" : "l",
    pose = {
      ...STAND,
      hip: [120 * s, y],
      top: [-30 * s + 40 * Math.sin(f * 6.28), y + 278 - 26 * Math.sin(clamp(f * 2) * Math.PI)],
      fl: [-250, 0],
      fr: [250, 0],
      bl: -0.75,
      br: 0.75,
    };
  pose[`f${free}`] = [(side < 0 ? 1 : -1) * lerp(250, 560, out), 270 * out];
  pose[`flat${free}`] = 1 - clamp(out * 3);
  pose[`b${free}`] = (side < 0 ? 1 : -1) * 0.6;
  return pose;
}
/** 甩头。 */
const bang = (k) => {
  const f = k - Math.floor(k),
    a = lerp(-0.5, 1.15, Math.sin(f * Math.PI) ** 2);
  return {
    ...STAND,
    hip: [-60, 560],
    top: [-60 + Math.sin(a) * 285, 560 + Math.cos(a) * 285],
    fl: [-330, 0],
    fr: [300, 0],
    bl: -0.8,
    br: 0.8,
  };
};
/** 台上的人这一刻的样子：{ at, pose, rot, sx, lift, mood, look, blink }。x、z 是台上的位置。 */
export function sing(t) {
  const b = (t - LIGHT) / BEAT,
    sungLine = LINES.findLastIndex((at) => t >= at),
    // 长音（一句里的第三个、第六个字）闭上眼睛唱
    long =
      [2, 5].some(
        (n) => sungLine >= 0 && t >= sungAt(sungLine, n) + 0.05 && t < sungAt(sungLine, n) + 0.34,
      ) && !(sungLine === 3 && sungIndex(t) > 3);
  let out = {
    x: 0,
    z: 1.95,
    lift: 0,
    pose: groove(b),
    rot: 0,
    sx: 1,
    look: [0, 0.1],
    mood: long ? "shut" : "plain",
    foot: 210,
  };
  if (t < 3.62) {
    // 从台下弹上来
    const u = clamp((t - LIGHT) / 0.42);
    out.lift =
      t < LIGHT ? -1.4 : lerp(-1.4, 0, ease.outCubic(clamp(u * 1.6))) + 4 * 0.62 * u * (1 - u);
    out.pose = mix(air(1, 1), crouch(0.9), smooth((u - 0.86) / 0.14));
    out.mood = "wide";
    out.foot = 260;
  } else if (t < 4.8) out.pose = mix(crouch(1), groove(b), smooth((t - 3.62) / 0.16));
  else if (t < 5.2) {
    // 转两圈
    const u = seg(t, 4.8, 5.18, ease.inOutQuad);
    out.sx = Math.cos(u * Math.PI * 4);
    out.pose = mix(
      crouch(0.55),
      { ...STAND, fl: [-90, 0], fr: [150, 190], br: 1, flatr: 0, top: [0, 975], hip: [0, 700] },
      Math.sin(clamp(u * 1.1) * Math.PI),
    );
    out.mood = "happy";
  } else if (t < 5.6) {
    out.pose = mix(groove(b, 0), bang(((t - 5.2) / BEAT) * 2), smooth((t - 5.2) / 0.06));
    out.mood = "shut";
  } else if (t < 6.4) {
    // 滑步：脚在蹬，人往反方向溜
    const p = (t - 5.6) / 0.4,
      odd = Math.floor(p * 2) % 2,
      g = smooth((p * 2) % 1);
    out.x = keys(t, [
      [5.6, 0],
      [5.98, 0.42],
      [6.02, 0.42],
      [6.38, 0],
    ]);
    out.pose = {
      ...STAND,
      hip: [30, 640],
      top: [130, 905],
      fl: odd ? [lerp(-210, 190, g), 0] : [lerp(190, -210, g), 34 * Math.sin(g * 3.14)],
      fr: odd ? [lerp(190, -210, g), 34 * Math.sin(g * 3.14)] : [lerp(-210, 190, g), 0],
      bl: 0.8,
      br: 0.8,
      far: 1,
    };
    out.sx = t < 6 ? 1 : -1;
    out.look = [0.9, 0];
    if (long) out.mood = "shut";
  } else if (t < 8) {
    out.x = -0.88;
    out.z = 0.9;
    out.lift = 0.18 * Math.abs(Math.sin(b * Math.PI));
    out.pose = mix(groove(b, 0.7), air(0.8, 1), clamp(out.lift * 4));
    out.mood = long ? "shut" : "happy";
  } else {
    // 站在左边那面鼓上，对着龙唱；最后一拍身子往后仰，准备吼那两个字
    out.x = -0.72;
    out.z = -0.42;
    out.foot = 250;
    out.ground = 1.2;
    const lean = lerp(0, -0.5, ease.inOutCubic(clamp((t - 8.84) / 0.3)));
    out.lift = 0.16 * Math.abs(Math.sin(b * Math.PI)) * (1 - seg(t, 8.8, 8.9));
    out.pose = mix(
      groove(b, 0.55),
      {
        ...STAND,
        hip: [70, 600],
        top: [70 + Math.sin(lean) * 290, 600 + Math.cos(lean) * 290],
        fl: [-240, 0],
        fr: [230, 0],
        bl: -0.6,
        br: 0.9,
      },
      seg(t, 8.8, 8.95),
    );
    out.look = [0.7, 0.1];
    out.mood = long || t > 8.86 ? "shut" : "happy";
    if (t >= STOP) {
      // 填满了：站直，看着镜头得意地笑
      const k = spring(t - STOP - 0.04, { freq: 3.4, damping: 0.6 });
      out.pose = mix(
        out.pose,
        {
          ...proud(1),
          fl: [-190, 0],
          fr: [190, 0],
        },
        k,
      );
      out.mood = "happy";
      out.look = [0, 0];
    }
  }
  return out;
}
/** 现在唱到这一句的第几个字。 */
const sungIndex = (t) => {
  const at = LINES.findLastIndex((x) => t >= x);
  return SUNG[Math.max(at, 0)].findLastIndex((h) => t >= h - 1e-4);
};

/** 躺椅上的人。u 是从山顶掉下来以后。 */
export const restful = (t) => ({ pose: lounge(t), behind: chair, front: cup(t) });
export const singing = (s) => micStand(s.foot, 1, s.lift * REN_TALL);

/* ---------- 前排 ---------- */
/** 三个有性格的。给回每个人的 set 参数（at 由机位定）。 */
export const fans = {
  /** 跳太高的那个：两拍一跳，跳出画面去。 */
  high(t, tall = 1.5) {
    const p = ((((t + 0.1) / 0.8) % 1) + 1) % 1,
      go = clamp((p - 0.14) / 0.74),
      up = 4 * go * (1 - go);
    const squat = p < 0.14 ? Math.sin((p / 0.14) * Math.PI) : p > 0.9 ? (p - 0.9) * 6 : 0;
    return {
      lift: up * tall,
      pose:
        up > 0.02
          ? mix(
              air(0, 1),
              {
                ...STAND,
                hip: [0, 640],
                top: [0, 930],
                fl: [-430, 210],
                fr: [430, 210],
                bl: -0.8,
                br: 0.8,
                flatl: 0,
                flatr: 0,
              },
              smooth(up * 1.6),
            )
          : crouch(squat),
      mood: up > 0.25 ? "happy" : "plain",
      fill: "#ffd93d",
    };
  },
  /** 举牌子的。 */
  sign(t, words) {
    const k = Math.abs(Math.sin((t / BEAT) * Math.PI)),
      tilt = 0.12 * Math.sin((t / 0.8) * Math.PI * 2);
    return {
      lift: 0.1 * k,
      pose: mix(crouch(0.4), STAND, k),
      mood: "wide",
      look: [-0.6, 0.6],
      fill: "#3fa7ff",
      behind(ctx) {
        ctx.save();
        ctx.translate(120, 700);
        ctx.rotate(tilt);
        line(
          ctx,
          [
            [0, -260],
            [0, 430],
          ],
          30,
          "#b98050",
        );
        ctx.fillStyle = "#fff6df";
        ctx.beginPath();
        ctx.roundRect(-270, 330, 540, 330, 40);
        ctx.fill();
        ctx.lineWidth = 22;
        ctx.strokeStyle = "#ff4f7b";
        ctx.stroke();
        ctx.scale(1, -1);
        ctx.fillStyle = "#ff2f66";
        ctx.font = "900 218px 'Noto Sans SC'";
        ctx.textAlign = "center";
        ctx.fillText(words, 0, -418);
        ctx.restore();
      },
    };
  },
  /** 被挤扁的：两边一起往中间蹦，他就变成一条。squeeze 0 到 1。 */
  flat(t) {
    const p = Math.sin(((t / BEAT) % 1) * Math.PI) ** 2;
    return {
      sx: lerp(0.42, 0.9, p),
      sy: lerp(1.28, 1.02, p),
      pose: mix(STAND, { ...STAND, fl: [-150, 0], fr: [150, 0], hip: [0, 700] }, 1 - p),
      mood: p < 0.55 ? "dizzy" : "wide",
      fill: "#ff8a3d",
      squeeze: 1 - p,
    };
  },
};
/* ---------- 龙的姿势：身子是一串点连成的曲线，从脖子到尾巴尖 ---------- */
const path = (points) => {
  const c = new THREE.CatmullRomCurve3(
    points.map((p) => new THREE.Vector3(...p)),
    false,
    "centripetal",
  );
  return (u) => c.getPoint(clamp(u)).toArray();
};
const mixed = (a, b, k) => a.map((v, i) => lerp(v, b[i], k));

/** 椅子在哪（世界坐标），山顶也在这一带。 */
export const SEAT = [-0.62, 0, 11.5];

const LIE = [
  [0.98, 0.62, 9.6],
  [1.5, 0.5, 9.1],
  [1.9, 0.35, 8.3],
  [0.9, 0.3, 7.9],
  [-0.5, 0.3, 8.0],
  [-1.8, 0.32, 8.4],
  [-2.35, 0.6, 9.6],
  [-2.15, 1.35, 10.5],
  [-1.6, 1.75, 11.0],
  [-1.0, 1.55, 11.3],
];

/** 盘在山顶的身子、脸朝着哪：照上一场最后一刻。 */
const coil = (u) => {
  const a = 1.2 - u * 15,
    R = 0.62 + 0.95 * u;
  return fromLive([
    Math.sin(a) * R - 0.05,
    -0.55 - 1.9 * u + 0.1 * Math.sin(u * 40),
    Math.cos(a) * R - 0.7,
  ]);
};
const STARE = fromLive([1.2, 0.2, 9]);

/** 山顶上喘气 → 滑到椅子后面趴着扇风。 */
export function resting(t) {
  const k = seg(t, 1.56, 1.98, ease.inOutCubic),
    pant = Math.sin(t * 13),
    points = LIE.map((p) => [...p]),
    fan = Math.sin((t / 0.4) * Math.PI * 2);
  // 尾巴在他头顶上一下一下扇
  points[9] = [points[9][0] + 0.34 * fan, points[9][1] - 0.12 * fan, points[9][2]];
  points[8] = [points[8][0] + 0.12 * fan, points[8][1], points[8][2]];
  const nod = CLICKED(t);
  const lie = path(points),
    wake = seg(t, 0.5, 0.66, ease.inOutCubic),
    away = [PEAK[0] - 0.1 + nod * 0.9, PEAK[1] - 0.2 - Math.abs(nod) * 0.5, 14.5];
  return {
    spine: k >= 1 ? lie : (u) => mixed(coil(u), lie(u), k),
    head: {
      at: k >= 1 ? undefined : mixed([PEAK[0], PEAK[1] + 0.03 * pant, PEAK[2]], lie(0), k),
      look: k < 0.5 ? mixed(STARE, away, wake) : [lerp(points[0][0], -1.2, 0.55), 1.0, 14.5],
      roll: lerp(0.14, -0.12, k) + 0.03 * Math.sin(t * 3),
    },
    jaw: k < 0.5 ? (t < 0.62 ? 0.45 + 0.12 * pant : 0.14) : 0.08,
    eyes:
      t < 1.5
        ? {
            mood: t < 0.62 ? "dizzy" : "wide",
            look: t < 0.95 ? [0, 0.8] : [nod * 0.9, -0.7],
            blink: Math.max(0, 1 - Math.abs(t - 0.62) * 14),
          }
        : { mood: k < 0.6 ? "wide" : "happy", look: [-0.7, 0.1] },
  };
}
/** 三下点击时，头跟着一下一下转。 */
const CLICKED = (t) =>
  keys(t, [
    [0.98, 0],
    [1.08, -0.6],
    [1.36, -0.6],
    [1.48, 0.6],
  ]);

/** 鼓手：头在鼓后面跟着点，尾巴从右边绕过来，一拍一下打在鼓上、镲上。hold 是举着不敢落。 */
export function drumming(t, { at = [0, 2.35, -1.55], hold = 0, slip = false } = {}) {
  const k = t / BEAT,
    f = k - Math.floor(k),
    n = Math.floor(k),
    // 落在拍子上：先抬起来，再砸下去，弹一下
    up = Math.sin(clamp((f - 0.08) / 0.92) * Math.PI) ** 0.8,
    aims = [
      [0.96, 1.24, -0.5],
      [1.34, 1.95, -0.6],
      [0.96, 1.24, -0.5],
      [1.5, 1.95, -0.6],
    ],
    from = aims[n % 4],
    to = aims[(n + 1) % 4],
    go = smooth(f),
    tip = [
      lerp(from[0], to[0], go),
      lerp(from[1], to[1], go) + 0.6 * up + 0,
      lerp(from[2], to[2], go) + 0.1,
    ].map((v, i) => lerp(v, [0.94, 2.08, 0.1][i], hold)),
    nod = Math.exp(-f * 5) * 0.16,
    sway = 0.16 * Math.sin(k * Math.PI);
  const neck = [at[0] + sway, at[1] - nod, at[2]];
  // 凑过去看大屏的时候，身子从右边伸进来，不挡画
  if (slip)
    return {
      spine: path([
        neck,
        [neck[0] + 0.7, neck[1] - 0.25, neck[2] - 0.2],
        [neck[0] + 1.5, neck[1] - 0.65 + 0.1 * Math.sin(k * Math.PI), neck[2] - 0.1],
        [neck[0] + 2.8, neck[1] - 0.3, neck[2] - 0.6],
        [neck[0] + 4.2, neck[1] - 0.6, neck[2] - 0.6],
        [neck[0] + 6, neck[1] - 0.2, neck[2] - 1],
      ]),
      neck,
      nod,
      head: { roll: 0.1 * Math.sin(k * Math.PI) },
    };
  const points = [
    neck,
    [neck[0] * 0.5 - 0.15, neck[1] - 0.55, neck[2] - 0.5],
    [-1.0, 1.1, -2.2],
    [-2.05, 1.7 + 0.12 * Math.sin(k * Math.PI), -2.3],
    [-2.3, 3.0, -2.2],
    [-1.3, 3.75 + 0.1 * Math.sin(k * Math.PI + 1), -2.45],
    [0.6, 3.55, -2.6],
    [2.0, 3.3 + 0.12 * Math.sin(k * Math.PI + 2), -2.2],
    [2.35, 2.75, -1.3],
    [lerp(1.75, tip[0], 0.45), Math.max(tip[1] + 0.55, 2.2), -0.7],
    tip,
  ];
  return {
    spine: path(points),
    neck,
    nod,
    head: {
      look: [neck[0] * 0.6 + 0.25 * Math.sin(k * Math.PI), neck[1] - 0.34 - nod * 2.2, 5],
      roll: 0.13 * Math.sin(k * Math.PI),
    },
  };
}
