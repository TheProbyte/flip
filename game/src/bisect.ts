// Temporary: holds the camera high up to test those skies on the test phone.
export function bisect(scene: any): void {
  const up = Number(import.meta.env.VITE_OFF ?? 0), follow = scene.follow.bind(scene);
  if (up) scene.follow = (y: number, ...a: unknown[]) => follow(y + up, ...a);
}
