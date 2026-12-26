import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { createProject, writeProject } from "@animaquill/schema";
import type { Page } from "@playwright/test";
import { ALL_FORMATS, BufferSource, EncodedPacketSink, Input } from "mediabunny";
import { goToSettingsGroup, settingsOf } from "./ai-support.ts";
import { emulatedCard, loseGraphics } from "./graphics-support.ts";
import { toneFile } from "./project-files.ts";
import { chooseFolder, expect, goTo, tab, test } from "./scene-support.ts";

test.use({ withProject: false, launchOptions: emulatedCard });

const SECONDS = 20;
const FRAMES = SECONDS * 30;
/** Small: the processor stands in for the graphics card, and takes its time for each frame. */
const FORMAT = { id: "small", name: "小屏", width: 320, height: 180, fps: "30" };

const dialog = (page: Page) => page.getByRole("dialog");

/** A red square that goes from left to right, words that are there all the time, and a tone. */
function projectFolder(): string {
  const files: Map<string, string | Buffer> = writeProject(
    createProject({ name: "显卡断开", format: FORMAT }),
  );
  const path = "timelines/main/timeline.json";
  const timeline = JSON.parse(files.get(path) as string) as {
    sections: { duration: string }[];
    tracks: { kind: string; clips: unknown[] }[];
  };
  const all = { start: "0", duration: String(SECONDS) };
  timeline.sections = timeline.sections.map((section) => ({
    ...section,
    duration: String(SECONDS),
  }));
  const square = {
    id: "square",
    ...all,
    source: { kind: "color", color: "#ff0000" },
    properties: {
      "transform.width": 120,
      "transform.height": 120,
      "transform.x": {
        keys: [
          { time: "0", value: -800 },
          { time: String(SECONDS), value: 800 },
        ],
      },
    },
  };
  const words = {
    id: "words",
    ...all,
    source: { kind: "text", text: "字还在不在" },
    properties: { "transform.y": 110 },
  };
  for (const track of timeline.tracks) {
    if (track.kind === "video") track.clips = [square];
    if (track.kind === "audio")
      track.clips = [{ id: "tone", ...all, source: { kind: "audio", media: { asset: "tone" } } }];
  }
  timeline.tracks.push({ id: "above", kind: "video", clips: [words] } as never);
  files.set(path, JSON.stringify(timeline));
  const tone = { name: "测试音", kind: "audio", path: "assets/tone.wav" };
  files.set("assets.json", JSON.stringify({ assets: { tone } }));
  files.set("assets/tone.wav", toneFile(SECONDS));
  const root = join(mkdtempSync(join(tmpdir(), "animaquill-lost-")), "项目");
  for (const [name, content] of files) {
    mkdirSync(dirname(join(root, name)), { recursive: true });
    writeFileSync(join(root, name), content);
  }
  return root;
}

/** Runs in every page: says which frames go into an encoder, and lets a still take its time. */
const watch = () => {
  if (!location.pathname.endsWith("compositor.html")) return;
  const { encode } = VideoEncoder.prototype;
  VideoEncoder.prototype.encode = function (frame, options) {
    const index = Math.round((frame.timestamp / 1e6) * 30);
    if (index % 5 === 0) console.debug(`FRAME ${index}`);
    encode.call(this, frame, options);
  };
  const make = createImageBitmap.bind(window) as (...given: unknown[]) => Promise<ImageBitmap>;
  window.createImageBitmap = (async (...given: unknown[]) => {
    if (!(given[0] instanceof HTMLCanvasElement)) return make(...given);
    console.debug("STILL");
    await new Promise((resolve) => setTimeout(resolve, 1000));
    return make(...given);
  }) as never;
};

/** Where the dialog for saving would put the file: the private folder of the site. */
const savePicker = () => {
  const pick = async () => {
    const root = await navigator.storage.getDirectory();
    return root.getFileHandle("chosen-video", { create: true });
  };
  Object.assign(window, { showSaveFilePicker: pick });
};

async function open(page: Page): Promise<void> {
  await page.context().addInitScript(watch);
  await page.context().addInitScript(savePicker);
  await page.reload();
  await chooseFolder(page, projectFolder());
  await expect(tab(page, "preview")).toBeVisible({ timeout: 90_000 });
}

/** Calls `at` with every frame that goes into an encoder. Returns what stops that. */
function onFrames(page: Page, at: (frame: number) => void): () => void {
  const listener = (message: { text(): string }) => {
    const [what, frame] = message.text().split(" ");
    if (what === "FRAME") at(Number(frame));
  };
  page.context().on("console", listener);
  return () => page.context().off("console", listener);
}

const chooseFrom = async (page: Page, item: string) => {
  await page.locator("header").getByRole("button", { name: "文件", exact: true }).click();
  await page.getByRole("menu").getByRole("menuitem", { name: item, exact: true }).click();
};

/** Exports the timeline, and gives the file. */
async function exportVideo(page: Page): Promise<Buffer> {
  await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    await root.removeEntry("chosen-video").catch(() => {});
  });
  await chooseFrom(page, "导出…");
  await expect(dialog(page).getByRole("heading", { name: "导出", exact: true })).toBeVisible();
  const places = dialog(page).getByLabel("存到");
  if ((await places.getByRole("option", { name: "每次选位置" }).count()) > 0) {
    await places.selectOption("ask");
  }
  await dialog(page).getByRole("button", { name: "导出", exact: true }).click();
  const size = () =>
    page.evaluate(async () => {
      const root = await navigator.storage.getDirectory();
      const handle = await root.getFileHandle("chosen-video").catch(() => undefined);
      return handle ? (await handle.getFile()).size : 0;
    });
  // Something that failed says so in a dialog, which nobody has to wait for.
  const failed = dialog(page).filter({ hasText: "视频没有导出" });
  await expect
    .poll(async () => ((await failed.count()) > 0 ? failed.textContent() : (await size()) > 0), {
      timeout: 400_000,
    })
    .toBe(true);
  const base64 = await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    const file = await (await root.getFileHandle("chosen-video")).getFile();
    const url = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.addEventListener("load", () => resolve(reader.result as string));
      reader.readAsDataURL(file);
    });
    return url.slice(url.indexOf(",") + 1);
  });
  return Buffer.from(base64, "base64");
}

/** What is on a picture: how many pixels are close to white, and all of it, small and in gray. */
interface Seen {
  readonly white: number;
  readonly gray: Buffer;
}

/** Every frame of a file, as a player gets it. */
async function framesIn(page: Page, file: Buffer): Promise<readonly Seen[]> {
  const input = new Input({ source: new BufferSource(file), formats: ALL_FORMATS });
  const track = await input.getPrimaryVideoTrack();
  const config = await track?.getDecoderConfig();
  if (!track || !config) throw new Error("No video");
  const packets = [];
  for await (const packet of new EncodedPacketSink(track).packets()) {
    packets.push({
      data: Buffer.from(packet.data).toString("base64"),
      key: packet.type === "key",
      timestamp: Math.round(packet.timestamp * 1e6),
    });
  }
  const { codec, codedWidth = 320, codedHeight = 180 } = config;
  const description =
    config.description && Buffer.from(config.description as Uint8Array).toString("base64");
  const seen = await page.evaluate(
    async ({ packets: chunks, config: given, description: head }) => {
      const bytes = (base64: string) => Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
      const canvas = new OffscreenCanvas(320, 180);
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (!context) throw new Error("No context");
      const found: { white: number; gray: string }[] = [];
      const decoder = new VideoDecoder({
        output: (frame) => {
          context.drawImage(frame, 0, 0, 320, 180);
          frame.close();
          const { data } = context.getImageData(0, 0, 320, 180);
          let white = 0;
          let gray = "";
          for (let at = 0; at < data.length; at += 4) {
            const [r = 0, g = 0, b = 0] = [data[at], data[at + 1], data[at + 2]];
            if (Math.min(r, g, b) > 160) white += 1;
            if ((at / 4) % 7 === 0) gray += String.fromCharCode(Math.round((r + g + b) / 3));
          }
          found.push({ white, gray: btoa(gray) });
        },
        error: (error) => {
          throw error;
        },
      });
      decoder.configure({ ...given, ...(head && { description: bytes(head) }) });
      for (const { data, key, timestamp } of chunks) {
        const type = key ? "key" : "delta";
        decoder.decode(new EncodedVideoChunk({ type, timestamp, data: bytes(data) }));
        while (decoder.decodeQueueSize > 20) await new Promise((next) => setTimeout(next, 2));
      }
      await decoder.flush();
      return found;
    },
    { packets, config: { codec, codedWidth, codedHeight }, description },
  );
  return seen.map(({ white, gray }) => ({ white, gray: Buffer.from(gray, "base64") }));
}

/** How far two pictures are apart, as a mean of 0 to 255. */
const apart = (a: Buffer, b: Buffer) =>
  a.reduce((sum, value, at) => sum + Math.abs(value - (b[at] ?? 0)), 0) / a.length;

/** The frames that differ from those of the export that nothing happened to. */
const wrongOnes = (seen: readonly Seen[], usual: readonly Seen[]) =>
  seen.flatMap(({ white, gray }, index) => {
    const good = usual[index];
    if (!good) return [index];
    const isSame = Math.abs(white - good.white) <= good.white * 0.1 && apart(gray, good.gray) < 1.5;
    return isSame ? [] : [index];
  });

/** The graphics card goes away at these frames of an export, one after the other. */
async function exportLosing(page: Page, at: readonly number[]) {
  const left = [...at];
  let lastLoss = 0;
  let losses = 0;
  const stop = onFrames(page, (frame) => {
    const [next] = left;
    // By then the browser has the one before behind it.
    if (next === undefined || frame < next || Date.now() - lastLoss < 3000) return;
    left.shift();
    lastLoss = Date.now();
    losses += 1;
    void loseGraphics(page);
  });
  const file = await exportVideo(page);
  stop();
  return { file, losses };
}

test.describe("an export whose graphics card goes away", () => {
  // One after the other on one worker, with what the video is without that made once.
  test.describe.configure({ mode: "default" });
  let usual: readonly Seen[] | undefined;

  for (const [name, at] of [
    ["once", [220]],
    ["twice", [220, 380]],
  ] as const) {
    test(`finishes by itself with the same video when that happens ${name}`, async ({ page }) => {
      test.setTimeout(900_000);
      await open(page);
      usual ??= await framesIn(page, await exportVideo(page));
      expect(usual).toHaveLength(FRAMES);
      expect(Math.min(...usual.map(({ white }) => white))).toBeGreaterThan(50);
      const { file, losses } = await exportLosing(page, at);
      expect(losses).toBe(at.length);
      const seen = await framesIn(page, file);
      expect(seen).toHaveLength(FRAMES);
      expect(wrongOnes(seen, usual)).toEqual([]);
      await expect(page.getByText("视频从头重新导出")).toHaveCount(0);
      // The next export goes to the graphics card just the same.
      await page.keyboard.press("Control+Comma");
      await goToSettingsGroup(page, "导出");
      await expect(settingsOf(page).getByTestId("settings-hardware")).toHaveText(
        "显卡编码没有失败过，导出时优先用显卡。",
      );
    });
  }
});

test("a still comes out whole when the graphics card goes away while it is made", async ({
  page,
}) => {
  test.setTimeout(400_000);
  await open(page);
  await goTo(page, "0:05/00");
  const still = async () => {
    const download = page.waitForEvent("download", { timeout: 120_000 });
    await chooseFrom(page, "导出当前画面（PNG）");
    const chunks: Buffer[] = [];
    for await (const chunk of await (await download).createReadStream())
      chunks.push(chunk as Buffer);
    const seen = await page.evaluate(async (base64) => {
      const png = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
      const image = await createImageBitmap(new Blob([png]));
      const canvas = new OffscreenCanvas(image.width, image.height);
      const context = canvas.getContext("2d", { willReadFrequently: true });
      context?.drawImage(image, 0, 0);
      const data = context?.getImageData(0, 0, image.width, image.height).data ?? [];
      let white = 0;
      let red = 0;
      for (let at = 0; at < data.length; at += 4) {
        const [r = 0, g = 0, b = 0] = [data[at], data[at + 1], data[at + 2]];
        if (Math.min(r, g, b) > 160) white += 1;
        else if (r > 160 && g < 90) red += 1;
      }
      return { white, red };
    }, Buffer.concat(chunks).toString("base64"));
    return seen;
  };
  const usual = await still();
  expect(usual.white).toBeGreaterThan(50);
  expect(usual.red).toBeGreaterThan(200);
  let losses = 0;
  page.context().on("console", (message) => {
    if (message.text() !== "STILL" || losses > 0) return;
    losses += 1;
    void loseGraphics(page);
  });
  expect(await still()).toEqual(usual);
  expect(losses).toBe(1);
});
