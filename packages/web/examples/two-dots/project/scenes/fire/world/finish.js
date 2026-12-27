// 收尾：把天、海、云、火叠起来，加上冲击波；亮的地方漫光；收成屏幕的颜色。

export const FULL = `in vec3 position; out vec2 vUv; void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }`;

export const COMPOSE = `precision highp float; in vec2 vUv; out vec4 o;
uniform sampler2D uScene, uVolume; uniform vec4 uRings[4]; uniform vec3 uFlash; uniform vec4 uReveal, uFlares[2];    // uReveal：从 x、y 往外亮到多远，外面还剩多亮；uFlares：两颗星芒的 x、y、多大、多亮。 uRings：冲击波，圆心 x、y，半径（像素），多强
void main(){
  vec2 px = vec2(vUv.x * 1080., (1. - vUv.y) * 1920.), push = vec2(0.); vec3 rim = vec3(0.);
  for (int i = 0; i < 4; i++) { vec4 g = uRings[i]; if (g.w <= .001) continue; vec2 d = px - g.xy; float r = length(d), k = r - g.z; vec2 w = d / max(r, 1.);
    push += w * exp(-k * k / 1600.) * k / 40. * 46. * g.w;                                                      // 薄薄一圈，两边的画面往外、往里挤
    rim += (vec3(1.,.97,.9) * exp(-k * k / 14.) * 2.6 + vec3(1.,.62,.3) * exp(-max(-k, 0.) * .035) * step(k, 0.) * .16 + vec3(.45,.6,1.) * exp(-abs(k - 9.) * .22) * .5) * g.w; }
  vec2 off = push / vec2(1080., -1920.), texel = 1. / vec2(textureSize(uVolume, 0)); vec3 c; vec4 v = vec4(0.);
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) v += texture(uVolume, vUv - off + vec2(x, y) * texel) * (x == 0 ? 2. : 1.) * (y == 0 ? 2. : 1.) / 16.;   // 云和火是半幅画的，抹匀
  for (int i = 0; i < 3; i++) { vec2 uv = vUv - off * (1. + float(i - 1) * .35); float a = texture(uScene, uv)[i] * (1. - v.a) + v[i]; if (i == 0) c.r = a; else if (i == 1) c.g = a; else c.b = a; }
  float wide = length(px - uReveal.xy); c *= mix(uReveal.w, 1., smoothstep(uReveal.z + 30., uReveal.z - 160., wide)); rim += vec3(1.,.86,.5) * exp(-pow((wide - uReveal.z) / 16., 2.)) * (1. - uReveal.w) * .5;
  for (int i = 0; i < 2; i++) { vec4 f = uFlares[i]; if (f.w <= .001) continue; vec2 d = (px - f.xy) / f.z; float r = length(d); rim += (vec3(1.,.93,.7) * (exp(-r * r * 40.) * 2. + .05 / (.05 + r * r) * smoothstep(3., 0., r) * .5) + vec3(1.,.82,.45) * (exp(-abs(d.y) * 26. - abs(d.x) * 1.3) + exp(-abs(d.x) * 26. - abs(d.y) * 1.3)) * 1.) * f.w; }
  o = vec4(min(c + rim + uFlash, vec3(40.)), 1.); }`;

export const DOWN = `precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uFrom; uniform vec2 uStep; uniform float uFirst;
void main(){ vec3 c = vec3(0.); float s = 0.;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) { float w = (x == 0 ? 2. : 1.) * (y == 0 ? 2. : 1.); vec3 a = texture(uFrom, vUv + vec2(x, y) * uStep * 1.2).rgb; if (uFirst > .5) { a = max(a - .9, 0.); w /= 1. + max(a.r, max(a.g, a.b)) * .5; } c += a * w; s += w; }
  o = vec4(c / s, 1.); }`;
export const UP = `precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uFrom, uSame; uniform vec2 uStep;
void main(){ vec3 c = vec3(0.);
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) c += texture(uFrom, vUv + vec2(x, y) * uStep).rgb * (x == 0 ? 2. : 1.) * (y == 0 ? 2. : 1.) / 16.;
  o = vec4(texture(uSame, vUv).rgb + c * .95, 1.); }`;

export const FINISH = `precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uFrom, uGlow; uniform float uFade, uAberr, uT, uCorner, uRound, uEyes; uniform vec4 uInto;
vec3 tone(vec3 c){ return pow(clamp(c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14), 0., 1.), vec3(1. / 2.2)); }
void main(){
  vec2 q = vUv - .5; vec3 c, g; for (int i = 0; i < 3; i++) { vec2 uv = vUv + q * float(i - 1) * uAberr * dot(q, q); float a = texture(uFrom, uv)[i] + texture(uGlow, uv)[i] * .10; if (i == 0) c.r = a; else if (i == 1) c.g = a; else c.b = a; }
  c = tone(c * .95 * uFade * uFade); float l = dot(c, vec3(.3,.59,.11)); c = mix(vec3(l), c, 1.10); c += vec3(.010,.004,.026) * (1. - l);          // 暗处偏一点紫
  c *= 1. - .42 * smoothstep(.36, .82, length(q * vec2(1., .98))) * (1. - uRound);
  c += (fract(sin(dot(gl_FragCoord.xy + fract(uT) * 61., vec2(12.9898, 78.233))) * 43758.5453) - .5) * .018;
  c = mix(c, vec3(.353, .078, 0.) * uFade, texture(uFrom, vUv).a * uEyes);                                        // 烧起来以后的眼睛（只有 dark.js 那一段）：深褐红，一路不变
  // 缩进预览时的圆角
  if (uRound > 0.) { vec2 p = abs(q) * uInto.zw - uInto.zw * .5 + uCorner; float d = length(max(p, 0.)) - uCorner; c = mix(c, vec3(0.), smoothstep(-.7, .7, d) * uRound); }
  o = vec4(c, 1.); }`;
