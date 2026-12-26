// 天：一天的颜色、云、银河、太阳落下去那一下的光。和所有着色器共用的镜头。

/** 镜头：地、石碑和鸟用同一个，屏幕像素 ↔ 世界。 */
export const LENS = `
  uniform vec3 uCam, uRight, uUp, uFwd; // 镜头在世界里哪里；它的右、上、前
  uniform vec3 uLens; // 焦距（像素），正中落在屏幕哪里
  // 看得见的最近、最远
  const float NEAR = 0.05, FAR = 400.0;
  // 往里 z 这么深，深度图里写多少
  float depthOf(float z) {
    return 0.5 + 0.5 * ((FAR + NEAR) / (FAR - NEAR) - 2.0 * FAR * NEAR / ((FAR - NEAR) * z));
  }
`;

/** 天。hash、vnoise 别的几段也用。 */
export const SKY = `
  uniform vec3 uZen, uMid, uHor; // 天顶、中间、地平线的颜色
  uniform vec3 uGlow, uDisc; // 太阳的晕、太阳
  uniform vec3 uCloudLit, uCloudDim; // 云朝着太阳的一面、背着的一面
  uniform float uWide, uClouds; // 晕有多宽；云有多浓
  uniform vec3 uSunSee, uSun; // 往哪边看是太阳；光从哪边来（影子照它甩，比真的夸张）
  uniform vec4 uSunAt; // 太阳在屏幕上的位置、半径、多亮
  uniform float uNight; // 夜有多深
  uniform float uTime, uWind; // 这一刻；云被吹了多远
  uniform float uFlash; // 太阳落下去那一下，地平线上爆开的光
  // 每一处一个固定的随机数，0 到 1
  float hash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  // 一格一格平滑接起来的噪声
  float vnoise(vec2 p) {
    vec2 i = floor(p), w = fract(p);
    w = w * w * w * (w * (w * 6.0 - 15.0) + 10.0);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), w.x),
      mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), w.x), w.y);
  }
  // 五层噪声叠在一起：云和银河
  float fbm(vec2 p) {
    float s = 0.0, a = 0.5;
    for (int i = 0; i < 5; i++) {
      s += a * vnoise(p);
      p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.3;
      a *= 0.5;
    }
    return s;
  }
  // 往 d 看到的天，不带太阳本身
  vec3 skyAt(vec3 d) {
    float e = max(d.y, 0.0) / length(d.xz + 1e-5);
    vec3 c = mix(uHor, uMid, 1.0 - exp(-e * 7.0));
    c = mix(c, uZen, smoothstep(0.10, 0.95, e));
    float cs = clamp(dot(d, uSunSee), -1.0, 1.0), ang = acos(cs);
    // 靠近地平线的那一层更厚，太阳的光在里面横着散开
    float low = exp(-e * 5.0);
    float wide = exp(-ang * mix(3.4, 2.0, low)), tight = 0.010 / (ang * ang + 0.010);
    c += uGlow * (wide * (0.5 + 0.5 * low) * uWide + 0.40 * tight);
    if (uClouds > 0.001 && e > 0.004) {
      // 两层薄云，横着拉长；朝着太阳的边是亮的
      vec2 q = d.xz / (e + 0.10) / length(d.xz);
      q = vec2(q.x * 0.95 + uWind, q.y * 1.5 - uWind * 0.25);
      vec2 to = normalize(vec2(uSunSee.x - d.x, 0.35)) * 0.16;
      float n = fbm(q * 0.9 + 3.0), m = fbm(q * 0.9 + 3.0 + to), k = smoothstep(0.47, 0.78, n),
        edge = clamp((n - m) * 4.5 + 0.42, 0.0, 1.0);
      float thin = smoothstep(0.004, 0.10, e) * (1.0 - smoothstep(0.75, 1.3, e));
      vec3 lit = mix(uCloudDim, uCloudLit,
        clamp(edge * (0.35 + 0.65 * exp(-ang * 1.6)) + 0.35 * tight, 0.0, 1.0));
      c = mix(c, lit, k * thin * uClouds);
    }
    if (uNight > 0.001) {
      // 斜着的一条银河；地平线上还剩一点余光
      float el = atan(e), az = atan(d.x, -d.z), k = (az - 0.10) * 0.6 - (el - 0.62) * 0.8,
        band = exp(-k * k * 26.0), dust = fbm(vec2(az * 9.0 + el * 4.0, el * 11.0 - az * 4.0));
      c += uNight * smoothstep(0.05, 0.4, e) * band
        * (vec3(0.040, 0.046, 0.095) * smoothstep(0.36, 0.80, dust) * 1.5
          + vec3(0.050, 0.030, 0.045) * smoothstep(0.5, 0.8, dust));
      c += uNight
        * (vec3(0.42, 0.13, 0.07) * exp(-e * 26.0) + vec3(0.05, 0.10, 0.22) * exp(-e * 7.0))
        * exp(-pow(az - 0.30, 2.0) * 2.2);
    }
    if (uFlash > 0.001) {
      float side = atan(d.x, -d.z) - atan(uSunSee.x, -uSunSee.z);
      c += uFlash
        * (vec3(5.0, 2.1, 0.75) * exp(-e * 90.0) * exp(-side * side * 7.0)
          + vec3(1.1, 0.30, 0.12) * exp(-e * 9.0) * exp(-side * side * 5.0));
    }
    return c;
  }
`;
