import { useLayoutEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { sceneSourceOf } from "@animaquill/core";
import { Farewell, sendsNoPictures } from "@animaquill/scene";
import { useSession, useWorkbench } from "../app/context.ts";
import { openAgain } from "../graphics/open-again.ts";
import { sendAway } from "../preview/send-away.ts";
import { projectKeyOf } from "../workbench/session.ts";
import type { AuditionPlayer } from "./player.ts";
import { ScreenLink } from "./screen-link.ts";
import styles from "./AuditionScreen.module.css";

/** The pointer passes one card after the other, and each of them has a compositor of its own. */
const farewell = new Farewell(4, sendsNoPictures);

/** Without a place in the page yet, or anything in it. */
function newFrame(): HTMLIFrameElement {
  const frame = document.createElement("iframe");
  frame.className = styles.screen ?? "";
  frame.title = "";
  frame.tabIndex = -1;
  frame.setAttribute("aria-hidden", "true");
  frame.dataset["compositor"] = "audition";
  // No same-origin: what runs there has no way into the editor.
  frame.setAttribute("sandbox", "allow-scripts");
  return frame;
}

/**
 * The picture of something that plays on its own: a compositor of its own over what stands there
 * until its first picture comes. Nothing of it takes the mouse or the keyboard.
 */
export function AuditionScreen({ player }: { readonly player: AuditionPlayer }) {
  const workbench = useWorkbench();
  const { preview } = workbench;
  const { store } = useSession();
  const holder = useRef<HTMLDivElement>(null);
  const scene = useMemo(() => {
    const { plan, target } = player;
    return target.kind === "scene" ? sceneSourceOf(plan.state, target.id) : undefined;
  }, [player]);
  // Once people run it again in the preview, it does here as well.
  const heldBack = useSyncExternalStore(preview.subscribe, () => scene && preview.heldBack(scene));

  // Before the card is out of the page: a frame that was out of it once would load again.
  useLayoutEffect(() => {
    const place = holder.current;
    if (!place || !store) return;
    const files = workbench.projects.media(projectKeyOf(store));
    const { process } = preview;
    const open = (onLost: () => void) => {
      const frame = newFrame();
      const spot = scene && workbench.auditionOrigins.take(preview.retiredOrigins);
      const link = new ScreenLink({
        frame,
        setup: workbench.sceneSetup(spot?.origins),
        ...(heldBack && { heldBack }),
        plan: player.plan,
        media: (hash) => files.get(hash),
        standIn: (hash) => workbench.proxies?.standInFor(hash),
        preview,
        onScene: (status) => player.noteScene(status),
        onShown: () => (frame.dataset["shown"] = ""),
        onLost,
        onLateFocus: () => farewell.drop(frame),
      });
      const detach = player.attach(link);
      // The compositor says hello once it has loaded, so the link has to listen first.
      frame.src = workbench.compositorUrl;
      place.append(frame);
      return () => {
        detach();
        // Its card goes away with everything in it.
        const send = link.leave();
        const gone = () => {
          link.dispose();
          spot?.give(link.isInDoubt);
        };
        sendAway({ frame, farewell, send, process, move: true, gone });
      };
    };
    return process.keep(() => openAgain(open));
  }, [heldBack, player, preview, scene, store, workbench]);

  return <div ref={holder} className={styles.holder} />;
}
