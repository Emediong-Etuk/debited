import { useEffect, useId, useRef, useState } from 'react';

interface Props {
  onText: (text: string) => void;
  onFile: (file: File) => void;
  onSample: () => void;
  onManual: () => void;
  busy?: string | undefined;
  error?: string | undefined;
}

/** One large target: screenshot, photo, PDF, pasted image or pasted text. The first screen is the tool. */
export function Drop({ onText, onFile, onSample, onManual, busy, error }: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [showPaste, setShowPaste] = useState(false);
  const [pasted, setPasted] = useState('');
  const taId = useId();

  // Paste anywhere on the page: image or text.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'TEXTAREA' || target.tagName === 'INPUT')) return;
      const dt = e.clipboardData;
      if (!dt) return;
      const file = Array.from(dt.files)[0];
      if (file) {
        e.preventDefault();
        onFile(file);
        return;
      }
      const text = dt.getData('text/plain');
      if (text) {
        e.preventDefault();
        onText(text);
      }
    };
    document.addEventListener('paste', onPaste);
    return () => document.removeEventListener('paste', onPaste);
  }, [onFile, onText]);

  // Open the paste box at once, then try the clipboard in the background. Some browsers (Firefox) show their
  // own paste prompt and leave the read pending until it is answered, so nothing may wait on it.
  const tryClipboard = async () => {
    setShowPaste(true);
    try {
      if (navigator.clipboard && 'read' in navigator.clipboard) {
        const items = await navigator.clipboard.read();
        for (const item of items) {
          const type = item.types.find((t) => t.startsWith('image/'));
          if (type) {
            const blob = await item.getType(type);
            onFile(new File([blob], 'pasted-image', { type }));
            return;
          }
        }
      }
      const text = await navigator.clipboard.readText();
      if (text.trim()) {
        onText(text);
        return;
      }
    } catch {
      /* permission refused or unsupported: the box is already open */
    }
  };

  return (
    <section
      className="drop"
      data-over={over}
      aria-labelledby="drop-title"
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const f = e.dataTransfer.files[0];
        if (f) onFile(f);
        else {
          const t = e.dataTransfer.getData('text/plain');
          if (t) onText(t);
        }
      }}
    >
      <h1 id="drop-title">Drop your transfer receipt</h1>
      <p>We read the 30-digit session ID on your phone. Your receipt never leaves it.</p>
      <div className="actions">
        <button type="button" className="btn primary" onClick={() => fileRef.current?.click()} disabled={!!busy}>
          Choose receipt
        </button>
        <button type="button" className="btn" onClick={tryClipboard} disabled={!!busy}>
          Paste
        </button>
        <button type="button" className="btn" onClick={onManual} disabled={!!busy}>
          Enter the details yourself
        </button>
        <button type="button" className="btn" onClick={onSample} disabled={!!busy}>
          Try a sample
        </button>
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif,image/bmp,application/pdf"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onFile(f);
          e.target.value = '';
        }}
      />
      {busy && (
        <p className="note" role="status">
          {busy}
        </p>
      )}
      {error && (
        <p className="alert" role="alert">
          {error}
        </p>
      )}
      {showPaste && (
        <div className="paste-box">
          <label htmlFor={taId} className="note">
            Paste the receipt text or just the session ID:
          </label>
          <textarea
            id={taId}
            value={pasted}
            autoFocus
            inputMode="text"
            spellCheck={false}
            onChange={(e) => setPasted(e.target.value)}
          />
          <div className="actions" style={{ justifyContent: 'flex-start', marginTop: 8 }}>
            <button type="button" className="btn primary" disabled={!pasted.trim()} onClick={() => onText(pasted)}>
              Read it
            </button>
          </div>
        </div>
      )}
      <p className="note" style={{ marginTop: 14, marginBottom: 0 }}>
        No session ID on your receipt? Many receipts show only a transaction ID. Enter the details yourself instead.
      </p>
    </section>
  );
}
