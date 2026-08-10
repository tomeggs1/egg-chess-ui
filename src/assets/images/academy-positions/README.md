# Academy theme position diagrams

Board diagrams shown in a theme card's tooltip — the opening's position, or a motif
caught in the act.

## Adding one

Drop the source `<theme-key>.png` here, run the cutout below, and the resulting
`.webp` appears in the tooltip. **No code change is needed**:
`src/data/academyThemeCopy.ts` resolves these by filename via `import.meta.glob`, so
Vite picks up, hashes and emits each one like any other asset import.

```
sicilian-defense.webp
rook-endgame.webp
zwischenzug.webp        <-- WRONG: the key is `intermezzo`
```

Only `.webp` is picked up. The `.png` stays here as the lossless source and is
deliberately **not** matched: it would otherwise ship alongside the cutout at ~20x the
size, and a diagram whose cutout step was skipped would reach the app with its white
background intact. A missing diagram is the safer failure.

The keys are `academy_theme.theme_key`, seeded in
`egg-chess-service/src/main/resources/db/migration/V33__add_puzzle_academy.sql`.
A filename that matches no key is never looked up, so a mistake here fails quietly
rather than loudly — check the key if a diagram does not appear.

Themes with no file simply show no diagram, which is the normal case. There is no
requirement to have all 55.

## Format

The tooltip renders these **200px wide** with the height following the art, so they do
not need to be square — the first one is 615×533. Source at ~800px wide; the cutout
downscales to 400, which is exactly 2× the render size.

The background must be **transparent**, and that is what the cutout does:

```
python scripts/cutout-position.py rook-endgame --preview
python scripts/cutout-position.py "*"                 # the whole folder
```

`--preview` writes `_position_proof.png` at the repo root, compositing every cutout
over near-black and over a checkerboard. **Look at it.** The failure mode here is a
white rim traced around the frame, caused by edge pixels that are part field and part
art; it is invisible against the white the source was authored on and obvious on the
tooltip's dark paper. The proof sheet is the only place you will catch it.

`webp-art.py` is the wrong tool for these — it re-encodes without touching alpha, so it
would ship the white field.
