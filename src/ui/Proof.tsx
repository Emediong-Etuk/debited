import { useState } from 'react';
import { parseSessionId, groupForDisplay } from '../core/sessionId';
import { formatExact } from '../core/format';
import { lookupInstitution, INSTITUTIONS, INSTITUTIONS_CHECKED } from '../data/institutions';
import { RULES } from '../data/rules';
import { CONTACTS } from '../data/contacts';

declare const __COMMIT__: string;

const VECTORS = [
  { id: '090405230626180003067844645188', expect: 'Moniepoint, 26 Jun 2023 18:00:03', source: 'Sample from the project brief, credited to Monnify\'s webhook docs. Not found there on 17 Dec 2026' },
  { id: '090405240513211816637369129129', expect: 'Moniepoint, 13 May 2024 21:18:16', source: 'Sample from the project brief, credited to Monnify\'s docs (not re-checked). It prints 2023: same second, wrong year' },
  { id: '999999240226070016257381097481', expect: 'NIP test code, 26 Feb 2024 07:00:16', source: '9jaPay docs' },
  { id: 'e6cV1smlpkwG38Cg6d5F9B2PRnIq5FqA', expect: 'Rejected: not a NIP ID', source: 'Transaction reference from the project brief, credited to Monnify\'s docs (not re-checked)' },
];

function decodeLine(id: string, now: number): string {
  const r = parseSessionId(id, now, lookupInstitution);
  switch (r.kind) {
    case 'ok':
      return `${r.institution.name}, ${formatExact(r.sentAt)}`;
    case 'test_code':
      return `NIP test code, ${formatExact(r.sentAt)}`;
    case 'unknown_code':
      return `Unknown code ${r.code}, ${formatExact(r.sentAt)}`;
    default:
      return `Rejected: ${r.kind.replace('_', ' ')}`;
  }
}

export default function Proof() {
  const [now] = useState(() => Date.now());
  const [mine, setMine] = useState('');
  return (
    <article className="prose sheet white">
      <h1>Proof</h1>
      <p>Everything here can be checked by you, now, on this page.</p>

      <h2 id="demo">Videos</h2>
      <p>
        The 1:39 demo is posted on X:{' '}
        <a href="https://x.com/gregwrites_yy/status/2133548057878827480" rel="noreferrer noopener">
          watch it on X
        </a>
        . It is a link, not an embed, so this page still makes no request to another site.
      </p>

      <h2>1. Airplane-mode test</h2>
      <ol>
        <li>Open this site once with the network on. If you want to test images, drop one receipt so the reader downloads.</li>
        <li>Turn on airplane mode.</li>
        <li>Reload and drop a receipt. It still works, so your receipt cannot be going anywhere.</li>
      </ol>

      <h2>2. Public test vectors, decoded live</h2>
      <table>
        <thead>
          <tr>
            <th>Session ID</th>
            <th>Expected</th>
            <th>Decoded now</th>
          </tr>
        </thead>
        <tbody>
          {VECTORS.map((v) => (
            <tr key={v.id}>
              <td className="mono" style={{ wordBreak: 'break-all' }}>
                {groupForDisplay(v.id)}
                <br />
                <span className="fine">{v.source}</span>
              </td>
              <td>{v.expect}</td>
              <td>{decodeLine(v.id, now)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2>3. Your own receipt</h2>
      <div className="field">
        <label htmlFor="mine">Type or paste a session ID. Compare the time with your bank app.</label>
        <input id="mine" inputMode="numeric" autoComplete="off" value={mine} onChange={(e) => setMine(e.target.value)} />
      </div>
      {mine.trim() && <p className="mono">{decodeLine(mine, Date.now())}</p>}

      <h2>4. Rules and their sources</h2>
      <table>
        <thead>
          <tr>
            <th>Rule</th>
            <th>Section</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {RULES.map((r) => (
            <tr key={r.id}>
              <td>
                {r.short}
                <br />
                <a className="fine" href={r.source} rel="noreferrer noopener">
                  Source
                </a>
                , checked {r.checked}
              </td>
              <td>{r.section}</td>
              <td>{r.verification === 'primary' ? 'Quoted from the CBN original' : 'Secondary copy; CBN original not yet read word for word'}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2>5. Data</h2>
      <p>
        {INSTITUTIONS.length} institution codes (checked {INSTITUTIONS_CHECKED}). {CONTACTS.length} verified complaint channels (an email, a
        form or the app). Until a channel is read on the bank's own website, the app sends people to their bank's in-app support
        instead of guessing.
      </p>

      <h2>6. Build</h2>
      <p>
        Commit <span className="mono">{__COMMIT__}</span>. Run <span className="mono">npm run verify -- --url {location.origin}</span> to check
        that the files served here match a build of that commit, and that the security headers are present.
      </p>

      <h2>7. Real-world results</h2>
      <p>None yet. Results from real users, good or bad, will be reported here with their consent.</p>

      <h2>Known limits</h2>
      <ul>
        <li>Decoding a session ID does not prove that money moved or failed. IDs have no checksum and can be invented.</li>
        <li>Transfers on NIBSS's newer National Payment Stack may not carry a NIP-style ID.</li>
        <li>Payment companies can show a partner bank's code, so you confirm your own bank.</li>
        <li>Same-bank transfers may have no session ID.</li>
        <li>The rule's wording leaves open whether 24 hours runs from the failure or the complaint. We show time since the transfer.</li>
        <li>We do not send complaints, and we cannot force a bank to act.</li>
      </ul>
    </article>
  );
}
