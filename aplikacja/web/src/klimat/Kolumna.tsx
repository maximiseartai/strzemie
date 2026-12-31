import { zGranic } from '@strzemie/silnik';
import { useState } from 'react';
import { ArrowLeft, CloudSnow, Ellipsis, Trash2 } from 'lucide-react';
import { cisnienieZNormy, klimatRamy, MIASTA, obciazenieGruntu, OPIS_TERENU_SNIEGU, OPIS_TERENU_WIATRU, predkoscPodstawowa, schematyCzesci, type KlimatNaRamie } from '@strzemie/klimat';
import { jestKlimatyczne, STREFY_SNIEGU, STREFY_WIATRU, TERENY_SNIEGU, TERENY_WIATRU, type Uklad, type UstawieniaKlimatu } from '@strzemie/uklady';
import cssDanych from '../dane/dane.module.css';
import { ZPowrotem } from '../dane/pola.tsx';
import { zapis, zJednostka } from '../format.ts';
import cssOdpowiedzi from '../powloka/odpowiedz.module.css';
import { useUklad, zakonczGestUkladu } from '../stan/uklad.ts';
import { PoleLiczbowe, Przycisk, Przyciski, Wybor, type OpcjaWyboru } from '../ui/index.tsx';
import { bezZer } from '../uklad/rozmieszczenie.ts';
import { powodNieaktualnegoKlimatu } from '@strzemie/edycja/schematy';
import cssPaska from '../uklad/pasek.module.css';
import { bezWlasnegoSniegu, bezWlasnegoWiatru, miastoUstawien, poloz, ramaSkrajna, useUstawienia, zAttyka, zamknijKlimat, zdejmij, zeSniegiem, zHala, zmienKlimat, zWiatrem } from './stan.ts';
import { wMiejscowosci } from '@strzemie/edycja/klimat';
import { wymagane } from '@strzemie/silnik/krotki';

const najwieksze = (k: KlimatNaRamie, co: 'snieg' | 'wiatr'): number => Math.max(0, ...schematyCzesci(k[co]).flatMap((s) => s.pasma.flatMap((p) => [Math.abs(p.q1), Math.abs(p.q2)])));

function zdanie(u: Uklad, ustawienia: UstawieniaKlimatu): string {
  const k = klimatRamy(u, ustawienia);

  if (!k.ok) return 'Tej ramy program nie obciąży sam';
  const snieg = `Śnieg do ${zJednostka(najwieksze(k, 'snieg'), 'liniowe')}`;

  return k.wiatr.ok ? `${snieg}, wiatr do ${zJednostka(najwieksze(k, 'wiatr'), 'liniowe')}` : snieg;
}

function opisHali(u: Uklad, ustawienia: UstawieniaKlimatu): string {
  const k = klimatRamy(u, ustawienia);

  if (!k.ok) return k.powod;
  const { rozpietosc, dlugosc, okap, dach } = k.dane.hala;
  const ksztalt = dach.rodzaj === 'plaski' ? 'dach płaski' : `dach ${dach.rodzaj === 'dwuspadowy' ? 'dwuspadowy' : 'jednospadowy'} ${bezZer(dach.spadek, 1)}°`;

  return `Hala ${bezZer(rozpietosc)} × ${bezZer(dlugosc)} m, okap ${bezZer(okap)} m, ${ksztalt}.`;
}

export function OdpowiedzKlimatu() {
  const u = wymagane(useUklad((s) => s.uklad), 'otwarta rama');
  const ustawienia = useUstawienia(u);
  const k = klimatRamy(u, ustawienia);
  const ma = u.przypadki.some((p) => jestKlimatyczne(p.dzialanie) && u.obciazenia.some((o) => o.przypadek === p.id));
  const tekst = zdanie(u, ustawienia);
  const nieaktualne = powodNieaktualnegoKlimatu(u);

  return (
    <section className={cssOdpowiedzi.odpowiedz} aria-label="Odpowiedź">
      <div className={cssOdpowiedzi.powrot}><Przycisk znak={ArrowLeft} wariant="cichy" onClick={zamknijKlimat}>{u.nazwa}</Przycisk></div>
      <div className={cssPaska.zdania}>
        <h1 className={cssOdpowiedzi.zdanie}>{tekst}</h1>
        <p className={cssPaska.podZdaniem}>{opisHali(u, ustawienia)}{k.ok && u.klimat && !nieaktualne ? ' Leżą na ramie i zmieniają się razem z nią.' : ''}</p>
      </div>
      <p role="status" className="tylko-czytnik">{tekst}</p>
      <div className={cssOdpowiedzi.krok}>
        <Przyciski>
          {k.ok && !u.klimat ? <Przycisk znak={CloudSnow} wariant="glowny" onClick={poloz}>{ma ? 'Zastąp śnieg i wiatr na ramie' : 'Połóż na ramie'}</Przycisk> : null}
          {u.klimat ? <Przycisk znak={Trash2} onClick={zdejmij}>Zdejmij z ramy</Przycisk> : null}
        </Przyciski>
      </div>
    </section>
  );
}

export function DaneKlimatu() {
  const u = wymagane(useUklad((s) => s.uklad), 'otwarta rama');

  return <PolaKlimatu u={u} ustawienia={useUstawienia(u)} />;
}

function PoleKlimatu({ nazwa, wartosc, onZmiana, ...reszta }: { nazwa: string; jednostka: string; wartosc: number; krok: number; miejsca: number; min: number; max: number; onZmiana: (v: number) => ReturnType<typeof zeSniegiem> }) {
  return <PoleLiczbowe etykieta={nazwa} wartosc={wartosc} {...reszta} onZmiana={(v) => zmienKlimat(onZmiana(v), nazwa)} onKoniec={zakonczGestUkladu} />;
}

function Lista<T extends string>({ nazwa, wartosc, opcje, onZmiana, opisyPod = false }: { nazwa: string; wartosc: T; opcje: readonly OpcjaWyboru<T>[]; onZmiana: (v: T) => void; opisyPod?: boolean }) {
  return <div className={cssDanych.poleWyboru}><span className={cssDanych.etykieta}>{nazwa}</span><Wybor nazwa={nazwa} wartosc={wartosc} opcje={opcje} onZmiana={onZmiana} opisyPod={opisyPod} /></div>;
}

const wlasna = (tak: boolean, nazwa: string): string => (tak ? `${nazwa}, własna` : nazwa);

const INNA = 'inna';

const MIEJSCA = [{ wartosc: INNA, etykieta: 'Inna' }, ...MIASTA.map((m) => ({ wartosc: m.nazwa, etykieta: m.nazwa }))];

export function PolaKlimatu({ u, ustawienia: k }: { u: Uklad; ustawienia: UstawieniaKlimatu }) {
  const { snieg, wiatr, hala } = k;
  const miasto = miastoUstawien(k);
  const rzadkie = hala.attyka !== undefined || hala.odSzczytu !== undefined || snieg.wlasneSk !== undefined || wiatr.wlasneQp !== undefined || snieg.teren !== 'normalny';
  const [wiecej, ustawWiecej] = useState(rzadkie);
  const policzony = klimatRamy(u, k);
  const [skNormy, qpNormy] = [obciazenieGruntu(snieg.strefa, k.wysokoscNpm), policzony.ok && policzony.wiatr.ok ? cisnienieZNormy(policzony.dane) : null];

  return (
    <section className={cssPaska.pasek} aria-label="Miejsce i hala">
      <div className={cssPaska.pola}>
        <Lista nazwa="Miejscowość" wartosc={miasto?.nazwa ?? INNA} opcje={MIEJSCA} onZmiana={(v) => zmienKlimat(wMiejscowosci(v === INNA ? null : v))} />
        <ZPowrotem pole="wybor" zmienione={miasto !== undefined && miasto.snieg !== snieg.strefa} domyslna={`strefa ${miasto?.snieg}`} onPowrot={() => { if (miasto) zmienKlimat(zeSniegiem({ strefa: miasto.snieg })); }}>
          <Lista nazwa={wlasna(miasto !== undefined && miasto.snieg !== snieg.strefa, 'Strefa śniegu')} wartosc={String(snieg.strefa)} opcje={STREFY_SNIEGU.map((s) => ({ wartosc: String(s), etykieta: String(s), opis: `${zapis(obciazenieGruntu(s, k.wysokoscNpm), 2)} kN/m²` }))} onZmiana={(v) => zmienKlimat(zeSniegiem({ strefa: wymagane(STREFY_SNIEGU.find((s) => String(s) === v), 'strefa śniegu') }))} />
        </ZPowrotem>
        <ZPowrotem pole="wybor" zmienione={miasto !== undefined && miasto.wiatr !== wiatr.strefa} domyslna={`strefa ${miasto?.wiatr}`} onPowrot={() => { if (miasto) zmienKlimat(zWiatrem({ strefa: miasto.wiatr })); }}>
          <Lista nazwa={wlasna(miasto !== undefined && miasto.wiatr !== wiatr.strefa, 'Strefa wiatru')} wartosc={String(wiatr.strefa)} opcje={STREFY_WIATRU.map((s) => ({ wartosc: String(s), etykieta: String(s), opis: `${zapis(predkoscPodstawowa(s, k.wysokoscNpm).vb0, 1)} m/s` }))} onZmiana={(v) => zmienKlimat(zWiatrem({ strefa: wymagane(STREFY_WIATRU.find((s) => String(s) === v), 'strefa wiatru') }))} />
        </ZPowrotem>
        <ZPowrotem zmienione={miasto !== undefined && miasto.stacjaNpm !== k.wysokoscNpm} domyslna={`${miasto?.stacjaNpm} m`} onPowrot={() => { if (miasto) zmienKlimat((q) => ({ ...q, wysokoscNpm: miasto.stacjaNpm })); }}>
          <PoleKlimatu nazwa="Wysokość nad morzem" jednostka="m" krok={10} miejsca={0} {...zGranic('nadMorzem')} wartosc={k.wysokoscNpm} onZmiana={(wysokoscNpm) => (q) => ({ ...q, wysokoscNpm })} />
        </ZPowrotem>
        <Lista nazwa="Kategoria terenu" wartosc={wiatr.teren} opisyPod opcje={TERENY_WIATRU.map((t) => ({ wartosc: t, etykieta: t, opis: OPIS_TERENU_WIATRU[t] }))} onZmiana={(teren) => zmienKlimat(zWiatrem({ teren }))} />
        <PoleKlimatu nazwa="Rozstaw ram" jednostka="m" krok={0.5} miejsca={2} {...zGranic('rozstawRam')} wartosc={hala.rozstaw} onZmiana={(rozstaw) => zHala({ rozstaw })} />
        <PoleKlimatu nazwa="Długość budynku" jednostka="m" krok={1} miejsca={1} {...zGranic('dlugoscBudynku')} wartosc={hala.dlugosc} onZmiana={(dlugosc) => zHala({ dlugosc })} />
        <Przyciski><Przycisk znak={Ellipsis} aria-expanded={wiecej} onClick={() => ustawWiecej(!wiecej)}>Attyka, dach i własne wartości</Przycisk></Przyciski>
        {wiecej ? (
          <>
            <Lista nazwa="Która rama" wartosc={hala.odSzczytu === undefined ? 'srodek' : 'skrajna'} opcje={[{ wartosc: 'srodek', etykieta: 'W środku hali' }, { wartosc: 'skrajna', etykieta: 'Skrajna' }]} onZmiana={(v) => zmienKlimat(ramaSkrajna(v === 'skrajna'))} />
            <PoleKlimatu nazwa="Attyka" jednostka="m" krok={0.1} miejsca={2} {...zGranic('attyka')} wartosc={hala.attyka ?? 0} onZmiana={zAttyka} />
            <Lista nazwa="Dach na wietrze" wartosc={snieg.teren} opisyPod opcje={TERENY_SNIEGU.map((t) => ({ wartosc: t, etykieta: OPIS_TERENU_SNIEGU[t].nazwa, opis: OPIS_TERENU_SNIEGU[t].opis }))} onZmiana={(teren) => zmienKlimat(zeSniegiem({ teren }))} />
            <ZPowrotem zmienione={snieg.wlasneSk !== undefined} domyslna={`${zapis(skNormy, 2)} kN/m²`} onPowrot={() => zmienKlimat(bezWlasnegoSniegu)}>
              <PoleKlimatu nazwa={snieg.wlasneSk === undefined ? 'Śnieg na gruncie' : 'Śnieg na gruncie, własny'} jednostka="kN/m²" krok={0.1} miejsca={3} {...zGranic('sniegNaGruncie')} wartosc={snieg.wlasneSk ?? skNormy} onZmiana={(wlasneSk) => zeSniegiem({ wlasneSk })} />
            </ZPowrotem>
            {qpNormy === null ? null : (
              <ZPowrotem zmienione={wiatr.wlasneQp !== undefined} domyslna={`${zapis(qpNormy, 3)} kN/m²`} onPowrot={() => zmienKlimat(bezWlasnegoWiatru)}>
                <PoleKlimatu nazwa={wiatr.wlasneQp === undefined ? 'Ciśnienie wiatru' : 'Ciśnienie wiatru, własne'} jednostka="kN/m²" krok={0.05} miejsca={3} {...zGranic('cisnienieWiatru')} wartosc={wiatr.wlasneQp ?? qpNormy} onZmiana={(wlasneQp) => zWiatrem({ wlasneQp })} />
              </ZPowrotem>
            )}
          </>
        ) : null}
      </div>
    </section>
  );
}
