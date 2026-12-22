/** Frames slower than this and the forest stops swaying; it starts only once they have been quick for a while. */
const SLOW_S = 0.042;
const QUICK_S = 0.036;

/** Whether this machine is quick enough to draw every tree every time. */
export class Pace {
  lively = false;
  private each = SLOW_S;
  private quick = 0;

  /** True when that has just changed. It goes back to a still forest at most once, and then stays there. */
  step(dt: number): boolean {
    this.each += (dt - this.each) * 0.06;
    this.quick = this.each < QUICK_S ? this.quick + dt : 0;
    const was = this.lively;
    if (this.lively && this.each > SLOW_S) {
      this.lively = false;
      this.each = Infinity;
    } else if (!this.lively && this.quick > 1.5) this.lively = true;
    return was !== this.lively;
  }
}
