/** Obliczenia słupa: warunki z pełnym rachunkiem, a pod nimi cały przebieg w kolejności z zajęć. Wygląda tak jak obliczenia belki. */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Collapsible } from '@base-ui/react/collapsible';
import { BookOpen, ChevronDown, GraduationCap, ListChecks } from 'lucide-react';
import type { Krok, Sprawdzenie, WynikZestawu } from '@strzemie/silnik';
import { drugiRzad, krokiSlupaUkladu, rozdzialDrugiegoRzedu, rozdzialSilyKrytycznej, wyboczenie, type Rozdzial } from '@strzemie/uklady';
import { wykorzystanie, zapis } from '../format.ts';
import { NORMA, STATUS_NORMY } from '../obliczenia/norma.ts';
import { Tok } from '../obliczenia/Slad.tsx';
import { Tekst } from '../obliczenia/Tekst.tsx';
import { relacja, zapiszPare } from '../obliczenia/zapis.ts';
import { nazwaOceny } from '../powloka/werdykt.ts';
import { pokazPanel, useWidok } from '../stan/widok.ts';
import { KRESKA, Przycisk, Przyciski, Wybor } from '../ui/index.tsx';
import type { Znak } from '../ui/znaki.tsx';
import { skrotZestawu } from './slowa.ts';
import { ustawStan } from './stan.ts';
import { useSlup, type PropsWidoku } from './useSlup.ts';
import type { PoliczonySlup } from './wynik.ts';
import css from '../obliczenia/obliczenia.module.css';
import cssSlupa from './obliczenia.module.css';

/** Który zestaw decyduje o warunku i z których rozdziałów bierze się jego rachunek. */
const RACHUNEK: readonly { id: RegExp; ile: (z: WynikZestawu) => number; rozdzialy: readonly string[]; czesc?: 0 | 1 }[] = [
  { id: /^silaSlupa$/, ile: (z) => z.sila, rozdzialy: ['slup-sily'] },
  { id: /^zginanieSlupa-pion$/, ile: (z) => z.kierunki.pion.wytezenie, rozdzialy: ['slup-smuklosc', 'slup-imperfekcje', 'slup-momenty', 'slup-nosnosc'], czesc: 0 },
  { id: /^zginanieSlupa-bok$/, ile: (z) => z.kierunki.bok.wytezenie, rozdzialy: ['slup-smuklosc', 'slup-imperfekcje', 'slup-momenty', 'slup-nosnosc'], czesc: 1 },
  { id: /^zginanieUkosneSlupa$/, ile: (z) => z.ukosne.wytezenie, rozdzialy: ['slup-ukosne'] },
  { id: /^scinanieSlupa-pion$/, ile: (z) => z.scinanie.pion.VEd / z.scinanie.pion.VRd, rozdzialy: ['slup-scinanie'], czesc: 0 },
  { id: /^scinanieSlupa-bok$/, ile: (z) => z.scinanie.bok.VEd / z.scinanie.bok.VRd, rozdzialy: ['slup-scinanie'], czesc: 1 },
  { id: /^pozar-slup$/, ile: () => 0, rozdzialy: ['slup-pozar'] },
];

function krokiWarunku({ s }: PoliczonySlup, id: string): { kroki: Krok[]; zestaw: string } | null {
  const r = RACHUNEK.find((q) => q.id.test(id));
  if (!r) return null;
  const nr = s.wynik.zestawy.reduce((naj, z, i) => (r.ile(z) > r.ile(s.wynik.zestawy[naj]!) ? i : naj), 0);
  const wszystkie = krokiSlupaUkladu(s, nr);
  return { zestaw: s.dane.zestawy[nr]!.nazwa, kroki: r.rozdzialy.flatMap((q) => { const { czesci = [] } = wszystkie.find((x) => x.id === q) ?? {}; return (r.czesc === undefined ? czesci : czesci.slice(r.czesc, r.czesc + 1)).flatMap((c) => c.kroki); }) };
}

export default function Obliczenia() {
  const widok = useSlup()?.widok;
  return widok ? <Arkusz {...widok} /> : null;
}

function Arkusz({ w, nr }: PropsWidoku) {
  const { sprawdzenia } = w.s.wynik;
  const [nauka, ustawNauke] = useState(false);
  const wskazane = useWidok((s) => s.sprawdzenie);
  const lista = useRef<HTMLDivElement>(null);
  useEffect(() => { if (wskazane) lista.current?.querySelector(`[data-sprawdzenie="${CSS.escape(wskazane)}"]`)?.scrollIntoView({ block: 'start' }); }, [wskazane]);
  const nosnosc = sprawdzenia.filter((s) => s.grupa === 'nosnosc');
  const konstrukcja = sprawdzenia.filter((s) => s.grupa === 'konstrukcja');
  const zle = konstrukcja.filter((s) => s.status === 'przekroczone').length;
  const rozdzialy = useMemo((): Rozdzial[] => [...krokiSlupaUkladu(w.s, nr), ...oUkladzie(w, nr)], [w, nr]);
  const pozycja = (s: Sprawdzenie) => <Warunek key={s.id} w={w} s={s} otwarty={wskazane === s.id} nauka={nauka} onNauka={ustawNauke} />;
  return (
    <div className={cssSlupa.przewin}>
      <div className={css.arkusz} ref={lista}>
        <h2 className="tylko-czytnik">Obliczenia</h2>
        <section className={css.grupa}><h3 className={css.tytulGrupy}>Nośność</h3>{nosnosc.map(pozycja)}</section>
        <section className={css.grupa}><Zwiniete nazwa="Warunki konstrukcyjne" znak={ListChecks} wynik={`spełnione ${konstrukcja.length - zle} z ${konstrukcja.length}`} pokaz={zle > 0 || konstrukcja.some((s) => s.id === wskazane)}>{konstrukcja.map(pozycja)}</Zwiniete></section>
        <section className={css.grupa}>
          <div className={cssSlupa.tytul}>
            <h3 className={css.tytulGrupy}>Jak na studiach</h3>
            <Wybor nazwa="Zestaw sił" wartosc={String(nr)} opcje={w.s.dane.zestawy.map((z, i) => ({ wartosc: String(i), etykieta: skrotZestawu(z.nazwa) ?? `Pośredni, N ${zapis(z.N, 0)} kN` }))} onZmiana={(v) => ustawStan({ zestaw: Number(v) })} />
          </div>
          {rozdzialy.map((r) => (
            <Zwiniete key={r.id} nazwa={r.tytul}>
              <div className={css.tresc}>
                {r.uwaga ? <p className={css.podstawa}><Tekst>{r.uwaga}</Tekst></p> : null}
                {r.czesci.length > 0 ? <Przyciski><Przycisk znak={GraduationCap} aria-pressed={nauka} onClick={() => ustawNauke(!nauka)}>Krok po kroku</Przycisk></Przyciski> : null}
                {r.czesci.map((c, i) => <div key={`${c.nazwa}${i}`}>{r.czesci.length > 1 ? <h5 className={cssSlupa.czesc}>{c.nazwa}</h5> : null}<Tok kroki={c.kroki} nauka={nauka} /></div>)}
              </div>
            </Zwiniete>
          ))}
        </section>
        <div className={css.norma}>
          <p>{NORMA}, {STATUS_NORMY}</p>
          <Przycisk znak={BookOpen} onClick={() => pokazPanel('norma')}><span><span className="tylko-czytnik">Założenia, </span>γ<sub>C</sub> = {zapis(w.e.parametry.gammaC, Number.isInteger(w.e.parametry.gammaC * 10) ? 1 : 2)}</span></Przycisk>
        </div>
      </div>
    </div>
  );
}

/** Siła krytyczna i drugi rząd całego układu, tak jak liczy je mechanika budowli. */
function oUkladzie({ s: { rama, mnozniki } }: PoliczonySlup, nr: number): Rozdzial[] {
  const m = mnozniki[nr]!;
  const krytyczna = wyboczenie(rama, m, { elementy: [1, 2, 4], postac: false });
  return krytyczna.mnoznik === null ? [] : [rozdzialSilyKrytycznej(rama, krytyczna), rozdzialDrugiegoRzedu(rama, drugiRzad(rama, m))];
}

function Zwiniete({ nazwa, znak: ZnakCzesci, wynik, pokaz = false, children }: { nazwa: string; znak?: Znak; wynik?: string; pokaz?: boolean; children: ReactNode }) {
  const [chce, ustaw] = useState<boolean | null>(null);
  return (
    <Collapsible.Root className={css.pozycja} open={chce ?? pokaz} onOpenChange={ustaw}>
      <h4><Collapsible.Trigger className={css.czesc}>{ZnakCzesci ? <ZnakCzesci strokeWidth={KRESKA} /> : null}<span className={css.nazwa}>{nazwa}</span>{wynik ? <span className={css.porownanie}>{wynik}</span> : null}<ChevronDown size={16} className={css.strzalka} aria-hidden /></Collapsible.Trigger></h4>
      <Collapsible.Panel className={css.rozwiniecie}>{children}</Collapsible.Panel>
    </Collapsible.Root>
  );
}

function Warunek({ w, s, otwarty, nauka, onNauka }: { w: PoliczonySlup; s: Sprawdzenie; otwarty: boolean; nauka: boolean; onNauka: (tak: boolean) => void }) {
  const [chce, ustaw] = useState<boolean | null>(null);
  const jest = chce ?? otwarty;
  const para = zapiszPare(s.wartosc, s.granica, s.jednostka);
  const zle = s.status === 'przekroczone';
  return (
    <Collapsible.Root className={css.pozycja} data-status={s.status} data-sprawdzenie={s.id} open={jest} onOpenChange={ustaw}>
      <h4>
        <Collapsible.Trigger className={css.naglowek}>
          <span className={css.nazwa}>{s.nazwa}</span>
          {zle ? <span className={css.opis}><Tekst>{s.opis}</Tekst> <span className={css.punkt}>{s.punkt}</span></span> : null}
          <span className={css.porownanie}>{para.wartosc} <i>{relacja(s.wartosc, s.granica, s.warunek)}</i> {para.granica}</span>
          <span className={css.wykorzystanie}>
            <span className="tylko-czytnik">{nazwaOceny(s)}, </span>{wykorzystanie(s.wytezenie)}
            <span className={css.miernik}><span style={{ transform: `scaleX(${Number.isFinite(s.wytezenie) ? Math.min(Math.max(s.wytezenie, 0), 1) : 0})` }} /></span>
          </span>
          <ChevronDown size={16} className={css.strzalka} aria-hidden />
        </Collapsible.Trigger>
      </h4>
      <Collapsible.Panel className={css.rozwiniecie}>{jest ? <Rachunek w={w} s={s} zOpisem={!zle} nauka={nauka} onNauka={onNauka} /> : null}</Collapsible.Panel>
    </Collapsible.Root>
  );
}

function Rachunek({ w, s, zOpisem, nauka, onNauka }: { w: PoliczonySlup; s: Sprawdzenie; zOpisem: boolean; nauka: boolean; onNauka: (tak: boolean) => void }) {
  const r = useMemo(() => krokiWarunku(w, s.id), [w, s.id]);
  return (
    <div className={css.tresc}>
      {zOpisem ? <p className={css.podstawa}><Tekst>{s.opis}</Tekst> <span className={css.punkt}>{s.punkt}</span></p> : null}
      {r && w.s.dane.zestawy.length > 1 ? <p className={css.podstawa}>Decyduje zestaw: {skrotZestawu(r.zestaw) ?? 'pośredni'}.</p> : null}
      {r && r.kroki.length > 0 ? <><Przyciski><Przycisk znak={GraduationCap} aria-pressed={nauka} onClick={() => onNauka(!nauka)}>Krok po kroku</Przycisk></Przyciski><Tok kroki={r.kroki} nauka={nauka} /></> : null}
    </div>
  );
}
