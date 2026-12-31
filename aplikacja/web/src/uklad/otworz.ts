/** Droga z konstrukcji do jej pręta: rygiel otwiera się jak belka, a słup we własnym widoku. */
import type { Pret, Uklad } from '@strzemie/uklady';
import { otworzPret, useUklad } from '../stan/uklad.ts';
import { useWidok } from '../stan/widok.ts';
import { daSieOtworzycSlup } from '@strzemie/edycja/slup';
import { otworzSlupRamy } from '../slup/otworz.ts';
import { daSieOtworzyc } from '@strzemie/edycja/rygiel';
import { otwartyPret } from './otwarty-pret.ts';
import { rysowanie, ustaw } from './stan.ts';
import { podjedzDoPreta } from './widok.ts';
import { jestObliczona, wynikRamy } from './wynik.ts';

export const maWlasnyWidok = (u: Uklad, p: Pret): boolean => daSieOtworzyc(u, p) || daSieOtworzycSlup(u, p);

export function otworzPretRamy(id: string): void {
  const { uklad } = useUklad.getState();
  const p = uklad?.prety.find((q) => q.id === id);
  if (!uklad || !p || rysowanie().otwierany || !maWlasnyWidok(uklad, p) || !jestObliczona(wynikRamy(uklad))) return;
  const slup = daSieOtworzycSlup(uklad, p);
  // Reszta ramy blednie, obraz podjeżdża do pręta i dopiero wtedy zmienia się widok, więc widać, skąd on jest.
  ustaw({ otwierany: id, od: null, cel: null, kursor: null });
  podjedzDoPreta(id, () => {
    ustaw({ otwierany: null, narzedzie: null, zaznaczone: { co: 'prety', ids: [id] } });
    if (slup) return otworzSlupRamy(id);
    otworzPret(otwartyPret(uklad, id));
    useWidok.setState({ widok: '3d', panel: null, otwarte: null, zaznaczenie: null, x: null, xPrzypiety: null });
  });
}
