const KAWALEK_BAJTOW = 64 * 1024;

export interface Wysylanie {
  sledzona(odpowiedz: Response): Response;
  wszystkoWyszlo(): Promise<void>;
}

export function kawalkami(tresc: Uint8Array): ReadableStream<Uint8Array> {
  let od = 0;

  return new ReadableStream({
    pull: (ster) => {
      if (od < tresc.length) ster.enqueue(tresc.slice(od, (od += KAWALEK_BAJTOW)));

      if (od >= tresc.length) ster.close();
    },
  }, { highWaterMark: 0 });
}

export function noweWysylanie(): Wysylanie {
  const wToku = new Set<Promise<void>>();

  const zKoncem = (tresc: ReadableStream<Uint8Array>): ReadableStream<Uint8Array> => {
    const wyszlo = Promise.withResolvers<void>();
    const czytnik = tresc.getReader();
    wToku.add(wyszlo.promise);
    void wyszlo.promise.then(() => wToku.delete(wyszlo.promise));

    return new ReadableStream({
      pull: async (ster) => {
        try {
          const { done, value } = await czytnik.read();

          if (!done) return ster.enqueue(value);
          ster.close();
        } catch (powod) {
          ster.error(powod);
        }

        wyszlo.resolve();
      },
      cancel: async (powod) => {
        wyszlo.resolve();
        await czytnik.cancel(powod);
      },
    }, { highWaterMark: 0 });
  };

  return {
    sledzona: (o) => (o.body === null ? o : new Response(zKoncem(o.body), { status: o.status, statusText: o.statusText, headers: o.headers })),
    wszystkoWyszlo: async () => { while (wToku.size > 0) await Promise.all(wToku); },
  };
}
