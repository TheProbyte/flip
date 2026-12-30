export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...kids: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
}

/** A full-screen sheet over the game. */
export class Panel {
  private opener: HTMLElement | null = null;
  constructor(protected root: HTMLElement, private build: () => Node[], private changed: () => void) {}

  get isOpen(): boolean {
    return !this.root.hidden;
  }

  open(): void {
    this.opener = document.activeElement as HTMLElement | null;
    this.root.hidden = false;
    this.root.classList.remove('in');
    void this.root.offsetWidth; // so it slides in each time
    this.root.classList.add('in');
    this.redraw();
    this.root.scrollTop = 0;
    this.root.querySelector('button')?.focus({ preventScroll: true });
    this.changed();
  }

  close(): void {
    this.root.hidden = true;
    this.root.replaceChildren();
    this.opener?.focus();
    this.changed();
  }

  redraw(): void {
    this.root.replaceChildren(...this.build());
  }
}
