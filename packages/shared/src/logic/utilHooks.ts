import { replaceEqualDeep } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

/**
 * Creates a ref whose current value is always the value as of last render.
 * Useful for preventing callbacks from changing and triggering rerenders.
 */
export const useLiveRef = <T>(value: T) => {
  const ref = useRef(value);
  ref.current = value;
  return ref;
};

/**
 * Minimizes churn for queries that return similar results repeatedly. Uses
 * react-query's `replaceEqualDeep` to ensure that we only return new objects
 * when the data belonging to those objects has changed.
 */
export function useOptimizedQueryResults<T extends { id: string }>(
  value: T[] | null | undefined
) {
  const lastValueRef = useRef(value);
  const result = useMemo(
    () => (value ? shareRows(lastValueRef.current, value) : null),
    [value]
  );
  useEffect(() => {
    lastValueRef.current = result;
  }, [result]);
  return result;
}

export function shareRows<T extends { id: string }>(
  previous: T[] | undefined | null,
  value: T[]
): T[] {
  if (!previous || previous === value) return value;
  if (!previous.length) return value.length ? value : previous;

  // Most refetches preserve row order. Only index by id when an insert,
  // removal or reorder moves a row out of its previous slot.
  let byId: Map<string, T> | undefined;
  let unchanged = value.length === previous.length;
  const rows = value.map((row, index) => {
    let old: T | undefined = previous[index];
    if (old?.id !== row.id) {
      byId ??= new Map(previous.map((item) => [item.id, item]));
      old = byId.get(row.id);
    }
    const shared = old && old !== row ? replaceEqualDeep(old, row) : row;
    if (shared !== previous[index]) unchanged = false;
    return shared;
  });
  return unchanged ? previous : rows;
}

export function useDebouncedValue<T>(value: T, delay: number) {
  const [debouncedValue, setDebouncedValue] = useState(value);

  useEffect(() => {
    if (Object.is(value, debouncedValue)) return;
    const timeout = setTimeout(() => {
      setDebouncedValue(value);
    }, delay);
    return () => clearTimeout(timeout);
  }, [value, delay, debouncedValue]);

  return debouncedValue;
}

export function useMutableRef<T>(initialValue: T): { current: T } {
  const ref = useRef(initialValue);
  ref.current = initialValue;
  return ref;
}

export function useMutableCallback<Args extends unknown[], Result>(
  callback: (...args: Args) => Result
): (...args: Args) => Result {
  const callbackRef = useMutableRef(callback);
  return useCallback((...args) => callbackRef.current(...args), [callbackRef]);
}
