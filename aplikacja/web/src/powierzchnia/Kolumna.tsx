/** Lewy pasek: jedno zdanie, na co patrzę, czym rysuję, zaznaczona rzecz i dane całości. */
import { zGranic } from '@strzemie/silnik';
import { useMemo, useState, type KeyboardEvent, type ReactNode } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ChevronRight, Circle, Lock, Pause, Play, RotateCcw, Square, Trash2 } from 'lucide-react';
import type { IdOddzialywania } from '@strzemie/silnik';
import { najmniejszaGrubosc, pretyNaMetr, srodowiskoPlyty, trzymaSrednio, WARSTWY, type Kratownica, type Plyta, type Powierzchnia, type PrzebicieWMiejscu, type Tarcza, type Warstwa } from '@strzemie/powierzchnie';
import { ZNAK_GRUPY, ZNAK_OBCIAZENIA } from '../dane/ikony.tsx';
import { OPCJE_BETONU, OPCJE_EKSPOZYCJI, OPCJE_POCHODZENIA, OPCJE_STALI } from '../dane/opisy.ts';
import { WyborZRysunku } from '../dane/WyborZRysunku.tsx';
import { liczba, wykorzystanie, zapis, zJednostka } from '../format.ts';
import { useKolysanie } from '../stan/kolysanie.ts';
import { otworzPowierzchnie, usePowierzchnia, zakonczGestPowierzchni, zmienPowierzchnie } from '../stan/powierzchnia.ts';
import { useWidok } from '../stan/widok.ts';
import { KRESKA, PoleLiczbowe, Przycisk, Przyciski, Segmenty } from '../ui/index.tsx';
import { ZnakKraty, ZnakNitek, ZnakObrysu, ZnakPlyty, ZnakPodpory, ZnakPreta, ZnakPretow, ZnakSciany, ZnakUgiecia, ZnakWykresow, type Znak } from '../ui/znaki.tsx';
import { PoleNarzedzia, PoleWyboruUkladu, Wiersz, ZaznacznikUkladu } from '../uklad/Pola.tsx';
import { bezZer } from '../uklad/rozmieszczenie.ts';
import { poPorazce } from '../stan/porazka.ts';
import { KLAWISZ, usunZaznaczone, wybierzNarzedzie } from './klawisze.ts';
import { jestPoliczone, type Policzone, type WynikPlyty, type WynikTarczy } from '@strzemie/edycja/powierzchnia-wynik';
import {
  bezKratownicy, brzegPlyty, dodajRozlozone, krawedz, lezy, linie, maCiezar, obszar, obszarOtworu, pochodzenie, podeprzyjZwykle, przesunNaroze, przesunWezel, rodzajPodpory, ustawBrzeg, ustawLezenie, ustawOtwor, ustawPochodzenie, wPodkladce, zCiezarem, zmienObciazenie, zmienPodpore,
  zmienPromien, zmienRodzajPodpory, type Brzeg, type Obciazenie, type Podpora, type RodzajPodparcia,
} from '@strzemie/edycja/powierzchnia';
import { SLABY } from './Nakladka.tsx';
import { najwiekszeUgiecie } from './obraz.ts';
import { ustaw, useEkran, zaznacz, type Narzedzie, type Pokaz } from './stan.ts';
import { Szczyt } from './Szczyt.tsx';
import { wartoscObciazenia, zWartoscia } from './wpisy.ts';
import { coZPrzebiciem, idPrzebicia, nazwaPrzebicia, nieWytrzyma, wgWykorzystania } from '@strzemie/edycja/przebicie-plyty';
import { coZRysa, NAZWA_RYSY, rysyWgWykorzystania, zaSzeroka } from '@strzemie/edycja/rysy-plyty';
import { coZeScinaniem, nazwaScinania, nieWytrzymaScinania, scinanieWgWykorzystania } from '@strzemie/edycja/scinanie-plyty';
import { bezWspolczynnikow, pusta, WSPOLCZYNNIKI } from '@strzemie/edycja/powierzchnia-wzory';
import { ZASTRZEZENIE_POWIERZCHNI } from '@strzemie/edycja/zastrzezenia';
import { kratownicaNaEkranie, kratownicyNieZnaleziono, podpowiedzDla, policzonaKratownica, pretDoRownowagi, useWynik, type StanWyniku } from './wynik.ts';
import css from './powierzchnia.module.css';
import cssOdpowiedzi from '../powloka/odpowiedz.module.css';
import cssPaska from '../uklad/pasek.module.css';
import { wymagane } from '@strzemie/silnik/krotki';
import { obciazeniaZ, podporyZ } from './czesci.ts';

export function Rysowanie({ p }: { p: Powierzchnia }) {
  const stoi = p.obrys.length > 0;
  return (
    <section className={cssPaska.pasek} aria-label="Rysowanie" onKeyDown={klawiszPola}>
      {stoi ? <CoWidac p={p} /> : <Rodzaj p={p} />}<NastepnyKrok p={p} /><Narzedzia p={p} /><OpcjeNarzedzia p={p} /><Zaznaczone p={p} /><Szczyt p={p} />{stoi ? <Dane p={p} /> : null}
    </section>
  );
}

/** Enter i Esc oddają klawiaturę rysunkowi, więc zaraz po wpisaniu liczby działają skróty narzędzi. */
function klawiszPola(e: KeyboardEvent): void {
  if (!(e.target instanceof HTMLInputElement) || e.target.type === 'checkbox' || (e.key !== 'Enter' && e.key !== 'Escape')) return;
  e.preventDefault();
  e.target.blur();
  document.querySelector<HTMLElement>('[data-rysunek]')?.focus({ preventScroll: true });
}

// ---------------------------------------------------------------- odpowiedź

interface Zdanie { tekst: string; pod: string; zle: boolean; zlePod?: boolean }

/** Kratownica bez przekątnych stoi tylko pod niektórymi układami obciążeń, więc jej ściągi nie obejmują pozostałych. */
function nieStoi(p: Powierzchnia, mnozniki: readonly number[]): string {
  const brak = p.obciazenia.filter((o) => mnozniki[p.przypadki.findIndex((v) => v.id === o.przypadek)] === 0).map((o) => o.nazwa ?? o.id);
  const kiedy = brak.length === 0 ? 'Przy innych proporcjach obciążeń' : `Bez ${brak.length === 1 ? 'obciążenia' : 'obciążeń'} ${brak.join(', ').replace(/, ([^,]*)$/, ' i $1')}`;
  return `${kiedy} ta kratownica nie stoi, więc jej ściągi tego układu nie obejmują.`;
}

const bezObciazen = (w: Policzone): boolean => (w.praca === 'tarcza' ? w.reakcje.every((r) => Math.hypot(r.x, r.y) < 1e-6) : najwiekszeUgiecie(w).dol + najwiekszeUgiecie(w).gora < 1e-9);

function zwyklyDopisek(p: Powierzchnia): string {
  if (p.praca === 'plyta') return ZASTRZEZENIE_POWIERZCHNI.plyta;
  const ciezar = maCiezar(p) ? ' Ciężar ściany zbiera się po drodze, więc jest w reakcji, a nitek nie ma.' : '';

  return `Policzone w podporze dają jej reakcję.${ciezar} ${ZASTRZEZENIE_POWIERZCHNI.tarcza}`;
}

function scietaAlboPopekana({ dokument, zbrojenie }: WynikPlyty): string | undefined {
  const [scieta] = scinanieWgWykorzystania(zbrojenie?.scinanie.filter(nieWytrzymaScinania) ?? []);

  if (scieta) return `${nazwaScinania(dokument, scieta)}: ${coZeScinaniem(scieta)}`;
  const [rysa] = rysyWgWykorzystania(zbrojenie?.rysy.filter(zaSzeroka) ?? []);

  return rysa && `Rysy ${NAZWA_RYSY[rysa.warstwa].toLowerCase()} będą za szerokie. ${coZRysa(rysa)}`;
}

function przebitaPlyta(p: Plyta, m: PrzebicieWMiejscu): string {
  if (m.rodzaj === 'docisk') return `${nazwaPrzebicia(p, m)}: ${coZPrzebiciem(m)}`;
  const rada = m.gruboscBezPretowMm === null ? 'Daj większe pole.' : `Wystarczy grubość ${zJednostka(m.gruboscBezPretowMm, 'wymiar')}.`;

  return `${nazwaPrzebicia(p, m)} przebije płytę, wykorzystanie ${wykorzystanie(m.wykorzystanie)}. ${rada}`;
}

const czego = (p: Powierzchnia): string => (p.praca === 'tarcza' ? 'ściany' : 'płyty');

function zdanie(p: Powierzchnia, { wynik, nieudany }: Pick<StanWyniku, 'wynik' | 'nieudany'>, pokaz: Pokaz, kierunek: 'x' | 'y', strona: 'dol' | 'gora', rogow: number): Zdanie {
  const nazwa = p.praca === 'tarcza' ? 'Ściana' : 'Płyta';

  if (p.obrys.length === 0) return { tekst: `Narysuj ${p.praca === 'tarcza' ? 'ścianę' : 'płytę'}`, zle: false, pod: rogow === 0 ? 'Wskaż pierwszy róg.' : rogow === 1 ? 'Wskaż przeciwległy róg albo koniec krawędzi.' : 'Wskaż następny róg. Klik w pierwszy zamyka kształt.' };
  if (p.podpory.length === 0) return { tekst: 'Dodaj podpory', pod: '', zle: false };
  if (!wynik) return nieudany ? { tekst: `Nie udało się policzyć ${czego(p)}`, pod: poPorazce(nieudany, 'Każda zmiana liczy ją od nowa.', 'Uprość kształt albo zmniejsz liczbę przypadków obciążenia.'), zle: true } : { tekst: 'Liczę', pod: '', zle: false };
  if (!jestPoliczone(wynik)) return { tekst: wynik.uwagi[0]?.pole === 'obrys' ? 'Takiego kształtu nie da się wyciąć' : `${nazwa} się nie trzyma`, pod: wynik.uwagi.map((u) => u.tresc).join(' '), zle: true };
  if (bezObciazen(wynik)) return { tekst: 'Stoi. Dodaj obciążenie', pod: '', zle: false };
  if (wynik.praca === 'tarcza') {
    const [od, dokad] = wynik.naNitke;
    // Dwa obciążenia, które nie dzielą się na całe nitki, dają nitki o kilka procent różne.
    const nitki: Zdanie = { tekst: dokad - od < 0.005 * dokad ? `Jedna nitka niesie ${bezZer(od, 1)}\u202fkN` : `Jedna nitka niesie około ${zapis((od + dokad) / 2, dokad < 10 ? 1 : 0)}\u202fkN`, zle: false, pod: zwyklyDopisek(p) };
    // Zanim powstanie kratownica nowego kształtu, na ścianie płyną nitki, więc i zdanie mówi o nich.
    if (pokaz !== 'kratownica') return nitki;
    const k = kratownicaNaEkranie(p);
    const q = k && policzonaKratownica(p, k, wynik);
    const podpowiedz = podpowiedzDla(p);

    const nieZnaleziono = kratownicyNieZnaleziono(p);

    if (!q && nieZnaleziono) return { tekst: 'Nie udało się poszukać kratownicy', pod: poPorazce(nieZnaleziono, 'Każda zmiana ściany szuka jej od nowa.', 'Uprość kształt ściany.'), zle: true };

    if (!q) return podpowiedz === undefined ? nitki : { tekst: 'Tu nie ma prostej kratownicy', pod: 'Przesuń otwór albo narysuj pręty między podporami i siłami.', zle: false };
    if (!q.wRownowadze) return { tekst: 'Kratownica nie jest w równowadze', pod: q.uwagi.find((u) => u.poziom === 'blad')?.tresc ?? '', zle: true };
    const zla = q.uwagi.find((u) => u.poziom === 'blad');
    const wzor = podpowiedz?.masa;
    const roznica = p.praca === 'tarcza' && p.kratownica && wzor !== undefined ? q.masaSciagow - wzor : null;
    const obok = roznica === null ? '' : Math.abs(roznica) < 0.5 ? 'Tyle samo co podpowiedź.' : `${zapis(Math.abs(roznica), 0)}\u202fkg ${roznica < 0 ? 'mniej' : 'więcej'} niż podpowiedź.`;
    const zle = zla?.tresc ?? (q.nieStoi && nieStoi(p, q.nieStoi));
    return { tekst: `Ściągi ważą ${zapis(q.masaSciagow, 0)}\u202fkg`, zle: false, pod: zle ?? `${obok} ${ZASTRZEZENIE_POWIERZCHNI.tarcza}`.trim(), zlePod: zle !== null };
  }
  // O szczycie pod siłą w punkcie mówi osobny blok pod narzędziami, a przy prętach to on zdecydował o rozstawie.
  const uwaga = [...wynik.uwagi, ...(wynik.zbrojenie?.uwagi.filter((u) => u.poziom === 'blad' || (pokaz === 'prety' && u.pole !== '')) ?? [])][0];
  const przebity = wgWykorzystania(wynik.zbrojenie?.przebicie.filter(nieWytrzyma) ?? [])[0];
  const zle = uwaga?.tresc ?? (przebity ? przebitaPlyta(wynik.dokument, przebity) : scietaAlboPopekana(wynik));
  const pod = zle ?? zwyklyDopisek(p);

  if (pokaz === 'momenty') {
    let naj = 0;
    for (let i = kierunek === 'x' ? 0 : 1; i < 3 * wynik.siatka.wierzcholki; i += 3) naj = Math.max(naj, Math.abs(wymagane(wynik.momenty[i], 'momenty pręta')));

    return { tekst: `Moment do ${zapis(naj, 1)}\u202fkNm na metr`, pod, zle: false, zlePod: zle !== undefined };
  }
  if (pokaz === 'prety') {
    const q = wynik.zbrojenie?.prety;
    if (!q) return nieudany ? { tekst: 'Nie udało się dobrać prętów', pod: poPorazce(nieudany, 'Każda zmiana płyty dobiera je od nowa.', 'Uprość kształt albo zmniejsz liczbę przypadków obciążenia.'), zle: true } : { tekst: 'Liczę', pod, zle: false };
    // Zdanie mówi o tej stronie płyty, którą widać, i o kierunku, w którym pręty stoją gęściej.
    const [slowo, swoje] = strona === 'dol' ? ['Dołem', [q.dolX, q.dolY]] as const : ['Górą', [q.goraX, q.goraY]] as const;
    const najgesciej = swoje.flatMap((v) => (v && v !== 'zaGesto' ? [v] : [])).sort((x, y) => x.rozstaw - y.rozstaw)[0];
    const tekst = swoje.includes('zaGesto') ? `${slowo} pręty stałyby za gęsto` : najgesciej ? `${slowo} ⌀${liczba(najgesciej.srednica, 'wymiar')} co ${zJednostka(najgesciej.rozstaw, 'wymiar')}` : `${slowo} bez prętów`;

    return { tekst, pod, zle: false, zlePod: zle !== undefined };
  }

  return { tekst: `Płyta ugina się o ${zJednostka(1000 * najwiekszeUgiecie(wynik).dol, 'ugiecie')}`, pod, zle: false, zlePod: zle !== undefined };
}

export function Odpowiedz({ p }: { p: Powierzchnia }) {
  const stanWyniku = useWynik();
  const { pokaz, kierunek, strona, pioro } = useEkran();
  const { tekst, pod, zle, zlePod } = zdanie(p, stanWyniku, pokaz, kierunek, strona, pioro.length);
  const wReku = usePowierzchnia((s) => s.gest !== null);
  const [ogloszone, oglos] = useState(tekst);
  if (!wReku && ogloszone !== tekst) oglos(tekst);
  return (
    <section className={cssOdpowiedzi.odpowiedz} aria-label="Odpowiedź">
      <div className={`${cssPaska.zdania} ${css.miejsceNaOdpowiedz}`} data-miejsce-na={zwyklyDopisek(p)}>
        <div>
          <h1 className={cssOdpowiedzi.zdanie} data-zle={zle || undefined}>{tekst}</h1>
          {pod ? <p className={`${cssPaska.podZdaniem} ${zlePod ? css.zleZdanie : ''}`}>{pod}</p> : null}
        </div>
      </div>
      <p role="status" className="tylko-czytnik">{ogloszone}</p>
    </section>
  );
}

// ---------------------------------------------------------------- na co patrzę

const etykieta = (Z: Znak, tekst: string) => <span className={css.etykieta}><Z strokeWidth={KRESKA} aria-hidden />{tekst}</span>;

function CoWidac({ p }: { p: Powierzchnia }) {
  const { pokaz, kierunek, strona } = useEkran();
  const { dobry: w } = useWynik();
  const pokazNaRysunku = (v: Pokaz) => { ustaw({ pokaz: v, zaznaczone: null, narzedzie: null }); useWidok.setState((s) => (s.widok === '3d' ? s : { widok: '3d' })); };
  if (p.podpory.length === 0) return null;
  if (p.praca === 'tarcza') {
    return (
      <div className={css.blok}>
        <Segmenty<Pokaz> nazwa="Co widać na ścianie" wartosc={pokaz} opcje={[{ wartosc: 'nitki', etykieta: etykieta(ZnakNitek, 'Droga siły') }, { wartosc: 'kratownica', etykieta: etykieta(ZnakKraty, 'Kratownica') }]} onZmiana={pokazNaRysunku} />
        {pokaz === 'kratownica' ? <Slabe p={p} w={w} /> : null}
        {pokaz === 'kratownica' && p.kratownica ? <Przycisk znak={RotateCcw} onClick={() => { zmienPowierzchnie((q) => (q.praca === 'tarcza' ? bezKratownicy(q) : q)); zaznacz(null); }}>Podpowiedz od nowa</Przycisk> : null}
      </div>
    );
  }
  return (
    <div className={css.blok}>
      <Segmenty<Pokaz> nazwa="Co widać na płycie" wartosc={pokaz} opcje={[{ wartosc: 'ugiecie', etykieta: etykieta(ZnakUgiecia, 'Ugięcie') }, { wartosc: 'momenty', etykieta: etykieta(ZnakWykresow, 'Momenty') }, { wartosc: 'prety', etykieta: etykieta(ZnakPretow, 'Pręty') }]} onZmiana={pokazNaRysunku} />
      <WyborBrzegu p={p} />
      {pokaz === 'ugiecie' && p.podpory.some((v) => v.rodzaj === 'krawedz' && !trzymaSrednio(v)) ? <Naroza p={p} /> : null}
      {pokaz === 'momenty' ? <Segmenty<'x' | 'y'> nazwa="Kierunek" wartosc={kierunek} opcje={[{ wartosc: 'x', etykieta: 'Wzdłuż x' }, { wartosc: 'y', etykieta: 'Wzdłuż y' }]} onZmiana={(v) => ustaw({ kierunek: v })} /> : null}
      {pokaz === 'prety' ? <><Segmenty<'dol' | 'gora'> nazwa="Które pręty" wartosc={strona} opcje={[{ wartosc: 'dol', etykieta: 'Dołem' }, { wartosc: 'gora', etykieta: 'Górą' }]} onZmiana={(v) => ustaw({ strona: v })} /><LiczbyPretow p={p} w={w} strona={strona} /></> : null}
    </div>
  );
}

function WyborBrzegu({ p }: { p: Plyta }) {
  const brzeg = brzegPlyty(p);

  if (brzeg === null) return null;

  return (
    <Segmenty<Brzeg>
      nazwa="Brzeg płyty"
      wartosc={brzeg}
      opcje={[{ wartosc: 'luk', etykieta: 'Brzeg to łuk' }, { wartosc: 'proste', etykieta: 'Proste krawędzie' }]}
      onZmiana={(v) => zmienPowierzchnie((q) => (q.praca === 'plyta' ? ustawBrzeg(q, v === 'luk') : q))}
    />
  );
}

/** Swobodnie podparte naroże chce się unieść. Albo coś je trzyma, albo płyta tylko leży i naprawdę odstaje. */
const Naroza = ({ p }: { p: Plyta }) => (
  <Segmenty<'trzyma' | 'lezy'> nazwa="Naroża" wartosc={lezy(p) ? 'lezy' : 'trzyma'} opcje={[{ wartosc: 'trzyma', etykieta: 'Naroża trzymane' }, { wartosc: 'lezy', etykieta: 'Tylko leżą' }]} onZmiana={(v) => zmienPowierzchnie((q) => (q.praca === 'plyta' ? ustawLezenie(q, v === 'lezy') : q))} />
);

function Slabe({ p, w }: { p: Tarcza; w: Policzone | null }) {
  const k = kratownicaNaEkranie(p);
  const q = k && w?.praca === 'tarcza' ? policzonaKratownica(p, k, w) : null;
  if (!q) return null;
  const naj = Math.max(...q.prety.map((r) => Math.abs(r.N)));
  const ile = q.prety.filter((r) => Math.abs(r.N) < SLABY * naj).length;
  return ile === 0 ? null : <p className={cssPaska.dopisek}>{ile} z {q.prety.length} prętów niesie mniej niż 5% największej siły, więc są narysowane cienko.</p>;
}

const NAZWA_WARSTWY: Record<Warstwa, string> = { dolX: 'Wzdłuż x', dolY: 'Wzdłuż y', goraX: 'Wzdłuż x', goraY: 'Wzdłuż y' };
function LiczbyPretow({ p, w, strona }: { p: Plyta; w: Policzone | null; strona: 'dol' | 'gora' }) {
  const z = w?.praca === 'plyta' ? w.zbrojenie : null;
  if (!z) return null;
  const warstwy = WARSTWY.filter((k) => k.startsWith(strona));
  if (warstwy.every((k) => z.prety[k] === null)) return <p className={cssPaska.dopisek}>Górą nic płyty nie rozciąga, więc prętów nie potrzeba.</p>;
  return (
    <dl className={css.liczby}>
      {warstwy.map((k) => {
        const q = z.prety[k];
        return <div key={k}><dt>{NAZWA_WARSTWY[k]}</dt><dd>{q === null ? 'niepotrzebne' : q === 'zaGesto' ? `⌀${liczba(p.zbrojenie.srednica, 'wymiar')} stałyby za gęsto` : <><strong>⌀{liczba(q.srednica, 'wymiar')} co {liczba(q.rozstaw, 'wymiar')}</strong><small>trzeba {liczba(Math.max(z.najwieksze[k].As, z.minimalne[k.endsWith('X') ? 'x' : 'y']), 'pole')}, jest {zJednostka(q.As, 'pole')} na metr</small></>}</dd></div>;
      })}
    </dl>
  );
}

/** Pusta kartka: to samo pióro rysuje ścianę, na którą patrzy się z boku, i płytę, na którą patrzy się z góry. */
const Rodzaj = ({ p }: { p: Powierzchnia }) => (
  <div className={css.blok}>
    <Segmenty<Powierzchnia['praca']> nazwa="Co rysuję" wartosc={p.praca} opcje={[{ wartosc: 'tarcza', etykieta: etykieta(ZnakSciany, 'Ściana') }, { wartosc: 'plyta', etykieta: etykieta(ZnakPlyty, 'Płyta') }]} onZmiana={(v) => { otworzPowierzchnie(pusta(v)); }} />
  </div>
);

// ---------------------------------------------------------------- następny krok

function NastepnyKrok({ p }: { p: Powierzchnia }) {
  const wynik = useWynik((s) => s.wynik);
  const gra = useKolysanie((s) => s.gra);
  const pokaz = useEkran((s) => s.pokaz);
  const wReku = usePowierzchnia((s) => s.gest !== null);
  if (p.obrys.length === 0) return null;
  const podeprzyj = <Przycisk znak={ZnakPodpory} wariant="glowny" onClick={() => zmienPowierzchnie(podeprzyjZwykle)}>{p.praca === 'tarcza' ? 'Postaw na dwóch słupach' : 'Podeprzyj na obwodzie'}</Przycisk>;
  if (p.podpory.length === 0) return <div className={cssPaska.krok} data-krok="">{podeprzyj}</div>;
  if (!wynik) return null;
  if (!jestPoliczone(wynik)) {
    if (wynik.uwagi[0]?.pole === 'obrys') return null;
    const wPoziomie = p.praca === 'tarcza' && p.podpory.every((v) => v.x === 'wolny');
    return (
      <div className={cssPaska.krok} data-krok="">
        <Przyciski>
          {wPoziomie ? <Przycisk znak={Lock} wariant="glowny" onClick={() => zmienPowierzchnie((q) => zmienPodpore(q, wymagane(q.podpory[0], 'podpora').id, (v) => ('ugiecie' in v ? v : { ...v, x: 'zablokowany' })))}>Zablokuj w poziomie</Przycisk> : podeprzyj}
          {wynik.ruch ? <Przycisk znak={gra ? Pause : Play} onClick={() => useKolysanie.setState({ gra: !gra })}>{gra ? 'Zatrzymaj ruch' : 'Pokaż ruch'}</Przycisk> : null}
        </Przyciski>
      </div>
    );
  }
  const kratownica = pokaz === 'kratownica' && !wReku ? kratownicaNaEkranie(p) : null;
  if (wynik.praca === 'tarcza' && p.praca === 'tarcza' && kratownica) return <BrakujacyPret p={p} k={kratownica} w={wynik} />;
  if (!bezObciazen(wynik)) return null;
  const gora = (q: Powierzchnia): Powierzchnia => { const o = obszar(q.obrys); return dodajRozlozone(q, q.praca === 'tarcza' ? { x: (o.x0 + o.x1) / 2, y: o.y1 } : q.obrys.reduce((s, v) => ({ x: s.x + v.x / q.obrys.length, y: s.y + v.y / q.obrys.length }), { x: 0, y: 0 }), q.praca === 'tarcza' ? 100 : 10, null)?.p ?? q; };

  return <div className={cssPaska.krok} data-krok=""><Przycisk znak={ZNAK_OBCIAZENIA.liniowe} wariant="glowny" onClick={() => zmienPowierzchnie(gora)}>{p.praca === 'tarcza' ? 'Obciąż górną krawędź' : 'Obciąż całą płytę'}</Przycisk></div>;
}

/** Czworokąt bez przekątnej stoi tylko pod jednym układem sił. Pręt z przycisku sam wystarcza, bo silnik go sprawdził. */
function BrakujacyPret({ p, k, w }: { p: Tarcza; k: Kratownica; w: WynikTarczy }) {
  const pret = useMemo(() => { const q = policzonaKratownica(p, k, w); return q && (!q.wRownowadze || q.nieStoi) ? pretDoRownowagi(p, k, w) : null; }, [p, k, w]);

  return pret && <div className={cssPaska.krok} data-krok=""><Przycisk znak={ZnakPreta} wariant="glowny" onClick={() => zmienPowierzchnie((q) => (q.praca === 'tarcza' ? { ...q, kratownica: { ...k, prety: [...k.prety, pret] } } : q))}>Dodaj pręt {pret.od}–{pret.do}</Przycisk></div>;
}

// ---------------------------------------------------------------- narzędzia

function Narzedzia({ p }: { p: Powierzchnia }) {
  const { narzedzie, pokaz } = useEkran();
  const lista: { id: Narzedzie; nazwa: string; znak: Znak }[] = [
    { id: 'obrys', nazwa: p.obrys.length === 0 ? 'Obrys' : 'Otwór', znak: ZnakObrysu }, { id: 'podpora', nazwa: 'Podpora', znak: ZnakPodpory }, { id: 'sila', nazwa: 'Siła', znak: ZNAK_OBCIAZENIA.sila }, { id: 'rozlozone', nazwa: 'Obciążenie', znak: ZNAK_OBCIAZENIA.liniowe },
    ...(pokaz === 'kratownica' ? [{ id: 'pret' as const, nazwa: 'Pręt', znak: ZnakPreta }] : []),
  ];
  return (
    <div className={css.narzedzia} role="group" aria-label="Narzędzia">
      {(p.obrys.length === 0 ? lista.slice(0, 1) : lista).map(({ id, nazwa, znak }) => (
        <Przycisk key={id} znak={znak} aria-pressed={narzedzie === id} title={`Klawisz ${KLAWISZ[id]}`} aria-keyshortcuts={KLAWISZ[id]} onClick={() => wybierzNarzedzie(narzedzie === id ? null : id)}>{nazwa}</Przycisk>
      ))}
    </div>
  );
}

const NAZWA_PODPARCIA: Record<RodzajPodparcia, string> = { nieprzesuwna: 'Nieprzesuwna', przesuwna: 'Przesuwna', krawedz: 'Cała krawędź', podparta: 'Podparta', utwierdzona: 'Utwierdzona', slup: 'Słup' };
/** Mały rysunek podparcia: słup, słup na rolce, krawędź na ścianie, krawędź zamocowana. */
const RYSUNEK_PODPARCIA: Record<RodzajPodparcia, string> = {
  nieprzesuwna: 'M4 6H40M22 6 15 17H29ZM11 17H33M14 17 10 22M21 17 17 22M28 17 24 22', przesuwna: 'M4 6H40M22 6 15 16H29ZM11 20.500H33', krawedz: 'M4 6H40M4 11H40M8 11 4 17M16 11 12 17M24 11 20 17M32 11 28 17M40 11 36 17',
  podparta: 'M4 8H40M4 14H9M14 14H19M24 14H29M34 14H39', utwierdzona: 'M4 8H40M8 8 4 15M16 8 12 15M24 8 20 15M32 8 28 15M40 8 36 15', slup: 'M15 4H29V18H15ZM15 4 29 18M29 4 15 18',
};
function WyborPodparcia({ p, wartosc, onZmiana, bezSlupa = false }: { p: Powierzchnia; wartosc: RodzajPodparcia; onZmiana: (r: RodzajPodparcia) => void; bezSlupa?: boolean }) {
  const lista: RodzajPodparcia[] = p.praca === 'tarcza' ? ['nieprzesuwna', 'przesuwna', 'krawedz'] : bezSlupa ? ['podparta', 'utwierdzona'] : ['podparta', 'utwierdzona', 'slup'];
  return (
    <WyborZRysunku nazwa="Rodzaj podpory" wartosc={wartosc} odRazu={3} onZmiana={onZmiana} opcje={lista.map((r) => ({ wartosc: r, nazwa: NAZWA_PODPARCIA[r], podpis: NAZWA_PODPARCIA[r], rysunek: <svg viewBox="0 0 44 24" width={44} height={24} fill="none" stroke="currentColor" strokeWidth={1.5} aria-hidden><path d={RYSUNEK_PODPARCIA[r]} /></svg> }))} />
  );
}

function OpcjeNarzedzia({ p }: { p: Powierzchnia }) {
  const { narzedzie, zaznaczone, podpora, sila, rozlozone, pioro } = useEkran();
  if (!narzedzie || zaznaczone) return null;
  switch (narzedzie) {
    case 'obrys': return p.obrys.length === 0 ? null : <p className={`${css.dopisek}`}>{pioro.length === 0 ? 'Wskaż róg okna. Prostokąt przeciągnięty przez krawędź wytnie drzwi.' : 'Wskaż przeciwległy róg.'}</p>;
    case 'podpora': return <div className={cssPaska.pola}><WyborPodparcia p={p} wartosc={p.praca === 'tarcza' ? (['nieprzesuwna', 'przesuwna', 'krawedz'].includes(podpora) ? podpora : 'nieprzesuwna') : ['podparta', 'utwierdzona', 'slup'].includes(podpora) ? podpora : 'podparta'} onZmiana={(v) => ustaw({ podpora: v })} /></div>;
    case 'sila': return <div className={cssPaska.pola}><PoleNarzedzia nazwa="Wartość" jednostka="kN" wartosc={sila} onZmiana={(v) => ustaw({ sila: v })} /></div>;
    case 'rozlozone': return <div className={cssPaska.pola}><PoleNarzedzia nazwa="Wartość" jednostka={p.praca === 'tarcza' ? 'kN/m' : 'kN/m²'} wartosc={rozlozone} onZmiana={(v) => ustaw({ rozlozone: v })} /></div>;
    case 'pret': return <p className={css.dopisek}>Pociągnij od węzła do węzła. W pustym miejscu powstanie nowy.</p>;
    default: return narzedzie satisfies never;
  }
}

// ---------------------------------------------------------------- pola

interface PropsPola { nazwa: string; jednostka: string; wartosc: number; krok?: number; miejsca?: number; min?: number; max?: number; zmien: (p: Powierzchnia, v: number) => Powierzchnia }
/** Zmiana wpisana w pole to jeden krok cofania. */
const Pole = ({ nazwa, zmien, krok = 0.1, miejsca = 3, ...reszta }: PropsPola) => <PoleLiczbowe etykieta={nazwa} krok={krok} miejsca={miejsca} {...reszta} onZmiana={(v) => zmienPowierzchnie((p) => zmien(p, v), `pole:${nazwa}`)} onKoniec={zakonczGestPowierzchni} />;

const Grupa = ({ nazwa, children }: { nazwa: string; children: ReactNode }) => <section className={cssPaska.zaznaczone} aria-label={nazwa}><h2>{nazwa}</h2>{children}</section>;
const Liczby = ({ wiersze }: { wiersze: readonly (readonly [string, string])[] }) => <dl className={cssPaska.sily}>{wiersze.map(([n, v]) => <div key={n}><dt>{n}</dt><dd>{v}</dd></div>)}</dl>;
const Usun = ({ nazwa = 'Usuń' }: { nazwa?: string }) => <Przyciski><Przycisk znak={Trash2} onClick={usunZaznaczone}>{nazwa}</Przycisk></Przyciski>;

function Zaznaczone({ p }: { p: Powierzchnia }) {
  const z = useEkran((s) => s.zaznaczone);
  const { wynik, dobry } = useWynik();
  // Reakcje i siły poprzedniego kształtu nie opisują tego, który nie stoi.
  const w = wynik && jestPoliczone(wynik) ? dobry : null;
  if (!z) return null;
  switch (z.co) {
    case 'otwor': { const o = p.otwory.find((v) => v.id === z.id); return o ? <Otwor p={p} id={o.id} /> : null; }

    case 'podpora': { const v = podporyZ(p).find((q) => q.id === z.id); return v ? <PolaPodpory p={p} v={v} w={w} /> : null; }

    case 'obciazenie': { const o = obciazeniaZ(p).find((q) => q.id === z.id); return o ? <PolaObciazenia p={p} o={o} /> : null; }

    case 'naroze': {
      const v = [...p.obrys, ...p.otwory.flatMap((o) => (o.ksztalt === 'wielokat' ? o.naroza : []))].find((q) => q.id === z.id);
      return v ? <Grupa nazwa={`Naroże ${v.id}`}><Pole nazwa="W prawo" jednostka="m" wartosc={v.x} zmien={(q, x) => przesunNaroze(q, v.id, { x, y: v.y })} /><Pole nazwa="W górę" jednostka="m" wartosc={v.y} zmien={(q, y) => przesunNaroze(q, v.id, { x: v.x, y })} /></Grupa> : null;
    }
    case 'wezel':
    case 'pret': return w?.praca === 'tarcza' && p.praca === 'tarcza' ? <CzescKratownicy p={p} w={w} co={z.co} id={z.id} /> : null;
    default: return z.co satisfies never;
  }
}

function Otwor({ p, id }: { p: Powierzchnia; id: string }) {
  const o = wymagane(p.otwory.find((v) => v.id === id), 'otwór');
  const [t, c] = [obszarOtworu(o), obszar(p.obrys)];
  const [x, y, b, h] = [t.x0 - c.x0, t.y0 - c.y0, t.x1 - t.x0, t.y1 - t.y0];
  const zamien = () => zmienPowierzchnie((q) => ({
    ...q, otwory: q.otwory.map((v) => {
      if (v.id !== id) return v;
      const [sx, sy] = [(t.x0 + t.x1) / 2, (t.y0 + t.y1) / 2];
      if (v.ksztalt === 'wielokat') return { id, ksztalt: 'kolo' as const, x: sx, y: sy, r: Math.min(b, h) / 2 };
      return { id, ksztalt: 'wielokat' as const, naroza: [{ id: `${id}a`, x: t.x0, y: t.y0 }, { id: `${id}b`, x: t.x1, y: t.y0 }, { id: `${id}c`, x: t.x1, y: t.y1 }, { id: `${id}d`, x: t.x0, y: t.y1 }] };
    }),
  }));
  return (
    <Grupa nazwa={p.praca === 'tarcza' ? 'Okno' : 'Otwór'}>
      <Pole nazwa="Od lewej" jednostka="m" wartosc={x} min={0} zmien={(q, v) => ustawOtwor(q, id, { x: v })} />
      <Pole nazwa="Od dołu" jednostka="m" wartosc={y} min={0} zmien={(q, v) => ustawOtwor(q, id, { y: v })} />
      {o.ksztalt === 'kolo' ? <Pole nazwa="Średnica" jednostka="m" wartosc={2 * o.r} min={0.1} zmien={(q, v) => zmienPromien(q, id, v / 2)} /> : (
        <><Pole nazwa="Szerokość" jednostka="m" wartosc={b} min={0.1} zmien={(q, v) => ustawOtwor(q, id, { b: v })} /><Pole nazwa="Wysokość" jednostka="m" wartosc={h} min={0.1} zmien={(q, v) => ustawOtwor(q, id, { h: v })} /></>
      )}
      <Przyciski><Przycisk znak={o.ksztalt === 'kolo' ? Square : Circle} onClick={zamien}>{o.ksztalt === 'kolo' ? 'Prostokątny' : 'Okrągły'}</Przycisk><Przycisk znak={Trash2} onClick={usunZaznaczone}>Usuń</Przycisk></Przyciski>
    </Grupa>
  );
}

function PolaPodpory({ p, v, w }: { p: Powierzchnia; v: Podpora; w: Policzone | null }) {
  const rodzaj = rodzajPodpory(p, v);
  const reakcje: (readonly [string, string])[] = [];

  if (w?.praca === 'tarcza') { const r = w.reakcje.find((q) => q.idPodpory === v.id); if (r) { reakcje.push(['Reakcja pionowa', zJednostka(r.y, 'sila')]); if (Math.abs(r.x) > 0.05) reakcje.push(['Reakcja pozioma', zJednostka(r.x, 'sila')]); } }

  else if (w) { const r = w.reakcje.find((q) => q.idPodpory === v.id); if (r) reakcje.push(['Reakcja', zJednostka(r.R, 'sila')]); const m = w.zbrojenie?.przebicie.find((q) => idPrzebicia(q) === v.id); if (m) reakcje.push(['Przebicie płyty', wykorzystanie(m.wykorzystanie)]); const s = w.zbrojenie?.scinanie.find((q) => q.podpora.id === v.id); if (s) reakcje.push(['Ścinanie płyty', wykorzystanie(s.wykorzystanie)]); }

  const l = 'krawedz' in v ? (krawedz(p, v.krawedz)?.dlugosc ?? 0) : 0;
  return (
    <Grupa nazwa={rodzaj === 'krawedz' || (p.praca === 'plyta' && rodzaj !== 'slup') ? 'Podparta krawędź' : 'Słup'}>
      {rodzaj === 'slup' ? null : <WyborPodparcia p={p} wartosc={rodzaj} bezSlupa onZmiana={(r) => zmienPowierzchnie((q) => zmienRodzajPodpory(q, v.id, r))} />}
      {'szerokosc' in v ? <Pole nazwa="Szerokość" jednostka="mm" krok={50} miejsca={0} {...zGranic('wymiar')} wartosc={v.szerokosc} zmien={(q, s) => zmienPodpore(q, v.id, (u) => ('szerokosc' in u ? { ...u, szerokosc: s, s: wPodkladce(u.s, l, s) } : u))} /> : null}
      {'s' in v ? <Pole nazwa="Miejsce" jednostka="m" wartosc={v.s} min={0} max={l} zmien={(q, s) => zmienPodpore(q, v.id, (u) => ('szerokosc' in u ? { ...u, s: wPodkladce(s, l, u.szerokosc) } : u))} /> : null}
      {v.rodzaj === 'slup' && 'a' in v ? (
        <><Pole nazwa="Wymiar wzdłuż x" jednostka="mm" krok={50} miejsca={0} {...zGranic('wymiar')} wartosc={v.a} zmien={(q, a) => zmienPodpore(q, v.id, (u) => (u.rodzaj === 'slup' && 'a' in u ? { ...u, a } : u))} /><Pole nazwa="Wymiar wzdłuż y" jednostka="mm" krok={50} miejsca={0} {...zGranic('wymiar')} wartosc={v.b} zmien={(q, b) => zmienPodpore(q, v.id, (u) => (u.rodzaj === 'slup' && 'b' in u ? { ...u, b } : u))} /></>
      ) : null}
      {reakcje.length > 0 ? <Liczby wiersze={reakcje} /> : null}
      <Usun nazwa="Usuń podporę" />
    </Grupa>
  );
}

const STRONY = [{ wartosc: '0', nazwa: 'W dół', Znak: ArrowDown }, { wartosc: '180', nazwa: 'W górę', Znak: ArrowUp }, { wartosc: '90', nazwa: 'W prawo', Znak: ArrowRight }, { wartosc: '-90', nazwa: 'W lewo', Znak: ArrowLeft }] as const;
const SLAD = 200;

function PolaObciazenia({ p, o }: { p: Powierzchnia; o: Obciazenie }) {
  const { v, jednostka } = wartoscObciazenia(o);
  const zmien = (f: (q: Obciazenie) => Obciazenie) => (q: Powierzchnia) => zmienObciazenie(q, o.id, f);
  const l = 'krawedz' in o ? (krawedz(p, o.krawedz)?.dlugosc ?? 0) : 0;
  const slad = o.rodzaj === 'sila' && 'x' in o ? (o.slad ?? null) : undefined;
  const ustawSlad = (s: { a: number; b: number } | null) => zmien((q) => {
    if (q.rodzaj !== 'sila' || !('x' in q)) return q;
    const { slad: _, ...bez } = q;

    return s ? { ...bez, slad: s } : bez;
  });


  return (
    <Grupa nazwa={o.rodzaj === 'sila' ? 'Siła' : 'Obciążenie'}>
      <Pole nazwa="Wartość" jednostka={jednostka} krok={o.rodzaj === 'sila' ? 10 : 1} wartosc={v} zmien={(q, n) => zmien((u) => zWartoscia(u, n))(q)} />
      {o.rodzaj === 'krawedziowe' ? <Pole nazwa="Na końcu" jednostka={jednostka} krok={1} wartosc={o.q2 ?? o.q} zmien={(q, n) => zmien((u) => (u.rodzaj === 'krawedziowe' ? { ...u, q2: n } : u))(q)} /> : null}
      {'szerokosc' in o ? <Pole nazwa="Szerokość" jednostka="mm" krok={50} miejsca={0} {...zGranic('wymiar')} wartosc={o.szerokosc} zmien={(q, n) => zmien((u) => ('szerokosc' in u ? { ...u, szerokosc: n } : u))(q)} /> : null}
      {'s' in o ? <Pole nazwa="Miejsce" jednostka="m" wartosc={o.s} min={0} max={l} zmien={(q, n) => zmien((u) => ('szerokosc' in u ? { ...u, s: wPodkladce(n, l, u.szerokosc) } : u))(q)} /> : null}
      {'krawedz' in o ? <WyborZRysunku nazwa="Kierunek" wartosc={String(o.pochylenie ?? 0)} odRazu={4} opcje={STRONY.map(({ wartosc, nazwa, Znak: Z }) => ({ wartosc, nazwa, podpis: nazwa, rysunek: <Z className={cssPaska.kafelek} strokeWidth={KRESKA} aria-hidden /> }))} onZmiana={(k) => zmienPowierzchnie(zmien((u) => ('krawedz' in u ? { ...u, pochylenie: Number(k) } : u)))} /> : null}
      {slad === undefined ? null : (
        <>
          <ZaznacznikUkladu nazwa="Stoi na polu" wartosc={slad !== null} onZmiana={(tak) => zmienPowierzchnie(ustawSlad(tak ? { a: SLAD, b: SLAD } : null))} />
          {slad ? <><Pole nazwa="Pole wzdłuż x" jednostka="mm" krok={50} miejsca={0} {...zGranic('wymiar')} wartosc={slad.a} zmien={(q, a) => ustawSlad({ ...slad, a })(q)} /><Pole nazwa="Pole wzdłuż y" jednostka="mm" krok={50} miejsca={0} {...zGranic('wymiar')} wartosc={slad.b} zmien={(q, b) => ustawSlad({ ...slad, b })(q)} /></> : null}
        </>
      )}
      <PoleWyboruUkladu<IdOddzialywania> nazwa="Pochodzenie" wartosc={pochodzenie(p, o)} opcje={OPCJE_POCHODZENIA} onZmiana={(d) => zmienPowierzchnie((q) => ustawPochodzenie(q, o.id, d))} />
      <Usun />
    </Grupa>
  );
}

const RODZAJ_WEZLA = { CCC: 'same krzyżulce', CCT: 'ściąg w jednym kierunku', CTT: 'ściągi w dwóch kierunkach' } as const;
function CzescKratownicy({ p, w, co, id }: { p: Tarcza; w: Extract<Policzone, { praca: 'tarcza' }>; co: 'wezel' | 'pret'; id: string }) {
  const k = kratownicaNaEkranie(p);
  const q = k && policzonaKratownica(p, k, w);
  if (!k || !q) return null;
  if (co === 'wezel') {
    const [v, s] = [q.wezly.find((u) => u.id === id), k.wezly.find((u) => u.id === id)];
    if (!v || !s) return null;
    const przesun = (os: 'x' | 'y') => (r: Powierzchnia, n: number): Powierzchnia => (r.praca === 'tarcza' ? { ...r, kratownica: przesunWezel(r, r.kratownica ?? k, id, { x: s.x, y: s.y, [os]: n }) } : r);
    return (
      <Grupa nazwa={`Węzeł ${id}`}>
        <Pole nazwa="W prawo" jednostka="m" wartosc={s.x} zmien={przesun('x')} />
        <Pole nazwa="W górę" jednostka="m" wartosc={s.y} zmien={przesun('y')} />
        <Liczby wiersze={[['Spotykają się', RODZAJ_WEZLA[v.rodzaj]], ...(v.docisk ? [['Docisk betonu', `${liczba(v.docisk.sigma, 'sigmaBetonu')} z ${zJednostka(v.docisk.granica, 'sigmaBetonu')}, ${wykorzystanie(v.docisk.wytezenie)}`] as const] : [])]} />
        {s.na ? null : <Usun nazwa="Usuń węzeł" />}
      </Grupa>
    );
  }
  const r = q.prety.find((u) => u.id === id);
  if (!r) return null;
  return (
    <Grupa nazwa={`${r.N < 0 ? 'Krzyżulec' : 'Ściąg'} ${r.od}–${r.do}`}>
      <Liczby wiersze={[
        [r.N < 0 ? 'Ściskanie' : 'Rozciąganie', zJednostka(Math.abs(r.N), 'sila')],
        ...(r.sciag ? [['Zbrojenie', `${r.sciag.prety}⌀${liczba(p.zbrojenie.srednica, 'wymiar')}, trzeba ${zJednostka(r.sciag.As, 'pole')}`] as const] : []),
        ...(r.krzyzulec ? [['Beton przy węźle', `${liczba(r.krzyzulec.sigma, 'sigmaBetonu')} z ${zJednostka(r.krzyzulec.granica, 'sigmaBetonu')}, ${wykorzystanie(r.krzyzulec.wytezenie)}`] as const, ['Szerokość', zJednostka(r.krzyzulec.szerokosc, 'wymiar')] as const] : []),
        ...(r.odchylenie === null ? [] : [['Od kierunku naprężeń', `${zapis(r.odchylenie, 0)}°`] as const]),
      ]} />
      <Usun nazwa="Usuń pręt" />
    </Grupa>
  );
}

// ---------------------------------------------------------------- dane całości

function granicaGrubosci(p: Powierzchnia): ReturnType<typeof zGranic> {
  const zwykla = zGranic('grubosc');

  return p.praca === 'plyta' ? { ...zwykla, min: Math.max(zwykla.min, najmniejszaGrubosc(p.zbrojenie)) } : zwykla;
}

function granicaOtuliny(p: Powierzchnia): ReturnType<typeof zGranic> {
  const zwykla = zGranic('otulina');

  return p.praca === 'plyta' ? { ...zwykla, max: Math.min(zwykla.max, p.grubosc / 2 - p.zbrojenie.srednica) } : zwykla;
}

const SREDNICE = [6, 8, 10, 12, 14, 16, 20, 25, 32].map((s) => ({ wartosc: String(s), etykieta: `⌀${s}` }));

function Srodowisko({ p }: { readonly p: Plyta }) {
  const srodowisko = srodowiskoPlyty(p);

  return (
    <>
      <PoleWyboruUkladu nazwa="Ekspozycja" wartosc={srodowisko.ekspozycja} opcje={OPCJE_EKSPOZYCJI} onZmiana={(ekspozycja) => zmienPowierzchnie((q) => ({ ...q, srodowisko: { ...srodowiskoPlyty(q), ekspozycja } }))} />
      <Pole nazwa="Wilgotność powietrza" jednostka="%" krok={5} miejsca={0} {...zGranic('wilgotnosc')} wartosc={srodowisko.wilgotnosc} zmien={(q, wilgotnosc) => ({ ...q, srodowisko: { ...srodowiskoPlyty(q), wilgotnosc } })} />
    </>
  );
}

function Dane({ p }: { p: Powierzchnia }) {
  const otwarte = useEkran((s) => s.otwarte);
  const w = useWynik((s) => (s.wynik && jestPoliczone(s.wynik) ? s.dobry : null));
  const otworz = (id: NonNullable<typeof otwarte>) => (o: boolean) => ustaw({ otwarte: o ? id : null });
  const srednice = SREDNICE.filter((s) => p.praca === 'tarcza' || najmniejszaGrubosc({ ...p.zbrojenie, srednica: Number(s.wartosc) }) <= p.grubosc);
  const c = obszar(p.obrys);
  const prostokat = linie(p, 'x').length === 2 && linie(p, 'y').length === 2;
  const gotowe = Math.abs(p.parametry.gammaGsup - 1) < 1e-9 && Math.abs(p.parametry.gammaQ - 1) < 1e-9;
  const siatka = w?.praca === 'tarcza' && w.zbrojenie ? pretyNaMetr(w.zbrojenie.minimalne / 2, 8, w.zbrojenie.rozstaw) : null;
  return (
    <div>
      <Wiersz znak={ZNAK_GRUPY.przekroj} nazwa="Kształt" streszczenie={`${bezZer(c.x1 - c.x0)} × ${bezZer(c.y1 - c.y0)}\u202fm, ${zJednostka(p.grubosc, 'wymiar')}`} klawisz="K" otwarty={otwarte === 'ksztalt'} onZmiana={otworz('ksztalt')}>
        {prostokat ? (
          <><Pole nazwa="Długość" jednostka="m" wartosc={c.x1 - c.x0} {...zGranic('bokPowierzchni')} zmien={(q, v) => { const [, b] = [wymagane(q.obrys[0], 'naroże'), wymagane(q.obrys.find((n) => n.x > c.x0 + 1e-6), 'naroże')]; return przesunNaroze(q, b.id, { x: c.x0 + v, y: b.y }); }} />
          <Pole nazwa={p.praca === 'tarcza' ? 'Wysokość' : 'Szerokość'} jednostka="m" wartosc={c.y1 - c.y0} {...zGranic('bokPowierzchni')} zmien={(q, v) => { const b = wymagane(q.obrys.find((n) => n.y > c.y0 + 1e-6), 'naroże'); return przesunNaroze(q, b.id, { x: b.x, y: c.y0 + v }); }} /></>
        ) : null}
        <Pole nazwa="Grubość" jednostka="mm" krok={10} miejsca={0} {...granicaGrubosci(p)} wartosc={p.grubosc} zmien={(q, grubosc) => ({ ...q, grubosc })} />
      </Wiersz>
      <Wiersz znak={ZNAK_GRUPY.materialy} nazwa="Materiały" streszczenie={`${p.materialy.beton}, ⌀${liczba(p.zbrojenie.srednica, 'wymiar')}`} klawisz="M" otwarty={otwarte === 'materialy'} onZmiana={otworz('materialy')}>
        <PoleWyboruUkladu nazwa="Beton" wartosc={p.materialy.beton} opcje={OPCJE_BETONU} onZmiana={(beton) => zmienPowierzchnie((q) => ({ ...q, materialy: { ...q.materialy, beton } }))} />
        <PoleWyboruUkladu nazwa="Stal" wartosc={p.materialy.stal} opcje={OPCJE_STALI} onZmiana={(stal) => zmienPowierzchnie((q) => ({ ...q, materialy: { ...q.materialy, stal } }))} />
        <PoleWyboruUkladu nazwa="Pręty" wartosc={String(p.zbrojenie.srednica)} opcje={srednice.some((s) => s.wartosc === String(p.zbrojenie.srednica)) ? srednice : [...srednice, { wartosc: String(p.zbrojenie.srednica), etykieta: `⌀${p.zbrojenie.srednica}` }]} onZmiana={(s) => zmienPowierzchnie((q) => ({ ...q, zbrojenie: { ...q.zbrojenie, srednica: Number(s) } }))} />
        <Pole nazwa="Otulina" jednostka="mm" krok={5} miejsca={0} {...granicaOtuliny(p)} wartosc={p.zbrojenie.otulina} zmien={(q, otulina) => ({ ...q, zbrojenie: { ...q.zbrojenie, otulina } })} />
        {p.praca === 'plyta' ? <Srodowisko p={p} /> : null}
        <Pole nazwa="Współczynnik Poissona" jednostka="" krok={0.05} miejsca={3} {...zGranic('poisson')} wartosc={p.materialy.poisson ?? 0.2} zmien={(q, poisson) => ({ ...q, materialy: { ...q.materialy, poisson } })} />
        {siatka && siatka.rozstaw > 0 ? <p className={cssPaska.dopisek}>Poza ściągami ściana potrzebuje z każdej strony siatki ⌀{liczba(siatka.srednica, 'wymiar')} co {zJednostka(siatka.rozstaw, 'wymiar')}.</p> : null}
      </Wiersz>
      <Wiersz znak={ZNAK_GRUPY.obciazenia} nazwa="Obciążenia" streszczenie={`${p.obciazenia.length}${maCiezar(p) ? ' i ciężar własny' : ''}`} klawisz="O" otwarty={otwarte === 'obciazenia'} onZmiana={otworz('obciazenia')}>
        <ZaznacznikUkladu nazwa="Ciężar własny" wartosc={maCiezar(p)} onZmiana={(tak) => zmienPowierzchnie((q) => zCiezarem(q, tak))} />
        <ZaznacznikUkladu nazwa="Wartości już obliczeniowe" wartosc={gotowe} onZmiana={(tak) => zmienPowierzchnie((q) => { const { gammaC, gammaS, alfaCC } = q.parametry; const z = { ...WSPOLCZYNNIKI, gammaC, gammaS, alfaCC }; return { ...q, parametry: tak ? bezWspolczynnikow(z) : z }; })} />
        <ul className={cssPaska.lista}>
          {obciazeniaZ(p).map((o) => { const { v, jednostka } = wartoscObciazenia(o); return <li key={o.id}><button type="button" onClick={() => zaznacz({ co: 'obciazenie', id: o.id })}><span>{gdzie(p, o)}</span><span>{bezZer(v)}{'\u202f'}{jednostka}</span><ChevronRight size={16} aria-hidden /></button></li>; })}
        </ul>
      </Wiersz>
      {p.podpory.length > 0 || p.otwory.length > 0 ? (
        <Wiersz znak={ZNAK_GRUPY.belka} nazwa="Podpory i otwory" streszczenie={`${p.podpory.length} i ${p.otwory.length}`} klawisz="D" otwarty={otwarte === 'podpory'} onZmiana={otworz('podpory')}>
          <ul className={cssPaska.lista}>
            {podporyZ(p).map((v, i) => <li key={v.id}><button type="button" onClick={() => zaznacz({ co: 'podpora', id: v.id })}><span>{i + 1}. {NAZWA_PODPARCIA[rodzajPodpory(p, v)].toLowerCase()}</span><span>{w ? zJednostka(w.praca === 'tarcza' ? (w.reakcje.find((r) => r.idPodpory === v.id)?.y ?? NaN) : (w.reakcje.find((r) => r.idPodpory === v.id)?.R ?? NaN), 'sila') : ''}</span><ChevronRight size={16} aria-hidden /></button></li>)}
            {p.otwory.map((o) => { const t = obszarOtworu(o); return <li key={o.id}><button type="button" onClick={() => zaznacz({ co: 'otwor', id: o.id })}><span>{p.praca === 'tarcza' ? 'Okno' : 'Otwór'}</span><span>{bezZer(t.x1 - t.x0)} × {bezZer(t.y1 - t.y0)}{'\u202f'}m</span><ChevronRight size={16} aria-hidden /></button></li>; })}
          </ul>
        </Wiersz>
      ) : null}
    </div>
  );
}

function gdzie(p: Powierzchnia, o: Obciazenie): string {
  if (p.praca === 'plyta') return o.rodzaj === 'sila' ? 'Siła' : o.rodzaj === 'liniowe' ? 'Ścianka' : 'obszar' in o && o.obszar ? 'Część płyty' : 'Cała płyta';
  const nazwa = o.rodzaj === 'sila' ? 'Siła' : 'Obciążenie';
  const k = 'krawedz' in o ? krawedz(p, o.krawedz) : undefined;
  if (!k) return nazwa;
  const c = obszar(p.obrys);
  const y = (k.a.y + k.b.y) / 2;
  const strona = Math.abs(k.a.y - k.b.y) > Math.abs(k.a.x - k.b.x) ? 'z boku' : y > c.y1 - 1e-6 ? 'górą' : y < c.y0 + 1e-6 ? 'dołem' : 'w środku';
  return `${nazwa} ${strona}`;
}
