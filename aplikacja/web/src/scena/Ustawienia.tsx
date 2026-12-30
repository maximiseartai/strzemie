/** Jedyna kontrolka na bryle: co znaczą kolory, jak powiększone jest ugięcie i skąd patrzymy. */
import { memo } from 'react';
import { Menu } from '@base-ui/react/menu';
import { Check, ChevronDown } from 'lucide-react';
import { useWidok, type IdMapy } from '../stan/widok.ts';
import type { WielkoscNaBelce } from './wykres.ts';
import { stopnie } from '../przekroj/obrot.ts';
import { NAKLADKA, Przycisk } from '../ui/index.tsx';
import { WIDOKI_KAMERY, type IdWidoku } from './kadr.ts';
import { mnoznikSlownie, opisSkali } from './mapy.ts';
import css from './scena.module.css';

const MAPY: Record<IdMapy, string> = {
  wytezenie: 'Wytężenie', ugiecie: 'Ugięcie', betonNaprezenia: 'Naprężenia w betonie', stalNaprezenia: 'Naprężenia w stali', rysy: 'Rysy', temperatura: 'Temperatura', brak: 'Bez kolorów',
};

const WYKRESY: readonly { id: WielkoscNaBelce; nazwa: string }[] = [{ id: 'M', nazwa: 'Moment na belce' }, { id: 'V', nazwa: 'Siła poprzeczna na belce' }];

interface Props {
  mapa: IdMapy;
  /** Wykres, który teraz widać na bryle. */
  wykres: WielkoscNaBelce | null;
  /** Ile razy powiększone jest teraz ugięcie. */
  skala: number;
  /** Największe skręcenie, stopnie, i jego powiększenie. null = nic belki nie skręca. */
  skrecenie: { kat: number; skala: number } | null;
  powiekszone: boolean;
  onPowiekszone: (tak: boolean) => void;
  ustawKamere: (widok: IdWidoku) => void;
}

/** Przy przeciąganiu bryła rysuje się co klatkę, a ta kontrolka prawie nigdy się nie zmienia, więc na ten czas ma stać. */
export const Ustawienia = memo(function Ustawienia({ mapa, wykres, skala, skrecenie, powiekszone, onPowiekszone, ustawKamere }: Props) {
  const ugiecie = mnoznikSlownie(skala);
  return (
    <Menu.Root>
      <Menu.Trigger render={<Przycisk wariant="rozwija" />}>
        <span className={css.ustawienia}>
          {MAPY[mapa]}
          {ugiecie ? <span>{mapa === 'ugiecie' ? '' : ' ugięcie'} {ugiecie}</span> : null}
          {skrecenie ? <span> skręcenie {stopnie(skrecenie.kat)} {mnoznikSlownie(skrecenie.skala)}</span> : null}
        </span>
        <ChevronDown size={16} aria-hidden />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner positionMethod="fixed" className={NAKLADKA.warstwa} side="top" align="start" sideOffset={6}>
          <Menu.Popup className={NAKLADKA.menu}>
            <Menu.RadioGroup value={mapa} onValueChange={(m: IdMapy) => useWidok.setState({ mapa: m })} aria-label="Kolory na belce">
              {/* Temperatura ma suwak minut w panelu przekroju, więc włącza się ją tam. */}
              {(Object.keys(MAPY) as IdMapy[]).filter((m) => m !== 'temperatura' || mapa === m).map((m) => (
                <Menu.RadioItem key={m} value={m} className={NAKLADKA.pozycja}>
                  <span className={NAKLADKA.ptaszek}><Menu.RadioItemIndicator><Check size={16} aria-hidden /></Menu.RadioItemIndicator></span>
                  {MAPY[m]}
                </Menu.RadioItem>
              ))}
            </Menu.RadioGroup>
            <Menu.Separator className={NAKLADKA.przerwa} />
            {/* Oba naraz zlałyby się w jeden, więc włączenie jednego gasi drugi. */}
            {mapa === 'temperatura' ? null : (
              <>
                {WYKRESY.map((w) => (
                  <Menu.CheckboxItem key={w.id} checked={wykres === w.id} onCheckedChange={(tak) => useWidok.setState({ wykresNaBelce: tak ? w.id : null })} className={NAKLADKA.pozycja}>
                    <span className={NAKLADKA.ptaszek}><Menu.CheckboxItemIndicator><Check size={16} aria-hidden /></Menu.CheckboxItemIndicator></span>
                    {w.nazwa}
                  </Menu.CheckboxItem>
                ))}
                <Menu.Separator className={NAKLADKA.przerwa} />
              </>
            )}
            {/* W pożarze belka jest na obrazie prosta, bo ugięcia w ogniu program nie liczy. */}
            {mapa === 'temperatura' ? null : (
              <>
                <Menu.CheckboxItem checked={powiekszone} onCheckedChange={onPowiekszone} className={NAKLADKA.pozycja}>
                  <span className={NAKLADKA.ptaszek}><Menu.CheckboxItemIndicator><Check size={16} aria-hidden /></Menu.CheckboxItemIndicator></span>
                  {powiekszone && skala > 1 ? opisSkali(skala, skrecenie?.skala ?? null) : skrecenie ? 'Powiększaj ugięcie i skręcenie' : 'Powiększaj ugięcie'}
                </Menu.CheckboxItem>
                <Menu.Separator className={NAKLADKA.przerwa} />
              </>
            )}
            {WIDOKI_KAMERY.map((w) => (
              <Menu.Item key={w.id} className={NAKLADKA.pozycja} aria-keyshortcuts={w.klawisz} onClick={() => ustawKamere(w.id)}><span className={NAKLADKA.ptaszek} />{w.nazwa}</Menu.Item>
            ))}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}, (a, b) => a.mapa === b.mapa && a.wykres === b.wykres && a.skala === b.skala && a.powiekszone === b.powiekszone && a.onPowiekszone === b.onPowiekszone
  && a.ustawKamere === b.ustawKamere && a.skrecenie?.kat === b.skrecenie?.kat && a.skrecenie?.skala === b.skrecenie?.skala);
