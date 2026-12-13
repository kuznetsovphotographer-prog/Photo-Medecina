type SwipeOptions = {
  canStart: () => boolean;
  canSwipe: () => boolean;
  tap: () => void;
  preview: (step: number) => HTMLImageElement;
  commit: (step: number) => Promise<void>;
  waiting: (waiting: boolean) => void;
};

/** One current frame and one adjacent frame; all motion stays on the compositor. */
export function enableGallerySwipe(stage: HTMLElement, image: HTMLImageElement, options: SwipeOptions, signal: AbortSignal) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let gesture: { id: number; x: number; y: number; dx: number; width: number; time: number; velocity: number; horizontal: boolean; onImage: boolean } | null = null;
  let preview: HTMLImageElement | null = null;
  let direction = 0, sequence = 0, frame = 0, settling = false;
  let work = new AbortController();
  let animations: Animation[] = [];
  const translate = (x: number) => `translate3d(${x}px,0,0)`;

  function reset() {
    sequence++;
    work.abort(); work = new AbortController();
    cancelAnimationFrame(frame); frame = 0;
    animations.forEach(animation => animation.cancel()); animations = [];
    preview?.remove(); preview = null;
    image.style.removeProperty('transform');
    delete stage.dataset.swiping;
    gesture = null; direction = 0; settling = false;
    options.waiting(false);
  }
  function prepare(step: number) {
    if (direction === step && preview) return;
    preview?.remove();
    direction = step;
    preview = options.preview(step);
    preview.className = 'gallery-viewer-swipe-preview';
    preview.alt = ''; preview.draggable = false;
    preview.setAttribute('aria-hidden', 'true');
    const incoming = preview;
    incoming.style.visibility = incoming.complete && incoming.naturalWidth ? 'visible' : 'hidden';
    incoming.addEventListener('load', () => { incoming.style.visibility = 'visible'; }, { signal: work.signal, once: true });
    stage.append(preview);
  }
  function paint() {
    frame = 0;
    if (!gesture?.horizontal || reduced.matches) return;
    const step = gesture.dx < 0 ? 1 : -1;
    prepare(step);
    image.style.transform = translate(gesture.dx);
    preview!.style.transform = translate(step * (gesture.width + 16) + gesture.dx);
  }
  async function animateTo(to: number, width: number, duration: number) {
    const from = gesture?.dx || 0;
    const frames = (start: number, end: number) => [{ transform: translate(start) }, { transform: translate(end) }];
    const timing = { duration, easing: 'cubic-bezier(.22,.61,.36,1)', fill: 'both' as const };
    const outgoing = image.animate(frames(from, to), timing);
    const incoming = preview?.animate(frames(direction * (width + 16) + from, direction * (width + 16) + to), timing);
    animations = incoming ? [outgoing, incoming] : [outgoing];
    await Promise.allSettled(animations.map(animation => animation.finished));
  }
  function waitForPreview(target: HTMLImageElement, abort: AbortSignal): Promise<boolean> {
    if (target.complete) return Promise.resolve(target.naturalWidth > 0);
    return new Promise(resolve => {
      const finish = (ready: boolean) => {
        clearTimeout(timeout);
        target.removeEventListener('load', loaded); target.removeEventListener('error', failed);
        abort.removeEventListener('abort', failed);
        resolve(ready);
      };
      const loaded = () => finish(true), failed = () => finish(false);
      const timeout = window.setTimeout(failed, 6000);
      target.addEventListener('load', loaded, { once: true }); target.addEventListener('error', failed, { once: true });
      abort.addEventListener('abort', failed, { once: true });
      if (abort.aborted) failed();
    });
  }
  async function release(commit: boolean) {
    if (!gesture) return;
    const current = ++sequence, width = gesture.width;
    const step = gesture.dx < 0 ? 1 : -1;
    settling = true; stage.dataset.swiping = 'settling';
    cancelAnimationFrame(frame); frame = 0;
    try {
      if (reduced.matches) {
        if (commit) await options.commit(step);
        return;
      }
      paint();
      if (commit && preview) {
        if (!preview.complete) options.waiting(true);
        const ready = await waitForPreview(preview, work.signal);
        if (current !== sequence) return;
        options.waiting(false);
        if (ready) {
          // decode() resolves from the adjacent-frame cache in the common case.
          await preview.decode().catch(() => {});
          if (current !== sequence) return;
          await animateTo(-step * (width + 16), width, 340);
        } else {
          // On a slow or failed request keep the old frame visible until normal loading takes over.
          await animateTo(0, width, 240);
        }
        if (current !== sequence) return;
        await options.commit(step);
      } else {
        await animateTo(0, width, 280);
      }
    } finally {
      if (current === sequence) reset();
    }
  }
  stage.addEventListener('touchstart', event => {
    if (event.touches.length !== 1 || (event.target instanceof Element && event.target.closest('button,a')) || (window.visualViewport?.scale || 1) > 1.01) { reset(); return; }
    if (settling || !options.canStart()) return;
    reset();
    const touch = event.touches[0];
    gesture = { id: touch.identifier, x: touch.clientX, y: touch.clientY, dx: 0, width: stage.clientWidth, time: event.timeStamp, velocity: 0, horizontal: false, onImage: event.target === image };
  }, { signal, passive: true });
  stage.addEventListener('touchmove', event => {
    if (!gesture || settling) return;
    if (event.touches.length !== 1) { reset(); return; }
    const touch = Array.from(event.touches).find(item => item.identifier === gesture!.id);
    if (!touch) return;
    const dx = touch.clientX - gesture.x, dy = touch.clientY - gesture.y;
    if (!gesture.horizontal) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 8) return;
      if (!options.canSwipe() || Math.abs(dx) < Math.abs(dy) * 1.2) { reset(); return; }
      gesture.horizontal = true; stage.dataset.swiping = 'dragging';
    }
    if (event.cancelable) event.preventDefault();
    const next = Math.max(-gesture.width, Math.min(gesture.width, dx));
    gesture.velocity = (next - gesture.dx) / Math.max(1, event.timeStamp - gesture.time);
    gesture.dx = next; gesture.time = event.timeStamp;
    if (!frame) frame = requestAnimationFrame(paint);
  }, { signal, passive: false });
  stage.addEventListener('touchend', event => {
    if (!gesture || settling) return;
    const touch = Array.from(event.changedTouches).find(item => item.identifier === gesture!.id);
    if (!touch) return;
    if (!gesture.horizontal) {
      const tappedImage = gesture.onImage && event.touches.length === 0 && event.timeStamp - gesture.time < 500 &&
        Math.max(Math.abs(touch.clientX - gesture.x), Math.abs(touch.clientY - gesture.y)) < 8;
      reset();
      if (tappedImage) options.tap();
      return;
    }
    const distance = Math.abs(gesture.dx);
    const flick = event.timeStamp - gesture.time < 100 && Math.abs(gesture.velocity) > .5 && gesture.velocity * gesture.dx > 0 && distance > 24;
    void release(distance > Math.min(80, gesture.width * .22) || flick);
  }, { signal, passive: true });
  stage.addEventListener('touchcancel', reset, { signal, passive: true });
  window.addEventListener('resize', reset, { signal, passive: true });
  reduced.addEventListener('change', reset, { signal });
  document.addEventListener('visibilitychange', () => { if (document.hidden) reset(); }, { signal });
  signal.addEventListener('abort', reset, { once: true });
  return { reset };
}
