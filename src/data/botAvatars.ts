// Bot portraits. Deliberately a separate catalog from the player avatars in
// `avatars.ts`: those are a chooser grid a player picks from, and a bot's face
// must never turn up there. Keeping the two apart means the picker needs no
// filtering — it simply never sees these.
//
// The key is "bot-" + the bot's code, which is what the backend stores in the
// player row's `avatar_key`. That keeps one opaque-token contract with the
// service (it still knows nothing about where an image lives) while letting the
// frontend resolve bots from their own folder.
//
// Two sizes, because the same portrait is drawn from 30px (list rows) up to
// ~81px (the winner's crest). Handing a 250px source to a 56px box makes the
// browser downscale by 4.5x, and on a low-quality scaling path that aliases
// fine detail — eyes, jewellery, specular dots — into isolated bright pixels.
// `bots-sm` is sized so the common small cases are close to 1:1 at 2x DPR.

type Sources = Record<string, string>;

function catalog(images: Record<string, string>): Sources {
  const out: Sources = {};
  for (const [path, url] of Object.entries(images)) {
    const stem =
      path
        .split("/")
        .pop()
        ?.replace(/\.png$/, "") ?? "";
    if (stem) {
      out[`bot-${stem}`] = url;
    }
  }
  return out;
}

/** 250px originals — for the crest and anywhere else drawn large. */
export const BOT_AVATAR_SRC_BY_KEY = catalog(
  import.meta.glob("../assets/images/bots/*.png", { eager: true, import: "default" }) as Record<
    string,
    string
  >,
);

/** 128px versions — covers a 56px avatar at 2x DPR with no downscaling to speak of. */
const BOT_AVATAR_SRC_SM_BY_KEY = catalog(
  import.meta.glob("../assets/images/bots-sm/*.png", { eager: true, import: "default" }) as Record<
    string,
    string
  >,
);

/**
 * The portrait for a bot key at a given rendered size, or undefined if the key
 * isn't a bot's.
 *
 * <p>The threshold is 64 because the small asset is 128px: at 2x DPR that's an
 * exact 1:1 match up to 64 CSS px, and beyond it the original does better.
 */
export function botAvatarSrc(key: string, size: number): string | undefined {
  if (size <= 64) {
    const small = BOT_AVATAR_SRC_SM_BY_KEY[key];
    if (small) {
      return small;
    }
  }
  return BOT_AVATAR_SRC_BY_KEY[key];
}
