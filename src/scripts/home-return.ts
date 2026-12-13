// Keep the entry point on the homepage through any number of inner pages.
const ORIGIN_KEY = 'medicina.home-origin.v1';
const RETURN_KEY = 'medicina.home-return.v1';
const MAX_AGE = 12 * 60 * 60 * 1000;

interface HomeOrigin {
  url: string;
  x: number;
  y: number;
  linkHref: string;
  linkIndex: number;
  linkTop: number;
  savedAt: number;
}

const isHome = () => location.pathname === '/';
const isInner = (url: URL) => url.origin === location.origin && /^\/(proekty|uslugi)\//.test(url.pathname);

function readOrigin(key = ORIGIN_KEY): HomeOrigin | null {
  try {
    const value = JSON.parse(sessionStorage.getItem(key) || 'null') as HomeOrigin | null;
    if (!value || !Number.isFinite(value.x) || !Number.isFinite(value.y) || !Number.isFinite(value.linkTop) || !Number.isInteger(value.linkIndex) || value.linkIndex < 0 || typeof value.linkHref !== 'string' || !Number.isFinite(value.savedAt) || Date.now() - value.savedAt > MAX_AGE) return null;
    const url = new URL(value.url, location.origin);
    return url.origin === location.origin && url.pathname === '/' ? value : null;
  } catch { return null; }
}

function matchingLinks(href: string) {
  return Array.from(document.querySelectorAll<HTMLAnchorElement>('main a[href]')).filter(link => link.getAttribute('href') === href);
}

function rememberEntry(link: HTMLAnchorElement) {
  const href = link.getAttribute('href') || '';
  const origin: HomeOrigin = {
    url: location.pathname + location.search + location.hash,
    x: scrollX,
    y: scrollY,
    linkHref: href,
    linkIndex: Math.max(0, matchingLinks(href).indexOf(link)),
    linkTop: link.getBoundingClientRect().top,
    savedAt: Date.now(),
  };
  try { sessionStorage.setItem(ORIGIN_KEY, JSON.stringify(origin)); } catch { /* The ordinary anchor still works without storage. */ }
}

function prepareReturnLinks() {
  if (isHome()) return;
  const origin = readOrigin();
  const fallback = location.pathname.startsWith('/proekty/') ? '/#serii' : '/#uslugi';
  document.querySelectorAll<HTMLAnchorElement>('[data-home-return]').forEach(link => { link.href = origin?.url || fallback; });
}

function restoreEntry() {
  if (!isHome()) return;
  const origin = readOrigin(RETURN_KEY);
  try { sessionStorage.removeItem(RETURN_KEY); } catch { /* Storage may be disabled. */ }
  if (!origin) return;

  // Disable CSS smooth scrolling only during restoration, including late font layout.
  const root = document.documentElement;
  const oldBehavior = root.style.scrollBehavior;
  const oldRestoration = history.scrollRestoration;
  root.style.scrollBehavior = 'auto';
  history.scrollRestoration = 'manual';
  let cancelled = false;
  let timer = 0;
  const stopEvents = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;
  const sourceLink = () => matchingLinks(origin.linkHref)[origin.linkIndex];
  const restore = () => {
    if (cancelled) return;
    const link = sourceLink();
    const top = link ? scrollY + link.getBoundingClientRect().top - origin.linkTop : origin.y;
    window.scrollTo({ left: origin.x, top: Math.max(0, top), behavior: 'instant' });
  };
  const finish = () => {
    if (cancelled) return;
    restore();
    const link = sourceLink();
    if (link) {
      link.dataset.returnedFocus = '';
      link.focus({ preventScroll: true });
    }
    cancel();
  };
  const cancel = () => {
    cancelled = true;
    clearTimeout(timer);
    root.style.scrollBehavior = oldBehavior;
    history.scrollRestoration = oldRestoration;
    stopEvents.forEach(type => window.removeEventListener(type, cancel));
  };
  stopEvents.forEach(type => window.addEventListener(type, cancel, { passive: true, once: true }));
  restore();
  requestAnimationFrame(() => { restore(); requestAnimationFrame(restore); });
  // All photos have intrinsic sizes; fonts are the remaining possible layout shift.
  document.fonts.ready.then(() => requestAnimationFrame(finish));
  timer = window.setTimeout(finish, 1500);
}

document.addEventListener('click', event => {
  if (!(event.target instanceof Element)) return;
  const link = event.target.closest<HTMLAnchorElement>('a[href]');
  if (!link) return;
  if (link.hasAttribute('data-home-return')) {
    if (isHome()) {
      const viewer = link.closest<HTMLDialogElement>('dialog[data-gallery-viewer]');
      if (viewer?.open && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
        event.preventDefault();
        viewer.querySelector<HTMLButtonElement>('[data-viewer-close]')?.click();
      }
      return;
    }
    const origin = readOrigin();
    if (origin) {
      link.href = origin.url;
      try { sessionStorage.setItem(RETURN_KEY, JSON.stringify(origin)); } catch { /* Fall back to the homepage URL. */ }
    }
    return;
  }
  if (isHome() && isInner(new URL(link.href))) rememberEntry(link);
}, { capture: true });

document.addEventListener('auxclick', event => {
  if (!isHome() || event.button !== 1 || !(event.target instanceof Element)) return;
  const link = event.target.closest<HTMLAnchorElement>('a[href]');
  if (link && isInner(new URL(link.href))) rememberEntry(link);
}, { capture: true });

prepareReturnLinks();
restoreEntry();
// Restoring the entry point should not look like selecting or highlighting a card.
// A real keyboard/pointer action restores the normal focus feedback immediately.
const clearReturnedFocus = () => document.querySelectorAll<HTMLElement>('[data-returned-focus]').forEach(link => { delete link.dataset.returnedFocus; });
document.addEventListener('keydown', clearReturnedFocus, { capture: true });
document.addEventListener('pointerdown', clearReturnedFocus, { capture: true, passive: true });
window.addEventListener('pageshow', event => {
  prepareReturnLinks();
  if (event.persisted) restoreEntry();
});
