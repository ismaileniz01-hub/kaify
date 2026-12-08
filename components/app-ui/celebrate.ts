/**
 * One-shot confetti burst from a point on screen. Pieces are plain spans
 * animated with transform/opacity only, removed when they land, so nothing
 * keeps running afterwards. Skipped entirely under reduced motion.
 */
const COLORS = ["#b48cff", "#ff5c61", "#3ddc97", "#5aa9ff", "#ffc861", "#ff8a3d"];

export function celebrate(
  origin: { x: number; y: number } | Element | null,
  options: { count?: number; colors?: string[]; spread?: number } = {},
): void {
  if (typeof window === "undefined") return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  let x = window.innerWidth / 2;
  let y = window.innerHeight / 2;
  if (origin instanceof Element) {
    const rect = origin.getBoundingClientRect();
    x = rect.left + rect.width / 2;
    y = rect.top + rect.height / 2;
  } else if (origin) {
    x = origin.x;
    y = origin.y;
  }

  const count = options.count ?? 26;
  const colors = options.colors ?? COLORS;
  const spread = options.spread ?? 150;
  const layer = document.createElement("div");
  layer.className = "ink-confetti";
  layer.setAttribute("aria-hidden", "true");
  layer.style.left = `${x}px`;
  layer.style.top = `${y}px`;

  for (let i = 0; i < count; i++) {
    const piece = document.createElement("span");
    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.6;
    const distance = spread * (0.55 + Math.random() * 0.6);
    piece.style.setProperty("--dx", `${Math.cos(angle) * distance}px`);
    piece.style.setProperty("--dy", `${Math.sin(angle) * distance - 40}px`);
    piece.style.setProperty("--rot", `${Math.round((Math.random() - 0.5) * 720)}deg`);
    piece.style.setProperty("--delay", `${Math.round(Math.random() * 60)}ms`);
    piece.style.background = colors[i % colors.length];
    if (i % 3 === 0) piece.dataset.shape = "dot";
    layer.appendChild(piece);
  }

  document.body.appendChild(layer);
  window.setTimeout(() => layer.remove(), 1400);
}
