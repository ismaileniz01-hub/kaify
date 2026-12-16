# Form coach: how the live form check reads an exercise

This page is the single entry point for anyone (person or agent) who builds the camera feature.
The camera and the pose model are **not built yet**. What exists is everything they need to read
before a set and everything they must return after one.

## The idea in one minute

1. The user picks an exercise from the library.
2. `getInstruction("library.ex.gym.lat_pulldown")` returns one object with all rules for it.
3. The app shows where to put the phone (`view.<view>`) and waits until `landmarks` are visible.
4. The user stands still for 2 seconds. Resting values are measured (calibration).
5. During the set the analyser computes only `signals`, counts reps with `rep` and looks only for `checks`.
6. It speaks at most one short `cue` at a time.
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

A rule lives in one place. "Hips sag" is written once and used by every push-up and plank.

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

## From set to result

These rules are data in `SESSION_RULES`. The function that applies them ships together with the camera,
because this repository does not keep modules the app does not use yet.

- A mistake must last 150 ms inside a rep to count for that rep.
- A cue is spoken after the same mistake in 2 reps in a row, at most every 6 seconds. `stop` is spoken at once.
- After the set, a mistake is reported if it appears in at least 30 % of the reps and at least 2 reps.
- At most 2 mistakes are reported, most serious first.
- Score = 100 − Σ (penalty × share of reps). Penalties: stop 60, fix 35, tip 15.
- One piece of advice: stop and check, lighten, fix one thing, keep, progress, or not enough data.

`SetResult` contains only codes and numbers. It can be stored, compared over time and shown in any
language. `instructionVersion` says which rules produced it; raise `INSTRUCTION_VERSION` when limits change.

Camera frames stay on the device. Only `SetResult` may be stored.

## What is not proven yet

- **The limits are starting values.** They come from published technique guides, not from measurements
  with our camera setup. Before users see a score, record real sets (correct and wrong), compare them with
  a trainer's judgement and adjust `signals.ts`, `issues.ts` and `patterns.ts`.
- **No trainer has approved the written guides.**
- Turkish, English, German, French, Spanish, Italian and Arabic were written one by one (`HAND_WRITTEN` in
  `load-text.ts`), but not checked by native speakers. **The other languages have no file yet and show
  English.** A file added later by machine translation must not be listed in `HAND_WRITTEN`.

## Adding or changing things

- **Exercise:** add it to `lib/exercise-library.ts`, add a row in `exercises.ts`, add its text in every
  `text/*.json` (or reuse one with `textOf`).
- **Mistake:** add it to `issues.ts` and to `issues` in every `text/*.json`.
- **Limit for one movement family:** override it under `detect` in `patterns.ts`, not in `issues.ts`.
- Run `npx vitest run tests/unit/form-coach.test.ts`. It fails when an exercise, id or translation is missing.
