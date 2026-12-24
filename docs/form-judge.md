# Rebuilt form check (trial)

A second form check next to the live one ([form-coach.md](form-coach.md)). It shows eight movements: squat, biceps curl,
shoulder press, push-up, lunge, bent-over row, lateral raise and lat pulldown. The page is `/library/form-trial`; nothing in the app links to it.
`moves.ts` also holds the rules of fourteen more. They are not in `READY`, so they are not shown until their judge is proven.

## How a rep is judged

1. `lib/form-coach/pose-source.ts` reads the joints from the camera, as before. Pictures never leave the device.
2. `lib/form-judge/swings.ts` finds the reps from heights in the picture (`moves.ts`), which look the same from every side.
3. `features.ts` describes a rep as 20 moments of 19 joints, in space (turned to face the camera) and in the picture.
4. `net.ts` runs five small networks (about 35,000 numbers each). They answer: is this the movement at all, and how large is
   each mistake. The mean decides, with a limit per mistake and side of the person. The weights are in `models/<movement>.json`.
5. `judge.ts` turns this into one verdict: good, a mistake, another movement, or not seen. A rep that was not seen is never
   called good. Mistakes that cannot be told from where the phone stands are listed under `blind` and named in the result.
   A lifted heel must also be measured (`heelRise`): real feet look different from those of the lab.
6. `reasons.ts` says why a movement was not counted. It measures the body (trunk, depth, feet, elbow) and names what is
   farthest from right reps; when nothing stands out it says how the movement goes. It never just asks for another exercise.
7. `session.ts` is one set: is the person in the picture, which reps were done, when it ends.

## Where the weights come from

They were trained outside this repository on 3D people that do each movement with mistakes of known size, filmed from all
sides and read by the same pose model. The features come from the code above, so training and app see the same numbers.
Each of the five networks never saw one of the five lab people, and the
limits come from the reps of that person. Clips of real people are used only to check.
Every model is blind to the joints that none of its mistakes is about (their weights are zero). In the lab the hands were
always up during a squat, so real squats with hanging arms were refused as another movement.

A new movement needs a row in `FAULTS` and `RULES` (`moves.ts`), words (`text.ts`), lines to mark (`lines.ts`), measured
reasons (`reasons.ts`, only those that separate right from wrong reps), its own films and a trained model.

## Proof (25 December 2026)

"Lab" is a sealed set of people that no network and no limit ever saw. "Real" is video of real people, counted by eye. Real
clips show whether right reps are called right and whether something else is counted; mistakes are only measured in the lab.

| Movement | Lab: right called wrong | Lab: mistakes named | Lab: other movements refused | Real: right called right | Real: something else counted |
| --- | --- | --- | --- | --- | --- |
| Squat | 0 of 103 | 122 of 153 | 560 of 560 | 49 of 58 | 1 |
| Biceps curl | 0 of 150 | 153 of 205 | 4184 of 4200 | 19 of 24 | 14 |
| Shoulder press | 8 of 141 | 99 of 173 | 3724 of 3724 | 33 of 42 | 3 |
| Push-up | 5 of 170 | 110 of 192 | 4186 of 4186 | 52 of 60 | 1 |
| Lunge | 7 of 185 | 75 of 163 | 4172 of 4172 | 29 of 31 | 3 |
| Bent-over row | 6 of 128 | 120 of 168 | 4161 of 4165 | 15 of 16 | 3 |
| Lateral raise | 1 of 186 | 137 of 180 | 4188 of 4193 | 29 of 30 | 10 |
| Lat pulldown | 3 of 154 | 144 of 189 | 3723 of 3724 | 12 of 12 | 1 |

The models before these called 48 of 58 squats, 9 of 24 curls and 30 of 42 presses right and counted something else 20,
44 and 1 times. Known weak spots: the curl still counts some talking with the hands, the raise counts cable flyes, and a
lunge from the side hides a knee that falls in. The limits of the squat were set again after its first sealed test, so its
row comes from a second set of films that was made afterwards.
The Romanian deadlift does well in the lab (148 of 198 mistakes named, 0 of 152 right reps called wrong) but there are only
two real reps to check it with, so it is not shown.

## What it cannot see

The pose model has no point on the spine, so a rounded back cannot be seen. For the deadlift and the row the start screen
says so. Which mistakes cannot be told from a side is stored per model under `blind` and shown after the set.

## Recording a set

After a set the person can mark reps that were judged wrong and share a file. It holds joint positions and verdicts, no
picture, no name and no clock time (`recording.ts`). Nothing is sent without that tap.
