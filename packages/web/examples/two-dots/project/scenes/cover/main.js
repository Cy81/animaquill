// 封面：一张不动的海报。龙的大脸顶满画面，没有眼珠，你的箭头正要点上去。
import { Matrix4, Mesh, PlaneGeometry, ShaderMaterial, Vector3 } from "three";
import { createDragon } from "../../code/dragon/dragon.js";
import { frame } from "../../code/things.js";
import { LIME, loadFont, WHITE } from "../../code/screen/hud.js";
import { at, AWAY } from "../../code/screen/path.js";
import { createScreen } from "../../code/screen/screen.js";

// 经一层函数拿路径：直接 new 的话，lint 会把 canvas 的 fill 当成数组的
const path2d = (d) => new Path2D(d);

const text = { big: aq.param("big"), ai: aq.param("ai"), you: aq.param("you") },
  dots = aq.param("dots"); // 已经点上几只
const [dragon] = await Promise.all([createDragon(), loadFont(Object.values(text).join(""))]);
const screen = createScreen(document.getElementById("sky"));

/* 夜和脸后面那一圈暖光，画在很远的一块板上 */
const sky = new Mesh(
  new PlaneGeometry(2, 2),
  new ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: { /* 光的中心，和多大 */ uAt: { value: new Vector3() } },
    vertexShader:
      "varying vec2 v; void main(){ v = position.xy * .5 + .5; gl_Position = vec4(position.xy, .999, 1.); }",
    fragmentShader: `varying vec2 v; uniform vec3 uAt;
    void main(){ vec2 d = (v - uAt.xy) * vec2(1., 1.7778); float r = length(d), a = atan(d.y, d.x);
      vec3 c = mix(vec3(.022,.016,.120), vec3(.003,.004,.028), smoothstep(.3, 1.05, r));
      float ray = smoothstep(.3, .7, .5 + .5 * sin(a * 16. + 1.));
      c = mix(c, vec3(.16,.035,.20), ray * .5 * exp(-r * 1.6));
      float k = exp(-pow(r / uAt.z, 5.));
      c = mix(c, mix(vec3(.55,.07,.10), vec3(1.05,.52,.12), k), clamp(k * 1.15, 0., 1.));
      gl_FragColor = vec4(c, 1.); }`,
  }),
);
sky.frustumCulled = false;
sky.renderOrder = -10;
screen.scene.add(sky, dragon.group);
dragon.light({
  key: [1.6, 3.4, 5],
  keyColor: "#fff0d8",
  keyPower: 1.15,
  rim: "#ffb04a",
  rimPower: 2.2,
  sky: "#4a4a9c",
  ground: "#4a2436",
});

/** 眼睛上的虚线圈：白的一截一截，每一截自己包一道深边，放在白眼睛上也看得见。 */
function ring(ctx, x, y, r) {
  const n = 9,
    long = ((2 * Math.PI) / n) * 0.56,
    edge = 0.085;
  ctx.save();
  ctx.translate(x, y);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 2 * Math.PI + 0.35;
    for (const [color, wide, more] of [
      ["#1b1038", 0.21 + edge * 2, edge],
      [WHITE, 0.21, 0],
    ]) {
      ctx.strokeStyle = color;
      ctx.lineWidth = r * wide;
      ctx.beginPath();
      ctx.arc(0, 0, r, a - more, a + long + more);
      ctx.stroke();
    }
  }
  ctx.restore();
}
const ARROW = path2d("M6 6v62l15.500-14.500 10.200 23.700 12.600-5.400-10-23.300H56z");
/** 你的箭头，x、y 是尖。牌子收在箭头正下面，不出右边。 */
function arrow(ctx, x, y, scale) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.translate(-6, -6);
  ctx.shadowColor = "#0a0620c0";
  ctx.shadowBlur = 40;
  ctx.shadowOffsetY = 16;
  ctx.lineJoin = "round";
  ctx.lineWidth = 9;
  ctx.strokeStyle = "#150b33";
  ctx.stroke(ARROW);
  ctx.beginPath();
  ctx.roundRect(22, 82, 58, 50, 12);
  ctx.stroke();
  ctx.shadowColor = "transparent";
  ctx.fillStyle = WHITE;
  ctx.fill();
  ctx.fill(ARROW);
  ctx.fillStyle = "#150b33";
  ctx.font = '900 38px "Noto Sans SC", sans-serif';
  ctx.textAlign = "center";
  ctx.fillText("你", 51, 121);
  ctx.restore();
}
/** 急出来的一滴汗。 */
function sweat(ctx, x, y, s) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.25);
  ctx.beginPath();
  ctx.moveTo(0, -s * 1.7);
  ctx.bezierCurveTo(s * 0.35, -s * 0.9, s, -s * 0.45, s, s * 0.1);
  ctx.arc(0, s * 0.1, s, 0, Math.PI);
  ctx.bezierCurveTo(-s, -s * 0.45, -s * 0.35, -s * 0.9, 0, -s * 1.7);
  ctx.closePath();
  ctx.lineJoin = "round";
  ctx.lineWidth = s * 0.34;
  ctx.strokeStyle = "#150b33";
  ctx.stroke();
  ctx.fillStyle = "#8fd8ff";
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(-s * 0.35, s * 0.2, s * 0.2, s * 0.38, 0.3, 0, 7);
  ctx.fillStyle = "#fff";
  ctx.fill();
  ctx.restore();
}
/** 一行大字，x 是中间，y 是字脚。 */
function big(ctx, s, x, y, size) {
  ctx.save();
  ctx.font = `900 ${size}px "Noto Sans SC", sans-serif`;
  ctx.textAlign = "center";
  ctx.lineJoin = "round";
  ctx.shadowColor = "#0a0620e0";
  ctx.shadowBlur = size * 0.2;
  ctx.shadowOffsetY = size * 0.05;
  ctx.strokeStyle = "#150b33";
  ctx.lineWidth = size * 0.17;
  ctx.strokeText(s, x, y);
  ctx.shadowColor = "transparent";
  ctx.fillStyle = WHITE;
  ctx.fillText(s, x, y);
  ctx.restore();
}
/** 小字：AI 那半句绿的，你那半句白的。 */
function small(ctx, x, y, size) {
  ctx.save();
  ctx.font = `900 ${size}px "Noto Sans SC", sans-serif`;
  ctx.lineJoin = "round";
  const w = ctx.measureText(text.ai).width,
    all = w + ctx.measureText(text.you).width;
  ctx.strokeStyle = "#150b33";
  ctx.lineWidth = size * 0.3;
  ctx.strokeText(text.ai + text.you, x - all / 2, y);
  ctx.fillStyle = LIME;
  ctx.fillText(text.ai, x - all / 2, y);
  ctx.fillStyle = WHITE;
  ctx.fillText(text.you, x - all / 2 + w, y);
  ctx.restore();
}

/* 字压在下巴底下，看得见整张脸。at 里是脖根在画面上的左右、上下，和多近：第三个数越大脸越大。 */
const neck = at(490, 880, 0.65),
  face = [neck[0], neck[1], neck[2] + 0.45];

// 封面不动：不看时刻，哪一刻都是同一张
frame(() => {
  screen.aim([0, 0, AWAY], [0, 0, 0]);
  dragon.set({
    spine: (u) => [neck[0], neck[1] - 0.1 * u, neck[2] - u * 14], // 身子直直地藏在脑袋后面
    length: 14,
    t: 1.2,
    jaw: 0.05, // 咬着牙，憋着
    ears: [0.25, 0.25],
    head: { at: face, look: [face[0] * 0.4, face[1] * 0.6 - 0.45, AWAY + 1], roll: -0.09 }, // 低着头、歪一点，像讨东西的小狗
    eyes: { left: dots > 0 ? 1 : 0, right: dots > 1 ? 1 : 0, look: [0.35, -0.2], mood: "sad" },
  });
  const eyes = ["eyeL", "eyeR"].map((name) => screen.pixel(dragon.anchor(name))),
    middle = [0, 1].map((n) => (eyes[0][n] + eyes[1][n]) / 2);
  // 圈往中间收一点，正好在白眼睛的当中
  for (const eye of eyes) for (const n of [0, 1]) eye[n] += (middle[n] - eye[n]) * 0.14;
  sky.material.uniforms.uAt.value.set(middle[0] / 1080, 1 - (middle[1] + 120) / 1920, 0.58);
  screen.render({
    hole: [0, 0, 0, 0], // 这几样是第 1 场的窗口用的，这里没有
    windowBack: new Matrix4(),
    paint(ctx) {
      for (const [x, y, size] of eyes.slice(dots)) ring(ctx, x, y, size * 0.1);
      sweat(ctx, 160, 420, 48);
      big(ctx, text.big, 490, 1410, 230);
      small(ctx, 490, 1530, 82);
      arrow(ctx, eyes[1][0] + 22, eyes[1][1] + 26, 3.1);
    },
  });
});
