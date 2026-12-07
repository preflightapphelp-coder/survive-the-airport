# Survive the Airport: build 3c (intro cutscene fixes + model gallery), built on "Base life"

Only the opening cutscene changed, plus a new standalone model gallery page. Survival, base life, co-op and the
network code, Rounds and the save format are untouched: every change to a shared file only takes effect while the
cutscene is playing.

## 1. No more flicker (z-fighting)
- **Logarithmic depth buffer in the cutscene.** Depth precision is now about the same at every distance, from your
  hands (near plane 0.06) out to the fog. The game itself keeps the normal depth buffer.
- **Ground paint layers.** 15 places where two pieces of paint at the same height overlapped (taxiway, markings,
  paving patches) are now lifted 4 mm apart, one layer each. This uses a copy of the ground that only the cutscene
  draws.
- **Shadows.** A slope-scaled polygon offset on the shadow pass removes shadow acne in the low dusk light.
- **Cabin.**
  - The seat backrest, headrest, screen and tray table now share one tilted frame, so they no longer overlap at the
    tops.
  - The aisle carpet runner is lifted clear of the floor.
  - The fire-axe panel, frame and placard sit 2.5 cm apart.
  - The galley placards and the lavatory "vacant" sign are moved off the surfaces behind them.
  - The door frames fit inside the hull. They used to poke out through the skin, and one had a negative-height box
    that fought with the lintel.
  - Passengers no longer wear hi-vis vests: the vest's sides were flush with their trousers.
- **Checked shot by shot.** Every shot (cruise, approach, touchdown, taxi, marshal, boarding, axe, slide, ending) was
  re-rendered and checked.

## 2. Marshaller shot
- **Moved where you can see him.** The marshal now stands aft of the wing; the wing used to hide him. He wears a vivid
  hi-vis vest with reflective bands and waves brighter, glowing wands, under a work light.
- **Camera.** While you watch him, your head locks onto him and the view narrows to a close-up through the window.
- **The attackers' routes.** The zombies no longer run through the fence. Two come through the gap in the apron
  fence and one crosses the open apron. Their routes come from the game's navigation grid, and a test checks every leg
  against walls and fences.

## 3. Boarding
- **Everyone stays in their seat.** Passengers twist away and throw their hands up; the rows the zombies reach cower
  with their arms over their heads.
- **Clear view of the swarm.** You stand on tiptoe in the aisle and look down the cabin toward the front door through
  a slightly tighter lens. Twelve zombies pour in and come down both aisles.
- **They still stop short of you.** A drink cart is jammed in each aisle, about 11 m in front of your row.

## 4. Extended ending (about 4.5 s longer)
- **Looking back.** At the foot of the slide you get up, step back and turn to look up at the rear door.
- **The flight attendant.** She is standing in the doorway, waving you on, when two zombies come up behind her and
  grab her. She reaches out toward you and is pulled back into the dark cabin, then a third zombie steps into the
  doorway. The scene is dramatic but not gory.
- **Back to the game.** You turn and run, and the game takes over exactly as before, with the same hand-off and
  start position.
- **Doorway on the outside.** For this shot only, the cutscene's fuselage skin has the open rear doorway cut out of it.
  The parked plane in the game is unchanged.

## 5. Model gallery: `gallery.html` (main menu → Models)
- **What it shows.** Every 3D model in the game, one at a time, on a plain light background with soft studio light,
  a shadow and a slowly orbiting camera. There are 126 models:
  - all planes, including the story airliner
  - vehicles, cars and the catering truck
  - the map's buildings and every building type
  - airport props
  - all buildable pieces
  - the survivors and avatars
  - all zombie looks
  - weapons, melee tools, throwables and bags
- **Browsing.**
  - The model's name is shown as a label.
  - Previous and Next buttons (or the arrow keys) step through the models.
  - The list on the left names every model; click one to jump to it.
  - `gallery.html?i=N` opens model N; the address updates as you browse.
- **No effect on the game.** The page only reads the game's model builders. Props that are built straight into the
  map are copied out of it where they stand.

## Files
- **Changed:**
  - `js/game/cutscene.js`
  - `js/game/airliner.js` (cabin, plus the cutscene-only skin)
  - `js/engine/renderer.js` (log-depth program variants, used only when asked)
  - `js/game/view.js` (three cutscene-only options)
  - `index.html` (the Models button)
- **New:**
  - `gallery.html`
  - `js/gallery.js`

---

# Survive the Airport: "Base life" update (built on 3b)

The update covers survival mode only. The cutscene (`cutscene.js`, `airliner.js`), the co-op/network code (`js/net/`,
`net.js`, `session.js`) and Rounds mode are untouched.

## 1. Survivors at the base come alive
Each recruited survivor now has a routine instead of standing in a ring around the bed. They alternate between a
spot that fits their role and short walks to the base's chests, campfire and other structures.
- Paths go around walls and through doorways, and they pause at each stop. Anyone stuck for 12 s steps straight to
  where they were going.
- Rosa is at the campfire (a lit one first), stirring.
- Gus is at the workbench (or the generator), hammering.
- Dale stands up on a watch platform if you have one, scanning the area and shooting from there. If you don't, he
  patrols the edge of the base.
- Amara stays beside your bed.
- Reyes keeps watch at the edge of the base, looking outward, and moves to a new point now and then.
- Milo wanders from chest to chest.

At night each survivor takes a free bed near the base, so more beds means more sleepers. The rest stay up on their
routines. Sleepers lie on the mattress and don't do their jobs while asleep: Dale doesn't shoot, Gus doesn't repair
and Rosa doesn't cook. A zombie within about 16 m wakes them, with a toast ("Rosa wakes up — zombies near the base!").
They go back to bed once the danger has passed, and everyone gets up at dawn. In co-op, guests see the same routines
and sleepers.

## 2. Zombies use doorways
- A fine 0.5-unit navigation grid now covers just your base: the area around the bed, out to the structures near it,
  plus a margin. It is fine enough that a 2-unit doorway is a real opening, and open doors and gaps count too.
- The grid is rebuilt only when structures change: building, a piece breaking, a door opening or closing, or a cart
  being pushed.
- When zombies are near the base, a small flow over that grid (refreshed every 0.4 s) leads them toward the players
  and survivors inside. They walk around the walls and in through the opening.
- They only attack walls and doors when there is no open route, or when they have been stuck in place for a while.
- In testing:
  - A room with a doorway on the far side: the zombies walked around and in without touching a wall.
  - The same room fully sealed: they broke through the walls.
- Cost: rebuilding the grid takes about 0.4 ms and the flow about 0.25 ms; a whole 3-day survival run averages about
  0.12 ms per world tick.

## 3. Two-level building
- **New piece: Stairs** (5 wood, 4 nails). Place it against a watch platform and walk up with W. You can't walk into
  the side of the stairs at the high end.
- **Upper level:** standing on a watch platform or an upper floor, build mode places pieces on that level, and the
  build bar says "Building up here (level 2)". Allowed up there:
  - walls, doorways, doors, barricades and window boards, standing on a deck
  - floors, which must join the edge of a platform or another upper floor to extend the deck
  - everything else is ground-only, and the build bar says so
- **Moving around up there:** you walk on platforms and upper floors and fall when you step off the edge. You can't
  melee things below you, and zombies below can't hit you.
- **Zombies can't climb.** They tear at the platform or stairs holding you up instead. When a platform or upper floor
  is destroyed, whatever stood on it collapses.
- Ground zombies and players walk under upper floors. Upper-level walls stop bullets at their height only.

## 4. Saves and performance
- **Old saves load unchanged.** Pieces without a level are on the ground. Saves now also record the level of each
  piece and which bed is the respawn bed.
- A build-3b save was loaded in the browser in testing: same day, same 11 structures, all 6 survivors at the base
  going about their routines.
- **Co-op:** structures carry their level, and survivors carry their height, pose and activity, appended at the end
  of the existing snapshot fields.
- **Fix:** Continue now shows on the main menu as soon as the page opens when there's a saved game. Before, it only
  appeared after quitting a game.
- **Performance:** draw cost is unchanged. Base survivors add about 0.06 ms per tick, and the base grid only runs
  while a base exists and zombies are near it.

## Files
- **New:** `js/game/basenav.js`, the fine grid over the base (zombie flow, survivor paths).
- **Changed (survival only):**
  - `survival.js`: base life, zombie routing, levels, stairs, collapse, saves
  - `items.js`: stairs, `stack`/`deck` flags
  - `survmodels.js`: stairs model
  - `view.js`: raised pieces, sleeping and working survivors
  - `survhud.js`: level note on the build bar
  - `survsession.js`: standing on decks and stairs, placing on the upper level, the wake-up toast
  - `main.js`: the Continue fix
- **Shared, gated** so nothing changes for Rounds:
  - `nav.js`: colliders marked as raised, deck or stairs; Rounds has none
  - `world.js`: a bullet ray respects a raised piece's bottom height (`y0`), which only survival pieces have

## Tested
- **Node simulations:**
  - Survivor routines (time at their role spots, Dale on the platform), night beds, waking and going back to sleep.
  - Doorway routing vs a sealed room.
  - Climbing stairs, building up top, upper floors, walking off the edge, collapse, save/load.
  - The earlier survival, job and 3-day simulations.
- **In the browser:**
  - The old save via Continue, base life and climbing stairs with W, the level-2 build bar and night sleepers.
  - The full survival suite, survival co-op (two windows) and the cutscene hand-off.
  - Rounds solo, Rounds co-op and the long Rounds simulation all still pass.
  - No console errors.
