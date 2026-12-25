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

### What a coach would say

A judge that only knows right and wrong keeps quiet about a trunk that leans a little too far. A coach does not.

- **Clear mistake:** the rep is wrong and is corrected at once.
- **Small mistake:** the rep stays right, but the person hears what to change ("Right. Keep your chest up"). When the judge is
  sure, it says so at once (`once` in the model); when it is less sure, only if the same thing comes back within three reps
  (`again`). `coach.ts` decides this.
- **Corrected:** when what was said is gone in the next rep, the person hears that too.
- **Half a rep:** a movement that covers less than a quarter of the way is never offered to the networks. Between reps and in
  their rhythm it is not counted, and the person hears that it did not go far enough (`halves.ts`). Before the first rep this
  takes three alike in a row, so that getting into place is not mistaken for it.

## Where the weights come from

They were trained outside this repository on 3D people that do each movement with mistakes of known size, filmed from all
sides and read by the same pose model. The networks learn how large a mistake is, not whether there is one: before, small mistakes
were taught as right reps, which is why they were never told. The features come from the code above, so training and app see the same numbers.
Each of the five networks never saw one of the five lab people, and the
limits come from the reps of that person. Clips of real people are used only to check.
Every model is blind to the joints that none of its mistakes is about (their weights are zero). In the lab the hands were
always up during a squat, so real squats with hanging arms were refused as another movement.

A new movement needs a row in `FAULTS` and `RULES` (`moves.ts`), words (`text.ts`), lines to mark (`lines.ts`), measured
reasons (`reasons.ts`, only those that separate right from wrong reps), its own films and a trained model.

## Proof (25 December 2026)

First round. A movement is shown only when it passes both exams and names mistakes about as well as the squat. The limits were written down before the exam was opened, and the exam was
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

### Watching like a coach (second round, 25 December 2026)

The networks were trained again so that small mistakes are told too. The table above belongs to the first round; this one to the
version in the app. The films are new and sealed, other people, filmed from the side that the start screen advises. "Before" is
the first round on the same films.

- **Clear mistakes noticed:** a size a trainer would correct. A rep that was not counted is a miss, unless the person was told why.
- **Small mistake told:** stays through the whole set (a squat trunk that leans 50 to 59 degrees) and is told at least once.
- **Clean set with a word:** a set without mistakes in which something was said all the same.

| Movement | Advised side | Clear mistakes noticed (before) | Small mistake told (before) | Right reps called wrong | Clean set with a word | Real: found / called right (before) |
| --- | --- | --- | --- | --- | --- | --- |
| Squat | front | 63 of 70, 90 % (83 %) | 15 of 19 (63 %) | 0 of 74 | 2 of 10 | 62 / 62 of 68 (62 / 59) |
| Side lunge | front | 84 of 85, 99 % (96 %) | 3 of 4 (2 of 4) | 4 of 101 | 1 of 13 | 14 / - of 14 |
| Push-up | side | 76 of 85, 89 % (86 %) | 6 of 6 (all) | 0 of 86 | 1 of 6 | 59 / 58 of 60 (59 / 52) |
| Shoulder press | front | 87 of 90, 97 % (94 %) | 13 of 17 (59 %) | 4 of 81 | 1 of 13 | 47 / 43 of 56 (50 / 46) |
| Lateral raise | front | 83 of 92, 90 % (83 %) | 15 of 16 (62 %) | 1 of 93 | 4 of 9 | 52 / 48 of 54 (52 / 46) |
| Biceps curl | diagonal | 91 of 99, 92 % (90 %) | 18 of 27 (56 %) | 1 of 80 | 0 of 13 | 37 / 35 of 38 (37 / 32) |
| Lying leg raise | diagonal | 64 of 73, 88 % (73 %) | 5 of 6 (1 of 6) | 0 of 89 | 0 of 10 | 6 / 6 of 6 (same) |
| Hanging leg raise | diagonal | 78 of 87, 90 % (76 %) | 11 of 11 (8 of 11) | 1 of 94 | 1 of 11 | 13 / 13 of 15 (same) |

The limits written down before these films were opened were: 90 % of the clear mistakes, 80 % of the small ones, at most 5 % of
the right reps called wrong, at most 25 % of the clean sets with a word. **No movement met all four.** Squat, curl, press and
side lunge miss the second, push-up, both leg raises the first (the hanging one with 89.7 %), the lateral raise the last.
By that rule the older weights would have stayed. This branch departs from it openly, because the new version names more clear mistakes
than the older one in every movement; merging the branch is the decision to accept that. These films now serve for tuning, so the next round needs new ones.

The press lost three real reps: in one clip the person curls the weights up before each press, which is now said to be no press.

Still missed most: heels that lift a little (hardly seen from the front), a curl that stops short, a small backward lean in the
press, elbows not straight at the top of a push-up, a swinging trunk in the raise, and half reps while hanging.

### Held back

Nine more movements passed both exams of the first round, but name clear mistakes less often than the squat did (89 % in the
same count). Counted over the validation people and the last two exams of that round, from the better of the usual sides.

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
