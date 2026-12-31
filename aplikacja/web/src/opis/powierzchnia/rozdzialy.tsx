import { UZYTKOWALNOSC_POWIERZCHNI } from '@strzemie/edycja/zastrzezenia';
import type { ReactNode } from 'react';
import { coZPrzebiciem, idPrzebicia, miejscePrzebicia, nazwaPrzebicia, przyjetePole, wgWykorzystania } from '@strzemie/edycja/przebicie-plyty';
import { coZRysa, NAZWA_RYSY, rysyWgWykorzystania } from '@strzemie/edycja/rysy-plyty';
import { coZeScinaniem, nazwaScinania, scinanieWgWykorzystania } from '@strzemie/edycja/scinanie-plyty';
import { krokiPrzebicia, krokiRysy, krokiScinania, pretyNaMetr, WARSTWY, woodArmer, type Powierzchnia, type Warstwa } from '@strzemie/powierzchnie';
import type { Krok } from '@strzemie/silnik';
import { liczba, wykorzystanie, zapis, zJednostka } from '../../format.ts';
import { TabelaNaKartki } from '../../notka/TabelaNaKartki.tsx';
import type { WynikPlyty, WynikTarczy } from '@strzemie/edycja/powierzchnia-wynik';
import { bezPowtorzen, krokiZNaglowkiem, zMalej } from '../kroki.tsx';
import { Lista, wCzesciach, zdanie, type Rozdzialy } from '../pozycja.tsx';
import { DanePowierzchni, obciazeniaPowierzchni, tabelaPodpor } from './dane.tsx';
import { RysunekPowierzchni, skrajne, type WielkoscPlyty } from './Rysunek.tsx';
import type { OpisPowierzchni, StanPowierzchni, ZKratownica } from './tresc.ts';
import css from './powierzchnia.module.css';

const NAJWYZEJ_PX = { ksztalt: 400, caly: 340, obok: 300 } as const;

const ODSTEP_PX = 16;

const polowa = (szerokosc: number): number => Math.floor((szerokosc - ODSTEP_PX) / 2);

const BEZ_WYNIKU = 'Bez wyniku.';

function reakcje(p: Powierzchnia, w: WynikTarczy | WynikPlyty): ReactNode {
  const nr = (id: string): number => p.podpory.findIndex((v) => v.id === id) + 1;

  const wiersze = w.praca === 'tarcza'
    ? w.reakcje.map((r) => ({ klucz: r.idPodpory, nazwa: `Podpora ${nr(r.idPodpory)}`, pion: r.y, poziom: r.x }))
    : [...w.reakcje.map((r) => ({ klucz: r.idPodpory, nazwa: `Podpora ${nr(r.idPodpory)}`, pion: r.R, poziom: 0 })), ...(w.naroza.length > 0 ? [{ klucz: 'naroza', nazwa: 'Naroża razem', pion: w.naroza.reduce((s, r) => s + r.R, 0), poziom: 0 }] : [])];

  const wPoziomie = w.praca === 'tarcza';

  return (
    <TabelaNaKartki
      key="reakcje" nazwa="Reakcje od wszystkich obciążeń naraz, bez współczynników"
      naglowek={<tr><th scope="col">Podpora</th><th scope="col">W górę, kN</th>{wPoziomie ? <th scope="col">W prawo, kN</th> : null}</tr>}
      wiersze={[
        ...wiersze.map((r) => <tr key={r.klucz}><th scope="row">{r.nazwa}</th><td>{liczba(r.pion, 'sila')}</td>{wPoziomie ? <td>{liczba(r.poziom, 'sila')}</td> : null}</tr>),
        <tr key="razem"><th scope="row"><b>Razem</b></th><td><b>{liczba(wiersze.reduce((s, r) => s + r.pion, 0), 'sila')}</b></td>{wPoziomie ? <td><b>{liczba(wiersze.reduce((s, r) => s + r.poziom, 0), 'sila')}</b></td> : null}</tr>,
      ]}
      {...(!wPoziomie && w.naroza.length > 0 ? { dopisek: 'Ujemna siła w narożach mówi, że płyta chce się tam unieść i trzeba ją przytrzymać.' } : undefined)}
    />
  );
}

const nitkiSlowami = ({ naNitke: [od, dokad] }: WynikTarczy): string => `Każda linia niesie około ${zapis((od + dokad) / 2, 1)}\u202fkN. Gdzie linie się zbiegają, tam naprężenie jest większe.`;

function statykaSciany(p: Powierzchnia, w: WynikTarczy, szerokosc: number): ReactNode[] {
  return [
    ...(w.nitki.length > 0 ? [<figure key="nitki" className={css.rysunek}><h3>Droga siły do podpór</h3><RysunekPowierzchni p={p} warstwa={{ co: 'nitki', w }} szer={szerokosc} najwyzej={NAJWYZEJ_PX.caly} opis="Droga siły w ścianie" /><figcaption>{nitkiSlowami(w)}</figcaption></figure>] : []),
    reakcje(p, w),
  ];
}

const nazwaPreta = ({ od, do: dokad }: { readonly od: string; readonly do: string }): string => `${od}–${dokad}`;

const NIEISTOTNA_KN = 0.05;

function nosnoscSciany(p: Powierzchnia, { k, wynik: q }: ZKratownica, szerokosc: number): ReactNode[] {
  const krzyzulce = q.prety.filter((r) => r.N < -NIEISTOTNA_KN).toSorted((a, b) => a.N - b.N);
  const wezly = q.wezly.flatMap((v) => (v.docisk ? [{ id: v.id, rodzaj: v.rodzaj, ...v.docisk }] : []));

  return [
    <figure key="krata" className={css.rysunek}>
      <h3>Model kratownicowy, siły obliczeniowe</h3>
      <RysunekPowierzchni p={p} warstwa={{ co: 'kratownica', k, wynik: q }} szer={szerokosc} najwyzej={NAJWYZEJ_PX.caly} opis="Kratownica w ścianie" />
      <figcaption>Przy każdym pręcie stoi największa siła ze wszystkich kombinacji. Przy ściągach stoją też pręty.</figcaption>
    </figure>,
    <TabelaNaKartki
      key="krzyzulce" nazwa="Krzyżulce, ściskany beton"
      naglowek={<tr><th scope="col">Krzyżulec</th><th scope="col">Siła, kN</th><th scope="col">Szerokość, mm</th><th scope="col">Naprężenie, MPa</th><th scope="col">Granica, MPa</th><th scope="col">Wykorzystanie</th></tr>}
      wiersze={krzyzulce.map((r) => (
        <tr key={r.id} data-status={r.krzyzulec && r.krzyzulec.wytezenie > 1 ? 'przekroczone' : undefined}>
          <th scope="row">{nazwaPreta(r)}</th><td>{liczba(-r.N, 'sila')}</td>
          {r.krzyzulec ? <><td>{liczba(r.krzyzulec.szerokosc, 'wymiar')}</td><td>{liczba(r.krzyzulec.sigma, 'sigmaBetonu')}</td><td>{liczba(r.krzyzulec.granica, 'sigmaBetonu')}</td><td><b>{wykorzystanie(r.krzyzulec.wytezenie)}</b></td></> : <td colSpan={4}>w środku ściany, ma miejsce, żeby się rozłożyć</td>}
        </tr>
      ))}
    />,
    ...(wezly.length > 0 ? [
      <TabelaNaKartki
        key="wezly" nazwa="Węzły przy podporach i pod siłami"
        naglowek={<tr><th scope="col">Węzeł</th><th scope="col">Rodzaj</th><th scope="col">Naprężenie, MPa</th><th scope="col">Granica, MPa</th><th scope="col">Wykorzystanie</th></tr>}
        wiersze={wezly.map((v) => <tr key={v.id} data-status={v.wytezenie > 1 ? 'przekroczone' : undefined}><th scope="row">{v.id}</th><td>{v.rodzaj}</td><td>{liczba(v.sigma, 'sigmaBetonu')}</td><td>{liczba(v.granica, 'sigmaBetonu')}</td><td><b>{wykorzystanie(v.wytezenie)}</b></td></tr>)}
        dopisek="CCC to węzeł z samymi krzyżulcami, CCT z jednym ściągiem, a CTT z dwoma, 6.5.4(4)."
      />,
    ] : []),
  ];
}

function przyjeteSciany(p: Powierzchnia, w: WynikTarczy, { wynik: q }: ZKratownica): ReactNode[] {
  const siatka = w.zbrojenie && pretyNaMetr(w.zbrojenie.minimalne / 2, 8, w.zbrojenie.rozstaw);
  const sciagi = q.prety.flatMap((r) => (r.sciag && r.sciag.sila > NIEISTOTNA_KN ? [{ ...r.sciag, id: r.id, nazwa: nazwaPreta(r) }] : [])).toSorted((a, b) => b.sila - a.sila);

  return [
    <TabelaNaKartki
      key="sciagi" nazwa="Ściągi"
      naglowek={<tr><th scope="col">Ściąg</th><th scope="col">Siła, kN</th><th scope="col">Trzeba, cm²</th><th scope="col">Przyjęto</th></tr>}
      wiersze={sciagi.map((r) => <tr key={r.id}><th scope="row">{r.nazwa}</th><td>{liczba(r.sila, 'sila')}</td><td>{liczba(r.As, 'pole')}</td><td><b>{r.prety}⌀{liczba(p.zbrojenie.srednica, 'wymiar')}</b></td></tr>)}
      dopisek={`Stal ściągów waży ${zJednostkaKg(q.masaSciagow)} bez zakotwień.`}
    />,
    ...(siatka ? [<Lista key="siatka" wiersze={[['Siatka', `⌀${liczba(siatka.srednica, 'wymiar')} co ${zJednostka(siatka.rozstaw, 'wymiar')} w obu kierunkach, z każdej strony ściany, 9.7`]]} />] : []),
  ];
}

const zJednostkaKg = (v: number): string => `${zapis(v, 0)}\u202fkg`;

const WYKRESY_PLYTY = [
  { wielkosc: 'Mx', tytul: 'Moment wzdłuż x, kNm na metr' }, { wielkosc: 'My', tytul: 'Moment wzdłuż y, kNm na metr' }, { wielkosc: 'Mxy', tytul: 'Moment skręcający, kNm na metr' }, { wielkosc: 'ugiecie', tytul: 'Ugięcie bez rys, mm' },
] as const satisfies readonly { wielkosc: WielkoscPlyty; tytul: string }[];

function statykaPlyty(p: Powierzchnia, w: WynikPlyty, szerokosc: number): ReactNode[] {
  return [
    <div key="warstwice" className={css.obok}>
      {WYKRESY_PLYTY.map(({ wielkosc, tytul }) => (
        <figure key={wielkosc}><h3>{tytul}</h3><RysunekPowierzchni p={p} warstwa={{ co: 'izolinie', w, wielkosc }} szer={polowa(szerokosc)} najwyzej={NAJWYZEJ_PX.obok} opis={tytul} /></figure>
      ))}
    </div>,
    <p key="opis">Od wszystkich obciążeń naraz, bez współczynników. Przy momentach wzdłuż x i y linia ciągła znaczy, że rozciągany jest dół płyty, a przerywana, że góra. Największy moment to {zJednostka(Math.max(...(['Mx', 'My'] as const).flatMap((k) => { const s = skrajne(w, k);

 return [s.najwiecej, -s.najmniej]; })), 'moment')} na metr.</p>,
    reakcje(p, w),
  ];
}

const NAZWA_WARSTWY: Record<Warstwa, string> = { dolX: 'Dołem wzdłuż x', dolY: 'Dołem wzdłuż y', goraX: 'Górą wzdłuż x', goraY: 'Górą wzdłuż y' };

const potrzebne = (w: WynikPlyty): Warstwa[] => (w.zbrojenie ? WARSTWY.filter((k) => w.zbrojenie!.prety[k] !== null) : []);

const KOLUMNY_PRZEBICIA = ['V', 'u', 'v', 'vRd'] as const;

function przebicieNaKartce({ dokument, zbrojenie }: WynikPlyty): ReactNode[] {
  const miejsca = wgWykorzystania(zbrojenie?.przebicie ?? []);

  if (miejsca.length === 0) return [];

  return [
    <TabelaNaKartki
      key="przebicie" nazwa="Przebicie przy słupach i pod siłami"
      naglowek={<tr><th scope="col">Gdzie</th><th scope="col">x; y, m</th><th scope="col">V<sub>Ed</sub>, kN</th><th scope="col">u<sub>1</sub>, m</th><th scope="col">v<sub>Ed</sub>, MPa</th><th scope="col">v<sub>Rd,c</sub>, MPa</th><th scope="col">Wykorzystanie</th></tr>}
      wiersze={miejsca.map((m) => {
        const { x, y } = miejscePrzebicia(m);
        const kolumny = m.rodzaj === 'docisk' ? [liczba(Math.abs(m.V), 'sila'), 'docisk', zapis(m.sigma, 3), zapis(m.fcd, 3)] : [liczba(Math.abs(m.wynik.dane.sila.VEd), 'sila'), zapis(m.wynik.obwod.u, 2), zapis(m.wynik.vEd, 3), zapis(m.wynik.nosnosc.vRdc, 3)];

        return (
          <tr key={idPrzebicia(m)} data-status={m.wykorzystanie > 1 ? 'przekroczone' : undefined}>
            <th scope="row">{nazwaPrzebicia(dokument, m)}</th><td>{zapis(x, 2)}; {zapis(y, 2)}</td>{kolumny.map((v, i) => <td key={KOLUMNY_PRZEBICIA[i]}>{v}</td>)}<td><b>{wykorzystanie(m.wykorzystanie)}</b></td>
          </tr>
        );
      })}
    />,
    <Lista key="coZPrzebiciem" wiersze={miejsca.map((m) => [nazwaPrzebicia(dokument, m), [coZPrzebiciem(m), przyjetePole(m)].filter((s) => s !== null).join(' ')])} />,
  ];
}

function scinanieNaKartce({ dokument, zbrojenie }: WynikPlyty): ReactNode[] {
  const miejsca = scinanieWgWykorzystania(zbrojenie?.scinanie ?? []);

  if (miejsca.length === 0) return [];

  return [
    <TabelaNaKartki
      key="scinanie" nazwa="Ścinanie przy podpartych krawędziach i ścianach"
      naglowek={<tr><th scope="col">Gdzie</th><th scope="col">x; y, m</th><th scope="col">v<sub>Ed</sub>, kN/m</th><th scope="col">v<sub>Rd,c</sub>, kN/m</th><th scope="col">Wykorzystanie</th></tr>}
      wiersze={miejsca.map((m) => (
        <tr key={m.podpora.id} data-status={m.wykorzystanie > 1 ? 'przekroczone' : undefined}>
          <th scope="row">{nazwaScinania(dokument, m)}</th><td>{zapis(m.miejsce.x, 2)}; {zapis(m.miejsce.y, 2)}</td><td>{liczba(Math.abs(m.wynik.dane.v), 'liniowe')}</td><td>{liczba(m.wynik.nosnoscBetonu, 'liniowe')}</td><td><b>{wykorzystanie(m.wykorzystanie)}</b></td>
        </tr>
      ))}
    />,
    <Lista key="coZeScinaniem" wiersze={miejsca.map((m) => [nazwaScinania(dokument, m), coZeScinaniem(m)])} />,
  ];
}

function uzytkowalnoscPlyty({ zbrojenie }: WynikPlyty): ReactNode[] {
  const rysy = rysyWgWykorzystania(zbrojenie?.rysy ?? []);

  return [
    ...(rysy.length > 0 ? [
      <TabelaNaKartki
        key="rysy" nazwa="Szerokość rys pod obciążeniem, które działa stale"
        naglowek={<tr><th scope="col">Gdzie</th><th scope="col">x; y, m</th><th scope="col">m<sub>qp</sub>, kNm/m</th><th scope="col">σ<sub>s</sub>, MPa</th><th scope="col">w<sub>k</sub>, mm</th><th scope="col">w<sub>max</sub>, mm</th><th scope="col">Wykorzystanie</th></tr>}
        wiersze={rysy.map((m) => (
          <tr key={m.warstwa} data-status={m.wykorzystanie > 1 ? 'przekroczone' : undefined}>
            <th scope="row">{NAZWA_RYSY[m.warstwa]}</th><td>{zapis(m.miejsce.x, 2)}; {zapis(m.miejsce.y, 2)}</td><td>{zapis(m.M.prawieStaly, 2)}</td><td>{m.wynik.zarysowane ? liczba(m.wynik.sigmaS, 'sigmaStali') : 'bez rys'}</td><td>{zapis(m.wynik.w, 2)}</td><td>{zapis(m.granica, 1)}</td><td><b>{wykorzystanie(m.wykorzystanie)}</b></td>
          </tr>
        ))}
      />,
      <Lista key="coZRysa" wiersze={rysy.map((m) => [NAZWA_RYSY[m.warstwa], coZRysa(m)])} />,
    ] : []),
    <p key="ugiecie">{UZYTKOWALNOSC_POWIERZCHNI.plyta}</p>,
  ];
}

function nosnoscPlyty(w: WynikPlyty): ReactNode[] {
  const z = w.zbrojenie;

  if (!z) return [<p key="liczy">Program jeszcze liczy.</p>];

  if (potrzebne(w).length === 0) return [<p key="nic">Bez obciążenia płyta nie potrzebuje prętów.</p>, ...przebicieNaKartce(w), ...scinanieNaKartce(w)];

  return [
    <TabelaNaKartki
      key="warstwy" nazwa="Pręty na zginanie, w miejscu największego momentu"
      naglowek={<tr><th scope="col">Warstwa</th><th scope="col">Miejsce</th><th scope="col">m<sub>Ed</sub>, kNm/m</th><th scope="col">Trzeba, cm²/m</th><th scope="col">Minimum, cm²/m</th><th scope="col">Przyjęto, cm²/m</th></tr>}
      wiersze={potrzebne(w).map((k) => {
        const { As, miejsce, momenty } = z.najwieksze[k];
        const prety = z.prety[k];

        return (
          <tr key={k} data-status={prety === 'zaGesto' ? 'przekroczone' : undefined}>
            <th scope="row">{NAZWA_WARSTWY[k]}</th><td>{zapis(miejsce.x, 2)}; {zapis(miejsce.y, 2)}</td><td>{zapis(woodArmer(...momenty)[k], 2)}</td><td>{liczba(As, 'pole')}</td><td>{liczba(z.minimalne[k.endsWith('X') ? 'x' : 'y'], 'pole')}</td>
            <td><b>{prety === 'zaGesto' || !prety ? 'za gęsto' : liczba(prety.As, 'pole')}</b></td>
          </tr>
        );
      })}
      dopisek="Miejsce to x i y od lewego dolnego rogu, w metrach. Moment skręcający jest już doliczony do obu kierunków, więc decydować może naroże."
    />,
    ...przebicieNaKartce(w), ...scinanieNaKartce(w),
  ];
}

function przyjetePlyty(p: Powierzchnia, w: WynikPlyty, szerokosc: number): ReactNode[] {
  const z = w.zbrojenie;

  if (!z) return [];
  const strony = (['dol', 'gora'] as const).filter((s) => potrzebne(w).some((k) => k.startsWith(s) && z.prety[k] !== 'zaGesto'));

  return [
    <Lista
      key="lista" wiersze={potrzebne(w).map((k) => {
        const q = z.prety[k];

        return [NAZWA_WARSTWY[k], !q || q === 'zaGesto' ? 'pręty tej średnicy stałyby za gęsto' : `⌀${liczba(q.srednica, 'wymiar')} co ${zJednostka(q.rozstaw, 'wymiar')}`];
      })}
    />,
    <div key="prety" className={css.obok}>
      {strony.map((strona) => <figure key={strona}><h3>{strona === 'dol' ? 'Pręty dołem' : 'Pręty górą'}</h3><RysunekPowierzchni p={p} warstwa={{ co: 'prety', w, strona }} szer={polowa(szerokosc)} najwyzej={NAJWYZEJ_PX.obok} opis={strona === 'dol' ? 'Pręty dolne w rzucie' : 'Pręty górne w rzucie'} /></figure>)}
    </div>,
  ];
}

const najmocniejsza = ({ zbrojenie: z }: WynikPlyty, warstwy: readonly Warstwa[]): Warstwa[] => (z ? warstwy.toSorted((a, b) => z.najwieksze[b].As - z.najwieksze[a].As).slice(0, 1) : []);

interface SprawdzoneMiejsce {
  readonly klucz: string;
  readonly nazwa: string;
  readonly wykorzystanie: number;
  readonly kroki: () => readonly Krok[];
}

const sprawdzoneWPlycie = (p: WynikPlyty['dokument'], { przebicie, scinanie, rysy }: NonNullable<WynikPlyty['zbrojenie']>): SprawdzoneMiejsce[] => [
  ...wgWykorzystania(przebicie).map((m) => ({ klucz: `przebicie-${idPrzebicia(m)}`, nazwa: `Przebicie, ${nazwaPrzebicia(p, m)}`, wykorzystanie: m.wykorzystanie, kroki: () => krokiPrzebicia(p, m) })),
  ...scinanieWgWykorzystania(scinanie).map((m) => ({ klucz: `scinanie-${m.podpora.id}`, nazwa: `Ścinanie, ${zMalej(nazwaScinania(p, m))}`, wykorzystanie: m.wykorzystanie, kroki: () => krokiScinania(p, m) })),
  ...rysyWgWykorzystania(rysy).map((m) => ({ klucz: `rysa-${m.warstwa}`, nazwa: `Rysy ${zMalej(NAZWA_RYSY[m.warstwa])}`, wykorzystanie: m.wykorzystanie, kroki: () => krokiRysy(p, m) })),
];

function krokiPowierzchni(s: StanPowierzchni, pelne: boolean): ReactNode[] {
  const nowe = bezPowtorzen();

  if (s.stan === 'plyta') {
    const { zbrojenie: z, dokument } = s.w;

    if (!z) return [];
    const warstwy = potrzebne(s.w);
    const kroki = (k: Warstwa): readonly Krok[] => nowe(z.kroki[k]);
    const sprawdzone = sprawdzoneWPlycie(dokument, z);

    if (pelne) return [...warstwy.flatMap((k) => krokiZNaglowkiem(k, <h3>{NAZWA_WARSTWY[k]}</h3>, kroki(k))), ...sprawdzone.flatMap((q) => krokiZNaglowkiem(q.klucz, <h3>{q.nazwa}</h3>, nowe(q.kroki())))];

    return [
      ...najmocniejsza(s.w, warstwy).flatMap((k) => krokiZNaglowkiem(k, <h3>Decyduje: {zMalej(NAZWA_WARSTWY[k])}</h3>, kroki(k))),
      ...sprawdzone.toSorted((a, b) => b.wykorzystanie - a.wykorzystanie).slice(0, 1).flatMap((q) => krokiZNaglowkiem(q.klucz, <h3>Decyduje: {zMalej(q.nazwa)}</h3>, nowe(q.kroki()))),
    ];
  }

  return s.stan === 'sciana' && s.kratownica !== 'szuka' && s.kratownica !== 'nieMa' ? krokiZNaglowkiem('krata', <h3>Najmocniejszy ściąg, węzeł i krzyżulec</h3>, nowe(s.kratownica.wynik.kroki)) : [];
}

type CzesciWyniku = Pick<Rozdzialy, 'statyka' | 'nosnosc' | 'uzytkowalnosc' | 'przyjete'>;

function zWyniku({ p, s, zdanie: oWyniku }: OpisPowierzchni, szerokosc: number): CzesciWyniku {
  switch (s.stan) {
    case 'bezWyniku': return { statyka: zdanie(s.powod), nosnosc: zdanie(BEZ_WYNIKU), uzytkowalnosc: zdanie(BEZ_WYNIKU), przyjete: zdanie(BEZ_WYNIKU) };
    case 'sciana': {
      const statyka = wCzesciach('statyka', statykaSciany(p, s.w, szerokosc));
      const uzytkowalnosc = zdanie(UZYTKOWALNOSC_POWIERZCHNI.tarcza);

      if (s.kratownica === 'szuka' || s.kratownica === 'nieMa') return { statyka, nosnosc: zdanie(oWyniku), uzytkowalnosc, przyjete: zdanie(BEZ_WYNIKU) };

      return { statyka, nosnosc: wCzesciach('nosnosc', nosnoscSciany(p, s.kratownica, szerokosc)), uzytkowalnosc, przyjete: wCzesciach('przyjete', przyjeteSciany(p, s.w, s.kratownica)) };
    }

    case 'plyta': return {
      statyka: wCzesciach('statyka', statykaPlyty(p, s.w, szerokosc)), nosnosc: wCzesciach('nosnosc', nosnoscPlyty(s.w)), uzytkowalnosc: wCzesciach('uzytkowalnosc', uzytkowalnoscPlyty(s.w)), przyjete: wCzesciach('przyjete', przyjetePlyty(p, s.w, szerokosc)),
    };
    default: return s satisfies never;
  }
}

export function rozdzialyPowierzchni(o: OpisPowierzchni, pelne: boolean, szerokosc: number): Rozdzialy {
  const { p } = o;
  const zWynikiem = zWyniku(o, szerokosc);

  return {
    geometria: wCzesciach('geometria', [<RysunekPowierzchni key="ksztalt" p={p} warstwa={{ co: 'ksztalt' }} szer={szerokosc} najwyzej={NAJWYZEJ_PX.ksztalt} opis={`${o.nazwa} z wymiarami i obciążeniem`} />, <DanePowierzchni key="dane" p={p} />, ...tabelaPodpor(p)]),
    obciazenia: wCzesciach('obciazenia', obciazeniaPowierzchni(p)),
    ...zWynikiem,
    nosnosc: [...zWynikiem.nosnosc, ...wCzesciach('kroki', krokiPowierzchni(o.s, pelne))],
  };
}
