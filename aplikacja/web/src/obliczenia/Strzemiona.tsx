/** Projektowanie strzemion przy każdej podporze: siła, rozstaw i odcinek, na którym wynikają z obliczeń. Gotowe wstawia się do belki jednym kliknięciem. */
import { useMemo, useState } from 'react';
import { bezProjektuStrzemion, rozstawione, zaprojektujStrzemiona, type ProjektStrzemion, type StrefaStrzemion, type WymiarowanieScinania } from '@strzemie/silnik';
import { zmienRaz, zmienZbrojenie } from '../dane/edycja.ts';
import { liczba, zapis, zJednostka } from '../format.ts';
import { useSzerokosc } from '../przekroj/szerokosc.ts';
import { stronaPodpory, znakPodpory } from '../schemat/symbole.ts';
import { wskazX } from '../stan/widok.ts';
import { PISMO, szerokoscTekstu } from '../ui/etykiety.ts';
import { Przycisk, Przyciski, Segmenty } from '../ui/index.tsx';
import { ZnakStrzemienia } from '../ui/znaki.tsx';
import { Odnosnik } from '../ui/przejscia.tsx';
import { pole } from '../wykresy/sciezki.ts';
import { useZapis, wZapisie } from './oznaczenia.ts';
import { Pojecie } from './Pojecie.tsx';
import { Tok } from './Slad.tsx';
import { Dana, KrokPoKroku, type Policzona, type Props } from './Studia.tsx';
import studia from './studia.module.css';
import tabela from './wymiarowanie.module.css';
import css from './strzemiona.module.css';
import { zKropka } from '@strzemie/silnik/zapis';

const RAMIONA: Record<number, string> = { 3: ', 3 ramiona', 4: ', 4 ramiona', 5: ', 5 ramion', 6: ', 6 ramion' };
const opis = ({ srednica, ramiona, rozstaw }: Pick<StrefaStrzemion, 'srednica' | 'ramiona' | 'rozstaw'>): string => `⌀${zapis(srednica, 0)} co ${zapis(rozstaw, 0)}${RAMIONA[ramiona] ?? ''}`;
const bezId = (strefy: readonly StrefaStrzemion[]): string => JSON.stringify([...strefy].sort((a, b) => a.odX - b.odX).map((s) => [s.odX, s.doX, s.srednica, s.ramiona, s.rozstaw]));

export function ProjektowanieStrzemion({ wynik, nauka, onNauka }: Props) {
  const powod = bezProjektuStrzemion(wynik);
  const projekt = useMemo(() => zaprojektujStrzemiona(wynik), [wynik]);
  const zapisLiter = useZapis((s) => s.zapis);
  const [wybrany, wybierz] = useState<string | null>(null);
  const [wskazany, wskaz] = useState<string | null>(null);
  if (powod) return <p className={studia.czesc}>{powod}</p>;
  if (!projekt) return <p className={studia.czesc}>Tej belki nic nie ścina albo nie ma ona jeszcze prętów podłużnych, od których zależy nośność na ścinanie.</p>;
  const { miejsca, strefy, zageszczone } = projekt;
  // Na początku otwarte jest miejsce, w którym siła najbardziej przekracza nośność samego betonu.
  const otwarte = miejsca.find((w) => w.miejsce.nazwa === wybrany) ?? miejsca.reduce((a, w) => (w.VEdD / w.VRdc > a.VEdD / a.VRdc ? w : a));
  const najedz = (w: WymiarowanieScinania | null) => { wskaz(w?.miejsce.nazwa ?? null); wskazX(w ? w.miejsce.x + w.miejsce.znak * w.xD : null); };
  const wBelce = strefy !== null && bezId(strefy) === bezId(wynik.model.projekt.zbrojenie.strzemiona);
  return (
    <div className={studia.czesc}>
      <Pochylenie wynik={wynik} />
      <WykresV wynik={wynik} projekt={projekt} zaznaczone={wskazany ?? otwarte.miejsce.nazwa} nauka={nauka} onWybierz={wybierz} />
      <table className={tabela.tabela} aria-label="Strzemiona przy podporach">
        <thead>
          <tr>
            <th scope="col">Miejsce</th>
            <th scope="col"><Pojecie tytul="Siła w odległości d od lica podpory" tresc="Na nią dobiera się strzemiona. Obciążenie bliżej podpory schodzi do niej wprost przez beton.">{zapisLiter === 'a0' ? <>V<sub>Ed</sub>*</> : <>V<sub>Ed,d</sub></>}</Pojecie> <span>kN</span></th>
            <th scope="col"><Pojecie tytul="Nośność samego betonu" tresc="Gdy jest większa od siły, strzemiona wynikają tylko z zasad konstruowania.">V<sub>Rd,c</sub></Pojecie> <span>kN</span></th>
            <th scope="col"><Pojecie tytul="Potrzebny rozstaw strzemion" tresc="Największy, przy którym strzemiona przeniosą siłę. Kreska znaczy, że wystarcza sam beton, a słowo „brak”, że beton się zmiażdży przy każdym rozstawie.">s</Pojecie> <span>mm</span></th>
            <th scope="col"><Pojecie tytul="Odcinek ze strzemionami z obliczeń" tresc="Od osi podpory do miejsca, w którym siła spada do nośności samego betonu.">l<sub>w</sub></Pojecie> <span>m</span></th>
            <th scope="col">W belce</th>
          </tr>
        </thead>
        <tbody>
          {miejsca.map((w) => (
            <tr key={w.miejsce.nazwa} data-wybrany={w === otwarte || undefined} onPointerEnter={() => najedz(w)} onPointerLeave={() => najedz(null)} onClick={() => wybierz(w.miejsce.nazwa)}>
              <th scope="row"><Odnosnik aria-pressed={w === otwarte} onFocus={() => najedz(w)} onBlur={() => najedz(null)}>{w.miejsce.nazwa}</Odnosnik></th>
              <td>{nauka ? '?' : liczba(w.VEdD, 'sila')}</td>
              <td>{nauka ? '?' : liczba(w.VRdc, 'sila')}</td>
              <td data-zle={(!nauka && w.rozstaw === null) || undefined}>{nauka ? '?' : w.stan === 'zmiazdzenie' ? 'brak' : w.sPotrzebny === null ? '–' : zapis(Math.floor(w.sPotrzebny), 0)}</td>
              <td>{nauka ? '?' : w.lw === 0 ? '–' : liczba(w.lw, 'polozenie')}</td>
              <td data-zle={w.zaMalo || undefined}>{w.wBelce ? opis(w.wBelce) : 'brak'}{w.zaMalo ? <span className="tylko-czytnik">, za mało</span> : null}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className={studia.gora}>
        <h4>{otwarte.miejsce.nazwa}</h4>
        <Przyciski>
          {strefy && !wBelce && !nauka ? <Przycisk znak={ZnakStrzemienia} onClick={() => zmienRaz(zmienZbrojenie({ strzemiona: strefy }))}>Wstaw do belki</Przycisk> : null}
          <KrokPoKroku nauka={nauka} onNauka={onNauka} />
        </Przyciski>
      </div>
      {/* W nauce krok po kroku odpowiedź wychodzi dopiero z rachunku. */}
      {nauka ? null : <p><Odpowiedz w={otwarte} projekt={projekt} />{wBelce ? ' Takie są już w belce.' : null}</p>}
      {nauka ? null : zageszczone.map((s) => <p key={s.id}>Między {liczba(s.odX, 'polozenie')} a {zJednostka(s.doX, 'polozenie')} strzemiona stoją co {zJednostka(s.rozstaw, 'wymiar')}, gęściej niż z wzorów przy podporach, bo rzadsze nie spełniłyby tam warunku „Ścinanie” albo „Zginanie”.</p>)}
      <dl className={studia.dane}>
        {otwarte.dane.map((d) => <Dana key={d.symbol} symbol={d.symbol} nazwa={d.nazwa} tekst={`${zapis(d.wartosc, d.miejsca)}${d.jednostka === '' ? '' : `\u202f${d.jednostka}`}`} />)}
      </dl>
      <Tok key={otwarte.miejsce.nazwa} kroki={wZapisie(otwarte.kroki, zapisLiter)} nauka={nauka} />
    </div>
  );
}

function Odpowiedz({ w: { stan, rozstaw, lw, rada }, projekt: { srednica, ramiona, konstrukcyjny } }: { w: WymiarowanieScinania; projekt: ProjektStrzemion }) {
  if (rozstaw === null) return <>{rada}</>;
  const strzemiona = <strong>{opis({ srednica, ramiona, rozstaw })}&nbsp;mm</strong>;
  if (stan === 'konstrukcyjne') return <>Beton przeniesie tę siłę sam. Wystarczą strzemiona {strzemiona}, bo tyle każą zasady konstruowania.</>;
  return <>Potrzebne są strzemiona {strzemiona}{rozstaw < konstrukcyjny ? <> na odcinku {zJednostka(lw, 'polozenie')} od osi podpory, a dalej co {zJednostka(konstrukcyjny, 'wymiar')}</> : null}.</>;
}

const KATY = [1, 1.25, 1.5, 1.75, 2] as const;

/** To samo założenie co w zakładce Norma, bo strzemiona sprawdza się przy tym samym cot θ, przy którym się je dobrało. */
function Pochylenie({ wynik: { model: { projekt: { parametry: { cotTheta, cotThetaMin, cotThetaMax } } } } }: { wynik: Policzona }) {
  const katy = [...new Set([...KATY.filter((v) => v >= cotThetaMin && v <= cotThetaMax), ...(cotTheta === null ? [] : [cotTheta])])].sort((a, b) => a - b);
  return (
    <div className={tabela.wybor}>
      <Pojecie tytul="Pochylenie krzyżulców" tresc="Większe cot θ oszczędza strzemiona, a mocniej ściska beton. To założenie całej belki, więc zmienia też jej sprawdzenie.">cot θ</Pojecie>
      <Segmenty
        nazwa="Pochylenie krzyżulców, cot θ" wartosc={cotTheta === null ? 'program' : String(cotTheta)}
        opcje={[{ wartosc: 'program', etykieta: 'Program' }, ...katy.map((v) => ({ wartosc: String(v), etykieta: zapis(v, Number.isInteger(v) ? 0 : 2).replace(/0$/, '') }))]}
        onZmiana={(v) => zmienRaz((p) => ({ ...p, parametry: { ...p.parametry, cotTheta: v === 'program' ? null : Number(v) } }))}
      />
    </div>
  );
}

const BRZEG = 12;
const BELKA = { yGora: 20, yDol: 44 } as const;
const WYKRES = { gora: 74, dol: 172 } as const;
const WYMIAR = WYKRES.dol + 14;
const WYS = WYMIAR + 20;

/** Strzemiona na belce, a pod nimi siła poprzeczna z nośnością samego betonu i wymiarem odcinka, na którym strzemiona wynikają z obliczeń. */
function WykresV({ wynik: { model, analiza: { x: xs, sgn } }, projekt: { miejsca, strefy }, zaznaczone, nauka, onWybierz }: {
  wynik: Policzona; projekt: ProjektStrzemion; zaznaczone: string; nauka: boolean; onWybierz: (nazwa: string) => void;
}) {
  const [ref, szerokosc] = useSzerokosc(640);
  const { belka: { dlugosc: L, podpory }, zbrojenie } = model.projekt;
  const px = (v: number) => BRZEG + (v / L) * (szerokosc - 2 * BRZEG);
  const najwiecej = Math.max(...sgn.Vmax, ...sgn.Vmin.map((v) => -v), 1e-9);
  const [min, max] = [Math.min(0, ...sgn.Vmin), Math.max(0, ...sgn.Vmax)];
  const py = (V: number) => WYKRES.gora + ((max - V) / Math.max(max - min, 1e-9)) * (WYKRES.dol - WYKRES.gora);
  const w = miejsca.find((m) => m.miejsce.nazwa === zaznaczone);
  // W nauce krok po kroku rozwiązania jeszcze nie widać, więc na belce stoją strzemiona, które ma teraz.
  const naBelce = (nauka ? null : strefy) ?? zbrojenie.strzemiona;
  const wOknie = (srodek: number, tekst: string) => {
    const pol = szerokoscTekstu(tekst, PISMO) / 2;
    return Math.min(Math.max(srodek, pol), szerokosc - pol);
  };
  return (
    <div ref={ref}>
      <svg className={css.wykres} width={szerokosc} height={WYS} aria-hidden>
        <rect className={css.beton} x={px(0)} y={BELKA.yGora} width={px(L) - px(0)} height={BELKA.yDol - BELKA.yGora} />
        {naBelce.map((s) => {
          const [a, b, tekst] = [px(s.odX), px(s.doX), `co ${zapis(s.rozstaw, 0)}`];
          return (
            <g key={s.id}>
              <path className={css.strzemiona} d={rozstawione(s.odX, s.doX, s.rozstaw).map((v) => `M${zKropka(px(v))} ${BELKA.yGora + 3}V${BELKA.yDol - 3}`).join('')} />
              {b - a > szerokoscTekstu(tekst, PISMO) + 8 ? <text x={(a + b) / 2} y={PISMO} textAnchor="middle">{tekst}</text> : null}
            </g>
          );
        })}
        {podpory.map((p) => {
          const z = znakPodpory(p, { x: px(p.x), ...BELKA, strona: stronaPodpory(p.x, L), skala: 0.9 });
          return <g key={p.id} className={css.podpora}><path d={z.podloze} /><path d={z.kreski + z.naBelce} /><path className={css.bryly} d={z.bryly} /></g>;
        })}
        <path className={css.obwiednia} d={pole(xs, sgn.Vmax, sgn.Vmin, px, py)} />
        <path className={css.zero} d={`M${px(0)} ${py(0)}H${px(L)}`} />
        {miejsca.map(({ miejsce: { nazwa, x, znak, zasieg } }) => {
          const [a, b] = [px(x), px(x + (znak * zasieg) / 2)];
          return <rect key={nazwa} className={css.pole} x={Math.min(a, b)} y={0} width={Math.abs(b - a)} height={WYS} onClick={() => onWybierz(nazwa)} />;
        })}
        {w && !nauka ? <Odcinek w={w} px={px} py={py} wOknie={wOknie} miesciSie={w.VRdc < 1.3 * najwiecej} /> : null}
      </svg>
    </div>
  );
}

function Odcinek({ w: { miejsce: { x, znak, zasieg }, VEdD, VRdc, xD, lw, stan }, px, py, wOknie, miesciSie }: {
  w: WymiarowanieScinania; px: (v: number) => number; py: (v: number) => number; wOknie: (srodek: number, tekst: string) => number;
  /** Nośność betonu dużo większa od siły leży poza wykresem. */
  miesciSie: boolean;
}) {
  const [os, koniec] = [px(x), px(x + znak * lw)];
  const [yBetonu, yD] = [py(znak * VRdc), py(znak * VEdD)];
  const beton = `sam beton ${zJednostka(VRdc, 'sila')}`;
  const wymiar = zJednostka(lw, 'polozenie');
  // Podpis stoi po stronie, w którą siła maleje, więc nie wchodzi na jej wykres.
  const nad = (y: number) => y - znak * 6 + (znak > 0 ? 0 : 9);
  return (
    <g className={css.zaznaczone}>
      {miesciSie ? (
        <>
          <path className={css.granica} d={`M${os} ${yBetonu}H${px(x + znak * zasieg)}`} />
          <text x={wOknie(px(x + (znak * (lw + zasieg)) / 2), beton)} y={nad(yBetonu)} textAnchor="middle">{beton}</text>
        </>
      ) : null}
      <circle cx={px(x + znak * xD)} cy={yD} r={4} />
      <text className={css.sila} x={px(x + znak * xD) + znak * 8} y={nad(yD)} textAnchor={znak > 0 ? 'start' : 'end'}>{liczba(VEdD, 'sila')}</text>
      {lw > 0 && stan !== 'zmiazdzenie' ? (
        <>
          <path className={css.wymiar} d={`M${os} ${WYMIAR}H${koniec}M${os} ${WYMIAR - 5}v10M${koniec} ${WYMIAR - 5}v10`} />
          <path className={css.pomocnicza} d={`M${koniec} ${Math.min(yBetonu, py(0))}V${WYMIAR}`} />
          <text className={css.sila} x={wOknie((os + koniec) / 2, wymiar)} y={WYS - 4} textAnchor="middle">{wymiar}</text>
        </>
      ) : null}
    </g>
  );
}
