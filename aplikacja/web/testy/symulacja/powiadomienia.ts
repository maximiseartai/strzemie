interface Opcje {
  readonly onClose?: () => void;
  readonly actionProps?: { readonly children: string; readonly onClick: () => void } | undefined;
}

const naEkranie = new Map<string, Opcje>();

let nr = 0;

export const Toast = {
  createToastManager: () => ({
    add: (o: Opcje): string => {
      const id = String(++nr);
      naEkranie.set(id, o);

      return id;
    },
    close: (id: string): void => {
      const o = naEkranie.get(id);
      naEkranie.delete(id);
      o?.onClose?.();
    },
    update: (id: string, zmiany: Opcje): void => {
      const o = naEkranie.get(id);

      if (o) naEkranie.set(id, { ...o, ...zmiany });
    },
  }),
};

export function kliknij(przycisk: string): boolean {
  const pokazane = [...naEkranie.values()].findLast((o) => o.actionProps?.children === przycisk);
  pokazane?.actionProps?.onClick();

  return pokazane !== undefined;
}
