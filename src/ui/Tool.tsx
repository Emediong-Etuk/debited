import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Drop } from './Drop';
import { CheckSheet, SideSheet, StatusSheet } from './WhiteSheet';
import { PinkSheet } from './PinkSheet';
import { YellowSheet } from './YellowSheet';
import { ManualForm, type ManualResult } from './ManualForm';
import { canConfirm, newId, sampleCase, withDigits, type CaseRecord } from '../state/caseModel';
import { deleteCase, getSetting, loadCases, saveCase, setSetting } from '../state/store';
import { normalize, parseSessionId, type ParseResult } from '../core/sessionId';
import { computeStatus, type Side } from '../core/deadlines';
import { formatExact, formatNaira, formatWhen } from '../core/format';
import { describeStatus } from '../core/describe';
import { SENSITIVE_LABEL } from '../core/sensitive';
import { extractFromText, type Extracted } from '../extract/text';
import { checkFile } from '../extract/file';
import { lookupInstitution, institutionByCode } from '../data/institutions';
import { TEST_CODE } from '../core/sessionId';

const USER_BANK = 'userBank';

function useNow(): [number, () => void] {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const id = setInterval(tick, 15_000);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
    };
  }, []);
  const tick = useCallback(() => setNow(Date.now()), []);
  return [now, tick];
}

interface Session {
  receipt?: File | undefined;
  strip?: string | undefined;
  doubt?: ReadonlySet<number> | undefined;
  unconfirmed?: boolean | undefined;
}

export function Tool({ sampleOnLoad = false, tour = false }: { sampleOnLoad?: boolean; tour?: boolean }) {
  const [now, tick] = useNow();
  const [cases, setCases] = useState<CaseRecord[]>([]);
  const [current, setCurrent] = useState<CaseRecord | null>(null);
  const [manual, setManual] = useState(false);
  const [busy, setBusy] = useState<string>();
  const [error, setError] = useState<string>();
  const [announce, setAnnounce] = useState('');
  const [undo, setUndo] = useState<CaseRecord | null>(null);
  const sessions = useRef(new Map<string, Session>());
  const topRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    loadCases(Date.now()).then(setCases, () => setCases([]));
  }, []);

  const result: ParseResult | null = useMemo(
    () => (current && current.source !== 'manual' ? parseSessionId(current.sessionId ?? '', now, lookupInstitution) : null),
    [current, now],
  );

  const persist = useCallback((c: CaseRecord) => {
    setCurrent(c);
    if (!c.sample && c.confirmed) {
      saveCase(c).catch(() => undefined);
      setCases((list) => [c, ...list.filter((x) => x.id !== c.id)]);
    }
  }, []);

  const start = useCallback((c: CaseRecord, s: Session = {}) => {
    sessions.current.set(c.id, s);
    tick();
    setError(undefined);
    setManual(false);
    setCurrent(c);
    const r = parseSessionId(c.sessionId ?? '', Date.now(), lookupInstitution);
    if ('sentAt' in r) {
      const who = r.kind === 'ok' ? r.institution.name : r.kind === 'test_code' ? 'the NIP test code' : `unknown code ${r.code}`;
      setAnnounce(`Read: sent by ${who}, ${formatExact(r.sentAt)}. Check the digits against your receipt.`);
    } else {
      setAnnounce('We read some digits but they are not a complete session ID. Check them.');
    }
    requestAnimationFrame(() => topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }, [tick]);

  const fromExtracted = useCallback(
    (x: Extracted, source: CaseRecord['source'], s: Session = {}, fallbackDigits?: string) => {
      const notes = x.removed.length
        ? `We removed ${Array.from(new Set(x.removed.map((r) => SENSITIVE_LABEL[r.kind]))).join(' and ')} from what you gave us. Debited never needs it.`
        : undefined;
      const digits = x.best?.digits ?? fallbackDigits;
      if (!digits) {
        setError(
          (notes ? notes + ' ' : '') +
            "We couldn't find a 30-digit session ID. If your receipt shows one, try a clearer screenshot. Receipts for transfers inside one bank or app usually have none, only a transaction ID. If the money went to a different bank, enter the details yourself.",
        );
        return;
      }
      const t = Date.now();
      const r = parseSessionId(digits, t, lookupInstitution);
      const base: CaseRecord = {
        id: newId(),
        createdAt: t,
        updatedAt: t,
        sample: false,
        source,
        readDigits: digits,
        confirmed: false,
        sentAt: t,
        amountKobo: x.amountKobo,
        printedAt: x.printedAt,
        events: {},
      };
      start(withDigits(base, digits, r, t), s);
      if (notes) setError(notes);
    },
    [start],
  );

  const onText = useCallback(
    (text: string) => {
      const x = extractFromText(text, Date.now(), lookupInstitution);
      // A single run of digits that isn't 30 long still opens the check sheet, so it can be fixed.
      const flat = normalize(x.text);
      const fallback = /^\d{20,40}$/.test(flat) ? flat : undefined;
      fromExtracted(x, 'paste', {}, fallback);
    },
    [fromExtracted],
  );

  const onFile = useCallback(
    async (file: File) => {
      setError(undefined);
      const gate = await checkFile(file);
      if (!gate.ok) return setError(gate.reason);
      if (gate.kind === 'text') return onText(await file.slice(0, 50_000).text());
      try {
        if (gate.kind === 'pdf') {
          setBusy('Reading the PDF on your phone…');
          const { readPdf } = await import('../extract/pdf');
          const out = await readPdf(file, Date.now(), (m) => setBusy(m));
          fromExtracted(out.extracted, 'pdf', { receipt: file, strip: out.strip, doubt: out.doubt, unconfirmed: out.unconfirmed }, out.fallbackDigits);
        } else {
          const { readImage, ocrReady, OCR_DOWNLOAD_MB } = await import('../extract/image');
          if (!(await ocrReady())) setBusy(`First time only: downloading the reader (about ${OCR_DOWNLOAD_MB} MB). After this it works offline.`);
          else setBusy('Reading your receipt on your phone…');
          const out = await readImage(file, Date.now(), (m) => setBusy(m));
          fromExtracted(out.extracted, 'image', { receipt: file, strip: out.strip, doubt: out.doubt, unconfirmed: out.unconfirmed }, out.fallbackDigits);
        }
      } catch (e) {
        setError(e instanceof Error && e.message ? e.message : "We couldn't read that file. Try a screenshot, or enter the details yourself.");
      } finally {
        setBusy(undefined);
      }
    },
    [fromExtracted, onText],
  );

  const onSample = useCallback(() => {
    const c = sampleCase(Date.now());
    start(c);
  }, [start]);

  useEffect(() => {
    if (sampleOnLoad || tour) onSample();
  }, [sampleOnLoad, tour, onSample]);

  useEffect(() => {
    if (!tour) return;
    // Wait for the sample to render and the digits to split, then load the tour on demand.
    let cancelled = false;
    const t = setTimeout(() => {
      void import('./tour').then((m) => {
        if (!cancelled) m.startTour();
      });
    }, 700);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [tour]);

  const onManualDone = (m: ManualResult) => {
    const t = Date.now();
    const c: CaseRecord = {
      id: newId(),
      createdAt: t,
      updatedAt: t,
      sample: false,
      source: 'manual',
      confirmed: true,
      sentAt: m.sentAt,
      sendingCode: m.sendingCode,
      sendingName: m.sendingName,
      reference: m.reference,
      amountKobo: m.amountKobo,
      events: {},
    };
    setManual(false);
    persist(c);
  };

  const patch = (p: Partial<CaseRecord>) => {
    if (!current) return;
    const next = { ...current, ...p, updatedAt: Date.now() };
    persist(next);
    if ((p.complaintBankCode !== undefined || p.complaintBankName !== undefined) && next.side === 'recipient' && !next.sample) {
      setSetting(USER_BANK, { code: next.complaintBankCode, name: next.complaintBankName }).catch(() => undefined);
    }
  };

  const pickSide = async (side: Side) => {
    if (!current) return;
    let bankCode: string | undefined;
    let bankName: string | undefined;
    if (side === 'sender' && current.sendingCode && current.sendingCode !== TEST_CODE) {
      bankCode = institutionByCode(current.sendingCode)?.code;
      bankName = current.sendingName;
    } else if (side === 'recipient') {
      const saved = await getSetting<{ code?: string; name?: string }>(USER_BANK).catch(() => undefined);
      bankCode = saved?.code;
      bankName = saved?.name;
    }
    if (current.sample) bankName = 'SAMPLE BANK';
    patch({ side, complaintBankCode: bankCode, complaintBankName: bankName });
  };

  const close = () => {
    setCurrent(null);
    setManual(false);
    setError(undefined);
  };

  const remove = async (c: CaseRecord) => {
    await deleteCase(c.id).catch(() => undefined);
    setCases((l) => l.filter((x) => x.id !== c.id));
    if (current?.id === c.id) setCurrent(null);
    setUndo(c);
  };

  const s = current ? sessions.current.get(current.id) : undefined;

  return (
    <>
      <div ref={topRef} />
      <p className="sr-only" aria-live="polite" role="status">
        {announce}
      </p>

      {!current && !manual && (
        <>
          <Drop onText={onText} onFile={onFile} onSample={onSample} onManual={() => setManual(true)} busy={busy} error={error} />
          {undo && (
            <p className="note" role="status">
              Case deleted.{' '}
              <button
                type="button"
                className="btn quiet"
                onClick={() => {
                  saveCase(undo).catch(() => undefined);
                  setCases((l) => [undo, ...l]);
                  setUndo(null);
                }}
              >
                Undo
              </button>
            </p>
          )}
          {cases.length > 0 && (
            <section className="cases" aria-labelledby="cases-title">
              <h2 id="cases-title">Your cases on this phone</h2>
              <ul>
                {cases.map((c) => {
                  const st = c.side ? computeStatus(c.side, c.sentAt, c.events, now) : null;
                  const line = st ? describeStatus(st, now).headline.split('. ')[0] : 'Side not chosen yet';
                  return (
                    <li key={c.id} style={{ display: 'flex', gap: 6 }}>
                      <button type="button" onClick={() => setCurrent(c)}>
                        <strong>{c.complaintBankName || c.sendingName || 'Transfer'}</strong>
                        {c.amountKobo !== undefined ? ` · ${formatNaira(c.amountKobo)}` : ''} · {formatWhen(c.sentAt, now)}
                        <br />
                        <span className="fine">{line}</span>
                      </button>
                      <button type="button" style={{ width: 'auto' }} aria-label="Delete this case" onClick={() => remove(c)}>
                        Delete
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </>
      )}

      {manual && <ManualForm now={now} onDone={onManualDone} onCancel={() => setManual(false)} />}

      {current && (
        <div className="slip">
          {error && (
            <p className="alert" role="alert" style={{ marginBottom: 14 }}>
              {error}
            </p>
          )}
          {!current.confirmed && result && (
            <CheckSheet
              c={current}
              result={result}
              strip={s?.strip}
              doubt={s?.doubt}
              unconfirmed={s?.unconfirmed}
              onDigits={(d) => setCurrent(withDigits(current, d, parseSessionId(d, Date.now(), lookupInstitution), Date.now()))}
              onConfirm={() => {
                if (result && canConfirm(result)) persist({ ...current, confirmed: true, updatedAt: Date.now() });
              }}
              onRestart={close}
              onManual={() => {
                setCurrent(null);
                setManual(true);
              }}
            />
          )}
          {current.confirmed && !current.side && <SideSheet c={current} onSide={pickSide} />}
          {current.confirmed && current.side && (
            <StatusSheet c={current} now={now} onChangeSide={() => patch({ side: undefined })} />
          )}

          {current.confirmed && current.side ? (
            <PinkSheet
              c={current}
              now={now}
              receipt={s?.receipt}
              onChange={patch}
              onSent={() => patch({ events: { ...current.events, complaintSentAt: Date.now() } })}
              onUnsend={() => patch({ events: {} })}
            />
          ) : (
            <section className="sheet pink under" data-tour="pink" aria-label="Pink copy, the bank's">
              <p>
                <strong>Pink copy · the bank's.</strong> Your complaint, ready once you{' '}
                {current.confirmed ? 'pick your side' : 'confirm the digits'}.
              </p>
            </section>
          )}

          {current.confirmed && current.side ? (
            <YellowSheet c={current} now={now} receipt={s?.receipt} />
          ) : (
            <section className="sheet yellow under" data-tour="yellow" aria-label="Yellow copy, the CBN's">
              <p>
                <strong>Yellow copy · the CBN's.</strong> Locked. It opens if your bank doesn't respond in time.
              </p>
            </section>
          )}

          <div className="row" style={{ marginTop: 16 }}>
            <button type="button" className="btn quiet" onClick={close}>
              {current.sample ? 'Close the sample' : 'Back to start'}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
