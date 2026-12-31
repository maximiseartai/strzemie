import { Check, Layers } from 'lucide-react';
import { UstawieniaSiatki } from '../siatka/UstawieniaSiatki.tsx';
import { useWidok } from '../stan/widok.ts';
import { KRESKA } from '../ui/index.tsx';
import { ustaw, useStal } from './stan.ts';
import css from '../scena/widok.module.css';

export default function WidokStali() {
  const zeStropem = useStal((s) => s.zeStropem);

  return (
    <div className={css.widok}>
      <fieldset className={css.czesc}>
        <legend>Na rysunku</legend>
        <label className={css.pozycja}>
          <input type="checkbox" className="tylko-czytnik" checked={zeStropem} onChange={(e) => { ustaw({ zeStropem: e.target.checked }); useWidok.setState({ widok: '3d' }); }} />
          <Layers strokeWidth={KRESKA} /><span>Strop</span>{zeStropem ? <Check size={16} /> : null}
        </label>
      </fieldset>
      <UstawieniaSiatki />
    </div>
  );
}
