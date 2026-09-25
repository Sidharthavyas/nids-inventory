'use client';

import { groupYarns } from '@/lib/categories';
import { grams } from '@/lib/helpers';

// <option>s for a yarn picker, split into Acrylic / Cotton / T-shirt yarn / Other.
export default function YarnOptions({ yarns }) {
  return groupYarns(yarns)
    .filter((group) => group.items.length > 0)
    .map((group) => (
      <optgroup key={group.key} label={group.label}>
        {group.items.map((yarn) => (
          <option key={yarn._id} value={yarn._id}>
            {yarn.name} · {yarn.color} ({grams(yarn.quantity)} left)
          </option>
        ))}
      </optgroup>
    ));
}
