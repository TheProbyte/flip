/** Landings a tip stays for, how many more the first few get, and how long it is quiet after one has gone. */
const STAY = 5, MORE = 9, QUIET = 8;

/** The card with a tip on it. It goes once it has been done, been tapped away, or simply been up long enough. */
export class Tips {
  private seen = 0;
  private quiet = 0;

  /** The first `basics` tips are what everything else needs, so they wait longer. */
  constructor(private basics: number) {}

  get showing(): boolean {
    return !this.quiet;
  }

  /** One more landing. True when tip `n` has had its time and the next one is due. */
  went(n: number): boolean {
    if (this.quiet) {
      this.quiet--;
      return false;
    }
    if (++this.seen < STAY + (n < this.basics ? MORE : 0)) return false;
    this.away();
    return true;
  }

  done(): void {
    this.seen = this.quiet = 0;
  }

  away(): void {
    this.seen = 0;
    this.quiet = QUIET;
  }
}
