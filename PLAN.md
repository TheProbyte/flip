# Flip: game plan

A one-thumb trampoline game about tucking, twisting and floating. You can't lose, there are no ads and there's no timer. Every flip draws a ribbon in the sky.

<img src="docs/style-frame.jpg" width="280" alt="Style frame: a tucked figure high above a trampoline at dusk, trailing a ribbon">

*Style frame, drawn in code with the same body model the game will use.*

## The pick: trampoline first

| Option | For | Against |
|---|---|---|
| **Trampoline** (v1) | Endless loop, no fail state, you're always about to flip again | Needs a sense of progress, which height provides |
| Swinging (next mode) | Great rhythm, big releases | Half the time is spent waiting on the swing |
| Parkour (later mode) | Variety, exploring | Needs lots of hand-built levels, and falling breaks the chill |

All three share one thing: a body in the air that spins faster when tucked. We build that once, make it feel great on a trampoline, then reuse it. Swinging and parkour only change how you take off and what you land on.

## How it plays

Portrait, one thumb, anywhere on the screen. A second finger is an extra, never needed: held during a throw it goes sideways, tapped in the air it kicks.

| Where you are | Do this | What happens |
|---|---|---|
| Coming down | Hold and swipe | Picks the throw: the body comes down on the leg it leaves from. Two lights run along the frame and meet at the moment to go |
| On the bed | Let go when the lights meet | The throw. Better timing throws harder and bounces higher; perfects chain. Holding on tucks straight away, and a swipe here still flips, off both feet |
| On the bed | Swipe extra far | A bigger throw, enough for a double layout |
| On the bed | Swipe back or forward and down at a slant | Tip off axis: a cork or a B-twist, with its first twist thrown in |
| On the bed | Swipe back or forward and up at a slant | Kick one leg through: a gainer or a webster |
| On the bed | Swipe straight down | Soak the bounce up and stay low |
| On the bed | Swipe straight up | Push for a higher jump |
| On the bed | Slide a little and let go | Drop to your back or front; bounce back up, or flip out of it |
| In the air | Hold | Tuck: spin fast |
| In the air | Hold and slide down | Pike. Hold a pike to the bed for a seat drop |
| In the air | Hold and slide sideways | Twist. Slide further, or flick, to twist faster; the turns are counted beside the jumper |
| In the air | Tuck, let go, tuck again | Hang open between two flips: a Coca-Cola |
| In the air | Release | Open up and float round to the landing named beside the jumper: Single, Double, Triple |

**Landing.** Close to upright is *clean*: you keep your height and gain some. A bit off is *sketchy*: you wobble and lose a little. Way off, or still tucked, is a floppy ragdoll flop. The bed bounces you back up and you carry on. It should be funny, never a punishment.

**Learning the timing.** The bed glows softly when opening up *now* would land you on your feet. It can be switched off.

**Height is the progress.** A normal flip holds the height you have; plain bounces and long swipes climb; a swipe straight down brings you low again. Climbing carries you from the garden, past the treetops, through the clouds and up to the stars. Each layer has its own palette, sound and passers-by (birds, kites, a balloon, satellites).

**Things to come back for**
- **Trick book:** each trick plays in the real physics with the thumb shown, and fills in as you land things, using real names, built from where in the flip the twist happened (Full-in, Full-out, Half-in half-out, Barani-out) and what you started from (Ball-out, Cody, Kaboom).
- **Ribbon poster:** save or share the shape of your best run as a picture.
- **Combos:** always one to land next, picked to suit what you can do. Each one goes toward something new to wear or play on, and you can choose what.
- **Looks:** a character built part by part. Hair, skin, basic clothes and every colour are free; a few special pieces and the trampolines are earned only by playing.

## Physics

Real rules, softened gravity. In the air your angular momentum is fixed, so body shape alone sets the spin speed. A throwaway simulation with realistic body masses showed this works as the main control: tucking spins you **4.6x faster**. With the same take-off and gravity at 60%:

| Bounce height | Air time | Flips, no tuck | Flips, medium tuck | Flips, long tuck |
|---|---|---|---|---|
| 1.5 m | 1.4 s | 0.7 | 1.6 | 2.4 |
| 3 m | 2.0 s | 1.0 | 2.3 | 3.5 |
| 5 m | 2.6 s | 1.3 | 3.1 | 4.6 |
| 12 m | 4.0 s | 1.9 | 4.9 | 7.3 |

- The game uses 3.2x rather than 4.6x, which is easier to time. Low flips need a tuck; high ones have room for a layout. Wrapping up for a twist quickens the flip a little.
- Letting go picks a landing. The open body stretches out or hurries a little to reach it, within limits, so the choice is when to let go.
- Fixed 240 Hz physics step, so it feels the same on 60, 90 and 120 Hz screens.
- Twisting is simplified: you twist when straight and flip fast when tucked, so each trick is a choice between them.

## Art and sound

- **Look:** flat screen-print shapes, print grain, a huge sun and few colours per scene. The body is **3D bones drawn as flat shapes**, so twists really turn while the art stays 2D.
- **Ribbon:** the brightest thing on screen; trails from the feet and changes colour through the trick.
- **Motion:** loose hair and clothes, a bed that stretches, a camera that breathes out as you rise, and a brief slow-down at the top of big jumps.
- **Sound:** calm and natural. Real public domain recordings of wind, water, birds and leaves, with soft body and cloth sounds made to sit in them (`npm run sounds`). Nothing rings. Air, cloth and feet follow the body, and the place changes with height. A warm chord rises under a run of tricks and fades after it. Vibration says the same things to the hand.
- Everything is drawn by code, so there are no image packs to license and the APK stays small.

## Tech

| Part | Choice | Why |
|---|---|---|
| Game | TypeScript, Canvas 2D, own small physics | Can be tested automatically here, and played in a browser while tuning the feel |
| Android app | Thin Kotlin shell (WebView, files bundled) | Works offline; handles updates, vibration and sharing |
| Build and hosting | GitHub Actions and GitHub Releases | The repo is public, so downloads need no login or server |

If Canvas 2D can't draw a frame within 8 ms on a mid-range phone, the renderer moves to WebGL. The physics stays separate from drawing so that swap is contained.

```
game/      src/physics  src/body  src/render  src/audio  src/ui   tests/
android/   Kotlin shell and updater
.github/   build, sign and release workflow
```

## Updates

1. **Settings > Check for updates** reads a small `update.json` attached to the latest GitHub release.
2. If it's newer, the game shows the version, size and what's new, with an **Update** button.
3. It downloads with a progress bar, checks the file's SHA-256, and hands it to Android's installer. Progress is kept.
4. States covered: up to date, offline, download failed (retry), and "install unknown apps" not yet allowed, with a button to that setting.

There's also a quiet check at most once a day that only puts a dot on the settings icon. It can be turned off.

**Things we can't change later:** the app ID (`com.theprobyte.flip`) and the signing key. Android refuses an update signed with a different key. The key is made once, backed up by you, and stored in GitHub's encrypted secrets, never in this public repo.

**Google's sideloading rules.** Apps from unregistered developers now need extra steps to install in Brazil, Indonesia, Singapore and Thailand, and Google plans to extend this worldwide from 2027. Registering with Google is the likely fix if it reaches you. It doesn't block building the game.

## Build order

Each step ends in an APK you can install.

1. **0.1 Feel (built).** Bounce, tuck, twist, land and flop with the real figure and a simple background, **plus the updater**, so every later version arrives through the button. *Move on only when plain bouncing is fun by itself.*
2. **0.2 Bounce (built).** From playing 0.1: timing you can see and feel, drops, pike and split, names a tricker would use, a trampoline that stretches.
3. **0.3 Swing (built).** From playing 0.2: flips thrown by the arms, lights to time it by, a jumper you can see twist, harder flat landings.
4. **0.4 Control (built).** From playing 0.3: you choose how many flips at any height, combos, no jolts and full screen refresh rate, solid ground.
5. **0.5 Twist (built).** From playing 0.4: twist speed by thumb, swipes that are never lost, Coca-Cola and Frydolph, easier kabooms and codys, a slower climb back after a flop, mountains and balloons.
6. **0.6 Trick book (built).** Every trick played out with the thumb that does it, a line of three tricks each day, outfits and trampolines to earn, a long swipe for a bigger throw.
7. **0.7 Off axis (built).** Corks, B-twists, gainers and websters, thrown by slanting the swipe.
8. **0.8 Movement (built).** From playing 0.7: every throw choreographed with its own arms, legs and toes, and height you choose.
9. **0.9 Scenery (built).** From playing 0.8: a lake, mountains and a night sky as you climb, a new jumper, movement checked against film and coaching notes, a picture trick book.
10. **0.10 Character (published).** From playing 0.9: B-twists rebuilt, a character maker, and an optional second finger for aerials, raiz, butterfly kicks and kicks in the air.
11. **0.11 Clearer (published).** From playing 0.10: the other thumb is always the opposite side of the screen, a marker shows where, each swipe says what it was taken as, tricks can be practised step by step with advice after each go, and every control is listed under How to play.
12. **0.12 Fast and brutal (published).** From playing 0.11: height given up turns into spin, quick well-timed arms throw harder, a loose and a tight tuck, and crashes with an impact, slow motion, a second slam and a flying hat.
13. **0.13 Thumb guide (published).** From playing 0.12: the down-then-across swipe works with real, rounded thumb paths, a ring marks the thumb's middle, crashes are all ragdoll with no burst, and both tucks hold the shins.
14. **0.14 The cliff and clean swipes (published).** Every swipe that means a flip gets one. A switch moves the trampoline to a cliff over the lake. Jump off sends the next bounce over the edge for a death dive: any tricks, then lie flat and fold as late as possible. Scored out of 10.
15. **0.15 One map, cooler phone (published).** The meadow ends at the cliff, and the view travels between them. About half the drawing per frame, and 60 frames a second unless 120 is switched on.
16. **0.16 Dives with drive, and hair (published).** Layouts turn all the way down, the take-off drives out over the edge, and the water has a clear surface. Hair moves in the round, with 28 styles, body shapes and beards.
17. **0.17 Replay, and a steadier body (published).** The last trick, combo, dive or crash can be watched again at any speed and scrubbed through. Limbs, shading, soles and headphones turn without popping.
18. **0.18 Real corks and B-twists (published).** Moves can follow a path of their own through the air instead of one tipped axis. Kicked throws swing a leg from the bed. Hints fade once a move is known.
19. **0.19 Pick on the way down (published).** The swipe on the way down chooses the throw, the body comes down on the leg it leaves from, and letting go at the lights times it. A swipe on the bed still flips, off both feet.
20. **0.20 Time to pick (published).** From playing 0.19: a thumb high up is only ever about this jump, so twisting opens no names. A quick flick picks the next trick at any point on the way down, and a swipe counts until the bed is nearly at its lowest.
21. **0.21 Spring floor (published).** A third place, started from the idea of tumbling and tricking on a sprung floor: `Floor` extends the trampoline's sim. A run-up, then no swipe is a roundoff or handspring that builds speed, a swipe is any flip or throw, speed gives height, and landing with no thumb down sticks the pass. Also: easing into the tuck, and names for every count of flips past quint.
22. **0.22 Tumbling that flows (published).** From playing 0.21: roundoffs and handsprings were jumpy and it was not clear how to do them. The two moves are now worked out offline (`npm run tumble`, `tools/tumble.ts` to `sim/clips.ts`) so the body falls freely between touches and hands and feet stay still on the floor, with timing and joint angles checked against published measurements of gymnasts. In the game limbs are held where they are planted and every hand-over from one motion to the next keeps its speed. On a first visit she does a pass with the thumb drawn beside her, then time waits for the player through a roundoff, a handspring and a flip (`school.ts`).
23. **0.23 Off axis, and a track with an end (published).** From playing 0.22: everything off axis looked wrong, the floor was not much fun and the last tip never left. Watching real corks, B-twists, raizes and butterfly kicks showed ours twisted away from the swinging leg, or left the wrong one. Their paths are now solved from the body's shape with its spin kept (`npm run tricks`, `tools/offaxis.ts` to `sim/offaxis.ts`), and the B-twist's flat half turn is kept out of the twist count. The floor became a tumble track: higher with speed, a launch pad, a foam pit, points (`sim/score.ts`) and an instant new go. Tips time out or can be put away (`tips.ts`).
24. **0.24 Sound (published).** Every sound remade. `npm run sounds` (`tools/sound/`) makes them all from nothing: struck, plucked and blown things by how they really ring, springs by how a wave runs along a coil, water by its bubbles. They are packed into two recordings with a list (`src/sound/list.ts`). While playing, `mixer.ts` plays them through an echo and a limiter, `foley.ts` listens to the body move (air, cloth, feet, height, water), and `music.ts` turns bounces into beats and tricks into chords. Vibration goes through the app to the phone's finer motor (`Haptics.kt`, `haptics.ts`), with a plain buzz where there is none.
25. **0.25 Calm (published).** From playing 0.24: too many bells, and tiring after a while. Every struck and plucked note is gone, and the coils with them. The world is real now, from public domain recordings (`tools/sound/nature/`, sources in its `CREDITS.md`), and moving air, splashes and leaves are cut from the same ones. The mix is about 5 dB quieter and darker. A perfect opens up softly instead of ringing, and music is a warm chord that comes only with a run of tricks and leaves by itself. More birds sing the better it goes, and they hush after a crash.
26. **0.26 Dress up and go places (published).** From playing 0.25: the daily line ran out too quickly, jumps and long spins were still a little loud, and there should be ten times as much to unlock. Combos never run out now (`asks.ts`), one for each of the three places, and any five different tricks in a row count too. They unlock over 200 things in turn, or whichever the player taps: nearly 40 costumes, clothes, hats, patterns, things on the back, 14 places (`render/scenery.ts`), trampolines and tumble tracks (`render/mats.ts`) and trails. The palette of a place is mixed into the usual evening as the jumps get higher, so nothing else had to change.
27. **0.27 A look over everything (published).** From playing 0.26: the flowers on Heatwave didn't turn with the body and the phone lagged, some hair was ugly, it wasn't clear that the player picks the next unlock, unlocks hardly got harder, and only the category showed a dot. Prints are drawn as shapes pinned to the cloth now (`render/prints.ts`), with no canvas patterns while playing. Hair is redrawn (`render/hair.ts`, `render/locks.ts`), and every hat, costume, trampoline, trail and place was looked at. Everything locked shows its price and a "Go for this" button, the book has a page to choose from, prices and combos climb (`costOf`, `makeAsk`), and new things carry a tag that the dots lead to. 0.27.1: once five different tricks had paid, every trick after them paid again, so something was unlocked on nearly every landing. Each trick counts once now (`Tally`).
28. **0.28 Every place has its own (published).** Asked for while playing 0.27.1: some things should only come from the tumble track and from diving. 40 things only come from combos on the track and about 30 only from dives (`ONLY` in `looks.ts`), and the rest from anywhere. Each place keeps its own points and its own thing to go for. Costumes never bring a piece that belongs to another place. A perfect fold pays one more. 0.28.1: a roundoff can't follow a B-twist, as it lands facing back, so those passes became handsprings, and a gainer layout only came out from a low jump, so Webster, Cork and B-twist took its place among the dives. The tests now play every pass and dive that can be asked for. Only the combo on the card unlocks things, one at a time; other tricks fill the points up, so nothing is snatched away halfway through it.
29. **0.29 Your back or your stomach (published).** Asked for while playing 0.28.1: how to do Back drop x Kaboom, and a way to choose in the air to land on the back or stomach. A quick flick up in the air is for the back and down for the stomach (`goFlat` in `trampoline.ts`), out of a plain jump or in the middle of a flip, and the same flick again is for the feet. The steering that used to look only for the feet aims for flat instead, and says so when it is too late to get there. The book plays both drops that way, and the combo card links to each of its tricks. `tests/flat.ts` plays it at many heights, and a back drop straight into a kaboom.
30. **0.30 Landings with character (published).** Picked from a list of ideas while playing 0.29: landings first, then a trampoline wall, then livelier places and a better first five minutes. The body answers how it came in (`catchPose`), a close one takes a step, and the next plain jump after a good run is a cheer, turned to face us so it reads (`react`, `cheerMove`). The line under a trick says which way it was off.
31. **0.31 The wall (published).** A fourth place: `Wall` (`sim/wall.ts`) extends the trampoline with a 3 m wall at its end. A bounce off the back with the feet to the wall walks up it, each foot held still while the body goes by. A swipe away flips off it, and doing nothing ends on top, to drop or flip back in from. Tricks off it are named for it. Its demonstrations (`sim/climb.ts`) play in the book and in the tests, which also play every combo it can ask for. It has its own combos and nine designs (`render/wall.ts`).
32. **0.32 Weather and the first minute (published).** `render/weather.ts` brings rain, a rainbow, snow, wind, shooting stars and slowly changing light to each place, as a few dozen small shapes drawn in one go. Only the picture and the sound know about it. New players get the spring floor's thumb to copy and time that waits on the trampoline too (`School.bounce`), and the tests play it as somebody who only follows the thumb. The other places and the book stay hidden until the fourth lesson.
33. **0.33 The back is home (published).** Landing on the back or on top was too hard, and the run up too slow. By the wall every jump now comes down on the back by itself, facing it (`goHome`, `flatTurn`, `settleTwist`). The swipe made on the way down says what the run is for (`Aim`): up to stand on top, toward the wall to flip on to it (`onto`, `landTop`), away to flip off it. The wall is 4.2 m and the run keeps its speed. A flick down asks for the feet. A test plays it with a sloppy thumb.
34. **0.34 Places you can hear.** Each map has its own recording, loaded when it is gone to (`sound/places.ts`), with real recordings from public-domain sources. An open body floats slower from high up and a normal swipe asks for one flip, so a single fits any height. Fast twists settle on the turn that lands the flip. The wall slides in and out with the bouncing going on (`take`, `letGo`). Less is painted twice, silent loops stop, and nothing runs behind an open sheet.
35. **0.35 Tricking spot.** Flat ground with no end (`sim/spot.ts`, a `Floor` of its own). Every trick has a leg it lands on and a leg it leaves from, and those two decide the transition: swingthrough, reversal, vanish, pop, reverse pop or punch. Combos are ladders now (`asks.ts`): easiest first, and the window asked from climbs with each one landed. A throw off the cliff goes round once from any height unless it was a huge swipe. The combo card comes back from a button.
36. **0.36: The tricking spot as real tricking, and combos off the cliff.** A J-step turns the body halfway on the way in, footwork is planned for each pair of tricks, flights are lower and quicker, the view is closer, friends watch and react, runs are written down the way trickers do it, and each new transition in a run pays more. Cliff combos start on the trampoline and end in a dive. Fixed: a late hold in one flip could stop the next one tucking, and long names covered the combo line.
35. **1.0 Finish.** First-play teaching, battery and older-phone pass, settings (reduced motion, left/right swap).
12. **1.x Swing mode**, then **parkour rooftops**, if the trampoline is still fun and you want more.

**Checked at every step:** automated physics tests (spin is conserved, known inputs give known tricks, same result at any frame rate), screenshots at several phone sizes, and a device test on GitHub that installs the app on an Android emulator, plays it, and updates it from version 1 to 2 through the button. **How it feels and how smooth it is on a real phone still need you.**

## Not planned

Ads, in-app purchases, accounts, tracking, lives, energy timers, online leaderboards, iOS.

## Needed from you

- **Before 0.1 ships:** paste the signing key into the repo's GitHub secrets (I'll give you the values and exact steps; it takes a few minutes).
- **After each version:** play it and say what feels off.
