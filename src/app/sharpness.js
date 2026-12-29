// How sharp the picture is drawn. By itself it finds the sharpest one that this
// computer draws smoothly: it steps down when pictures take long, and carefully up again.

export const LEVELS = [
  { part: 0.45, steps: 8, cell: 12 },
  { part: 0.6, steps: 10, cell: 10 },
  { part: 0.8, steps: 12, cell: 8 },
  { part: 1, steps: 16, cell: 7 },
];
/** No picture has more pixels inside than this. */
const MOST = 2560 * 1440;
const SLOW = 27, QUICK = 18.5; // Milliseconds for one picture.

export class Sharpness {
  constructor() {
    this.level = 2;
    this.fixed = null; // A level chosen by hand.
    this.sum = 0; this.count = 0; this.calm = 0; this.gaps = 0;
    this.patience = LEVELS.map(() => 2); // Good spells to wait for before trying a level again.
  }

  /** Takes in how long the last picture took. While the ground is being made, slow ones prove nothing. */
  saw(ms, busy) {
    if (this.fixed !== null || ms <= 0) return;
    // One long gap is the browser's own. Three in a row are a computer that has a hard time.
    this.gaps = ms > 250 ? this.gaps + 1 : 0;
    if (this.gaps === 1 || this.gaps === 2) return;
    this.sum += ms; this.count++;
    if (this.sum < 1000 || this.count < 5) return;
    const mean = this.sum / this.count;
    this.sum = 0; this.count = 0;
    if (mean > SLOW) {
      this.calm = 0;
      if (busy && mean < 60) return;
      this.patience[this.level] = Math.min(this.patience[this.level] * 4, 120);
      this.level = Math.max(0, this.level - 1);
    } else if (mean < QUICK) {
      if (++this.calm >= this.patience[Math.min(this.level + 1, LEVELS.length - 1)] && this.level < LEVELS.length - 1) { this.level++; this.calm = 0; }
    } else this.calm = 0;
  }

  /** How to draw a canvas of this size. `best` is for a picture to keep. */
  at(width, height, best = false) {
    const { part, steps, cell } = LEVELS[best ? LEVELS.length - 1 : this.fixed ?? this.level];
    return { part: Math.min(part, Math.sqrt(MOST / (width * height))), steps, cell };
  }
}
