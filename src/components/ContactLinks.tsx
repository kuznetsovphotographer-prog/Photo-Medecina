import { useId, useState, type MouseEvent } from 'react';
import ContactIcon from './ContactIcon';
import '../styles/lead.css';

export { ContactIcon };

export interface ContactLinksProps { compact?: boolean }

export const CONTACT_MESSAGE = 'Здравствуйте! Хочу заказать фотосъёмку клиники или врачей. Подскажите, пожалуйста, какие даты у вас свободны?';
const message = encodeURIComponent(CONTACT_MESSAGE);
export const contacts = [
  { type: 'phone', label: '+7 965 850-25-52', title: 'Позвонить', href: 'tel:+79658502552' },
  { type: 'whatsapp', label: 'WhatsApp', title: 'Написать в WhatsApp', href: `https://wa.me/79658502552?text=${message}` },
  { type: 'telegram', label: 'Telegram', title: 'Написать в Telegram', href: `https://t.me/alkruze?text=${message}` },
  { type: 'max', label: 'Max', title: 'Написать в Max', href: 'https://max.ru/u/f9LHodD0cOKoyN6PJvJLjSy2zglOE6WkcZGM89SzNGKQwxVPvpT2o9Dzs64' },
  { type: 'email', label: 'thealexmay@yandex.ru', title: 'Написать на почту', href: 'mailto:thealexmay@yandex.ru' },
];

export default function ContactLinks({ compact = false }: ContactLinksProps) {
  const statusId = `lead-contact-status-${useId().replace(/:/g, '')}`;
  const [copyStatus, setCopyStatus] = useState('');
  const [copyFailed, setCopyFailed] = useState(false);

  function copyForMax(_event: MouseEvent<HTMLAnchorElement>) {
    // Do not prevent navigation: the contact remains usable without clipboard permission.
    if (!navigator.clipboard?.writeText) {
      setCopyFailed(true);
      setCopyStatus('Не удалось скопировать текст автоматически. Его можно скопировать ниже.');
      return;
    }
    navigator.clipboard.writeText(CONTACT_MESSAGE).then(() => {
      setCopyFailed(false);
      setCopyStatus('Текст скопирован. Вставьте его в чат Max.');
    }, () => {
      setCopyFailed(true);
      setCopyStatus('Не удалось скопировать текст автоматически. Его можно скопировать ниже.');
    });
  }

  return <div className={`lead-contacts${compact ? ' lead-contacts--compact' : ''}`}>
    <div className="lead-contact-links">
      {contacts.map((contact) => <a key={contact.type} className={`lead-contact lead-contact--${contact.type}`} href={contact.href} aria-label={compact ? contact.title : undefined} title={compact ? contact.title : undefined} target={contact.type === 'phone' || contact.type === 'email' ? undefined : '_blank'} rel={contact.type === 'phone' || contact.type === 'email' ? undefined : 'noopener noreferrer'} onClick={contact.type === 'max' ? copyForMax : undefined} aria-describedby={contact.type === 'max' && copyStatus ? statusId : undefined}>
        <ContactIcon type={contact.type} /><span className="lead-contact-label">{contact.label}</span>
      </a>)}
    </div>
    <p className="lead-contact-status" id={statusId} role="status" aria-live="polite">{copyStatus}</p>
    {copyFailed && <p className="lead-contact-fallback">{CONTACT_MESSAGE}</p>}
  </div>;
}
