/** Jedyna kontrolka na bryle: co znaczą kolory, jak powiększone jest ugięcie i skąd patrzymy. */
import { Menu } from '@base-ui/react/menu';
import { Check, ChevronDown } from 'lucide-react';
import { useWidok, type IdMapy } from '../stan/widok.ts';
import { WIDOKI_KAMERY, type IdWidoku } from './kadr.ts';
import { opisSkali } from './mapy.ts';
import css from './scena.module.css';

const MAPY: Record<IdMapy, string> = {
  wytezenie: 'Wytężenie', ugiecie: 'Ugięcie', betonNaprezenia: 'Naprężenia w betonie', stalNaprezenia: 'Naprężenia w stali', rysy: 'Rysy', brak: 'Bez kolorów',
};

interface Props {
  mapa: IdMapy;
  /** Mnożnik, przy którym ugięcie dobrze widać. */
  skala: number;
  powiekszone: boolean;
  onPowiekszone: (tak: boolean) => void;
  ustawKamere: (widok: IdWidoku) => void;
}

export function Ustawienia({ mapa, skala, powiekszone, onPowiekszone, ustawKamere }: Props) {
  const biezaca = powiekszone ? skala : Math.min(skala, 1);
  return (
    <Menu.Root>
      <Menu.Trigger className={css.ustawienia}>
        {MAPY[mapa]}
        {biezaca === 1 ? null : <span>ugięcie ×{biezaca.toLocaleString('pl-PL')}</span>}
        <ChevronDown size={14} aria-hidden />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner className={css.warstwa} side="top" align="start" sideOffset={6}>
          <Menu.Popup className={css.menu}>
            <Menu.RadioGroup value={mapa} onValueChange={(m: IdMapy) => useWidok.setState({ mapa: m })} aria-label="Kolory na belce">
              {(Object.keys(MAPY) as IdMapy[]).map((m) => (
                <Menu.RadioItem key={m} value={m} className={css.pozycja}>
                  <Menu.RadioItemIndicator className={css.ptaszek}><Check size={14} strokeWidth={2.5} aria-hidden /></Menu.RadioItemIndicator>
                  {MAPY[m]}
                </Menu.RadioItem>
              ))}
            </Menu.RadioGroup>
            <Menu.Separator className={css.przerwa} />
            <Menu.CheckboxItem checked={powiekszone} onCheckedChange={onPowiekszone} className={css.pozycja}>
              <Menu.CheckboxItemIndicator className={css.ptaszek}><Check size={14} strokeWidth={2.5} aria-hidden /></Menu.CheckboxItemIndicator>
              {skala > 1 ? opisSkali(skala) : 'Powiększaj ugięcie'}
            </Menu.CheckboxItem>
            <Menu.Separator className={css.przerwa} />
            {WIDOKI_KAMERY.map((w) => (
              <Menu.Item key={w.id} className={css.pozycja} aria-keyshortcuts={w.klawisz} onClick={() => ustawKamere(w.id)}>{w.nazwa}</Menu.Item>
            ))}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
