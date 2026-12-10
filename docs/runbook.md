# Show runbook

Everything the person running the show needs, in the order they need it: [before the show](#before-the-show),
[the five-minute script](#the-five-minute-script), [when something breaks](#when-something-breaks), the
[rehearsal drill](#rehearsal-drill) and the [highlights from the build journal](#highlights-from-the-build-journal).
The [remote](#the-presenters-remote) and the [keyboard shortcuts](#keyboard-shortcuts-the-stage-laptop) follow.

**Words in `monospace` are what is on the screen. Keys are in capitals.** The stage is the projector's
tab (`/stage`), the remote is the presenter's phone (`/director`), and a phone is anyone in the
audience (`/join`).

## Before the show

The live site is the Cloud Run service `north-pole` in `us-central1`. Its address is the one
`npm run deploy` prints (`https://north-pole-<project number>.us-central1.run.app`: the script's
last lines say "Deployed:", "The stage is at …/stage" and "the phones' address is …/join"). Use that
address everywhere below as `<site>`, and write no other form of it on a slide or a screen. Deploying
is the operator's job ([deploy.md](deploy.md)); this page only reads the result.

**The day before** (the code freezes at noon on Wednesday 9 December)

1. Ask the operator to deploy **without** `POST_SHOW=on`. A deploy that does not say it turns the Head
   Elf's model back on ([post-show mode](deploy.md#post-show-mode)). The show wants it on; after the
   show the operator turns post-show mode on again.
2. Open `<site>/api/health` on the laptop. It answers with a short status. An error page here means
   stop and tell the operator.
3. Do one full [rehearsal drill](#rehearsal-drill) on the show laptop and the real projector.

**An hour before**

1. Laptop on its charger, Chrome, the screen mirrored to the projector at 1920x1080 (16:9), sound on
   and the room's speakers working, notifications and Do Not Disturb set so none can pop up.
2. Phone tethering ready as the backup network. The audience's phones use cellular, so the venue's
   Wi-Fi only matters to the laptop.
3. Open `<site>/stage` in one tab and close every other tab. Wait for the lobby: a large code, "Waiting
   for the first elf…" and the hint "Press Space or Enter, or use the remote, to start the show."
4. **Check the stage's banners.** The lobby must not say "The room could not be opened", and no yellow
   line may say the room is on this machine only. Either one means no phone can join: see
   [when something breaks](#when-something-breaks).
5. If the stage opens in the middle of an old game (a rehearsal's leftovers), the game is restored
   from its checkpoint in the browser's local storage. Press **Shift+R** (or the remote's Reset, tapped
   twice): the stage forgets the save and reloads with a new show and a new room code. A show that
   already reached its finale is never restored: reloading the stage starts a new one.
6. Pair the remote: follow [the presenter's remote](#the-presenters-remote) and press every button
   that is not greyed out once to see it answer: speed, mute, Ask the Head Elf. **Do not press Start.**
7. Join once from your own phone to check the code scans (a name is typed or rerolled; nothing else is
   typed), then **Make a wish** to a Colorado place. If the wish does not appear on the stage, fix it
   now. That phone and its wish are part of the show: do not reload the stage afterwards, because the
   room and its key change with it.
8. Say hello to the room with the lobby up and the code visible. People scan during the first minute.

**Have ready:** the tethering phone, a charger, the laptop's keyboard shortcut table (below) and this
page open on the presenter's own screen. Two printed copies of the script are better than one.

## The show flow, in one page

**One address.** Open the stage at the address `scripts/deploy.sh` prints on its last lines:
`https://north-pole-<project number>.us-central1.run.app/stage`. Do not use the service's other
address (the older hash-style one in the Cloud Run console): it shows "Offline" and no phone can join.

1. **Lobby.** The code is up; phones scan, type a name and join. Say hello while they do.
2. **Space** starts the show. The stage is green `ON TRACK` and the gauge is high. About 30 seconds of
   calm: phones make wishes, and the wishes roll across the stage.
3. **A round.** A phone plays **Cause chaos** (or the Grinch does if the room is quiet; **C** plays one).
   The stage goes red `DISASTER`, the clock stops, and it says what broke, what it costs and the one fix.
   Every phone becomes one big **HELP FIX IT** button. The room taps; the meter on the stage fills.
4. **Meter full:** `FIXED by the room`, the gauge climbs, the top helper is named. **Meter not full:**
   the stage says the room was too slow. The presenter cannot fix it: a round nobody fixes costs
   Readiness and keeps the stage red. Only the room saves Christmas.
5. Three to five rounds, at least 20 seconds apart. Nothing else is needed from you between them.
6. **E** jumps to Christmas Eve if time is short, then **L** launches. The sleigh leaves the North Pole,
   visits every city, names the room's wishes and flies home to the North Pole.
7. **Finale.** Saved at 88% or more, just saved from 83%, cancelled below. Top Helper sits beside Top Chaos Agent.

The whole show runs from **Space** and **L**; **F**, **C** and **E** are the presenter's levers. A machine
runs this same show in `e2e/show.spec.ts` (a stage and two phones, at 390x844 and 360x740).

## The five-minute script

The talk runs five minutes, from the first word to the last thank-you, with 20 seconds of margin either
side (4:40 to 5:20). Every cue below is a key the presenter presses, so the show can never run past the
talk. The words are written to be said at about 140 a minute. The judges score six categories, and
each part of the talk is where one of them is earned, so none is left to chance. Wear the sweater.

| Part | Clock | Words | On the stage | The judges score |
|---|---|---|---|---|
| 1 The problem | 0:00 to 0:35 | 63 | The lobby: the code, the elves joining | Problem Solving & Innovation |
| 2 The idea | 0:35 to 1:05 | 64 | The lobby, then Space | Creativity & Originality |
| 3 The demo | 1:05 to 3:20 | 127 | A disaster, the AI's plan accepted, the room's taps carry it out, a second disaster | Functionality & Execution; User Experience & Design |
| 4 The AI factor | 3:20 to 4:10 | 110 | Christmas Eve: the sleigh flies | Effective Use of AI & Vibe Coding |
| 5 The impact | 4:10 to 5:00 | 80 | The finale and the code link | Presentation & Demonstration (all five parts count) |

### 1. The problem (0:00 to 0:35)

On the stage: the lobby, the code up, the elves' names filling in. Stand beside the screen.

> Santa's Workshop is in chaos. Toys are late, plastic runs out, Blitzen goes missing, and the elves are
> exhausted. The real problem is that nobody can see how one failure pulls down everything else, so
> nobody knows whether Christmas will happen until it is too late. [Point at the code.] Scan this code.
> Tonight you are not the audience. You are the workshop.

### 2. The idea (0:35 to 1:05)

On the stage: still the lobby, with the count of elves. Put the remote in your hand.

> This is North Pole Mission Control. Everything rolls up into one number: Christmas Readiness, a live
> forecast of how many wishes make the sleigh. Your phone does three things: make a wish, cause chaos,
> and help fix it. Nothing about tonight's ending is scripted. If this room does nothing, Christmas will
> not be saved. Tap Make a wish now: pick a toy and a Colorado town.

### 3. The demo (1:05 to 3:20)

Six cues. The third column is what to say; say nothing in the gaps.

| Clock | Do | Say |
|---|---|---|
| 1:05 | **Space** (or the remote's Start). The lobby gives way to Mission Control. | "December the first. The workshop is healthy and Readiness is high." |
| 1:15 | Point at the wishes arriving on the stage. | "Those are your wishes. Each one walks the factory floor with your name on it, and each one is more work for the elves: watch Readiness dip." |
| 1:30 | Say it, then wait for a phone. If no card has landed by 1:45, press **C**. | "Now break it. Tap Cause chaos and pick a face-down card." |
| 1:45 | The takeover names the disaster and whose card it was; Readiness drops and the stage turns red. Press **H** straight away. | "[Name on screen] just broke the workshop. Look at the number." |
| 1:50 | The Head Elf's plan card comes back with steps and reasons. Read one reason aloud, then press **A** (Accept). The card closes and the round's panel says "Your taps carry out the Head Elf's plan". Nothing has changed yet. | "Our AI Head Elf read the whole workshop and wrote a plan. I've accepted it, but it can't touch the workshop. Your taps carry it out. Tap HELP FIX IT!" |
| 2:05 | The meter fills: "FIXED by the room! Carried out the Head Elf's plan". Point at the gauge climbing (and the Parts tile, if the plan reordered: "+… coming"). | "That's the AI's plan, carried out by you. The overtime is how the elves catch up on all your wishes." |
| 2:40 | Press **C** for a second disaster (or let a phone's card land). Say the line, then hands off: the room fixes it or it stays broken. | "One more. I can't fix this one, and neither can the AI. It's all you. Tap!" |

At **3:15** press **E** (Jump to Christmas Eve) whatever the date on the stage is. At 1× the game's own
clock would need about five more minutes to reach the 24th, so the jump is part of the script, not a
rescue. At **3:20** press **L** (Launch the sleigh).

### 4. The AI factor (3:20 to 4:10)

On the stage: the globe, the sleigh flying west with the night, the delivered counter running up. The
route takes about 44 seconds; the finale comes at about 4:05.

> Two kinds of AI made this. In the game, the Head Elf runs on Gemini. It is sent the whole workshop:
> every team, station, part and reindeer, what is losing wishes, the nine moves it may use, and the plan
> our rule book would make. It writes its own plan, and the game tests it on a copy of the workshop
> first. If it is not at least as good, the card says Backup playbook. So the AI cannot make Christmas
> worse, and when you tap, its plan really runs. The second AI built it: 78 issues, parallel Claude
> sessions, 86 pull requests, about sixteen hundred tests, around 145 dollars.

### 5. The impact (4:10 to 5:00)

On the stage: the finale. The outcome is large in the middle with the final Readiness, Top Helper and Top
Chaos Agent, and the GET THE CODE link with its QR code. The ending is the room's, so read the line that
matches the screen:

- **Christmas saved:** "Christmas is saved, and you did it. Not me, and not the AI."
- **Just saved:** "Christmas only just made it. One more missed disaster and it wouldn't have."
- **Christmas cancelled:** "Christmas is cancelled, and that wasn't scripted. The room didn't save it."

> Here is your Top Helper, and your Top Chaos Agent. A round of applause. What you just felt is how a
> real operation works: one failure pulls down the whole system, and acting early beats acting hard. It
> runs in a browser, your phone needs no app, it costs nothing when nobody is playing, and the code is
> open. Scan the code on the screen. Thank you.

**Time levers.** Running long at 3:15: skip the second disaster and press **E** at once. Running short at
4:10: press **D** (Show the do-nothing ending) and say "this is what would have happened with nobody
helping", then **R** to go back to the real ending (about 15 seconds). If the sleigh has landed and you
have more to say, the finale holds; nothing on it times out.

**If the judges ask.**
- *Is the ending fixed?* No. Over 30 simulated games with nobody playing, Readiness ends between 55% and
  77%, and saving Christmas takes 88%. Only the room's fixes get it there.
- *What if only a few people join?* The Grinch plays a disaster when the room is quiet, and two phones are
  enough to fix one. Nobody at all means Christmas is cancelled.
- *What did you do, and what did the AI do?* I set the goal, the rules and the taste, and play-tested it.
  The AI wrote the code, the tests and a journal of what it got wrong.
- *Isn't the AI just copying the rules?* It starts from the rule book's plan and changes it where it
  judges it can win more: which teams get overtime or a rest, how much to reorder. The game only uses
  its plan if a test run on a copy of the workshop says it is at least as good. That leash is on
  purpose: a live show cannot risk an AI plan that wrecks Christmas. It also writes the line that
  explains each disaster, and it may not name any fix but the one the rules chose.
- *Can you prove the AI is real?* Click "How the AI decided" on the finale. It opens the audit of this
  show: the exact text sent to Gemini each time, what Gemini answered and how long it took, both plans'
  Readiness on a copy of the workshop, and which one the game used. Each show starts from a fresh seed.
- *Do wishes matter?* Yes. Each of the room's first 20 wishes orders ten more of that toy, so a busy room
  costs up to about 6 points. Over 30 simulated games, a room of 30 that wishes and fixes everything is
  saved 23 times without the Head Elf's plans and every time with them.

## When something breaks

Say what happened in plain words first; the room forgives a fault that is named. The game was built so
that none of these stops the show.

| What the room sees | What to do |
|---|---|
| **The code will not scan**, or the lobby says "The room could not be opened" | The stage says no phone can join. Press **K**, and read the remote link aloud; for the audience the address is `<site>/join`. If the banner stays, the stage cannot reach the cloud room: tether the laptop and reload `/stage`. Meanwhile press Space and run the show: the world's wishes and the Grinch carry it with nobody joined. |
| **Few or no phones join** | Run the script anyway. The world's wishes keep the queue full, and the Grinch plays a disaster once the chaos slot has stood open and unplayed for 20 seconds. At 1:45, press **C**. |
| **A phone wishes and nothing shows** | Wishes wait for the show to start; one sent before Space appears after it. Three a phone is the cap, and a refused wish is said on the phone. |
| **A rude name** | Names are typed and a light built-in filter refuses the common ones. It is not a moderator. Say "that one is off the board" and carry on. |
| **Everybody spams** | Three wishes and one chaos card a phone. Disasters queue and land one at a time, three seconds each. Narrate it: "the room is winning". |
| **The Head Elf is slow or down** | The stage waits at most eight seconds, then shows the built-in playbook plan, badged **Backup playbook**. Say so. Do not say the AI wrote it. Accept it all the same: the room's taps carry it out either way. |
| **The remote shows nothing to press, or the buttons are greyed out** | The key is new each time `/stage` opens. Press **K** on the laptop, re-scan and press **K** again. A button that cannot apply in this phase is grey. Every button has a key on the laptop. |
| **The stage tab is reloaded or crashes** | The game comes back from its last checkpoint, with the elves who had joined (the finale still counts them and their taps). The room and the key change: press **K** and re-scan; the phones must join again. |
| **The projector is odd (4:3, low resolution)** | The layout scales; calm chips keep their icons and the host's buttons keep their icons. No sound system: nothing depends on sound. |
| **The sound is wrong** | Press **M** to mute. Nothing in the story needs it. |
| **Effects stutter** | Add `?map=flat` to `/stage` for the flat map, or switch Low power on. The disaster takeover still shows, without movement. |
| **No internet at all** | The stage runs offline on this laptop: everything but the phones. Run the demo from the keyboard; skip the audience steps and say so. |
| **The sleigh does not launch** | **L** works only on Christmas Eve. Press **E** first. |
| **The talk runs long or short** | See the time levers above. Speed 10× (**2**) and 60× (**3**) skip quiet days. |

If it is all going wrong, jump to Christmas Eve (**E**), launch (**L**) and read the finale: it is
the part everyone remembers.

## Rehearsal drill

Run it three times on the show laptop, the projector and two real phones (one Android, one iPhone).
The first pass finds mistakes in the script; the second and third are the timed ones.

1. Start a stopwatch with the first word of part 1. Say the script from this page, aloud, doing every cue.
2. Write the clock reading at each cue in the table below. A cue more than ten seconds off the clock
   means a part's words need cutting or a pause adding.
3. Stop the watch on the last word of the thank-you. **A pass is 4:40 to 5:20.**
4. After each run, clear the site's data for `<site>` and reload `/stage`, so the next run starts from the lobby.

| Date | 1:15 Start | 2:05 Head Elf | 3:25 Launch | 4:10 Finale | End | Pass |
|---|---|---|---|---|---|---|
|  |  |  |  |  |  |  |
|  |  |  |  |  |  |  |
|  |  |  |  |  |  |  |

The spoken words in this page add to 446, which at 140 words a minute is 3:11 of speech; the other
1:49 is the pauses, the takeover, the plan card and the sleigh's 44-second flight. That
arithmetic is the reason the script should land inside the margin. It is not a substitute for the
drill: **the timed run-throughs are owed to a person**, and the table above is where they are recorded.

## Highlights from the build journal

The full record is [BUILD_JOURNAL.md](../BUILD_JOURNAL.md). Use one or two in part 4 or answer a
question with one.

- **A test that said 100% and measured nothing.** The stage never started the showrunner, so the game
  ran past 24 December and the launch could not be reached, yet a test called "to 100%" was green, because
  it read the forecast and never the outcome. The test now ends on a `saved` outcome at 100%.
- **Always winnable, never free.** "It must always succeed, but fail if nobody acts" could have been
  stage magic. It became two suites over 200 seeds: with disasters and no help Christmas is cancelled in every one, and the playbook's plan after each disaster (with the disaster's own fix where five actions fall short) recovers in every one. A third suite (src/gameplay.test.ts) pins the healthy start, each disaster's drop and each fix's recovery.
- **The AI's planner trusted the wrong number.** The first planner believed the forecast's shortfalls and stalled at 60%; the forecast hides the gap behind each gap. The planner now audits stock and station capacity itself.
- **A check that was green and blind.** The module-boundary check read compiled imports only, so a type-only import of another module's internals passed. The review found it by trying it; the check now reads type imports.
- **"What if nobody scans the code?"** produced the Grinch and the world's wishes, so the show runs alone.
- **"What happens when the venue's Wi-Fi dies?"** moved the game into the stage's browser, which also removed most of the cost.

## The presenter's remote

The remote runs the whole show from one phone, so the presenter can stand anywhere in the room.

1. Open `/stage` on the laptop that drives the projector, and wait for the code to appear.
2. Press **K** on the laptop. A panel shows the remote's link as a code and as text. The link is
   `/director?room=ABCD#key=...`: the room is in the address, and the key that runs the show is in
   the part after `#`, which the browser never sends to a server.
3. Scan the code with the presenter's phone, then press **K** again to hide it. **Anyone who scans
   it can run the show**, so never leave it up on the projector.
4. The phone shows the link's state, the phase and Christmas Readiness, and the buttons. A button
   that cannot apply in the current phase is greyed out.

The key is new each time `/stage` opens. If the stage page is reloaded, the show's room and key change
with it: press **K** again and re-scan. A remote link with no key, or with a key the stage does not
hold, shows nothing to press or is ignored by the stage, which checks the key on every command.

The remote's buttons, in order: Start; Pause and Resume; speed 1×, 10× and 60×; Play the disaster
(the one picked); Ask the Head Elf for a plan; Accept the plan; Jump to Christmas Eve; Launch the
sleigh; Show the do-nothing ending; Rewind; Mute and Unmute; Reset the show (it takes a second tap).

Show the do-nothing ending and Rewind work once the sleigh has landed (the finale): the first plays
the ending the show would have had with nobody helping, and the second puts the real ending back.
Before the finale they do nothing. Not built yet, and said so on the stage when pressed: Reset.

## Disaster rounds on the stage

When a chaos card lands, the stage shows the round: what broke and who played it, what it costs
("96% → 71% if nobody helps"), the fix's name, a meter of the room's taps and the seconds left. If the
meter fills, the stage says FIXED by the room and names the top helper. If time runs out it says the
room was too slow: the presenter cannot fix it. A round nobody fixes stays
red (DISASTER) to the end. The gauge, the headline and its badge share one colour: green ON TRACK
(Readiness at the saving line or above, no round open), red DISASTER, amber AT RISK otherwise.
**H** asks the Head Elf for a plan for the open disaster, and **A** (or the card's Accept button) accepts it.
Accepting changes nothing by itself: the round's panel then says the room's taps carry out the plan,
and when the meter fills the plan's actions are carried out on the workshop (a reorder shows on the
Parts tile as "+300 coming" until it arrives), then the disaster's own fix. If the room does not fill
the meter, nothing of the plan happens. The presenter has no key that fixes anything: no by-hand form,
no dragging teams. **F** opens the Head Elf panel.

## Keyboard shortcuts (the stage laptop)

Every shortcut sends the command the remote's button sends, so a key and the phone are one pipeline.
Keys are ignored while a text field has focus or Ctrl, Cmd or Alt is held. The list in the table is
checked against `src/screens/stage/shortcuts.ts` by a test.

| Keys           | What it does                                                       |
| -------------- | ------------------------------------------------------------------ |
| Space          | Start the show (in the lobby)                                      |
| Enter          | Start the show (in the lobby)                                      |
| P              | Pause, or resume                                                   |
| 1              | Speed 1×                                                           |
| 2              | Speed 10×                                                          |
| 3              | Speed 60×                                                          |
| C              | Play a disaster (CHAOS)                                            |
| H              | Ask the Head Elf for a plan                                        |
| A              | Accept the Head Elf’s plan: the room’s taps carry it out           |
| F              | Open the Head Elf panel (it fixes nothing)                         |
| E              | Jump to Christmas Eve                                              |
| L              | Launch the sleigh                                                  |
| D              | Show the do-nothing ending                                         |
| R              | Rewind                                                             |
| M              | Mute, or unmute the sound (the sound control’s own key)            |
| Shift+R        | Reset the show                                                     |
| K              | Show or hide the remote’s link and code (keep it off the projector) |
