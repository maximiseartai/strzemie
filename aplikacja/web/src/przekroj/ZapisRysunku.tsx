import { Menu } from '@base-ui/react/menu';
import { Download } from 'lucide-react';
import { NAKLADKA, Przycisk } from '../ui/index.tsx';
import type { Sposob } from '../druk/zapis.ts';

/** Jeden przycisk na oba formaty: PNG do wklejenia, SVG do dalszej edycji. */
export function ZapisRysunku({ onZapisz }: { onZapisz: (sposob: Sposob) => void }) {
  return (
    <Menu.Root>
      <Menu.Trigger render={<Przycisk znak={Download} rozwija>Zapisz rysunek</Przycisk>} />
      <Menu.Portal>
        <Menu.Positioner positionMethod="fixed" className={NAKLADKA.warstwa} sideOffset={4} align="start">
          <Menu.Popup className={NAKLADKA.menu}>
            <Menu.Item className={NAKLADKA.pozycja} onClick={() => onZapisz('kopiuj')}>Kopiuj obraz</Menu.Item>
            <Menu.Item className={NAKLADKA.pozycja} onClick={() => onZapisz('png')}>Obraz PNG</Menu.Item>
            <Menu.Item className={NAKLADKA.pozycja} onClick={() => onZapisz('svg')}>Rysunek SVG</Menu.Item>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
