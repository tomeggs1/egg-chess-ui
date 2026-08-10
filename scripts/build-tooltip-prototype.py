"""Generate prototypes/game-tooltip.html — the ornamental tooltip.

    python scripts/build-tooltip-prototype.py

Static and self-contained: open with file://, no dev server.

The frame is a CSS `border-image`, so one asset stretches to any content size.
The tail is a separate element pinned to the bottom centre, because it is a V
notched into the bottom rail and border-image cannot express a non-uniform edge.

THE PAGE EXISTS TO SHOW A MISMATCH AS MUCH AS A DESIGN. The mockup carries a
crest, a title, a gem divider and two lines of body copy. Not one of the app's
seven tooltips has any of that — they are single words ("Messages",
"Notifications") or short phrases ("Currently online", "Hide filters"). So the
page renders the design as drawn, and then the same frame around what the app
actually says today, which is the comparison worth having before committing.
"""

import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "prototypes" / "game-tooltip.html"

ART = "../src/assets/images"
SLICE = 105          # corner size in the source art
BORDER = 22          # rendered rail width
# The tail art is 56% body colour above the V. Rendered at 44px that strip is
# ~24px, just over the rail, so it masks the straight rail behind the notch;
# the remaining ~20px is the V hanging below.
TAIL_W, TAIL_H = 56, 44
BODY = "#152441"     # the mockup's navy, sampled
GOLD = "#e8c15a"
PARCHMENT = "#f2e4c4"

# The app's real tooltips, verbatim, with where they come from.
REAL = [
    ("NavBar (collapsed rail)", "Play Chess"),
    ("NavBar (collapsed rail)", "Rankings"),
    ("MessagesButton", "Messages"),
    ("NotificationsBell", "Notifications"),
    ("GameHistoryPage", "Hide filters"),
    ("FriendsList", "Last online 3 hours ago"),
    ("DifficultyLevel", "Grandmaster"),
]

HTML = f"""<!doctype html>
<meta charset="utf-8"><title>GameTooltip</title>
<link href="https://fonts.googleapis.com/css2?family=Cinzel:wght@400;600;700&family=EB+Garamond:wght@400;500;600&display=swap" rel="stylesheet">
<style>
:root{{--ink:#f2e9d8;--ink2:#c3b39a;--brass:#e0bf6a;--page:#16130f}}
*{{box-sizing:border-box}}
body{{margin:0;padding:26px;background:var(--page);font:15px 'EB Garamond',Georgia,serif;color:var(--ink)}}
h1{{font:700 20px Cinzel,serif;letter-spacing:.06em;color:var(--brass);margin:0 0 4px}}
h2{{font:600 13px Cinzel,serif;letter-spacing:.1em;text-transform:uppercase;color:#6d6252;margin:34px 0 18px}}
.sub{{color:var(--ink2);margin:0 0 8px;max-width:98ch}}
.row{{display:flex;gap:40px;flex-wrap:wrap;align-items:flex-start}}
.cell{{margin-bottom:34px}}
.name{{font:12px 'Roboto Mono',monospace;color:#9a8b74;margin-bottom:30px}}

/* --- the tooltip -------------------------------------------------------------
   border-image paints the four corners and the four rails from one asset and
   stretches the rails to fit, so the frame follows the content at any size.
   The centre is NOT painted from the art — it was deleted to save 770 KB — so
   the body colour is a plain background underneath. */
.tip{{
  position:relative;display:inline-block;max-width:340px;
  background:{BODY};
  border:{BORDER}px solid transparent;
  border-image:url('{ART}/tooltip-frame.webp') {SLICE} stretch;
  padding:2px 14px 10px;
  filter:drop-shadow(0 6px 16px rgba(0,0,0,.55));
}}
/* The V hangs off the bottom rail. It carries a strip of body colour above the
   notch, which is what masks the straight rail running behind it. */
.tip::after{{
  content:"";position:absolute;left:50%;transform:translateX(-50%);
  /* `bottom` resolves against the PADDING box, which sits inside the 22px
     border — so -TAIL_H puts the tail's top exactly on the rail's top edge and
     its point below the frame. Anything less and the V lands over the text. */
  bottom:-{TAIL_H}px;
  width:{TAIL_W}px;height:{TAIL_H}px;
  background:url('{ART}/tooltip-tail.webp') center/100% 100% no-repeat;
}}
.tip .hd{{display:flex;align-items:center;gap:12px;justify-content:center}}
.tip .crest{{width:44px;height:44px;object-fit:contain;flex:0 0 auto}}
.tip .title{{font:700 21px Cinzel,serif;letter-spacing:.04em;color:{GOLD};
  text-shadow:0 2px 3px rgba(0,0,0,.6)}}
/* Gem divider: two hairlines meeting a rotated square. */
.tip .rule{{display:flex;align-items:center;gap:7px;margin:7px 4px 9px}}
.tip .rule i{{flex:1;height:1px;background:linear-gradient(90deg,transparent,{GOLD},transparent)}}
.tip .rule b{{width:9px;height:9px;transform:rotate(45deg);background:#c0392b;
  box-shadow:0 0 0 1.5px {GOLD}}}
.tip .body{{font:400 16px 'EB Garamond',serif;color:{PARCHMENT};text-align:center;line-height:1.32}}
/* A one-word tooltip has no title and no rule — just the word. */
.tip.bare .body{{font-size:15px;padding:2px 0}}

.note{{margin-top:30px;padding:12px 16px;border-left:3px solid #c9a227;background:rgba(201,162,39,.07);
  color:var(--ink2);font-size:13.5px;line-height:1.6;max-width:100ch}}
.note b{{color:var(--ink)}} .note code{{color:var(--brass);font-size:12.5px}}
</style>

<h1>GameTooltip</h1>
<p class="sub">The frame is one <code>border-image</code>; the tail is pinned to the bottom centre.
Both cut from the mockup by <code>scripts/cutout-tooltip.py</code>.</p>

<h2>The design, as drawn</h2>
<div class="row">
  <div class="cell">
    <div class="tip">
      <div class="hd">
        <img class="crest" src="{ART}/resign-large.webp" alt="">
        <span class="title">Resign</span>
      </div>
      <div class="rule"><i></i><b></b><i></i></div>
      <div class="body">Concede the current match to your opponent.</div>
    </div>
  </div>
  <div class="cell">
    <div class="tip">
      <div class="hd">
        <img class="crest" src="{ART}/small-icons/puzzle-small.webp" alt="">
        <span class="title">Daily Puzzle</span>
      </div>
      <div class="rule"><i></i><b></b><i></i></div>
      <div class="body">One new puzzle every day. Solve it to keep your streak.</div>
    </div>
  </div>
</div>

<h2>The same frame around what the app actually says</h2>
<div class="row" id="real"></div>

<div class="note">
  <p><b>The design implies content the app does not have.</b> It carries a crest, a title, a gem rule and a
  sentence of body copy. All seven live tooltips are a single word or a short phrase — "Messages",
  "Notifications", "Hide filters", "Currently online". The second row above is the frame around those, and
  the ornament outweighs the content by some margin.</p>
  <p><b>Four of the seven point the wrong way.</b> The nav-rail tooltips use <code>placement="right"</code>,
  and this tail only points down. A right-pointing tail needs its own art, or those four need to move to
  <code>placement="bottom"</code>.</p>
  <p><b>Where it would earn its keep:</b> somewhere with a name AND an explanation — a Resign button, a
  puzzle difficulty band, a rating pool. That is a richer hover than the app offers today, so adopting this
  is a content decision as much as a visual one.</p>
  <p><b>74.6 KB</b> for the frame, down from 846 KB: border-image never draws the centre, so the navy field
  was deleted and the body colour comes from CSS.</p>
</div>

<script>
const REAL = {REAL!r};
const host = document.getElementById("real");
for (const [where, text] of REAL) {{
  const cell = document.createElement("div");
  cell.className = "cell";
  cell.innerHTML = `<div class="name">${{where}}</div>` +
    `<div class="tip bare"><div class="body">${{text}}</div></div>`;
  host.appendChild(cell);
}}
</script>
"""


def main():
    import json
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(HTML.replace(f"{REAL!r}", json.dumps([list(r) for r in REAL])), encoding="utf8")
    print(f"wrote {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
