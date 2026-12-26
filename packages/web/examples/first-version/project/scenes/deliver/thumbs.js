// 整片的缩略图：风暴里每张卡片上的画面。一张长图，一格一格横着排。
import * as THREE from "three";

/** 一共几格：全片每半秒一格。 */
const COUNT = 66;
/** 一格画面有多亮（按眼睛看的算）、多鲜艳，0 到 1：太暗的不拿来拼标，鲜艳的在风暴里多一些。 */
function lookOf(rgba) {
  const count = rgba.length / 4;
  let light = 0,
    vivid = 0;
  for (let i = 0; i < rgba.length; i += 4) {
    const [r, g, b] = [rgba[i], rgba[i + 1], rgba[i + 2]];
    light += 0.2126 * (r / 255) ** 2.2 + 0.7152 * (g / 255) ** 2.2 + 0.0722 * (b / 255) ** 2.2;
    vivid += (Math.max(r, g, b) - Math.min(r, g, b)) / 255;
  }
  return { light: light / count, vivid: vivid / count };
}

/** 载入以后拆成一叠贴图（film），每格单独做缩小的几级，互不渗色；looks 是每一格有多亮、多鲜艳。 */
export async function loadThumbs(src) {
  const image = new Image();
  image.src = src;
  await image.decode();
  const step = image.naturalWidth / COUNT,
    width = Math.round(step),
    height = image.naturalHeight,
    data = new Uint8Array(width * height * 4 * COUNT),
    looks = [];
  const canvas = new OffscreenCanvas(width, height),
    ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.setTransform(1, 0, 0, -1, 0, height); // 贴图从下往上数
  for (let k = 0; k < COUNT; k++) {
    ctx.drawImage(image, k * step, 0, step, height, 0, 0, width, height);
    const rgba = ctx.getImageData(0, 0, width, height).data;
    data.set(rgba, k * rgba.length);
    looks.push(lookOf(rgba));
  }
  const film = new THREE.DataArrayTexture(data, width, height, COUNT);
  Object.assign(film, {
    format: THREE.RGBAFormat,
    minFilter: THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter,
    generateMipmaps: true,
    needsUpdate: true,
  });
  return { film, looks };
}
