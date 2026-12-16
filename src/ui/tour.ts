// The 5-step tour (?tour=1). Loaded only when asked for, so it costs nothing on a normal visit.
// It walks the built-in SAMPLE case: no real receipt, no real bank.
import { driver } from 'driver.js';
import 'driver.js/dist/driver.css';
import './tour.css';

const STEPS = [
  {
    element: '.digits',
    title: '1 of 5 · The 30 digits',
    description:
      'Every NIP receipt has a session ID. The first 6 digits are the sending bank, the next 12 are the exact second it was sent (Lagos time), and the last 12 are the serial. Tap any group to fix a digit.',
  },
  {
    element: '[data-tour="confirm"]',
    title: '2 of 5 · You confirm',
    description: 'Nothing happens until you check the digits against your receipt and tap "These match".',
  },
  {
    element: '[data-tour="pink"]',
    title: '3 of 5 · The complaint',
    description:
      'The pink copy is a finished complaint to your own bank, with the session ID, time, amount and the rule. You send it yourself. Debited sends nothing.',
  },
  {
    element: '[data-tour="yellow"]',
    title: '4 of 5 · The CBN letter',
    description:
      'The yellow copy unlocks if your bank does not acknowledge you in 3 days, or does not fix it in 2 weeks.',
  },
  {
    element: '.mast',
    title: '5 of 5 · It stays here',
    description:
      'No server, no account, no tracking. It works in airplane mode. The Privacy page has one button that deletes everything.',
  },
] as const;

export function startTour(): void {
  const present = STEPS.filter((s) => document.querySelector(s.element));
  const d = driver({
    showProgress: false,
    animate: !matchMedia('(prefers-reduced-motion: reduce)').matches,
    allowClose: true,
    popoverClass: 'debited-tour',
    nextBtnText: 'Next',
    prevBtnText: 'Back',
    doneBtnText: 'Done',
    steps: present.map((s) => ({ element: s.element, popover: { title: s.title, description: s.description } })),
  });
  d.drive();
}
