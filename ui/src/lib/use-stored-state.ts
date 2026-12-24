import { useCallback, useState } from "react";

/** State that survives a reload, for preferences such as the display menu. */
export function useStoredState<Value extends object>(key: string, initial: Value) {
  const [value, setValue] = useState<Value>(() => {
    try {
      return { ...initial, ...(JSON.parse(localStorage.getItem(key) ?? "{}") as Partial<Value>) };
    } catch {
      return initial;
    }
  });
  const update = useCallback(
    (change: Partial<Value>) =>
      setValue((previous) => {
        const next = { ...previous, ...change };
        localStorage.setItem(key, JSON.stringify(next));
        return next;
      }),
    [key],
  );
  return [value, update] as const;
}
