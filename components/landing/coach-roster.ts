/**
 * The four coaches as the marketing site presents them. Images are the
 * original character art in public/avatars; paths with spaces go through
 * publicAssetUrl() at render time.
 */
export type CoachId = "alex" | "maya" | "leo" | "kai";

export type CoachArt = {
  id: CoachId;
  name: string;
  /** Accent used for halos, rules and chat bubbles. */
  color: string;
  /** Full-figure presenting pose (coach stage). */
  figure: string;
  /** Pose cropped to the face for chips and satellites. */
  face: string;
  /** Where the face sits inside `face`, as an object-position. */
  facePosition: string;
  /** Set when `face` is already cropped to the head, so it is not enlarged again. */
  faceIsCropped?: boolean;
};

export const COACH_ROSTER: readonly CoachArt[] = [
  {
    id: "alex",
    name: "Alex",
    color: "#ff5c61",
    figure: "/avatars/alex 2.webp",
    face: "/avatars/alex.webp",
    facePosition: "50% 6%",
  },
  {
    id: "maya",
    name: "Maya",
    color: "#3ddc97",
    figure: "/avatars/dr maya 2.webp",
    face: "/avatars/maya.webp",
    facePosition: "38% 6%",
  },
  {
    id: "leo",
    name: "Leo",
    color: "#5aa9ff",
    figure: "/avatars/Leo 2.webp",
    face: "/avatars/leo.webp",
    facePosition: "50% 8%",
  },
  {
    id: "kai",
    name: "Kai",
    color: "#b48cff",
    figure: "/avatars/kai-level-3.webp",
    face: "/marketing/kai-face.webp",
    facePosition: "50% 50%",
    faceIsCropped: true,
  },
] as const;
