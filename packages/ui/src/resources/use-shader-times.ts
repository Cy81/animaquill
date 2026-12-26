import { useSyncExternalStore } from "react";
import { shaderLife } from "./transition-preview.ts";

/**
 * Draws a part of the page anew once shaders run again, or are not waited for any more. For all
 * that shows a small picture made with them, or asks `cannotDrawEffect` or `cannotDrawTransition`.
 */
export const useShaderTimes = (): number =>
  useSyncExternalStore(shaderLife.subscribe, shaderLife.getSnapshot);
