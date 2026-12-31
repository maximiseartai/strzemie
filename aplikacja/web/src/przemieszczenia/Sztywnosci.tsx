/** Sztywność prętów: wpisana wprost, jak w zadaniu na literach, albo z profili, jak w projekcie. Profile mają grupy, bo słup i rygiel rzadko są takie same. */
import { useMemo, useState } from 'react';
import { Plus, Trash2, WandSparkles } from 'lucide-react';
import {
  dobierzProfile, E_STALI, grupaPreta, naprezeniaGrup, odPrzyczyn, profileRodziny, RODZINY_PROFILI, SIGMA_DOP, silyWPretach, type GrupaPretow, type NaprezenieGrupy, type Profil, type ProfilePretow, type RodzinaProfili,
} from '@strzemie/metody';
import type { Uklad } from '@strzemie/uklady';
import { Dodaj, PoleLiczbowe, Przycisk, Przyciski, Segmenty, Wybor } from '../ui/index.tsx';
import type { Zmien } from './Dane.tsx';
import { dana, W4 } from './liczby.ts';
import type { Podstawa } from './obliczenia.ts';
import { gdzie } from './SilyWewnetrzne.tsx';
import { zakonczZmiane } from './stan.ts';
import { kazdaWiez, zlozUklad, type Zadanie } from './zadania.ts';
import css from './przemieszczenia.module.css';
import { doCyfr } from '@strzemie/silnik/zapis';
import { wymagane } from '@strzemie/silnik/krotki';

const NAZWY_RODZIN: Record<RodzinaProfili, string> = { IPE: 'IPE', HEA: 'HEA', HEB: 'HEB', IPN: 'I (IPN)', UPE: 'UPE', UPN: 'C (UPN)', RK: 'Rura RK' };
const WLASNY = 'wlasny';
const RODZINY = [...RODZINY_PROFILI.map((r) => ({ wartosc: r, etykieta: NAZWY_RODZIN[r] })), { wartosc: WLASNY, etykieta: 'Z innych tablic' } as const];

/** Więcej różnych przekrojów w jednej ramie nie zdarza się w projektach. */
const NAJWIECEJ_GRUP = 4;

export function Sztywnosci({ podstawa, zmien }: { podstawa: Podstawa; zmien: Zmien }) {
  const { zadanie, kratownica } = podstawa;
  const wprost = zadanie.uklad.przekroje.every((p) => p.rodzaj === 'sztywnosc');
  const profile = zadanie.profile ?? null;
  // Grupy zaczynają się od typów prętów, które zadanie już ma, i od razu dostają najlżejsze profile, które wytrzymają.
  const zacznij = () => zmien((z) => ({ ...z, profile: naPoczatek(z.uklad, kratownica) }));
  return (
    <>
      <Segmenty nazwa="Skąd sztywność" wartosc={profile ? 'profile' : 'wprost'} opcje={[{ wartosc: 'wprost', etykieta: wprost ? 'Wpisana' : 'Z konstrukcji' }, { wartosc: 'profile', etykieta: 'Profile' }]} onZmiana={(v) => (v === 'profile' ? zacznij() : zmien((z) => ({ ...z, profile: null })))} />
      {profile ? <Grupy podstawa={podstawa} p={profile} zmien={zmien} /> : <Wprost podstawa={podstawa} zmien={zmien} wprost={wprost} />}
    </>
  );
}

function naPoczatek(uklad: Uklad, kratownica: boolean): ProfilePretow {
  const profil = wymagane(profileRodziny(kratownica ? 'RK' : 'IPE')[0], 'profil');
  const typy = [...new Set(uklad.prety.map((q) => q.przekroj))].slice(0, NAJWIECEJ_GRUP);
  const p: ProfilePretow = { E: E_STALI, sigmaDop: SIGMA_DOP, grupy: typy.map((t) => ({ profil, prety: uklad.prety.filter((q) => q.przekroj === t).map((q) => q.id) })) };
  return dobierzProfile(uklad, p) ?? { ...p, grupy: p.grupy.map((g) => ({ ...g, profil: wymagane(profileRodziny(kratownica ? 'RK' : 'IPE').at(-1), 'profil') })) };
}

// ---------------------------------------------------------------- profile

function Grupy({ podstawa: { zadanie, wynik, kratownica, przyczyny }, p, zmien }: { podstawa: Podstawa; p: ProfilePretow; zmien: Zmien }) {
  const { uklad } = zadanie;
  const [brak, ustawBrak] = useState(false);
  const ustaw = (q: Partial<ProfilePretow>, gest?: string) => { ustawBrak(false); zmien((z) => ({ ...z, profile: { ...(z.profile ?? p), ...q } }), gest); };
  const zmienGrupe = (i: number, g: Partial<GrupaPretow>, gest?: string) => ustaw({ grupy: p.grupy.map((q, k) => (k === i ? { ...q, ...g } : q)) }, gest);
  const rachunek = useMemo(() => (wynik.ok ? odPrzyczyn(wynik, przyczyny) : null), [wynik, przyczyny]);
  const naprezenia = useMemo(() => (rachunek ? naprezeniaGrup(rachunek, p) : null), [rachunek, p]);
  const wzory = useMemo(() => (rachunek ? silyWPretach(rachunek) : []), [rachunek]);
  const wGrupie = (i: number) => uklad.prety.filter((q) => grupaPreta(p, q.id) === i).map((q) => q.id);
  /** Pręt przechodzi do tej grupy, a drugi klik oddaje go pierwszej. */
  const przelacz = (i: number, pret: string) => ustaw({ grupy: p.grupy.map((g, k) => { const bez = wGrupie(k).filter((q) => q !== pret); return { ...g, prety: k === (grupaPreta(p, pret) === i ? 0 : i) ? [...bez, pret] : bez }; }) });
  const miejsce = (n: NaprezenieGrupy) => { const w = wymagane(wzory[n.pret], 'wzór'); return kratownica ? `pręt ${w.pret}` : `pręt ${w.pret}, ${gdzie(w, w.odKonca ? w.L - n.x : n.x)}`; };
  return (
    <>
      <PoleLiczbowe etykieta="Moduł E" jednostka="GPa" wartosc={p.E} krok={5} min={1} miejsca={0} onZmiana={(E) => ustaw({ E }, 'E')} onKoniec={zakonczZmiane} />
      <PoleLiczbowe etykieta="Dopuszczalne σ" jednostka="MPa" wartosc={p.sigmaDop} krok={5} min={1} miejsca={0} onZmiana={(sigmaDop) => ustaw({ sigmaDop }, 'sigma')} onKoniec={zakonczZmiane} />
      {p.grupy.map((g, i) => {
        const n = naprezenia?.[i];
        const nazwa = p.grupy.length === 1 ? 'Wszystkie pręty' : `Grupa ${i + 1}`;
        return (
          <section key={i} className={css.grupaPretow} aria-label={nazwa}>
            <header>
              <h3>{nazwa}{i === 0 && p.grupy.length > 1 ? <span> {wGrupie(0).join(', ') || 'bez prętów'}</span> : null}</h3>
              {i > 0 ? <Przycisk znak={Trash2} aria-label={`Usuń: ${nazwa}`} onClick={() => ustaw({ grupy: p.grupy.filter((_, k) => k !== i) })} /> : null}
            </header>
            {i > 0 ? <div className={css.pary} role="group" aria-label={`Pręty, ${nazwa}`}>{uklad.prety.map((q) => <button key={q.id} type="button" aria-pressed={grupaPreta(p, q.id) === i} onClick={() => przelacz(i, q.id)}>{q.id}</button>)}</div> : null}
            <WyborProfilu g={g} nazwa={nazwa} onZmiana={(profil, gest) => zmienGrupe(i, { profil }, gest && `${gest}-${i}`)} />
            {n && n.pret >= 0 ? <p>{kratownica ? <><i>A</i> = {W4(g.profil.A)}{'\u202f'}cm²</> : <><i>I</i> = {W4(g.profil.I)}{'\u202f'}cm⁴</>}. Naprężenie <b data-zle={n.sigma > p.sigmaDop || undefined}>{W4(n.sigma)}{'\u202f'}MPa</b>, {miejsce(n)}{n.sigma > p.sigmaDop ? ', za duże' : ''}.</p> : null}
          </section>
        );
      })}
      <Przyciski>
        <Przycisk znak={WandSparkles} onClick={() => { const q = dobierzProfile(zlozUklad({ ...zadanie, profile: null }), p, przyczyny); ustawBrak(!q); if (q) zmien((z) => ({ ...z, profile: q })); }}>{p.grupy.length > 1 ? 'Dobierz profile' : 'Dobierz profil'}</Przycisk>
        {uklad.prety.length > p.grupy.length && p.grupy.length < NAJWIECEJ_GRUP ? <Przycisk znak={Plus} onClick={() => ustaw({ grupy: [...p.grupy.map((g, i) => ({ ...g, prety: wGrupie(i).filter((q) => q !== wGrupie(0).at(-1)) })), { profil: wymagane(p.grupy[0], 'grupa').profil, prety: wGrupie(0).slice(-1) }] })}><span><Dodaj />Grupa prętów</span></Przycisk> : null}
      </Przyciski>
      {brak ? <p role="status">W tej rodzinie nie ma profilu, który utrzyma {dana(p.sigmaDop, 'MPa')}. Wybierz inną.</p> : null}
      {kratownica ? <p>Wyboczenia ściskanych prętów to zadanie nie obejmuje.</p> : null}
    </>
  );
}

function WyborProfilu({ g: { profil }, nazwa, onZmiana }: { g: GrupaPretow; nazwa: string; onZmiana: (p: Profil, gest?: string) => void }) {
  const { rodzina } = profil;
  const lista = useMemo(() => (rodzina ? profileRodziny(rodzina) : []), [rodzina]);
  /** Nowa rodzina zaczyna się od profilu o podobnej sztywności, a nie od najmniejszego. */
  const zmienRodzine = (r: RodzinaProfili | typeof WLASNY) => {
    if (r === WLASNY) onZmiana({ ...profil, rodzina: null, nazwa: 'własny', A: doCyfr(profil.A, 4), I: doCyfr(profil.I, 4), W: doCyfr(profil.W, 4) });
    else { const nowa = profileRodziny(r); onZmiana(nowa.find((q) => q.I >= profil.I) ?? wymagane(nowa.at(-1), 'nowa wartość')); }
  };
  const pole = (etykieta: string, klucz: 'h' | 'A' | 'I' | 'W', jednostka: string) => (
    <PoleLiczbowe key={klucz} etykieta={etykieta} jednostka={jednostka} wartosc={profil[klucz]} krok={klucz === 'h' ? 10 : 1} min={0.01} miejsca={2} onZmiana={(v) => onZmiana({ ...profil, [klucz]: v }, klucz)} onKoniec={zakonczZmiane} />
  );
  return (
    <>
      <div className={css.profil}>
        <Wybor nazwa={`Rodzina profili, ${nazwa}`} wartosc={rodzina ?? WLASNY} opcje={RODZINY} onZmiana={zmienRodzine} />
        {rodzina ? <Wybor nazwa={`Profil, ${nazwa}`} wartosc={profil.nazwa} opcje={lista.map((q) => ({ wartosc: q.nazwa, etykieta: q.nazwa }))} onZmiana={(n) => onZmiana(wymagane(lista.find((q) => q.nazwa === n), 'pozycja listy'))} /> : null}
      </div>
      {rodzina ? null : [pole('Pole A', 'A', 'cm²'), pole('Moment I', 'I', 'cm⁴'), pole('Wskaźnik W', 'W', 'cm³'), pole('Wysokość h', 'h', 'mm')]}
    </>
  );
}

// ---------------------------------------------------------------- wprost

function Wprost({ podstawa: { zadanie, wynik, EI, litery, kratownica }, zmien, wprost }: { podstawa: Podstawa; zmien: Zmien; wprost: boolean }) {
  const { uklad } = zadanie;
  const krotnosci = wynik.ok ? wynik.model.prety.map((p) => (kratownica ? p.cechy.EA : p.cechy.E * p.cechy.I) / EI) : [];
  const nadajKrotnosc = (nr: number, k: number) => zmien((z) => {
    const id = `typ-${wymagane(z.uklad.prety[nr], 'pręt').id}`;
    const stary = wymagane(z.uklad.przekroje.find((p) => p.id === wymagane(z.uklad.prety[nr], 'pręt').przekroj), 'przekrój');
    const h = 'h' in stary ? stary.h : stary.rodzaj === 'ksztalt' && 'h' in stary.ksztalt ? stary.ksztalt.h : undefined;
    return { ...z, uklad: {
      ...z.uklad, przekroje: [...z.uklad.przekroje.filter((p) => p.id !== id), { id, rodzaj: 'sztywnosc', ...(kratownica ? { EA: k * EI } : { EI: k * EI }), ...(h !== undefined && { h }) }],
      prety: z.uklad.prety.map((p, i) => (i === nr ? { ...p, przekroj: id } : p)), zapis: kratownica ? undefined : { EI },
    } };
  }, `krotnosc-${nr}`);
  const nadajEI = (v: number) => zmien((z): Zadanie => ({ ...z, uklad: {
    ...z.uklad, zapis: kratownica ? undefined : { EI: v },
    przekroje: z.uklad.przekroje.map((p) => (p.rodzaj !== 'sztywnosc' ? p : { ...p, ...(p.EI !== undefined && { EI: (p.EI * v) / EI }), ...(p.EA !== undefined && { EA: (p.EA * v) / EI }) })),
    wezly: z.uklad.wezly.map((w) => (w.podpora ? { ...w, podpora: { ...w.podpora, wiezy: kazdaWiez(w.podpora.wiezy, (k) => (typeof k === 'object' ? { sztywnosc: (k.sztywnosc * v) / EI } : k)) } } : w)),
  } }), 'sztywnosc');
  return (
    <>
      {wprost ? <PoleLiczbowe etykieta={litery} jednostka={litery === 'EA' ? 'kN' : 'kNm²'} wartosc={EI} krok={100} min={1} miejsca={0} onZmiana={nadajEI} onKoniec={zakonczZmiane} /> : null}
      {kratownica ? null : uklad.prety.map((p, nr) => (
        <PoleLiczbowe key={p.id} etykieta={`Pręt ${p.id}`} jednostka={`· ${litery}`} wartosc={Math.round((krotnosci[nr] ?? 1) * 1e4) / 1e4} krok={0.1} min={0.05} max={50} miejsca={3} onZmiana={(k) => nadajKrotnosc(nr, k)} onKoniec={zakonczZmiane} />
      ))}
    </>
  );
}
