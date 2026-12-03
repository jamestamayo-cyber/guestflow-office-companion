import "@testing-library/jest-dom/vitest";

Object.defineProperty(window, "scrollTo", {
  writable: true,
  value: () => {},
});

Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => {},
  }),
});

/**
 * Test-only storage shim.
 *
 * Node 22.4+ can expose an experimental `localStorage` global that stays disabled
 * unless the runtime is started with `--localstorage-file`. Vitest's jsdom
 * environment only fills in globals that do not already exist, so on newer Node
 * versions the app's storage layer ends up talking to that disabled
 * implementation and every storage-backed test fails with
 * "localStorage is not available because --localstorage-file was not provided".
 *
 * A plain in-memory Storage keeps the suite independent of the Node version
 * running it.
 */
class MemoryStorage implements Storage {
  private readonly entries = new Map<string, string>();

  get length(): number {
    return this.entries.size;
  }

  clear(): void {
    this.entries.clear();
  }

  getItem(key: string): string | null {
    return this.entries.has(key) ? (this.entries.get(key) as string) : null;
  }

  key(index: number): string | null {
    return Array.from(this.entries.keys())[index] ?? null;
  }

  removeItem(key: string): void {
    this.entries.delete(key);
  }

  setItem(key: string, value: string): void {
    this.entries.set(key, String(value));
  }
}

const memoryStorage = new MemoryStorage();
for (const target of [globalThis, typeof window === "undefined" ? null : window]) {
  if (!target) continue;
  Object.defineProperty(target, "localStorage", {
    configurable: true,
    writable: true,
    value: memoryStorage,
  });
}
