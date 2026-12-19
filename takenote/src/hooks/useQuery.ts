import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';

import type { Db } from '@/db/db';
import { useDb } from '@/db/DbProvider';

/**
 * Loads data when the screen gains focus, so a screen reflects edits made elsewhere when you
 * navigate back to it. `load` must be referentially stable (wrap it in useCallback).
 */
export function useQuery<T>(load: (db: Db) => Promise<T>) {
  const db = useDb();
  const [data, setData] = useState<T | undefined>(undefined);
  const [error, setError] = useState<Error | null>(null);
  // Overlapping reloads can finish out of order; only the latest one may update state.
  const latest = useRef(0);

  const reload = useCallback(async () => {
    const request = ++latest.current;
    try {
      const result = await load(db);
      if (request !== latest.current) return;
      setData(result);
      setError(null);
    } catch (e) {
      console.error(e);
      if (request !== latest.current) return;
      setError(e instanceof Error ? e : new Error(String(e)));
    }
  }, [db, load]);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );

  return { data, error, reload };
}
