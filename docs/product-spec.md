# Product spec

What North Pole Mission Control does and how it behaves. The design that delivers it is in
[architecture.md](architecture.md); the order it gets built in is in [build-plan.md](build-plan.md).

## The problem

Santa's Workshop is behind. Toy production is late, parts are running out, reindeer go missing and
the elves are exhausted. Nobody can see how the pieces affect each other, so nobody knows whether
Christmas will happen until it is too late to fix.

## The idea

One operations room built around a single number: **Christmas Readiness**, a live forecast of how
many wishes will be built, wrapped and on the sleigh by Christmas Eve. The workshop
starts healthy. Disasters push it down, one at a time, and each is a **round** the whole room
fixes together by tapping their phones. If a disaster is left unfixed, Christmas slips; leave
enough of them and it is cancelled.

It is built to be presented live: the audience joins from their phones, sends in wishes, causes
the disasters, and then rescues the show.

## Three screens

### Stage (the projector)

One 16:9 screen, no scrolling, read in one glance from the back of a room: one sentence and one
number. Detail shows only when it matters.

```
┌──────────────────────────────────────────────────────────────────────┐
│ 📱 🛸 Drone for Tokyo • 🧸 Teddy bear for Lagos …  [🧝][🛠][💥] [QR JOIN]│
│ ❄ NORTH POLE MISSION CONTROL   DEC 14 · 10 DAYS TO LAUNCH  10:00 ▶ 1x│
│                                                                      │
│  [⚠ AT RISK]                                  CHRISTMAS READINESS    │
│  Electronics can’t keep up.                       ╭──────╮           │
│  Christmas is slipping.                           │ 71%  │           │
│  320 wishes will still be waiting there           ╰──────╯           │
│  on Christmas Eve.                           if nobody acts 55%      │
│  Also: Electronics is running low.                                   │
├───────┬──────────────────┬───────┬───────┬──────┬───────┬──────┬─────┤
│🪵 🧝  │ 🔌 🧝🧝          │🧸 🧝  │🎨 🧝🧝│🎀 🧝 │🔍 🧝  │📦    │🦌   │
│Woodshop│ Electronics     │Dolls &│Paint  │Wrap- │Quality│Parts │Rein-│
│RUNNING│ BOTTLENECK       │Plush  │Shop   │ping  │Check  │Elec. │deer │
│       │                  │RUNNING│RUNNING│…     │…      │LOW   │ALL 9│
└───────┴──────────────────┴───────┴───────┴──────┴───────┴──────┴─────┘
```

- **The story** (left) is the stage's headline, in one of three states under one colour rule. The
  threshold is the saved threshold, 90% (`savedReadinessPercent`), the same number that decides
  whether Christmas is saved.
  - **ON TRACK** (green): Readiness is at or above the saved threshold and no round is open.
    "Christmas is on track."
  - **DISASTER** (red, and the stage's background turns dark red): a round is open, or a disaster
    is unfixed. The headline names what broke and what it costs.
  - **AT RISK** (amber): no round is open and nothing is unfixed, but Readiness is below the
    saved threshold. The headline is the worst problem on the floor in a few words and what it
    means for Christmas, with one line on why. Worst first: a station shut down, a bottleneck, a
    part out or blocking wishes, a reindeer missing, then a station with no team or slowed. The
    next problem down gets one "Also:" line.

  A small slowdown never takes the headline in the other two states; it stays in the strip.
- **Christmas Readiness** (right) is a ring with the number in it, and the ghost line (where it
  ends if nobody acts) as a tick on the ring and a line under it.
- **The strip** (bottom) holds one chip per station, then the parts and the reindeer, each with an
  icon and a word or two. Calm chips stay small and quiet. A chip with a problem turns red and
  names it ("BOTTLENECK", "SHUT DOWN", "Plastic LOW", "Comet MISSING"); the one the story is about
  grows. Each station shows its teams as elves (☕ on a break); the host drags one onto another
  station to move it.
- **The top bar** carries the latest audience wishes as a short, big ticker (never the world's own
  stream), the join code, and the host's controls: Ask the Head Elf, one Fix control, CHAOS, and
  Launch on Christmas Eve. The controls are small, since only the host reads them, and the remote
  does the same. The form for fixing by hand is behind a presenter key, not in the bar.
- An open round adds a red line under the date ("⚠ DISASTER Blizzard on the Woodshop"); a lost or
  failing save, or skipped time, adds a yellow one.
- **Legible at 10 m:** no word the room reads is smaller than 1/30 of the screen's height (24px at
  1280x720). On a 4:3 screen the calm chips keep their icon and a tick, the title gives way to
  the date, and the host's buttons keep their icons.

The chosen mock-up is `docs/design/mockups/mission-control-C.html`; the live screen at
1920x1080, 1280x720 and 1024x768 is in `docs/design/mission-control/`.

### Phone (from the QR code)

- **Join.** The player gets a generated elf name with a reroll button, and may type their own instead (up to 24 characters; a small built-in word list refuses rude names and says so). Nothing else is typed.
- **Make a wish.** The home screen has a **Make a wish** button with "N of 3 left". It shows the toys; a toy shows the places; a place shows **Send wish**. Nothing is sent until Send wish, and the wish then appears on the stage.
- **Track it.** "Your drone is in the Paint Shop, 60% done", then "Wrapped!", then "Delivered to Denver!"
- **Cause chaos.** A **Cause chaos** button on the home screen shows whether a chaos slot is open. While one is, tapping it reveals three face-down disaster cards, and tapping one sends it at once, with no confirm step. The first phone to play wins the slot. One card per player, so up to five different culprits in a show.
- **Help fix it.** While a round is open, the phone is one big **HELP FIX IT** button and the meter. Tapping fills the room's meter; afterwards the phone says how many taps the player gave ("you helped: 23 taps"). A phone may send its taps in batches.
- **Sound.** A sound on/off switch.
- **Get the code.** After the finale, a link to this repository.

### Remote (the presenter's phone)

Start and pause, speed, play a disaster, ask the Head Elf for a plan, accept it, jump to Christmas Eve, launch
the sleigh, show the do-nothing ending and rewind, mute, reset. Every control also has a keyboard
shortcut on the stage laptop: Space starts, L launches, F opens the Head Elf. The presenter has no
control that fixes a round: only the room does.

## The simulation

- **Clock.** December 1 to 24. The clock **stops while a round is open**, so December does not
  run out while the room is tapping. A show runs five to six minutes from Space to launch. The
  clock waits at Christmas Eve for the launch.
- **Toys (8).** Each has a parts list (wood, plastic, electronics, fabric, paint, wrapping) and a
  route through the stations.
- **Stations (6).** Woodshop, Electronics, Dolls & Plush, Paint Shop, Wrapping, Quality Check.
  Throughput is the teams assigned × their skill × their energy.
- **Elf teams (8).** Energy drains each shift. A cocoa break restores it, and the team makes
  nothing while on break.
- **Inventory.** Building consumes parts. A reorder arrives two days later.
- **Reindeer (9).** Sleigh capacity is the combined strength of the reindeer on duty. Fog needs Rudolph.
- **Wishes.** A steady stream from children around the world, plus the audience's own, which are
  tracked one by one and fast-tracked so each finishes during the show.
- **Readiness.** A forecast, never a progress bar: the share of wishes that will make the sleigh
  if nothing else changes. It moves the moment anything does.

## Disasters

Departments are not disasters. Disasters are events that hit departments.

| Disaster | What it hits |
|---|---|
| Blizzard on the Woodshop | The station is offline for two days |
| Elf flu | Half of one team is out |
| Glitter shortage | Paint stock drops to zero |
| Blitzen is missing | Sleigh capacity falls |
| Rudolph's nose flickers | Fog threatens the route |
| Viral toy craze | 300 extra drone wishes |
| Conveyor jam | Wrapping slows to a crawl |
| Cookie oven breaks | Every team loses energy |

Each disaster has **one named fix** that undoes it. The fix is data on the disaster's card: a
short imperative label, and the actions the game applies when it lands.

| Disaster | The fix | What it applies |
|---|---|---|
| Blizzard on the Woodshop | Dig out the Woodshop | Repair the Woodshop |
| Glitter shortage | Rush-order paint | Reorder paint |
| Blitzen is missing | Search party for Blitzen | Send the search party |
| Cookie oven breaks | Fire up the backup oven | A cocoa break for every team at once |
| Viral toy craze | A late shift for the drone line | Overtime for the drone line's teams |
| Conveyor jam | Unjam the conveyor | Repair Wrapping |
| Elf flu | Hot soup for the sick elves | Nurse the team: brings back the elves the flu took out |
| Rudolph's nose flickers | Change Rudolph's bulb | Clear the fog |

A disaster arrives from a chaos slot (a player's card), or from the Grinch, who plays one when no
phone has taken the slot and the room is quiet. The stage's CHAOS button and the presenter's remote
can still play one.

### A disaster round

Disasters come **one at a time**: a round is open, and the next cannot start until it closes. At
most **5 disasters** land in one show, with at least about **20 seconds of calm** between one round
and the next.

1. **The takeover.** The red takeover below says what broke and who did it.
2. **The room helps.** The game clock stops. The stage shows what broke, what it costs ("96% to
   71%") and the fix ("Fix: dig out the Woodshop"). Every phone becomes the HELP FIX IT button,
   and the room's taps fill a meter on the stage before its deadline, about 12 seconds.
3. **Fixed by the room.** If the meter fills, the fix lands, the station comes back, Readiness
   climbs, the elves cheer, and the stage names the top helper of the round.
4. **Too slow.** If the deadline passes first, the stage says the room was too slow, for a short
   window. Nobody can fix it then: the disaster stays **unfixed**, it keeps its cost, and the round
   is recorded as missed. The presenter cannot step in.
5. **Calm.** The clock runs again until the next disaster.

An unfixed disaster costs a visible chunk of Readiness, and two left unfixed mean Christmas is
cancelled. Its fix wins most of that back.

Every round carries the Head Elf's **one-line explanation**, in character: what broke, why it
matters, why this fix. The AI writes the line; a scripted line shows if the AI is slow, and the
badge says which. The fix itself always comes from the game's rules, checked by simulating the
rest of December.

**On the stage, every disaster takes over the whole screen.** A big, see-through red warning
covers Mission Control, which stays visible behind it, with hazard stripes, turning sirens and a
3-2-1 ring. In large type, readable from the back of a room (the headline is at least 8% of the
screen's height), it names the card (BLIZZARD!), says what happened in one line (The Woodshop is
snowed in) and, when a phone played the card, says whose it was (played by Twinkle Frostbeard).
The CHAOS button, the presenter's remote and the Grinch name no one. An elf runs about in a panic,
small elves scatter across the screen, and the screen tilts and shakes. The takeover clears by
itself after about 3 seconds, and the round's stage takes over from it. With Low power on, or the system's reduced-motion setting, it shows the
same words, whole, with no movement. With Effects off it still shows, still, because it is what
tells the room what happened. The alarm sound and the red flash are the existing ones.

## Recovering

1. **In a round, the room.** Everyone taps HELP FIX IT and the disaster's own fix lands. This is
   the main way a disaster is recovered.
2. **In a round, the Head Elf.** When the room is too slow, the presenter presses F and the Head
   Elf applies the fix.
3. **By hand.** Move a team to another station, reorder parts, send a search party, schedule a
   cocoa break, order a repair, run overtime, change which toy comes first, from the presenter's
   form.
4. **Ask the Head Elf.** Type or say "fix it". The Head Elf answers with a plan card: up to five
   actions, each with a one-line reason; it holds no padding to a fixed count. During a disaster the
   presenter can accept the plan (A, or the card's button). Accepting applies nothing: when the room's
   taps fill the meter, the plan's steps are carried out, then the disaster's own fix. A step that
   would undo a disaster the room missed is left out, so a missed round stays broken. Its forecast reads "if the room
   did all of it".

The Head Elf can only use the actions a person can use. Before a plan is shown, the simulation
checks that it would actually recover. A plan that falls short, or arrives late, is replaced by a
built-in playbook plan, and the card says which one it is.

## Winning and losing

- The workshop starts healthy: with no disasters and no fixes, Christmas is saved, at about 95% or
  better, on every test seed.
- A ghost line on the gauge always shows where things end **if nobody acts**. It reads "if nobody
  helps" during a disaster, and only then.
- Christmas is saved when the sleigh delivers 90% or more of all wishes; below that it is
  cancelled.
- The presenter can play the do-nothing ending (CHRISTMAS CANCELLED) and then rewind.

## The show

**Lobby** (a large QR code and a count of elves who have joined) → **Calm opening** (about 30
seconds: the gauge is green, the headline says Christmas is on track, and the phones' wishes roll
across the stage) → **Disaster rounds** (three to five, as above) → **Christmas Eve** → **Finale**.

On Christmas Eve the presenter launches the sleigh. It **leaves the North Pole**, visits every
city, names the room's wishes as it delivers them (at each city with a wish from the room, the
caption names the player and the toy), and **flies home to the North Pole**. Each phone lights up
as its city is reached.

The finale shows the final Readiness, the **Top Helper** (the player with the most helper taps)
beside the **Top Chaos Agent** leaderboard, and the link to the code.

The presenter presses Space to start and L to launch; everything between can be done by the room.
It works with no audience at all: the world's wishes keep the queue full and the Grinch supplies
the disasters, and with no audience nobody fixes a round, so Christmas is cancelled.

## Phone alerts

Two per wish: wrapped, and delivered. Android phones vibrate and jingle. A web page cannot vibrate
an iPhone, so iPhones jingle (unless silenced) and flash full-screen with confetti. The Join tap
unlocks sound, and the page keeps the screen awake.

## Real-world conditions

| Condition | What happens |
|---|---|
| Nobody scans the code | World wishes and the Grinch carry the show |
| Everybody scans and spams | Three wishes and one chaos card per phone; the first phone to play takes a chaos slot, and one round is open at a time |
| Rude names | Names are typed, so a light built-in profanity filter refuses the common ones; it is not a moderator |
| Poor venue Wi-Fi | Phones use cellular; the laptop can tether |
| No internet at all | Offline mode on the laptop: everything but the phones |
| The AI is slow, down or wrong | The playbook plan, labelled as the backup |
| The talk runs long or short | Speed control; jump to Christmas Eve at any time |
| Two disasters at once | Never: one round is open at a time, and at most five land in a show |
| The room is too slow to fix a round | The disaster stays unfixed; the presenter cannot fix it |
| Odd projector, no sound system | The layout scales; nothing depends on sound |
| The stage tab is refreshed | The game restores from its last checkpoint |
| Leftovers from rehearsal | Reset starts a fresh room |

## Atmosphere

Falling snow, moving conveyors, elves carrying toys between stations, confetti on finished
batches, a news ticker, sleigh bells, a synthesized Jingle Bells loop, red flashes on disaster and the
full-screen takeover described under Disasters. A sound switch on the phones and the stage mutes it.
Artwork starts as emoji and is drawn last.

## The golden path

Join by QR → calm opening, wishes flow in → a player's chaos card lands → the clock stops, the
phones turn into HELP FIX IT, the room fills the meter → the fix lands and Readiness recovers →
a second disaster the room fixes too → launch the sleigh from
the North Pole → phones say delivered → the sleigh flies home → the finale names the Top Helper.

## Out of scope

Accounts, saved games, more than one room at a time, moderation, localization, and every edge
case off the golden path. This is a working prototype built to be presented, read and played with.
