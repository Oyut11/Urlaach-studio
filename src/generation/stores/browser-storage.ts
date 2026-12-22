import { type PersistStorage, type StorageValue } from "zustand/middleware";

/** Per-call localStorage so persist still works after SSR, where the store
    module evaluates before a Storage exists. Optionally migrates data once
    from a legacy storage key when the current key is absent. */
export function browserStorage<T>(legacyKey?: string): PersistStorage<T> {
  return {
    getItem: (name) => {
      const current = read(name);
      if (current !== null) return parseStored<T>(current);
      if (!legacyKey || legacyKey === name) return null;
      const legacy = read(legacyKey);
      if (legacy === null) return null;
      const parsed = parseStored<T>(legacy);
      if (parsed === null) return null;
      if (write(name, legacy)) {
        write(legacyKey, null);
      }
      return parsed;
    },
    setItem: (name, value) => {
      write(name, JSON.stringify(value));
    },
    removeItem: (name) => {
      write(name, null);
      if (legacyKey && legacyKey !== name) {
        write(legacyKey, null);
      }
    },
  };
}

function parseStored<T>(raw: string): StorageValue<T> | null {
  try {
    return JSON.parse(raw) as StorageValue<T>;
  } catch {
    return null;
  }
}

function read(name: string): string | null {
  try {
    if (typeof localStorage === "undefined") return null;
    return localStorage.getItem(name);
  } catch {
    return null;
  }
}

function write(name: string, value: string | null): boolean {
  try {
    if (typeof localStorage === "undefined") return false;
    if (value === null) localStorage.removeItem(name);
    else localStorage.setItem(name, value);
    return true;
  } catch {
    /* quota, private mode, or a denied store */
    return false;
  }
}
