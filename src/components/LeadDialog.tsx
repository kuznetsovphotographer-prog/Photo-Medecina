import { useEffect, useId, useRef, useState, type MouseEvent } from 'react';
import LeadForm from './LeadForm';
import type { PackageKey } from '../lib/lead';
import '../styles/lead.css';

export default function LeadDialog() {
  const titleId = `lead-dialog-${useId().replace(/:/g, '')}`;
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const [initialPackage, setInitialPackage] = useState<PackageKey>();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || typeof dialog.showModal !== 'function') return;
    function onDocumentClick(event: globalThis.MouseEvent) {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || !(event.target instanceof Element)) return;
      const trigger = event.target.closest<HTMLElement>('a[data-lead], a[href="#zayavka"], button[data-lead]');
      if (!trigger || trigger.hasAttribute('disabled')) return;
      event.preventDefault();
      triggerRef.current = trigger;
      const key = trigger.dataset.package;
      setInitialPackage(key === 'minimal' || key === 'base' || key === 'full' ? key : undefined);
      setOpen(true);
      if (!dialog?.open) dialog?.showModal();
      requestAnimationFrame(() => dialog?.querySelector<HTMLInputElement>('input[name="name"]')?.focus());
    }
    function onDocumentKeyDown(event: KeyboardEvent) {
      if (!dialog?.open || event.key !== 'Tab' || document.querySelector('.legal-dialog[open]')) return;
      const focusable = Array.from(dialog.querySelectorAll<HTMLElement>(
        'a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])',
      )).filter((element) => element.tabIndex >= 0 && !element.closest('[hidden],[inert]') && element.getClientRects().length > 0);
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) { event.preventDefault(); dialog.focus(); return; }
      const active = document.activeElement;
      if (!dialog.contains(active) || active === dialog || (event.shiftKey && active === first)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    }
    document.addEventListener('click', onDocumentClick);
    document.addEventListener('keydown', onDocumentKeyDown, true);
    return () => {
      document.removeEventListener('click', onDocumentClick);
      document.removeEventListener('keydown', onDocumentKeyDown, true);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = previous; };
  }, [open]);

  function close() { dialogRef.current?.close(); }
  function onClose() {
    setOpen(false);
    const trigger = triggerRef.current;
    const target = trigger?.isConnected && trigger.getClientRects().length && !trigger.closest('[hidden],[inert]')
      ? trigger
      : document.querySelector<HTMLElement>('.floating-controls.is-visible .floating-contact, .site-header:not([inert]) .header-cta');
    target?.focus({ preventScroll: true });
  }
  function onBackdropClick(event: MouseEvent<HTMLDialogElement>) {
    if (event.target !== event.currentTarget) return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) close();
  }

  return <dialog ref={dialogRef} className="lead-dialog" aria-labelledby={titleId} onClose={onClose} onClick={onBackdropClick}>
    <div className="lead-dialog-panel">
      <button className="lead-dialog-close" type="button" aria-label="Закрыть форму заявки" onClick={close}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" stroke="currentColor" strokeWidth="1.5" /></svg>
      </button>
      <p className="lead-dialog-eyebrow">Заказать съёмку</p>
      <h2 className="lead-dialog-title" id={titleId}>Покажем вашу<br />клинику в деле.</h2>
      <p className="lead-dialog-description">Оставьте контакты — я свяжусь с вами в течение рабочего дня, уточню задачу и рассчитаю стоимость.</p>
      {open && <LeadForm key={initialPackage ?? 'general'} mode="modal" initialPackage={initialPackage} />}
    </div>
  </dialog>;
}
