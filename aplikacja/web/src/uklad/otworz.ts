/** Droga z konstrukcji do jej pręta: rygiel otwiera się jak belka, a słup we własnym widoku. */
import { mnoznikiElementu, ramaWKombinacjach, zestawZKombinacji, type KombinacjaRamy, type KomorkaZestawienia, type Pret, type Uklad } from '@strzemie/uklady';
import { otworzPret, useUklad } from '../stan/uklad.ts';
import { TELEFON, useWidok } from '../stan/widok.ts';
import { daSieOtworzycSlup } from '@strzemie/edycja/slup';
import { otworzSlupRamy } from '../slup/otworz.ts';
import { wynikSlupa } from '../slup/wynik.ts';
import { daSieOtworzyc } from '@strzemie/edycja/rygiel';
import { otwartyPret } from './otwarty-pret.ts';
import { rysowanie, ustaw } from './stan.ts';
import { podjedzDoPreta } from './widok.ts';
import { jestObliczona, wynikRamy } from './wynik.ts';

/** Rygiel z komórki zestawienia: ta sama kombinacja, przekrój w tym samym miejscu, a powrót do tabeli. */
export function otworzRygielZKombinacja(u: Uklad, id: string, { x, kombinacja }: Pick<KomorkaZestawienia, 'x' | 'kombinacja'>, opis: string): void {
  const r = ramaWKombinacjach(u);
  if (!r.ok) return;
  const otwarty = otwartyPret(u, id);
  const mnozniki = mnoznikiElementu(r, kombinacja);
  const { widok, stan } = useWidok.getState();
  otworzPret({
    ...otwarty,
    // Na początku listy bywa jeszcze zerowy ciężar własny. Po zmianie schematów lista jest inna i ta kombinacja już jej nie dotyczy.
    pokazany: (sily) => { const przed = sily.length - mnozniki.length; if (przed !== 0 && przed !== 1) return undefined; const w = new Float64Array(sily.length); w.set(mnozniki, przed); return w; },
    uwaga: `Kombinacja: ${opis}. ${otwarty.uwaga}`,
    zamknij: () => { otwarty.zamknij(); useWidok.setState({ widok, stan, panel: null, otwarte: null, zaznaczenie: null, x: null, xPrzypiety: null }); },
  });
  // Na telefonie otwarty przekrój zasłania zdanie z kombinacją.
  useWidok.setState({ widok: '3d', stan: 'sgn', panel: window.matchMedia(TELEFON).matches ? null : 'przekroj', otwarte: null, zaznaczenie: null, x: null, xPrzypiety: Math.round(x * 100) / 100 });
}

/** Słup z zestawem, który jest tą komórką. Słup sprawdza wszystkie zestawy, a ten tylko pokazuje na początku. */
export function otworzSlupZKombinacja(u: Uklad, id: string, kombinacja: KombinacjaRamy): void {
  const w = wynikSlupa(u, id);
  otworzSlupRamy(id, w.ok ? zestawZKombinacji(w.s, kombinacja) : null);
}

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
