# Rebuilt form check (trial)

A second form check next to the live one ([form-coach.md](form-coach.md)). It knows three movements: squat, biceps curl and
shoulder press. The page is `/library/form-trial`; nothing in the app links to it.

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
The squat model gets no elbows and wrists (their weights are zero): in the lab the hands were always up, so real squats with
hanging arms were refused as another movement. None of its mistakes needs the arms.
Curl and shoulder press get no knees and feet for the same reason: sitting or standing must not matter. For a new movement,
hide every joint that none of its mistakes is about. A new movement needs its own films, a new `FAULTS` row and a trained model.

## Recording a set

After a set the person can mark reps that were judged wrong and share a file. It holds joint positions and verdicts, no
picture, no name and no clock time (`recording.ts`). Nothing is sent without that tap.
