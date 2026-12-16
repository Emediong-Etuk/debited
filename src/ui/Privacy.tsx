import { useState } from 'react';
import { wipeEverything } from '../state/store';

export default function Privacy() {
  const [done, setDone] = useState(false);
  return (
    <article className="prose sheet white">
      <h1>Privacy</h1>
      <p>
        <strong>Your receipt never leaves your phone.</strong> Debited has no server, no accounts and no analytics. The site's security
        headers block it from contacting anything except this website, and after the first visit it works with the network off.
      </p>
      <h2>What is stored, and where</h2>
      <ul>
        <li>Your cases (bank, time, amount, the session ID, your notes) are kept in this browser's storage on this phone only.</li>
        <li>Receipt images are not saved. They are read in memory and dropped when you leave the page.</li>
        <li>The bank you pick for incoming transfers is remembered on this phone.</li>
        <li>Cases are deleted automatically 60 days after you last changed them.</li>
      </ul>
      <p>
        <strong>Anyone who can unlock your phone can open them.</strong> If you share your phone, erase them when you're done.
      </p>
      <h2>Erase everything</h2>
      <p>This deletes every case and setting, and the offline copy of the site. It cannot be undone.</p>
      <button
        type="button"
        className="btn primary"
        onClick={async () => {
          await wipeEverything();
          setDone(true);
        }}
      >
        Erase everything on this phone
      </button>
      {done && (
        <p role="status" style={{ marginTop: 10 }}>
          Done. Everything Debited stored on this phone is gone.
        </p>
      )}
      <h2>What we never ask for</h2>
      <p>
        Debited never asks for your PIN, OTP, BVN, NIN, password or card number. If you paste text that contains one, we remove it and tell
        you.
      </p>
    </article>
  );
}
