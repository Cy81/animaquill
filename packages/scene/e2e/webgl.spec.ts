import { test } from "@playwright/test";
import { expect, openLab, pageScene } from "./support.ts";

// What a scene says in a browser without WebGL is in no-webgl.spec.ts.
test.beforeEach(({ page: lab }) => openLab(lab));

test("a scene says nothing where there is WebGL, also of a canvas that has another context", async ({
  page: lab,
}) => {
  const code = `
    const canvas = document.createElement("canvas");
    canvas.getContext("2d");
    window.got = [canvas, document.querySelector("canvas")].map(
      (one) => one.getContext("webgl2") !== null,
    );`;
  const scene = await pageScene(lab, `<body><canvas></canvas><script>${code}</script>`);
  expect(await scene.seek(3)).toBe(true);
  expect(await scene.read(() => (window as unknown as { got: unknown }).got)).toEqual([
    false,
    true,
  ]);
  const { noWebGl, problems } = await scene.info();
  expect(noWebGl).toEqual([]);
  expect(problems).toEqual([]);
});
