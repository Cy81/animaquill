import { ProjectStore } from "@animaquill/core";
import type { FromCompositor, ToCompositor } from "@animaquill/render";
import { createProject } from "@animaquill/schema";
import { afterEach, expect, it, vi } from "vitest";
import { freshPageGraphics } from "../graphics/page-graphics-support.ts";
import { auditionPlan, type AuditionPlan } from "./plan.ts";
import { ScreenLink } from "./screen-link.ts";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("has scenes send pictures from memory after compositors were cut off twice", () => {
  const { pass } = freshPageGraphics();
  const listeners = new Set<(event: unknown) => void>();
  vi.stubGlobal("addEventListener", (_: string, listener: () => void) => listeners.add(listener));
  vi.stubGlobal("removeEventListener", (_: string, listener: () => void) =>
    listeners.delete(listener),
  );
  vi.stubGlobal("document", { addEventListener: () => {}, removeEventListener: () => {} });
  const store = ProjectStore.create(createProject({ name: "试播" }));
  store.execute({
    type: "scene.add",
    params: {
      id: "title",
      manifest: { name: "标题", entry: "index.html", runtime: 1 },
      files: { "index.html": "<h1>标题</h1>" },
    },
  });
  const plan = auditionPlan(store.getState(), { kind: "scene", id: "title" }) as AuditionPlan;
  /** The setup that a new frame gets, which then loses what it had on the card. */
  const next = () => {
    const sent: ToCompositor[] = [];
    const source = { postMessage: (message: ToCompositor) => sent.push(message) };
    const onLost = vi.fn();
    const link = new ScreenLink({
      frame: { contentWindow: source } as unknown as HTMLIFrameElement,
      setup: { origins: [], compositor: "https://box.example", run: true },
      plan,
      media: async () => undefined,
      standIn: () => undefined,
      onRetired: () => {},
      onShown: () => {},
      onLost,
      onLateFocus: () => {},
    });
    const say = (data: FromCompositor) => {
      for (const listener of listeners) listener({ source, data });
    };
    say({ type: "ready" });
    say({ type: "graphics-lost" });
    expect(onLost).toHaveBeenCalledTimes(1);
    link.dispose();
    pass(5000);
    return sent.find(({ type }) => type === "setup");
  };
  expect(next()).not.toHaveProperty("picturesInMemory");
  expect(next()).not.toHaveProperty("picturesInMemory");
  expect(next()).toMatchObject({ picturesInMemory: true });
});
