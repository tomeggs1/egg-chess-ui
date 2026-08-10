// Decorative avatar frames keyed by XP Title. Each frame is a ring with a
// transparent center.
//
// All frames are normalized so the transparent HOLE is the same fraction of the
// image (0.5 — see HOLE_RATIO in FramedAvatar). The avatar sitting in the hole is
// therefore identical size/position for every Title; the ring and ornaments
// (crowns, laurels, gems, spikes) vary around that constant hole.
import pageFrame from "../assets/images/title-frames/page-frame.webp";
import squireFrame from "../assets/images/title-frames/squire-frame.webp";
import knightFrame from "../assets/images/title-frames/knight-frame.webp";
import cavalierFrame from "../assets/images/title-frames/cavalier-frame.webp";
import marshalFrame from "../assets/images/title-frames/marshal-frame.webp";
import baronFrame from "../assets/images/title-frames/baron-frame.webp";
import viscountFrame from "../assets/images/title-frames/viscount-frame.webp";
import earlFrame from "../assets/images/title-frames/earl-frame.webp";
import marquessFrame from "../assets/images/title-frames/marquess-frame.webp";
import dukeFrame from "../assets/images/title-frames/duke-frame.webp";
import archdukeFrame from "../assets/images/title-frames/archduke-frame.webp";
import princeFrame from "../assets/images/title-frames/prince-frame.webp";
import crownPrinceFrame from "../assets/images/title-frames/crown-prince-frame.webp";
import kingFrame from "../assets/images/title-frames/king-frame.webp";
import highKingFrame from "../assets/images/title-frames/high-king-frame.webp";
import emperorFrame from "../assets/images/title-frames/emperor-frame.webp";
import immortalFrame from "../assets/images/title-frames/immortal-frame.webp";

export interface TitleFrame {
  src: string;
}

// All 17 Titles (Page … Immortal) have art.
const FRAMES: Record<string, TitleFrame> = {
  Page: { src: pageFrame },
  Squire: { src: squireFrame },
  Knight: { src: knightFrame },
  Cavalier: { src: cavalierFrame },
  Marshal: { src: marshalFrame },
  Baron: { src: baronFrame },
  Viscount: { src: viscountFrame },
  Earl: { src: earlFrame },
  Marquess: { src: marquessFrame },
  Duke: { src: dukeFrame },
  Archduke: { src: archdukeFrame },
  Prince: { src: princeFrame },
  "Crown Prince": { src: crownPrinceFrame },
  King: { src: kingFrame },
  "High King": { src: highKingFrame },
  Emperor: { src: emperorFrame },
  Immortal: { src: immortalFrame },
};

export function frameForTitle(title?: string | null): TitleFrame | undefined {
  return title ? FRAMES[title] : undefined;
}
