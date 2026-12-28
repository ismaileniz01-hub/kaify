"use client";

import { useState, type CSSProperties } from "react";
import { COACHES, coachName, type CoachId } from "../coaches";
import { useLang } from "../texts";
import { DEMO_SCENES, type DemoScene } from "./demo-scenes";

/** When the news reaches a coach: the lead at once, the others one after the other. */
function heardAt(scene: DemoScene, coach: CoachId): number {
  const place = scene.others.indexOf(coach);
  return place < 0 ? 0.35 : 1.7 + place * 0.28;
}

const delay = (seconds: number) => ({ "--at": `${seconds}s` }) as CSSProperties;

function SceneCard({ scene }: { scene: DemoScene }) {
  const { t } = useLang();
  return (
    <div className="s-demo__card">
      <div className="s-demo__title">{t(`site.demo.${scene.id}.card`)}</div>

      {scene.plan ? (
        <ul className="s-demo__rows" lang="en">
          {scene.plan.map((row) => (
            <li key={row.name}>
              <span>
                {row.before ? <s>{row.before}</s> : null}
                <b>{row.name}</b>
              </span>
              <span>{row.now}</span>
            </li>
          ))}
        </ul>
      ) : null}

      {scene.meal ? (
        <dl className="s-demo__meal">
          <div>
            <dt>kcal</dt>
            <dd>{scene.meal.kcal}</dd>
          </div>
          {(["protein", "carbs", "fat"] as const).map((macro) => (
            <div key={macro}>
              <dt>{t(`analytics.${macro}`)}</dt>
              <dd>{scene.meal![macro]} g</dd>
            </div>
          ))}
        </dl>
      ) : null}

      {scene.scores ? (
        <ul className="s-demo__scores">
          {scene.scores.map((score) => (
            <li key={score.labelKey}>
              <span>{t(score.labelKey)}</span>
              <span className="s-demo__bar" aria-hidden>
                <i style={{ "--w": `${score.now}%` } as CSSProperties} />
                <i style={{ "--w": `${score.before}%` } as CSSProperties} />
              </span>
              <span>
                {score.now} <small>+{score.now - score.before}</small>
              </span>
            </li>
          ))}
        </ul>
      ) : null}

      {scene.minutes ? (
        <ul className="s-demo__rows">
          {scene.minutes.map((row) => (
            <li key={row.nameKey ?? row.name}>
              <b lang={row.name ? "en" : undefined}>{row.nameKey ? t(row.nameKey) : row.name}</b>
              <span>{typeof row.value === "number" ? t("site.demo.minutes", { n: row.value }) : row.value}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/**
 * The idea of the product in one interaction: you say one thing, the coach
 * whose job it is answers, and the other three react to it. All four scenes
 * are in the page from the start and share one grid cell, so nothing jumps.
 */
export function TeamDemo() {
  const { t } = useLang();
  const [active, setActive] = useState(0);
  // Counts the taps: the pictures replay their entrance on every one of them.
  const [beat, setBeat] = useState(0);
  const now = DEMO_SCENES[active];

  return (
    <section className="s-demo" aria-label={t("site.demo.region")} data-beat={beat % 2}>
      <ul className="s-demo__faces">
        {COACHES.map(({ id, name }) => (
          <li key={id} data-coach={id} data-lead={now.lead === id} style={delay(heardAt(now, id))}>
            <img src={`/site/team/${id}.webp`} width={420} height={540} alt="" />
            <span>{name}</span>
            <small>{t(`site.${id}.role`)}</small>
          </li>
        ))}
      </ul>

      <div className="s-demo__scenes">
        {DEMO_SCENES.map((scene, index) => (
          <div key={scene.id} className="s-demo__scene" data-on={index === active} aria-hidden={index !== active}>
            <p className="s-demo__you" style={delay(0.05)}>
              {t(`site.demo.${scene.id}.you`)}
            </p>
            <div className="s-demo__lead" data-coach={scene.lead} style={delay(0.6)}>
              <span>
                <strong>{coachName(scene.lead)}</strong> <small>{t(`site.${scene.lead}.role`)}</small>
              </span>
              <p>{t(`site.demo.${scene.id}.lead`)}</p>
              <SceneCard scene={scene} />
            </div>
            <div className="s-demo__others">
              <div className="s-demo__title" style={delay(1.5)}>
                {t("site.demo.knows")}
              </div>
              {scene.others.map((id, place) => (
                <p key={id} data-coach={id} style={delay(1.75 + place * 0.28)}>
                  <strong>{coachName(id)}</strong> {t(`site.demo.${scene.id}.${id}`)}
                </p>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="s-demo__ask" role="group" aria-label={t("site.demo.label")}>
        <span aria-hidden>{t("site.demo.label")}</span>
        <div>
          {DEMO_SCENES.map((scene, index) => (
            <button
              key={scene.id}
              type="button"
              aria-pressed={index === active}
              onClick={() => {
                setActive(index);
                setBeat((count) => count + 1);
              }}
            >
              {t(`site.demo.${scene.id}.you`)}
            </button>
          ))}
        </div>
      </div>

      <p className="sr-only" aria-live="polite">
        {beat > 0 ? `${coachName(now.lead)}: ${t(`site.demo.${now.id}.lead`)}` : ""}
      </p>
    </section>
  );
}
