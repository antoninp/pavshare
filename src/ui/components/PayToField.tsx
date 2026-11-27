/** How housemates pay this collector, shown on every bill they collect. */

import { useState } from 'react';
import type { Household } from '../useHousehold';
import { Button, Field, inputClass } from './primitives';

export default function PayToField({ household }: { household: Household }) {
  const { data, auth, backend } = household;
  const me = data.users.find((u) => u.uid === auth.user?.uid) ?? auth.user;
  const [text, setText] = useState(me?.payTo ?? '');
  const [saved, setSaved] = useState(false);
  if (!me || !backend) return null;

  const save = async () => {
    await backend.saveUser({ ...me, payTo: text.trim() || undefined });
    setSaved(true);
  };

  return (
    <div>
      <Field label="How housemates pay you" hint="Shown on the bills you collect. Empty uses the house's details.">
        <textarea
          className={`${inputClass} min-h-20`}
          value={text}
          placeholder={data.settings.payTo || 'Bank account, reference to use…'}
          onChange={(e) => {
            setText(e.target.value);
            setSaved(false);
          }}
        />
      </Field>
      <div className="mt-2 flex items-center gap-3">
        <Button onClick={() => void save()} disabled={text.trim() === (me.payTo ?? '')}>
          Save
        </Button>
        {saved && <span className="text-xs text-ink-500">Saved.</span>}
      </div>
    </div>
  );
}
