import { wartoscLinii, wartoscSzescianu, type LiniaUkladu, type OdcinekToru } from '@strzemie/metody';
import { grot } from '../schemat/ksztalty.ts';
import { dana } from './liczby.ts';
import { jestBelka, Plotno } from './Plotno.tsx';
import { Przesuwka, type MiejsceNaPrecie } from './Przesuwka.tsx';
import { lamana, Nazwy, Podpory, pretNaEkranie, Przeguby, punktPreta, Schemat, Wymiary, type Punkt, type Rzut } from './rysunek/index.ts';
import css from './przemieszczenia.module.css';
import { wymagane } from '@strzemie/silnik/krotki';

const NAJWYZSZA_RZEDNA_PX = 62;

const PUNKTOW_KRZYWEJ = 24;

const DLUGOSC_STRZALKI_PX = 40;

interface PropsRysunku {
  linia: LiniaUkladu;
  sila: MiejsceNaPrecie;
  przekroj: MiejsceNaPrecie | null;
  najwyzej: number;
  zapis: (v: number) => string;
  onSila: (miejsce: MiejsceNaPrecie) => void;
  onPrzekroj: (miejsce: MiejsceNaPrecie) => void;
}

const jestProsty = ({ a }: OdcinekToru): boolean => a[2] === 0 && a[3] === 0;

export function RysunekLinii({ linia, sila, przekroj, najwyzej, zapis, onSila, onPrzekroj }: PropsRysunku) {
  const { uklad, wynik } = linia;
  const belka = jestBelka(uklad);
  const skala = NAJWYZSZA_RZEDNA_PX / Math.max(Math.abs(linia.najwieksza.wartosc), Math.abs(linia.najmniejsza.wartosc), 1e-12);
  const miejsceNa = (rzut: Rzut, pret: string, x: number): Punkt => punktPreta(pretNaEkranie(uklad, wymagane(wynik.model.numerPreta.get(pret), 'numer pręta'), rzut), x);

  const podLinia = (rzut: Rzut, o: OdcinekToru): Punkt[] => {
    const ile = jestProsty(o) ? 1 : PUNKTOW_KRZYWEJ;

    return Array.from({ length: ile + 1 }, (_, i) => {
      const t = ((o.do - o.od) * i) / ile;
      const [x, y] = miejsceNa(rzut, o.id, o.od + t);

      return [x, y + skala * wartoscSzescianu(o.a, t)];
    });
  };

  const skrajne = [linia.najwieksza, linia.najmniejsza].filter((q) => Math.abs(q.wartosc) * skala > 1);

  return (
    <Plotno uklad={uklad} margines={{ gora: 104, prawo: belka ? 60 : 110, dol: belka ? 128 : 92, lewo: belka ? 60 : 110 }} najwyzej={najwyzej} opis="Linia wpływu na konstrukcji" poczatkowa={900}>
      {(rzut) => {
        const [sx, sy] = miejsceNa(rzut, sila.pret, sila.x);
        const rzedna = wartoscLinii(linia, sila.pret, sila.x) ?? 0;
        const koniec = sy + skala * rzedna;

        return (
          <>
            {linia.odcinki.map((o) => {
              const [od, dokad] = [miejsceNa(rzut, o.id, o.od), miejsceNa(rzut, o.id, o.do)];
              const krzywa = podLinia(rzut, o);

              return (
                <g key={`${o.id} ${o.od}`} pointerEvents="none">
                  <path className={css.poleLinii} d={`${lamana([od, ...krzywa, dokad])}Z`} />
                  <path className={css.liniaWplywu} data-linia={o.id} d={lamana(krzywa)} />
                </g>
              );
            })}
            <Schemat uklad={uklad} rzut={rzut} />
            <Podpory uklad={uklad} rzut={rzut} />
            <Przeguby uklad={uklad} rzut={rzut} />
            <Nazwy uklad={uklad} rzut={rzut} />
            <Wymiary uklad={uklad} rzut={rzut} odstep={{ dol: belka ? 116 : 76, prawo: 70 }} zapis={dana} />
            {skrajne.map((q, i) => {
              const [x, y] = miejsceNa(rzut, q.odcinek.id, q.x);

              return <text key={i} className={css.kat} pointerEvents="none" x={x} y={y + skala * q.wartosc + (q.wartosc > 0 ? 16 : -8)} textAnchor="middle">{zapis(q.wartosc)}</text>;
            })}
            <g pointerEvents="none">
              <path className={css.nitka} d={lamana([[sx, sy], [sx, koniec]])} />
              <circle className={css.punktKrzywej} cx={sx} cy={koniec} r={4} />
              <g className={css.silaWymuszajaca}>
                <path d={lamana([[sx, sy - DLUGOSC_STRZALKI_PX - 4], [sx, sy - 12]])} />
                <path d={grot(sx, sy - 3, 0, 1, 11)} />
              </g>
              <text className={css.kat} x={sx + 8} y={sy - DLUGOSC_STRZALKI_PX + 4}>1</text>
            </g>
            <Przesuwka nazwa="Miejsce siły" miejsce={sila} prety={linia.tor} onZmiana={onSila} wynik={wynik} rzut={rzut} odstepPx={-(DLUGOSC_STRZALKI_PX + 26)} />
            {przekroj ? <Przekroj miejsce={przekroj} rzut={rzut} linia={linia} onPrzekroj={onPrzekroj} /> : null}
          </>
        );
      }}
    </Plotno>
  );
}

function Przekroj({ miejsce, rzut, linia, onPrzekroj }: { miejsce: MiejsceNaPrecie; rzut: Rzut; linia: LiniaUkladu; onPrzekroj: (miejsce: MiejsceNaPrecie) => void }) {
  const pret = pretNaEkranie(linia.uklad, wymagane(linia.wynik.model.numerPreta.get(miejsce.pret), 'numer pręta'), rzut);
  const [x, y] = punktPreta(pret, miejsce.x);
  const [dx, dy] = pret.dol;

  return (
    <>
      <g pointerEvents="none">
        <path className={css.trzonX} strokeWidth={2.5} d={lamana([[x - dx * 11, y - dy * 11], [x + dx * 11, y + dy * 11]])} />
        <text className={css.kat} x={x - dx * 20} y={y - dy * 20 + 4} textAnchor="middle">α</text>
      </g>
      <Przesuwka nazwa="Miejsce przekroju" miejsce={miejsce} onZmiana={onPrzekroj} wynik={linia.wynik} rzut={rzut} odstepPx={92} />
    </>
  );
}
