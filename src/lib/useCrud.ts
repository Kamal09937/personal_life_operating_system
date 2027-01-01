import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useToast } from '@/components/Toast';

export function useCrud<T extends { id: string }>(table: string, orderBy: string = 'created_at') {
  const toast = useToast();
  const [items, setItems] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const orderByRef = useRef(orderBy);
  orderByRef.current = orderBy;

  const sortItems = useCallback((rows: T[]): T[] => {
    const key = orderByRef.current;
    return [...rows].sort((a, b) => {
      const av = (a as Record<string, unknown>)[key];
      const bv = (b as Record<string, unknown>)[key];
      if (av == null && bv == null) return 0;
      if (av == null) return 1;
      if (bv == null) return -1;
      if (typeof av === 'string' && typeof bv === 'string') return bv.localeCompare(av);
      if (typeof av === 'number' && typeof bv === 'number') return bv - av;
      return String(bv).localeCompare(String(av));
    });
  }, []);

  const fetch = useCallback(async () => {
    setLoading(true);
    // Paginate past the Data API's 1,000-row default cap
    const PAGE = 1000;
    const all: T[] = [];
    let from = 0;
    let loadError: string | null = null;
    while (true) {
      const { data, error } = await supabase
        .from(table)
        .select('*')
        .order(orderBy, { ascending: false })
        .range(from, from + PAGE - 1);
      if (error) { loadError = error.message; break; }
      const rows = (data ?? []) as T[];
      all.push(...rows);
      if (rows.length < PAGE) break;
      from += PAGE;
    }
    if (loadError) {
      toast('error', `Failed to load ${table}: ${loadError}`);
    } else {
      setItems(sortItems(all));
    }
    setLoading(false);
  }, [table, orderBy, toast, sortItems]);

  useEffect(() => { fetch(); }, [fetch]);

  // Realtime: subscribe to INSERT / UPDATE / DELETE on this table
  useEffect(() => {
    const channel = supabase
      .channel(`crud:${table}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table }, (payload) => {
        setItems((prev) => {
          const row = payload.new as T;
          if (prev.some((x) => x.id === row.id)) return prev;
          return sortItems([...prev, row]);
        });
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table }, (payload) => {
        setItems((prev) => sortItems(prev.map((x) => (x.id === (payload.new as T).id ? (payload.new as T) : x))));
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table }, (payload) => {
        const oldId = (payload.old as { id: string }).id;
        setItems((prev) => prev.filter((x) => x.id !== oldId));
      })
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [table, sortItems]);

  const insert = useCallback(async (payload: Partial<T>): Promise<T | null> => {
    const { data, error } = await supabase.from(table).insert(payload).select().maybeSingle();
    if (error) { toast('error', error.message); return null; }
    const row = data as T;
    // Optimistic: add immediately (realtime will dedupe)
    setItems((prev) => prev.some((x) => x.id === row.id) ? prev : sortItems([...prev, row]));
    toast('success', 'Saved successfully.');
    return row;
  }, [table, toast, sortItems]);

  const update = useCallback(async (id: string, payload: Partial<T>): Promise<boolean> => {
    // Optimistic: apply edit immediately
    setItems((prev) => sortItems(prev.map((x) => (x.id === id ? { ...x, ...payload } as T : x))));
    const { data, error } = await supabase.from(table).update(payload).eq('id', id).select().maybeSingle();
    if (error) {
      toast('error', error.message);
      // Revert on failure
      await fetch();
      return false;
    }
    // Replace optimistic row with authoritative server data
    if (data) {
      setItems((prev) => sortItems(prev.map((x) => (x.id === id ? (data as T) : x))));
    }
    toast('success', 'Saved successfully.');
    return true;
  }, [table, toast, fetch, sortItems]);

  const remove = useCallback(async (id: string): Promise<boolean> => {
    // Optimistic: remove immediately
    setItems((prev) => prev.filter((item) => item.id !== id));
    const { error } = await supabase.from(table).delete().eq('id', id);
    if (error) {
      toast('error', error.message);
      await fetch();
      return false;
    }
    return true;
  }, [table, fetch]);

  return { items, loading, refetch: fetch, insert, update, remove };
}
