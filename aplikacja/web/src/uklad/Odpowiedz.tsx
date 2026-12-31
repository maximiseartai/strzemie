/** Jedno zdanie: co dalej, a gdy konstrukcja jest gotowa, jak pracuje. Pod nim stopień niewyznaczalności i jeden następny krok. */
import { useEffect, useMemo, useState } from 'react';
import { CloudSnow, Lock, Pause, Play, Plus } from 'lucide-react';
import { halaZRamy } from '@strzemie/klimat';
import { wynikPretaStalowego } from '@strzemie/edycja/belka-stalowa';
import { liczonaSprezyscie } from '@strzemie/edycja/zastrzezenia';
import { zapasBelki, type StanKombinacji } from '@strzemie/silnik';
import { odpowiedzStali } from '../stal/slowa.ts';
import { ciagPreta, opisPretaStalowego, zmienUklad as wykonajZmiany, type Uklad, type UkladZmienny, type ZmianaUkladu } from '@strzemie/uklady';
import { Ostrzezenia } from '../powloka/Ostrzezenia.tsx';
import { odpowiedz, oPrecie } from '../powloka/werdykt.ts';
import { zJednostka } from '../format.ts';
import { NazwaUkladu } from '../klimat/NazwaUkladu.tsx';
import { otworzKlimat } from '../klimat/stan.ts';
import { useKamera } from '../kamera/ekran.ts';
import { zUkosa } from '../kamera/rzut.ts';
import { useKolysanie } from '../stan/kolysanie.ts';
import { useUklad, zmienUklad } from '../stan/uklad.ts';
import { Przycisk, Przyciski } from '../ui/index.tsx';
import { ZnakPodpory, ZnakPrzekroju, ZnakSlupa, ZnakWykresow, type Znak } from '../ui/znaki.tsx';
import { wynikSlupa } from '../slup/wynik.ts';
import { daSieOtworzyc } from '@strzemie/edycja/rygiel';
import { otwartyPret } from './otwarty-pret.ts';
import { jestKratownica, dlugoscCiagu, jestZelbetowy, nazwaPoRoli, nazwaPreta, nazwaRygla, pret, rola, uporzadkuj, wPrecie } from '@strzemie/edycja/uklad';
import { otworzPretRamy } from './otworz.ts';
import { naSlupach, podeprzyjNaDole } from './podparcie.ts';
import { ustawPodpore } from '@strzemie/edycja/podpory';
import { useCzekaNaPoprawki } from './poprawki.ts';
import { bezZer } from './rozmieszczenie.ts';
import { schematy } from '@strzemie/edycja/schematy';
import { policzObwiednie } from './Schematy.tsx';
import { odlozPioro, ustaw as ustawRysowanie, useRysowanie, type Pokaz } from './stan.ts';
import { useWidziany } from './useWidziany.ts';
import { silyPreta } from './wykres.ts';
import { jestObliczona, type Obliczona, type Widziany } from './wynik.ts';
import css from '../powloka/odpowiedz.module.css';
import cssPaska from './pasek.module.css';

const zMalej = (t: string): string => t.charAt(0).toLowerCase() + t.slice(1);

/** Rygiel i słup, którym ktoś dobrał zbrojenie, mają prawdziwą odpowiedź z normy. */
export interface OcenaRygla {
  pret: string;
  wytrzyma: boolean;
  zdanie: string;
}

const oceny = new WeakMap<Uklad, OcenaRygla[]>();

function ocen(u: Uklad): OcenaRygla[] {
  let o = oceny.get(u);

  if (!o) {
    o = (u.elementy ?? []).flatMap((e): OcenaRygla[] => {
      if (e.rodzaj === 'stopa') return [];
      const [id] = e.prety as [string];
      const p = pret(u, id);

      if (e.rodzaj === 'slup') {
        const w = wynikSlupa(u, id);

        if (!w.ok) return [];
        const { zdanie, przekroczony } = odpowiedz({ sprawdzenia: w.s.wynik.sprawdzenia, zapas: w.zapas });

        return [{ pret: id, wytrzyma: przekroczony === null, zdanie: oPrecie(zdanie, nazwaPreta(u, p)) }];
      }

      if (e.rodzaj === 'belkaStalowa') {
        const w = wynikPretaStalowego(u, e.id);

        if (!w.ok) return [];
        const { zdanie, przekroczony } = odpowiedzStali(w);

        return [{ pret: id, wytrzyma: przekroczony === null, zdanie: zdanie.replace(opisPretaStalowego(w).przekroj.nazwa, nazwaPoRoli(u, p)) }];
      }

      if (!daSieOtworzyc(u, p)) return [];
      const otwarty = otwartyPret(u, id);
      const belka = otwarty.zUkladu(u);
      const w = otwarty.policzDoKonca(belka);

      if (!w.ok) return [];
      const { zdanie, przekroczony } = odpowiedz({ sprawdzenia: w.analiza.sprawdzenia, zapas: zapasBelki(w), niePeka: false, bezZapasu: false });

      return [{ pret: id, wytrzyma: przekroczony === null, zdanie: oPrecie(zdanie, nazwaRygla(u, p)) }];
    });
    oceny.set(u, o);
  }

  return o;
}

/** Sprawdzenie normy trwa kilkadziesiąt milisekund, więc czeka, aż nic nie jest w ręku. */
export function useOceny(u: Uklad): readonly OcenaRygla[] {
  const wReku = useUklad((s) => s.gest !== null);
  const czeka = useCzekaNaPoprawki(u, !wReku && Boolean(u.elementy?.length));
  const [wynik, ustaw] = useState<{ u: Uklad; oceny: OcenaRygla[] } | null>(null);
  useEffect(() => {
    if (wReku || czeka || !u.elementy?.length) return;
    const zegar = setTimeout(() => ustaw({ u, oceny: ocen(u) }), 0);

    return () => clearTimeout(zegar);
  }, [u, wReku, czeka]);

  return wynik?.u === u ? wynik.oceny : [];
}

/** Ten pręt jest już nazwany w odpowiedzi na górze. */
export const pierwszaZla = (o: readonly OcenaRygla[]): OcenaRygla | undefined => o.find((q) => !q.wytrzyma);

function zdanie(u: Uklad, w: Widziany, zla: OcenaRygla | undefined): string {
  switch (w.stan) {
    case 'pusto': return 'Narysuj pierwszy pręt';
    case 'bezPodpor': return 'Dodaj podpory';
    case 'nieStoi': return 'Konstrukcja się nie trzyma';
    case 'blad': return 'Nie da się policzyć';
    case 'liczyObwiednie': return 'Liczę obwiednię';
    case 'obwiedniaNieudana': return 'Nie udało się policzyć obwiedni';
    case 'bezObciazen': return 'Stoi. Dodaj obciążenie';
    case 'gotowe': {
      if (zla) return zla.zdanie;
      const { M, N } = w.naj;

      if (!jestKratownica(u) && M.wartosc > 0.05) return `Moment do ${zJednostka(M.wartosc, 'moment')} ${wPrecie(u, pret(u, M.pret))}`;

      if (Math.abs(N.wartosc) < 0.05) return 'Obciążenie idzie prosto w podpory';

      return `${N.wartosc < 0 ? 'Ściskanie' : 'Rozciąganie'} do ${zJednostka(Math.abs(N.wartosc), 'sila')} ${wPrecie(u, pret(u, N.pret))}`;
    }

    default: return w satisfies never;
  }
}

/** Skąd jest liczba w zdaniu nad spodem. */
const Z_KOMBINACJI: Record<StanKombinacji, string> = { sgn: 'Największy ze wszystkich kombinacji.', charakterystyczna: 'Największy w kombinacji charakterystycznej.', quasiStala: 'Największy w kombinacji prawie stałej.' };

function podZdaniem(u: Uklad, w: Widziany, co: Pokaz, ciag: boolean, wPrzestrzeni: boolean): string {
  // Kto rysuje pierwszy raz, nie wie, że po kliknięciu pręt idzie dalej.
  if (ciag) return u.prety.length === 0 ? 'Wskaż jego koniec.' : 'Wskaż koniec następnego pręta. Esc albo dwuklik kończy.';

  if (w.stan === 'pusto') return wPrzestrzeni ? 'Zacznij od rzutu na podłodze albo od słupa w górę.' : 'Kliknij początek, a potem koniec.';

  if (w.stan === 'nieStoi') return w.mechanizm.chwiejny ? 'Więzi jest dość, ale źle ustawione.' : `Brakuje więzi: ${w.mechanizm.brakuje}.`;

  if (w.stan === 'blad') return w.tresc;

  if (w.stan === 'obwiedniaNieudana') return 'Każda zmiana ramy liczy ją od nowa. Pojedyncze schematy widać dalej.';

  if (w.stan !== 'gotowe' && w.stan !== 'bezObciazen') return '';
  const { stopien } = w.policzony.wyznaczalnosc;

  if (typeof co === 'object') {
    const s = schematy(u).find((q) => q.p.id === co.schemat)!;

    return `${s.symbol}, ${zMalej(s.nazwa).replace(/\.$/, '')}. Bez współczynników.`;
  }

  if (w.obwiednia) return `${Z_KOMBINACJI[w.obwiednia.stan]} ${liczonaSprezyscie(u)}`;
  const sprezyscie = w.stan === 'gotowe' && u.prety.some((p) => jestZelbetowy(u, p)) ? ` ${liczonaSprezyscie(u)}` : '';

  return `${stopien === 0 ? 'Statycznie wyznaczalna.' : `Statycznie niewyznaczalna, stopień ${stopien}.`}${sprezyscie}`;
}

export function Odpowiedz() {
  const u = useUklad((s) => s.uklad)!;
  const { co, wynik: w } = useWidziany(u);
  const oceny_ = useOceny(u);
  const zla = pierwszaZla(oceny_);
  const tekst = zdanie(u, w, zla);
  const pod = podZdaniem(u, w, co, useRysowanie((s) => s.od !== null && s.ciagnie === null), useKamera((k) => zUkosa(k)));
  const czerwone = w.stan === 'nieStoi' || w.stan === 'blad' || w.stan === 'obwiedniaNieudana' || (w.stan === 'gotowe' && zla !== undefined);
  const wReku = useUklad((s) => s.gest !== null);
  const [ogloszone, oglos] = useState(tekst);

  if (!wReku && ogloszone !== tekst) oglos(tekst);

  return (
    <section className={css.odpowiedz} aria-label="Odpowiedź">
      <div className={cssPaska.zdania}>
        <h1 className={css.zdanie} data-zle={czerwone || undefined}>{tekst}</h1>
        {pod ? <p className={cssPaska.podZdaniem}><NazwaUkladu>{pod}</NazwaUkladu></p> : null}
      </div>
      {jestObliczona(w) ? <Ostrzezenia z={[w]} /> : null}
      <p role="status" className="tylko-czytnik">{ogloszone}</p>
    </section>
  );
}

/** Jeden następny krok. Stoi pod narzędziami, więc one nie zmieniają miejsca, gdy się pojawia. */
export function NastepnyKrok() {
  const u = useUklad((s) => s.uklad)!;
  const { co, wynik: w } = useWidziany(u);
  const zla = pierwszaZla(useOceny(u));
  const wolne = useRysowanie((s) => s.zaznaczone?.co !== 'prety' && s.od === null);

  if (w.stan === 'nieStoi') return <div className={cssPaska.krok} data-krok=""><Poprawki u={u} mechanizm={w.mechanizm} /></div>;

  if (w.stan === 'bezPodpor') return <Podparcie u={u} />;
  const rygiel = w.stan === 'gotowe' && wolne && typeof co === 'string' ? (zla?.pret ?? najbardziejZginany(u, w)) : null;
  // Rama z obciążeniem zmiennym ma kombinacje, a z nich obwiednię. Samo obciążenie stałe nie ma z czego wybierać.
  const doKlimatu = !u.obwiednia && halaZRamy(u).ok;
  const doObwiedni = !u.obwiednia && u.przypadki.length > 1 && u.przypadki.some((p) => p.dzialanie !== 'G');
  const klimat = doKlimatu ? <Przycisk znak={CloudSnow} onClick={() => otworzKlimat()}>Śnieg i wiatr</Przycisk> : null;

  if (w.stan === 'bezObciazen' && wolne && klimat) return <div className={cssPaska.krok} data-krok=""><Przyciski>{klimat}</Przyciski></div>;

  return rygiel === null ? null : (
    <div className={cssPaska.krok} data-krok="">
      <Przyciski>
        <Przycisk znak={ZnakPrzekroju} wariant="glowny" onClick={() => otworzPretRamy(rygiel)}>Otwórz {zMalej(nazwaRygla(u, pret(u, rygiel)))}{rola(u, pret(u, rygiel)) === 'slup' ? '' : ' jak belkę'}</Przycisk>
        {doObwiedni ? <Przycisk znak={ZnakWykresow} onClick={policzObwiednie}>Obwiednia kombinacji</Przycisk> : null}
        {klimat}
      </Przyciski>
    </div>
  );
}

function postaw(po: Uklad | null): void {
  if (!po) return;

  odlozPioro();
  ustawRysowanie({ narzedzie: null, zaznaczone: null, ostatni: null, zapowiedz: null });
  zmienUklad(() => po);
}

const schowajZapowiedz = (): void => ustawRysowanie({ zapowiedz: null });

const zapowiedz = (zrob: () => Uklad | null) => {
  const pokaz = () => ustawRysowanie({ zapowiedz: zrob() });

  return { onPointerEnter: pokaz, onPointerLeave: schowajZapowiedz, onFocus: pokaz, onBlur: schowajZapowiedz };
};

function Podparcie({ u }: { u: Uklad }) {
  const slupy = useMemo(() => naSlupach(u), [u]);
  const naDole = useMemo(() => podeprzyjNaDole(u), [u]);

  useEffect(() => schowajZapowiedz, []);

  if (!slupy && !naDole) return null;

  return (
    <div className={cssPaska.krok} data-krok="">
      <Przyciski>
        {slupy ? <Przycisk znak={ZnakSlupa} wariant="glowny" onClick={() => postaw(slupy.postaw())} {...zapowiedz(slupy.postaw)}>Postaw na słupach {bezZer(slupy.wysokosc)}{'\u202f'}m</Przycisk> : null}
        {naDole ? <Przycisk znak={ZnakPodpory} wariant={slupy ? 'zwykly' : 'glowny'} onClick={() => postaw(naDole)} {...zapowiedz(() => naDole)}>Podeprzyj na dole</Przycisk> : null}
      </Przyciski>
    </div>
  );
}

/** Rygiel, od którego warto zacząć: ten z największym momentem, a z równych dłuższy. */
function najbardziejZginany(u: Uklad, w: Obliczona): string | null {
  let naj: { id: string; M: number; L: number } | null = null;

  for (const [nr, p] of u.prety.entries()) {
    if (!daSieOtworzyc(u, p)) continue;
    const [M, L] = [silyPreta(w, nr).M, dlugoscCiagu(u, ciagPreta(u, p.id))];

    if (!naj || M > naj.M * 1.001 || (M > naj.M * 0.999 && L > naj.L)) naj = { id: p.id, M, L };
  }

  return naj && naj.M > 0.05 ? naj.id : null;
}

// ---------------------------------------------------------------- konstrukcja, która się nie trzyma

const W_KIERUNKU = { x: 'w poziomie', y: 'w pionie', z: 'w bok' } as const;

function nazwaPoprawki(u: Uklad, zmiany: readonly ZmianaUkladu[]): { znak: Znak; nazwa: string } {
  const nazwy = zmiany.map((z) => {
    switch (z.co) {
      case 'podeprzyj': return `${u.wezly.find((w) => w.id === z.wezel)!.podpora ? 'Zablokuj' : 'Podeprzyj'} ${z.wezel} ${W_KIERUNKU[z.ruch as 'x' | 'y' | 'z']}`;
      case 'utwierdz': return `Utwierdź ${z.wezel}`;
      case 'polaczSztywno': return `Połącz sztywno ${z.pret} przy ${pret(u, z.pret)[z.koniec]}`;
      case 'dodajPret': return `Pręt ${z.od}${z.do}`;
      default: return z satisfies never;
    }
  });

  return { znak: zmiany[0]!.co === 'dodajPret' ? Plus : Lock, nazwa: nazwy.map((n, i) => (i === 0 ? n : zMalej(n))).join(' i ') };
}

/** Utwierdzenie trzyma we wszystkich kierunkach, a nie tylko w tym, którego brakowało, bo taki znak stanie na rysunku. */
function popraw(u: Uklad, zmiany: readonly ZmianaUkladu[]): Uklad {
  const utwierdzone = new Set(zmiany.flatMap((z) => (z.co === 'utwierdz' ? [z.wezel] : [])));
  const po = uporzadkuj(wykonajZmiany(u, zmiany.filter((z) => z.co !== 'utwierdz')));

  return utwierdzone.size > 0 ? ustawPodpore(po, utwierdzone, { rodzaj: 'utwierdzenie', kat: 0, wBok: false }) : po;
}

/** Każda z tych zmian sama wystarcza, bo silnik ją sprawdził. */
function Poprawki({ u, mechanizm }: { u: Uklad; mechanizm: UkladZmienny }) {
  const gra = useKolysanie((s) => s.gra);
  const proste = mechanizm.poprawki.filter((z) => z.length < 3).slice(0, 3);

  return (
    <Przyciski>
      {proste.map((zmiany, i) => {
        const { znak, nazwa } = nazwaPoprawki(u, zmiany);

        return <Przycisk key={nazwa} znak={znak} wariant={i === 0 ? 'glowny' : 'zwykly'} onClick={() => zmienUklad((s) => popraw(s, zmiany))}>{nazwa}</Przycisk>;
      })}
      <Przycisk znak={gra ? Pause : Play} onClick={() => useKolysanie.setState({ gra: !gra })}>{gra ? 'Zatrzymaj ruch' : 'Pokaż ruch'}</Przycisk>
    </Przyciski>
  );
}

/** To samo zdanie na górze ekranu, gdy lewy pasek jest schowany. */
export function useKrotkieZdanie(): { tekst: string; zle: boolean } {
  const u = useUklad((s) => s.uklad)!;
  const { wynik: w } = useWidziany(u);

  return { tekst: zdanie(u, w, undefined), zle: w.stan === 'nieStoi' || w.stan === 'blad' || w.stan === 'obwiedniaNieudana' };
}
