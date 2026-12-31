/** Krótkie powiadomienia z możliwością cofnięcia. Najechanie i fokus zatrzymują odliczanie. */
import { Toast } from '@base-ui/react/toast';
import { X } from 'lucide-react';
import css from './powiadomienia.module.css';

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

export function powiadom({ tytul, opis, czas = 6000, przycisk, onPrzycisk, onZamknij }: Powiadomienie): Pokazane {
  const id = menedzer.add({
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

export function Powiadomienia() {
  return (
    <Toast.Provider toastManager={menedzer} limit={3}>
      <Toast.Portal>
        <Toast.Viewport className={css.obszar} aria-label="Powiadomienia">
          <Lista />
        </Toast.Viewport>
      </Toast.Portal>
    </Toast.Provider>
  );
}

function Lista() {
  const { toasts } = Toast.useToastManager();
  return toasts.map((t) => (
    <Toast.Root key={t.id} toast={t} className={css.powiadomienie}>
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
