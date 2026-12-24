# The library

Every model the person generates, refines or imports on Zetta 3D is an asset with a number.
Pictures live in a separate image library (`images.md`). Listing, downloading and importing are
free: check the library before making something new.

## Finding

```bash
z3d zetta asset list
z3d zetta asset list --limit 10 --page 2
z3d zetta asset list --status success --search chair
z3d zetta asset list --kind autoRigging
```

The kinds are `img23d`, `txt23d`, `multiView23d`, `retopology`, `segmentation`,
`smartSegmentation`, `uvUnwrap`, `retexture`, `autoRigging`, `convertFormat` and `upload`. Each
item has its id, status, kind, engine, title, tags, prompt, error, files (key, format, size) and
thumbnail.

## Status, waiting, downloading

```bash
z3d zetta asset get 1234
z3d zetta asset wait 1234 --timeout 90s
z3d zetta asset download 1234 --format glb --out downloads
z3d zetta asset download 1234 --primary --out downloads
```

- Statuses: `pending`, `queued`, `processing`, `saving`, then `success`, `failed` or
  `cancelled`. Failed jobs are refunded; `asset get` says why it failed.
- `asset wait`: exit 0 success, 9 failed or cancelled, 10 still running (wait again).
- `--primary` downloads just the best model file (GLB, then FBX, glTF, OBJ).
- For the game, `z3d zetta import <id>` is better than a download: it sizes and grounds the
  model and records where it came from (SKILL.md).

## Organising and sharing

```bash
z3d zetta asset tag 1234 --add prop --add hero
z3d zetta asset auto-tag 1234
z3d zetta asset share 1234
```

`auto-tag` suggests a category and tags with AI (paid plans; uses AI tokens). `share` makes the
asset public and prints its link.

## Deleting

```bash
z3d zetta asset delete 1240 --yes
```

Deleting removes the asset and its files. A job that's already running isn't refunded when it's
deleted. Ask the person before deleting anything of theirs.

## Putting your own models in the library

```bash
z3d zetta asset import ./chair.glb --title "Lounge chair"
z3d zetta asset import ./chair.obj ./chair.mtl ./wood.png
```

Free; up to 512 MB; GLB, glTF, FBX, OBJ, STL, PLY, DAE, 3DS, 3MF, USD(Z) and more, or a zip of a
model and its files. Then any finishing tool works on it: retopologise or rig a model the person
made by hand.

## Saving back

`z3d zetta asset replace <id> <file.glb> --yes` saves a model file over an asset's stored GLB or
FBX (as the website's Save does). It can't be undone; ask first.

## Exporting

`z3d zetta asset export <source> --format obj` (`obj` or `stl`) converts on this computer, for free.
FBX and the other formats go through `z3d zetta refine convert <source> --to FBX` (paid, `refining.md`).
