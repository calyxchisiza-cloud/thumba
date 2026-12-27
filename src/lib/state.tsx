import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import money, { type Data, type Table, type Unknown } from '@money';
import { kwacha, picture, type Picture } from './money';

type Row = Record<string, string | number | null>;
type State = {
  data: Data;
  now: number;
  view: Picture;
  unknown: Unknown[];
  hidden: boolean;
  setHidden: (v: boolean) => void;
  /** An amount for display, covered up when the owner hides amounts. */
  k: (amount: number, exact?: boolean) => string;
  save: (table: Table, row: Row) => Promise<number>;
  remove: (table: Table, id: number | string) => Promise<void>;
  /** Reads the inbox for messages that came while the app was closed. */
  refresh: () => Promise<number>;
  reload: () => Promise<void>;
};

/** One inbox read at a time, however many screens ask. */
let reading: Promise<number> | null = null;

const Context = createContext<State | null>(null);

export function MoneyProvider({ children, fallback }: { children: ReactNode; fallback: (failed: boolean, retry: () => void) => ReactNode }) {
  const [loaded, setLoaded] = useState<{ data: Data; now: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const [unknown, setUnknown] = useState<Unknown[]>([]);
  const [hidden, setHidden] = useState(false);

  const reload = useCallback(async () => {
    try {
      let data = await money.load();
      const now = Date.now();
      // A plan the money cannot cover becomes a goal. Remember it, so reaching it can be celebrated later.
      const view = picture(data, now);
      const fresh = view.unknown === 0 ? view.plans.filter((p) => p.state === 'goal' && !p.plan.wasGoal) : [];
      if (fresh.length) {
        await Promise.all(fresh.map((p) => money.save('plans', { id: p.plan.id, wasGoal: 1 })));
        data = await money.load();
      }
      setLoaded({ data, now });
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  const refresh = useCallback(() => {
    reading ??= (async () => {
      try {
        const r = await money.readInbox();
        setUnknown(r.unknown);
        // Email waits for the network, so the SMS result shows first.
        void money.readMail().then((m) => { if (m.added || m.problem) void reload(); }, () => {});
        return r.added;
      } catch {
        return 0;
      } finally {
        reading = null;
        await reload();
      }
    })();
    return reading;
  }, [reload]);

  useEffect(() => {
    void Promise.resolve().then(reload).then(refresh);
    const change = money.addListener('onChange', () => void reload());
    const app = AppState.addEventListener('change', (s) => { if (s === 'active') void refresh(); });
    return () => { change.remove(); app.remove(); };
  }, [reload, refresh]);

  const value = useMemo<State | null>(() => loaded && {
    ...loaded,
    view: picture(loaded.data, loaded.now),
    unknown, hidden, setHidden, reload, refresh,
    k: (amount, exact) => (hidden ? 'K•••' : kwacha(amount, exact)),
    save: async (table, row) => { const id = await money.save(table, row); await reload(); return id; },
    remove: async (table, id) => { await money.remove(table, String(id)); await reload(); },
  }, [loaded, unknown, hidden, reload, refresh]);

  if (!value) return fallback(failed, reload);
  return <Context value={value}>{children}</Context>;
}

export function useMoney(): State {
  const s = use(Context);
  if (!s) throw new Error('MoneyProvider is missing');
  return s;
}
