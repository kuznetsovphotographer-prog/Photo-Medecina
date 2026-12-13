/** A calm repeating invitation, only while a format link is visible. */
export function initServiceLinks() {
  const links = [...document.querySelectorAll<HTMLElement>('.service-story-link')];
  if (!links.length) return;
  const mobile = matchMedia('(max-width: 767px)');
  const desktop = matchMedia('(min-width: 768px) and (pointer: fine)');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const visible = new Set<HTMLElement>();
  const offsets = new Map(links.map((link, index) => [link, index * 640]));
  const cycle = 5000;
  const interactions = new Map<HTMLElement, { animations: Animation[] }>();
  let observer: IntersectionObserver | undefined;

  function idleAnimations(link: HTMLElement) {
    return link.getAnimations({ subtree: true }).filter(animation => animation instanceof CSSAnimation);
  }
  function cancelInteraction(link: HTMLElement) {
    const state = interactions.get(link);
    interactions.delete(link);
    state?.animations.forEach(animation => animation.cancel());
    delete link.dataset.linkHover;
  }
  function parts(link: HTMLElement) {
    const blue = getComputedStyle(link.querySelector('svg')!).color;
    const ink = getComputedStyle(document.documentElement).getPropertyValue('--ink').trim() || '#000';
    return [
      { element: link.querySelector('.service-story-link-label')!, pseudoElement: undefined,
        rest: { transform: 'scale(1)', color: ink }, peak: { transform: 'scale(1.035)', color: blue } },
      { element: link.querySelector('svg')!, pseudoElement: undefined,
        rest: { transform: 'translate(0, 0) scale(1)' }, peak: { transform: 'translate(3px, -3px) scale(1.16)' } },
      { element: link, pseudoElement: '::after',
        rest: { transform: 'scaleX(.78)', backgroundColor: ink, opacity: .65 },
        peak: { transform: 'scaleX(1)', backgroundColor: blue, opacity: 1 } },
    ];
  }
  function snapshots(link: HTMLElement) {
    return parts(link).map(part => {
      const style = getComputedStyle(part.element, part.pseudoElement);
      return { transform: style.transform, color: style.color, backgroundColor: style.backgroundColor, opacity: style.opacity };
    });
  }
  function tween(link: HTMLElement, enlarged: boolean, duration: number, from: Keyframe[]) {
    return parts(link).map((part, index) => part.element.animate([from[index], enlarged ? part.peak : part.rest], {
      duration, easing: 'cubic-bezier(.22,.61,.36,1)', fill: 'forwards', pseudoElement: part.pseudoElement,
    }));
  }

  function play(link: HTMLElement) {
    // Join a page-age clock instead of restarting when scrolling into view.
    const phase = (performance.now() + offsets.get(link)!) % cycle;
    link.style.setProperty('--service-link-cue-delay', `${-phase}ms`);
    link.dataset.linkCue = 'playing';
    idleAnimations(link).forEach(animation => {
      animation.currentTime = 0;
      animation.play();
    });
  }

  function reset() {
    observer?.disconnect();
    observer = undefined;
    visible.clear();
    links.forEach(link => {
      cancelInteraction(link);
      delete link.dataset.linkCue;
      delete link.dataset.linkHover;
      link.style.removeProperty('--service-link-cue-delay');
    });
  }
  function sync() {
    reset();
    if ((!mobile.matches && !desktop.matches) || reducedMotion.matches) return;
    observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        const link = entry.target as HTMLElement;
        if (entry.isIntersecting && entry.intersectionRatio >= .65) {
          if (!visible.has(link)) {
            visible.add(link);
            if (!document.hidden && !interactions.has(link)) play(link);
          }
        } else {
          visible.delete(link);
          cancelInteraction(link);
          delete link.dataset.linkCue;
        }
      }
    }, { threshold: [.65], rootMargin: '0px 0px -32px 0px' });
    links.forEach(link => observer!.observe(link));
  }
  for (const link of links) {
    link.addEventListener('pointerdown', () => {
      cancelInteraction(link);
      delete link.dataset.linkCue;
    });
    link.addEventListener('pointerenter', event => {
      if (event.pointerType !== 'mouse' || !desktop.matches || reducedMotion.matches) return;
      if (!link.dataset.linkCue) play(link);
      idleAnimations(link).forEach(animation => animation.pause());
      const from = snapshots(link);
      cancelInteraction(link);
      link.dataset.linkHover = 'true';
      // A held hover is independent of the repeating idle invitation.
      interactions.set(link, { animations: tween(link, true, 580, from) });
    });
    link.addEventListener('pointerleave', () => {
      if (!link.dataset.linkHover) return;
      const from = snapshots(link);
      cancelInteraction(link);
      const state = { animations: tween(link, false, 800, from) };
      interactions.set(link, state);
      Promise.all(state.animations.map(animation => animation.finished)).then(() => {
        if (interactions.get(link) !== state || !visible.has(link) || document.hidden) return;
        play(link);
        // Keep the returned size until the next shared cycle starts; no jump
        // back into a half-finished idle pulse and no JavaScript timer.
        const remaining = cycle - (performance.now() + offsets.get(link)!) % cycle;
        const hold = parts(link).map(part => part.element.animate([part.rest, part.rest], {
          duration: remaining, pseudoElement: part.pseudoElement,
        }));
        state.animations.forEach(animation => animation.cancel());
        state.animations = hold;
        Promise.all(hold.map(animation => animation.finished)).then(() => {
          if (interactions.get(link) === state) cancelInteraction(link);
        }).catch(() => {});
      }).catch(() => {});
    });
  }
  document.addEventListener('visibilitychange', () => {
    visible.forEach(link => {
      if (document.hidden) {
        cancelInteraction(link);
        delete link.dataset.linkCue;
      }
      else play(link);
    });
  });
  mobile.addEventListener('change', sync);
  desktop.addEventListener('change', sync);
  reducedMotion.addEventListener('change', sync);
  sync();
}
