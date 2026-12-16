import { useId, useState } from 'react';
import { BankSelect } from './BankSelect';
import { readStamp } from '../core/sessionId';
import { parseNaira } from '../core/format';

export interface ManualResult {
  sentAt: number;
  sendingCode: string | undefined;
  sendingName: string | undefined;
  reference: string | undefined;
  amountKobo: number | undefined;
}

/** The manual path: for receipts with no session ID, same-bank transfers, or anything we cannot read. */
export function ManualForm({ now, onDone, onCancel }: { now: number; onDone: (r: ManualResult) => void; onCancel: () => void }) {
  const id = useId();
  const [code, setCode] = useState<string>();
  const [name, setName] = useState<string>();
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [ref, setRef] = useState('');
  const [amount, setAmount] = useState('');
  const [error, setError] = useState<string>();

  const submit = () => {
    const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
    const t = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(time);
    if (!d || !t) return setError('Enter the date and time printed on your receipt.');
    const stamp = `${d[1]!.slice(2)}${d[2]}${d[3]}${t[1]}${t[2]}${t[3] ?? '00'}`;
    const read = Number(d[1]) >= 2000 && Number(d[1]) <= 2099 ? readStamp(stamp) : null;
    if (!read) return setError('That date does not exist. Check it.');
    if (read.sentAt > now + 5 * 60 * 1000) return setError('That time is in the future. Check it, or your phone clock.');
    onDone({
      sentAt: read.sentAt,
      sendingCode: code,
      sendingName: name,
      reference: ref.trim() || undefined,
      amountKobo: parseNaira(amount) ?? undefined,
    });
  };

  return (
    <section className="sheet white" aria-labelledby={`${id}-t`}>
      <p className="copy-tag">
        <span>White copy · yours</span>
        <span>Enter the details</span>
      </p>
      <h2 id={`${id}-t`}>What does your receipt say?</h2>
      <div className="fields">
        <BankSelect label="Bank it was sent from" code={code} name={name} onChange={(c, n) => { setCode(c); setName(n); }} />
        <div className="field">
          <label htmlFor={`${id}-d`}>Date</label>
          <input id={`${id}-d`} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor={`${id}-tm`}>Time (Nigerian time)</label>
          <input id={`${id}-tm`} type="time" step={1} value={time} onChange={(e) => setTime(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor={`${id}-r`}>Reference or transaction number (optional)</label>
          <input id={`${id}-r`} autoComplete="off" maxLength={60} value={ref} onChange={(e) => setRef(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor={`${id}-a`}>Amount (optional)</label>
          <input id={`${id}-a`} inputMode="decimal" autoComplete="off" placeholder="₦0.00" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </div>
      </div>
      {error && <p className="warn" role="alert">{error}</p>}
      <div className="row">
        <button type="button" className="btn primary big" onClick={submit}>
          Continue
        </button>
        <button type="button" className="btn quiet" onClick={onCancel}>
          Back
        </button>
      </div>
    </section>
  );
}
