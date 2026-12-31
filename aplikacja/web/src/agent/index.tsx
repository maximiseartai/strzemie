import { useCallback, useEffect, useState } from 'react';
import { Bot, Check, ChevronDown, Copy, KeyRound, Power, PowerOff } from 'lucide-react';
import { zStanAgenta, type StanAgenta } from '@strzemie/narzedzia/okno';
import { odczytaj } from '@strzemie/silnik/granica';
import { ZPaskami } from '../powloka/Paski.tsx';
import { useDokument } from '../stan/dokument.ts';
import { KRESKA, Przycisk, Przyciski, Pusto } from '../ui/index.tsx';
import { maPolecenie, PROGRAMY, programy, type Program } from './polecenia.ts';
import css from './agent.module.css';

const ODSWIEZ_MS = 3000;

const SKOPIOWANO_MS = 2000;

const WARUNKI = [
  'Agent to sztuczna inteligencja. Działa w programie, który masz na tym komputerze, i na Twoim koncie. Strzemię nie widzi hasła ani tokenu.',
  'Jego dostawca dostaje Twoje polecenia i dane elementów, które agent odczyta. Może przetwarzać je poza Unią i, zależnie od ustawień konta, uczyć na nich modele.',
  'Nie podawaj danych innych osób, adresu inwestycji ani treści norm.',
  'Liczy Strzemię, a nie agent. Agent może się mylić, a za projekt odpowiadasz Ty.',
  'Zapytaj prowadzącego, czy wolno użyć AI. Strzemię zapisze w projekcie i na wydruku, co zrobił agent.',
];

const O_ADRESIE = 'Token jest w tym poleceniu, więc po wymianie tokenu i po zmianie portu wklej je jeszcze raz. Na komputerze, na którym pracują też inne osoby, użyj zwykłego polecenia: ono najpierw sprawdza, czy odpowiada mu Strzemię.';

const BEZ_INSTALACJI = 'To Strzemię działa bez instalacji, więc agent łączy się z nim adresem i tylko wtedy, gdy jest otwarte. Polecenia dla innych programów pokazuje wersja zainstalowana, na Macu przeniesiona do folderu Programy.';

interface Ustawienia {
  readonly wlaczony?: boolean;
}

async function zapytaj(sciezka = '', tresc?: Ustawienia): Promise<StanAgenta | null> {
  const odp = await fetch(`/api/agent${sciezka}`, tresc && { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(tresc) }).catch(() => null);

  const stan = odp?.ok ? odczytaj(zStanAgenta, await odp.json().catch(() => null)) : null;

  return stan?.ok ? stan.dane : null;
}

const godzina = (iso: string): string => new Date(iso).toLocaleDateString('pl-PL', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });

export default function Agent() {
  const [stan, ustaw] = useState<StanAgenta | null | undefined>();
  const [id, wybierz] = useState(PROGRAMY[0]!.id);
  const wez = useCallback(async (sciezka?: string, tresc?: Ustawienia) => ustaw(await zapytaj(sciezka, tresc)), []);
  useEffect(() => {
    void wez();
    const zegar = setInterval(() => void wez(), ODSWIEZ_MS);

    return () => clearInterval(zegar);
  }, [wez]);

  const wlacz = async (wlaczony: boolean) => {
    await wez('', { wlaczony });
    const { polacz, rozlacz } = await import('./polaczenie.ts');

    if (wlaczony) await polacz();
    else rozlacz();
  };

  if (stan === undefined) return <ZPaskami strona srodek="dokument" kolumna={null}>{null}</ZPaskami>;

  if (stan === null) return <ZPaskami strona srodek="dokument" kolumna={<h1 className={css.zdanie}>Serwer nie odpowiada</h1>}><Pusto>Uruchom Strzemię jeszcze raz.</Pusto></ZPaskami>;
  const { wlaczony, polaczenie } = stan;
  const program = programy(stan).find((p) => p.id === id) ?? PROGRAMY[0]!;

  return (
    <ZPaskami strona srodek="dokument" kolumna={(
      <div className={css.kolumna}>
        <h1 className={css.zdanie}>{!wlaczony ? 'Agent jest wyłączony' : polaczenie ? `Ostatnio połączył się ${polaczenie.kto}` : 'Agent jest włączony i czeka na połączenie'}</h1>
        {wlaczony && polaczenie ? <p className={css.kiedy}>{godzina(polaczenie.kiedy)}, {polaczenie.droga === 'stdio' ? 'poleceniem' : 'adresem'}</p> : null}
        {wlaczony ? (
          <>
            <nav className={css.programy} aria-label="Program">
              {programy(stan).map((p) => <button key={p.id} type="button" aria-current={p.id === id || undefined} onClick={() => wybierz(p.id)}><Bot strokeWidth={KRESKA} aria-hidden /><span>{p.nazwa}</span></button>)}
            </nav>
            <div className={css.dol}><Przycisk znak={PowerOff} onClick={() => void wlacz(false)}>Wyłącz agenta</Przycisk></div>
          </>
        ) : null}
      </div>
    )}
    >
      <div className={css.dokument}>
        {wlaczony ? (
          <>
            <Polaczenie key={program.id} program={program} stan={stan} onWymien={() => void wez('/token', {})} />
            <Zmiany />
            <p className={css.kiedy}>Strzemię nie jest powiązane z twórcami tych programów.</p>
          </>
        ) : (
          <section aria-label="Zanim włączysz">
            <h2>Zanim włączysz</h2>
            <ul className={css.warunki}>{WARUNKI.map((w) => <li key={w}>{w}</li>)}</ul>
            <Przyciski><Przycisk znak={Power} wariant="glowny" onClick={() => void wlacz(true)}>Włącz agenta</Przycisk></Przyciski>
          </section>
        )}
      </div>
    </ZPaskami>
  );
}

interface PolaczenieProps {
  readonly program: Program;
  readonly stan: StanAgenta;
  readonly onWymien: () => void;
}

function Polaczenie({ program, stan, onWymien }: PolaczenieProps) {
  const adresem = program.adresem ? <><DoSkopiowania tekst={program.adresem(stan)} /><Przyciski><Przycisk znak={KeyRound} onClick={onWymien}>Wymień token</Przycisk></Przyciski><p className={css.kiedy}>{O_ADRESIE}</p></> : null;

  return (
    <section aria-label={program.nazwa}>
      <h2>{program.gdzie(stan)}</h2>
      {maPolecenie(stan) ? (
        <>
          <DoSkopiowania tekst={program.tresc(stan)} />
          {adresem ? <details><summary>Połącz adresem<ChevronDown size={16} aria-hidden /></summary>{adresem}</details> : null}
        </>
      ) : <>{adresem}<p className={css.kiedy}>{BEZ_INSTALACJI}</p></>}
    </section>
  );
}

function DoSkopiowania({ tekst }: { tekst: string }) {
  const [skopiowany, ustaw] = useState<string | null>(null);
  useEffect(() => {
    if (skopiowany === null) return;
    const zegar = setTimeout(() => ustaw(null), SKOPIOWANO_MS);

    return () => clearTimeout(zegar);
  }, [skopiowany]);
  const jest = skopiowany === tekst;

  return (
    <div className={css.polecenie}>
      <pre tabIndex={0}>{tekst}</pre>
      <Przycisk znak={jest ? Check : Copy} onClick={() => void navigator.clipboard.writeText(tekst).then(() => ustaw(tekst))}>{jest ? 'Skopiowano' : 'Kopiuj'}</Przycisk>
    </div>
  );
}

function Zmiany() {
  const zmiany = useDokument((d) => d.tresc.agent);
  const nazwa = useDokument((d) => d.tresc.nazwa);

  return (
    <section aria-label="Zmiany agenta">
      <h2>Zmiany agenta w „{nazwa}”</h2>
      {zmiany?.length ? <ol className={css.zmiany}>{zmiany.toReversed().map((z) => <li key={`${z.kiedy}${z.co}`}><time dateTime={z.kiedy}>{godzina(z.kiedy)}</time><span>{z.co}</span><span>{z.kto}</span></li>)}</ol> : <p className={css.kiedy}>Jeszcze żadnych.</p>}
    </section>
  );
}
