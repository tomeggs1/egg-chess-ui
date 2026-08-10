import { createTheme } from "@mui/material/styles";
import {
  ACCENT_PRIMARY,
  COLOR_ERROR,
  COLOR_INFO,
  COLOR_SUCCESS,
  COLOR_WARNING,
  DIALOG_BORDER,
  FONT,
  FONT_WEIGHT,
  INPUT_FILL,
  INPUT_FOCUS_RING,
  CTA_PRIMARY,
  ACCENT_BRIGHT,
  CTA_SECONDARY,
  RADIUS,
  BORDER_WIDTH,
  CARVED,
  SHADOW,
  SURFACE_800,
  SURFACE_BLACK,
  SURFACE_BORDER,
  TEXT_MUTED,
  TEXT_PRIMARY,
  TEXT_SECONDARY,
} from "./tokens";

/**
 * The app's MUI theme, derived entirely from theme/tokens.ts.
 *
 * Before this existed there was no ThemeProvider at all: every MUI component
 * rendered with the stock *light* Material theme, and each call site pasted in
 * dark colors by hand via `sx`/`style`. That is why so many components carry a
 * `"& .MuiDialog-paper": { backgroundColor: SURFACE_800 }`-style override — they
 * were each compensating for a missing theme.
 *
 * Those inline overrides still win (they are more specific), so adopting this
 * theme is safe for anything already styled. What it fixes is everything that
 * was *missed* and had been quietly rendering stock Material blue on white.
 *
 * THEME: Medieval. Gold is the interactive color, corners are near-square, and
 * borders are BORDER_WIDTH (2px) rather than hairlines.
 */
export const theme = createTheme({
  palette: {
    // Matches the palette in tokens.ts: warm stone surfaces, gilt accents.
    mode: "dark",
    primary: {
      main: ACCENT_PRIMARY,
      light: ACCENT_BRIGHT,
      dark: CTA_PRIMARY,
      // Gold is light enough that white text on it fails contrast; MUI uses
      // this for filled primary buttons.
      contrastText: "#1a1510",
    },
    secondary: {
      // Deep verdigris — dark enough that parchment text reads cleanly on it.
      main: CTA_SECONDARY,
      contrastText: TEXT_PRIMARY,
    },
    error: { main: COLOR_ERROR },
    warning: { main: COLOR_WARNING },
    info: { main: COLOR_INFO },
    success: { main: COLOR_SUCCESS },
    background: {
      default: SURFACE_BLACK,
      paper: SURFACE_800,
    },
    text: {
      primary: TEXT_PRIMARY,
      secondary: TEXT_SECONDARY,
      disabled: TEXT_MUTED,
    },
    divider: SURFACE_BORDER,
  },

  typography: {
    fontFamily: FONT.body,
    fontSize: 15,
    fontWeightLight: FONT_WEIGHT.light,
    fontWeightRegular: FONT_WEIGHT.regular,
    fontWeightMedium: FONT_WEIGHT.medium,
    fontWeightBold: FONT_WEIGHT.bold,
    // Headings point at the `display` stack so a re-theme can swap a single
    // token in tokens.ts and leave body copy / tables untouched.
    h1: { fontFamily: FONT.display, letterSpacing: "0.02em" },
    h2: { fontFamily: FONT.display, letterSpacing: "0.02em" },
    h3: { fontFamily: FONT.display, letterSpacing: "0.04em" },
    h4: { fontFamily: FONT.display, letterSpacing: "0.04em" },
    h5: { fontFamily: FONT.display, letterSpacing: "0.06em" },
    h6: { fontFamily: FONT.display, letterSpacing: "0.08em" },
  },

  shape: {
    // Near-square. Medieval reads as cut and joined rather than moulded, so the
    // weight moved from radius into border thickness.
    borderRadius: RADIUS.md,
  },

  components: {
    // -------------------------------------------------------------------------
    // Buttons. NOTHING IN THE APP RENDERS A PLAIN MUI BUTTON ANY MORE — every
    // one of the 33 call sites is a GameButton, which sets all of this itself
    // (sx beats styleOverrides), so none of these values reach the screen today.
    //
    // Kept as a floor, not as dead code: a raw <Button> dropped in later would
    // otherwise render stock UPPERCASE Material on white, which is exactly what
    // this block was added to stop. If you find yourself relying on it, reach
    // for GameButton instead.
    // -------------------------------------------------------------------------
    MuiButton: {
      styleOverrides: {
        root: {
          // Engraved capitals. The previous theme forced sentence case to undo
          // Material's default; this one wants the caps back, letterspaced.
          fontFamily: FONT.display,
          textTransform: "uppercase",
          letterSpacing: "0.1em",
          fontWeight: FONT_WEIGHT.bold,
          borderRadius: RADIUS.md,
          border: `${BORDER_WIDTH}px solid ${SURFACE_BORDER}`,
        },
        // Sizing lives on the size slot, not root, so `size="small"` buttons
        // keep their compact padding.
        sizeMedium: {
          padding: "9px 20px",
          fontSize: 13,
          lineHeight: "20px",
        },
      },
    },

    // -------------------------------------------------------------------------
    // Toggle buttons. NOTHING IN THE APP RENDERS ONE ANY MORE — all four
    // segmented groups are GameToggle, which paints plaque art and sets its own
    // type, so none of these values reach the screen today.
    //
    // Kept as a floor, for the same reason as MuiButton above: a stray
    // <ToggleButton> dropped in later would otherwise render stock Material.
    // Reach for GameToggle instead.
    //
    // Note `textTransform: uppercase` here was rejected by every single call
    // site — all four overrode it to "none" before they were migrated. If this
    // block ever comes back into use, that is the line to reconsider first.
    // -------------------------------------------------------------------------
    MuiToggleButton: {
      styleOverrides: {
        root: {
          fontFamily: FONT.display,
          textTransform: "uppercase",
          letterSpacing: "0.08em",
          fontWeight: FONT_WEIGHT.bold,
          fontSize: 12,
          color: TEXT_SECONDARY,
          borderColor: SURFACE_BORDER,
          borderWidth: BORDER_WIDTH,
          borderRadius: RADIUS.md,
          "&.Mui-selected": {
            color: TEXT_PRIMARY,
            backgroundColor: CTA_PRIMARY,
            "&:hover": { backgroundColor: ACCENT_BRIGHT, color: "#1a1510" },
          },
        },
      },
    },

    // -------------------------------------------------------------------------
    // Alerts. Five call sites, all outlined, and every one of them was writing
    // the same three lines by hand — because MUI's dark-mode outlined alert
    // tints BOTH its border and its message with a lightened severity colour,
    // which puts warm-orange text on a warm-stone panel and reads as damage
    // rather than as a sentence.
    //
    // Two of the five were still painting #ef4444 and #22c55e, the pre-medieval
    // error and success reds. #ef4444 sits on hue 0, which this palette
    // reserves for HP, so those alerts were not merely unthemed — they were
    // using a colour the palette forbids.
    //
    // Here the MESSAGE is parchment and only the border and icon carry the
    // severity, so an alert reads as a bordered note whose colour tells you how
    // worried to be. Severity colours come from the palette, which already maps
    // to the tokens.
    // -------------------------------------------------------------------------
    MuiAlert: {
      // Every call site passed this. MUI's own default is "standard", a filled
      // pastel bar that belongs to no part of this theme.
      defaultProps: { variant: "outlined" },
      styleOverrides: {
        root: {
          color: TEXT_PRIMARY,
          borderWidth: BORDER_WIDTH,
          borderRadius: RADIUS.md,
          // Centred, because these are one-liners; MUI top-aligns the icon for
          // multi-line alerts and it floats oddly on a single row.
          alignItems: "center",
        },
        // `colorError` and friends, not `outlinedError`: this MUI keys the
        // severity slots off the COLOR, independently of the variant.
        colorError: { borderColor: COLOR_ERROR, "& .MuiAlert-icon": { color: COLOR_ERROR } },
        colorWarning: { borderColor: COLOR_WARNING, "& .MuiAlert-icon": { color: COLOR_WARNING } },
        colorSuccess: { borderColor: COLOR_SUCCESS, "& .MuiAlert-icon": { color: COLOR_SUCCESS } },
        colorInfo: { borderColor: COLOR_INFO, "& .MuiAlert-icon": { color: COLOR_INFO } },
      },
    },

    // -------------------------------------------------------------------------
    // Tooltips. Seven call sites, none of them styled — every one rendered
    // stock Material: a grey #616161 slab in Roboto at 11px. Four of them fire
    // on the collapsed nav rail, which made them the only part of that rail
    // that was not medieval.
    //
    // Body face, not display. Four of the seven stand in for a nav label that
    // is itself set in the body face when the rail is expanded, so a tooltip is
    // the same word in the same voice — Cinzel would make the collapsed rail
    // shout what the expanded one says quietly.
    //
    // An ornamental panel was prototyped for this and rejected: the design
    // carried a crest, a title and a sentence, and every live tooltip is one
    // word or a short phrase. See prototypes/game-tooltip.html.
    // -------------------------------------------------------------------------
    MuiTooltip: {
      // Two sites asked for an arrow and five did not, with no reason for the
      // split. The arrow ties the tip to what it describes, which matters most
      // on the icon rail where several targets sit in a column.
      defaultProps: { arrow: true },
      styleOverrides: {
        tooltip: {
          // The DARKEST surface, not the panel one. A tooltip floats above
          // everything, and SURFACE_800 sat only a shade below the nav rail's
          // SURFACE_700 — the two read as one soft blur rather than as a label
          // lifted off the rail. Against SURFACE_BLACK the bronze edge reads.
          backgroundColor: SURFACE_BLACK,
          color: TEXT_PRIMARY,
          border: `1px solid ${SURFACE_BORDER}`,
          // 1px, not the theme's usual 2px: at 13px text a 2px bronze edge
          // reads as a button rather than as a label floating over the page.
          borderRadius: RADIUS.sm,
          fontFamily: FONT.body,
          fontSize: 13,
          fontWeight: FONT_WEIGHT.regular,
          letterSpacing: "0.01em",
          padding: "6px 10px",
          boxShadow: SHADOW.md,
        },
        // The arrow takes the SAME bronze edge as the tooltip body. Against a
        // dark page an unoutlined arrow is a black triangle on near-black and
        // simply disappears, leaving the tip looking unanchored.
        //
        // This was previously thought impossible ("MUI clips it to a triangle and
        // two of its sides are the cut"). The clip is real but the conclusion was
        // backwards. MUI's arrow is a 1em x 0.71em span with `overflow: hidden`,
        // containing a ::before square rotated 45deg. The two square sides that
        // survive that clip are exactly the two OUTWARD-facing ones — the
        // triangle's slanted edges. So a border on ::before draws only where it is
        // wanted, and the clipped-away sides never paint.
        //
        // The triangle's base needs no border and gets none: it is the clip
        // boundary, not an edge. The body's own border behind it is covered
        // because MUI renders the arrow as a CHILD of the tooltip, and children
        // paint above their parent's border.
        arrow: {
          color: SURFACE_BLACK,
          "&::before": {
            border: `1px solid ${SURFACE_BORDER}`,
            // index.css sets `* { box-sizing: border-box }`, which does not match
            // pseudo-elements — so without this the border would grow the square
            // and the arrow would no longer match the body's edge.
            boxSizing: "border-box",
          },
        },
      },
    },

    // -------------------------------------------------------------------------
    // Menus and select dropdowns. Twelve call sites were styling this paper by
    // hand via slotProps. Worse, components/Menu.tsx painted it CTA_PRIMARY —
    // a hangover from when that token was a dark navy and doubled as a panel
    // fill. Once it became gold, every category icon on it fell to 1.4–2.0:1
    // and effectively vanished. Menu paper is a surface, so it takes a surface.
    // -------------------------------------------------------------------------
    MuiMenu: {
      styleOverrides: {
        paper: {
          backgroundColor: SURFACE_800,
          color: TEXT_PRIMARY,
          border: `${BORDER_WIDTH}px solid ${SURFACE_BORDER}`,
          borderRadius: RADIUS.md,
          boxShadow: SHADOW.md,
          backgroundImage: "none", // cancel MUI's dark-mode elevation overlay
        },
      },
    },
    MuiMenuItem: {
      styleOverrides: {
        root: {
          gap: "10px",
          // Gilt washes, the same pair the hand-written slotProps blocks used.
          "&:hover": { backgroundColor: "rgba(201, 162, 39, 0.15)" },
          "&.Mui-selected": {
            backgroundColor: "rgba(201, 162, 39, 0.20)",
            "&:hover": { backgroundColor: "rgba(201, 162, 39, 0.20)" },
          },
        },
      },
    },

    // -------------------------------------------------------------------------
    // Dialogs. Every dialog in the app was repeating this same paper treatment
    // inline. The shared base lives here; the extra "glow" flavor used by the
    // account/settings dialogs is DIALOG_GLOW_SX in theme/surfaces.ts.
    // -------------------------------------------------------------------------
    MuiDialog: {
      styleOverrides: {
        paper: {
          backgroundColor: SURFACE_800,
          color: TEXT_PRIMARY,
          border: `${BORDER_WIDTH}px solid ${DIALOG_BORDER}`,
          borderRadius: RADIUS.lg,
          boxShadow: `${SHADOW.lg}, ${CARVED}`,
          backgroundImage: "none", // cancel MUI's dark-mode elevation overlay
        },
      },
    },

    // -------------------------------------------------------------------------
    // Text fields. This is the common core of what were ten near-identical
    // `fieldSx` / `searchFieldSx` / `inputSx` constants scattered across the
    // dialogs and pages. Call sites now only declare what is genuinely local to
    // them (fixed heights, minWidth, opaque backgrounds on page filters).
    // -------------------------------------------------------------------------
    MuiTextField: {
      styleOverrides: {
        root: {
          "& .MuiOutlinedInput-root": {
            color: TEXT_PRIMARY,
            backgroundColor: INPUT_FILL,
            borderRadius: RADIUS.md,
            transition: "border-color 0.15s ease, box-shadow 0.15s ease",
            "& fieldset": { borderColor: SURFACE_BORDER },
            "&:hover fieldset": { borderColor: ACCENT_PRIMARY },
            "&.Mui-focused fieldset": { borderColor: ACCENT_PRIMARY, borderWidth: "1.5px" },
            "&.Mui-focused": { boxShadow: INPUT_FOCUS_RING },
          },
          "& .MuiInputLabel-root": { color: TEXT_MUTED },
          "& .MuiInputLabel-root.Mui-focused": { color: ACCENT_PRIMARY },
          "& .MuiFormHelperText-root": { color: TEXT_MUTED },
          "& .MuiSelect-icon": { color: TEXT_MUTED },
          // Keep disabled fields legible on dark surfaces — MUI's default
          // disabled color is near-black.
          "& .MuiInputBase-input.Mui-disabled": { WebkitTextFillColor: TEXT_MUTED },
          "& .MuiInputLabel-root.Mui-disabled": { color: TEXT_MUTED },
          // Chrome paints autofilled inputs a hard-coded pale yellow; the inset
          // shadow is the only way to override it.
          "& .MuiInputBase-input:-webkit-autofill": {
            WebkitTextFillColor: TEXT_PRIMARY,
            WebkitBoxShadow: `0 0 0 100px ${SURFACE_800} inset`,
            caretColor: TEXT_PRIMARY,
          },
        },
      },
    },
  },
});

export default theme;
