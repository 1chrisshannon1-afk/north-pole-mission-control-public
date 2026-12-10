# Christmas Eve: 60 fps and the phone's two seconds

## Measured here (Node, a drawing context that records nothing)

`src/screens/stage/christmasEve.test.tsx` times `drawFrame` over 120 frames with all 29 cities,
six elf-name labels and the sleigh moving along the route, and fails if the fastest batch is over 16 ms a frame (the machine running the other tests can slow it). The
projection, clipping and path building cost:

| Map | Per frame |
|---|---|
| Globe | about 2.7 ms |
| Flat map | about 1.9 ms |

This is the geometry only. The canvas's own rasterising is not in the figure, and it depends on the
laptop's browser. A 60 fps frame is 16.7 ms.

## The phone's two seconds, in the code

The stage and the showrunner read one `Flight` on one clock. A city's ping is `startedAt + (i + 1) *
msPerCity`. The showrunner looks every 100 ms, tells the room at the ping, and the Firestore adapter
writes at most once a second (`src/room/snapshotWriter.ts`), so the phone hears within about 1.1 s
plus the network. `src/screens/stage/christmasEveScreen.test.tsx` runs a stage and a phone on the
local room and checks the phone sees "delivered" no earlier than its city's ping and within 2 s of it.
The Firestore path's network time is not in that test.

## Manual check (owed: needs the demo laptop and a real phone)

1. 60 fps with no network: turn the laptop's Wi-Fi off, open `/stage` in Chrome, press Space, then
   jump to Christmas Eve and launch from the keyboard or remote. Open the DevTools Performance
   monitor (Cmd-Shift-P, "Show Performance monitor") and read the frame rate through the flight.
   Repeat with `/stage?map=flat`. A pass is a steady 60 and no failed request in the Network tab.
2. A phone within two seconds: join from a phone on the Firestore room, wish for Auckland (the
   first city after the North Pole), launch, and time from the stage's first ping to the phone's "Delivered".

| Date | Laptop and browser | Map | Frame rate | Phone | Ping to "delivered" |
|---|---|---|---|---|---|
|  |  | globe |  |  |  |
|  |  | flat |  |  |  |
