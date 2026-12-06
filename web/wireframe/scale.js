// The scale that shows the whole screen inside the pane; never above 1, never zero.
export function fitScale(size, avail) {
  const k = Math.min(1, avail.w / size.w, avail.h / size.h);
  return Number.isFinite(k) && k > 0 ? k : 0.05;
}
