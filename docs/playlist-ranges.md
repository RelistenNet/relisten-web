# Playlist ranges: design

Status: design, 2026-12-05. Not built. A playlist entry can play part of its track, and the playlist crossfades where entries don't join seamlessly. The storage and contract are in RelistenApi: [`docs/design/2026-12-05-playlist-ranges.md`](../../RelistenApi/docs/design/2026-12-05-playlist-ranges.md): `start_ms` / `end_ms` on an entry (null is the file's start or end) and `crossfade_ms` on the playlist. This covers the web's player and editor. It extends [Playlist editing](playlist-editing.md).

## Decisions

- **One shape for every use.** A jam from a track is one entry with a range. Chapters, skips and replays are neighbouring entries of the same track. Neighbouring means next to each other among a segment's track entries, with any text entries between them ignored. How their ranges meet says which:

  | `A` then `B`, same track | What it is | Plays                   |
  | ------------------------ | ---------- | ----------------------- |
  | `A.end == B.start`       | A seam     | Seamlessly, no fade     |
  | `A.end < B.start`        | A skip     | Crossfades over the gap |
  | `A.end > B.start`        | A replay   | Crossfades back         |

  Nothing stores "chapter" or "skip": the editor reads them from the ranges, and they degrade to plain clips when they stop lining up (an entry moved between them, an older client's edit). Text between chapters is text entries.

- **Every join fades unless it's seamless.** A join is seamless when it plays on exactly where the last entry stopped: the same track with `A.end == B.start` (a seam), or the next track of the same recording with neither side trimmed at the join (a set's segue, a jam across a track split). Inside a playlist's queue context every other join crossfades for the playlist's `crossfade_ms`, so tracks from different shows fade too. Outside one (a show, Play Next of ranged entries), only a join trimmed on either side fades, for 4 s; whole tracks still cut, as before. It's decided on the play order, not the stored order, so shuffle and Play Next get it right: `src/player/queue/joins.ts` works it out each time the runtime syncs the engine, which passes gapless each entry's `crossfade` (the fade into it). A fade is never longer than half the shorter of the two clips. Knowing "the next track of the same recording" needs the track's place in its source on `QueueItem`.
- **A range rides on the queue item.** `QueueItem` gets `start` and `end` (seconds), which go to gapless's entry `start` and `end`. Play Next and Add to Queue on a ranged playlist entry keep its range. Playlist entries already key by entry id, so two clips of one track are two queue entries, and gapless decodes the file once for both.
- **The scrubber is the whole file.** Every track card has one, under its titles and across the card, whether or not it's playing, so a card never moves when playback starts; pressed while another track plays, it plays the playlist from there (inside the range), as a timestamp link does. It's 6px, the range a darker band, and the parts outside it one opaque hatch, so both ends read as disabled whatever the fill is doing. A trimmed entry's range times sit under it, framing the range from outside (inside only at the file's own ends), so they never collide. The player bar draws the same, thicker for a trimmed track, and names the range after the show (not on phones, where the hatch says it). Times read in the file (14:22 / 24:10), so they match timestamps and setlists. gapless reports times, and the buffered spans, relative to the clip, so the engine adds `start`. Each entry draws its own range: a skip's other side shows hatched. Lighting both sides of a skip on one bar is later work.
- **Times in the file, everywhere.** A card's length under its play button is what it plays (7:37). Lengths (the card's, the playlist's total, the queue's) are clip lengths. `#t=` links are times in the file. One outside its entry's range renders as its label, and bare timestamps in a track note link only within the range. **Play Full Track** in a ranged entry's ⋯ menu plays it without its range.
- **The editor trims on the scrubber, and nowhere else.** There's no trim mode. In the editor a track card's scrubber has a handle at each end of its range, just outside it (the start's right side at the start, the end's left side at the end), so they never overlap. Drag one to trim; within 1.5% of the bar of the playhead it lands on it, which is how you mark a moment while listening. Each range time under the bar is a click away from a field: type a time, Enter or leave it to save, Escape to keep it. Ends keep 5 s apart. Dragging an end back to the file's edge clears it. Each change saves as it's made, one edit and one undo step. A press on a slider, or in the trim control, never starts a row drag.
- **Two menu items, only where they apply.** A track's Edit menu has **Split Here** while that track is playing (in any form): it ends there, and a new entry of the same track plays on from there, after it in its segment. And **Join with Next** where the next clip of the same track in its segment meets it (a chapter's seam) or leaves a gap (a skip): it plays on to where that one ended, which goes, its note added to this one's. Each is one edit: batches commit atomically, so neither side of a seam is ever saved without the other. A part is cut out with two splits and a delete; there's no Cut Out.
- **Seams and skips stay plain cards.** Neighbouring clips of one track are drawn as the cards they are: the range times under each scrubber say how they meet. There's no shared seam handle or elision row.
- **Clips start from where people listen.** While a track plays, its ⋯ menu has **Add Clip to Playlist**, the Add to Playlist picker, adding the track as one entry that starts at the playhead when the playlist is chosen. The end is left open, to trim in the editor.
- **The playlist's fade is a setting.** In the editor's toolbar: Crossfade Off, 2 s, 4 s (the default), 8 s (`update_metadata`).

## Not in scope

Each is its own task if it's wanted, filed with `--discovered-from`:

- A fade length for one join.
- One scrubber across neighbouring entries of the same track.
- Waveforms on the trim bar.
- Fades on mobile (it plays ranges' ends but cuts between them) and Sonos (whole tracks).
