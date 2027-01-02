import { fitLine, type Fitted } from "./lines";
import type { FilmScript, FilmText, Mark } from "./types";

/** The films are 1080x1920; everything here is in their pixels. The times and shapes are those of the Turkish films, where the words are in the picture. */
export const FILM_WIDTH = 1080;
export const FILM_HEIGHT = 1920;
const W = FILM_WIDTH;
const H = FILM_HEIGHT;
const VIOLET = "124,96,245";
const RED = "236,54,56";
const GREEN = "38,190,114";
const ORANGE = "246,146,40";
const DARK = "12,10,24";
const CAPTIONS: Array<[from: number, to: number, color: string]> = [
  [1.0, 3.3, VIOLET],
  [3.45, 5.45, VIOLET],
  [5.75, 8.7, VIOLET],
  [9.0, 12.35, RED],
  [12.6, 15.72, GREEN],
  [16.0, 19.1, VIOLET],
];
const SPLIT = [12.4, 15.8] as const;

type Context = CanvasRenderingContext2D;
type Point = { x: number; y: number };

const clamp = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value));
const ease = (u: number) => 1 - (1 - clamp(u)) ** 4;
/** Goes a little too far and comes back. */
const pop = (u: number) => {
  const v = clamp(u) - 1;
  return 1 + 2.4 * v ** 3 + 1.4 * v ** 2;
};

/** Marks are kept ten times a second. */
function between<T>(list: T[], from: number, time: number, mix: (a: T, b: T, u: number) => T): T | undefined {
  const place = clamp((time - from) * 10, 0, list.length - 1);
  const index = Math.floor(place);
  const a = list[index];
  const b = list[index + 1];
  return a === undefined || b === undefined ? a : mix(a, b, place - index);
}
const mixNumber = (a: number, b: number, u: number) => a + (b - a) * u;
const mixMark = (a: Mark, b: Mark, u: number): Mark => (a && b ? [mixNumber(a[0], b[0], u), mixNumber(a[1], b[1], u)] : a);
const pointOf = (mark: Mark | undefined): Point | null => (mark ? { x: (mark[0] * W) / 1000, y: (mark[1] * H) / 1000 } : null);

export class FilmWordsPainter {
  private readonly fits = new Map<string, Fitted>();

  constructor(
    private readonly context: Context,
    private readonly script: FilmScript,
    private readonly text: FilmText,
    private readonly family: string,
  ) {}

  /** Call when a font has arrived. */
  forgetSizes() {
    this.fits.clear();
  }

  draw(time: number) {
    if (time >= 8.8 && time < SPLIT[0]) this.strain(time);
    if (time >= SPLIT[0] && time < SPLIT[1]) this.split(time);
    if (time >= SPLIT[1]) this.pins(time);
    CAPTIONS.forEach(([from, to, color], index) => {
      if (time >= from && time <= to) this.caption(time, from, to, color, index);
    });
  }

  private font(size: number, weight: number) {
    this.context.font = `${weight} ${size}px ${this.family}`;
  }

  private fit(text: string, size: number, weight: number, width: number): Fitted {
    const key = `${weight}|${size}|${width}|${text}`;
    let found = this.fits.get(key);
    if (!found) {
      this.font(100, weight);
      found = fitLine(text, size, width, (part) => this.context.measureText(part).width / 100);
      this.fits.set(key, found);
    }
    return found;
  }

  private box(x: number, y: number, width: number, height: number, radius: number, fill: string, line?: string) {
    const { context } = this;
    if (width <= 0 || height <= 0) return;
    context.beginPath();
    context.roundRect(x, y, width, height, Math.min(radius, width / 2, height / 2));
    context.fillStyle = fill;
    context.fill();
    if (line) {
      context.strokeStyle = line;
      context.lineWidth = 4;
      context.stroke();
    }
  }

  /** Text around its middle, smaller when it would be wider than `width`. */
  private middle(text: string, x: number, y: number, size: number, weight: number, width: number, alpha = 1) {
    const { context } = this;
    this.font(this.sizeFor(text, size, weight, width), weight);
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillStyle = `rgba(255,255,255,${alpha})`;
    context.fillText(text, x, y + size * 0.04);
  }

  private sizeFor(text: string, size: number, weight: number, width: number) {
    this.font(100, weight);
    return Math.min(size, (width / this.context.measureText(text).width) * 100);
  }

  private widthOf(text: string, size: number, weight: number, width: number) {
    this.font(100, weight);
    return Math.min(width, (this.context.measureText(text).width * size) / 100);
  }

  private caption(time: number, from: number, to: number, color: string, index: number) {
    const { context } = this;
    const { isRtl } = this.text;
    const { tag, big, small } = this.text.captions[index]!;
    const u = time - from;
    const fade = clamp((to - time) / 0.2);
    const large = this.fit(big, 60, 800, W - 170);
    const little = this.fit(small, 35, 600, W - 170);
    const rowLarge = large.size * 1.16;
    const rowLittle = little.size * 1.3;
    const height = 200 + (large.rows.length - 1) * rowLarge + (little.rows.length - 1) * rowLittle;
    // Longer texts grow upwards.
    const top = H - (index === 4 ? this.script.split.cap - 200 : 172) - height;
    context.save();
    context.globalAlpha = fade;
    if (isRtl) {
      // The box is mirrored, the letters are not: see `write`.
      context.translate(W, 0);
      context.scale(-1, 1);
    }
    const write = (value: string, x: number, y: number) => {
      context.save();
      context.translate(x, y);
      if (isRtl) context.scale(-1, 1);
      context.textAlign = isRtl ? "right" : "left";
      context.textBaseline = "middle";
      context.fillText(value, 0, 0);
      context.restore();
    };
    this.box(44, top, Math.max(60, (W - 88) * ease(u / 0.45)), height, 32, `rgba(${DARK},${0.84 * clamp(ease(u / 0.42) * 1.3)})`);
    const bar = (height - 60) * pop((u - 0.12) / 0.4);
    this.box(44, top + height / 2 - bar / 2, 9, bar, 4, `rgb(${color})`);
    const label = pop((u - 0.1) / 0.35);
    if (label > 0) {
      const size = this.sizeFor(tag, 27, 700, W - 210);
      const width = this.widthOf(tag, 27, 700, W - 210);
      this.box(80, top + 42 - 22 * label, (width + 34) * Math.min(1, label), 44 * label, 22, `rgb(${color})`);
      if (u > 0.3) {
        this.font(size, 700);
        context.fillStyle = "#fff";
        write(tag, 97, top + 43);
      }
    }
    // Each word rises out of its own line.
    let word = 0;
    large.rows.forEach((row, line) => {
      const y = top + 108 + line * rowLarge;
      context.save();
      context.beginPath();
      context.rect(0, y - rowLarge * 0.62, W, rowLarge * 1.24);
      context.clip();
      this.font(large.size, 800);
      let x = 80;
      for (const part of row) {
        const q = ease((u - 0.22 - 0.075 * word++) / 0.38);
        context.fillStyle = `rgba(255,255,255,${clamp(q * 1.5)})`;
        write(part, x, y + (1 - q) * rowLarge);
        x += context.measureText(part + large.gap).width;
      }
      context.restore();
    });
    const q = ease((u - 0.55) / 0.4);
    if (q > 0.01) {
      this.font(little.size, 600);
      context.fillStyle = `rgba(206,202,228,${q})`;
      little.rows.forEach((row, line) => {
        write(row.join(little.gap), 82 + 18 * (1 - q), top + 163 + (large.rows.length - 1) * rowLarge + line * rowLittle);
      });
    }
    context.restore();
  }

  /** The name of the place the mistake strains. */
  private strain(time: number) {
    const { context } = this;
    const { strain } = this.script;
    const point = pointOf(between(strain.at, strain.from, time, mixMark));
    const seen = between(strain.seen, strain.from, time, mixNumber) ?? 0;
    const alpha = clamp((time - 9) / 0.2) * clamp((12.4 - time) / 0.15);
    const z = ease((time - 10.35) / 0.4);
    if (!point || seen <= 0.3 || alpha <= 0 || z <= 0) return;
    const width = this.widthOf(this.text.strain, 32, 700, 600);
    const end = {
      x: clamp(point.x + strain.shift[0] * z, 60 + width / 2, W - 60 - width / 2),
      y: Math.max(110, point.y + strain.shift[1] * z),
    };
    context.save();
    context.globalAlpha = alpha;
    this.line(point, end);
    context.globalAlpha = alpha * z;
    this.box(end.x - width / 2 - 20, end.y - 29, width + 40, 58, 27, `rgb(${RED})`);
    this.middle(this.text.strain, end.x, end.y, 32, 700, 600);
    context.restore();
  }

  private line(from: Point, to: Point) {
    const { context } = this;
    context.beginPath();
    context.moveTo(from.x, from.y);
    context.lineTo(to.x, to.y);
    context.strokeStyle = "#fff";
    context.lineWidth = 3;
    context.stroke();
  }

  private split(time: number) {
    const { context } = this;
    const { split } = this.script;
    const { isRtl, badge } = this.text;
    const u = time - SPLIT[0];
    const g = ease((time - 13.35) / 0.5);
    const place = (x: number) => (isRtl ? W - x : x);
    const sides = [
      { color: RED, y: 150, label: this.text.wrong, badge: badge[0], seen: split.wrong, isRight: false },
      { color: GREEN, y: H / 2 + 84, label: this.text.right, badge: badge[1], seen: split.right, isRight: true },
    ];
    for (const side of sides) {
      const k = pop((u - (side.isRight ? 0.24 : 0.12)) / 0.4);
      const width = this.widthOf(side.label, 44, 800, 380);
      const middle = place(102 + width / 2);
      const half = (width / 2 + 58) * k;
      if (k > 0) this.box(middle - half, side.y - 40, half * 2, 80, 40, `rgba(${DARK},0.88)`, `rgb(${side.color})`);
      if (k > 0.6) {
        const way = isRtl ? -1 : 1;
        this.sign(middle - way * (width / 2 + 12), side.y, 24, side.isRight, side.color, (u - 0.35) / 0.4);
        this.middle(side.label, middle + way * 30, side.y, 44, 800, 380, clamp((k - 0.6) * 2.5));
      }
      if (g <= 0.4) continue;
      const z = pop((time - 13.55) / 0.4) * (between(side.seen, split.from, time, mixNumber) ?? 0);
      const wide = this.widthOf(side.badge, 44, 700, 440);
      const center = place(W - 66 - wide / 2);
      if (z > 0) this.box(center - (wide / 2 + 22) * z, side.y - 36 * z, (wide + 44) * z, 72 * z, 20, `rgba(${DARK},0.91)`, `rgb(${side.color})`);
      if (z > 0.7) this.middle(side.badge, center, side.y, 44, 700, 440);
    }
    context.globalAlpha = 1;
  }

  /** A cross or a tick that is drawn stroke by stroke. */
  private sign(x: number, y: number, r: number, isRight: boolean, color: string, u: number) {
    const { context } = this;
    const v = ease(u);
    context.beginPath();
    context.arc(x, y, r, 0, Math.PI * 2);
    context.fillStyle = `rgb(${color})`;
    context.fill();
    context.beginPath();
    if (isRight) {
      const first = Math.min(1, v * 2);
      const second = clamp(v * 2 - 1);
      context.moveTo(x - r * 0.45, y + r * 0.02);
      context.lineTo(x - r * 0.45 + r * 0.33 * first, y + r * 0.02 + r * 0.34 * first);
      if (second > 0) context.lineTo(x - r * 0.12 + r * 0.6 * second, y + r * 0.36 - r * 0.7 * second);
    } else {
      const s = r * 0.36 * v;
      context.moveTo(x - s, y - s);
      context.lineTo(x + s, y + s);
      context.moveTo(x - s, y + s);
      context.lineTo(x + s, y - s);
    }
    context.strokeStyle = "#fff";
    context.lineWidth = r * 0.26;
    context.lineJoin = "round";
    context.stroke();
  }

  /** The names of the muscles follow them and never cover each other. */
  private pins(time: number) {
    const { context } = this;
    const { pins } = this.script;
    const shown = pins.list.flatMap((pin, index) => {
      const point = pointOf(between(pin.at, pins.from, time, mixMark));
      if (!point || time <= pin.time[0] - 0.01) return [];
      const width = this.widthOf(this.text.pins[index]!, 32, 700, 420);
      const half = (width + 40) / 2;
      return [{
        pin, index, point, width,
        x: Math.min(W - 24 - half, Math.max(24 + half, point.x + pin.shift[0])),
        y: Math.max(70, Math.min(1500, point.y + pin.shift[1])),
      }];
    });
    for (let round = 0; round < 30; round++) {
      for (let i = 0; i < shown.length; i++) {
        for (let j = 0; j < i; j++) {
          const a = shown[i]!;
          const b = shown[j]!;
          const over = (a.width + b.width + 80) / 2 + 14 - Math.abs(a.x - b.x);
          if (over <= 0) continue;
          const isAUp = a.pin.shift[1] < b.pin.shift[1] || (a.pin.shift[1] === b.pin.shift[1] && i < j);
          const [up, down] = isAUp ? [a, b] : [b, a];
          const gap = down.y - up.y;
          if (gap >= 74 || gap <= -150) continue;
          const move = (74 - gap) * 0.25 * Math.min(1, over / 50);
          up.y -= move;
          down.y += move;
        }
      }
    }
    for (const { pin, index, point, width, x, y } of shown) {
      const z = pop((time - pin.time[0]) / 0.4) * (time < pin.time[1] ? 1 : clamp(1 - (time - pin.time[1]) / 0.2));
      if (z <= 0) continue;
      const color = `rgb(${pin.main ? RED : ORANGE})`;
      const end = { x: point.x + (x - point.x) * z, y: point.y + (y - point.y) * z };
      this.line(point, end);
      context.beginPath();
      context.arc(point.x, point.y, 9, 0, Math.PI * 2);
      context.fillStyle = "#fff";
      context.fill();
      context.strokeStyle = color;
      context.stroke();
      this.box(end.x - (width / 2 + 20) * z, end.y - 29 * z, (width + 40) * z, 58 * z, 27, color);
      if (z > 0.75) this.middle(this.text.pins[index]!, end.x, end.y, 32, 700, 420);
    }
  }
}
