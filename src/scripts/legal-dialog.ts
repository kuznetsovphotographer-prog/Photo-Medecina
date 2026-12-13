const dialog = document.querySelector<HTMLDialogElement>('.legal-dialog');

if (dialog && typeof dialog.showModal === 'function') {
  const modal = dialog;
  const body = modal.querySelector<HTMLElement>('.legal-dialog-body')!;
  const title = modal.querySelector<HTMLElement>('#legal-dialog-title')!;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  type Kind = 'privacy' | 'consent';
  const loadDocuments = () => import('../data/legal-documents.json');
  let documents: ReturnType<typeof loadDocuments> | undefined;
  let trigger: HTMLElement | null = null, previousOverflow = '', request = 0;
  let opening: Animation | undefined;

  function finishClose() {
    ++request; opening?.cancel();
    document.body.style.overflow = document.querySelector('dialog[open]') ? 'hidden' : previousOverflow;
    const source = trigger; trigger = null;
    if (source?.isConnected && source.getClientRects().length && !source.closest('[hidden],[inert]')) source.focus({ preventScroll: true });
  }
  function dismiss() {
    if (!modal.open) return;
    modal.close(); finishClose();
  }

  async function show(kind: Kind, source?: HTMLElement) {
    const current = ++request;
    const firstOpen = !modal.open;
    if (firstOpen) {
      trigger = source ?? null;
      previousOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    title.textContent = kind === 'privacy' ? 'Политика обработки данных' : 'Согласие на обработку';
    modal.dataset.document = kind;
    modal.querySelectorAll<HTMLButtonElement>('[data-legal-kind]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.legalKind === kind)));
    body.setAttribute('aria-busy', 'true');
    body.innerHTML = '<p role="status">Загружаем документ…</p>';
    body.scrollTop = 0;
    if (firstOpen) {
      modal.showModal();
      title.focus({ preventScroll: true });
      if (!reduced.matches) opening = modal.animate([{ opacity: 0, transform: 'translateY(8px) scale(.985)' }, { opacity: 1, transform: 'none' }], { duration: 220, easing: 'cubic-bezier(.22,.61,.36,1)' });
    }
    try {
      // Load both documents only on first use; their local JSON is also used by the full pages.
      const data = (await (documents ??= loadDocuments())).default[kind];
      if (current !== request || !modal.open) return;
      const fragment = document.createDocumentFragment();
      const heading = document.createElement('h3'); heading.className = 'legal-dialog-document-title'; heading.textContent = data.title; fragment.append(heading);
      const edition = document.createElement('p'); edition.className = 'legal-dialog-edition'; edition.textContent = `Редакция от ${data.date} · Версия ${data.version}`; fragment.append(edition);
      for (const block of data.intro) {
        const paragraph = document.createElement('p'); paragraph.innerHTML = block.html; fragment.append(paragraph);
      }
      for (const section of data.sections) {
        const element = document.createElement('section'); element.className = 'legal-dialog-section';
        const heading = document.createElement('h3'); heading.textContent = section.title; element.append(heading);
        for (const block of section.blocks) {
          const item = document.createElement(block.tag === 'ul' ? 'ul' : 'p');
          // Trusted, repository-owned legal content; no user input is inserted as HTML.
          item.innerHTML = block.html; element.append(item);
        }
        fragment.append(element);
      }
      body.replaceChildren(fragment); body.scrollTop = 0;
    } catch {
      if (current !== request || !modal.open) return;
      documents = undefined;
      const message = document.createElement('p'); message.textContent = 'Не удалось загрузить документ. '; message.setAttribute('role', 'alert');
      const fallback = document.createElement('a'); fallback.href = `/${kind}/`; fallback.dataset.legalPage = ''; fallback.textContent = 'Открыть полную версию'; message.append(fallback); body.replaceChildren(message);
    } finally {
      if (current === request) body.removeAttribute('aria-busy');
    }
  }

  document.addEventListener('click', event => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || !(event.target instanceof Element)) return;
    const link = event.target.closest<HTMLAnchorElement>('a[href]');
    if (!link || link.hasAttribute('download') || link.hasAttribute('data-legal-page')) return;
    const url = new URL(link.href, location.href);
    if (url.hash) return;
    const match = url.origin === location.origin && url.pathname.match(/^\/(privacy|consent)\/?$/);
    if (!match) return;
    event.preventDefault();
    void show(match[1] as Kind, link);
  });
  modal.addEventListener('click', event => {
    if (!(event.target instanceof Element)) return;
    const tab = event.target.closest<HTMLButtonElement>('[data-legal-kind]');
    if (tab) { void show(tab.dataset.legalKind as Kind); return; }
    if (event.target.closest('[data-legal-close]')) { dismiss(); return; }
    if (event.target === modal) {
      const rect = modal.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dismiss();
    }
  });
  modal.addEventListener('keydown', event => {
    if (event.key !== 'Tab') return;
    const controls = Array.from(modal.querySelectorAll<HTMLElement>('a[href],button,[tabindex="0"]')).filter(element => element.getClientRects().length);
    const first = controls[0], last = controls.at(-1);
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
  });
  modal.addEventListener('cancel', event => { event.preventDefault(); dismiss(); });
  modal.addEventListener('close', () => { if (!modal.open && trigger) finishClose(); });
}
