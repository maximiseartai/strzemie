/** Krótkie powiadomienia z możliwością cofnięcia. Najechanie i fokus zatrzymują odliczanie. */
import { Toast } from '@base-ui/react/toast';
import { X } from 'lucide-react';
import { useRef } from 'react';
import { useWolneMiejsce } from './miejsce-powiadomien.ts';
import css from './powiadomienia.module.css';
import { pytanieZTerminem, type OdpowiedzCzlowieka } from './pytanie.ts';

const menedzer = Toast.createToastManager();

interface Powiadomienie {
  tytul: string;
  opis?: string;
  /** ms */
  czas?: number;
  przycisk?: string;
  onPrzycisk?: () => void;
  onZamknij?: () => void;
}

interface Pokazane {
  bezPrzycisku(): void;
}

const WLASNE_COFNIJ_MA_KAZDE_Z_PRZYCISKIEM = undefined;

const toSamoZdanie = ({ tytul, opis, przycisk, onZamknij }: Powiadomienie): string | undefined =>
  (przycisk === undefined && onZamknij === undefined ? JSON.stringify([tytul, opis]) : WLASNE_COFNIJ_MA_KAZDE_Z_PRZYCISKIEM);

export function powiadom(powiadomienie: Powiadomienie): Pokazane {
  const { tytul, opis, czas = 6000, przycisk, onPrzycisk, onZamknij } = powiadomienie;
  const powtorzone = toSamoZdanie(powiadomienie);

  if (powtorzone !== undefined) menedzer.close(powtorzone);

  const id = menedzer.add({
    ...(powtorzone !== undefined && { id: powtorzone }),
    title: tytul,
    description: opis,
    timeout: czas,
    ...(onZamknij && { onClose: onZamknij }),
    ...(przycisk ? {
      actionProps: {
        children: przycisk,
        onClick: () => {
          onPrzycisk?.();
          menedzer.close(id);
        },
      },
    } : {}),
  });

  return { bezPrzycisku: () => menedzer.update(id, { actionProps: undefined }) };
}

interface Pytanie {
  tytul: string;
  opis: string;
  przycisk: string;
  doKiedy: number;
}

export const zapytaj = ({ tytul, opis, przycisk, doKiedy }: Pytanie): Promise<OdpowiedzCzlowieka> => pytanieZTerminem(doKiedy, ({ tak, nie }) => {
  const zamknij = (): void => menedzer.close(id);

  const id = menedzer.add({ title: tytul, description: opis, timeout: 0, onClose: nie, actionProps: { children: przycisk, onClick: () => {
    tak();
    zamknij();
  } } });

  return zamknij;
});

export function Powiadomienia() {
  return (
    <Toast.Provider toastManager={menedzer} limit={3}>
      <Toast.Portal>
        <Obszar />
      </Toast.Portal>
    </Toast.Provider>
  );
}

function Obszar() {
  const { toasts } = Toast.useToastManager();
  const obszar = useRef<HTMLDivElement>(null);
  const miejsce = useWolneMiejsce(toasts, obszar);

  return <Toast.Viewport ref={obszar} className={css.obszar} style={{ ...miejsce }} aria-label="Powiadomienia"><Lista toasts={toasts} /></Toast.Viewport>;
}

function Lista({ toasts }: { toasts: ReturnType<typeof Toast.useToastManager>['toasts'] }) {
  return toasts.map((t) => (
    <Toast.Root key={t.id} toast={t} className={css.powiadomienie} data-powiadomienie="">
      <Toast.Content className={css.tresc}>
        <div className={css.teksty}>
          <Toast.Title className={css.tytul} />
          <Toast.Description className={css.opis} />
        </div>
        <Toast.Action className={css.akcja} />
        <Toast.Close className={css.zamknij} aria-label="Zamknij powiadomienie"><X size={14} aria-hidden /></Toast.Close>
      </Toast.Content>
    </Toast.Root>
  ));
}
