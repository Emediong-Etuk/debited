import { useId } from 'react';
import { INSTITUTIONS } from '../data/institutions';

interface Props {
  label: string;
  hint?: string | undefined;
  code: string | undefined;
  name: string | undefined;
  onChange: (code: string | undefined, name: string | undefined) => void;
}

const OTHER = '__other__';

/** Pick an institution from the list, or type a name. */
export function BankSelect({ label, hint, code, name, onChange }: Props) {
  const id = useId();
  const known = code !== undefined && INSTITUTIONS.some((i) => i.code === code);
  const value = known ? code : name !== undefined ? OTHER : '';
  const sorted = [...INSTITUTIONS].sort((a, b) => a.short.localeCompare(b.short));
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select
        id={id}
        value={value}
        onChange={(e) => {
          const v = e.target.value;
          if (v === OTHER) onChange(undefined, '');
          else if (v === '') onChange(undefined, undefined);
          else onChange(v, INSTITUTIONS.find((i) => i.code === v)?.name);
        }}
      >
        <option value="">Choose…</option>
        {sorted.map((i) => (
          <option key={i.code} value={i.code}>
            {i.short === i.name ? i.name : `${i.short} (${i.name})`}
          </option>
        ))}
        <option value={OTHER}>Another bank (type the name)</option>
      </select>
      {value === OTHER && (
        <input
          aria-label="Bank name"
          style={{ marginTop: 6 }}
          value={name ?? ''}
          maxLength={80}
          autoComplete="off"
          placeholder="Bank name"
          onChange={(e) => onChange(undefined, e.target.value)}
        />
      )}
      {hint && <div className="hint">{hint}</div>}
    </div>
  );
}
