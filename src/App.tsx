import { lazy, Suspense } from 'react';
import { Tool } from './ui/Tool';
import { Footer } from './ui/Footer';

const Privacy = lazy(() => import('./ui/Privacy'));
const Proof = lazy(() => import('./ui/Proof'));

export function App() {
  const path = location.pathname.replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(location.search);
  return (
    <div className="page">
      <header className="mast">
        <a className="wordmark" href="/">
          Debited
        </a>
        <p>Your receipt stays on your phone.</p>
      </header>
      <main id="main">
        {path === '/privacy' ? (
          <Suspense fallback={null}>
            <Privacy />
          </Suspense>
        ) : path === '/proof' ? (
          <Suspense fallback={null}>
            <Proof />
          </Suspense>
        ) : (
          <Tool sampleOnLoad={params.get('sample') === '1'} tour={params.get('tour') === '1'} />
        )}
      </main>
      <Footer />
    </div>
  );
}
