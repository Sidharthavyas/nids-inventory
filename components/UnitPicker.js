'use client';

import { MATERIAL_UNITS } from '@/lib/categories';

// How a material is measured: pieces, grams, metres or centimetres.
export default function UnitPicker({ value, onChange }) {
  return (
    <div className="field">
      <label>Measured in</label>
      <div className="segmented" role="radiogroup" aria-label="Measured in">
        {MATERIAL_UNITS.map((unit) => (
          <button
            key={unit.key}
            type="button"
            role="radio"
            aria-checked={value === unit.key}
            className={value === unit.key ? 'on' : ''}
            onClick={() => onChange(unit.key)}
          >
            {unit.label}
          </button>
        ))}
      </div>
    </div>
  );
}
