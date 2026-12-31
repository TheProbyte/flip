/** The link to the Android app. In a plain browser there is no app, so updates are unavailable. */
export type UpdateState =
  | { state: 'idle' }
  | { state: 'checking' }
  | { state: 'current' }
  | { state: 'available'; version: string; size: number; notes: string[] }
  | { state: 'downloading'; progress: number }
  | { state: 'installing' }
  | { state: 'blocked' } // Android needs "install unknown apps" switched on first
  | { state: 'failed'; reason: 'offline' | 'download' | 'damaged' | 'install' | 'cancelled' };

interface Bridge {
  version(): string;
  checkForUpdate(): void;
  startUpdate(): void;
  openInstallSettings(): void;
  smooth?(on: boolean): void; // since 0.15
  feel?(what: string): boolean; // since 0.24. False when the phone's motor can't
}

declare global {
  interface Window {
    FlipNative?: Bridge;
    flipUpdate?: (s: UpdateState) => void;
    flipBack?: () => boolean;
    flipInsets?: (top: number, bottom: number) => void;
    flipPause?: (paused: boolean) => void;
  }
}

export const bridge = (): Bridge | undefined => window.FlipNative;
export const appVersion = (): string => bridge()?.version() ?? '';
