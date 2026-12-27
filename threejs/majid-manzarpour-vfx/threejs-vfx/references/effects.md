# The hundred effects

By school. **Shape**: a *line* runs from the caster to the target; a *zone* opens around the target. Range and radius are in
metres and can be changed in the effect's settings. The same list, from a terminal: `node add_effects.mjs --list`.

## frost

| id | name | shape | range | radius | what the player sees |
| --- | --- | --- | --- | --- | --- |
| `ice` | Frost Lance | line | 2.5-15 |  | A fracture front races out and a field of crystal tears up behind it. |
| `glacier` | Glacial Crown | zone | 0-18 | 4.6 | A ring of blades closes around the footprint, stands, and breaks apart. |
| `blackice` | Black Ice | zone | 3-20 | 5 | Meltwater floods the circle and freezes into a mirror that reflects the real room. |
| `avalanche` | Avalanche | line | 3-19 |  | Snow piles, slumps and finds its angle of repose, collapsing forward over itself. |
| `shatterlance` | Shatterlance | line | 3-20 |  | A single lance assembles in the air, hangs, fires, and breaks apart on arrival. |
| `rime` | Rimewalker | line | 2-16 |  | Sheet ice glazes the floor and peels up off it behind the front. |
| `hail` | Hailwrath | zone | 3-26 | 5 | Freezing air stands over the circle and then it comes down, pocking the floor white. |

## flame

| id | name | shape | range | radius | what the player sees |
| --- | --- | --- | --- | --- | --- |
| `meteor` | Cinder Fall | line | 3-20 |  | A burning rock is lobbed downrange and tears the floor open where it lands. |
| `firewalk` | Firewalk | line | 3-22 |  | Footprints ignite in sequence down the line, each throwing a short pillar of flame. |
| `wildfire` | Wildfire | zone | 4-20 | 6.5 | Fire spreads across the circle cell by cell, jumping gaps and leaving unburnt islands. |
| `magma` | Magma Fount | zone | 4-20 | 4.6 | A molten pool splits the floor open and throws blobs back into itself. |
| `dragonbreath` | Wyrm's Breath | line | 3-17 |  | A sustained cone of flame, hollow down the middle, burning a track into the floor. |
| `sunspear` | Sunspear | line | 4-30 |  | A white-fire javelin arcs downrange, bending the world behind it, and opens a sun on the floor. |
| `firewhip` | Ashen Lash | line | 2.5-17 |  | A burning lash is thrown down the line and cracks in mid-air where the loop runs off the tip. |
| `pyroclasm` | Pyroclasm | zone | 4-20 | 6 | A dome of ash collapses onto its own centre, then blasts out past the boundary. |
| `emberflock` | Emberflight | line | 3-22 |  | A flock of ember birds streams downrange, then collapses and goes up. |

## storm

| id | name | shape | range | radius | what the player sees |
| --- | --- | --- | --- | --- | --- |
| `thunder` | Storm Lance | line | 2-24 |  | A bundle of lightning filaments snaps out, gutters, and blows out. |
| `snare` | Voltaic Snare | zone | 0-20 | 4.4 | A trap of current snaps open on the circle and hauls the air up into a pillar. |
| `sheetlightning` | Sheet Lightning | zone | 5-30 | 9 | A fracture buried in cloud strobes, and every real shadow on the stage snaps with it. |
| `thunderclap` | Thunderclap | zone | 2-20 | 6 | A white flash and a dome, a beat of nothing, and then the pressure front arrives. |
| `stormwall` | Tempest Wall | line | 3-22 |  | A curtain of rain rises across your heading, restrikes from inside, and drains away. |
| `railcoil` | Railcoil | line | 3-26 |  | Coils collapse along the barrel and the shot is simply already there, cooling as it dies. |
| `chainarc` | Chain Arc | line | 2.5-26 |  | The discharge hops from node to node down the line, lighting one segment at a time. |
| `balllightning` | Fulminant Orb | line | 3-18 |  | A caged orb of current walks downrange at walking pace, then opens. |

## stone

| id | name | shape | range | radius | what the player sees |
| --- | --- | --- | --- | --- | --- |
| `obsidian` | Obsidian Bloom | zone | 4-26 | 6.5 | Volcanic glass opens out of the floor in curved shells, stands, and goes to flakes. |
| `tectonic` | Tectonic Slam | zone | 3-20 | 6.4 | Five fissures race out to the boundary at different speeds, dust riding each tip. |
| `boulder` | Rolling Ruin | line | 3-22 |  | A boulder rolls down the line gouging a rut, and breaks apart on arrival. |
| `stonespine` | Stone Spine | line | 2-20 |  | Slabs of floor tear loose and heave over on their hinges like river ice. |
| `sinkhole` | Sinkhole | zone | 3-24 | 5 | The floor cracks, drops away into a funnel and swallows its own lip. |
| `petrify` | Petrifying Gaze | line | 3-17 |  | Grey facets gather out of the air into a stone column, then run out as sand. |

## verdant

| id | name | shape | range | radius | what the player sees |
| --- | --- | --- | --- | --- | --- |
| `mycelium` | Mycelial Web | line | 3-17 |  | A fungal mat runs out under the flagstones and shows only as light coming up through the mortar. |
| `bloomburst` | Bloomburst | zone | 3-21 | 4.6 | Flowers unfurl in a wave across the circle, then throw their petals at once. |
| `sporefall` | Sporefall | zone | 3-19 | 5.4 | A slab of spores pours across the floor and glowing motes rise out of it. |
| `grovecall` | Grovecall | zone | 4-22 | 5 | Six trees rise on a wave around the circle and the sun comes through them. |
| `vinelash` | Verdant Lash | line | 2.5-17 |  | A vine grows down the line, leafing as it goes, then snaps back and sheds. |
| `thornwake` | Thornwake | line | 2.5-20 |  | A barbed bramble tears up along the line and vines thread it into one mass. |

## void

| id | name | shape | range | radius | what the player sees |
| --- | --- | --- | --- | --- | --- |
| `silence` | Silence | zone | 3.5-20 | 4.2 | A sphere of the world stops being rendered. Not black — absent. |
| `unmake` | Unmake | line | 3-21 |  | A lane of matter is heaved out of the floor and then stops existing, cube by growing cube. |
| `soulchain` | Soul Tether | line | 3-20 |  | A chain of ghost-iron links is thrown out, snaps taut, and breaks link by link. |
| `umbralspears` | Umbral Spears | line | 2.5-20 |  | Near-black spears rise out of the shadow, lit only along a violet rim. |
| `nightfall` | Nightfall | zone | 4-22 | 6.5 | A dome of dark closes over the circle from the rim in, and the floor goes out under it. |
| `singularity` | Singularity | zone | 3-22 | 5.2 | A gravity well opens over the circle, bends the floor around it, and then inverts. |
| `voidrift` | Void Rift | line | 3-20 |  | A slit tears open along the line and the stars behind it move at the wrong rate. |

## arcane

| id | name | shape | range | radius | what the player sees |
| --- | --- | --- | --- | --- | --- |
| `beam` | Nova Beam | line | 3-26 |  | A charged column of light is let out along the line, and holds there burning. |
| `astralgate` | Astral Gate | zone | 3-22 | 4.6 | A ring gate tears open in the air and obelisks of astral stone climb out through it. |
| `spellbreak` | Spellbreak | zone | 2.5-20 | 5 | A bell of arcane glass closes over the zone and breaks — and so does anything standing inside it. |
| `runeseal` | Runic Seal | zone | 3-21 | 4.6 | A seal writes itself on the floor, catches from the middle out, and goes off. |
| `glyphstorm` | Glyphstorm | line | 3-26 |  | A blizzard of burning marks storms downrange and settles into a lattice. |
| `prismlance` | Prism Lance | line | 4-22 |  | A white lance breaks on a floating prism and finishes as a fan of colour. |
| `arcanevolley` | Arcane Volley | line | 3-24 |  | Seven bolts weave apart down the line and land on one point together. |
| `starfall` | Starfall | zone | 3-22 | 5 | Cold stars fall out of one point in the sky and open rings across the circle. |
| `chronofracture` | Chronofracture | zone | 3-22 | 5 | Panes of stopped time hang over the circle, hold dead still, and break all at once. |

## blood

| id | name | shape | range | radius | what the player sees |
| --- | --- | --- | --- | --- | --- |
| `bonecage` | Bone Cage | zone | 3-16 | 5 | Ribs of dry bone punch up around the circle and lay over into a dome. |
| `sanguinepact` | Sanguine Pact | zone | 4-20 | 4.6 | A pool draws itself, sends up a mist column, and beads of blood climb around it until the pact seals. |
| `hemolance` | Hemorrhage | line | 2.5-20 |  | Hair-thin lances ripple down the line and leave their mist hanging after them. |
| `plaguebloom` | Plague Bloom | zone | 3-20 | 5 | A boiling cloud settles over the circle and the floor blisters and bursts beneath it. |
| `crimsontide` | Crimson Tide | line | 3-22 |  | A wave of blood surges down the line, curls, breaks and soaks away. |

## aether

| id | name | shape | range | radius | what the player sees |
| --- | --- | --- | --- | --- | --- |
| `featherfall` | Featherfall | zone | 2-17 | 5.2 | Feathers come down over the circle — stalling, sideslipping, catching, and gliding. |
| `mirage` | Mirage | line | 3-26 |  | A double of the caster sprints the line, drawn only in refraction, and is lost as it slows. |
| `skyfracture` | Sky Fracture | line | 3-26 |  | The crack shows on the floor first, then the sky splits, then the pressure arrives. |
| `cyclone` | Cyclone | zone | 3-22 | 5 | A vortex touches down on the circle, grinds the floor, and ropes out from the bottom up. |
| `resonance` | Resonant Chord | line | 3-20 |  | Rings run down the line and reflect, and the interference stands still where it lands. |
| `aurora` | Aurora Veil | zone | 3-22 | 6 | Sheets of banded light rise around the circle, ripple for a long while, and climb away. |
| `slipstream` | Slipstream | line | 2-22 |  | A blade of vacuum opens along the line and the world behind it slides. |

## tide

| id | name | shape | range | radius | what the player sees |
| --- | --- | --- | --- | --- | --- |
| `geyser` | Geyser | zone | 4-21 | 6 | A vent blows a column of water into the air, and the column comes back down as rain. |
| `undertow` | Undertow | zone | 3-19 | 6.5 | A whirlpool opens on the circle and winds everything loose down into it. |
| `torrent` | Torrent | line | 2.5-15 |  | A cutting jet walks down the line and fans its spray out along the surface it hits. |
| `brinelock` | Brinelock | line | 3-19 |  | A lane of brine is thrown up in splash crowns and stopped mid-air as clear ice. |
| `bubblecage` | Abyssal Cage | zone | 3-18 | 4.2 | A cage of soap film closes on the circle, drains, and bursts one bubble at a time. |
| `tiderush` | Tiderush | line | 3-20 |  | A wave runs down the line and throws its own refracted light on the floor ahead of it. |

## forge

| id | name | shape | range | radius | what the player sees |
| --- | --- | --- | --- | --- | --- |
| `pistondrive` | Piston Drive | line | 3-22 |  | A battery of hydraulic rams bolts itself into the lane and slams down the line on a cam. |
| `shrapnel` | Shrapnel Bloom | zone | 3.5-22 | 5 | A canister opens over the circle and throws machined steel that bounces off the floor. |
| `sawline` | Sawline | line | 3-20 |  | A machined blade buries its rim in the floor and runs the line, throwing sparks off the contact tangent. |
| `gearlock` | Gearlock | zone | 3-22 | 5.2 | A train of involute gears winds up out of the floor, meshes, runs, and seizes. |
| `quench` | Quench | zone | 3-20 | 4.2 | White-hot stock is plunged; the vapour blanket collapses and the steam is enormous. |
| `anvilfall` | Anvilfall | zone | 3-20 | 3.4 | A machined anvil falls out of nowhere, dishes the floor under itself, and stays there. |

## lumen

| id | name | shape | range | radius | what the player sees |
| --- | --- | --- | --- | --- | --- |
| `refractcascade` | Refraction Cascade | line | 6-26 |  | The shot reaches the far end by bouncing off panes that reflect the real room. |
| `photonlattice` | Photon Lattice | zone | 3.5-22 | 5 | A grid of thin beams hangs over the circle; the crossings are bright because two beams add there. |
| `solarlens` | Solar Lens | zone | 3-20 | 5.2 | A burning glass hangs over the circle and walks its focus across the floor. |
| `godspear` | Godspear | line | 4-24 |  | A colonnade of lit air walks down the line, and the room’s own dust burns as it drifts through. |
| `dawnbreak` | Dawnbreak | zone | 3-20 | 6.5 | Takes hold of the sun and swings it overhead; every shadow on the stage sweeps with it. |
| `eclipse` | Eclipse | zone | 3-21 | 5.6 | The light goes wrong first — colour drains, the key cools — and only then does the black disc open. |

## ink

| id | name | shape | range | radius | what the player sees |
| --- | --- | --- | --- | --- | --- |
| `splatterbrand` | Splatterbrand | line | 3-22 |  | A loaded brush is flung down the line: a directional mass, a crown of spikes, and droplets thrown past it. |
| `sealscript` | Seal Script | zone | 3-17 | 3.4 | A column of characters is written top-to-bottom in the air over a wash of ink. |
| `scrollward` | Scrollward | zone | 4-19 | 4.6 | A ring of scrolls stands up and pays itself out into a wall of writing. |
| `origami` | Paper Storm | line | 3-21 |  | A flight of folded cranes runs the line and comes apart into flat sheets of writing. |
| `inkbloom` | Ink Bloom | zone | 3-20 | 5.2 | A bead of ink opens on the water in branching fingers, wet at the edge and drying behind it. |
| `sumistroke` | Sumi Stroke | line | 4-22 |  | One enormous brushstroke down the line, which runs out of ink before the end. |

## chrono

| id | name | shape | range | radius | what the player sees |
| --- | --- | --- | --- | --- | --- |
| `entropy` | Entropy Wave | zone | 3-20 | 5.5 | A wave of decay crosses the floor — rust, dust, moss and pitting — and then takes it all back. |
| `rewind` | Rewind | line | 2-22 |  | A gouge tears down the line, stops, and then unhappens — debris, dust and all. |
| `afterimage` | Afterimage | line | 2.5-22 |  | The cast leaves frozen copies of itself down the line, and every one of them is still live. |
| `hourglass` | Hourglass | zone | 3-18 | 3.6 | Sand drains into a heap, the zone goes weightless, and then it all falls up. |
| `stasisfield` | Stasis Field | zone | 2-20 | 5 | A sphere of stopped time shuts over the circle and everything caught inside it holds. |
| `echostep` | Echo Step | line | 2.5-20 |  | Three copies of the caster run the line, each replaying what you just did, later and fainter. |

## hive

| id | name | shape | range | radius | what the player sees |
| --- | --- | --- | --- | --- | --- |
| `broodburst` | Broodburst | zone | 3-18 | 4.8 | A clutch of eggs swells, thins, splits, and lets the floor fill with crawlers. |
| `waspfunnel` | Wasp Funnel | zone | 3-19 | 4.2 | A nest opens on the circle and a funnel of wasps stands out of it, surging as it climbs. |
| `carapace` | Carapace | zone | 3-20 | 3.6 | Chitin plates fly in and lock into a dome that closes with no gaps. |
| `locusttide` | Locust Tide | line | 3-21 |  | A colony thrown down the line closes into a fist, opens into a wall and lands as a spear. |
| `hivecolumn` | Hive Column | zone | 3-19 | 4.4 | Comb cells bud outward from a seed, refusing each other, into a tower. |
| `webline` | Web Line | line | 3-22 |  | A drag-line bites and an orb web spins across the lane, film and all. |
