import type { Rule } from '../data/rules';

/** Every rule shown links to its source, with section number and date checked. */
export function RuleLink({ rule }: { rule: Rule }) {
  return (
    <span className="source">
      Rule: {rule.issuer}, <em>{rule.instrument}</em>, {rule.section}
      {rule.quote ? <>: <q>{rule.quote.replace(/[.;]$/, '')}</q>.</> : '.'}{' '}
      <a href={rule.source} target="_blank" rel="noreferrer noopener">
        Source
      </a>
      , checked {rule.checked}.
      {rule.verification === 'secondary' && ' Summarised from a secondary copy; the CBN original is not yet checked word for word.'}
    </span>
  );
}
