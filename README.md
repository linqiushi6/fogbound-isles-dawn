# Fogbound Isles

[![make.fun](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000)
[![rank](https://make.fun/badge/best-open-world-game-20261224-0000/linqiushi6/fogbound-isles-dawn/rank.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000)
[![reward](https://make.fun/badge/best-open-world-game-20261224-0000/linqiushi6/fogbound-isles-dawn/reward.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000)

**Sail the fog sea, light five lighthouses, bring back the dawn.**

An open-world game in a single static site: five islands in a sea of fog,
five dark towers, one small boat, and eight minutes until a grey dawn.
You are the new keeper. Walk the isles, sail the channels between them,
gather lamp oil from beaches and shallows, read the old keeper's drift
bottles, take advice from the islanders, ride the tide currents, keep
your hull off the reefs — and light every tower. Each lit lighthouse
thins the fog and sweeps its beam across the water; light all five and
the ninth bell rings the sun up.

Entered in the make.fun bounty
[Make the best open world game](https://make.fun/bounty/best-open-world-game-20261224-0000).

## Play

Open `game/index.html` in a desktop browser (or serve `game/` with any
static file server). No network, no build step, no dependencies.

- **WASD / arrow keys** — walk on land, sail on water (stepping off a
  beach boards the boat; beaching steps ashore)
- **E** — talk to islanders, light a tower when you carry oil
- **M** — the chart of the fog sea; click it to set a course
- **Click** the sea to drop a course mark; **hold** to steer toward the
  cursor
- **R** — sail again after dawn or disaster

## The world

- **Ember Cay**, where you start, and Old Maren keeps the south shore.
- **Gullrock**, all gulls and one small optimist named Pip.
- **Tidemother Isle**, the village isle, with a strong north tide.
- **Brine Hollow**, whose folk leave oil on the east shore.
- **Last Light**, named for the order we light them. Or the hope.

Seven oil flasks for five towers, eight drift bottles of the keeper's
log, six islanders, three tide currents, thirty reef clusters hiding
under white water, dotted sailing lanes, a minimap and a full chart —
and fog that only lifts as the towers come back.

## Tuning note

The first build's boat felt like it was sailing through soup: slow to
turn, slower to stop. The turn rate and hull drag were retuned so
crossing a channel takes about twenty seconds at full sail, reef
strikes now warn through foam before they bite, and the eight-minute
dawn leaves room for one wrong turn and one bottle detour — tense, but
fair. Fog density is tied to unlit towers, so progress is visible from
anywhere on the water.

## Hand-in

`main.ts` (Node 22) copies `game/` and `screenshots/` to `/output` (or
`$MAKEFUN_OUTPUT_DIR`) and writes `dossier.json` via the vendored
make.fun library in `vendor/makefun-game.ts`.

## License

MIT — see `LICENSE`.
