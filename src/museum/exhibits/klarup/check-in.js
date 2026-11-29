// One playhead for the gallery sculpture and its interactive study, in seconds.
export const CHECK_IN_SECONDS = 4.3;

export function checkInAt(seconds) {
  const t = Math.max(0, Math.min(1, seconds / CHECK_IN_SECONDS));
  const phase = t < 0.3 ? 0 : t < 0.7 ? 1 : 2;
  let returned = 0;
  while (returned < 4 && t >= 0.7 + returned * 0.08) returned++;
  return {
    phase,
    travel: Math.max(0, Math.min(1, (t - 0.3) / 0.4)),
    returned,
  };
}
