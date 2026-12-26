import type { ToCompositor } from "@animaquill/render";
import { Farewell, WATCHDOG_RULES } from "@animaquill/scene";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CompositorProcess } from "./process.ts";
import { COMPOSITOR_PATIENCE_MS, sendAway } from "./send-away.ts";
import { COMPOSITOR_RULES } from "./watch.ts";

type Listener = (event: { readonly source: unknown; readonly data: unknown }) => void;

function setup({ canMove = true } = {}) {
  const listeners = new Set<Listener>();
  const view = {
    addEventListener: (_: string, listener: Listener) => listeners.add(listener),
    removeEventListener: (_: string, listener: Listener) => listeners.delete(listener),
  };
  const body = canMove ? { moveBefore: vi.fn() } : {};
  const contentWindow = { parent: view };
  const frame = {
    contentWindow,
    ownerDocument: { defaultView: view, body },
    isConnected: true,
    dataset: {} as Record<string, string>,
    style: {} as Record<string, string>,
    getBoundingClientRect: () => ({ width: 320, height: 180 }),
    remove: vi.fn(),
  };
  const told: ToCompositor[] = [];
  const gone = vi.fn();
  const process = new CompositorProcess();
  const all = {
    frame: frame as unknown as HTMLIFrameElement,
    farewell: new Farewell(),
    send: (message: ToCompositor) => void told.push(message),
    process,
    gone,
  };
  const say = (data: unknown) => {
    for (const listener of listeners) listener({ source: contentWindow, data });
  };
  return { all, frame, body, told, gone, process, say };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("how long a compositor may take to leave", () => {
  it("is longer than a scene that hangs, and leaves time for the next one to say hello", () => {
    expect(COMPOSITOR_PATIENCE_MS).toBeGreaterThan(WATCHDOG_RULES.limitMs.running);
    expect(COMPOSITOR_PATIENCE_MS).toBeLessThanOrEqual(COMPOSITOR_RULES.limitMs.hello / 2);
  });
});

describe("a compositor that nobody needs any more", () => {
  it("moves out of what goes away, is told to leave, and goes when it did", () => {
    const { all, frame, body, told, gone, say } = setup();
    sendAway({ ...all, move: true });
    expect(body.moveBefore).toHaveBeenCalledWith(frame, null);
    expect(frame.style).toMatchObject({ position: "fixed", width: "320px", height: "180px" });
    expect(told.map(({ type }) => type)).toEqual(["leave"]);
    vi.advanceTimersByTime(14_000);
    expect(frame.remove).not.toHaveBeenCalled();
    say({ type: "left", nonce: (told[0] as { nonce: number }).nonce });
    expect(frame.remove).toHaveBeenCalledOnce();
    expect(gone).toHaveBeenCalledOnce();
  });

  it("goes at once with nothing in it, where it cannot move, and while its process hangs", () => {
    const empty = setup();
    sendAway({ ...empty.all, send: undefined });
    expect(empty.gone).toHaveBeenCalledOnce();

    const stuck = setup({ canMove: false });
    sendAway({ ...stuck.all, move: true });
    expect(stuck.told).toEqual([]);
    expect(stuck.gone).toHaveBeenCalledOnce();

    const hung = setup();
    hung.process.hangs();
    sendAway(hung.all);
    expect(hung.frame.remove).toHaveBeenCalledOnce();
    expect(hung.gone).toHaveBeenCalledOnce();
  });

  it("goes when its process turns out to hang, or when it never answers", () => {
    const one = setup();
    sendAway(one.all);
    one.process.hangs();
    expect(one.gone).toHaveBeenCalledOnce();

    const other = setup();
    sendAway(other.all);
    vi.advanceTimersByTime(COMPOSITOR_PATIENCE_MS - 1);
    expect(other.gone).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(other.gone).toHaveBeenCalledOnce();
  });
});
