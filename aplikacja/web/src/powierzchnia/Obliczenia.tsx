/** Krok po kroku od sił do prętów: w ścianie przez kratownicę, w płycie przez momenty w najgorszym miejscu. */
import { useState, type ReactNode } from 'react';
import { GraduationCap, Scale } from 'lucide-react';
import { krokiPrzebicia, krokiRysy, krokiScinania, pretyNaMetr, WARSTWY, type Powierzchnia, type Warstwa } from '@strzemie/powierzchnie';
import { coZPrzebiciem, idPrzebicia, nazwaPrzebicia, przyjetePole, wgWykorzystania } from '@strzemie/edycja/przebicie-plyty';
import { coZRysa, NAZWA_RYSY, rysyWgWykorzystania } from '@strzemie/edycja/rysy-plyty';
import { coZeScinaniem, nazwaScinania, scinanieWgWykorzystania } from '@strzemie/edycja/scinanie-plyty';
import { ZASTRZEZENIE_POWIERZCHNI } from '@strzemie/edycja/zastrzezenia';
import { liczba, wykorzystanie, zapis, zJednostka } from '../format.ts';
import { Tok } from '../obliczenia/Slad.tsx';
import { Zwiniete } from '../obliczenia/Zwiniete.tsx';
import { usePowierzchnia } from '../stan/powierzchnia.ts';
import { Przycisk, Przyciski, Pusto } from '../ui/index.tsx';
import { ZnakKraty, ZnakPretow, ZnakPrzebicia, ZnakWykresow } from '../ui/znaki.tsx';
import { jestPoliczone, type WynikPlyty, type WynikTarczy } from '@strzemie/edycja/powierzchnia-wynik';
import { poPorazce } from '../stan/porazka.ts';
import { kratownicaNaEkranie, kratownicyNieZnaleziono, podpowiedzDla, policzonaKratownica, useWynik } from './wynik.ts';
import css from '../obliczenia/obliczenia.module.css';
import cssTabeli from './obliczenia.module.css';
import { wymagane } from '@strzemie/silnik/krotki';

export function ObliczeniaPowierzchni() {
  const p = wymagane(usePowierzchnia((s) => s.powierzchnia), 'otwarta tarcza albo płyta');
  const { wynik, nieudany } = useWynik();
  const [nauka, ustawNauke] = useState(false);
  if (p.obrys.length === 0 || p.podpory.length === 0) return <Pusto>{p.obrys.length === 0 ? 'Najpierw coś narysuj.' : 'Najpierw dodaj podpory.'}</Pusto>;
  if (!wynik) return nieudany ? <Pusto>Nie udało się tego policzyć. {poPorazce(nieudany, 'Każda zmiana liczy wszystko od nowa.', 'Uprość kształt albo zmniejsz liczbę przypadków obciążenia.')}</Pusto> : null;
  if (!jestPoliczone(wynik)) return <Pusto>{wynik.uwagi[0]?.tresc ?? 'Nie da się policzyć.'}</Pusto>;
  const krokPoKroku = <Przyciski><Przycisk znak={GraduationCap} aria-pressed={nauka} onClick={() => ustawNauke(!nauka)}>Krok po kroku</Przycisk></Przyciski>;
  return (
    <div className={css.arkusz}>
      <h2 className="tylko-czytnik">Obliczenia</h2>
      <section className={css.grupa}>
        <h3 className={css.tytulGrupy}>{wynik.praca === 'tarcza' ? 'Ściana jako kratownica' : 'Pręty płyty'}</h3>
        {wynik.praca === 'tarcza' ? <Kratownica p={p} w={wynik} nauka={nauka} przycisk={krokPoKroku} /> : <Warstwy w={wynik} nauka={nauka} przycisk={krokPoKroku} />}
      </section>
      {wynik.praca === 'plyta' ? <><Przebicie w={wynik} nauka={nauka} przycisk={krokPoKroku} /><Scinanie w={wynik} nauka={nauka} przycisk={krokPoKroku} /><Rysy w={wynik} nauka={nauka} przycisk={krokPoKroku} /></> : null}
      <section className={css.grupa}>
        <h3 className={css.tytulGrupy}>Równowaga</h3>
        <Zwiniete nazwa="Reakcje" znak={Scale}><Reakcje p={p} w={wynik} /></Zwiniete>
      </section>
      <div className={css.norma}><p>PN-EN 1992-1-1. {ZASTRZEZENIE_POWIERZCHNI[wynik.praca]}</p></div>
    </div>
  );
}

function Kratownica({ p, w, nauka, przycisk }: { p: Powierzchnia; w: WynikTarczy; nauka: boolean; przycisk: ReactNode }) {
  const k = kratownicaNaEkranie(p);
  const q = k && policzonaKratownica(p, k, w);
  const nieZnaleziono = kratownicyNieZnaleziono(p);

  if (!q) return <p>{nieZnaleziono ? `Nie udało się poszukać kratownicy. ${poPorazce(nieZnaleziono, 'Każda zmiana ściany szuka jej od nowa.', 'Uprość kształt ściany.')}` : podpowiedzDla(p) === undefined ? 'Szukam kratownicy.' : 'W tej ścianie program nie znalazł prostej kratownicy.'}</p>;
  const siatka = w.zbrojenie && pretyNaMetr(w.zbrojenie.minimalne / 2, 8, w.zbrojenie.rozstaw);
  const sciagi = q.prety.flatMap(({ id, od, do: dokad, sciag }) => (sciag ? [{ id, od, do: dokad, sciag }] : [])).toSorted((a, b) => b.sciag.sila - a.sciag.sila);
  const krzyzulce = q.prety.filter((r) => r.N < 0).sort((a, b) => a.N - b.N);
  return (
    <>
      <Zwiniete nazwa="Najmocniejszy ściąg, węzeł i krzyżulec" znak={ZnakKraty} pokaz><div className={css.tresc}>{przycisk}<Tok kroki={q.kroki} nauka={nauka} /></div></Zwiniete>
      <Zwiniete nazwa="Ściągi" znak={ZnakPretow} wynik={`${zapis(q.masaSciagow, 0)}\u202fkg stali`}>
        <table className={cssTabeli.tabela}>
          <thead><tr><th scope="col">Ściąg</th><th scope="col">Siła</th><th scope="col">Trzeba</th><th scope="col">Pręty</th></tr></thead>
          <tbody>{sciagi.map((r) => <tr key={r.id}><th scope="row">{r.od}–{r.do}</th><td>{zJednostka(r.sciag.sila, 'sila')}</td><td>{zJednostka(r.sciag.As, 'pole')}</td><td>{r.sciag.prety}⌀{liczba(p.zbrojenie.srednica, 'wymiar')}</td></tr>)}</tbody>
        </table>
        {siatka ? <p>Poza ściągami ściana dostaje z każdej strony siatkę ⌀{liczba(siatka.srednica, 'wymiar')} co {zJednostka(siatka.rozstaw, 'wymiar')} w obu kierunkach (9.7).</p> : null}
      </Zwiniete>
      <Zwiniete nazwa="Krzyżulce" znak={ZnakKraty}>
        <table className={cssTabeli.tabela}>
          <thead><tr><th scope="col">Krzyżulec</th><th scope="col">Siła</th><th scope="col">Naprężenie</th><th scope="col">Granica</th><th scope="col">Wykorzystanie</th></tr></thead>
          <tbody>{krzyzulce.map((r) => <tr key={r.id}><th scope="row">{r.od}–{r.do}</th><td>{zJednostka(-r.N, 'sila')}</td>{r.krzyzulec ? <><td>{zJednostka(r.krzyzulec.sigma, 'sigmaBetonu')}</td><td>{zJednostka(r.krzyzulec.granica, 'sigmaBetonu')}</td><td data-zle={r.krzyzulec.wytezenie > 1 || undefined}>{wykorzystanie(r.krzyzulec.wytezenie)}</td></> : <td colSpan={3}>w środku ściany ma miejsce, żeby się rozłożyć</td>}</tr>)}</tbody>
        </table>
      </Zwiniete>
    </>
  );
}

const NAZWA: Record<Warstwa, string> = { dolX: 'Dołem wzdłuż x', dolY: 'Dołem wzdłuż y', goraX: 'Górą wzdłuż x', goraY: 'Górą wzdłuż y' };
function Warstwy({ w, nauka, przycisk }: { w: WynikPlyty; nauka: boolean; przycisk: ReactNode }) {
  if (!w.zbrojenie) return null;
  const { prety, kroki, uwagi } = w.zbrojenie;
  const potrzebne = WARSTWY.filter((k) => prety[k] !== null);
  return (
    <>
      {uwagi.map((u) => <p key={u.tresc} className={css.podstawa}>{u.tresc}</p>)}
      {potrzebne.map((k, i) => { const q = prety[k]; return <Zwiniete key={k} nazwa={NAZWA[k]} znak={ZnakPretow} pokaz={i === 0} wynik={q === 'zaGesto' || !q ? 'za gęsto' : `⌀${liczba(q.srednica, 'wymiar')} co ${liczba(q.rozstaw, 'wymiar')}`}><div className={css.tresc}>{przycisk}<Tok kroki={kroki[k]} nauka={nauka} /></div></Zwiniete>; })}
      {potrzebne.length === 0 ? <p>Bez obciążenia płyta nie potrzebuje prętów.</p> : null}
    </>
  );
}

interface PropsPrzebicia {
  readonly w: WynikPlyty;
  readonly nauka: boolean;
  readonly przycisk: ReactNode;
}

function Przebicie({ w: { dokument, zbrojenie }, nauka, przycisk }: PropsPrzebicia) {
  if (!zbrojenie || zbrojenie.przebicie.length === 0) return null;

  return (
    <section className={css.grupa}>
      <h3 className={css.tytulGrupy}>Przebicie</h3>
      {wgWykorzystania(zbrojenie.przebicie).map((m) => (
        <Zwiniete key={idPrzebicia(m)} nazwa={nazwaPrzebicia(dokument, m)} miejsce={`przebicie ${idPrzebicia(m)}`} znak={ZnakPrzebicia} wynik={wykorzystanie(m.wykorzystanie)}>
          <div className={css.tresc}>
            <p>{[coZPrzebiciem(m), przyjetePole(m)].filter((s) => s !== null).join(' ')}</p>
            {przycisk}
            <Tok kroki={krokiPrzebicia(dokument, m)} nauka={nauka} />
          </div>
        </Zwiniete>
      ))}
    </section>
  );
}

function Scinanie({ w: { dokument, zbrojenie }, nauka, przycisk }: PropsPrzebicia) {
  if (!zbrojenie || zbrojenie.scinanie.length === 0) return null;

  return (
    <section className={css.grupa}>
      <h3 className={css.tytulGrupy}>Ścinanie przy podporach</h3>
      {scinanieWgWykorzystania(zbrojenie.scinanie).map((m) => (
        <Zwiniete key={m.podpora.id} nazwa={nazwaScinania(dokument, m)} miejsce={`scinanie ${m.podpora.id}`} znak={ZnakWykresow} wynik={wykorzystanie(m.wykorzystanie)}>
          <div className={css.tresc}>
            <p>{coZeScinaniem(m)}</p>
            {przycisk}
            <Tok kroki={krokiScinania(dokument, m)} nauka={nauka} />
          </div>
        </Zwiniete>
      ))}
    </section>
  );
}

function Rysy({ w: { dokument, zbrojenie }, nauka, przycisk }: PropsPrzebicia) {
  if (!zbrojenie || zbrojenie.rysy.length === 0) return null;

  return (
    <section className={css.grupa}>
      <h3 className={css.tytulGrupy}>Rysy</h3>
      {rysyWgWykorzystania(zbrojenie.rysy).map((m) => (
        <Zwiniete key={m.warstwa} nazwa={NAZWA_RYSY[m.warstwa]} miejsce={`rysa ${m.warstwa}`} znak={ZnakPretow} wynik={wykorzystanie(m.wykorzystanie)}>
          <div className={css.tresc}>
            <p>{coZRysa(m)}</p>
            {przycisk}
            <Tok kroki={krokiRysy(dokument, m)} nauka={nauka} />
          </div>
        </Zwiniete>
      ))}
    </section>
  );
}

function Reakcje({ p, w }: { p: Powierzchnia; w: WynikTarczy | WynikPlyty }) {
  const suma = w.praca === 'tarcza' ? w.reakcje.reduce((s, r) => s + r.y, 0) : w.reakcje.reduce((s, r) => s + r.R, 0) + w.naroza.reduce((s, r) => s + r.R, 0);
  const nr = (id: string) => p.podpory.findIndex((v) => v.id === id) + 1;
  return (
    <table className={cssTabeli.tabela}>
      <thead><tr><th scope="col">Podpora</th><th scope="col">W górę</th>{w.praca === 'tarcza' ? <th scope="col">W prawo</th> : null}</tr></thead>
      <tbody>
        {w.praca === 'tarcza' ? w.reakcje.map((r) => <tr key={r.idPodpory}><th scope="row">{nr(r.idPodpory)}</th><td>{zJednostka(r.y, 'sila')}</td><td>{zJednostka(r.x, 'sila')}</td></tr>) : w.reakcje.map((r) => <tr key={r.idPodpory}><th scope="row">{nr(r.idPodpory)}</th><td>{zJednostka(r.R, 'sila')}</td></tr>)}
        {w.praca === 'plyta' && w.naroza.length > 0 ? <tr><th scope="row">Naroża razem</th><td>{zJednostka(w.naroza.reduce((s, r) => s + r.R, 0), 'sila')}</td></tr> : null}
        <tr><th scope="row">Razem</th><td>{zJednostka(suma, 'sila')}</td>{w.praca === 'tarcza' ? <td>{zJednostka(w.reakcje.reduce((s, r) => s + r.x, 0), 'sila')}</td> : null}</tr>
      </tbody>
    </table>
  );
}
