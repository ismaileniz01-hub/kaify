# Rebuilt form check (trial)

A second form check next to the live one ([form-coach.md](form-coach.md)). It shows eight movements, picked by body part
(`GROUPS` in `moves.ts` is the only list). The page is `/library/form-trial`; nothing in the app links to it.
`moves.ts` also holds the rules of others. They are not in `GROUPS`, so they are not shown until their judge is proven.

## How a rep is judged

1. `lib/form-coach/pose-source.ts` reads the joints from the camera, as before. Pictures never leave the device.
2. `lib/form-judge/swings.ts` finds the reps from heights in the picture (`moves.ts`), which look the same from every side.
3. `features.ts` describes a rep as 20 moments of 19 joints, in space (turned to face the camera) and in the picture.
4. `net.ts` runs five small networks (about 35,000 numbers each). They answer: is this the movement at all, and how large is
   each mistake. The mean decides, with a limit per mistake and side of the person. The weights are in `models/<movement>.json`.
5. `judge.ts` turns this into one verdict: good, a mistake, another movement, or not seen. A rep that was not seen is never
   called good. Mistakes that cannot be told from where the phone stands are listed under `blind`, those often missed from there under `weak`; the result names both.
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

A movement is shown only when it passes both exams and names mistakes about as well as the squat. The limits were written down before the exam was opened, and the exam was
opened once.

- **Lab:** three sealed sets of films (other people, filmed from behind, movement copied from real recordings) that no network
  and no limit ever saw. Right reps called wrong at most 8 %, other movements refused at least 97 %, promised mistakes named
  at least 60 %, and at least one mistake promised from some side.
- **Real:** video of real people, counted by eye. At least 5 reps, 80 % found, 60 % of the right ones called right.

A mistake is "promised" from a side when the model names it reliably there. The others are listed per model as `blind`
(cannot be told from there) or `weak` (told when seen, but often missed). The result screen names both, so silence is never sold as praise.
The `weak` lists were set with the validation people and an earlier sealed exam, before this one was opened.

| Movement | Lab: right called wrong | Lab: promised mistakes named | Lab: all mistakes named | Lab: other movements refused | Real: found / called right | Real, quality unknown: found | Real: something else counted |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Squat | 0 of 51 | 38 of 50 | 49 of 87 | 6599 of 6686 | 62 / 59 of 68 | 6 of 6 | 7 |
| Side lunge | 0 of 119 | 52 of 56 | 70 of 101 | 6270 of 6272 | - | 14 of 14 | 7 |
| Push-up | 0 of 71 | 31 of 32 | 46 of 73 | 5852 of 5852 | 59 / 52 of 60 | 3 of 3 | 1 |
| Shoulder press | 0 of 75 | 40 of 45 | 48 of 97 | 6432 of 6496 | 50 / 46 of 56 | 7 of 14 | 8 |
| Lateral raise | 1 of 104 | 73 of 83 | 87 of 108 | 6940 of 6972 | 52 / 46 of 54 | 2 of 8 | 7 |
| Biceps curl | 1 of 73 | 50 of 68 | 72 of 116 | 6793 of 6804 | 37 / 32 of 38 | 17 of 19 | 23 |
| Lying leg raise | 0 of 86 | 45 of 46 | 47 of 51 | 5852 of 5852 | 6 / 6 of 6 | 4 of 4 | 4 |
| Hanging leg raise | 0 of 112 | 69 of 77 | 70 of 94 | 6972 of 6972 | 13 / 13 of 15 | - | 2 |

What this does not prove: the real clips hold right reps only, so naming mistakes is measured in the lab alone. The side lunge
rests on one or two real people, and its reps could not be judged by eye (10 of 14 were called right).

### As good as the squat

Nine more movements passed both exams but are held back: a movement is shown only when it names clear mistakes about as well
as the squat does. Counted over the validation people and the last two exams (the limits were tuned on the first), from the
better of the usual sides. A rep that was not counted at all is a missed mistake. "Clear" is a size a trainer would correct,
"small" is between a clean rep and that: for a push-up an elbow that stops at 85 to 96 degrees, for a squat a trunk that leans 50 to 59 degrees.

| Movement | Side | Clear mistakes named | Small mistakes named | The first mistake told is really there |
| --- | --- | --- | --- | --- |
| Squat | diagonal | 141 of 158 (89 %) | 12 of 45 (27 %) | 153 of 155 (99 %) |
| Side lunge | front | 85 of 91 (93 %) | 9 of 26 (35 %) | 94 of 98 (96 %) |
| Push-up | side | 116 of 133 (87 %) | 19 of 45 (42 %) | 135 of 137 (99 %) |
| Shoulder press | front | 182 of 187 (97 %) | 21 of 72 (29 %) | 203 of 206 (99 %) |
| Lateral raise | diagonal | 77 of 86 (90 %) | 6 of 13 (46 %) | 83 of 84 (99 %) |
| Biceps curl | diagonal | 185 of 212 (87 %) | 12 of 41 (29 %) | 197 of 201 (98 %) |
| Lying leg raise | side | 77 of 86 (90 %) | 20 of 28 (71 %) | 96 of 97 (99 %) |
| Hanging leg raise | side | 98 of 115 (85 %) | 10 of 32 (31 %) | 108 of 109 (99 %) |

Held back:

| Movement | Side | Clear mistakes named | Small mistakes named | The first mistake told is really there |
| --- | --- | --- | --- | --- |
| Pull-up | diagonal | 95 of 121 (79 %) | 16 of 45 (36 %) | 111 of 112 (99 %) |
| Leg extension | side | 84 of 107 (79 %) | 12 of 27 (44 %) | 96 of 99 (97 %) |
| Deadlift | diagonal | 126 of 167 (75 %) | 0 of 24 (0 %) | 126 of 128 (98 %) |
| Lunge | front | 65 of 89 (73 %) | 8 of 24 (33 %) | 73 of 74 (99 %) |
| Overhead triceps extension | diagonal | 60 of 86 (70 %) | 0 of 11 (0 %) | 60 of 63 (95 %) |
| Cable chest fly | diagonal | 69 of 111 (62 %) | 12 of 36 (33 %) | 81 of 85 (95 %) |
| Hip thrust | diagonal | 65 of 115 (57 %) | 1 of 26 (4 %) | 66 of 66 (100 %) |
| Lying triceps extension | side | 45 of 103 (44 %) | 5 of 24 (21 %) | 50 of 51 (98 %) |
| Glute bridge | side | 31 of 89 (35 %) | 13 of 41 (32 %) | 44 of 46 (96 %) |

What they miss: half pull-ups and half leg extensions are often not counted at all, so nothing is said; hips that do not open
in a deadlift; a knee that falls in seen from the side (lunge, hip thrust, bridge); arms that do not straighten (both triceps extensions);
elbows too far back in a fly.

Small mistakes are mostly not told, in the squat neither. More sensitive limits do not solve that: they find few more, and real
people who do it right are then told they are wrong (push-up 52 to 45 of 60, curl 32 to 27 of 38).

### Not shown, and why

| Movement | Lab: right called wrong | Lab: promised mistakes named | Lab: all mistakes named | Lab: other movements refused | Real: found / called right | Real, quality unknown: found | Real: something else counted |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Pull-up | 4 of 91 | 20 of 25 | 82 of 149 | 6884 of 6916 | 19 / 15 of 22 | 8 of 26 | 4 |
| Leg extension | 1 of 87 | 44 of 50 | 47 of 61 | 5833 of 5852 | 6 / 5 of 7 | - | 6 |
| Deadlift | 1 of 122 | 44 of 48 | 110 of 148 | 7125 of 7125 | 67 / 54 of 77 | 0 of 1 | 17 |
| Lunge | 2 of 96 | 21 of 27 | 36 of 96 | 6966 of 6972 | 62 / 58 of 64 | 5 of 5 | 4 |
| Overhead triceps extension | 7 of 119 | 18 of 18 | 33 of 92 | 6801 of 6804 | 17 / 17 of 17 | 7 of 16 | 1 |
| Cable chest fly | 0 of 103 | 17 of 25 | 25 of 90 | 6964 of 6972 | 23 / 23 of 23 | - | 5 |
| Hip thrust | 3 of 46 | 24 of 27 | 40 of 86 | 5684 of 5684 | 7 / 7 of 7 | - | 1 |
| Lying triceps extension | 0 of 60 | 6 of 10 | 19 of 84 | 5678 of 5684 | 7 / 7 of 7 | - | 12 |
| Glute bridge | 0 of 93 | 7 of 8 | 16 of 45 | 5684 of 5684 | 11 / 11 of 11 | 2 of 5 | 2 |
| Bench press | 0 of 56 | none promised | 6 of 74 | 5516 of 5516 | 16 / 16 of 16 | - | 4 |
| Leg press | 2 of 62 | none promised | 7 of 84 | 5851 of 5852 | 8 / 8 of 9 | - | 0 |
| Seated row | 1 of 87 | none promised | 18 of 109 | 6724 of 6734 | 8 / 8 of 8 | 12 of 17 | 13 |
| Inverted row | 3 of 93 | 7 of 15 | 33 of 110 | 6972 of 6972 | 25 / 25 of 28 | - | 4 |
| Preacher curl | 0 of 62 | 15 of 30 | 40 of 85 | 5682 of 5684 | 24 / 21 of 31 | - | 39 |
| Lat pulldown | 20 of 94 | 37 of 39 | 66 of 89 | 6382 of 6496 | 17 / 14 of 17 | 5 of 6 | 5 |
| Bent-over row | 6 of 68 | 8 of 12 | 39 of 90 | 6667 of 6734 | 27 / 24 of 28 | 4 of 4 | 23 |
| Triceps kickback | 4 of 84 | 39 of 44 | 65 of 119 | 6802 of 6804 | 14 / 14 of 21 | 4 of 4 | 15 |
| Triceps pushdown | 1 of 129 | 74 of 79 | 74 of 83 | 5929 of 5936 | 10 / 5 of 10 | 11 of 11 | 17 |
| Sit-up | 0 of 73 | 40 of 50 | 45 of 65 | 5852 of 5852 | 18 / 11 of 19 | - | 1 |
| Front raise | 1 of 123 | 63 of 80 | 83 of 108 | 6244 of 6272 | - | 14 of 18 | 17 |
| Bent-over rear raise | 5 of 95 | 54 of 56 | 85 of 113 | 6968 of 6972 | 11 / 4 of 11 | - | 18 |

The first nine passed both exams and are held back for the reason above. The others failed:

- Bench press, leg press, seated row: right reps are recognised, but no mistake is named reliably from any side.
- Inverted row, preacher curl: fewer than 60 % of the promised mistakes named. Lat pulldown, bent-over row: more than 8 % of the right reps called wrong.
- Triceps kickback, front raise: fewer than 80 % of the real reps found. Triceps pushdown, sit-up, rear raise: fewer than 60 % of the real right reps called right.
- Romanian deadlift, seated leg curl, upright row, dips, machine chest press, hip abduction: too few usable real clips, or the camera cannot read them.

Known weak spots: the curl counts other movements where the forearm goes the same way (seated curls, some talking with the
hands).

## What it cannot see

The pose model has no point on the spine, so a rounded back cannot be seen. For the deadlift and the row the start screen
says so. Which mistakes cannot be told from a side is stored per model under `blind` and shown after the set.

## Recording a set

After a set the person can mark reps that were judged wrong and share a file. It holds joint positions and verdicts, no
picture, no name and no clock time (`recording.ts`). Nothing is sent without that tap.
