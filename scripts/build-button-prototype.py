"""Build prototypes/game-button.html from the BUTTON tokens.

    python scripts/build-button-prototype.py

Generated rather than hand-written so the prototype cannot drift from the
component: every colour, gradient and shadow below is read out of
theme/tokens.ts at build time.
"""
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parent.parent
src = (ROOT / "src/theme/tokens.ts").read_text(encoding="utf8")
blk = src[src.index("export const BUTTON = {"):]
blk = blk[: blk.index("\n} as const;")]


def val(path):
    """`primary.bg` -> the literal, resolving token identifiers."""
    keys = path.split(".")
    scope = blk
    key = keys[-1]
    if len(keys) == 2:
        scope = re.search(rf"\n  {keys[0]}: \{{(.*?)\n  \}},", scope, re.S).group(1)
    # To end of LINE: gradients and shadows contain commas. Strip any trailing
    # `// measured contrast` note before the comma.
    raw = re.search(rf"^\s*{key}:\s*(.+)$", scope, re.M).group(1)
    raw = re.sub(r"\s*//.*$", "", raw).strip().rstrip(",")
    if raw.startswith('"'):
        return "".join(re.findall(r'"([^"]*)"', raw))
    return re.search(rf'export const {raw} = "([^"]+)"', src).group(1)


V = {k: val(k) for k in (
    "primary.bg", "primary.bgHover", "primary.bgActive", "primary.border",
    "primary.borderHover", "primary.text",
    "secondary.bg", "secondary.bgHover", "secondary.bgActive", "secondary.border",
    "secondary.borderHover", "secondary.text",
    "disabled.bg", "disabled.border", "disabled.text", "dangerText",
    "sheen", "sheenHover", "sheenActive",
    "shadowRest", "shadowHover", "shadowActive",
)}

STATES = [("", "default"), ("is-hover", "hover"), ("is-active", "pressed"), ("is-disabled", "disabled")]

# Raster slice geometry, from scripts/slice-button-states.py.
SLICE_H, SLICE_CAP, SLICE_MID, SLICE_FADE = 79, 31, 248, 48
ART = "../src/assets/images/buttons/button"
PLAY_ICON = "../src/assets/images/small-icons/play-small.webp"


def raster_css():
    """Slice URLs per variant and state, set on the .art element.

    Set on .art rather than on the button, because .art::before and .art::after
    inherit from it and each needs a different one of the four.

    HOVER IS ABSENT ON PURPOSE. The painted hover art reads as a different
    button rather than this one lit, so hover brightens the DEFAULT slices with
    a CSS filter instead. The hover row is no longer cut at all — see the slicer.
    """
    out = []
    for variant in ("primary", "secondary"):
        v = f".rb.{variant}"
        for st in ("default", "pressed", "disabled"):
            sel = {"default": f"{v} .art",
                   "pressed": f"{v}:active:not(:disabled) .art, {v}.is-active .art",
                   "disabled": f"{v}:disabled .art, {v}.is-disabled .art"}[st]
            out.append(
                f"{sel}{{--l:url('{ART}-{variant}-{st}-left.webp');"
                f"--r:url('{ART}-{variant}-{st}-right.webp');"
                f"--ml:url('{ART}-{variant}-{st}-mid-left.webp');"
                f"--mr:url('{ART}-{variant}-{st}-mid-right.webp')}}")
    return "\n".join(out)


def rb(label, scale, icon=False, disabled=False, cls="", variant="primary", style=""):
    ic = f'<img src="{PLAY_ICON}" alt="">' if icon else ""
    # .art is a real element, not a pseudo, because the art needs THREE stacked
    # layers and an element brings its own ::before and ::after. It is also the
    # single thing hover filters, so the label never gets brightened with it.
    return (f'<button class="rb {variant} {cls}" style="--s:{scale};{style}" '
            f'{"disabled" if disabled else ""}>'
            f'<i class="art" aria-hidden="true"></i>{ic}<span>{label}</span></button>')


def row(cls, label, head):
    cells = "".join(
        f'<td><button class="gb {cls} {st}" {"disabled" if st == "is-disabled" else ""}>{label}</button></td>'
        for st, _ in STATES)
    return f"<tr><th>{head}</th>{cells}</tr>"


HTML = f"""<!doctype html>
<meta charset="utf-8"><title>GameButton</title>
<link href="https://fonts.googleapis.com/css2?family=Cinzel:wght@600;700&family=EB+Garamond:wght@400;500&display=swap" rel="stylesheet">
<style>
:root{{--ink:#f2e9d8;--ink2:#c3b39a;--brass:#e0bf6a;--gold:#c9a227;--page:#151210;--panel:#211c17;
      --btn-w:200px}}
*{{box-sizing:border-box}}
body{{margin:0;padding:24px;background:var(--page);font:15px 'EB Garamond',Georgia,serif;color:var(--ink)}}
h1{{font:700 20px Cinzel,serif;letter-spacing:.06em;color:var(--brass);margin:0 0 4px}}
.sub{{color:var(--ink2);margin:0 0 18px;max-width:94ch}}
table{{border-collapse:separate;border-spacing:14px 12px}}
th{{font:600 10px Cinzel,serif;letter-spacing:.12em;text-transform:uppercase;color:#6d6252;text-align:right;padding-right:6px;white-space:nowrap}}
thead th{{text-align:center;padding:0 0 2px}}

/* Mirrors GameButton.tsx. `.is-*` force a state so a screenshot can show all
   four; the buttons are real, so hovering and pressing still work.

   Every selector here is scoped to `.gb`. The raster buttons below share the
   `primary`/`secondary` class names, and an unscoped `.primary:hover` reached
   them too — painting a background colour into their chamfered corners and
   adding a 1px translate that looked like the button jumping. */
.gb{{font-family:Cinzel,serif;text-transform:uppercase;letter-spacing:.1em;font-weight:700;
  font-size:13px;line-height:20px;padding:9px 20px;border-radius:3px;cursor:pointer;
  background-image:{V['sheen']};box-shadow:{V['shadowRest']};
  transition:background-color .15s ease,background-image .15s ease,border-color .15s ease,
             box-shadow .15s ease,transform .1s ease}}
.gb.primary{{color:{V['primary.text']};background-color:{V['primary.bg']};border:2px solid {V['primary.border']}}}
.gb.secondary{{color:{V['secondary.text']};background-color:{V['secondary.bg']};border:2px solid {V['secondary.border']}}}
.gb.danger{{color:{V['dangerText']}}}

.gb.primary:hover,.gb.primary.is-hover{{background-color:{V['primary.bgHover']};background-image:{V['sheenHover']};
  border-color:{V['primary.borderHover']};box-shadow:{V['shadowHover']};transform:translateY(-1px)}}
.gb.secondary:hover,.gb.secondary.is-hover{{background-color:{V['secondary.bgHover']};background-image:{V['sheenHover']};
  border-color:{V['secondary.borderHover']};box-shadow:{V['shadowHover']};transform:translateY(-1px)}}
.gb.primary:active,.gb.primary.is-active{{background-color:{V['primary.bgActive']};background-image:{V['sheenActive']};
  box-shadow:{V['shadowActive']};transform:translateY(0)}}
.gb.secondary:active,.gb.secondary.is-active{{background-color:{V['secondary.bgActive']};background-image:{V['sheenActive']};
  box-shadow:{V['shadowActive']};transform:translateY(0)}}
.gb:disabled,.gb.is-disabled{{color:{V['disabled.text']};background-color:{V['disabled.bg']};background-image:none;
  border-color:{V['disabled.border']};box-shadow:none;transform:none;cursor:default}}

.live{{padding:16px 18px;background:var(--panel);border:1px solid #383026;border-radius:5px;
  display:flex;gap:14px;align-items:center;flex-wrap:wrap;margin-top:10px}}
.cap{{font:600 10px Cinzel,serif;letter-spacing:.12em;text-transform:uppercase;color:#6d6252}}
.bar{{display:flex;gap:18px;align-items:center;flex-wrap:wrap;padding:12px 16px;
  background:#231e19;border:1px solid #383026;border-radius:5px}}
.bar label{{font-size:13px;color:var(--ink2);display:flex;gap:8px;align-items:center}}
.bar input[type=range]{{width:200px;accent-color:var(--gold)}}
.val{{font:600 13px 'Roboto Mono',monospace;color:var(--brass);min-width:52px}}
/* --- raster buttons: two caps and two long halves that meet in the middle ---
   The art is {SLICE_H}px tall and all of it is button — no transparent margin.
   All four slices are cut from the same source tile, so their cross-sections
   match by construction.

   NOTHING THAT TOUCHES A CAP IS EVER STRETCHED. One centre slice stretched to
   fill was the original design and it is what made the seam: at a typical
   button that is a 2.4x stretch, which spreads the grain to about half its
   per-column variation, and the caps never stretch. A full-texture cap met a
   smoothed centre and the eye read the point where the grain stopped as an
   edge, even though the levels matched to within a level of 255. Tiling instead
   fixed the grain but filled the caps' transparent corners, because repeat-x
   fills the whole element.

   So each cap gets its own {SLICE_MID}px half at 1:1 — mid-left keyed to the
   left cap, mid-right keyed to the right — and they crossfade where they meet.
   Under both sits mid-left STRETCHED across the full span, which does nothing
   on a normal button and guarantees coverage on one too wide for two natural
   halves to reach across. Measured on the proof sheet at 140/230/340/520px:
   both cap joins 1.5-1.7x the field's own column-to-column variation and
   nothing anywhere in the field above 1.8x, against 3.9x for the stretched
   centre this replaces.

   round() on the height, the cap and the half is what keeps the joins crisp. At
   a fractional scale the cap would be e.g. 17.05px and the height 43.45px, so
   the cap image and the half resample onto different subpixel phases and the
   join shows as a visible edge. Snapping to whole pixels puts them on one grid. */
.rb{{
  --h:round(nearest, calc({SLICE_H}px * var(--s)), 1px);
  --cap:round(nearest, calc({SLICE_CAP}px * var(--s)), 1px);
  --nat:round(nearest, calc({SLICE_MID}px * var(--s)), 1px);
  --fade:round(nearest, calc({SLICE_FADE}px * var(--s)), 1px);
  position:relative;border:0;background:none;padding:0 calc(30px * var(--s));cursor:pointer;
  /* `isolation` matters: without it the z-index:-1 art below escapes to the
     root stacking context and paints UNDER the panel's background, i.e. the
     button art disappears entirely. Isolating keeps it behind the label only. */
  isolation:isolate;
  height:var(--h);
  min-width:calc(120px * var(--s));
  display:inline-flex;align-items:center;justify-content:center;gap:.55em;
  font-family:Cinzel,serif;text-transform:uppercase;letter-spacing:.09em;
  font-weight:400;                  /* not bold */
  font-size:calc(26px * var(--s));
  text-shadow:
    0 1px rgba(255,255,255,.25),
    0 -1px rgba(0,0,0,.35);
}}
.rb.primary{{color:#000}}           /* black on the gilt */
.rb.secondary{{color:#f2e9d8}}      /* parchment on the slate */

/* The art lives on its own element so hover can filter the BACKGROUND without
   also filtering the label. .art carries the two caps plus the stretched
   filler; its ::before and ::after carry the two natural halves. The halves
   overlap each cap by 1px: at fractional scales the layers can round apart and
   show the page through the join as a thin dark line. */
.art{{
  position:absolute;inset:0;z-index:-1;pointer-events:none;
  transition:filter .15s ease;
  background:
    var(--l) left center / var(--cap) 100% no-repeat,
    var(--r) right center / var(--cap) 100% no-repeat,
    var(--ml) calc(var(--cap) - 1px) center /
      calc(100% - 2 * var(--cap) + 2px) 100% no-repeat;
}}
/* Both halves are INSET to the span between the caps, and that inset is what
   keeps the chamfered corners transparent. A half at natural size overhangs a
   narrow button; clipping it here throws the overhang away instead of letting
   it bury a cap's ornament or fill in its corners. */
.art::before, .art::after{{
  content:"";position:absolute;top:0;bottom:0;
  left:calc(var(--cap) - 1px);right:calc(var(--cap) - 1px);
  background-repeat:no-repeat;background-size:var(--nat) 100%;
}}
/* mid-left keyed to the left cap, fading out at its own right edge — or at the
   span's, whichever comes first, so a narrow button fades at the edge rather
   than off the end of the box. */
.art::before{{
  --y:min(100%, var(--nat));
  background-image:var(--ml);background-position:left center;
  -webkit-mask-image:linear-gradient(to right,#000 calc(var(--y) - var(--fade)),transparent var(--y));
          mask-image:linear-gradient(to right,#000 calc(var(--y) - var(--fade)),transparent var(--y));
}}
/* mid-right keyed to the right cap, fading in at its own left edge — but never
   left of the midpoint, or on a narrow button it would reach across and take
   over the LEFT cap's join, which is the one thing this must not do. */
.art::after{{
  --x:max(50%, calc(100% - var(--nat)));
  background-image:var(--mr);background-position:right center;
  -webkit-mask-image:linear-gradient(to right,transparent var(--x),#000 calc(var(--x) + var(--fade)));
          mask-image:linear-gradient(to right,transparent var(--x),#000 calc(var(--x) + var(--fade)));
}}
/* Hover: the same art, lit. The painted hover slices read as a different
   button rather than this one highlighted. */
.rb:hover:not(:disabled) .art, .rb.is-hover .art{{
  filter:brightness(1.14) saturate(1.06);
}}
.rb img{{height:calc(30px * var(--s));width:auto;display:block}}
/* Explicit width, for the slider row. min-width has to go or it fights it. */
.rb.sized{{width:var(--btn-w, 200px);min-width:0}}
/* Disabled: one colour for both variants, with a dark-only shadow. The light
   top edge of the normal shadow reads as "raised" and fights the dead state.
   Measured, #b18943 is 2.88:1 on the gilt field and 4.41:1 on the slate — under
   AA, which WCAG exempts for inactive controls, and the shadow is doing real
   legibility work here rather than decoration. */
.rb:disabled{{
  cursor:default;
  color:#b18943;
  text-shadow:0 1px 2px rgba(0,0,0,.7), 0 0 3px rgba(0,0,0,.5);
}}
{raster_css()}

.note{{margin-top:24px;padding:12px 16px;border-left:3px solid var(--gold);background:rgba(201,162,39,.07);
  color:var(--ink2);font-size:13.5px;line-height:1.6;max-width:100ch}}
.note b{{color:var(--ink)}} .note code{{color:var(--brass);font-size:12.5px}}
</style>

<h1>GameButton</h1>
<p class="sub">Two variants, four states, plus the destructive treatment. The three left-hand
columns have their state <em>forced</em> so a screenshot can show them; every button is real, so
hovering and pressing still works.</p>

<table>
  <thead><tr><th></th>{''.join(f'<th>{n}</th>' for _, n in STATES)}</tr></thead>
  <tbody>
    {row('primary', 'Play now', 'primary')}
    {row('secondary', 'Cancel', 'secondary')}
    {row('secondary danger', 'Resign', 'secondary + danger')}
  </tbody>
</table>

<h2 style="font:700 15px Cinzel,serif;letter-spacing:.06em;color:var(--brass);margin:26px 0 6px">
  Raster states</h2>
<p class="sub" style="margin-bottom:12px">The sliced artwork, wired up: two {SLICE_CAP}px caps and two
{SLICE_MID}px halves that meet in the middle, each half keyed to its own cap at 1:1 and crossfaded
where they overlap, so nothing touching a cap is ever stretched. All four states, then sizes, then
an icon.</p>

<div class="live" style="gap:18px">
  <span class="cap">primary</span>
  {rb('Play match', 0.55)}
  {rb('Play match', 0.55, cls='is-hover')}
  {rb('Play match', 0.55, cls='is-active')}
  {rb('Play match', 0.55, disabled=True)}
</div>

<div class="live" style="gap:18px">
  <span class="cap">secondary</span>
  {rb('Cancel', 0.55, variant='secondary')}
  {rb('Cancel', 0.55, cls='is-hover', variant='secondary')}
  {rb('Cancel', 0.55, cls='is-active', variant='secondary')}
  {rb('Cancel', 0.55, disabled=True, variant='secondary')}
</div>

<div class="live" style="gap:18px">
  <span class="cap">sizes</span>
  {rb('Small', 0.42)}
  {rb('Medium', 0.55)}
  {rb('Large', 0.72)}
  {rb('Extra large', 0.95)}
</div>

<div class="bar" style="margin:14px 0 0">
  <label>Button width <input type="range" min="90" max="520" value="200"
    oninput="document.documentElement.style.setProperty('--btn-w',this.value+'px');
             document.getElementById('bw').textContent=this.value+'px'">
    <span class="val" id="bw">200px</span></label>
  <span class="cap">drives the row below</span>
</div>

<div class="live" style="gap:18px">
  <span class="cap">width</span>
  {rb('Play', 0.55, cls='sized')}
  {rb('Play match', 0.55, cls='sized', variant='secondary')}
  {rb('Play', 0.55, icon=True, cls='sized')}
</div>

<div class="live" style="gap:18px">
  <span class="cap">icon &amp; natural width</span>
  {rb('Play', 0.55, icon=True)}
  {rb('Play match', 0.55, icon=True)}
  {rb('Find me an opponent', 0.55, icon=True)}
</div>

<div class="live">
  <span class="cap">live &mdash; hover and hold</span>
  <button class="gb primary">Log in</button>
  <button class="gb secondary">Offer draw</button>
  <button class="gb secondary danger">Resign</button>
  <button class="gb primary" disabled>Signing in&hellip;</button>
</div>

<div class="note">
  <b>Danger tints the label, not the fill.</b> A destructive action is marked rather than shouted,
  and the button still reads as part of the set.
  <br><br>
  <b>It is secondary-only, and that is a measurement not a preference.</b> No red clears AA on the
  gilt primary fill &mdash; <code>{V['dangerText']}</code> manages 2.05:1 there. On secondary it is
  5.48 / 4.64 / 6.59 across rest, hover and pressed. <code>COLOR_ERROR</code> itself was rejected:
  4.49 at rest but <b>3.80 on hover</b>, so this is a lightened tint of it.
  <br><br>
  <b>Press should look pressed.</b> The pressed state inverts the bevel &mdash; the sheen flips so
  the dark edge sits at the top &mdash; and swaps the drop shadow for an inset one. Darkening the
  fill alone reads as a second hover.
  <br><br>
  <b>Only <code>variant</code> sets colour.</b> The component this replaces declared a
  <code>type</code> prop that never reached its styling, so all 32 call sites passed their own hex.
  There is no colour prop here by design.
</div>
"""

out = ROOT / "prototypes" / "game-button.html"
out.write_text(HTML, encoding="utf8")
print(f"wrote {out.relative_to(ROOT)}")
