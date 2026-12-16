# Form coach: how the live form check reads an exercise

This page is the single entry point for anyone (person or agent) who works on the live form check:
the rules it reads before a set, the analysis during it and the result after it.

## The idea in one minute

1. The user picks an exercise from the library.
2. `getInstruction("library.ex.gym.lat_pulldown")` returns one object with all rules for it.
3. The app shows where to put the phone (`view.<view>`) and waits until `landmarks` are visible.
4. The user stands still for 2 seconds. Resting values are measured (calibration).
5. During the set the analyser computes only `signals`, counts reps with `rep` and looks only for `checks`.
6. A mistake turns that part of the body red at once. At most one short `cue` is spoken at a time.
7. What was seen is turned into a `SetResult` with the rules in `SESSION_RULES`.
8. The app shows the result in the user's language, by id.

The analyser never guesses the exercise and never looks for a mistake that is not in `checks`.

## Where things are

| File in `lib/form-coach/` | Holds | Size |
| --- | --- | --- |
| `types.ts` | The contract: landmarks, signals, `SetResult` | – |
| `signals.ts` | What can be measured, e.g. knee angle, hip sag | shared |
| `issues.ts` | Every known mistake, its severity and how to detect it | 86, shared |
| `patterns.ts` | Movement families: rep rule, breathing, tempo, stricter or looser limits | shared |
| `exercises.ts` | One row per exercise: pattern, level, camera view, muscles, mistakes | 102 |
| `instruction.ts` | `getInstruction()` joins the above; `SESSION_RULES` holds timing and scoring | – |
| `text/<lang>.json` | All written guides, mistakes, cues and advice, found by id | one per language |
| `load-text.ts` | `loadFormText(lang)`, falls back to English | – |
| `pose.ts` | Loads MediaPipe, turns a camera picture into body points | – |
| `tracker.ts` | Follows every joint: undoes left/right mix-ups, jumps and short gaps | – |
| `frame.ts` | Smooths the points, finds the near side and the camera position, computes each signal | – |
| `model-choice.ts` | Decides whether the largest model is offered on this phone | – |
| `rep-counter.ts` | Counts swings of one number; knows nothing about exercises | – |
| `analyser.ts` | `createSetAnalyser()`: calibration, reps, checks, cues, automatic end | – |
| `result.ts` | `summarizeSet()`: turns a set into a `SetResult` | – |
| `body-lines.ts` | Which lines of the body turn red for each signal | – |
| `voice.ts` | Speaks counts and cues, or plays a tone if the phone has no voice for the language | – |

The screen is `components/form-coach/FormCheckDialog.tsx`. Next to it are the camera (`useFormCamera.ts`)
and the drawing of the body (`paint-body.ts`).
It opens from the exercise sheet in the library.

A rule lives in one place. "Hips sag" is written once and used by every push-up and plank.

## MediaPipe and privacy

- `@mediapipe/tasks-vision` is pinned to exactly **0.10.35**. Versions from 1.0.0 on send usage logs to
  Google. `form-coach-mediapipe.test.ts` fails if the version or the address changes. Read the package
  before any upgrade, and change `MEDIAPIPE_VERSION` in `pose.ts` with it.
- `scripts/copy-mediapipe.mjs` copies the WebAssembly files to `public/` before `dev` and `build`. The
  models are in the repository. Nothing loads from Google.
- **Three models:** `full` for normal phones, `lite` for weak ones, `heavy` (31 MB) for "More exact tracking".
  That switch appears only after a set in which `full` needed 35 ms or less per picture. It is off until the
  user turns it on, and disappears if `heavy` turns out slower than 90 ms. On our recordings `heavy` halved
  the trembling of knees and feet; counted reps were the same and angles differed by up to 5 degrees.
- The first use downloads about 13 MB. The browser keeps it afterwards.
- Product pages allow `wasm-unsafe-eval` and `camera=(self)`. Public pages may not run WebAssembly.
- The video is never recorded or sent. The privacy policy says so; keep it true.

## Joints

- All joints are drawn, with hands, feet and head. A joint the model is unsure about is drawn faintly.
- The joint that does the work shows its angle live. It turns green when the rep is deep enough. The result
  shows the typical smallest and largest angle (`SetResult.angle`).
- **Tracker:** left and right swapped for up to 600 ms are swapped back, a joint that jumps further than a body
  can move is held for up to 200 ms, a joint hidden for up to 250 ms stays known. If the model insists longer,
  the model is right. With errors put into real recordings on purpose, the worst angle error fell from 81 to
  14 degrees and the typical one to below 1. Clean recordings are unchanged.
- **Camera position:** if an exercise needs a side view but the person is seen from the front (or the other way
  round), the app asks them to turn for up to 8 seconds. After that it only counts reps and lists the mistakes
  as not checked. Front and diagonal were measured on recordings; a true side view was not.
- **Hands:** the middle of the knuckles is point 33 (left) and 34 (right). The wrist is judged from the side only.

## What the camera may claim

| Level | Exercises | The app says |
| --- | --- | --- |
| `full` | 46 | Reps and form |
| `partial` | 38 | Reps and part of the form |
| `count` | 14 | Reps, range and speed only, because the machine hides the body. No score |
| `timer` | 4 | Time only |

- Mistakes the chosen view cannot show are in `notChecked`. Show them as "not checked", never as "correct".
- Pose models see joints, not the spine. A rounded back is never claimed.
- If fewer than 70 % of the frames are readable, or there are fewer than 3 reps, there is no score.
- Do not present the result as medical advice, and do not promise injury prevention.

## During a set: how the coach reacts

- **Red:** a limit broken for 250 ms during a rep colours the wrong part, on the wrong side, and the edges of
  the picture, and shows the `cue` in large type. Mistakes only known at the end of a rep (depth, speed) show then.
- From the side or at an angle only the near side is judged. From the front or back both sides are.
- **Voice:** the same mistake in a second rep in a row is spoken, at most every 6 seconds (15 for a `tip`).
  `stop` is spoken at once.
- **Praise:** a spoken mistake that is gone in a rep without any other mistake is praised once.
- **Goal:** the planned reps of the sheet are shown as "3/8". The last two reps and the goal are announced.
  The set never ends because of the goal.
- **Android:** the WebView cannot speak, so `SpeakPlugin.java` uses the phone's voice. Until a store build
  with it is installed, Android plays tones only.

## From set to result

These rules are data in `SESSION_RULES`.

- A mistake must last 150 ms inside a rep to count for that rep.
- After the set, a mistake is reported if it appears in at least 30 % of the reps and at least 2 reps.
- At most 2 mistakes are reported, most serious first.
- Score = 100 − Σ (penalty × share of reps). Penalties: stop 60, fix 35, tip 15.
- One piece of advice: stop and check, lighten, fix one thing, keep, progress, or not enough data.
- The score is computed but **not shown**, and "progress" (a harder set) is never advised while
  `SESSION_RULES.limitsAreProven` is false.
- Below 8 pictures per second, speed is not judged.
- `SetResult` is shown once and not stored. The user can copy the reps into the workout log.

`SetResult` contains only codes and numbers. It can be stored, compared over time and shown in any
language. `instructionVersion` says which rules produced it; raise `INSTRUCTION_VERSION` when limits change.

Camera frames stay on the device. Only `SetResult` may be stored.

## What is not proven yet

- **The limits are starting values.** They come from published technique guides, not from measurements
  with our camera setup. Before users see a score, record real sets (correct and wrong), compare them with
  a trainer's judgement and adjust `signals.ts`, `issues.ts` and `patterns.ts`.
- It was tried with three open videos (squat, deadlift, bent-over row) and with drawn stick figures for
  the rest. **No real phone and no machine exercise was tried yet.** Four limits that gave false alarms on
  correct reps were loosened (`heels_lift`, `knee_angle_changes`, `bar_drifts`, `torso_rises`).
- `neck_off_line` gave false alarms on a correct row and deadlift, so those exercises do not use it.
- `wrist_bends` and `uneven_arms` were tried with drawn figures only. Straight wrists were measured on recordings.
- `bounces` is not checked by the camera: the points are not steady enough for such a short moment.
- **No trainer has approved the written guides.**
- Turkish, English, German, French, Spanish, Italian and Arabic were written one by one (`HAND_WRITTEN` in
  `load-text.ts`), but not checked by native speakers. **The other languages have no file yet and show
  English.** A file added later by machine translation must not be listed in `HAND_WRITTEN`.

## Adding or changing things

- **Exercise:** add it to `lib/exercise-library.ts`, add a row in `exercises.ts`, add its text in every
  `text/*.json` (or reuse one with `textOf`).
- **Mistake:** add it to `issues.ts` and to `issues` in every `text/*.json`.
- **Limit for one movement family:** override it under `detect` in `patterns.ts`, not in `issues.ts`.
- Run `npx vitest run tests/unit/form-coach`. It fails when an exercise, id or translation is missing.
