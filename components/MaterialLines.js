'use client';

import { amount, unitPrice, unitShort, materialCategories } from '@/lib/categories';
import { money, round2 } from '@/lib/helpers';

export const blankMaterialRow = { materialId: '', usageMode: 'amount', quantityUsed: '', percentageUsed: '' };

// Stored lines → form rows (older lines have no usageMode, which means "amount").
export function materialRowsFrom(lines) {
  return (lines || []).map((line) => ({
    materialId: String(line.materialId),
    usageMode: line.usageMode === 'percent' ? 'percent' : 'amount',
    quantityUsed: line.usageMode === 'percent' ? '' : String(line.quantityUsed),
    percentageUsed: line.usageMode === 'percent' ? String(line.percentageUsed) : '',
  }));
}

const usedLabel = { pcs: 'How many', g: 'Grams used', m: 'Metres used', cm: 'Centimetres used' };

/**
 * Works out what a row will take and cost, the same way the server does.
 * While editing, what this record already took counts as available again.
 */
export function previewMaterialRow(row, materials, editing) {
  const material = materials.find((item) => item._id === row.materialId);
  if (!material) return null;

  const unit = material.unit || 'pcs';
  const old = editing && (editing.materials || []).find((line) => String(line.materialId) === material._id);
  const available = round2(material.quantity + (old ? old.quantityUsed : 0));

  let quantity = null;
  if (row.usageMode === 'percent') {
    const pct = Number(row.percentageUsed);
    if (row.percentageUsed !== '' && Number.isFinite(pct) && pct > 0 && pct <= 100) {
      quantity = round2((pct / 100) * available);
    }
  } else {
    const n = Number(row.quantityUsed);
    if (row.quantityUsed !== '' && Number.isFinite(n) && n > 0) quantity = round2(n);
  }

  return {
    material,
    unit,
    available,
    quantity,
    cost: quantity === null ? null : round2(quantity * unitPrice(material)),
    short: quantity !== null && quantity > available,
  };
}

export function materialRowsCost(rows, materials, editing) {
  return round2(
    rows.reduce((sum, row) => {
      const preview = previewMaterialRow(row, materials, editing);
      return sum + (preview && preview.cost ? preview.cost : 0);
    }, 0)
  );
}

export default function MaterialLines({ rows, materials, editing, onChange, addLabel = '+ Add a material' }) {
  const categories = materialCategories(materials);

  function updateRow(index, patch) {
    onChange(rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  }

  function pickMaterial(index, materialId) {
    const material = materials.find((item) => item._id === materialId);
    const patch = { materialId };
    // Percentages only make sense for things you cut or weigh, not for single pieces.
    if (!material || (material.unit || 'pcs') === 'pcs') patch.usageMode = 'amount';
    updateRow(index, patch);
  }

  return (
    <>
      {rows.map((row, index) => {
        const preview = previewMaterialRow(row, materials, editing);
        const unit = preview ? preview.unit : 'pcs';
        const percent = row.usageMode === 'percent';

        let note = null;
        if (preview) {
          if (preview.quantity === null) note = amount(preview.available, unit) + ' available';
          else if (preview.short) note = 'Only ' + amount(preview.available, unit) + ' available';
          else
            note =
              (percent ? 'Takes ' + amount(preview.quantity, unit) + ' · ' : '') +
              'Costs ' +
              money(preview.cost) +
              ' · leaves ' +
              amount(round2(preview.available - preview.quantity), unit);
        }

        return (
          <div className="line" key={'material-' + index}>
            <div className="field">
              <label htmlFor={'material-select-' + index}>Material {index + 1}</label>
              <select
                id={'material-select-' + index}
                className="input"
                value={row.materialId}
                onChange={(e) => pickMaterial(index, e.target.value)}
              >
                <option value="">Choose a material</option>
                {categories.map((category) => {
                  const items = materials.filter(
                    (m) => (m.type || 'Other').toLowerCase() === category.toLowerCase()
                  );
                  if (items.length === 0) return null;
                  return (
                    <optgroup key={category} label={category}>
                      {items.map((material) => (
                        <option key={material._id} value={material._id}>
                          {material.name} ({amount(material.quantity, material.unit)} left)
                        </option>
                      ))}
                    </optgroup>
                  );
                })}
              </select>
            </div>

            {preview && unit !== 'pcs' && (
              <div className="segmented small" role="radiogroup" aria-label="Use by">
                <button
                  type="button"
                  role="radio"
                  aria-checked={!percent}
                  className={!percent ? 'on' : ''}
                  onClick={() => updateRow(index, { usageMode: 'amount' })}
                >
                  By {unitShort(unit)}
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={percent}
                  className={percent ? 'on' : ''}
                  onClick={() => updateRow(index, { usageMode: 'percent' })}
                >
                  By percentage
                </button>
              </div>
            )}

            <div className="field" style={{ marginBottom: 0 }}>
              <label htmlFor={'material-qty-' + index}>
                {percent ? 'Percentage of what is left' : usedLabel[unit] || 'How many'}
              </label>
              <input
                id={'material-qty-' + index}
                className="input"
                type="number"
                inputMode="decimal"
                min="0"
                max={percent ? '100' : undefined}
                value={percent ? row.percentageUsed : row.quantityUsed}
                placeholder={percent ? '25' : unit === 'pcs' ? '2' : unit === 'g' ? '30' : '1.5'}
                onChange={(e) =>
                  updateRow(index, percent ? { percentageUsed: e.target.value } : { quantityUsed: e.target.value })
                }
              />
            </div>

            {note && <p className={preview.short ? 'line-note short' : 'line-note'}>{note}</p>}

            <button
              type="button"
              className="line-remove"
              onClick={() => onChange(rows.filter((_, i) => i !== index))}
            >
              Remove this material
            </button>
          </div>
        );
      })}

      <button type="button" className="add-line" onClick={() => onChange([...rows, { ...blankMaterialRow }])}>
        {addLabel}
      </button>
    </>
  );
}

// "×2", "30 g", "15% · 12 g" — how a saved line reads on a card.
export function usedText(line) {
  const unit = line.unit || 'pcs';
  if (line.usageMode === 'percent') return line.percentageUsed + '% · ' + amount(line.quantityUsed, unit);
  return unit === 'pcs' ? '×' + line.quantityUsed : amount(line.quantityUsed, unit);
}
