# Queue Engine

Status: Built 2026-12-23, and driven by the [TV player](player.md) since Phase 6.

The server decides what waits, what plays and in which order. Screens only ask for changes and show the result.

## 1. How a change happens

1. The API checks who is asking, the origin and the input.
2. One Postgres function locks the room, so changes to one room happen one after another. Other rooms are not affected.
3. It checks for a repeated request, then permission, then the rules.
4. It applies the change, raises the revision by one, and sends one live message, all in one transaction.

A refused command changes nothing.

## 2. Reservation states

```mermaid
stateDiagram-v2
    [*] --> queued: reserve
    queued --> playing: its turn
    queued --> removed: singer or host removes it, singer leaves, session ends
    queued --> failed: no longer available at its turn
    playing --> done: song ends
    playing --> skipped: host skips, session ends
    playing --> failed: TV cannot play it
    done --> [*]
    skipped --> [*]
    failed --> [*]
    removed --> [*]
```

These six changes are the only ones possible. A database trigger refuses every other, whatever code asks for it. Only queued songs have a position, and positions are always 1, 2, 3 and so on.

## 3. Playback states

Each start of a song is one row in `playbacks`, which is also the history.

```mermaid
stateDiagram-v2
    [*] --> active: a song starts
    active --> completed: song ends
    active --> skipped: host skips
    active --> failed: TV cannot play it
    active --> ended: session ends
```

A finished playback never changes state again. A room has at most one active playback and one playing song, and they always belong together. Pause, volume and position belong to the [player](player.md); they are not queue states.

## 4. Advancing

`POST /sessions/{id}/playback/advance` ends the current song and starts the next.

| Reason | Who | Allowed when |
| --- | --- | --- |
| `start` | TV | Nothing plays, and the queue has not stalled |
| `completed`, `failed` | TV | A song plays |
| `skipped` | Host, or the TV's menu | A song plays |
| `resume` | Host, or the TV's menu | Nothing plays |

The caller names the playback it believes is current. If that is out of date, nothing happens and the answer says `changed: false` with the present playback. So when a song ends just as the host skips, the queue moves on once.

Reserving never starts a song by itself. The TV sees that songs wait and sends `start`, because only the TV knows whether it can play.

### When songs cannot be played

- **Withdrawn after being reserved:** at its turn the song is marked failed and the next one is tried. This says nothing about the TV, so it is not counted.
- **The TV fails to play it:** the next song starts. After three failures in a row the queue stops and keeps the remaining songs. A host decides when to go on.
- `playback.problem` names the last song that had a problem, until a song ends normally or is skipped.

## 5. Rules

| Rule | Default | Applies to |
| --- | --- | --- |
| Songs one guest can have waiting | 3 | Guests. The song being sung does not count |
| The same song twice | Not allowed | Everyone, including the song being sung |
| Reservations paused | Off | Guests. They can still remove their own |
| Songs waiting in one room | 200 | Everyone |

- Guests remove their own songs. Hosts remove, reorder and prioritise any.
- Prioritising is moving to the first place.
- Someone who leaves or is removed takes their waiting songs along.
- A waiting song shows the singer's current name. The history keeps the name as it was.

## 6. Evidence

- 3,000 random commands in a changing room never broke a rule. All 30 possible state changes were tried, and only the 6 legal ones worked.
- Race tests cover 30 reservations at once, ten people wanting one song, repeated requests, locking during a burst, reordering while guests remove songs, and a skip as a song ends.
- With the room lock removed, six of the seven race tests fail. The seventh, one guest exceeding the limit, passes because each person's requests also wait in line.
