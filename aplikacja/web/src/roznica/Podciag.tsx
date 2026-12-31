/** „Dlaczego w Robocie zniknął moment nad podciągiem?” Suwak zmienia wysokość podciągu, a wykres żebra idzie za nim. */
import { useMemo, useState } from 'react';
import { FolderOpen } from 'lucide-react';
import { ZPaskami } from '../powloka/Paski.tsx';
import { Zaznacznik } from '../dane/pola.tsx';
import { liczba, zapis } from '../format.ts';
import suwakCss from '../scena/odtwarzacz.module.css';
import { otworzPrzyklad } from '../api/zapis.ts';
import { Przycisk } from '../ui/index.tsx';
import { H_KROK, H_MAX, H_MIN, PLYTA, policzScene, ROZPIETOSC_PODCIAGU, ROZPIETOSC_ZEBRA, szerokoscPodciagu, szerokoscZPlyta, sztywnosc, W_OSI, zebro, type Podciag as Wymiary } from './podciag.ts';
import Wykres from './Wykres.tsx';
import css from './roznica.module.css';
import { element, wymagane } from '@strzemie/silnik/krotki';

export default function Podciag() {
  const [podciag, ustaw] = useState<Wymiary>({ h: 500, plyta: false });
  // Dopiero po otwarciu strony, bo jej kod pobiera się już przy starcie programu.
  const [{ sztywna, krzywaSztywna }] = useState(() => { const s = policzScene(null); return { sztywna: s, krzywaSztywna: wymagane(s.rachunek.krzywa('M', W_OSI), 'wykres momentów') }; });
  const k = sztywnosc(podciag);
  const scena = useMemo(() => policzScene(k), [k]);
  const krzywa = useMemo(() => wymagane(scena.rachunek.krzywa('M', W_OSI), 'wykres momentów'), [scena]);
  const podpisy = useMemo(() => [
    { x: ROZPIETOSC_ZEBRA, wartosc: -scena.nadPodciagiem, wzor: -sztywna.nadPodciagiem },
    { x: element(scena.rachunek.x, krzywa.dol.indexOf(Math.max(...krzywa.dol))), wartosc: scena.wPrzesle, wzor: null },
  ], [scena, krzywa, sztywna]);
  const b = szerokoscPodciagu(podciag.h);
  const zdanie = `podciąg ${b} na ${podciag.h} milimetrów, moment w jego osi ${liczba(scena.nadPodciagiem, 'moment')} kNm`;
  const zostalo = scena.nadPodciagiem / sztywna.nadPodciagiem;
  return (
    <ZPaskami strona srodek="dokument" kolumna={(
      <>
        <section className={css.odpowiedz} aria-label="Odpowiedź">
          <h1 className={css.zdanie}>Dlaczego w Robocie zniknął moment nad podciągiem?</h1>
          <p className={css.trzyWiersze}>
            {`Podciąg ugina się pod żebrem o ${zapis(scena.ugiecie, 1)}\u202fmm i ${zostalo < 0.4 ? 'prawie przestaje je podpierać' : zostalo < 0.85 ? 'podpiera je tylko częściowo' : 'trzyma je prawie jak ściana'}. Moment w osi podciągu to ${zapis(scena.nadPodciagiem, 0)} zamiast ${zapis(sztywna.nadPodciagiem, 0)}\u202fkNm, a w przęśle ${zapis(scena.wPrzesle, 0)} zamiast ${zapis(sztywna.wPrzesle, 0)}.`}
          </p>
        </section>
        <section className={css.pytanie} aria-label="Podciąg">
          <div className={css.suwak}>
            <span className={css.nazwa}>Wysokość podciągu</span><b>{`${b}\u202f×\u202f${podciag.h}\u202fmm`}</b>
            <div className={suwakCss.suwak}>
              <input
                type="range" min={H_MIN} max={H_MAX} step={H_KROK} value={podciag.h} aria-label="Wysokość podciągu, mm" aria-valuetext={zdanie}
                onChange={(e) => ustaw({ ...podciag, h: Number(e.target.value) })}
              />
            </div>
          </div>
          <Zaznacznik nazwa="Płyta pracuje razem z podciągiem" wartosc={podciag.plyta} onZmiana={(plyta) => ustaw({ ...podciag, plyta })} />
          <Przekroj podciag={podciag} />
          <p>Obie odpowiedzi są dobre, tylko dotyczą dwóch różnych belek. Na kartce podpora stoi, a w modelu z podciągiem siada razem z nim.</p>
          <Przycisk znak={FolderOpen} onClick={() => void otworzPrzyklad(zebro(Math.round(k)))}>Otwórz to żebro</Przycisk>
        </section>
      </>
    )}>
      <div className={css.srodek}>
        <Wykres
          rachunek={scena.rachunek} wielkosc="M" strzemie={krzywa} cudza={krzywaSztywna} tabela={null} punkty={BRAK} wlaczony={false} bezRuchu
          nazwaPowodu="Na sztywnych podporach" nazwaStrzemienia={`Na podciągu ${b}\u202f×\u202f${podciag.h}`}
          podpisy={podpisy}
        />
      </div>
    </ZPaskami>
  );
}

const BRAK: readonly never[] = [];

/** Przekrój podciągu w stałej skali, więc widać, ile wyższy musi być, żeby zachował się jak podpora z kartki. */
function Przekroj({ podciag: { h, plyta } }: { podciag: Wymiary }) {
  const [bw, bf] = [szerokoscPodciagu(h), szerokoscZPlyta(szerokoscPodciagu(h))];
  const S = 272 / 2600;
  const srodek = 136;
  const [w, wys] = [bw * S, h * S];
  const obrys = plyta
    ? `M${srodek - (bf * S) / 2} 1h${bf * S}v${PLYTA * S}h${-((bf - bw) * S) / 2}v${wys - PLYTA * S}h${-w}v${-(wys - PLYTA * S)}h${-((bf - bw) * S) / 2}Z`
    : `M${srodek - w / 2} 1h${w}v${wys}h${-w}Z`;
  return (
    <svg className={css.przekroj} viewBox={`0 0 272 ${H_MAX * S + 4}`} role="img" aria-label={plyta ? `Podciąg z płytą szerokości ${Math.round(bf)} mm` : `Podciąg ${bw} na ${h} mm, rozpiętość ${ROZPIETOSC_PODCIAGU} m`}>
      <path d={obrys} />
    </svg>
  );
}
