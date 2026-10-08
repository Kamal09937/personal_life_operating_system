import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useToast } from '@/components/Toast';

export function useCrud<T extends { id: string }>(table: string, orderBy: string = 'created_at') {
  const toast = useToast();
  const [items, setItems] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);

  const fetch = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase.from(table).select('*').order(orderBy, { ascending: false });
    if (error) {
      toast('error', `Failed to load ${table}: ${error.message}`);
    } else {
      setItems((data ?? []) as T[]);
    }
    setLoading(false);
  }, [table, orderBy, toast]);

  useEffect(() => { fetch(); }, [fetch]);

  const insert = useCallback(async (payload: Partial<T>): Promise<T | null> => {
    const { data, error } = await supabase.from(table).insert(payload).select().maybeSingle();
    if (error) { toast('error', error.message); return null; }
    toast('success', 'Created successfully.');
    await fetch();
    return data as T | null;
  }, [table, toast, fetch]);

  const update = useCallback(async (id: string, payload: Partial<T>): Promise<boolean> => {
    const { error } = await supabase.from(table).update(payload).eq('id', id);
    if (error) { toast('error', error.message); return false; }
    toast('success', 'Updated successfully.');
    await fetch();
    return true;
  }, [table, toast, fetch]);

  const remove = useCallback(async (id: string): Promise<boolean> => {
    setItems((prev) => prev.filter((item) => item.id !== id));
    const { error } = await supabase.from(table).delete().eq('id', id);
    if (error) { await fetch(); return false; }
    return true;
  }, [table, fetch]);

  return { items, loading, refetch: fetch, insert, update, remove };
}
