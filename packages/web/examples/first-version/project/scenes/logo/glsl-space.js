// 地面、星球、天、太阳、日冕：铺满画面的一张，每个像素一条视线，和星球这个球求交。
// 碰到了画地（城区、大陆、云、黑夜和灯），没碰到画天。最后还有一层迎面掠过镜头的云。
import { MAP } from "./city.js";
import { REACHES } from "./bake.js";
import { CHART, COMMON, LIT, SUNLIT, TOWN, num } from "./glsl-common.js";
import { WAVES } from "./glsl-city.js";
import { SUN } from "./rig.js";

/** 星球的一张图里，spot 那里是什么。wide 是图从中间到边多少米。 */
const onGlobe = (map, wide) =>
  `textureGrad(${map}, spot / ${num(wide * 2)} + 0.5, spotX / ${num(wide * 2)}, spotY / ${num(wide * 2)})`;

/** 铺满画面，放在最远。 */
export const worldVertex = /* glsl */ `
  out vec2 vScreen;
  in vec3 position;
  void main() {
    vScreen = position.xy;
    gl_Position = vec4(position.xy, 0.99999, 1.0);
  }
`;
/** 地面、星球和天的颜色：先看视线碰没碰到星球，碰到画地，没碰到画天。 */
export const worldFragment = /* glsl */ `
  ${COMMON} ${TOWN} ${SUNLIT} ${LIT} ${WAVES} ${CHART}
  uniform sampler2D uLand0, uLand1, uLand2; // 星球的地形，从近到远三张：高、坡度、敞着多少天
  uniform sampler2D uLife0, uLife1, uLife2; // 同样三张：是不是陆地、灯、有多少人
  uniform sampler2D uGlobeClouds, uRoofs, uCloud; // 星球上的云、城从正上方看的样子、云的噪声
  uniform vec3 uForward, uRight, uUp; // 镜头朝哪，和它的右、上
  uniform vec2 uLens; // 半个画面除以焦距
  uniform vec2 uSunAt, uSunOnMark; // 太阳在画面上的位置（像素）；在标的哪一格后面
  uniform float uSunSize; // 太阳放大了几倍
  uniform float uSunUp, uNight; // 太阳出来了多少；夜色漫到了哪
  uniform vec4 uCorona; // 日冕：亮边多宽（像素）、多亮，外晕多宽、多亮
  uniform vec2 uQuakes; // 星球上两圈冲击环各过了多久
  uniform vec4 uShells; // 拉出大气层以后，四次“再大”各过了多久
  in vec2 vScreen;
  out vec4 o;

  // 太阳在画面上的半径，像素
  const float SUN = ${num(SUN)};
  // 每一处一个固定的随机数，0 到 1
  float hash2(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  // 绕一圈首尾相接的噪声：x 走一圈是 0 到 1，圈里有 n 个起伏
  float ringNoise(float x, float n, float k) {
    x = fract(x) * n;
    float i = floor(x), w = fract(x);
    return mix(hash2(vec2(i, k)), hash2(vec2(mod(i + 1.0, n), k)), w * w * (3.0 - 2.0 * w)) * 2.0
      - 1.0;
  }

  // 星：大多很暗，零星几颗亮的
  float stars(vec2 px) {
    float s = 0.0;
    for (int k = 0; k < 2; k++) {
      float g = k == 0 ? 46.0 : 118.0;
      vec2 p = px / g + float(k) * 9.3, i = floor(p);
      float a = hash2(i + 3.1), b = hash2(i + 17.7), c = hash2(i + 41.3);
      vec2 d = (p - i - vec2(0.2 + 0.6 * a, 0.2 + 0.6 * b)) * g;
      s += step(0.45, c) * (k == 0 ? 0.30 : 1.0) * c * c * exp(-dot(d, d) / (k == 0 ? 0.9 : 2.0));
    }
    return s;
  }

  // 视线穿过标所在的那一层（比标的正中靠前 ahead）时是标的第几格。slope 是视线每往前走 1 偏多少
  vec2 crossing(vec3 slope, float ahead) {
    vec2 g = (uCamera.xy - uMark.xy + slope.xy * (uMark.z + ahead - uCamera.z)) / uSide * 24.0;
    return vec2(g.x * uTurn.x - g.y * uTurn.y, g.x * uTurn.y + g.y * uTurn.x);
  }

  // 天：白天的雾、太空、太阳、光柱、日冕。ray 是视线，px 是画面上的哪个像素
  vec3 backdrop(vec3 ray, vec2 px) {
    float fromSun = length(px - uSunAt) / uSunSize, outside = smoothstep(0.52, 0.97, uInSpace);
    vec3 day = mix(haze(), vec3(0.565, 0.605, 0.650), smoothstep(-0.03, 0.27, ray.y));
    // 出了大气层：深的冷灰，靠近太阳的一头亮一点
    vec3 deep = mix(vec3(0.115, 0.130, 0.155), vec3(0.022, 0.027, 0.037),
      smoothstep(0.0, 1.0, fromSun / 1150.0));
    vec3 c = mix(day, deep, outside);
    // 太阳：中间白、边上暗下去变暖，四周一圈柔光
    float x = min(fromSun / SUN, 1.0), facing = sqrt(1.0 - x * x), halo = max(fromSun - SUN, 0.0);
    vec3 face = mix(vec3(1.0, 0.60, 0.29), vec3(1.7, 1.55, 1.28), pow(facing, 0.7))
      * (1.0 - smoothstep(SUN - 5.0, SUN + 2.0, fromSun));
    c += uSunUp * (1.0 - uDark)
      * (vec3(1.0, 0.80, 0.56) * (0.26 * exp(-halo / 40.0) + 0.24 * exp(-halo / 130.0))
        + vec3(1.0, 0.92, 0.80) * 0.17 * exp(-halo / 330.0) + face);
    // 天黑以后只剩一点点深蓝，和星星
    c = mix(c, vec3(0.0062, 0.0075, 0.0105) + vec3(0.012, 0.012, 0.0135) * exp(-fromSun / 700.0),
      uDark);
    c += vec3(0.95, 0.97, 1.0) * stars(vec2(atan(ray.x, -ray.z), -asin(ray.y)) * 1700.0)
      * smoothstep(0.9, 1.0, uInSpace) * (0.30 + 0.75 * uDark) * (1.0 - uSwallow);
    if (uSunUp > 0.001) {
      // 视线穿过标的中间、正面、背面各是哪一格
      float half_ = uThick * uSide;
      vec3 slope = ray / ray.z;
      vec2 cell = crossing(slope, 0.0), front = crossing(slope, half_),
        rear = crossing(slope, -half_);
      // 光柱：从这里往太阳走，一路上没被标挡住的地方都是亮的
      vec2 toSun = uSunOnMark - cell;
      float beam = 0.0, apart = length(toSun), dither = hash2(px * 0.37) - 0.5;
      for (int i = 0; i < SHAFTS; i++) {
        float k = (float(i) + 0.5 + dither) / float(SHAFTS);
        beam += smoothstep(-0.3, 0.9, field(cell + toSun * k * k)) * (0.35 + 0.65 * k);
      }
      beam /= float(SHAFTS) * 0.675;
      float angle = atan(-toSun.y, -toSun.x) / 6.2831853, turn = uTime * 0.17;
      float streak = 1.0 + 0.42 * ringNoise(angle + turn, 31.0, 1.0)
        + 0.26 * ringNoise(angle - turn * 1.3 - apart * 0.0006, 83.0, 2.0)
        + 0.12 * ringNoise(angle + turn * 0.6, 197.0, 3.0);
      c += WARM * beam * beam * exp(-apart / 13.0) * mix(0.10, 0.0, uDark) * uSunUp;
      if (uDark > 0.001) {
        // 贴着轮廓的那圈光：前沿和后沿哪个近算哪个；离太阳越近越亮
        float away = max(min(field(cell), min(field(front), field(rear))), 0.0) * uPixels / 24.0;
        float side = 0.17 + 1.5 * exp(-apart / 7.0);
        vec3 glow = vec3(3.1, 2.85, 2.45) * uCorona.y * side
          * exp(-away / (uCorona.x * (0.55 + 0.5 * side)));
        // 里面薄、外面柔的一层，左右不对称：太阳那一头长
        glow += vec3(0.62, 0.53, 0.44) * uCorona.w * side
          * exp(-away / (uCorona.z * (0.45 + 0.6 * side)));
        glow += vec3(0.54, 0.49, 0.43) * uCorona.w * beam * beam * streak
          * (0.75 * exp(-apart / 5.5) + 0.11 * exp(-apart / 14.0));
        c += uDark * glow;
      }
    }
    if (uInSpace > 0.5 && uSwallow < 1.0) {
      // 每胀一下，空气就被推出去一圈，前沿和标一个样子：前面是利落的一道边，后面拖着长长的一片薄亮。孔里不画
      vec3 slope = ray / ray.z;
      vec2 cell = crossing(slope, 0.0);
      float gap = field(cell) * uPixels / 24.0, sum = 0.0;
      // 四次各有多亮；gap 是离轮廓多少像素
      vec4 power = vec4(1.5, 0.55, 0.9, 0.7);
      for (int i = 0; i < 4; i++) {
        float late = uShells[i];
        if (late <= 0.0 || late > 0.8) continue;
        float past = gap - 760.0 * (1.0 - exp(-late * 4.6));
        sum += power[i] * (1.0 - exp(-late * 45.0)) * exp(-late * 5.0)
          * (past > 0.0 ? exp(-past * past / (9.0 + 2600.0 * late * late))
            : 0.35 * exp(past / 9.0) + 0.65 * exp(past / (50.0 + 420.0 * late)));
      }
      sum *= step(0.0, gap) * smoothstep(6.7, 7.4, length(cell - vec2(-1.2, -0.5)));
      c += sum * mix(vec3(0.300, 0.325, 0.355), vec3(0.27, 0.225, 0.175), uDark)
        * smoothstep(0.5, 0.85, uInSpace) * (1.0 - uSwallow);
    }
    return c;
  }

  void main() {
    vec3 ray = normalize(uForward + uRight * vScreen.x * uLens.x + uUp * vScreen.y * uLens.y);
    vec2 screen = vec2(540.0 + vScreen.x * 540.0, 960.0 - vScreen.y * 960.0);
    // 视线和星球求交，解一元二次方程：inside 小于 0 就是没碰到，far 是走多远碰到
    float B = dot(uCamera, ray) + uRadius * ray.y,
      C = dot(uCamera, uCamera) + 2.0 * uRadius * uCamera.y, inside = B * B - C,
      root = sqrt(max(inside, 0.0));
    // 靠近星球的边是 0，往里是 1，只隔半个像素
    float limb = clamp(root / uRadius / (length(uCamera) / 1700.0 / uRadius) * 0.02, 0.0, 1.0);
    bool miss = B >= 0.0 || inside <= 0.0;
    float far = miss ? max(-B, 0.0) : C / (-B + root);
    vec3 hit = uCamera + ray * far, normal = normalize(vec3(hit.x, hit.y + uRadius, hit.z)),
      meters = hit * uDistance;
    // 查图的坐标和它的变化率要在分支外面算
    vec2 spot = chart(normal), spotX = dFdx(spot), spotY = dFdy(spot);
    float nearSun = exp(-length(screen - uSunAt) / 620.0); // 离太阳近的那一段边最亮
    vec3 back = miss || (limb < 1.0 && uInSpace > 0.0) ? backdrop(ray, screen) : vec3(0.0);
    if (miss) {
      // 薄薄一层大气贴着星球
      float high = (sqrt(max(C + uRadius * uRadius - B * B, 0.0)) - uRadius) / uRadius;
      if (B < 0.0) back += smoothstep(0.5, 1.0, uInSpace)
        * (mix(vec3(0.55, 0.60, 0.68) * (exp(-high / 0.010) * 0.55 + exp(-high / 0.045) * 0.22),
          GOLD * (exp(-high / 0.006) * 1.3 + exp(-high / 0.035) * 0.22) * (0.06 + 1.6 * nearSun)
            * uCorona.w,
          uDark));
      o = vec4(back, 0.0);
      return;
    }
    // facing 是朝太阳多少；face 是正对镜头多少，边上是 0；arc 是离标脚下多少米
    float facing = dot(normal, uSunWay), face = max(dot(normal, -ray), 0.0), arc = length(spot);

    // 地：三张图，近的细、远的粗，边上互相化开
    vec4 land = ${onGlobe("uLand2", REACHES[2])}, life = ${onGlobe("uLife2", REACHES[2])};
    float mid = 1.0 - smoothstep(0.75, 0.98, arc / ${num(REACHES[1])}),
      close = 1.0 - smoothstep(0.75, 0.98, arc / ${num(REACHES[0])});
    if (mid > 0.0) {
      land = mix(land, ${onGlobe("uLand1", REACHES[1])}, mid);
      life = mix(life, ${onGlobe("uLife1", REACHES[1])}, mid);
    }
    if (close > 0.0) {
      land = mix(land, ${onGlobe("uLand0", REACHES[0])}, close);
      life = mix(life, ${onGlobe("uLife0", REACHES[0])}, close);
    }
    // wild 是出了城的地；space 是已经看得出是个星球
    float wild = smoothstep(2600.0, 5200.0, arc) * uInCity, space = smoothstep(0.3, 0.9, uInSpace);

    // 每一记都有一圈冲击环从脚下跑过半个星球：地面鼓起来，云被推开
    float swell = 0.0, crest = 0.0, parted = 0.0;
    for (int i = 0; i < 2; i++) {
      float late = uQuakes[i];
      if (late <= 0.0) continue;
      float x = (arc - 26e3 - 330e3 * (1.0 - exp(-late * 1.7))) / 7500.0, k = exp(-late * 2.4);
      swell += k * x * exp(-x * x);
      crest += k * exp(-x * x);
      parted += k * smoothstep(1.2, -1.2, x) * exp(x * 0.12);
    }
    swell *= 1.0 - uDark;
    crest *= 1.0 - uDark; // 天黑了就不要环了
    vec2 slope = land.yz * 2.2 / (2.2 + length(land.yz)) * wild * mix(0.25, 0.62, space)
      + (arc > 1.0 ? spot / arc : vec2(0.0)) * swell * 1.5;
    // 地面的坡度变成法线的歪斜
    vec3 east = vec3(1.0 - normal.x * normal.x / (1.0 + normal.y), -normal.x,
      -normal.x * normal.z / (1.0 + normal.y)),
      south = vec3(-normal.x * normal.z / (1.0 + normal.y), -normal.z,
        1.0 - normal.z * normal.z / (1.0 + normal.y));
    vec3 bump = normalize(normal - (east * slope.x + south * slope.y) * 0.9);
    // 山谷里暗多少；是不是海
    float shut = mix(1.0, land.w, wild), sea = (1.0 - life.x) * wild;

    // 城里的地：楼挡掉的天光和太阳
    float town = 1.0 - smoothstep(FADE0, FADE1, uDistance), sky = 1.0, sun = 1.0;
    if (town > 0.0 && arc < 5000.0) {
      vec3 g = vec3(meters.x, 0.0, meters.z), up = vec3(0.0, 1.0, 0.0);
      sky = mix(1.0, skylight(g, up), town);
      sun = mix(1.0, sunlight(g, up), town);
    }
    // 标的影子、脚下的暗、标挡剩的天光
    float shade = pastMark(hit, uSunWay, mix(0.055, 0.085, uInSpace)),
      feet = mix(footShade(hit), 1.0, uDark),
      open = mix(skyPastMark(hit, normal), 1.0, uDark) * feet
        * mix(mix(0.80, 1.0, shade), 1.0, uInSpace);
    float bright = dot(bump, uSunWay),
      fall = mix(max(facing, 0.0) / 0.66, smoothstep(-0.16, 0.85, bright) * 1.28, space);
    vec3 albedo = PAPER
      * mix(1.0,
        mix(0.90 + 0.10 * (shut - 1.0) + 0.08 * smoothstep(0.05, 0.16, land.x), 0.50, sea), wild);
    // 盒子城化开以后，脚下还留着一大片灰灰的城区：一块块街区，几条环路和放射的大路
    if (uInCity > 0.9 && arc < 95e3) {
      float px = max(length(spotX), length(spotY)), angle = atan(spot.y, spot.x),
        ragged = textureGrad(uCloud, spot / 130e3 + 0.31, spotX / 130e3, spotY / 130e3).r;
      float urban = (1.0 - smoothstep(0.30, 0.95, arc / 56e3 + 0.75 * (ragged - 0.42)))
        * (1.0 - sea);
      // 把标脚下那座城的屋顶图来回翻着铺出去，街区和近处的一模一样，远了自己化成一片灰
      vec2 block = spot / 1050.0;
      vec2 mirrored = abs(fract(block * 0.5) * 2.0 - 1.0);
      vec3 tile = textureGrad(uRoofs, vec2(0.35, 0.12) + mirrored * 0.30, spotX / 3500.0,
        spotY / 3500.0).rgb;
      tile = mix(tile, vec3(0.80), smoothstep(8.0, 30.0, px));
      float patches = textureGrad(uCloud, spot / 17e3, spotX / 17e3, spotY / 17e3).r;
      float fromRing = abs(fract(arc / 11e3 + 0.05 * sin(angle * 3.0) + 0.3) - 0.5) * 11e3,
        w = 110.0,
        road = smoothstep(w + px, w, fromRing) * w / (w + px * 0.5) * smoothstep(3e3, 9e3, arc);
      albedo *= mix(vec3(1.0), tile * (0.98 - 0.22 * patches) + 0.25 * road, urban);
    }
    vec3 cool = mix(vec3(1.0), vec3(0.93, 0.975, 1.03), sea);
    vec3 c = albedo * cool
      * lit(sun * fall * shade, sky * open * mix(1.0, shut * shut, wild),
        0.03 + 0.27 * (1.0 - sky));
    c = mix(c, c * 0.80, life.z * 0.25 * wild * space); // 人住的地方，灰一点
    {
      // 楼化掉以后，城的样子从屋顶那张图里来
      vec2 e = (spot - vec2(${num(MAP[0])}, ${num(MAP[1])})) / ${num(MAP[2])};
      if (town < 1.0 && e.x > 0.0 && e.x < 1.0 && e.y > 0.0 && e.y < 1.0) c = mix(c,
        PAPER * textureGrad(uRoofs, e, spotX / ${num(MAP[2])}, spotY / ${num(MAP[2])}).rgb
          * mix(0.55, 1.0, shade),
        (1.0 - town) * (1.0 - smoothstep(1100.0, 1650.0, length(spot - vec2(0.0, -700.0)))));
    }
    if (town > 0.0) c = mix(c, swept(c, meters.xz), town);

    // 云：盖在上面的一层，影子落在地上
    if (space > 0.0) {
      vec2 e = (spot + (arc > 1.0 ? spot / arc : vec2(0.0)) * -9e3 * parted)
        / ${num(REACHES[2] * 2)};
      float w = 0.03 * uTime;
      e = mat2(cos(w), sin(w), -sin(w), cos(w)) * e;
      vec2 cloudX = spotX / ${num(REACHES[2] * 2)}, cloudY = spotY / ${num(REACHES[2] * 2)},
        lean_ = vec2(dot(uSunWay, east), dot(uSunWay, south)) * 0.0085;
      float aroundMark = 1.0 - 0.9 * exp(-pow(arc / (0.34 * uSide * uDistance), 2.0)),
        keep = space * aroundMark * clamp(1.0 - 0.75 * parted + 0.6 * crest, 0.0, 1.3);
      float cover = textureGrad(uGlobeClouds, e + 0.5, cloudX, cloudY).r * keep,
        upwind = textureGrad(uGlobeClouds, e + lean_ + 0.5, cloudX, cloudY).r * keep;
      float puffy = clamp(1.0 + 1.1 * (cover - upwind), 0.72, 1.12);
      c *= 1.0 - 0.34 * upwind * shade * (1.0 - cover);
      vec3 white = PAPER
        * lit((0.45 + 0.55 * shade) * smoothstep(-0.45, 0.45, facing) * 1.12 * puffy,
          1.0 * mix(1.0, open, 0.55), 0.09);
      c = mix(c, white, clamp(cover, 0.0, 1.0) * 0.92);
      c = mix(c, vec3(0.62, 0.68, 0.76) * (0.25 + 0.75 * smoothstep(-0.25, 0.5, facing)),
        space * 0.55 * pow(1.0 - face, 3.5)); // 边上那层大气
      c += PAPER * crest * 0.50 * (0.4 + 0.6 * shade);

      // 星球自己的体积：朝太阳的右上亮，左下沉下去
      float lean = smoothstep(-0.22, 1.0,
        dot(normal, normalize(uRight * 0.60 + uUp * 0.66 + uForward * 0.04)));
      c *= mix(vec3(1.0), mix(vec3(0.105, 0.125, 0.155), vec3(1.42, 1.39, 1.33), lean),
        space * smoothstep(1.46, 1.78, uTime));

      // 日食：黑夜从标的脚下漫出去，城市的灯跟着亮起来
      c *= 1.0 - 0.72 * uDark;
      float front = smoothstep(0.0, 0.22, uNight * 1.35 - clamp(arc / 215e3, 0.0, 1.1) - 0.02);
      vec3 night = albedo * cool
        * (0.0050 + 0.0170 * smoothstep(-0.3, 1.0, dot(bump, normalize(vec3(0.5, 0.55, -0.45)))))
        * vec3(0.74, 0.86, 1.06) * shut * open;
      night = mix(night, vec3(0.0085, 0.0098, 0.0125), cover * 0.55);
      float lamp = life.y * life.y * 2.2 + 0.45 * life.y + 0.014 * life.z,
        wake = 1.0 + 2.2 * front * (1.0 - front) * 4.0;
      night += vec3(1.0, 0.70, 0.36) * lamp * wake * (1.0 - 0.80 * cover) * feet
        * (0.4 + 0.6 * smoothstep(0.02, 0.3, face)) * 1.25;
      // 月牙一样的一道边光，靠太阳的一头最亮
      night += GOLD * uCorona.w * (pow(1.0 - face, 9.0) * 1.5 + pow(1.0 - face, 3.5) * 0.085)
        * (0.05 + 1.5 * nearSun);
      // 明暗交界处泛一点冷
      c = mix(c, night, front) + vec3(0.007, 0.012, 0.021) * front * (1.0 - front) * 4.0 * uDark;
    }
    // 远处化进地平线的白雾里
    c = mix(c, haze(),
      (1.0 - exp(-max(far - 0.75, 0.0) * mix(0.13, 0.36, uInCity))) * 0.94
        * (1.0 - smoothstep(0.1, 0.8, uInSpace)));
    // 星球的边化开半个像素
    o = vec4(mix(back, c, mix(1.0, limb, uInSpace)), 1.0 / far);
  }
`;

/** 往后拉时迎面掠过的几层云，各离标多远（米）。 */
export const LAYERS = [1.75e3, 3.2e3, 6.2e3, 12e3, 23e3, 42e3];
/** 掠过镜头的云：镜头从一层云里退出来，云马上变小、散掉。 */
export const flyFragment = /* glsl */ `
  precision highp float;
  uniform sampler2D uCloud;
  uniform float uDistance, uInSpace;
  uniform vec2 uAim; // 镜头盯着的地方（像素），云从那里往外散
  in vec2 vScreen;
  out vec4 o;
  void main() {
    vec2 px = vec2(540.0 + vScreen.x * 540.0, 960.0 - vScreen.y * 960.0) - uAim;
    vec3 c = vec3(0.0);
    float left = 1.0;
    float far[${LAYERS.length}] = float[](${LAYERS.map(num).join(", ")});
    for (int i = ${LAYERS.length - 1}; i >= 0; i--) {
      float gap = (uDistance - far[i]) / uDistance, times = uDistance / far[i];
      if (gap <= 0.0 || times > 4.4) continue;
      vec2 p = vec2(px.x, -px.y) * gap * uDistance / 1700.0 / far[i] * 1.5;
      float r = length(p); // 单位是这一层自己的大小
      float near = smoothstep(0.0, 0.55, gap) * (1.0 - smoothstep(0.30, 1.25, r)),
        wear = smoothstep(1.7, 4.3, times);
      if (near <= 0.0) continue;
      vec2 uv = p * 0.42 + vec2(0.37, 0.61) * float(i + 1);
      float thick = texture(uCloud, uv).r * 0.75 + texture(uCloud, uv * 3.1 + 0.3).r * 0.25,
        lift = texture(uCloud, uv + vec2(-0.014, 0.022)).r;
      float cover = near * smoothstep(-0.05 + 0.95 * wear, 0.62 + 0.58 * wear, thick);
      vec3 white = vec3(0.90, 0.91, 0.915) * clamp(0.93 + 0.5 * (thick - lift), 0.70, 1.03);
      c += left * cover * white;
      left *= 1.0 - cover;
    }
    // 最浓也透得过去；标上一点不沾，由模板挡掉
    o = vec4(c, 1.0 - left) * 0.62 * (1.0 - smoothstep(0.70, 0.86, uInSpace));
  }
`;
