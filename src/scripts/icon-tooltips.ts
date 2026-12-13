/** One delegated tooltip handles static SVGs and controls created by React/dialogs. */
function installIconTooltips() {
  if (document.documentElement.dataset.iconTooltips) return;
  document.documentElement.dataset.iconTooltips = 'ready';
  const tooltip = document.createElement('div');
  tooltip.id = 'site-icon-tooltip';
  tooltip.className = 'icon-tooltip';
  tooltip.setAttribute('role', 'tooltip');
  const popovers = typeof tooltip.showPopover === 'function';
  if (popovers) tooltip.setAttribute('popover', 'manual');
  document.body.append(tooltip);

  const nativeTitles = new WeakMap<Element, string>();
  const controlSelector = 'button, a, summary, label, [role="button"]';
  let hovered: Element | null = null;
  let focused: Element | null = null;
  let active: Element | null = null;
  let dismissed: Element | null = null;
  let timer = 0;
  let pointerType = 'mouse';

  function ownTooltip(element: Element) {
    return [...element.children].some(child => child.classList.contains('control-tooltip'));
  }

  function hasVisibleText(element: Element) {
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode, parent = node.parentElement;
      if (!parent || !/[\p{L}\p{N}]/u.test(node.textContent || '') || parent.closest('svg,.control-tooltip,.photo-zoom,[aria-hidden="true"],[class*="sr-only"]')) continue;
      const box = parent.getBoundingClientRect();
      if (box.width <= 2 || box.height <= 2 || getComputedStyle(parent).visibility === 'hidden') continue;
      const range = document.createRange(); range.selectNode(node);
      if ([...range.getClientRects()].some(rect => rect.width > 2 && rect.height > 2)) return true;
    }
    return false;
  }

  function syncOwnTooltip(element: Element) {
    if (ownTooltip(element)) element.toggleAttribute('data-tooltip-suppressed', hasVisibleText(element));
  }

  function prepare(element: Element) {
    const icons = element.matches('[data-icon]') ? [element] : [...element.querySelectorAll('[data-icon]')];
    // SVG titles are the no-JavaScript fallback; prevent duplicate native bubbles after enhancement.
    icons.forEach(icon => icon.querySelectorAll(':scope > title').forEach(title => title.remove()));
    const controls = element.matches(controlSelector) ? [element] : [...element.querySelectorAll(controlSelector)];
    controls.forEach(control => {
      syncOwnTooltip(control);
      const title = control.getAttribute('title');
      if (title) {
        nativeTitles.set(control, title);
        control.removeAttribute('title');
      }
    });
  }

  function candidate(node: EventTarget | null): Element | null {
    if (!(node instanceof Element)) return null;
    if (node.closest('[data-tooltip-disabled]')) return null;
    const control = node.closest(controlSelector);
    if (control) {
      syncOwnTooltip(control);
      if (hasVisibleText(control)) return null;
      if (ownTooltip(control)) return null;
      if (control.hasAttribute('aria-label') || control.hasAttribute('aria-labelledby') ||
        control.querySelector('svg, [data-icon], .photo-zoom') || nativeTitles.has(control)) return control;
    }
    const icon = node.closest('[data-tooltip], [data-icon]');
    if (icon?.matches('[data-icon]') && icon.closest('.benefit,.process-grid article,.price-card-top,.price-details,.price-included,.price-expanded,.preparation-topic,.service-detail-heading')) return null;
    return icon;
  }

  const clean = (value: string | null | undefined) => (value || '').replace(/\s+/g, ' ').trim();

  function textWithoutIcons(element: Element) {
    const copy = element.cloneNode(true) as Element;
    copy.querySelectorAll('svg, .control-tooltip, [aria-hidden="true"]').forEach(child => child.remove());
    return clean(copy.textContent);
  }

  function label(element: Element): string {
    if (element.matches('summary')) {
      const expanded = element.getAttribute('aria-expanded');
      const open = expanded === null ? element.parentElement?.hasAttribute('open') : expanded === 'true';
      if (element.closest('[data-preparation-item]')) return open ? 'Скрыть подробности' : 'Показать подробности';
      return open ? 'Скрыть ответ' : 'Показать ответ';
    }
    if (element.matches('.photo-link, [data-gallery]')) return 'Открыть фотографию';
    const custom = clean(element.getAttribute('data-tooltip'));
    if (custom) return custom;
    const aria = clean(element.getAttribute('aria-label'));
    if (aria) return aria;
    if (element.matches('.lead-contact')) {
      if (element.matches('.lead-contact--phone')) return 'Позвонить Александру';
      if (element.matches('.lead-contact--email')) return 'Написать на почту';
      return 'Написать в ' + textWithoutIcons(element);
    }
    const labelledBy = element.getAttribute('aria-labelledby');
    if (labelledBy) {
      const joined = clean(labelledBy.split(/\s+/).map(id => document.getElementById(id)?.textContent || '').join(' '));
      if (joined) return joined;
    }
    if (element.matches('a[href="/"]')) return 'Вернуться на главную';
    if (element.matches('a[href="#main-content"]')) return 'Вернуться к началу страницы';
    if (element.matches(controlSelector)) {
      const visible = textWithoutIcons(element);
      if (visible) return visible;
      const title = clean(element.getAttribute('title') || nativeTitles.get(element));
      if (title) return title;
    }
    const context = element.closest('.benefit, .process-grid article, .detail-grid article, .service-card, .project-card, .project-fact, .service-gallery-title, .project-section-title, li');
    if (context) {
      const heading = context.querySelector('h2, h3, dt');
      const contextual = heading ? textWithoutIcons(heading) : textWithoutIcons(context);
      if (contextual) return contextual;
    }
    return clean(element.getAttribute('data-icon-label') || nativeTitles.get(element));
  }

  function describe(element: Element, add: boolean) {
    const ids = new Set((element.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean));
    if (add) ids.add(tooltip.id); else ids.delete(tooltip.id);
    if (ids.size) element.setAttribute('aria-describedby', [...ids].join(' '));
    else element.removeAttribute('aria-describedby');
  }

  function position() {
    if (!active) return;
    const box = active.getBoundingClientRect();
    const viewport = window.visualViewport;
    const leftEdge = (viewport?.offsetLeft || 0) + 12;
    const topEdge = (viewport?.offsetTop || 0) + 12;
    const rightEdge = leftEdge + (viewport?.width || innerWidth) - 24;
    const bottomEdge = topEdge + (viewport?.height || innerHeight) - 24;
    const rect = tooltip.getBoundingClientRect();
    const left = Math.max(leftEdge, Math.min(box.left + box.width / 2 - rect.width / 2, rightEdge - rect.width));
    let top = box.top - rect.height - 10;
    if (top < topEdge) top = box.bottom + 10;
    top = Math.max(topEdge, Math.min(top, bottomEdge - rect.height));
    tooltip.style.left = `${left}px`;
    tooltip.style.top = `${top}px`;
  }

  function hide() {
    clearTimeout(timer);
    if (active) describe(active, false);
    active = null;
    tooltip.removeAttribute('data-visible');
    if (popovers && tooltip.matches(':popover-open')) tooltip.hidePopover();
  }

  function show(element: Element | null) {
    if (!element || element === dismissed || !element.isConnected || ownTooltip(element) || !element.getClientRects().length || (element.matches(controlSelector) && hasVisibleText(element))) {
      hide(); return;
    }
    const explanation = label(element);
    if (!explanation) { hide(); return; }
    if (active !== element) {
      if (active) describe(active, false);
      active = element;
      describe(element, true);
    }
    if (tooltip.textContent !== explanation) tooltip.textContent = explanation;
    tooltip.setAttribute('data-visible', '');
    if (popovers && !tooltip.matches(':popover-open')) tooltip.showPopover();
    position();
  }

  function schedule(element: Element | null, delay = 220) {
    clearTimeout(timer);
    if (active && active !== element) hide();
    if (!element) return;
    if (active === element) show(element);
    else timer = window.setTimeout(() => show(element), delay);
  }

  document.addEventListener('pointerover', event => {
    if (event.pointerType === 'touch') return;
    const next = candidate(event.target);
    if (next === hovered) return;
    hovered = next;
    if (dismissed !== next) dismissed = null;
    schedule(next || focused);
  });
  document.addEventListener('pointerout', event => {
    if (!hovered || (event.relatedTarget instanceof Node && hovered.contains(event.relatedTarget))) return;
    hovered = null;
    dismissed = null;
    schedule(focused, 0);
  });
  document.addEventListener('pointerdown', event => {
    pointerType = event.pointerType;
    if (event.pointerType === 'touch') hide();
  }, { passive: true });
  document.addEventListener('focusin', event => {
    const next = candidate(event.target);
    focused = next && !next.hasAttribute('data-returned-focus') &&
      (pointerType === 'keyboard' || next.matches(':focus-visible')) ? next : null;
    if (focused) { dismissed = null; schedule(focused, 0); }
  });
  document.addEventListener('focusout', event => {
    if (focused && event.target instanceof Node && focused.contains(event.target)) focused = null;
    schedule(hovered, 0);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Tab') pointerType = 'keyboard';
    if (event.key === 'Escape') { dismissed = active; hide(); }
  }, true);
  document.addEventListener('scroll', () => { if (active) hide(); }, { passive: true, capture: true });
  window.addEventListener('resize', position);
  window.addEventListener('resize', () => document.querySelectorAll('.has-tooltip').forEach(syncOwnTooltip), { passive: true });
  window.visualViewport?.addEventListener('resize', position);
  window.visualViewport?.addEventListener('scroll', position);
  document.addEventListener('fullscreenchange', () => {
    if (!active) return;
    if (popovers && tooltip.matches(':popover-open')) { tooltip.hidePopover(); tooltip.showPopover(); }
    position();
  });

  prepare(document.body);
  new MutationObserver(records => {
    for (const record of records) {
      if (record.type === 'childList') record.addedNodes.forEach(node => { if (node instanceof Element) prepare(node); });
      else if (record.target instanceof Element && record.attributeName === 'title') prepare(record.target);
    }
    if (active) show(active);
  }).observe(document.body, { childList: true, subtree: true, attributes: true,
    attributeFilter: ['title', 'data-tooltip', 'aria-label', 'aria-expanded', 'aria-pressed', 'open'] });
}

installIconTooltips();
