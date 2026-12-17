import { motion, useReducedMotion } from 'motion/react';
import type { CaseRecord } from '../state/caseModel';
import { escalation } from '../core/deadlines';
import { describeEscalation } from '../core/describe';
import { buildCbnLetter, emailAsText } from '../core/complaint';
import { channelOf, contactFor } from '../data/contacts';
import { ruleById } from '../data/rules';
import { ChannelNote, SendActions, toCaseInput } from './PinkSheet';
import { RuleLink } from './RuleLink';

function Lock() {
  return (
    <svg className="lock" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="4" y="10" width="16" height="11" rx="1.5" />
      <path d="M8 10V7a4 4 0 0 1 8 0v3" />
    </svg>
  );
}

/** The CBN's copy: visible from the start, locked until the rule allows it. */
export function YellowSheet({ c, now, receipt }: { c: CaseRecord; now: number; receipt?: File | undefined }) {
  const reduce = useReducedMotion() ?? false;
  const e = escalation(c.events, now);
  const text = describeEscalation(e, now);
  const unlocked = e.state === 'unlocked';
  const cbn = contactFor('CBN');
  const rule = ruleById('cbn-escalation');
  const side = c.side ?? 'sender';
  const letter = unlocked ? buildCbnLetter(toCaseInput(c), ruleById(side === 'sender' ? 'nip-reversal-24h' : 'nip-credit-4min'), cbn?.email) : undefined;

  return (
    <motion.section
      className="sheet yellow"
      aria-labelledby="yellow-title"
      key={unlocked ? 'open' : 'shut'}
      initial={unlocked && !reduce ? { y: 16, opacity: 0.6 } : false}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.4 }}
    >
      <p className="copy-tag">
        <span>
          Yellow copy · the CBN's {c.sample && <span className="sample-tag">SAMPLE</span>}
        </span>
        <span>{unlocked ? 'Unlocked' : e.state === 'resolved' ? 'Closed' : 'Locked'}</span>
      </p>
      <h2 id="yellow-title">Letter to the CBN</h2>
      {!unlocked && (
        <div className="locked">
          {e.state !== 'resolved' && <Lock />}
          <p>{text}</p>
        </div>
      )}
      {unlocked && letter && (
        <>
          <p>{text}</p>
          <div className="letter" aria-label="CBN letter preview">
            <span className="meta">To: {letter.to ?? "CBN Consumer Protection Department (address on cbn.gov.ng)"}</span>
            <span className="meta">Subject: {letter.subject}</span>
            {'\n'}
            {letter.body}
          </div>
          {cbn && channelOf(cbn) !== 'none' && channelOf(cbn) !== 'email' && (
            <ChannelNote contact={cbn} name="the CBN" text={emailAsText(letter)} sample={c.sample} />
          )}
          {(!cbn || channelOf(cbn) === 'none') && (
            <p className="warn">
              We have not yet checked the CBN's complaint address on cbn.gov.ng ourselves, so we leave it blank. Find it on the CBN's own website.
            </p>
          )}
          <SendActions email={letter} sample={c.sample} receipt={receipt} label="Letter" />
        </>
      )}
      <p className="fine" style={{ marginTop: 10 }}>
        <RuleLink rule={rule} />
      </p>
    </motion.section>
  );
}
