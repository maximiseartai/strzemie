/** Konstrukcja albo belka z pliku .str: rysunek konstrukcji, wybór ciągu prętów i pytania, na które plik nie odpowiada. */
import { useMemo, useRef } from 'react';
import { FileUp, FolderOpen } from 'lucide-react';
import { TABELA_ODDZIALYWAN, type IdOddzialywania } from '@strzemie/silnik';
import { ZPaskami } from '../powloka/Paski.tsx';
import { TrescUwagi } from '../dane/pola.tsx';
import daneCss from '../dane/dane.module.css';
import { odmiana } from '../dane/opisy.ts';
import { zJednostka } from '../format.ts';
import { KRESKA, Przycisk, Pusto, Wybor } from '../ui/index.tsx';
import { ZnakPodpor } from '../ui/znaki.tsx';
import { belka, otworzBelke, useRobot, wczytajPlik, type WyborDzialania } from './robot.ts';
import { otworzRame } from './rama.ts';
import { opisRamy, SamaRama, UwagiRamy } from './RamaZPliku.tsx';
import { Konstrukcja } from './Konstrukcja.tsx';
import { Niezrozumiane } from './Tabela.tsx';
import css from './roznica.module.css';
import { wymagane } from '@strzemie/silnik/krotki';

const RODZAJE: readonly IdOddzialywania[] = ['G', 'A', 'B', 'C', 'D', 'E', 'H', 'snieg', 'wiatr'];
const OPCJE: { wartosc: WyborDzialania; etykieta: string }[] = [...RODZAJE.map((d) => ({ wartosc: d, etykieta: TABELA_ODDZIALYWAN[d].nazwa })), { wartosc: 'pomin', etykieta: 'Pomiń' }];

export default function Robot() {
  const stan = useRobot();
  const { plik, rama, problem, ciag, dzialania } = stan;
  const wejscie = useRef<HTMLInputElement>(null);
  const wynik = useMemo(() => belka(stan), [stan]);
  const wybierzPlik = (
    <>
      <input
        ref={wejscie} type="file" accept=".str,.rtd,.xlsx,text/plain" className="tylko-czytnik" tabIndex={-1} aria-label="Plik z Robota"
        onChange={(e) => { const [f] = e.target.files ?? []; if (f) void wczytajPlik(f); e.target.value = ''; }}
      />
      <Przycisk znak={FileUp} wariant={plik || rama ? 'zwykly' : 'glowny'} onClick={() => wejscie.current?.click()}>{plik || rama ? 'Inny plik' : 'Wybierz plik'}</Przycisk>
    </>
  );
  if (!plik && rama) return <SamaRama rama={rama} wybierzPlik={wybierzPlik} />;

  if (!plik) {
    return (
      <ZPaskami strona srodek="dokument" kolumna={(
        <section className={css.odpowiedz} aria-label="Odpowiedź">
          <h1 className={css.zdanie}>{problem ? 'Tego pliku nie otworzę' : 'Otwórz konstrukcję z innego programu'}</h1>
          <p>{problem ?? 'Z Robota potrzebny jest plik tekstowy .str. Robot zapisuje go obok zwykłego .rtd, gdy przy zapisie zmieni się rodzaj pliku. Z RFEM, SCIA i AxisVM potrzebny jest plik SAF, czyli .xlsx.'}</p>
          {wybierzPlik}
        </section>
      )}>
        <Pusto>Plik można też upuścić w tym miejscu.</Pusto>
      </ZPaskami>
    );
  }
  const { model, ciagi, nazwa } = plik;
  const wybrany = wymagane(ciagi[ciag], 'wybrany ciąg prętów');
  const cala = wybrany.prety.length < model.prety.length ? rama : null;
  const doWyboru = model.przypadki.filter((c) => c.obciazenia.length > 0);
  const niewiadome = doWyboru.filter((c) => dzialania[c.nr] === 'nieWiem' && c.obciazenia.some((o) => o.rodzaj !== 'ciezar')).length;
  const pilne = wynik?.uwagi.filter((u) => u.poziom !== 'informacja' && !u.tresc.includes('nie ma wybranego rodzaju')) ?? [];
  const opisBelki = wynik?.ok ? `Belka ${zJednostka(wybrany.dlugosc, 'polozenie')}, ${wynik.wartosc.belka.podpory.length} ${odmiana(wynik.wartosc.belka.podpory.length, 'podpora', 'podpory', 'podpór')}` : 'Z tego ciągu nie będzie belki';
  const przyciskBelki = <Przycisk znak={FolderOpen} wariant={cala ? 'zwykly' : 'glowny'} disabled={!wynik?.ok || niewiadome > 0} onClick={() => { if (wynik?.ok) void otworzBelke(wynik.wartosc); }}>Otwórz belkę</Przycisk>;

  return (
    <ZPaskami strona srodek="dokument" kolumna={(
      <>
        <section className={css.odpowiedz} aria-label="Odpowiedź">
          <h1 className={css.zdanie}>{cala ? opisRamy(cala) : opisBelki}</h1>
          <p>{nazwa}</p>
          <div className={css.przyciski}>
            {cala ? <Przycisk znak={FolderOpen} wariant="glowny" onClick={() => void otworzRame(cala)}>Otwórz całą konstrukcję</Przycisk> : null}
            {cala ? null : przyciskBelki}
            {wybierzPlik}
          </div>
          {cala ? <UwagiRamy rama={cala} /> : null}
        </section>
        {cala ? (
          <section className={css.pytanie} aria-label="Sama belka">
            <h2 className={css.podtytul}>Albo tylko jeden ciąg prętów</h2>
            <p>{opisBelki}</p>
            <div className={css.przyciski}>{przyciskBelki}</div>
          </section>
        ) : null}
        {doWyboru.length > 0 ? (
          <section className={css.pytanie} aria-label="Przypadki obciążenia">
            <h2 className={css.podtytul}>{niewiadome > 0 ? 'Czym są te obciążenia?' : 'Obciążenia'}</h2>
            {doWyboru.map((c) => (
              <div key={c.nr} className={css.wiersz} data-pyta={dzialania[c.nr] === 'nieWiem' || undefined}>
                <span className={css.nazwa}>{c.nazwa || `Przypadek ${c.nr}`}</span>
                <Wybor<WyborDzialania>
                  nazwa={`Rodzaj obciążenia: ${c.nazwa || c.nr}`} wartosc={dzialania[c.nr] ?? 'nieWiem'} onZmiana={(d) => useRobot.setState({ dzialania: { ...dzialania, [c.nr]: d } })}
                  opcje={dzialania[c.nr] === 'nieWiem' ? [{ wartosc: 'nieWiem', etykieta: 'Wybierz' }, ...OPCJE] : OPCJE}
                />
              </div>
            ))}
          </section>
        ) : null}
        {ciagi.length > 1 ? (
          <section className={css.pytanie} aria-label="Ciąg prętów">
            <h2 className={css.podtytul}>Które pręty są belką?</h2>
            <ul className={css.powody}>
              {ciagi.slice(0, 8).map((c, i) => (
                <li key={wymagane(c.prety[0], 'pręt ciągu').nr}>
                  <button type="button" className={css.powod} aria-pressed={i === ciag} onClick={() => useRobot.setState({ ciag: i })}>
                    <ZnakPodpor strokeWidth={KRESKA} />
                    <span><b>{`${c.prety.length === 1 ? 'Pręt' : 'Pręty'} ${c.prety.slice(0, 5).map((p) => p.nr).join(', ')}${c.prety.length > 5 ? ' i dalsze' : ''}`}</b><span>{`${zJednostka(c.dlugosc, 'polozenie')}, na wysokości ${zJednostka(c.poziom, 'polozenie')}`}</span></span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        {problem ? <p>{`Całej konstrukcji nie otworzę, tylko belkę. ${problem}`}</p> : null}
        {pilne.length > 0 || model.niezrozumiane.length > 0 ? (
          <section className={css.pytanie} aria-label="Uwagi do pliku">
            <h2 className={css.podtytul}>Czego nie ma w tej belce</h2>
            {pilne.length > 0 ? <ul className={daneCss.uwagi}>{pilne.map((u) => <TrescUwagi key={u.tresc} u={u} />)}</ul> : null}
            {model.niezrozumiane.length > 0 ? <Niezrozumiane lista={model.niezrozumiane} /> : null}
          </section>
        ) : null}
      </>
    )}>
      <Konstrukcja model={model} ciagi={ciagi} wybrany={ciag} onWybierz={(i) => useRobot.setState({ ciag: i })} />
    </ZPaskami>
  );
}
