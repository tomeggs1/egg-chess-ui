"""Generate prototypes/game-toggle.html — the segmented selector, all four sites.

    python scripts/build-toggle-prototype.py

Static and self-contained: open it with file://, no dev server. That is the
convention the other prototypes follow.

MIRRORS src/components/GameToggle.tsx RATHER THAN IMPORTING IT. The component is
React and reads its geometry from BUTTON_FRAME; a static page cannot, so the
numbers below are copied. They can drift — if the toggle stops matching the app,
this file is the first suspect. The values it needs are few and they are all
here at the top.

The icons are stand-ins. StartGameDialog's toggle uses the gradient SVG glyphs
from src/icons, which cannot be reproduced without the React layer, so the
small-icon crests take their place at the same box size. Spacing is faithful;
the artwork is not.
"""

import json
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "prototypes" / "game-toggle.html"

# --- copied from theme/tokens.ts (BUTTON_FRAME + TOGGLE) ---------------------
SOURCE = 79
CAP, MID, PAD, ICON, FONT_SIZE = 31, 248, 30, 30, 30
HEIGHTS = {"small": 34, "medium": 42}
CAPS_RATIO = 0.8
WEIGHT = {"primary": 600, "secondary": 400}
LABEL = {"primary": "#000000", "secondary": "#f2e9d8"}
TEXT_SHADOW = "0 1px rgba(255,255,255,.25), 0 -1px rgba(0,0,0,.35)"
SEAM = ("linear-gradient(to right, rgba(0,0,0,.6) 0 1px,"
        " rgba(255,235,190,.16) 1px 2px, transparent 2px)")
HOVER = "brightness(1.14) saturate(1.06)"

ART = "../src/assets/images/buttons/button"
ICONS = "../src/assets/images/small-icons"


def metrics(size):
    s = HEIGHTS[size] / SOURCE
    r = lambda n: round(n * s)
    return {"h": HEIGHTS[size], "cap": r(CAP), "pad": r(PAD), "icon": r(ICON), "font": r(FONT_SIZE)}


def row(name, size, options, value, disabled=False):
    return {"name": name, "size": size, "disabled": disabled, "value": value,
            "options": [{"value": v, "label": l, "icon": i} for v, l, i in options]}


SPEED = [("LIGHTNING", "Lightning", None), ("QUICK", "Quick", None), ("LONG", "Long", None)]

SITES = [
    row("MoveHistory · notation", "small", [("uci", "UCI", None), ("san", "SAN", None)], "uci"),
    row("MoveSuggestions · database", "small",
        [("masters", "Masters", None), ("lichess", "All Players", None)], "masters"),
    row("RankingsPage · speed", "medium", SPEED, "QUICK"),
    row("StartGameDialog · opponent", "medium",
        [("random", "Random", "play"), ("friend", "Friend", "friends")], "random"),
]

EDGES = [
    row("first selected", "medium", SPEED, "LIGHTNING"),
    row("last selected", "medium", SPEED, "LONG"),
    row("disabled", "medium", [("a", "Random", None), ("b", "Friend", None)], "b", disabled=True),
    row("small, three options", "small",
        [("a", "One", None), ("b", "Two", None), ("c", "Three", None)], "b"),
]

HTML = f"""<!doctype html>
<meta charset="utf-8"><title>GameToggle</title>
<link href="https://fonts.googleapis.com/css2?family=Cinzel:wght@400;600;700&family=EB+Garamond:wght@400;500&display=swap" rel="stylesheet">
<style>
:root{{--ink:#f2e9d8;--ink2:#c3b39a;--brass:#e0bf6a;--page:#151210;--panel:#0e0c0a}}
*{{box-sizing:border-box}}
body{{margin:0;padding:26px;background:var(--page);font:15px 'EB Garamond',Georgia,serif;color:var(--ink)}}
h1{{font:700 20px Cinzel,serif;letter-spacing:.06em;color:var(--brass);margin:0 0 4px}}
h2{{font:600 13px Cinzel,serif;letter-spacing:.1em;text-transform:uppercase;color:#6d6252;margin:30px 0 14px}}
.sub{{color:var(--ink2);margin:0 0 8px;max-width:96ch}}
.row{{display:flex;align-items:center;gap:18px;margin-bottom:18px}}
.name{{width:230px;font:12px 'Roboto Mono',monospace;color:#9a8b74;text-align:right}}

/* --- the component, mirrored ------------------------------------------------
   Each segment paints its art on a ::before at z-index -1, so the label sits
   above it. The CAPS ARE SPLIT ACROSS THE GROUP: only the first segment draws a
   left cap and only the last a right cap, and every segment picks primary or
   secondary art by whether it is selected. That is what makes the gilt cap
   travel with the selection. */
.tg{{display:inline-flex;isolation:isolate}}
.tg.is-disabled{{opacity:.55}}
.tg button{{
  position:relative;border:0;background:none;isolation:isolate;cursor:pointer;
  display:inline-flex;align-items:center;justify-content:center;gap:.5em;
  font-family:Cinzel,serif;letter-spacing:.09em;line-height:1;white-space:nowrap;
  text-shadow:{TEXT_SHADOW};
}}
.tg.is-disabled button{{cursor:default}}
.tg button::before{{content:"";position:absolute;inset:0;z-index:-1;transition:filter .15s ease}}
.tg:not(.is-disabled) button:hover::before{{filter:{HOVER}}}
.tg img{{width:auto;display:block}}
.note{{margin-top:28px;padding:12px 16px;border-left:3px solid #c9a227;background:rgba(201,162,39,.07);
  color:var(--ink2);font-size:13.5px;line-height:1.6;max-width:100ch}}
.note b{{color:var(--ink)}} .note code{{color:var(--brass);font-size:12.5px}}
</style>

<h1>GameToggle</h1>
<p class="sub">One plaque, with the gilt fill and its cap moving between the segments. Clickable —
every group below is live.</p>

<h2>The four sites</h2>
<div id="sites"></div>

<h2>Edge cases</h2>
<div id="edges"></div>

<div class="note">
  <p><b>The caps are split across the group.</b> The first segment draws the left cap, the last draws the
  right, middles draw neither — and each segment picks <code>primary</code> or <code>secondary</code> art by
  whether it is selected. So the gold cap follows the selection without being special-cased: click the last
  option and the right cap turns gold; click a middle one and both ends go dark.</p>
  <p><b>Acronyms keep their case.</b> A word that is all-caps in source is left whole, so UCI and SAN do not
  become "Uci" and "San". Everything else gets the raised initial.</p>
  <p><b>Icons here are stand-ins.</b> StartGameDialog uses the gradient SVG glyphs from <code>src/icons</code>,
  which need the React layer; these are the small-icon crests at the same box size. Spacing is faithful,
  artwork is not.</p>
  <p><b>Generated by <code>scripts/build-toggle-prototype.py</code>,</b> which copies its geometry from
  <code>BUTTON_FRAME</code> rather than importing it. If this stops matching the app, that copy has drifted.</p>
</div>

<script>
const M = {{
  small:  {metrics("small")},
  medium: {metrics("medium")},
}};
const ART = "{ART}", ICONS = "{ICONS}";
const CAPS_RATIO = {CAPS_RATIO};
const SEAM = "{SEAM}";
const WEIGHT = {WEIGHT};
const LABEL = {LABEL};

// Same rule as raiseInitials(): an all-caps source word is an acronym and is
// left whole; everything else gets a full-size initial and a small-cap tail.
function label(text) {{
  return text.split(/(\\s+)/).map(p => {{
    if (!p || /^\\s+$/.test(p)) return p;
    if (p.length > 1 && p === p.toUpperCase() && /[A-Z]/.test(p)) return p;
    const rest = p.slice(1);
    return p[0].toUpperCase() +
      (rest ? `<span style="font-size:${{CAPS_RATIO}}em">${{rest.toLowerCase()}}</span>` : "");
  }}).join("");
}}

function render(host, cfg) {{
  const m = M[cfg.size];
  host.innerHTML = "";
  const g = document.createElement("div");
  g.className = "tg" + (cfg.disabled ? " is-disabled" : "");
  g.setAttribute("role", "group");
  g.style.height = m.h + "px";
  cfg.options.forEach(({{ value, label: text, icon }}, i) => {{
    const sel = value === cfg.value;
    const first = i === 0, last = i === cfg.options.length - 1;
    const variant = sel ? "primary" : "secondary";
    const state = cfg.disabled ? "disabled" : "default";
    const base = `${{ART}}-${{variant}}-${{state}}`;
    const L = first ? m.cap - 1 : 0, R = last ? m.cap - 1 : 0;
    // The two halves come from opposite ends of the source tile: mid-left's
    // first column follows the left cap, mid-right's last column precedes the
    // right cap. A right-capped segment must therefore fill with mid-right,
    // anchored right — filling it with mid-left butts the START of the tile
    // against a cap that continues from its END, and the join shows.
    const rightCapped = last && !first;
    const fill = rightCapped ? "mid-right" : "mid-left";
    const pos = rightCapped ? `right ${{R}}px center` : `${{L}}px center`;
    const layers = [
      // The seam is a LAYER, not a border. As a border it sat outside ::before
      // (which is inset:0, i.e. the padding box), so the hover filter could not
      // reach it and it read as a line appearing when a neighbour lit up.
      !first && SEAM,
      first && `url('${{base}}-left.webp') left center / ${{m.cap}}px 100% no-repeat`,
      last && `url('${{base}}-right.webp') right center / ${{m.cap}}px 100% no-repeat`,
      `url('${{base}}-${{fill}}.webp') ${{pos}} / calc(100% - ${{L + R}}px) 100% no-repeat`,
    ].filter(Boolean).join(",");

    const b = document.createElement("button");
    b.type = "button";
    b.setAttribute("aria-pressed", String(sel));
    if (cfg.disabled) b.disabled = true;
    b.style.height = m.h + "px";
    b.style.padding = `0 ${{m.pad}}px`;
    b.style.fontSize = m.font + "px";
    b.style.fontWeight = WEIGHT[variant];
    b.style.color = LABEL[variant];
    b.innerHTML =
      (icon ? `<img src="${{ICONS}}/${{icon}}-small.webp" alt="" style="height:${{m.icon}}px">` : "") +
      `<span>${{label(text)}}</span>`;
    b.onclick = () => {{ if (!cfg.disabled) {{ cfg.value = value; render(host, cfg); }} }};
    g.appendChild(b);
    // The background must go on ::before, which JS cannot set directly — so a
    // per-instance rule is injected instead.
    const id = "tgs" + (render.n = (render.n || 0) + 1);
    b.classList.add(id);
    const st = document.createElement("style");
    st.textContent = `.${{id}}::before{{background:${{layers}}}}`;
    document.head.appendChild(st);
  }});
  host.appendChild(g);
}}

function mount(where, rows) {{
  const host = document.getElementById(where);
  rows.forEach(({{ name, size, disabled, options, value }}) => {{
    const row = document.createElement("div");
    row.className = "row";
    row.innerHTML = `<div class="name">${{name}}</div>`;
    const slot = document.createElement("div");
    row.appendChild(slot);
    host.appendChild(row);
    render(slot, {{ size, disabled, options, value }});
  }});
}}

mount("sites", {json.dumps(SITES)});
mount("edges", {json.dumps(EDGES)});
</script>
"""


def main():
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(HTML, encoding="utf8")
    print(f"wrote {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
