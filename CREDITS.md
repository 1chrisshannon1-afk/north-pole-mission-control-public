# Credits

Everything shipped is original or permissively licensed.

## Fonts

Self-hosted from the npm packages below, under the SIL Open Font License 1.1.

| Font | Package | Used for |
|---|---|---|
| Space Grotesk | `@fontsource/space-grotesk` | Text and headings (Latin, weights 400, 500, 700) |
| JetBrains Mono | `@fontsource/jetbrains-mono` | Numbers and captions (Latin, weights 500, 700) |

## Map

| Material | Package | Licence | Used for |
|---|---|---|---|
| Natural Earth land, 1:110m (public domain), as TopoJSON | `world-atlas` | ISC | The globe and the flat map's land |
| d3-geo | `d3-geo` | ISC | The orthographic and flat projections and the path drawing |
| topojson-client | `topojson-client` | ISC | Reading the TopoJSON land into shapes |

## Sound

The stage's sound is synthesized in the browser with the Web Audio API. No audio file is shipped, so
there is nothing to license.

| Piece | Source | Status |
|---|---|---|
| The loop's melody: the chorus of "Jingle Bells" | James Lord Pierpont (1822–1893), published in 1857 as "One Horse Open Sleigh" | Public domain: the author died in 1893 and the work was published long before 1931, so its copyright has expired in the United States and, with the author dead for over 70 years, in the European Union and the United Kingdom |
| Its arrangement: the notes, tempo and timbre in `src/audio/melody.ts` | This project | Original; the notes are written out from the public-domain tune, never taken from a recording or another arrangement |
| Sleigh bells, alarm and success chime in `src/audio/effects.ts` | This project | Original synthesized tones |
