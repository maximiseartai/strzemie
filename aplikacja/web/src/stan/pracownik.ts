import { zNaszegoWatku } from './watek.ts';

export interface Umowa {
  readonly pytanie: unknown;
  readonly odpowiedz: unknown;
}

export interface UmowaKawalkow extends Umowa {
  readonly kawalek: unknown;
}

export type DoWatku<Pytanie> = { readonly co: 'policz'; readonly pytanie: Pytanie } | { readonly co: 'przerwij' };

export type ZWatku<Kawalek> = { readonly co: 'kawalek' | 'calosc'; readonly wynik: Kawalek } | { readonly co: 'koniec' | 'blad' | 'liczyDalej' };

export type LiczyDalej = () => void;

const ZNAK_NAJWYZEJ_CO_MS = 1000;

function znakZycia(wyslij: (w: { readonly co: 'liczyDalej' }) => void): LiczyDalej {
  let ostatni = performance.now();

  return () => {
    const teraz = performance.now();

    if (teraz - ostatni < ZNAK_NAJWYZEJ_CO_MS) return;
    ostatni = teraz;
    wyslij({ co: 'liczyDalej' });
  };
}

const sluchaj = <Pytanie>(odbierz: (zlecenie: DoWatku<Pytanie>) => void): void => self.addEventListener('message', zNaszegoWatku(odbierz));

export function odpowiadaj<U extends Umowa = never>(policz: (pytanie: NoInfer<U['pytanie']>, liczyDalej: LiczyDalej) => NoInfer<U['odpowiedz']>): void {
  const wyslij = (w: ZWatku<U['odpowiedz']>): void => self.postMessage(w);

  sluchaj<U['pytanie']>((zlecenie) => {
    if (zlecenie.co === 'policz') wyslij({ co: 'calosc', wynik: policz(zlecenie.pytanie, znakZycia(wyslij)) });
  });
}

const odbierzWiadomosci = (): Promise<void> => new Promise((dalej) => { setTimeout(dalej); });

export function odpowiadajKawalkami<U extends UmowaKawalkow = never>(policz: (pytanie: NoInfer<U['pytanie']>, liczyDalej: LiczyDalej) => Generator<NoInfer<U['kawalek']>, NoInfer<U['kawalek']> | undefined>, bezKopiowania: (kawalek: NoInfer<U['kawalek']>) => Transferable[] = () => []): void {
  const przerwanie = { proszone: false };

  const wyslij = (w: ZWatku<U['kawalek']>): void => self.postMessage(w, { transfer: 'wynik' in w ? bezKopiowania(w.wynik) : [] });

  const oddajPoKolei = async (kawalki: ReturnType<typeof policz>): Promise<void> => {
    const kawalek = kawalki.next();

    if (kawalek.done) return wyslij(kawalek.value === undefined ? { co: 'koniec' } : { co: 'calosc', wynik: kawalek.value });
    wyslij({ co: 'kawalek', wynik: kawalek.value });
    await odbierzWiadomosci();

    if (przerwanie.proszone) return wyslij({ co: 'koniec' });

    return oddajPoKolei(kawalki);
  };

  const odpowiedz = async (pytanie: U['pytanie']): Promise<void> => oddajPoKolei(policz(pytanie, znakZycia(wyslij)));

  sluchaj<U['pytanie']>((zlecenie) => {
    przerwanie.proszone = zlecenie.co === 'przerwij';

    if (zlecenie.co === 'policz') odpowiedz(zlecenie.pytanie).catch(() => wyslij({ co: 'blad' }));
  });
}
