'use client';

import { useState } from 'react';

const NEW = '__new__';

// Pick an existing material category, or create a new one on the spot.
export default function CategoryField({
  id,
  value,
  onChange,
  categories,
  label = 'Category',
  emptyLabel = 'Choose a category',
  placeholder = 'New category name, e.g. Wire',
}) {
  const [creating, setCreating] = useState(false);
  const known = categories.some((c) => c.toLowerCase() === String(value || '').toLowerCase());
  const options = known || !value ? categories : [value, ...categories];

  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {creating ? (
        <>
          <input
            id={id}
            className="input"
            value={value}
            autoFocus
            placeholder={placeholder}
            onChange={(e) => onChange(e.target.value)}
          />
          <button
            type="button"
            className="text-button field-link"
            onClick={() => {
              setCreating(false);
              onChange('');
            }}
          >
            Pick from the list instead
          </button>
        </>
      ) : (
        <select
          id={id}
          className="input"
          value={value}
          onChange={(e) => {
            if (e.target.value === NEW) {
              setCreating(true);
              onChange('');
            } else {
              onChange(e.target.value);
            }
          }}
        >
          <option value="">{emptyLabel}</option>
          {options.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
          <option value={NEW}>+ Create new category</option>
        </select>
      )}
    </div>
  );
}
