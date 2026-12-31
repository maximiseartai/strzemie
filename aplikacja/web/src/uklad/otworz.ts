/** Droga z konstrukcji do jej pręta: rygiel otwiera się jak belka, a słup we własnym widoku. */
import { mnoznikiElementu, ramaWKombinacjach, zestawZKombinacji, type KombinacjaRamy, type KomorkaRygla, type Uklad } from '@strzemie/uklady';
import { useUklad } from '../stan/uklad.ts';
import { useWidok } from '../stan/widok.ts';
import { oceniaProgram, otwieraSieJakZelbet } from '@strzemie/edycja/ocena-pretow';
import { otworzStalRamy } from '../stal/otworz.ts';
import { daSieOtworzycSlup } from '@strzemie/edycja/slup';
import { otworzSlupRamy } from '../slup/otworz.ts';
import { wynikSlupa } from '../slup/wynik.ts';
import { otworzRygiel } from './otwarty-pret.ts';
import { rysowanie, ustaw } from './stan.ts';
import { powrotDo, powrotTutaj } from './powrot.ts';
import { podjedzDoPreta, zaniechajPodjazdu } from './widok.ts';
import { jestObliczona, wynikRamy } from './wynik.ts';

/** Rygiel z komórki zestawienia: ta sama kombinacja, przekrój w tym samym miejscu, a powrót do tabeli. */
export function otworzRygielZKombinacja(u: Uklad, id: string, { xOdPoczatkuRygla: x, kombinacja }: Pick<KomorkaRygla, 'xOdPoczatkuRygla' | 'kombinacja'>, opis: string): void {
  const r = ramaWKombinacjach(u);
  if (!r.ok) return;
  const mnozniki = mnoznikiElementu(r, kombinacja);
  const { strona, widok, stan } = useWidok.getState();
  otworzRygiel(id, {
    wlasne: ({ uwaga }) => ({
      // Na początku listy bywa jeszcze zerowy ciężar własny. Po zmianie schematów lista jest inna i ta kombinacja już jej nie dotyczy.
      pokazany: (sily) => { const przed = sily.length - mnozniki.length; if (przed !== 0 && przed !== 1) return undefined; const w = new Float64Array(sily.length); w.set(mnozniki, przed); return w; },
      uwaga: `Kombinacja: ${opis}. ${uwaga}`,
    }),
    powrot: powrotDo({ strona, widok, stan }),
  });
  useWidok.setState({ widok: '3d', stan: 'sgn', panel: 'przekroj', otwarte: null, zaznaczenie: null, x: null, xPrzypiety: Math.round(x * 100) / 100 });
}

/** Słup z zestawem, który jest tą komórką. Słup sprawdza wszystkie zestawy, a ten tylko pokazuje na początku. */
export function otworzSlupZKombinacja(u: Uklad, id: string, kombinacja: KombinacjaRamy): void {
  const w = wynikSlupa(u, id);
  otworzSlupRamy(id, w.ok ? zestawZKombinacji(w.s, kombinacja) : null);
}

export function otworzRygielRamy(id: string): void {
  if (otworzRygiel(id, { powrot: powrotTutaj() })) useWidok.setState({ strona: 'belka', widok: '3d', panel: null, otwarte: null, zaznaczenie: null, x: null, xPrzypiety: null });
}

const naCoPatrzy = () => {
  const { uklad, powrot } = useUklad.getState();
  const { strona, widok, notka } = useWidok.getState();

  return [uklad, powrot, strona, widok, notka];
};

function odwolajGdyZmieniSieEkran(): () => void {
  const przed = naCoPatrzy();

  const koniec = [useUklad, useWidok].map((stan) => stan.subscribe(() => {
    if (naCoPatrzy().every((v, i) => v === przed[i])) return;

    przestan();
    zaniechajPodjazdu();
  }));

  const przestan = (): void => koniec.forEach((k) => k());

  return przestan;
}

export function otworzPretRamy(id: string): void {
  const { uklad } = useUklad.getState();
  const p = uklad?.prety.find((q) => q.id === id);
  if (!uklad || !p || rysowanie().otwierany || !oceniaProgram(uklad, p) || !jestObliczona(wynikRamy(uklad))) return;

  const slup = daSieOtworzycSlup(uklad, p);
  const przestanPilnowac = odwolajGdyZmieniSieEkran();
  // Reszta ramy blednie, obraz podjeżdża do pręta i dopiero wtedy zmienia się widok, więc widać, skąd on jest.
  ustaw({ otwierany: id, od: null, cel: null, kursor: null });

  podjedzDoPreta(() => {
    przestanPilnowac();
    ustaw({ otwierany: null, narzedzie: null, zaznaczone: { co: 'prety', ids: [id] } });

    if (slup) otworzSlupRamy(id);
    else if (otwieraSieJakZelbet(uklad, p)) otworzRygielRamy(id);
    else otworzStalRamy(id);
  });
}
