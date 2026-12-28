# Form coach: how the live form check reads an exercise

This page is the single entry point for anyone (person or agent) who works on the live form check:
the rules it reads before a set, the analysis during it and the result after it.

> **Shelved since 2026-12-26.** The camera button is hidden (`IS_CAMERA_ON` in `lib/form-coach/camera.ts`); the films in
> [exercise-films.md](exercise-films.md) took its place. The written guides and the timer still use this code.

## The idea in one minute

1. The user presses "Start" next to an exercise of the plan from Alex, or picks one from the library.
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
| `exercises.ts` | One row per exercise: pattern, level, camera view, muscles, mistakes | 110 |
| `measured.ts` | Rep rules and limits of single exercises, each chosen on lab films; `null` = told as "not checked" | – |
| `instruction.ts` | `getInstruction()` joins the above (exercise before family before mistake); `SESSION_RULES` holds timing and scoring | – |
| `text/<lang>.json` | All written guides, mistakes, cues and advice, found by id | one per language |
| `load-text.ts` | `loadFormText(lang)`, falls back to English | – |
| `tolerances.ts` | How much of a flaw is still fine, for each exercise by itself; `null` = not judged | – |
| `limits.ts` | Compares a measurement over time with its limit | – |
| `pose.ts` | Loads MediaPipe | – |
| `pose-reader.ts` | One picture in, the points of the chosen person out | – |
| `pose-source.ts`, `pose.worker.ts` | Run the reader beside the page, or on the page where a browser cannot | – |
| `focus.ts`, `start-poses.ts` | Choose the person who trains and stay with them, see "Only the person who trains" | – |
| `tracker.ts` | Follows every joint: undoes left/right mix-ups, jumps and short gaps | – |
| `upright.ts` | For people on a bench: turns the picture so the head is at the top, and the points back | – |
| `outline.ts` | Reads the edge of the back from the body mask | – |
| `frame.ts` | Smooths the points, finds the near side and the camera position, computes each signal | – |
| `places.ts` | From which camera positions an exercise can be counted and which mistakes were proven there | – |
| `talk.ts` | Decides when the coach says something between corrections | – |
| `model-choice.ts` | Decides whether the largest model is offered on this phone | – |
| `despike.ts`, `body-shape.ts` | Bridge wrong readings behind a weight; check that the body really came back after a rep | – |
| `rep-counter.ts` | Counts swings of one number; knows nothing about exercises | – |
| `analyser.ts` | `createSetAnalyser()`: calibration, reps, checks, cues, automatic end | – |
| `result.ts` | `summarizeSet()`: turns a set into a `SetResult` | – |
| `takes.ts` | Keeps the joints of the worst and the cleanest rep for the moving drawing in the result. Never a picture | – |
| `glue.ts` | Shows a picture once it was read, with the body exactly as it was in that picture; keeps the body over short gaps | – |
| `body-lines.ts` | Which lines of the body turn red for each signal | – |
| `voice.ts` | Speaks counts and cues, or plays a tone if the phone has no voice for the language | – |

The screen is `components/form-coach/FormCheckDialog.tsx`. Next to it are the camera (`useFormCamera.ts`),
the drawing of the body (`paint-body.ts`), the result (`SetResultView.tsx`) and the moving drawing in it (`Replay.tsx`).
It opens from the exercise sheet in the library and from a workout (see "A whole workout").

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

## Only the person who trains

The model finds one person per picture, so others are found by covering who is already known (`focus.ts`).

- **Choice:** near, in the middle, completely in the picture, and standing, sitting or lying as the exercise begins
  (`START_POSES`). Somebody nearer who is in the middle of a movement is given 4 seconds to come back to the start.
  Whoever bends and stretches as this exercise does counts more than somebody who only stands there.
- While nobody is ready everybody is compared again every 4 seconds. When the set runs the choice is locked.
- **Locked for good** ("Locked on you"): after the first rep, after 4 seconds of a held position, or after a tap. From
  then on nobody else is looked for until the set ends.
- **Next sets of the workout** look for the same person first: same clothes, same place, same size (`Known`). Colours
  alone are not enough, because about three in ten strangers wear similar ones. Forgotten when the workout is closed.
- **Afterwards** the model sees only the surroundings of this person. Whoever steps in front is told apart by place, size,
  speed and the colour of the clothes; the picture where that happened is not used. A rep that was partly hidden is
  counted but not judged.
- **Second thoughts:** if the set runs, others are in the picture and nothing was counted for 5.5 seconds, everybody is
  compared again, at most three times. If it is the same person the set simply goes on.
- **A tap** on a person says "this is me", before or during the set. It is never doubted. If nobody is found there, the
  choice is automatic again. On somebody else it starts the count anew; on oneself, beside everybody, or on a person
  lost in a running set it does not.
- Colours are compared on the device for the length of the set. No face is recognised and nothing is kept.

## Smooth

- The model runs in a web worker. The page only draws. Picture and body are painted into one canvas (`film-strip.ts`, `glue.ts`), 0.1 to 0.28 s after the camera saw them, so the body cannot run behind the person or have another size than the picture.
- In the real app with the largest scene of the lab, 99 % of the screen pictures came within 17 ms, also with the
  processor slowed down 4 to 6 times. This was a computer, not a phone.
- If a phone is too slow, the app changes to the smaller model by itself.

## Not too strict

- `TOLERANCES` lies between sets with small flaws and sets with the real mistake. Small flaws pass without a word.
- A mistake in a single rep colours the body at most; it is spoken after the second rep in a row and reported only
  from 30 % of the reps on.
- `EASY_TO_MISS`: mistakes that are reported when plain, but are also listed as something to mind.

- **Gentle or firm:** `stop` mistakes, and others far beyond their limit, are shown in red with "Careful!" and spoken
  firmly (`limits.ts`, `LiveState.isFirm`). Everything else that is worth a word is amber and friendly.
- A set of fewer than 3 reps is not judged, except that a `stop` mistake called out in it is also in the result.

## Body and joints

- The whole body is covered with light (`body-suit.ts`). The wrong part turns amber or red, and its joints grow, so it is
  not told by colour alone. A clean rep lights up green.
- Corners close around the person like the lens of a camera when the choice is locked. With "less motion" nothing moves.
- All joints are drawn, with hands, feet and head. A joint the model is unsure about is drawn faintly.
- The joint that does the work shows its angle live. It turns green when the rep is deep enough. The result
  shows the typical smallest and largest angle (`SetResult.angle`).
- **Tracker:** left and right swapped for up to 600 ms are swapped back, a joint that jumps further than a body
  can move is held for up to 200 ms, a joint hidden for up to 250 ms stays known. If the model insists longer,
  the model is right. With errors put into real recordings on purpose, the worst angle error fell from 81 to
  14 degrees and the typical one to below 1. Clean recordings are unchanged.
- **Camera anywhere:** the phone may stand to the left, right, front, back or at an angle. `turnFrame` turns the 3D
  points as if the camera stood where the rules expect it, so reps count from nearly everywhere. `places.ts` holds
  what about 1400 lab films from all around showed: where reps cannot be counted (the person is asked to move the
  phone or themselves) and which mistakes may still be named. All other mistakes are listed as not checked.
- If the person is not seen well, the count stops and the app says so ("move").
- **On a bench** (`lying` in `patterns.ts`) the picture is turned before the model sees it. Badly placed joints fell
  from 18-28 % to about 3 % with the camera at 60 degrees.
- **No waiting needed:** someone who starts at once is followed after 5 seconds, from the start of their own movement.
- **Hands:** the middle of the knuckles is point 33 (left) and 34 (right). The wrist is judged from the side only.

## What the camera may claim

| Level | Exercises | The app says |
| --- | --- | --- |
| `full` | 49 | Reps and form |
| `partial` | 56 | Reps and part of the form |
| `count` | 0 | Reps, range and speed only. No exercise needs it any more |
| `timer` | 5 | Time only |

- Mistakes the chosen view cannot show are in `notChecked`. Show them as "not checked", never as "correct".
- Pose models see joints, not the spine. A round or hollow back is judged from the edge of the body, from the side
  only, and only while no arm or weight hides it. `outputSegmentationMasks` is on for those exercises only; it adds
  about 2 ms per picture on a desktop.
- The angle of a joint is shown only where it was close to the truth. Bench, bent-over rows, face pulls and hip
  thrusts show none.
- If fewer than 70 % of the frames are readable, or there are fewer than 3 reps, there is no score.
- Do not present the result as medical advice, and do not promise injury prevention.

## During a set: how the coach reacts

- **Red:** a limit broken for 250 ms during a rep colours the wrong part, on the wrong side, and the edges of
  the picture, and shows the `cue` in large type. Mistakes only known at the end of a rep (depth, speed) show then.
- From the side or at an angle only the near side is judged. From the front or back both sides are.
- **Voice:** the same mistake in a second rep in a row is spoken, at most every 6 seconds (15 for a `tip`).
  `stop` is spoken at once.
- **Praise:** a spoken mistake that is gone in a rep without any other mistake is praised once.
- **Talk** (`talk.ts`): encouragement when a rep gets hard, at half time and near the goal, a reminder of the posture, a
  word when someone stands still. At least 9 seconds apart, 4 seconds after a correction, never over another line and
  never the same line twice in a row.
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
- From the library the result is shown once and not stored. In a workout its figures are kept, see below.

`SetResult` contains only codes and numbers. It can be stored, compared over time and shown in any
language. `instructionVersion` says which rules produced it; raise `INSTRUCTION_VERSION` when limits change.

Camera frames stay on the device. Only figures may be stored.

## A whole workout

`components/workout/WorkoutRunner.tsx` guides through a plan: exercise, sets, rest, next exercise, result.

| File | Does |
| --- | --- |
| `lib/training/plan-to-run.ts`, `match-exercise.ts` | Turns the plan card from Alex (free text, any spelling) into exercises of the library. What is not recognised is done without the camera |
| `lib/training/alternatives.ts` | "Swap": the best other exercise for the same purpose; every further press gives the next one |
| `lib/training/workout-run.ts` | The state of a workout, its summary and verdict. Kept on the device for 10 hours, so it can be resumed |
| `lib/training/workout-report.ts` | What Alex learns |
| `components/workout/WorkoutResult.tsx` | The result screen. Full sets bring confetti. It never judges reps that the camera did not see |

- It starts from the plan card in the chat and from the plan in the library. "Finish workout" is always there; with
  sets left it asks once more.
- Every exercise can be done without the camera.
- After a set with a mistake the coach says the advice of the result, and the cue before the next set. Praise and "give it
  everything" are only for sets without one (`correctionOf`).
- **Report to Alex:** `POST /api/workout/session` takes `report`: known keys and numbers only, never free text. The
  server writes one compact JSON note (at most 320 characters, about 90 tokens) into
  `user_coaching_state.last_workout_summary`. There is only ever one note, and it replaces the last one. When it
  gets too long, good exercises are dropped first. Example:
  `{"d":"2026-12-17","min":42,"sets":"9/10","ex":["bench_press 3x8@60 clean82 fix:elbows_flare"],"skip":["lunge"]}`
- The privacy policy names these figures.

## What is not proven yet

- **No real phone in a real gym yet, and no trainer has checked the limits.** They were tuned on 3D people with known
  joints and tried on people the rules had never seen. Numbers, weak spots and next steps:
  [form-coach-roadmap.md](form-coach-roadmap.md). The score stays hidden until then.
- `neck_off_line` gave false alarms on a correct row and deadlift, so those exercises do not use it.
- `bounces` is not checked by the camera: the points are not steady enough for such a short moment.
- **No trainer has approved the written guides.**
- **Languages:** all 54 app languages have every screen and voice line of the live coach and all mistakes. The lists are
  in `load-text.ts`. The written guide of each exercise exists in 15 of them:
  - `FULL_TEXT`: Turkish, English, German, French, Spanish, Italian, Arabic.
  - `MACHINE_GUIDES`: Portuguese, Russian, Chinese, Hindi, Japanese, Korean, Indonesian, Dutch. Translated by a machine, and
    the app says so above the guide. Their safety warnings were written by hand.
  - `LIVE_TEXT`: the other 37 show the guide in English.

  Nothing was checked by native speakers.

## Adding or changing things

- **Exercise:** add it to `lib/exercise-library.ts`, add a row in `exercises.ts`, add its text in every
  `text/*.json` of `FULL_TEXT` (or reuse one with `textOf`).
- **Mistake:** add it to `issues.ts` and to `issues` in every `text/*.json`.
- **Limit for one movement family:** override it under `detect` in `patterns.ts`, not in `issues.ts`.
  For one exercise: `measured.ts`.
- Run `npx vitest run tests/unit/form-coach`. It fails when an exercise, id or translation is missing.
