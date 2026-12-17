# Form check: where it stands and what comes next

Measured on 2026-12-17. How it works is in [form-coach.md](form-coach.md).

## Newest exam: the whole system, people it had never seen

3D people (Microsoft Rocketbox, MIT) were filmed and the films went through everything the app runs: choosing the person,
the MediaPipe model, the analyser. Limits and rules were chosen on other people. The three exam people and these films
were not used for any choice in this round, and nothing was changed after the result. The same three people had been
used in the exams further down, before the rules were rebuilt.

| Alone in the picture | | |
| --- | --- | --- |
| Correct sets without any report or spoken warning | 273 of 273 | 100 % (with this number of films: at least 98.6 %) |
| Sets with a small flaw that pass without a report | 196 of 212 | 92.5 % |
| Real mistakes found | 127 of 159 | 80 % |
| A wrong mistake named next to the real one | 6 of 159 | 4 % |
| Reps counted exactly | 583 of 609 | 96 % (within one: 97 %) |
| Followed the right person | | 97.7 % of the pictures, the wrong one 0.1 % |

| Others walk through, stand behind or train right beside | | |
| --- | --- | --- |
| Correct sets without a report | 176 of 182 | 97 % |
| Correct sets without a spoken warning | 173 of 182 | 95 % |
| Reps counted exactly | 145 of 172 | 84 % (within one: 92 %) |
| Followed the right person | | 93.0 % of the pictures, the wrong one 1.9 % |
| Real mistakes found (people used for tuning) | 101 of 159 | 64 % |

Fewer mistakes are found than in the exam below (80 % instead of 84 %). That is on purpose: the app would rather stay
silent than correct somebody who does it right. Weakest with others around: a bench or a person on the floor with somebody
training right beside, and pull-ups.

"Small flaw" is the same mistake at 30 % of its size.

## Earlier exams

### How it was measured

**Lab.** Eight 3D people (Microsoft Rocketbox, MIT) do 27 gym exercises, once correctly and once with each
named mistake, with changing camera, light, body and size of the mistake. The films go through the real
MediaPipe model and the real analyser. Because the true joints are known, every result can be checked.

- **Tuning:** 5 people, 1470 films. Limits were chosen on these.
- **Exam:** 3 other people, 735 films, evaluated once after the limits were frozen.
- An earlier exam with the same 3 people but other films gave 79 % / 85 %. It led to more tuning films, not to
  limits chosen on the exam people.

**Recordings.** Two trainer videos with gym equipment (lat pulldown, T-bar row) and about 20 short CC0 clips.
The CC0 clips look computer-generated and often cut to another camera, so they only serve to find false alarms.

### Results of the exam

| | Found mistakes | |
| --- | --- | --- |
| All | 307 of 365 | 84 % |
| **Arm position** | 128 of 140 | **91 %** |
| **Back, hips and torso** | 99 of 115 | **86 %** |
| Range of motion | 68 of 95 | 72 % |
| Machines and cables only | 174 of 195 | 89 % |

| Correct sets | | |
| --- | --- | --- |
| Without any warning | 266 of 290 | 92 % |
| Machines and cables only | 150 of 160 | 94 % |
| Reps counted exactly | 275 of 290 | 95 % |

The percentages leave out 80 films of mistakes that the app itself lists as "not checked". Counted as missed,
the app finds 307 of 445 (69 %).

Exercises with at least one camera form check: 97 of 102 (95 %). The other five are a clock only: two wrist curls,
farmer's walk, plate pinch and wall walk.

### The other exercises

The first exam covered 27 exercises. Then about 60 more, which had only shared their rules, were filmed too.

| About 60 more exercises | Found mistakes | Correct sets without a warning |
| --- | --- | --- |
| Before, with shared rules | 57 % | 52 % |
| Now, on the people used for tuning | 236 of 258 (91 %) | 333 of 354 (94 %) |
| Other people, first try | 85 % | 85 % |
| Other people, now | 236 of 258 (91 %) | 338 of 354 (95 %) |
| People on a bench, picture turned | 12 of 15 (80 %) | 28 of 30 (93 %) |

**Read this honestly:** after the first try on the other people some limits were changed and some checks were
switched off, so the last numbers are no longer an unseen exam. A new one needs new films. Checks that stayed
unreliable were switched off in `measured.ts` and are shown as "not checked"; they are not in these percentages.

Weakest counting: single-arm dumbbell row (16 of 24 sets), because the visible side is sometimes the resting one.

Round back (bent-over row, deadlift, Romanian deadlift, cable row): 14 of 20. Small roundings are missed.

## What the recordings changed

Each of these was invisible in the lab at first:

- A trainer pulls the elbows far behind the back. One row was counted as two. Rows are now followed by a
  signed arm angle (`arm_swing`).
- Shoulders rise on their own in a lateral raise. "Shrugging" was reported for correct reps and is now "not checked".
- A bench press with the elbows close to the body was told "keep the elbows under the wrists". The forearm is
  now measured directly (`hand_towards_hip`).
- Arms seen a little from the side looked uneven. They are now compared at the top of the movement only.
- Someone who started at once was never counted in rows.

## What the camera cannot tell

Shown to the user as "not checked": shrugging in presses, pulls and raises, fully locked knees on the leg press and
hack squat, leaning back at the top of a deadlift, hips rising first in a deadlift, a hollow back in the hip thrust,
bent wrists in the overhead press and pushdown, arms too far back on the pec deck, uneven arms on a bench, and how
high the heel rises in calf raises. `measured.ts` lists the same for single exercises.

## Not proven

- **No real phone in a real gym yet.** People and equipment in front of the camera, mirrors, bad light and loose
  clothes are only partly covered by the lab. Nobody should read the numbers above as results in a gym.
- The mistakes in the lab were drawn from technique guides. No trainer has checked them or the limits.
- The score stays hidden (`SESSION_RULES.limitsAreProven` is false).

## Next steps

1. **Gym test.** 5 to 10 people, one phone, the 10 most used machines. Two sets each, one correct and one with a
   mistake on purpose. Save only the joints, not the video. Goal: 90 % of the correct sets without a warning.
2. **Trainer.** One trainer labels the same sets and reads the guides.
3. Adjust the limits to both, repeat the exam, then show the score.
4. Weak spots to work on: range of motion in cable row and lat pulldown, small back roundings, elbows on the bench.
5. Store build, so that Android speaks.
6. Written guides in the 25 languages that have only the live coach, and a native speaker for every language.
