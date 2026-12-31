/**
 * Sztywność podpory sprężystej: liczba, a pod nią rachunek, skąd ją wziąć. Obrót hamuje słup połączony z belką, a w pionie ugina się belka,
 * na której nasza leży. Rachunek zawsze podaje dwie wartości, bo zarysowany beton jest o połowę bardziej podatny.
 */
import { useMemo, useState } from 'react';
import { Calculator } from 'lucide-react';
import { sztywnoscPodciagu, sztywnoscSlupa, zbudujModel, type DwieSztywnosci, type Podciag, type Podpora, type Slup, zGranic } from '@strzemie/silnik';
import { liczba, zapis } from '../format.ts';
import { useProjekt, zakonczGest } from '../stan/projekt.ts';
import { PoleLiczbowe, Przycisk } from '../ui/index.tsx';
import { edytuj, zmienPodpore, zmienRaz } from './edycja.ts';
import { Pole, PoleWyboru, Zaznacznik } from './pola.tsx';
import css from './podpora.module.css';
import { doCyfr } from '@strzemie/silnik/zapis';

const RUCH = {
  obrot: { nazwa: 'Sztywność na obrót', jednostka: 'kNm/rad', przycisk: 'Policz ze słupa' },
  pion: { nazwa: 'Sztywność', jednostka: 'kN/m', przycisk: 'Policz z belki pod spodem' },
} as const;
type SprezystyRuch = keyof typeof RUCH;

/** Tylko dla ruchu, który podpora trzyma sprężyście. */
export function Sztywnosc({ s }: { s: Podpora }) {
  return (['pion', 'obrot'] as const).map((ruch) => (typeof s.wiezy[ruch] === 'object' ? <Jedna key={ruch} s={s} ruch={ruch} wartosc={s.wiezy[ruch].sztywnosc} /> : null));
}

/** Zaokrąglenie do trzech cyfr znaczących: dokładniej nikt tej sztywności nie zna. */
const doTrzechCyfr = (v: number): number => doCyfr(v, 3);

function Jedna({ s, ruch, wartosc }: { s: Podpora; ruch: SprezystyRuch; wartosc: number }) {
  const [otwarty, ustawOtwarty] = useState(false);
  const { nazwa, jednostka, przycisk } = RUCH[ruch];
  const zmiana = (sztywnosc: number) => zmienPodpore(s.id, { wiezy: { ...s.wiezy, [ruch]: { sztywnosc } } });
  return (
    <>
      <Pole nazwa={nazwa} jednostka={jednostka} wartosc={wartosc} miejsca={0} krok={500} krokDuzy={5000} {...zGranic('sztywnosc')} onZmiana={(v) => edytuj(`podpora:${s.id}:${ruch}`, zmiana(v))} />
      <Przycisk znak={Calculator} rozwija aria-expanded={otwarty} onClick={() => ustawOtwarty(!otwarty)}>{przycisk}</Przycisk>
      {otwarty ? (
        <div className={css.rachunek}>
          {ruch === 'obrot' ? <ZeSlupa jednostka={jednostka} wartosc={wartosc} onWynik={(v) => zmienRaz(zmiana(v))} /> : <ZPodciagu jednostka={jednostka} wartosc={wartosc} onWynik={(v) => zmienRaz(zmiana(v))} />}
        </div>
      ) : null}
    </>
  );
}

interface PropsRachunku {
  jednostka: string;
  /** Wartość wpisana w podporze. Wynik, który jest taki sam, jest wciśnięty. */
  wartosc: number;
  onWynik: (v: number) => void;
}

/** Słup i belka pod spodem są z tego samego betonu co nasza. */
function useEcm(): number {
  const projekt = useProjekt((s) => s.projekt);
  return useMemo(() => zbudujModel(projekt).beton28.Ecm, [projekt.materialy]);
}

/** Wymiary słupa są pomocą w rachunku, a nie częścią belki, więc nie zapisują się w projekcie. */
const mm = (etykieta: string, wartosc: number, onZmiana: (v: number) => void) =>
  <PoleLiczbowe etykieta={etykieta} jednostka="mm" wartosc={wartosc} miejsca={0} krok={50} krokMaly={10} krokDuzy={100} {...zGranic('bokSlupa')} onZmiana={onZmiana} onKoniec={zakonczGest} />;
const m = (etykieta: string, wartosc: number, onZmiana: (v: number) => void, max = 30) =>
  <PoleLiczbowe etykieta={etykieta} jednostka="m" wartosc={wartosc} miejsca={2} stale krok={0.1} krokDuzy={1} min={0.3} max={max} onZmiana={onZmiana} onKoniec={zakonczGest} />;

function ZeSlupa(p: PropsRachunku) {
  const Ecm = useEcm();
  const [slup, ustaw] = useState<Slup>({ wzdluz: 300, wPoprzek: 300, wysokosc: 3, drugiKoniec: 'utwierdzony', ile: 1 });
  const zmien = (z: Partial<Slup>) => ustaw((q) => ({ ...q, ...z }));
  return (
    <>
      {mm('Słup wzdłuż belki', slup.wzdluz, (wzdluz) => zmien({ wzdluz }))}
      {mm('Słup w poprzek', slup.wPoprzek, (wPoprzek) => zmien({ wPoprzek }))}
      {m('Wysokość słupa', slup.wysokosc, (wysokosc) => zmien({ wysokosc }))}
      <PoleWyboru
        nazwa="Drugi koniec" wartosc={slup.drugiKoniec} opcje={[{ wartosc: 'utwierdzony', etykieta: 'Utwierdzony' }, { wartosc: 'przegubowy', etykieta: 'Przegubowy' }]}
        onZmiana={(drugiKoniec) => zmien({ drugiKoniec })}
      />
      <Zaznacznik nazwa="Taki sam słup stoi też nad belką" wartosc={slup.ile === 2} onZmiana={(tak) => zmien({ ile: tak ? 2 : 1 })} />
      <Wyniki {...p} wynik={sztywnoscSlupa(slup, Ecm)} />
    </>
  );
}

function ZPodciagu(p: PropsRachunku) {
  const Ecm = useEcm();
  const [q, ustaw] = useState<Podciag>({ b: 300, h: 500, rozpietosc: 6, miejsce: 3 });
  const zmien = (z: Partial<Podciag>) => ustaw((s) => ({ ...s, ...z }));
  return (
    <>
      {mm('Jej szerokość', q.b, (b) => zmien({ b }))}
      {mm('Jej wysokość', q.h, (h) => zmien({ h }))}
      {/* Nasza belka zostaje w tej samej części jej długości. */}
      {m('Jej rozpiętość', q.rozpietosc, (rozpietosc) => zmien({ rozpietosc, miejsce: (q.miejsce / q.rozpietosc) * rozpietosc }))}
      {m('Nasza leży od jej końca', q.miejsce, (miejsce) => zmien({ miejsce }), Math.max(q.rozpietosc - 0.3, 0.3))}
      <Wyniki {...p} wynik={sztywnoscPodciagu(q, Ecm)} />
    </>
  );
}

function Wyniki({ wynik, jednostka, wartosc, onWynik }: PropsRachunku & { wynik: DwieSztywnosci }) {
  return (
    <div className={css.wyniki} role="group" aria-label={`Sztywność z rachunku, ${jednostka}`}>
      {([['Beton cały', wynik.cala], ['Zarysowany', wynik.zarysowana]] as const).map(([nazwa, v]) => {
        const zaokraglona = doTrzechCyfr(v);
        return (
          <button key={nazwa} type="button" aria-pressed={liczba(zaokraglona, 'wymiar') === liczba(wartosc, 'wymiar')} onClick={() => onWynik(zaokraglona)}>
            <small>{nazwa}</small><b>{zapis(zaokraglona, 0)}</b>
          </button>
        );
      })}
    </div>
  );
}
