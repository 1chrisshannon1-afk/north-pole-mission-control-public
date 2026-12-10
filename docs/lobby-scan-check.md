# Lobby: the code scans from ten metres

The lobby's code is drawn at `min(60vh, 50vw)` (`stageLobbyQr` in `src/ui-kit/tokens.ts`), so on a
1920x1080 projector it is 648 px square including its four-module quiet zone, in black on white.

## Measured at 1920x1080 (headless browser, local address)

| What | Value |
|---|---|
| Code width on screen | 648 px (60% of the picture's height) |
| Link encoded | `<site>/join?room=ABCD` (the room code is four letters) |
| Modules across, with quiet zone | 45 for a 36-character link; about 41 to 49 for a deployed address |
| Pixels per module | about 14 |
| Distance as a multiple of the code's width | 10 m is 11 widths when the picture is 1.5 m tall (a 2.7 m wide screen) |

Phone cameras read a code from about ten to fifteen of its widths away, so ten metres on a screen
that size is inside the range with little spare. A smaller picture reads from less.

## Manual check (owed: needs a person, a projector and a phone)

Open `/stage` on the projector at 1080p, stand ten metres from the picture, and scan with each phone
below. A pass is the join page opening on the first try within five seconds.

| Date | Projector and picture width | Phone | Distance | Result |
|---|---|---|---|---|
|  |  |  | 10 m |  |
