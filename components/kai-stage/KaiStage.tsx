"use client";

import Link from "next/link";
import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { KaifyMark } from "@/components/brand/KaifyMark";
import { mountKaiEngine, type KaiApi, type KaiEvent, type KaiLines } from "./kai-engine";
import { KAI_INTRO_PENDING_ATTR, kaiIntroSeen, playKaiIntro } from "./kai-intro";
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

const KaiReadyContext = createContext(true);

/** False while the intro plays and Kai arrives: hold back anything heavy. */
export function useKaiReady(): boolean {
  return useContext(KaiReadyContext);
}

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
  /** A smaller Kai and no gauges, for a card that needs the height. */
  small?: boolean;
  /** The brand mark leads back to the website. */
  homeLink?: boolean;
  children: ReactNode;
};

/** Before paint in the browser; plain effect on the server, where neither runs. */
const useBrowserLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** Resolves when every layer of Kai is decoded (or failed, or took too long). */
function artDecoded(root: HTMLElement): Promise<unknown> {
  const images = Array.from(root.querySelectorAll<HTMLImageElement>(".kai img, .paws img"));
  return Promise.race([
    Promise.all(images.map((img) => img.decode().catch(() => undefined))),
    new Promise((resolve) => window.setTimeout(resolve, 6000)),
  ]);
}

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
  small = false,
  homeLink = false,
  children,
}: KaiStageProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const screenRef = useRef<HTMLDivElement>(null);
  const introRef = useRef<HTMLDivElement>(null);
  const apiRef = useRef<KaiApi | null>(null);
  const [ready, setReady] = useState(false);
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

  useBrowserLayoutEffect(() => {
    const root = rootRef.current;
    const screen = screenRef.current;
    const overlay = introRef.current;
    if (!root || !screen || !overlay) return;
    const api = mountKaiEngine(root, linesRef.current);
    apiRef.current = api;
    const timers: number[] = [];
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const art = artDecoded(root);
    // Kai appears whole: no wing first, body later.
    if (Array.from(root.querySelectorAll<HTMLImageElement>(".kai img")).some((img) => !img.complete)) {
      root.classList.add("loading");
      void art.then(() => root.classList.remove("loading"));
    }

    // Waking the whole page restyles all of it, which takes a slow phone a few
    // hundred ms. Done while the intro's last frame stands still, nobody sees it.
    const release = () => {
      screen.removeAttribute("inert");
      root.classList.remove("held");
    };

    const enter = () => {
      release();
      root.classList.remove("pre");
      root.classList.add("enter");
      api.pose("hidden");
      timers.push(window.setTimeout(() => api.pose("idle"), 450));
      timers.push(
        window.setTimeout(() => {
          root.classList.remove("enter");
          api.setReady(true);
          api.react(greetingRef.current);
          setReady(true);
        }, 1300),
      );
    };

    let handle: ReturnType<typeof playKaiIntro> | null = null;
    if (intro && !reduce && !kaiIntroSeen()) {
      root.classList.add("pre", "held");
      screen.setAttribute("inert", "");
      handle = playKaiIntro(overlay, enter, art, release);
    } else {
      api.setReady(true);
      timers.push(
        window.setTimeout(() => {
          api.react(greetingRef.current);
          setReady(true);
        }, 600),
      );
    }

    document.documentElement.removeAttribute(KAI_INTRO_PENDING_ATTR);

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
      <div ref={rootRef} className="kstage" data-small={small || undefined}>
        <div className="sky" aria-hidden dangerouslySetInnerHTML={html.sky} />
        <div ref={screenRef} className="screen">
          <div className="brand">
            {homeLink ? (
              <Link href="/" aria-label="Kaify Ai">
                <KaifyMark size={13} />
              </Link>
            ) : (
              <KaifyMark size={13} />
            )}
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
            <div className="card">
              <KaiReadyContext.Provider value={ready}>{children}</KaiReadyContext.Provider>
            </div>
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
