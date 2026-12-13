/** Explicit touch feedback also works in browsers that delay the :active state. */
export {};
let pressed: HTMLElement | null = null;
let startX = 0, startY = 0, releaseTimer = 0;
function clearPressed() {
  clearTimeout(releaseTimer);
  pressed?.removeAttribute('data-preview-pressed');
  pressed = null;
}
document.addEventListener('pointerdown', event => {
  if (event.pointerType !== 'touch' || !(event.target instanceof Element)) return;
  clearPressed();
  pressed = event.target.closest<HTMLElement>('.service-story-photo,.project-photo,.related-card,.photo-link');
  if (!pressed) return;
  startX = event.clientX; startY = event.clientY;
  pressed.setAttribute('data-preview-pressed', '');
}, { passive: true });
document.addEventListener('pointermove', event => {
  if (pressed && Math.hypot(event.clientX - startX, event.clientY - startY) > 10) clearPressed();
}, { passive: true });
document.addEventListener('pointerup', () => { if (pressed) releaseTimer = window.setTimeout(clearPressed, 160); }, { passive: true });
document.addEventListener('pointercancel', clearPressed, { passive: true });
document.addEventListener('visibilitychange', clearPressed);
