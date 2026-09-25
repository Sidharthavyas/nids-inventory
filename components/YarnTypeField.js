'use client';

import { useState } from 'react';
import { YARN_GROUPS } from '@/lib/categories';

const fixed = YARN_GROUPS.filter((group) => group.key !== 'other');

function fixedKey(value) {
  const match = fixed.find((group) => group.type.toLowerCase() === String(value || '').trim().toLowerCase());
  return match ? match.key : '';
}

// Acrylic / Cotton / T-shirt yarn, or "Other" with the type typed in (wool, velvet…).
export default function YarnTypeField({ id, value, onChange }) {
  const [other, setOther] = useState(Boolean(value) && !fixedKey(value));
  const selected = fixedKey(value) || (other ? 'other' : '');

  function pick(key) {
    if (key === 'other') {
      setOther(true);
      onChange('');
      return;
    }
    setOther(false);
    const group = fixed.find((g) => g.key === key);
    onChange(group ? group.type : '');
  }

  return (
    <div className="field">
      <label htmlFor={id}>Yarn type</label>
      <select id={id} className="input" value={selected} onChange={(e) => pick(e.target.value)}>
        <option value="">Choose a type</option>
        {fixed.map((group) => (
          <option key={group.key} value={group.key}>
            {group.label}
          </option>
        ))}
        <option value="other">Other…</option>
      </select>
      {selected === 'other' && (
        <input
          className="input field-follow"
          value={value}
          placeholder="Which yarn? e.g. Wool, Velvet, Chenille"
          aria-label="Other yarn type"
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </div>
  );
}
