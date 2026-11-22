import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { OpponentType, TimerCategory, TimerOptions } from "../data/types";
import { Alert, Box, Stack, Typography, TextField, Autocomplete, MenuItem } from "@mui/material";
import FriendIcon from "@mui/icons-material/HandshakeRounded";
import { GameButton } from "./GameButton";
import { GameCheck } from "./GameCheck";
import { GameToggle, type GameToggleOption } from "./GameToggle";
import {
  ACCENT_PRIMARY,
  BORDER_WIDTH,
  CTA_PRIMARY_DARK,
  RADIUS,
  SURFACE_800,
  SURFACE_BORDER,
  TEXT_MUTED,
  TEXT_PRIMARY,
} from "../constants";
import PlayEmblem from "../assets/images/play-large.webp";
import { Icons, type IconComponent } from "../icons";
import { uiPieceSrc } from "../data/pieceAssets";
import { useGameCatalog } from "../data/GameCatalogContext";
import { PlayerAvatar } from "./PlayerAvatar";
import { GameDialog } from "./GameDialog";
import { BotSelect } from "./BotSelect";
import { useAuth } from "../auth/AuthContext";
import { useFriends } from "../hooks/useFriends";
import { useOnlineFriends } from "../hooks/usePresence";
import { useCreateChallenge } from "../hooks/useChallenges";
import { useBots, useCreateBotGame } from "../hooks/useBots";
import { ApiError } from "../api/client";
import type { PlayerSummary } from "../api/friends";
import type { ColorPreference } from "../api/challenges";

interface StartGameDialogProps {
  opponentType: OpponentType;
  open: boolean;
  onClose: () => void;
  // When set, the dialog challenges this specific friend: the opponent is fixed
  // to them and the friend selector is locked.
  presetFriend?: PlayerSummary | null;
  // When set (bot games only), the bot roster opens with this bot already
  // chosen — e.g. jumping here from a bot's tile elsewhere in the app — rather
  // than the deliberately-empty default (see the note above isFormComplete).
  presetBot?: string | null;
  // When set, the game-type picker opens on this variant instead of the
  // default "standard" — e.g. a rematch should offer the same variant just
  // played, not silently fall back to standard.
  presetGameType?: string | null;
}

const emptyForm = {
  gameType: "hit-points",
  timer: "10+0",
  opponentSubType: "friend",
  friendId: "",
  rated: true,
  matchRatingFrom: -100 as number | null,
  matchRatingTo: 100,
  playAs: "random" as "white" | "black" | "random",
  botCode: "",
};

// Bot games start from a different place than human ones: they're always casual
// (the server refuses to rate them, since a fixed, endlessly repeatable opponent
// would make the ladder meaningless), and untimed by default — there's no
// opponent to keep waiting. gameType is inherited from emptyForm ("hit-points"):
// bots support HP chess via a dedicated engine, so there's no need to pin this
// away from the human default.
const botForm = { ...emptyForm, rated: false, timer: "unlimited" };

const matchRatingFromOptions: Record<string, number | null> = {
  Any: null,
  "-400": -400,
  "-200": -200,
  "-150": -150,
  "-100": -100,
  "-50": -50,
  "-25": -25,
};
const matchRatingToOptions: Record<string, number | null> = {
  Any: null,
  "+25": 25,
  "+50": 50,
  "+100": 100,
  "+150": 150,
  "+200": 200,
  "+400": 400,
};

// Reverse lookup: the numeric form value → its display label.
const matchRatingFromLabel = (value: number | null) =>
  Object.keys(matchRatingFromOptions).find((label) => matchRatingFromOptions[label] === value) ?? "";
const matchRatingToLabel = (value: number | null) =>
  Object.keys(matchRatingToOptions).find((label) => matchRatingToOptions[label] === value) ?? "";

const DIALOG_FORM_ID = "start-game-form";

// Hyphenated roles can't be written as a JSX tag (no bracket access in tag
// names), so bind it once. Shares art with the `random` role — see icons/index.tsx.
const RandomIcon = Icons["find-opponent"];

// The rooks carry the colour the way the old swatches did — you see it rather
// than read it. Random reuses the dice glyph the Opponent toggle uses, so the
// two "random" choices in this dialog share a symbol.
const PLAY_AS_OPTIONS: ReadonlyArray<GameToggleOption<string>> = [
  { value: "white", label: "White", icon: <img src={uiPieceSrc("white", "rook")} alt="" /> },
  { value: "random", label: "Random", icon: <RandomIcon /> },
  { value: "black", label: "Black", icon: <img src={uiPieceSrc("black", "rook")} alt="" /> },
];
// Module scope so the array identity — and the icon elements in it — stay
// stable across renders. GameToggle's own gap spaces the glyph from the label,
// so the marginRight these carried before is gone.
const OPPONENT_OPTIONS: ReadonlyArray<GameToggleOption<string>> = [
  { value: "random", label: "Random", icon: <RandomIcon /> },
  { value: "friend", label: "Friend", icon: <FriendIcon /> },
];

// Flattened in category order (Lightning → Quick → Classical) so the
// Autocomplete's groupBy renders contiguous category sections. Names are unique
// across categories, so a name is a safe key for the selected value.
const TIMER_OPTIONS = Object.values(TimerOptions).flat();
// The Autocomplete operates on preset ids (its value is an id string); this
// resolves an id back to its config for the label/group/icon. Ids stay in
// category order so groupBy renders contiguous sections.
const TIMER_OPTION_IDS = TIMER_OPTIONS.map((t) => t.id);
const TIMER_BY_ID = Object.fromEntries(TIMER_OPTIONS.map((t) => [t.id, t]));

export const TIMER_CATEGORY_ICON: Record<TimerCategory, IconComponent> = {
  [TimerCategory.LIGHTNING]: Icons["time-lightning"],
  [TimerCategory.QUICK]: Icons["time-quick"],
  [TimerCategory.LONG]: Icons["time-long"],
};

export default function StartGameDialog({
  open,
  onClose,
  opponentType,
  presetFriend,
  presetBot,
  presetGameType,
}: StartGameDialogProps) {
  const { definitions: games } = useGameCatalog();
  const [form, setForm] = useState(emptyForm);
  const { player } = useAuth();
  const { data: friendships } = useFriends();
  const { data: onlineFriends } = useOnlineFriends();
  const createChallenge = useCreateChallenge();
  const navigate = useNavigate();

  const isBotGame = opponentType === OpponentType.BOT;
  // Only fetch the roster when it's actually needed.
  const { data: bots, isLoading: botsLoading } = useBots(open && isBotGame);
  const createBotGame = useCreateBotGame();
  // Bots can't play every variant (hit points has no bot engine yet); offer only
  // what's actually playable rather than letting the pick fail server-side.
  const selectableGames = isBotGame ? games.filter((game) => game.botsSupported) : games;

  // The current player's friends, resolved from each accepted friendship.
  const friends: PlayerSummary[] = useMemo(() => {
    if (!friendships || !player) return [];
    return friendships.map((f) => (f.requester.id === player.id ? f.addressee : f.requester));
  }, [friendships, player]);

  // Initialize on open. A preset friend locks the opponent to that friend; a
  // preset bot pre-selects it in the roster but leaves it changeable.
  useEffect(() => {
    if (!open) return;
    setForm({
      ...(isBotGame ? botForm : emptyForm),
      gameType: presetGameType ?? (isBotGame ? botForm : emptyForm).gameType,
      opponentSubType: presetFriend ? "friend" : emptyForm.opponentSubType,
      friendId: presetFriend ? presetFriend.username : "",
      botCode: presetBot ?? "",
    });
    createChallenge.reset();
    createBotGame.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, presetFriend, presetBot, presetGameType, isBotGame]);

  // Otherwise no bot is preselected, on purpose. The opponent field shows a
  // placeholder until you choose, so picking is a decision you made rather than
  // one made for you — and Start stays disabled until then, which is the
  // honest state.

  const isFormComplete = () => {
    if (form.gameType === "" || form.timer === "") return false;
    if (isBotGame) return form.botCode !== "";
    if (form.opponentSubType === "friend" && form.friendId === "") return false;
    return true;
  };

  function handleClose() {
    setForm(isBotGame ? botForm : emptyForm);
    createChallenge.reset();
    createBotGame.reset();
    onClose();
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const timer = TIMER_BY_ID[form.timer];

    if (isBotGame) {
      if (!form.botCode) return;
      createBotGame.mutate(
        {
          botCode: form.botCode,
          gameDefinitionId: form.gameType,
          color: form.playAs,
          initialSeconds: timer?.initial_time ?? undefined,
          increment: timer?.increment ?? 0,
        },
        {
          // A bot game is live the moment it's created — there's no challenge to
          // accept — so go straight to the board.
          onSuccess: (game) => {
            handleClose();
            navigate(`/game/${game.id}`);
          },
        },
      );
      return;
    }

    // Random matchmaking isn't implemented yet.
    if (form.opponentSubType !== "friend" || !form.friendId) {
      return;
    }
    const colorPreference: ColorPreference =
      form.playAs === "white" ? "WHITE" : form.playAs === "black" ? "BLACK" : "RANDOM";
    createChallenge.mutate(
      {
        username: form.friendId,
        gameDefinitionId: form.gameType,
        initialSeconds: timer?.initial_time ?? undefined,
        incrementSeconds: timer?.increment ?? 0,
        colorPreference,
        rated: form.rated,
      },
      { onSuccess: handleClose },
    );
  }

  const pending = isBotGame ? createBotGame : createChallenge;
  const challengeError =
    pending.error instanceof ApiError
      ? pending.error.detail
      : pending.isError
        ? isBotGame
          ? "Could not start the game."
          : "Could not send the challenge."
        : null;
  const submitting = pending.isPending;
  // Random matchmaking isn't implemented yet — surface a message and block submit.
  const randomUnavailable = opponentType === OpponentType.HUMAN && form.opponentSubType === "random";

  return (
    <GameDialog open={open} onClose={handleClose} emblem={PlayEmblem} title="Start a New Game">
      <form id={DIALOG_FORM_ID} onSubmit={handleSubmit}>
        <Stack direction="column" sx={{ gap: "16px", mt: 1 }}>
          <Stack direction="row" sx={{ gap: "4px", alignItems: "flex-start" }}>
            <Typography
              variant="body2"
              sx={{
                fontWeight: 600,
                color: TEXT_PRIMARY,
                width: "90px",
                marginRight: "8px",
                marginTop: "15px",
                whitespace: "nowrap",
              }}
            >
              Game Type:
            </Typography>
            <Box sx={{ minWidth: "250px" }}>
              <Autocomplete
                options={selectableGames}
                getOptionLabel={(option) => option.name}
                isOptionEqualToValue={(option, value) => option.id === value.id}
                value={selectableGames.find((game) => game.id === form.gameType) ?? null}
                onChange={(_event, value) => setForm((prev) => ({ ...prev, gameType: value?.id ?? "" }))}
                fullWidth
                sx={{
                  "& .MuiAutocomplete-clearIndicator": { color: TEXT_MUTED },
                  "& .MuiAutocomplete-popupIndicator": { color: TEXT_MUTED },
                }}
                slotProps={{
                  paper: {
                    sx: {
                      bgcolor: SURFACE_800,
                      color: TEXT_PRIMARY,
                      border: `${BORDER_WIDTH}px solid ${SURFACE_BORDER}`,
                    },
                  },
                  listbox: {
                    sx: {
                      "& .MuiAutocomplete-option": { fontSize: "0.9rem" },
                      "& .MuiAutocomplete-option[aria-selected='true']": {
                        backgroundColor: "rgba(201, 162, 39, 0.20)",
                      },
                      "& .MuiAutocomplete-option.Mui-focused": {
                        backgroundColor: "rgba(201, 162, 39, 0.15)",
                      },
                    },
                  },
                }}
                renderOption={(props, option) => {
                  const { key, ...optionProps } = props as typeof props & { key?: React.Key };
                  return (
                    <Box
                      component="li"
                      key={key}
                      {...optionProps}
                      sx={{ display: "flex", alignItems: "center", gap: "15px" }}
                    >
                      <Box
                        component="img"
                        src={option.icon}
                        alt=""
                        sx={{ width: 24, height: 24, borderRadius: `${RADIUS.sm}px` }}
                      />
                      <Typography variant="body2" sx={{ color: TEXT_PRIMARY, marginLeft: "8px" }}>
                        {option.name}
                      </Typography>
                    </Box>
                  );
                }}
                renderInput={(params) => {
                  const selected = selectableGames.find((game) => game.id === form.gameType);
                  return (
                    <TextField
                      {...params}
                      autoComplete="game-type"
                      required
                      slotProps={{
                        ...params.slotProps,
                        input: {
                          ...params.slotProps.input,
                          startAdornment: (
                            <>
                              {selected && (
                                <Box
                                  component="img"
                                  src={selected.icon}
                                  alt=""
                                  sx={{ width: 22, height: 22, borderRadius: `${RADIUS.sm}px`, ml: "6px", mr: "8px" }}
                                />
                              )}
                              {params.slotProps.input.startAdornment}
                            </>
                          ),
                        },
                      }}
                    />
                  );
                }}
              />
            </Box>
          </Stack>
          <Stack direction="row" sx={{ gap: "4px", alignItems: "flex-start" }}>
            <Typography
              variant="body2"
              sx={{
                fontWeight: 600,
                color: TEXT_PRIMARY,
                width: "90px",
                marginRight: "8px",
                marginTop: "15px",
                whiteSpace: "nowrap",
              }}
            >
              Timer:
            </Typography>
            <Box sx={{ minWidth: "250px" }}>
              <Autocomplete
                options={TIMER_OPTION_IDS}
                groupBy={(id) => TIMER_BY_ID[id].category}
                // Options and value are preset ids; label (input text) resolves to
                // the name, and the category is shown via the icon in renderInput.
                getOptionLabel={(id) => TIMER_BY_ID[id]?.name ?? id}
                value={form.timer || null}
                onChange={(_event, value) => setForm((prev) => ({ ...prev, timer: value ?? "" }))}
                fullWidth
                sx={{
                  "& .MuiAutocomplete-clearIndicator": { color: TEXT_MUTED },
                  "& .MuiAutocomplete-popupIndicator": { color: TEXT_MUTED },
                }}
                slotProps={{
                  paper: {
                    sx: {
                      bgcolor: SURFACE_800,
                      color: TEXT_PRIMARY,
                      border: `${BORDER_WIDTH}px solid ${SURFACE_BORDER}`,
                    },
                  },
                  listbox: {
                    sx: {
                      "& .MuiAutocomplete-option": { fontSize: "0.9rem" },
                      "& .MuiAutocomplete-option[aria-selected='true']": {
                        backgroundColor: "rgba(201, 162, 39, 0.20)",
                      },
                      "& .MuiAutocomplete-option.Mui-focused": {
                        backgroundColor: "rgba(201, 162, 39, 0.15)",
                      },
                      // Category header styling on the dark paper.
                      "& .MuiAutocomplete-groupLabel": {
                        backgroundColor: CTA_PRIMARY_DARK,
                        color: ACCENT_PRIMARY,
                        fontWeight: 700,
                        fontSize: "0.75rem",
                        textTransform: "uppercase",
                        letterSpacing: "0.05em",
                      },
                      // Indent options under their category for a hierarchical look.
                      "& .MuiAutocomplete-groupUl .MuiAutocomplete-option": {
                        paddingLeft: "24px",
                      },
                    },
                  },
                }}
                renderGroup={(params) => {
                  const Icon = TIMER_CATEGORY_ICON[params.group as TimerCategory];
                  return (
                    <li key={params.key}>
                      <Box
                        className="MuiAutocomplete-groupLabel"
                        sx={{
                          display: "flex",
                          alignItems: "center",
                          gap: "8px",
                          px: "16px",
                          py: "8px",
                          position: "sticky",
                          top: "-8px",
                        }}
                      >
                        {Icon && <Icon fontSize="small" sx={{ color: ACCENT_PRIMARY }} />}
                        {params.group}
                      </Box>
                      <ul className="MuiAutocomplete-groupUl" style={{ padding: 0, margin: 0 }}>
                        {params.children}
                      </ul>
                    </li>
                  );
                }}
                renderOption={(props, id) => {
                  const { key, ...optionProps } = props as typeof props & { key?: React.Key };
                  return (
                    <Box component="li" key={key} {...optionProps}>
                      {TIMER_BY_ID[id]?.name ?? id}
                    </Box>
                  );
                }}
                renderInput={(params) => {
                  const selected = form.timer ? TIMER_BY_ID[form.timer] : undefined;
                  const Icon = selected ? TIMER_CATEGORY_ICON[selected.category] : null;
                  return (
                    <TextField
                      {...params}
                      autoComplete="timer"
                      required
                      slotProps={{
                        ...params.slotProps,
                        input: {
                          ...params.slotProps.input,
                          startAdornment: (
                            <>
                              {Icon && <Icon fontSize="small" sx={{ color: ACCENT_PRIMARY, ml: "6px", mr: "8px" }} />}
                              {params.slotProps.input.startAdornment}
                            </>
                          ),
                        },
                      }}
                    />
                  );
                }}
              />
            </Box>
          </Stack>
          <Stack direction="row" sx={{ gap: "4px", alignItems: "flex-start" }}>
            <Typography
              variant="body2"
              sx={{ fontWeight: 600, color: TEXT_PRIMARY, width: "90px", marginRight: "8px", marginTop: "10px" }}
            >
              Opponent:
            </Typography>
            <Box>
              {opponentType === OpponentType.HUMAN ? (
                <Stack direction="column" sx={{ gap: "4px" }}>
                  {/* 26 of the 28 lines this replaces were re-implementing
                        the grouped border-radius that MUI already does. The
                        rest set a sheen and a translucent unselected fill that
                        no other toggle in the app had. */}
                  <GameToggle
                    aria-label="Opponent"
                    options={OPPONENT_OPTIONS}
                    value={form.opponentSubType}
                    onChange={(v) => setForm({ ...form, opponentSubType: v })}
                    disabled={presetFriend != null}
                  />
                  {form.opponentSubType === "friend" && (
                    <Autocomplete
                      options={friends}
                      getOptionLabel={(option) => option.username}
                      isOptionEqualToValue={(option, value) => option.username === value.username}
                      // Offline friends can't be challenged (the service rejects it), so
                      // they're shown but not selectable. Only gate once presence loads.
                      getOptionDisabled={(option) => onlineFriends != null && !onlineFriends.has(option.username)}
                      value={friends.find((f) => f.username === form.friendId) ?? null}
                      onChange={(_event, value) => setForm((prev) => ({ ...prev, friendId: value?.username ?? "" }))}
                      disabled={presetFriend != null}
                      fullWidth
                      sx={{
                        marginTop: "10px",
                        "& .MuiAutocomplete-clearIndicator": { color: TEXT_MUTED },
                        "& .MuiAutocomplete-popupIndicator": { color: TEXT_MUTED },
                      }}
                      slotProps={{
                        paper: {
                          sx: {
                            bgcolor: SURFACE_800,
                            color: TEXT_PRIMARY,
                            border: `${BORDER_WIDTH}px solid ${SURFACE_BORDER}`,
                          },
                        },
                        listbox: {
                          sx: {
                            "& .MuiAutocomplete-option": { fontSize: "0.9rem" },
                            "& .MuiAutocomplete-option[aria-selected='true']": {
                              backgroundColor: "rgba(201, 162, 39, 0.20)",
                            },
                            "& .MuiAutocomplete-option.Mui-focused": {
                              backgroundColor: "rgba(201, 162, 39, 0.15)",
                            },
                          },
                        },
                      }}
                      renderOption={(props, option) => {
                        const { key, ...optionProps } = props as typeof props & { key?: React.Key };
                        const online = onlineFriends ? onlineFriends.has(option.username) : undefined;
                        const offline = online === false;
                        return (
                          <Box
                            component="li"
                            key={key}
                            {...optionProps}
                            sx={{ display: "flex", alignItems: "center", gap: "10px", opacity: offline ? 0.5 : 1 }}
                          >
                            <PlayerAvatar
                              username={option.username}
                              avatarKey={option.avatarKey}
                              size={24}
                              online={online}
                              rim
                            />
                            <Typography variant="body2" sx={{ color: TEXT_PRIMARY }}>
                              {option.username}
                            </Typography>
                            {offline && (
                              <Typography variant="caption" sx={{ color: TEXT_MUTED, ml: "auto" }}>
                                offline
                              </Typography>
                            )}
                          </Box>
                        );
                      }}
                      renderInput={(params) => {
                        const selected = friends.find((f) => f.username === form.friendId);
                        return (
                          <TextField
                            {...params}
                            label="Friend"
                            autoComplete="friend-name"
                            required
                            slotProps={{
                              ...params.slotProps,
                              input: {
                                ...params.slotProps.input,
                                startAdornment: (
                                  <>
                                    {selected && (
                                      <Box sx={{ display: "flex", ml: "6px", mr: "4px" }}>
                                        <PlayerAvatar
                                          username={selected.username}
                                          avatarKey={selected.avatarKey}
                                          size={22}
                                          rim
                                        />
                                      </Box>
                                    )}
                                    {params.slotProps.input.startAdornment}
                                  </>
                                ),
                              },
                            }}
                          />
                        );
                      }}
                    />
                  )}
                  {form.opponentSubType === "random" && (
                    <Stack direction="row" sx={{ gap: "4px", marginTop: "0px", alignItems: "center" }}>
                      <TextField
                        select
                        label="Rating From"
                        // Display the label, but store the mapped numeric value in the form.
                        value={matchRatingFromLabel(form.matchRatingFrom)}
                        onChange={(event) =>
                          setForm((prev) => ({
                            ...prev,
                            matchRatingFrom: matchRatingFromOptions[event.target.value],
                          }))
                        }
                        fullWidth
                        sx={{
                          marginTop: "10px",
                          "& .MuiOutlinedInput-root": { height: "40px" },
                          "& .MuiSelect-select": { display: "flex", alignItems: "center", py: 0 },
                        }}
                        slotProps={{
                          select: {},
                        }}
                      >
                        {Object.keys(matchRatingFromOptions).map((label) => (
                          <MenuItem key={label} value={label}>
                            {label}
                          </MenuItem>
                        ))}
                      </TextField>
                      to
                      <TextField
                        select
                        label="Rating To"
                        // Display the label, but store the mapped numeric value in the form.
                        value={matchRatingToLabel(form.matchRatingTo)}
                        onChange={(event) =>
                          setForm((prev) => ({
                            ...prev,
                            matchRatingTo: matchRatingToOptions[event.target.value] ?? 100,
                          }))
                        }
                        fullWidth
                        sx={{
                          marginTop: "10px",
                          "& .MuiOutlinedInput-root": { height: "40px" },
                          "& .MuiSelect-select": { display: "flex", alignItems: "center", py: 0 },
                        }}
                        slotProps={{
                          select: {},
                        }}
                      >
                        {Object.keys(matchRatingToOptions).map((label) => (
                          <MenuItem key={label} value={label}>
                            {label}
                          </MenuItem>
                        ))}
                      </TextField>
                    </Stack>
                  )}
                  {/* marginTop is layout; the colours come from the theme. */}
                  {randomUnavailable && (
                    <Alert severity="warning" sx={{ marginTop: "10px" }}>
                      Random matchmaking not yet available
                    </Alert>
                  )}
                </Stack>
              ) : (
                <BotSelect
                  bots={bots ?? []}
                  loading={botsLoading}
                  value={form.botCode || null}
                  onChange={(code) => setForm((prev) => ({ ...prev, botCode: code }))}
                />
              )}
            </Box>
          </Stack>
          {/* Omitted entirely for a bot rather than shown disabled: bot games
                are never rated, and a control that can only hold one value is
                just a row of dead space in an already tall dialog. The form still
                carries rated=false, so "Play As" below keeps rendering. */}
          {!isBotGame && (
            <Stack direction="row" sx={{ gap: "4px", alignItems: "flex-start", marginTop: "-10px" }}>
              <Typography
                variant="body2"
                sx={{
                  fontWeight: 600,
                  color: TEXT_PRIMARY,
                  width: "90px",
                  marginRight: "8px",
                  marginTop: "10px",
                  whiteSpace: "nowrap",
                }}
              >
                Rated:
              </Typography>
              {/* "Rated:" to the left is the field caption; this label names
                    the VALUE, so it changes with the state rather than repeating
                    the caption. A boolean with two real names reads better than a
                    switch you have to infer the meaning of. */}
              <Box sx={{ minWidth: "250px" }}>
                <GameCheck
                  checked={form.rated}
                  onChange={(next) => setForm((prev) => ({ ...prev, rated: next }))}
                  label={form.rated ? "Rated" : "Casual"}
                />
              </Box>
            </Stack>
          )}
          {!form.rated && (
            <Stack direction="row" sx={{ gap: "4px", alignItems: "flex-start", marginTop: "0px" }}>
              <Typography
                variant="body2"
                sx={{
                  fontWeight: 600,
                  color: TEXT_PRIMARY,
                  width: "90px",
                  marginRight: "8px",
                  marginTop: "10px",
                  whiteSpace: "nowrap",
                }}
              >
                Play As:
              </Typography>
              {/* Was three 40px colour squares with a gilt selection ring.
                    Icon-only keeps that: the rook IS the answer, so a word
                    beside it only repeats what the piece already says.

                    Dropping the labels also buys back the size. Labelled, these
                    three measured 366px against the 332px the dialog's controls
                    line up to and spilled left under their own label, which
                    forced `small` and left two toggles at different sizes in
                    one dialog. At 124px this sits at `medium`, matching the
                    Opponent toggle above.

                    The labels are still there for screen readers — see
                    GameToggle's iconOnly. */}
              <GameToggle
                iconOnly
                aria-label="Play as"
                options={PLAY_AS_OPTIONS}
                value={form.playAs}
                onChange={(v) => setForm({ ...form, playAs: v as typeof form.playAs })}
              />
            </Stack>
          )}
          {challengeError && <Alert severity="error">{challengeError}</Alert>}
          {/* NO ICON on the submit, even though the play crest would fit the
                label. This dialog already shows it — emblem={PlayEmblem}, 100px,
                at the top of the same modal. Repeating it at 16px on the button
                would be the same symbol twice in one view, and the small one
                would carry none of the work. The crest identifies the dialog;
                the button just needs to say what it does.

                Centred, matching the crest and title above and the other two
                dialogs in this flow. */}
          <Stack direction="row" sx={{ gap: "10px", justifyContent: "center", marginTop: "20px" }}>
            <GameButton variant="secondary" onClick={handleClose} disabled={submitting}>
              Cancel
            </GameButton>
            {/* Three labels through one button: "Start Game" 130px,
                  "Send Challenge" 169px, "Sending…" 111px. Pinned past the
                  longest so it neither jumps on submit nor resizes when the
                  opponent type changes.

                  Cancel is deliberately NOT matched to it — unlike SignUpDialog,
                  there is no room. GameDialog defaults to maxWidth="xs" (444px),
                  so two 178px plaques plus the gap would not fit the content
                  area. The primary dominating a natural-width Cancel is the
                  right way to spend that budget. */}
            <GameButton
              id="start-game-submit"
              variant="primary"
              type="submit"
              form={DIALOG_FORM_ID}
              disabled={isFormComplete() === false || submitting || randomUnavailable}
              sx={{ minWidth: 178 }}
            >
              {submitting
                ? isBotGame
                  ? "Starting…"
                  : "Sending…"
                : !isBotGame && form.opponentSubType === "friend"
                  ? "Send Challenge"
                  : "Start Game"}
            </GameButton>
          </Stack>
        </Stack>
      </form>
    </GameDialog>
  );
}
