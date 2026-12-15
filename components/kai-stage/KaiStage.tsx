"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { KaifyMark } from "@/components/brand/KaifyMark";
import { mountKaiEngine, type KaiApi, type KaiEvent, type KaiLines } from "./kai-engine";
import { kaiIntroSeen, playKaiIntro } from "./kai-intro";
import {
  KAI_STAGE_SKY,
  kaiStageHud,
  kaiStageIntro,
  kaiStageKai,
  kaiStagePaws,
} from "./kai-stage-markup";
import "./kai-stage.css";

export type KaiStageLabels = {
  pulse: string;
  coaches: string;
  online: string;
  tagline: string;
  tap: string;
  skip: string;
};

/** What the form inside the stage can ask Kai to do. Safe to call any time. */
export type KaiControls = {
  react: (event: KaiEvent) => void;
  speak: (text: string, ms?: number) => void;
  typed: () => void;
  lookAtPoint: (x: number, y: number) => void;
};

const noop: KaiControls = {
  react: () => undefined,
  speak: () => undefined,
  typed: () => undefined,
  lookAtPoint: () => undefined,
};

const KaiContext = createContext<KaiControls>(noop);

export function useKai(): KaiControls {
  return useContext(KaiContext);
}

type KaiStageProps = {
  lines: KaiLines;
  labels: KaiStageLabels;
  /** Folder holding base/wing/tail/clawl/clawr.webp ("/kai" on the web). */
  assetBase: string;
  headerRight?: ReactNode;
  footer?: ReactNode;
  /** Play the first-launch intro when it has not been seen on this device. */
  intro?: boolean;
  /** What Kai does once the stage is ready (default: say hello). */
  greeting?: KaiEvent;
  children: ReactNode;
};

/**
 * The Kai login stage: animated background, Kai hanging over the card, and
 * the first-launch intro. The form goes in as children and talks to Kai via
 * useKai(). Markup is static (no user data), so it is set once as HTML and
 * the engine animates it without React re-renders.
 */
export function KaiStage({
  lines,
  labels,
  assetBase,
  headerRight,
  footer,
  intro = true,
  greeting = "hello",
  children,
}: KaiStageProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const screenRef = useRef<HTMLDivElement>(null);
  const introRef = useRef<HTMLDivElement>(null);
  const apiRef = useRef<KaiApi | null>(null);
  const linesRef = useRef(lines);
  linesRef.current = lines;
  const greetingRef = useRef(greeting);
  greetingRef.current = greeting;

  // Built once. The engine animates these exact nodes, and React replaces them
  // whenever it gets a new HTML object, so a language change (the dictionary
  // arrives after the first paint) must only touch the text: see below.
  const [html] = useState(() => ({
    sky: { __html: KAI_STAGE_SKY },
    hud: { __html: kaiStageHud(labels) },
    kai: { __html: kaiStageKai(assetBase) },
    paws: { __html: kaiStagePaws(assetBase) },
    intro: { __html: kaiStageIntro(labels) },
  }));

  useEffect(() => {
    const root = rootRef.current;
    const screen = screenRef.current;
    const overlay = introRef.current;
    if (!root || !screen || !overlay) return;
    const api = mountKaiEngine(root, linesRef.current);
    apiRef.current = api;
    const timers: number[] = [];
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const enter = () => {
      screen.removeAttribute("inert");
      root.classList.remove("pre");
      root.classList.add("enter");
      api.pose("hidden");
      timers.push(window.setTimeout(() => api.pose("idle"), 450));
      timers.push(
        window.setTimeout(() => {
          root.classList.remove("enter");
          api.setReady(true);
          api.react(greetingRef.current);
        }, 1300),
      );
    };

    let handle: ReturnType<typeof playKaiIntro> | null = null;
    if (intro && !reduce && !kaiIntroSeen()) {
      root.classList.add("pre");
      screen.setAttribute("inert", "");
      handle = playKaiIntro(overlay, enter);
    } else {
      api.setReady(true);
      timers.push(window.setTimeout(() => api.react(greetingRef.current), 600));
    }

    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      handle?.destroy();
      api.destroy();
      apiRef.current = null;
    };
  }, [intro]);

  useEffect(() => {
    rootRef.current?.querySelectorAll<HTMLElement>("[data-label]").forEach((el) => {
      el.textContent = labels[el.dataset.label as keyof KaiStageLabels];
    });
  }, [labels]);
  useEffect(() => {
    apiRef.current?.setLines(lines);
  }, [lines]);

  const controls = useMemo<KaiControls>(
    () => ({
      react: (event) => apiRef.current?.react(event),
      speak: (text, ms) => apiRef.current?.speak(text, ms),
      typed: () => apiRef.current?.typed(),
      lookAtPoint: (x, y) => apiRef.current?.lookAtPoint(x, y),
    }),
    [],
  );

  return (
    <KaiContext.Provider value={controls}>
      <div ref={rootRef} className="kstage">
        <div className="sky" aria-hidden dangerouslySetInnerHTML={html.sky} />
        <div ref={screenRef} className="screen">
          <div className="brand">
            <KaifyMark size={13} />
            {headerRight}
          </div>
          <div className="hud" aria-hidden dangerouslySetInnerHTML={html.hud} />
          <div className="card-wrap">
            <div
              className="kai kai-box"
              data-pose="idle"
              data-eyes="open"
              data-brows="none"
              data-blush="off"
              aria-hidden
              dangerouslySetInnerHTML={html.kai}
            />
            <div className="zz" aria-hidden>
              <span>z</span>
              <span>z</span>
              <span>z</span>
            </div>
            <div className="say" role="status" aria-live="polite">
              <b aria-hidden>KAI</b>
              <span />
            </div>
            <div className="card">{children}</div>
            <div className="paws" aria-hidden dangerouslySetInnerHTML={html.paws} />
          </div>
          {footer && <div className="foot">{footer}</div>}
        </div>
        <div ref={introRef} className="intro" dangerouslySetInnerHTML={html.intro} />
        <div className="vignette" aria-hidden />
        <div className="grain" aria-hidden />
      </div>
    </KaiContext.Provider>
  );
}
