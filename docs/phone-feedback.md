# Phone alerts: the capability matrix

Each wish gets two alerts on its owner's phone: **wrapped** and **delivered** (product spec,
"Phone alerts"). The `feedback` module gives them. It never looks at a device's name; it checks what
the browser offers, and a missing capability changes what the alert does and is **said on the
screen**, never skipped quietly.

## What each capability is checked by

| Capability | Check | Needs a tap first |
|---|---|---|
| Vibrate | `navigator.vibrate` is a function | Chrome ignores it until the page has been tapped |
| Jingle | `AudioContext` (or `webkitAudioContext`) exists, and the context is `running` | Yes: a context starts suspended; the Join tap resumes it |
| Flash | Always available: it is an element on the page, with confetti | No |
| Wake lock | `navigator.wakeLock` exists and `request('screen')` is granted | Needs a secure page (HTTPS) |

## What an alert does

| Device | Vibrate | Jingle | Flash and confetti | Wake lock |
|---|---|---|---|---|
| Android, Chrome | Yes | Yes | No | Yes |
| iPhone, Safari, ringer on | No: WebKit has no vibration | Yes | Yes | Yes (iOS 16.4 and later) |
| iPhone, Safari, silent switch on | No | No: the silent switch mutes web audio, and a page cannot read the switch | Yes | Yes (iOS 16.4 and later) |
| Any browser with no vibration and no audio | No | No | Yes | If offered |
| Any browser with no wake lock | as above | as above | as above | No: the screen note says it may lock |

The rule is in `planAlert` (`src/feedback/feedback.ts`): a phone that can vibrate vibrates, and a
phone that cannot flashes. Sound is added wherever it was unlocked.

## What the player is told

`alertNotes` (`src/screens/phone/model.ts`) writes one line for each thing that is missing:

- cannot vibrate: "an alert flashes the screen";
- before the Join tap, or after a reload (a reload has no tap to unlock sound with): "off until you
  tap Turn on alerts", with that button on screen;
- no sound after the unlock: "alerts make no jingle";
- no wake lock, or the browser refused it: "this phone may lock its screen".

## Once per wish

`createAlertTracker` (`src/feedback/alerts.ts`) compares each snapshot with what it has already
given and keeps `wishId:kind` keys, saved in the phone's storage so a reload does not repeat them.
A repeated snapshot, a wish rewound and wrapped again, and a reopened room each give nothing new. A
wish first seen already delivered gets "delivered" only.

## What is proven where

The matrix is the browsers' documented behaviour, checked in tests against fake browsers shaped like
each row (`src/feedback/feedback.test.ts`, `src/phone.test.tsx`). It has **not** been run on
physical phones: that is a manual check for the first rehearsal, with one Android phone and one
iPhone (ringer on, then silent switch on), watching for the buzz, the jingle and the flash.
