# Form check: where it stands and what comes next

Measured on 2026-12-17. How it works is in [form-coach.md](form-coach.md).

## Newest exam: the whole system, people it had never seen

3D people (Microsoft Rocketbox, MIT) were filmed and the films went through everything the app runs: choosing the person,
the MediaPipe model, the analyser. Limits and rules were chosen on other people. These films were made after the last
change of the rules and nothing was changed after the result. The same three people had been used in earlier exams.

| Alone in the picture | | |
| --- | --- | --- |
| Correct sets without a report | 269 of 273 | 98.5 % |
| Correct sets without a spoken warning | 270 of 273 | 98.9 % |
| Correct sets without any red | 273 of 273 | 100 % |
| Sets with a small flaw that pass without a report | 197 of 212 | 93 % |
| Real mistakes found | 122 of 159 | 77 % |
| A wrong mistake named next to the real one | 7 of 159 | 4 % |
| Told firmly: correct sets / small flaws / real mistakes | 0 of 273 / 3 of 212 / 39 of 159 | 0 % / 1 % / 25 % |
| Reps counted exactly | 579 of 609 | 95 % (within one: 97 %) |
| Followed the right person | | 97.7 % of the pictures, somebody else 0 % |

| Others walk through, stand behind or train right beside | | |
| --- | --- | --- |
| Correct sets without a report | 174 of 182 | 96 % |
| Correct sets without a spoken warning | 175 of 182 | 96 % |
| Reps counted exactly | 150 of 172 | 87 % (within one: 94 %) |
| Followed the right person | | 92.2 % of the pictures, somebody else 3.2 % |

In 4 of the 182 crowded films somebody else was followed for most of the set. That happens when the person is hidden or
bent over at the start and somebody right beside stands free. A tap on the right person corrects it; tried in the app.

About one in four real mistakes is missed. That is on purpose: the app would rather stay silent than correct somebody who
does it right. Weakest with others around: a bench, bent-over rows and people on the floor with somebody right beside.

"Small flaw" is the same mistake at 30 % of its size.

## Eight easier exercises, added afterwards

The ladders of the training plan had no easy first step: knee push-up, push-up, bodyweight squat, goblet squat, assisted
pull-up, dumbbell bench press, dumbbell Romanian deadlift, step-up. Their limits were chosen on five 3D people and then
checked once on the other three, with nothing changed after the result.

| | Alone | Others around |
| --- | --- | --- |
| Correct sets without a report | 80 of 80 | 46 of 48 |
| Sets with a small flaw that pass without a report | 71 of 75 | |
| Real mistakes found | 103 of 115 (90 %) | 36 of 46 (78 %) |
| Reps counted exactly | 237 of 240 (99 %) | 76 of 82 (93 %) |

- Dumbbell bench press is filmed from the side, not at an angle like the barbell: 12 of 12 sets counted exactly instead of
  7 of 12. Its range is not judged, and elbows that point out are easy to miss (3 of the mistakes it missed).
- Squats without plates are also counted from the side. Form needs the view at an angle.
- The assisted pull-up machine hides the person from the front, so the app asks for another place there.
- Step-ups should count for any box from about 20 cm up, with one leg or alternating. Only a 40 cm box and one leg were filmed.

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

Exercises with at least one camera form check: 105 of 110 (95 %). The other five are a clock only: two wrist curls,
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
6. Written guides in the 37 languages that have only the live coach, and a native speaker for every language.
