/** Native details remain usable without JavaScript; enhancement adds reversible motion. */
export function initFaq() {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  document.querySelectorAll<HTMLDetailsElement>('[data-faq-item],[data-price-details],.legal-toc').forEach(details => {
    if (details.dataset.faqReady) return;
    const summary = details.querySelector<HTMLElement>('summary');
    const panel = details.querySelector<HTMLElement>('.faq-answer');
    const content = details.querySelector<HTMLElement>('.faq-answer-inner');
    if (!summary) return;

    function canToggle(event: MouseEvent) {
      const target = event.target;
      if (!(target instanceof Element) || target.closest('details') !== details || event.defaultPrevented) return false;
      if (target.closest('a,button,input,select,textarea,label,[role="button"],[contenteditable="true"]')) return false;
      const selection = window.getSelection();
      return summary!.contains(target) || !selection || selection.isCollapsed || (!details.contains(selection.anchorNode) && !details.contains(selection.focusNode));
    }

    if (!panel || !content) {
      // The legal contents menu keeps its native summary and working document links.
      if (!details.matches('.legal-toc')) return;
      details.dataset.faqReady = 'true';
      details.addEventListener('click', event => {
        if (!canToggle(event) || summary.contains(event.target as Node)) return;
        details.open = !details.open;
      });
      return;
    }

    details.dataset.faqReady = 'true';
    let targetOpen = details.open;
    let animation: Animation | null = null;

    function reflectState() {
      summary!.setAttribute('aria-expanded', String(targetOpen));
      panel!.setAttribute('aria-hidden', String(!targetOpen));
      details.dataset.faqOpen = String(targetOpen);
    }

    function settle() {
      animation?.cancel();
      animation = null;
      details.open = targetOpen;
      panel!.style.removeProperty('height');
      panel!.style.removeProperty('overflow');
      reflectState();
    }

    function setOpen(open: boolean) {
      // Read the current interpolated height before cancelling an interrupted transition.
      const from = details.open ? panel!.getBoundingClientRect().height : 0;
      animation?.cancel();
      animation = null;
      targetOpen = open;
      reflectState();

      if (reducedMotion.matches || typeof panel!.animate !== 'function') {
        settle();
        return;
      }

      panel!.style.height = `${from}px`;
      panel!.style.overflow = 'hidden';
      details.open = true;
      const to = open ? content!.getBoundingClientRect().height : 0;
      const next = panel!.animate(
        [{ height: `${from}px` }, { height: `${to}px` }],
        { duration: 420, easing: 'cubic-bezier(.22,.61,.36,1)', fill: 'both' },
      );
      animation = next;
      next.onfinish = () => {
        if (animation === next) settle();
      };
    }

    reflectState();
    details.addEventListener('click', event => {
      if (!canToggle(event)) return;
      event.preventDefault();
      setOpen(!targetOpen);
    });
    // Enter and Space produce a native summary click, preserving keyboard semantics.
    details.addEventListener('toggle', () => {
      if (!animation && details.open !== targetOpen) {
        targetOpen = details.open;
        reflectState();
      }
    });
    reducedMotion.addEventListener('change', () => {
      if (reducedMotion.matches && animation) settle();
    });
  });
}
