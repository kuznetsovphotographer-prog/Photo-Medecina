import { useEffect, useId, useRef, useState, type SubmitEvent } from 'react';
import { getCountryCallingCode, type CountryCode } from 'libphonenumber-js/min';
import ContactIcon from './ContactIcon';
import {
  buildLeadPayload, CONTACT_METHODS, createSubmissionId, formatPhoneInput,
  LEAD_CONSENT_URL, LEAD_PACKAGES, LEAD_PRIVACY_URL, LEAD_SUCCESS_KEY,
  submitLead, validateLeadPayload, type ContactMethod, type LeadErrors, type LeadMode, type PackageKey,
} from '../lib/lead';
import '../styles/lead.css';

export interface LeadFormProps {
  mode?: LeadMode;
  initialPackage?: PackageKey;
  onSuccess?: () => void;
}

const placeholders: Partial<Record<CountryCode, string>> = {
  RU: '(999) 123-45-67', KZ: '(701) 123-45-67', BY: '29 123-45-67',
  US: '(201) 555-0123', CA: '(201) 555-0123', GB: '7400 123456',
  DE: '1512 3456789', FR: '6 12 34 56 78', AM: '77 123456', GE: '555 12 34 56',
};

export default function LeadForm({ mode = 'inline', initialPackage, onSuccess }: LeadFormProps) {
  const id = `lead-${useId().replace(/:/g, '')}`;
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [phoneCountry, setPhoneCountry] = useState<CountryCode>('RU');
  const [contactMethod, setContactMethod] = useState<ContactMethod>('phone');
  const [packageKey, setPackageKey] = useState<PackageKey>(initialPackage ?? 'minimal');
  const [consent, setConsent] = useState(false);
  const [consentAcceptedAt, setConsentAcceptedAt] = useState('');
  const [errors, setErrors] = useState<LeadErrors>({});
  const [submitError, setSubmitError] = useState('');
  const [busy, setBusy] = useState(false);
  const [successful, setSuccessful] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const requestRef = useRef<AbortController | null>(null);
  const submittingRef = useRef(false);
  const submissionIdRef = useRef('');

  useEffect(() => { if (initialPackage) setPackageKey(initialPackage); }, [initialPackage]);
  useEffect(() => () => requestRef.current?.abort(), []);

  const draft = {
    name, phone, phoneCountry, contactMethod, consent, consentAcceptedAt, mode,
    ...(initialPackage ? { packageKey } : {}),
  };
  const ready = Object.keys(validateLeadPayload(buildLeadPayload(draft, submissionIdRef.current || 'preview'))).length === 0;

  function clearError(field: keyof LeadErrors) {
    // A changed submission must never reuse the ID of an earlier failed attempt.
    submissionIdRef.current = '';
    setErrors((current) => ({ ...current, [field]: undefined }));
    setSubmitError('');
  }

  function changePhone(raw: string) {
    const formatted = formatPhoneInput(raw, phoneCountry);
    setPhone(formatted.phone);
    setPhoneCountry(formatted.country);
    clearError('contact');
  }

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submittingRef.current) return;
    let submissionId: string;
    try { submissionId = submissionIdRef.current || createSubmissionId(); }
    catch (error) { setSubmitError(error instanceof Error ? error.message : 'Не удалось подготовить заявку.'); return; }
    const payload = buildLeadPayload(draft, submissionId);
    const validation = validateLeadPayload(payload);
    setErrors(validation);
    setSubmitError('');
    const invalid = (['name', 'contact', 'consent'] as const).find((field) => validation[field]);
    if (invalid) {
      const field = formRef.current?.elements.namedItem(invalid);
      if (field instanceof HTMLElement) field.focus();
      return;
    }
    submissionIdRef.current = submissionId;
    submittingRef.current = true;
    setBusy(true);
    const request = new AbortController();
    requestRef.current = request;
    try {
      await submitLead(payload, { signal: request.signal });
      if (request.signal.aborted) return;
      try { sessionStorage.setItem(LEAD_SUCCESS_KEY, JSON.stringify({ status: 'success', mode: 'remote' })); } catch { /* Storage can be disabled. */ }
      setSuccessful(true);
      onSuccess?.();
      window.location.assign('/thankyou/');
    } catch {
      if (!request.signal.aborted) setSubmitError('Не удалось отправить заявку. Попробуйте отключить VPN и отправить её ещё раз.');
    } finally {
      submittingRef.current = false;
      if (!request.signal.aborted) setBusy(false);
    }
  }

  const errorFor = (field: keyof LeadErrors) => errors[field]
    ? <p className="lead-field-error" id={`${id}-${field}-error`}>{errors[field]}</p>
    : null;

  return (
    <form ref={formRef} className={`lead-form lead-form--${mode}`} aria-label={mode === 'inline' ? 'Консультация по съёмке' : 'Заявка на фотосъёмку'} aria-busy={busy} noValidate onSubmit={handleSubmit}>
      <div className="lead-fields">
        <div className="lead-field lead-field--name">
          <label className="lead-label" htmlFor={`${id}-name`}>Имя</label>
          <input id={`${id}-name`} className={`lead-input${errors.name ? ' lead-input--error' : ''}`} name="name" type="text" autoComplete="name" maxLength={100} placeholder="Как к вам обращаться?" value={name} disabled={busy} required aria-invalid={Boolean(errors.name)} aria-describedby={errors.name ? `${id}-name-error` : undefined}
            onChange={(event) => { setName(event.target.value); clearError('name'); }} />
          {errorFor('name')}
        </div>
        <div className="lead-field lead-field--phone">
          <label className="lead-label" htmlFor={`${id}-contact`}>Телефон</label>
          <div className={`lead-phone${errors.contact ? ' lead-phone--error' : ''}`}>
            <span className="lead-phone-prefix" aria-hidden="true">+{getCountryCallingCode(phoneCountry)}</span>
            <input id={`${id}-contact`} className="lead-phone-input" name="contact" type="tel" inputMode="tel" autoComplete="tel-national" aria-label={`Телефон, код +${getCountryCallingCode(phoneCountry)}`} placeholder={placeholders[phoneCountry] ?? 'Номер телефона'} value={phone} disabled={busy} required aria-invalid={Boolean(errors.contact)} aria-describedby={errors.contact ? `${id}-contact-error` : undefined} onChange={(event) => changePhone(event.target.value)} />
          </div>
          {errorFor('contact')}
        </div>
        <fieldset className="lead-field lead-field--methods">
          <legend className="lead-label">Как вам удобно связаться?</legend>
          <div className="lead-method-options">
            {CONTACT_METHODS.map((method) => <label className={`lead-method${contactMethod === method.value ? ' lead-method--selected' : ''}`} data-tooltip={`Выбрать ${method.label}`} key={method.value}>
              <input type="radio" name={`${id}-contactMethod`} value={method.value} checked={contactMethod === method.value} disabled={busy} onChange={() => { submissionIdRef.current = ''; setContactMethod(method.value); setSubmitError(''); }} />
              <ContactIcon type={method.value} size={18} className="lead-method-icon" />
              <span>{method.label}</span>
            </label>)}
          </div>
        </fieldset>
        {initialPackage && <div className="lead-field lead-field--package">
          <label className="lead-label" htmlFor={`${id}-package`}>Выбранный пакет</label>
          <select id={`${id}-package`} className="lead-select" value={packageKey} disabled={busy} onChange={(event) => { submissionIdRef.current = ''; setPackageKey(event.target.value as PackageKey); setSubmitError(''); }}>
            {Object.entries(LEAD_PACKAGES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </div>}
        <div className="lead-field lead-field--consent">
          <label className="lead-consent" htmlFor={`${id}-consent`}>
            <input id={`${id}-consent`} name="consent" type="checkbox" checked={consent} disabled={busy} required aria-invalid={Boolean(errors.consent)} aria-describedby={errors.consent ? `${id}-consent-error` : undefined} onChange={(event) => {
              const checked = event.target.checked;
              setConsent(checked);
              setConsentAcceptedAt(checked ? new Date().toISOString() : '');
              if (!checked) submissionIdRef.current = '';
              clearError('consent');
            }} />
            <span>Я ознакомился(лась) с <a href={LEAD_PRIVACY_URL}>политикой обработки персональных данных</a> и даю отдельное <a href={LEAD_CONSENT_URL}>согласие на обработку персональных данных</a>.</span>
          </label>
          {errorFor('consent')}
        </div>
      </div>
      {Object.values(errors).some(Boolean) && <div className="lead-error-summary" role="alert">
        Проверьте отмеченные поля формы.
      </div>}
      <button className="lead-submit" type="submit" data-ready={ready} disabled={!consent || busy || successful} aria-describedby={`${id}-vpn-note`}>
        <span className="lead-submit-label">{busy ? <><span className="lead-spinner" aria-hidden="true" />Отправка…</> : submitError ? 'Попробовать ещё раз' : mode === 'inline' ? 'Получить консультацию' : 'Заказать съёмку'}</span>
        {!busy && <svg className="lead-submit-arrow" width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6" stroke="currentColor" strokeWidth="1.6" /></svg>}
      </button>
      <p className="lead-vpn-note" id={`${id}-vpn-note`}>* Перед отправкой заявки отключите VPN.</p>
      {submitError && <p className="lead-submit-error" role="alert">{submitError}</p>}
      <p className="lead-response-note">Свяжусь с вами в течение рабочего дня удобным для вас способом.</p>
      <span className="lead-sr-only" role="status" aria-live="polite">{successful ? 'Контакты отправлены. Спасибо за обращение.' : busy ? 'Отправляем заявку.' : ''}</span>
      <noscript><p className="lead-no-script">Для отправки формы включите JavaScript или свяжитесь со мной по телефону <a href="tel:+79658502552">+7 965 850-25-52</a>.</p></noscript>
    </form>
  );
}
