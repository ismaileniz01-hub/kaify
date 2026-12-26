# Rebuilt form check (trial)

A second form check next to the live one ([form-coach.md](form-coach.md)). It shows thirteen movements, picked by body part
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
  sure, it says so at once (`once` in the model); when it is less sure, only if it stays: then the mean of three reps
  in a row counts (`again`). `coach.ts` decides this.
- **Corrected:** when what was said is gone in the next rep, the person hears that too.
- **Half a rep:** a movement that covers less than a quarter of the way is never offered to the networks. Between reps and in
  their rhythm it is not counted, and the person hears that it did not go far enough (`halves.ts`). Before the first rep the
  person must have been still, or do three alike in a row, so that getting into place is not mistaken for it.
- **The last rep:** whoever ends the set while the last rep is on its way back did that rep too.

### More kinds of mistakes

`EXTRAS` in `moves.ts` lists mistakes that were added after the first networks had been proven. Those networks stay as they were.

- A second set of five small networks per movement (`more` in the model) names the new ones. It has its own films and learned
  the older ones as reps without a new mistake. Reps with an old mistake keep their verdict.
- Dropping the weight is measured with the clock (`tempo.ts`), with a limit per movement between dropped reps of the lab and the speed of real people.
- Two of them must be measured on the body as well (`MEASURED` in `judge.ts`): hips that come up first in a squat, and arms in
  front of the body in a lateral raise. On real clips the network alone suspected a fast way up, and arms 30 degrees in front, which is healthy.
- Most are only worth a word and leave the rep right. `limits` in the model says which ones make it wrong.
- `faultsOf(move)` is everything that can be said; the start screen shows this list.
- When a picture was lost inside a rep and the networks do not know the movement (`wasLost` in `judge.ts`), the rep is "not seen well",
  not a mistake: after a lost picture the body is found anew and may look bent for a moment.

Sealed exam of the new mistakes (26 December 2026, opened once, 72 films per movement of 3 people no network has seen, camera from the
advised spot). A rep counts for a mistake when that mistake is clear and the only clear one. The rule was written before the films were made:
70 % or more is known, 50 to 69 % stays and the result says that it is often missed, under 50 % is taken out.

| Movement | Known | Often missed (the result says so) | Right reps called wrong | Right reps with a new word | First word is right |
| --- | --- | --- | --- | --- | --- |
| Squat | hips first 73 %, drops fast 95 % | not standing up fully 64 % | 0 of 138 | 0 % | **77 %** |
| Side lunge | other knee bends 100 %, drops fast 98 % | - | 0 of 162 | 0 % | 99 % |
| Deadlift | leans back 94 %, arms bend 97 %, hips too low 80 % | - | 0 of 155 | 0 % | 91 % |
| Hip thrust | - | not low enough 62 %, drops fast 65 %, back arches 64 %, feet too near 57 % | 7 of 148 | 3 % | **66 %** |
| Glute bridge | not low enough 83 %, drops fast 97 %, feet too near 74 % | back arches 70 % (23 of 33) | 1 of 174 | 1 % | 82 % |
| Leg extension | drops fast 96 % | uneven legs 57 % | 0 of 177 | 0 % | 86 % |
| Push-up, side | - | hands too far forward 68 % (13 of 19), head drops 65 % | 4 of 143 | 0 % | **68 %** |
| Push-up, front | neither can be seen from there (19 % and 6 %), the result says so | - | 4 of 135 | 0 % | - |
| Pull-up | legs kick 100 %, uneven arms 78 %, drops fast 90 % | - | 0 of 99 | 0 % | 88 % |
| Shoulder press | legs push 97 %, hands forward 86 %, drops fast 98 % | hands forward is marked so as well (it was weak from the front on the tuning films) | 4 of 167 | 1 % | 93 % |
| Lateral raise | arms too far forward 79 %, hands lead 92 %, drops fast 97 % | - | 1 of 179 | 0 % | 87 % |
| Biceps curl | elbows flare 88 %, drops fast 98 % | - | 0 of 181 | 0 % | 94 % |
| Lying leg raise | uneven legs 91 % | drops fast 64 % | 0 of 176 | 1 % | **72 %** |
| Hanging leg raise | no full stretch 99 %, drops fast 91 % | - | 0 of 160 | 1 % | 84 % |

- Every movement met the limits for right reps (at most 5 % called wrong, at most 10 % with a new word).
- The first word should be right in 80 % of the reps with a new mistake. Squat, hip thrust, lying leg raise and push-up did not reach it.
  Mostly nothing is said; in the squat about half of the misses name a neighbouring mistake instead.
- Taken out: arms that bend in the hanging leg raise (44 %).
- The scorer first left out more reps than the written rule says. It was corrected and everything was counted again on the same answers;
  before that the push-up had hands too far forward at 4 of 9 and the head at 71 %. Nothing else changed its place.
- The exam was scored on 3D people. Of real people with these mistakes there are only a few clips.
- Real right reps are found and called right exactly as often as before the new mistakes, in all 13 movements.

### The joints themselves

The networks learned what right and wrong reps look like. In the lab most right squats went down very far, so they called a squat
right in which the hips nearly touched the floor, and nobody had shown them feet that stand far apart. `joints.ts` therefore measures angles and widths
beside them: how far the thighs point below level, how far apart feet and hands are in shoulder widths, how the trunk leans.
A joint outside of its range is wrong whatever the networks say; a little outside gets a word. Widths point at the camera from the
side and are listed as "cannot be told from here" (`jointsHidden`).

Sealed exam (26 December 2026, opened once, three people no network has seen, rule written before):

| Movement | Mistake | Told | Right reps called wrong | Right reps with a new word | First word is right |
| --- | --- | --- | --- | --- | --- |
| Squat | too deep | 66 of 92, 72 % | 4 of 176 | 9 % | 85 % |
| Squat | feet too wide | 67 of 69, 97 % | | | |
| Squat | feet too close | 62 of 71, 87 % | | | |
| Side lunge | too deep | 89 of 108, 82 % | 4 of 87 | 7 % | 82 % |
| Shoulder press | hands too wide | 77 of 106, 73 % | 0 of 137 | 1 % | **71 %** (mostly nothing is said) |

- **Not in the app:** hands too wide in the push-up. It failed twice: as a mistake it made 7 % of right reps wrong, as a word it was said
  without reason in 9 of 77 reps with another mistake. A third of the films of the second exam were useless because a lab process had lost its graphics chip.
  Legs lowered too far in the leg raise could not be told on the tuning films.
- "Too deep" is a choice: hips clearly below the knees are wrong here. Lifters who go all the way down on purpose are told as well.
- The angle of the thighs is only good to about 10 degrees, and reads less deep the higher the phone stands (3 degrees off near the floor, 25 above 1.2 m).
  A squat measured 12 to 25 degrees below level therefore counts and gets a word; only beyond that it is not counted. At first the limit was 14 degrees,
  and a phone recording of 26 December had all six squats refused, two of them by 2 and 6 degrees. On the lab films already used, too deep is told as
  often as before; the limit was not put to a new sealed exam.
- Real right reps are found and called right as before in all 13 movements, but for one squat that really is that deep.

### Feet, steps and the end of a deadlift

- **Squat:** feet narrower than 0.6 or wider than 1.75 shoulder widths are not counted (before: 0.5 and 2), from 0.8 and 1.6 on there is a word.
  Real people who squat right stand between 0.9 and 1.5. While somebody stands, the screen says to move the feet, or that they are right now (`createStance`).
- **Side lunge:** the step is measured from foot to foot in space, in trunk lengths: below 1.3 or above 2.25 it is not counted.
- **Deadlift:** a rep used to end when the weight was down again. Whoever began and ended standing heard about each rep on the way into the next one, and the
  last one was never counted. Now a rep is also over when somebody has stood for 1.5 s (`endsAtTop`). The way up then stands for the way back.
  See "Deadlifts seen from in front" for how such a rep is told.
- **Key points** are shown before the set and after right reps, for these three movements.

Sealed exam (26 December 2026, 240 films, opened once, rule written before). "Right" are reps without a mistake at a normal width:

| Movement | Right called wrong | Word about the feet | Really wide told | Really narrow told |
| --- | --- | --- | --- | --- |
| Squat | 4 of 157 | 9 % | 45 of 46 | 51 of 56 |
| Side lunge | 2 of 138 | 3 % | **79 of 110, 72 %** (listed as often missed) | 45 of 46 |

Deadlifts that begin and end standing: last rep counted 58 of 60 (before 0), right called wrong 1 of 109, clear mistakes noticed 48 of 51.
Real people: deadlifts found 70 and called right 58 of 77 (before 68 and 56), squats 60 of 68 as before. "Too deep" was told in only 47 of 77 films here, so it is listed as often missed.

### Deadlifts seen from in front

A phone recording of 26 December (phone straight in front, 15 reps, no labels) was called "weight drifts away" in nearly every rep. The reps were found by how long the
trunk looks. From in front it looks longest while somebody begins to bend, so the top was put seconds too late: standing still became part of the
way up, and hands resting in front of the thighs looked like a weight far from the legs. The version before counted only 90 % of the reps of lab
films made like that recording. What changed:

- **Height:** the shoulders above the ankles (`tall` in `moves.ts`), which looks the same from everywhere.
- **Standing at the top** belongs to neither way (`leave` in `swings.ts`). The top is the highest moment within 0.6 s of arriving.
- **Networks** trained anew on this cut, also on 460 new films of deadlifts at home and on every rep as it looks when it is over at the top.
  There are ten of them now; the file grew from 340 to 590 KB before compression.
- **A rep that is not told for sure at the top** (`SURE_AT_TOP` in `judge.ts`) goes on until the way down was seen, instead of being refused.
- **Limits** from in front and from the side are higher where real right reps come close to a mistake.

Sealed exam (26 December 2026, 180 films of 3 people no network has seen, opened once, rule written before; "before" is the version that was live, on the same films):

| | Before | Now | Asked for |
| --- | --- | --- | --- |
| Reps counted | 1134 of 1260, 90 % | 1243 of 1260, 99 % | 95 % |
| Right called wrong, phone in front or a little to the side | 23 of 252, 9 % | 6 of 288, 2 % | at most 5 % |
| Right called wrong, from the advised spot | 2 of 167 | 0 of 167 | at most 5 % |
| Clear mistakes noticed, from the advised spot | 96 % | 96 % | 90 % |
| Clear mistakes noticed, straight in front | 60 % | **76 %, failed** | 80 % |

Straight from in front "leans back" (16 of 31) and "hips too low" (24 of 35) are listed as often missed, and hips that do not open fully cannot be told
(1 of 37). Real people: 71 of 77 right reps found and all 71 called right (before 70 and 58); something else was counted 24 times (before 20).
The other 12 movements give the same answers on all real clips.

### Staying with the person

- Picture and body are painted into the same canvas, the body on the very picture it was read from (`glue.ts`, `film-strip.ts`). Before, some
  phones showed the video at another size than the body, and the body ran behind quick movements. The picture is 0.1 to 0.28 s late.
- Somebody who is alone may hop, come nearer or stand in other light without being taken for somebody else (`focus.ts`).
- A phone short of memory can take the graphics chip away from the model, which then sees nobody for ever. It is started again with the same person (`keepAlive`).
- "Good spot" needs feet and joints that were really seen, and for exercises on the floor a body that is down (`placementOf`).

## Films of the right way

`public/demos` holds a short film of every exercise of the library (`lib/exercise-demo.ts`): an athlete, lines on the body, the
path of the weight, and a ring that turns green where the rep is complete. They were rendered in the lab from 3D people of the
Microsoft Rocketbox library (MIT, see `public/demos/LICENSE.txt`), so nobody real is shown. They run without sound and only when
the person has not asked for less motion. They are shown in the list and the sheet of the library (a tap fills the screen), on the start
screen of both form checks, in the corner of the camera picture (`DemoCorner`, small again after every rep), and next to the result.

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

### Watching like a coach (25 December 2026)

The networks were trained again so that small mistakes are told too. The table above belongs to the first round; this one is
about the version in the app. Every number comes from sealed films that were opened once: three people no network and no limit
had seen, filmed from the spot that the start screen advises. The limits were written down before each opening.

- **Clear mistakes noticed** (at least 90 %): a size a trainer would correct. A rep that was not counted is a miss, unless the person was told why.
- **Small mistake told** (at least 80 %): stays through the whole set (a squat trunk that leans 50 to 59 degrees) and is told at least once.
- **Right reps called wrong** (at most 5 %).
- **Clean set with a word** (at most 25 %): a set without mistakes in which something was said all the same.

| Movement | Phone | Clear mistakes noticed | Small mistake told | Right reps called wrong | Clean set with a word | All four | Real: found / called right |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Squat | front | 149 of 161, 93 % | 21 of 23 | 3 of 125 | 1 of 14 | yes | 62 / 61 of 68 |
| Side lunge | front | 152 of 156, 97 % | 5 of 5 | 3 of 197 | 0 of 18 | yes | 14 / - of 14 |
| Deadlift | diagonal | 174 of 181, 96 % | 14 of 15 | 1 of 170 | 2 of 12 | yes | 68 / 56 of 77 |
| Leg extension | side | 167 of 171, 98 % | 21 of 21 | 1 of 203 | 1 of 12 | yes | 6 / 5 of 7 |
| Hip thrust | side | 111 of 119, 93 % (knees not counted) | 6 of 7 | 5 of 170 | 4 of 20 | without the knees | 7 / 7 of 7 |
| Glute bridge | side | 33 of 33 (knees not counted) | 8 of 8 | 0 of 218 | 2 of 13 | without the knees | 11 / 11 of 11 |
| Push-up | side | 315 of 332, 95 % | 14 of 15 | 1 of 358 | 3 of 38 | yes | 60 / 56 of 60 |
| Push-up | front, one step aside | 319 of 334, 96 % | 19 of 21 | 3 of 365 | 9 of 46 | yes | (same clips) |
| Push-up | exactly in front (not advised) | 197 of 229, **86 %** | 3 of 4 | 3 of 223 | 0 of 7 | **no** | (same clips) |
| Pull-up | 20 to 45 degrees off the front | 179 of 193, 93 % | 10 of 10 | 0 of 83 | 0 of 16 | yes | 18 / 17 of 20 |
| Shoulder press | just off the front | 166 of 168, 99 % | 25 of 26 | 0 of 165 | 4 of 24 | yes | 47 / 43 of 56 |
| Lateral raise | just off the front | 179 of 182, 98 % | 27 of 30 | 3 of 194 | 2 of 10 | yes | 51 / 49 of 54 |
| Biceps curl | diagonal | 185 of 200, 93 % | 37 of 46 | 0 of 170 | 2 of 14 | yes | 36 / 34 of 38 |
| Lying leg raise | diagonal | 148 of 150, 99 % | 20 of 20 | 0 of 218 | 0 of 12 | yes | 6 / 6 of 6 |
| Hanging leg raise | diagonal | 163 of 179, 91 % | 17 of 17 | 1 of 190 | 0 of 12 | yes | 13 / 13 of 15 |

How to read it:

- **It took several exams.** After a failed exam the films became tuning films and new ones were made. This is the sixth sealed
  exam for the push-up, the fifth for the squat, the fourth for curl and raise, the third for press, side lunge and both leg raises, the second
  for the pull-up and the first of this round for the others. Whoever repeats an exam passes sooner or later by luck too: the
  numbers are good, not exact.
- **Push-up, trained again on its own.** It had failed before (92, 83 and 89 % from the side in three exams) and had never been examined
  from the front. What changed: films from a phone that is near and low, as people really put it, 17 instead of 5 training people,
  14 measured distances and elbow angles as extra input, and ten networks. The file grew from about 160 to 550 KB (gzip).
  - The sixth sealed exam passed from the side. From the front it held only 4 sets with a small mistake, 3 of them told, which is too few to
    judge, so more films were made for the same frozen model and all of them were counted together. That is the row in the table.
  - Half push-ups in which the elbow moves less than 10 degrees are left out as below; with them it is 91 % from the side and 90 % from the front.
  - Five films were left out because the app says there that it cannot see the person.
  - Half reps are the weakest mistake (51 of 62 from the side, 39 of 48 from the front): the pose model reads some of those arms as hardly moving.
  - Exactly in front the arms point at the camera. The app then asks for one step to the side.
  - Twelve clips of real people were also played through the page itself as its camera. It read them as the lab does. One run in which the
    computer was busy said six times that straight arms were bent: too few pictures caught the top. With fewer than 10 pictures of a rep the
    app now says nothing about the arms. No answer on 3010 reps of the exam films changed. At 2 pictures per second reps are lost.
- **Hip thrust and bridge:** from the side nobody can see knees that fall inward. With those mistakes counted they notice 67 % and 33 %.
  The start screen says before the set that the knees have to be checked by the person.
- **Heels in a squat** are the weakest mistake from the front (24 of 32 clear lifts), so they are listed under `weak`.
- Side, limits: from a spot that is not advised a mistake is only told when the judge is surer (at least .6, a small word .4).
- Half push-ups and pull-ups in which the elbow moves less than 10 degrees were left out, nothing was done there.
- Limits for spots that are not advised, and small things in how half reps are found, changed after the exam of some movements;
  those were checked again on the films already used.

Real people: all right reps together 385 found and 358 called right, 387 and 346 in the first round. Four of the lost ones are a
curl and a press in one movement, which is now said to be no press. **Real clips hold right reps only, so that mistakes are named is proven in the lab alone.**

### Held back

| Movement | Clear mistakes noticed, best spot | Why |
| --- | --- | --- |
| Lunge | about 84 % | reps that start with the far leg are cut in two by the counter |
| Overhead triceps extension | about 62 % | arms that do not straighten are not seen |
| Cable chest fly | about 56 % | elbows too far back are not seen |
| Lying triceps extension | about 55 % | arms that do not straighten are not seen |

These are tuning films, not an exam; their sealed films are still closed.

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
