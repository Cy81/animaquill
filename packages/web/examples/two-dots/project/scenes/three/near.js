// 时间轴小窗下面那一截画面：朝着观众和仰拍的时候，压一排离镜头最近的后脑勺和荧光棒（虚的，跟拍子晃）；
// 看鼓的时候，掉在台面上的彩纸被鼓点震得一下一下跳起来。
import * as THREE from "three";
import { random } from "../../code/motion.js";
import { COATS } from "./crowd.js";
import { BEAT } from "./times.js";

const W = 270,
  H = 90, // 小画布放大四倍贴上去，自然就是虚的
  TOP = 1604; // 小窗的下边，再往上不许画

/** 一排后脑勺。 */
export function createRow() {
  const canvas = Object.assign(document.createElement("canvas"), { width: W, height: H }),
    ctx = canvas.getContext("2d"),
    map = new THREE.CanvasTexture(canvas),
    mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({
        map,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
      }),
    ),
    group = new THREE.Group(),
    roll = random(77),
    heads = Array.from({ length: 9 }, (_, i) => ({
      x: -8 + i * 35 + roll() * 9,
      wide: 31 + roll() * 9,
      y: 27 + roll() * 16,
      seed: roll(),
      coat: COATS[(i * 7 + 2) % COATS.length],
      stick: COATS[(i * 3 + 5) % COATS.length],
    }));
  Object.assign(map, {
    colorSpace: THREE.SRGBColorSpace,
    premultiplyAlpha: true,
    generateMipmaps: false,
    minFilter: THREE.LinearFilter,
  });
  group.matrixAutoUpdate = false;
  group.add(mesh);
  mesh.renderOrder = 29;
  return {
    group,
    draw(t, camera, show) {
      group.visible = show;
      if (!show) return;
      const far = 3,
        unit = (2 * far * Math.tan((camera.fov * Math.PI) / 360)) / 1920,
        tall = 1920 - TOP;
      group.matrix
        .copy(camera.matrixWorld)
        .multiply(new THREE.Matrix4().makeTranslation(0, 0, -far));
      group.matrixWorldNeedsUpdate = true;
      mesh.scale.set(1080 * unit, tall * unit, 1);
      mesh.position.set(0, (960 - TOP - tall / 2 - (camera.view?.offsetY ?? 0)) * unit, 0);
      ctx.globalCompositeOperation = "source-over";
      ctx.filter = "none";
      ctx.clearRect(0, 0, W, H);
      ctx.filter = "blur(1.6px)";
      ctx.lineCap = "round";
      for (const { x, wide, y, seed, coat, stick } of heads) {
        const b = t / BEAT + seed * 0.18,
          hop = Math.abs(Math.sin(b * Math.PI)) * 9,
          lean = 0.12 * Math.sin(b * Math.PI + seed * 2),
          swing = 0.5 * Math.sin(b * Math.PI + seed * 1.5);
        // 荧光棒在头后面甩
        ctx.save();
        ctx.translate(x + wide * 0.95, y + 16 - hop);
        ctx.rotate(swing);
        ctx.strokeStyle = stick;
        ctx.globalAlpha = 0.28; // 棒子周围的一圈光
        ctx.lineWidth = 17;
        {
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(0, -36);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
        ctx.lineWidth = 8;
        ctx.stroke();
        ctx.strokeStyle = "#ffffffc0";
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.restore();
        // “人”的上半截：平头，往下分成两条腿
        ctx.save();
        ctx.translate(x, y - hop);
        ctx.rotate(lean);
        ctx.fillStyle = coat;
        ctx.beginPath();
        {
          ctx.moveTo(-wide / 2, 0);
          ctx.lineTo(wide / 2, 0);
          ctx.lineTo(wide / 2, 26);
        }
        {
          ctx.quadraticCurveTo(wide * 0.9, 50, wide * 1.4, 95);
          ctx.lineTo(-wide * 1.4, 95);
          ctx.quadraticCurveTo(-wide * 0.9, 50, -wide / 2, 26);
        }
        ctx.fill();
        ctx.fillStyle = "#0c0618a0"; // 背着光，只有头顶亮一条
        {
          ctx.beginPath();
          ctx.moveTo(-wide / 2, 7);
          ctx.lineTo(wide / 2, 7);
          ctx.lineTo(wide * 1.4, 95);
          ctx.lineTo(-wide * 1.4, 95);
          ctx.fill();
        }
        ctx.restore();
      }
      map.needsUpdate = true;
    },
  };
}

/** 台面上的彩纸，鼓一响就跳。 */
export function createLitter() {
  const roll = random(41),
    COUNT = 130,
    bits = Array.from({ length: COUNT }, () => ({
      x: (roll() - 0.5) * 2.5,
      z: -0.35 + 1.9 * roll(),
      high: 0.05 + 0.24 * roll() ** 2,
      spin: roll() * 6.28,
      seed: roll(),
      size: 0.03 + 0.025 * roll(),
    })),
    mesh = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(2, 1.1).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }),
      COUNT,
    ),
    at = new THREE.Object3D();
  bits.forEach((_, i) =>
    mesh.setColorAt(
      i,
      new THREE.Color(COATS[Math.floor(roll() * COATS.length)]).multiplyScalar(0.85),
    ),
  );
  mesh.frustumCulled = false;
  return {
    mesh,
    draw(t, show) {
      mesh.visible = show;
      if (!show) return;
      bits.forEach(({ x, z, high, spin, seed, size }, i) => {
        // 离大鼓越远，震到得越晚
        const beat = t / BEAT - 0.06 * Math.hypot(x, z + 0.4),
          n = Math.floor(beat),
          p = Math.min(1, (beat - n) * 1.25),
          up = Math.sin(Math.PI * p ** 0.65),
          strong = 0.4 + 0.6 * ((((n * 0.618 + seed) % 1) + 1) % 1);
        at.position.set(x, 0.615 + high * strong * up, z);
        at.rotation.set(
          up * (seed - 0.5) * 3,
          spin + up * (seed - 0.5) * 1.5,
          up * (((seed * 7) % 1) - 0.5) * 3,
        );
        at.scale.setScalar(size);
        at.updateMatrix();
        mesh.setMatrixAt(i, at.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
