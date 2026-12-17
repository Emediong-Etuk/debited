import { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import type { CaseRecord } from '../state/caseModel';
import { buildComplaint, buildMailto, emailAsText, type CaseInput, type Email } from '../core/complaint';
import { formatDuration, formatWhen, parseNaira, formatNaira } from '../core/format';
import { CREDIT_WINDOW, REVERSAL_WINDOW } from '../core/deadlines';
import { buildIcs, complaintReminders } from '../core/ics';
import { channelOf, contactFor, type Contact } from '../data/contacts';
import { ruleById } from '../data/rules';
import { BankSelect } from './BankSelect';

export function toCaseInput(c: CaseRecord): CaseInput {
  const contact = contactFor(c.complaintBankCode);
  return {
    side: c.side ?? 'sender',
    sessionId: c.sessionId && c.confirmed && c.source !== 'manual' ? c.sessionId : undefined,
    reference: c.reference,
    sentAt: c.sentAt,
    sendingBank: c.sendingName,
    complaintBank: c.complaintBankName ?? '',
    complaintEmail: contact?.email,
    amountKobo: c.amountKobo,
    counterpartyName: c.counterpartyName,
    accountNumber: c.accountNumber,
    customerName: c.customerName,
    trackingNumber: c.events.trackingNumber,
    complaintSentAt: c.events.complaintSentAt,
    sample: c.sample,
  };
}

export function toLine(channel: ReturnType<typeof channelOf>, bank: string): string {
  if (channel === 'form') return `${bank}'s complaint form`;
  if (channel === 'in-app') return `${bank}, in its app`;
  return `${bank}, through its app or website`;
}

export function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

interface SendProps {
  email: Email;
  sample: boolean;
  receipt?: File | undefined;
  label: string;
}

/** Open in email, Share with receipt, Copy. The app never sends anything itself. */
export function SendActions({ email, sample, receipt, label }: SendProps) {
  const [msg, setMsg] = useState<string>();
  const mailto = buildMailto(email);
  const text = emailAsText(email);
  const canShareFile = !!receipt && typeof navigator.canShare === 'function' && navigator.canShare({ files: [receipt] });
  const sampleBlock = () => setMsg('This is a sample, so nothing opens. With your own receipt, this opens your email app with the complaint filled in.');

  return (
    <>
      <div className="row">
        {sample ? (
          <button type="button" className="btn primary" onClick={sampleBlock}>
            Open in email
          </button>
        ) : (
          <a className="btn primary" href={mailto.url} onClick={() => setMsg(mailto.shortened ? 'The email was shortened to fit. Use Copy to get the full text.' : 'Attach your receipt before you send: email links cannot attach files.')}>
            Open in email
          </a>
        )}
        {typeof navigator.share === 'function' && (
          <button
            type="button"
            className="btn"
            onClick={async () => {
              if (sample) return sampleBlock();
              try {
                await navigator.share({ title: email.subject, text, ...(canShareFile && receipt ? { files: [receipt] } : {}) });
              } catch {
                /* user closed the share sheet */
              }
            }}
          >
            {canShareFile ? 'Share with receipt' : 'Share'}
          </button>
        )}
        <button
          type="button"
          className="btn"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(text);
              setMsg(`${label} copied. Paste it into your bank's app or email.`);
            } catch {
              setMsg('Copy did not work here. Select the text above and copy it.');
            }
          }}
        >
          Copy
        </button>
      </div>
      {msg && (
        <p className="fine" role="status" style={{ marginTop: 8 }}>
          {msg}
        </p>
      )}
    </>
  );
}

/**
 * Where the complaint goes, with the page it was read on and when. Nothing here is guessed: with no verified
 * channel, the user is sent to the institution's own app.
 */
export function ChannelNote({ contact, name, text, sample }: { contact: Contact | undefined; name: string; text: string; sample: boolean }) {
  const [msg, setMsg] = useState<string>();
  const channel = channelOf(contact);
  if (!contact || channel === 'none')
    return (
      <p className="warn">
        We have not yet checked a complaint email or form for {name} on its own website, so we will not guess one. Send this through the complaint or help option in your bank's app, or through a contact you found on the bank's own website.
      </p>
    );
  const source = (
    <>
      <a href={contact.sourceUrl} target="_blank" rel="noreferrer noopener">
        {name}'s own website
      </a>
      , checked {contact.checked}.
    </>
  );
  return (
    <>
      {channel === 'email' && <p className="source">Address from {source}</p>}
      {channel === 'form' && <p className="source">Complaint form from {source}</p>}
      {channel === 'in-app' && (
        <p className="warn">
          {name} takes complaints in its app, according to {source} Copy this and paste it into the app's complaint or chat option.
        </p>
      )}
      {contact.formUrl && (
        <div className="row" style={{ marginBottom: 8 }}>
          <a
            className={channel === 'form' ? 'btn primary' : 'btn'}
            href={contact.formUrl}
            target="_blank"
            rel="noreferrer noopener"
            onClick={async (e) => {
              if (sample) {
                e.preventDefault();
                return setMsg('This is a sample, so nothing opens. With your own case, this copies the complaint and opens the form.');
              }
              try {
                await navigator.clipboard.writeText(text);
                setMsg("Complaint copied. Paste it into the form's message box.");
              } catch {
                setMsg('Copy did not work here. Select the complaint above and copy it before you fill in the form.');
              }
            }}
          >
            Copy, then open {name}'s form
          </a>
        </div>
      )}
      {msg && (
        <p className="fine" role="status">
          {msg}
        </p>
      )}
    </>
  );
}

interface Props {
  c: CaseRecord;
  now: number;
  receipt?: File | undefined;
  onChange: (patch: Partial<CaseRecord>) => void;
  onSent: () => void;
  onUnsend: () => void;
}

export function PinkSheet({ c, now, receipt, onChange, onSent, onUnsend }: Props) {
  const reduce = useReducedMotion() ?? false;
  const [amountText, setAmountText] = useState(c.amountKobo !== undefined ? formatNaira(c.amountKobo) : '');
  const side = c.side ?? 'sender';
  const rule = ruleById(side === 'sender' ? 'nip-reversal-24h' : 'nip-credit-4min');
  const email = buildComplaint(toCaseInput(c), rule, now);
  const windowEnds = c.sentAt + (side === 'sender' ? REVERSAL_WINDOW : CREDIT_WINDOW);
  const windowOpen = now >= c.sentAt && now < windowEnds;
  const contact = contactFor(c.complaintBankCode);
  const bank = c.complaintBankName || 'your bank';
  const sent = c.events.complaintSentAt;

  return (
    <motion.section
      className="sheet pink"
      aria-labelledby="pink-title"
      initial={false}
      animate={sent !== undefined && !reduce ? { rotate: [0, -1.4, 0], y: [0, -6, 0] } : { rotate: 0, y: 0 }}
      transition={{ duration: 0.45 }}
    >
      <p className="copy-tag">
        <span>
          Pink copy · the bank's {c.sample && <span className="sample-tag">SAMPLE</span>}
        </span>
        <span>{sent !== undefined ? `Sent ${formatWhen(sent, now)}` : 'Your complaint'}</span>
      </p>
      <h2 id="pink-title">Complaint to {bank}</h2>

      {sent === undefined && (
        <>
          <div className="fields">
            <BankSelect
              label={side === 'sender' ? 'Your bank (the one that debited you)' : 'Your bank (where the money should land)'}
              hint={
                side === 'sender'
                  ? 'We filled this from the session ID. Payment apps sometimes use a partner bank, so check it is yours.'
                  : 'We remember this on your phone for next time.'
              }
              code={c.complaintBankCode}
              name={c.complaintBankName}
              onChange={(code, name) => onChange({ complaintBankCode: code, complaintBankName: name })}
            />
            <div className="field">
              <label htmlFor="amt">Amount</label>
              <input
                id="amt"
                inputMode="decimal"
                autoComplete="off"
                value={amountText}
                placeholder="₦0.00"
                onChange={(e) => {
                  setAmountText(e.target.value);
                  const k = parseNaira(e.target.value);
                  onChange({ amountKobo: k ?? undefined });
                }}
              />
            </div>
            <div className="field">
              <label htmlFor="cp">{side === 'sender' ? 'Who you sent it to' : 'Who sent it'}</label>
              <input id="cp" autoComplete="off" maxLength={80} value={c.counterpartyName ?? ''} onChange={(e) => onChange({ counterpartyName: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="acct">Your account number (optional)</label>
              <input
                id="acct"
                inputMode="numeric"
                autoComplete="off"
                maxLength={10}
                value={c.accountNumber ?? ''}
                onChange={(e) => onChange({ accountNumber: e.target.value.replace(/\D/g, '').slice(0, 10) })}
              />
              <div className="hint">Only the last 4 digits go in the complaint. Never share your PIN, OTP, BVN or card number.</div>
            </div>
            <div className="field">
              <label htmlFor="nm">Your name (optional)</label>
              <input id="nm" autoComplete="name" maxLength={80} value={c.customerName ?? ''} onChange={(e) => onChange({ customerName: e.target.value })} />
            </div>
          </div>

          <div className="letter" aria-label="Complaint preview">
            <span className="meta">To: {email.to ?? toLine(channelOf(contact), bank)}</span>
            <span className="meta">Subject: {email.subject}</span>
            {'\n'}
            {email.body}
          </div>
          <ChannelNote contact={contact} name={bank} text={emailAsText(email)} sample={c.sample} />
          {windowOpen && (
            <p className="warn" role="note">
              {side === 'sender'
                ? `The 24-hour window is still open: ${formatDuration(windowEnds - now)} left, until ${formatWhen(windowEnds, now)}. Most failed transfers reverse by then. Wait before you send this, and don't send the money again.`
                : `The 4-minute window is still open: ${formatDuration(windowEnds - now)} left. Check your own bank app after ${formatWhen(windowEnds, now)} before you send this.`}
            </p>
          )}
          <SendActions email={email} sample={c.sample} receipt={receipt} label="Complaint" />
          <div className="stub">
            <button type="button" className="btn primary big" onClick={onSent}>
              I sent it
            </button>
          </div>
        </>
      )}

      {sent !== undefined && (
        <div>
          <p>
            You sent this to {bank} on {formatWhen(sent, now)}. Banks should give you a tracking number.
          </p>
          <div className="field">
            <label htmlFor="trk">Bank's tracking number</label>
            <input
              id="trk"
              autoComplete="off"
              maxLength={60}
              value={c.events.trackingNumber ?? ''}
              onChange={(e) => onChange({ events: { ...c.events, trackingNumber: e.target.value, acknowledgedAt: e.target.value.trim() ? (c.events.acknowledgedAt ?? now) : undefined } })}
            />
          </div>
          <div className="row" style={{ marginTop: 10 }}>
            <button
              type="button"
              className="btn"
              onClick={() => download(`debited-${c.id}.ics`, buildIcs(complaintReminders(c.id, bank, sent), now), 'text/calendar')}
            >
              Add to calendar
            </button>
            {c.events.resolvedAt === undefined ? (
              <button type="button" className="btn" onClick={() => onChange({ events: { ...c.events, resolvedAt: now } })}>
                It's resolved
              </button>
            ) : (
              <button type="button" className="btn" onClick={() => onChange({ events: { ...c.events, resolvedAt: undefined } })}>
                Not resolved after all
              </button>
            )}
            <button type="button" className="btn quiet" onClick={onUnsend}>
              Undo "I sent it"
            </button>
          </div>
          <p className="fine" style={{ marginTop: 8 }}>
            The calendar file reminds you on day 3 and day 14. It stays on your phone.
          </p>
        </div>
      )}
    </motion.section>
  );
}
