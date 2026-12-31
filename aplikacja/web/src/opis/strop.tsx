import { dlugoscPlyty, NAZWY_ZESTAWOW, polowyPlyty, skrajneStyku, zestawySil, type Element } from '@strzemie/strop';
import { rozpietosciPrzesel, silyZTablic, szerokosciWspolpracujace, type Parametry, type SilyZTablic } from '@strzemie/silnik';
import { liczba, zapis, zJednostka } from '../format.ts';
import notka from '../notka/notka.module.css';
import { slupWStropie } from '../stopa/slup-nad-stopa.ts';
import type { PolkaKartki, PozycjaKartki, WierszListy } from './kartka.ts';
import { ZebranieObciazen } from './Obciazenia.tsx';
import { jestPlyta } from '../stan/analiza.ts';
import { ktoreSztuki, nazwaZrodla, numerPozycji, zdanieZPretamiWStopie, type OpisStropu, type PozycjaOpisu } from './tresc.ts';
import { wstepneStropu } from './wstepne.ts';
import { wymiaryElementu } from './Zalozenia.tsx';

interface WOpisie {
  o: OpisStropu;
  p: PozycjaOpisu;
}

function OddajeDalej({ o, p }: WOpisie) {
  const jednostka = p.element.rodzaj === 'plyta' ? 'kN/m' : 'kN';

  const wiersze = p.sily.oddaje.map((q) => {
    const { stale, zmienne } = skrajneStyku(q.sila[o.t.ustawienia.skladanie]);
    const dalej = q.polaczenie?.do;

    return {
      klucz: `${q.podpora}-${q.polaczenie?.id ?? ''}`,
      podpora: q.podpora,
      dokad: dalej ? `${numerPozycji(o, dalej.element)}, ${nazwaZrodla(o, { element: dalej.element, nry: [dalej.nr ?? 0], podpora: '' })}` : 'ściana',
      stale,
      zmienne: zmienne.reduce((s, z) => s + z.max, 0),
    };
  });

  return (
    <div>
      <h3>Co idzie do następnych pozycji</h3>
      <table className={notka.tabela}>
        <thead><tr><th scope="col">Podpora</th><th scope="col" className={notka.doLewej}>Dokąd</th><th scope="col">Stałe, {jednostka}</th><th scope="col">Zmienne, {jednostka}</th></tr></thead>
        <tbody>{wiersze.map((w) => <tr key={w.klucz}><th scope="row">{w.podpora}</th><td className={notka.doLewej}>{w.dokad}</td><td>{zapis(w.stale, 2)}</td><td>{zapis(w.zmienne, 2)}</td></tr>)}</tbody>
      </table>
      <p className={notka.dopisek}>Charakterystyczne, największe na każdej podporze{o.t.ustawienia.droga === 'pasmo' ? ', z pasma' : ''}.</p>
    </div>
  );
}

function TabelaZestawow({ o, p, parametry }: WOpisie & { parametry: Parametry }) {
  const { przekroje } = p.sily;

  if (!przekroje) return null;

  return (
    <table className={notka.tabela}>
      <thead><tr><th scope="col">Zestaw obliczeniowy</th><th scope="col">N góra, kN</th><th scope="col">M góra, kNm</th><th scope="col">N dół, kN</th><th scope="col">M dół, kNm</th><th scope="col">H, kN</th></tr></thead>
      <tbody>{zestawySil(przekroje, o.t.ustawienia.skladanie, parametry).map((z) => <tr key={z.id}><th scope="row">{NAZWY_ZESTAWOW[z.id]}</th><td>{liczba(z.N, 'sila')}</td><td>{liczba(z.M, 'moment')}</td><td>{liczba(z.Ndol, 'sila')}</td><td>{liczba(z.Mdol, 'moment')}</td><td>{liczba(z.H, 'sila')}</td></tr>)}</tbody>
    </table>
  );
}

function geometria(e: Element): WierszListy[] {
  switch (e.rodzaj) {
    case 'plyta': return [['Pasmo', '1 m szerokości, zbrojone w jednym kierunku']];
    case 'belka': return [];
    case 'slup': return [['Wysokość', zJednostka(e.slup.wysokosc, 'polozenie')], ['Podstawa', e.slup.podstawa === 'utwierdzenie' ? 'utwierdzona w stopie' : 'przegub'], ['Góra', 'trzyma ją strop']];
    case 'stopa': return [['Podstawa', `${zapis(e.stopa.B, 2)} × ${zapis(e.stopa.L, 2)}\u202fm, B leży wzdłuż podciągu`], ['Wysokość', zJednostka(e.stopa.wysokosc, 'polozenie')]];
    default: return e satisfies never;
  }
}

function silyPrzedWykresami(q: WOpisie): PozycjaKartki['silyPrzedWykresami'] {
  const { element: e } = q.p;

  if (e.rodzaj === 'slup') return [<TabelaZestawow key="zestawy" {...q} parametry={e.slup.parametry} />];

  return e.rodzaj === 'stopa' ? [<TabelaZestawow key="zestawy" {...q} parametry={e.stopa.parametry} />] : [];
}

function polka({ t }: OpisStropu, { element: e, rachunek: r, sztuka }: PozycjaOpisu): PolkaKartki | null {
  const polowy = e.rodzaj === 'belka' ? polowyPlyty(t, e.id, sztuka) : null;

  if (!polowy || r.rodzaj !== 'belka' || r.projekt.przekroj.ksztalt !== 'teowy') return null;
  const miejsca = szerokosciWspolpracujace(r.projekt, polowy);

  return miejsca.length > 0 ? { przyjeta: r.projekt.przekroj.bf, miejsca } : null;
}

function tablice({ rachunek: r }: PozycjaOpisu): SilyZTablic | null {
  if ((r.rodzaj !== 'plyta' && r.rodzaj !== 'belka') || !r.wynik.ok || (jestPlyta(r.wynik) && r.wynik.plyta.metoda === 'plastyczna')) return null;

  return silyZTablic(r.projekt, r.wynik.analiza);
}

export function kartkaStropu(o: OpisStropu, p: PozycjaOpisu): PozycjaKartki {
  const { element: e } = p;
  const lezy = e.rodzaj === 'plyta' || e.rodzaj === 'belka';
  const slupNaStopie = e.rodzaj === 'stopa' ? slupWStropie(o.t, o.sily, e.id, p.sztuka) : null;

  return {
    id: e.id, nr: p.nr, nazwa: p.nazwa, zdanie: slupNaStopie ? zdanieZPretamiWStopie(p.zdanie) : p.zdanie, zle: p.zle, dopisek: ktoreSztuki(p), rachunek: p.rachunek, sprawdzenia: p.sprawdzenia,
    odpornosc: o.t.ustawienia.odpornosc, wymiary: wymiaryElementu(e), geometria: geometria(e),
    obciazenia: <ZebranieObciazen key="obciazenia" o={o} p={p} />,
    silyPrzedWykresami: silyPrzedWykresami({ o, p }),
    silyPoWykresach: lezy ? [<OddajeDalej key="dalej" o={o} p={p} />] : [],
    silySaWTabeli: false,
    wstepne: wstepneStropu(o, p),
    swiatlo: p.rachunek.rodzaj === 'plyta' || p.rachunek.rodzaj === 'belka' ? rozpietosciPrzesel(p.rachunek.projekt) : [],
    tablice: tablice(p),
    polka: polka(o, p),
    slupNaStopie,
    szerokoscPlytyM: e.rodzaj === 'plyta' && o.sily.ok ? dlugoscPlyty(p.sily, o.sily) : undefined,
  };
}
