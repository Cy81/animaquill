// 砸下去溅起来的碎片，都按公式算：飞到哪只看过了多久。
import { lerp, random } from "../../code/motion.js";
import { make, set, show } from "./svg.js";

/** 小碎片：从一条边（from 到 to）上飞出去，按抛物线落下。返回的函数画第 t 秒。 */
export function createChips(parent, { seed, at, from, to, fill, count, up, life }) {
  const roll = random(seed);
  const group = make("g", { fill }, parent);
  const chips = Array.from({ length: count }, () => {
    const u = roll();
    const side = u * 2 - 1;
    const size = 10 + 30 * roll() ** 2;
    return {
      x: lerp(from[0], to[0], u),
      y: lerp(from[1], to[1], u) + 70 * (roll() - 0.5),
      vx: side * (500 + 900 * roll()),
      vy: -up * (0.1 + 1.15 * roll()),
      spin: (roll() - 0.5) * 1800,
      life: life * (0.55 + 0.45 * roll()),
      path: make(
        "path",
        { d: `M${-size} ${size * 0.5}L${size * 0.2} ${-size * 0.7}L${size} ${size * 0.4}Z` },
        group,
      ),
    };
  });
  return (t) => {
    const age = t - at;
    show(group, age > 0 && age < life);
    if (age <= 0 || age >= life) return;
    for (const chip of chips) {
      const x = chip.x + chip.vx * age * (1 - age * 0.7);
      const y = chip.y + chip.vy * age + 2600 * age * age;
      const size = Math.max(0, 1 - (age / chip.life) ** 3);
      set(chip.path, {
        transform: `translate(${x} ${y}) rotate(${chip.spin * age}) scale(${size})`,
      });
    }
  };
}

/** 巨字砸在纸上，从它的下沿崩出去的大碎块：顺着砸的方向往外放射，五分之一秒内飞光。返回的函数画第 t 秒。 */
export function createBurst(parent, { seed, at, y, fill, count = 11, life = 0.2 }) {
  const roll = random(seed);
  const group = make("g", { fill }, parent);
  const bits = Array.from({ length: count }, (_, i) => {
    const x = lerp(110, 970, (i + 0.5 + 0.7 * (roll() - 0.5)) / count);
    const turn = Math.atan2(300 + 260 * roll(), (x - 540) * 1.5);
    const size = 24 + 40 * roll() ** 1.6;
    return {
      x,
      y: y - 20 - 30 * roll(),
      turn,
      speed: 3600 + 3200 * roll(),
      spin: (roll() - 0.5) * 500,
      life: life * (0.8 + 0.2 * roll()),
      path: make(
        "path",
        {
          d: `M${-size * 1.3} ${size * 0.55}L${size * 0.1} ${-size * 0.7}L${size * 1.5} ${size * 0.25}Z`,
        },
        group,
      ),
    };
  });
  return (t) => {
    const age = t - at;
    show(group, age > 0 && age < life);
    if (age <= 0 || age >= life) return;
    for (const bit of bits) {
      const far = bit.speed * age * (1 - 1.1 * age);
      const right = bit.x + Math.cos(bit.turn) * far;
      const down = bit.y + Math.sin(bit.turn) * far;
      const angle = (bit.turn * 180) / Math.PI + bit.spin * age;
      const size = Math.max(0, 1 - (age / bit.life) ** 4);
      set(bit.path, { transform: `translate(${right} ${down}) rotate(${angle}) scale(${size})` });
    }
  };
}
