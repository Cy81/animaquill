import { effectNeedsShaders } from "@animaquill/render/effects";
import { transitionNeedsShaders } from "@animaquill/render/transitions";
import type { TransitionMedia } from "@animaquill/schema";
import { hasNoShaders } from "./transition-preview.ts";

/**
 * Whether this browser cannot draw something because it has no WebGL 2, as with its hardware
 * acceleration off: the tabs do not offer it then, and what a project has of it says so.
 */
export const cannotDrawEffect = (type: string): boolean =>
  effectNeedsShaders(type) && hasNoShaders();

export const cannotDrawTransition = (type: string | undefined, media: TransitionMedia): boolean =>
  media === "picture" && type !== undefined && transitionNeedsShaders(type) && hasNoShaders();
