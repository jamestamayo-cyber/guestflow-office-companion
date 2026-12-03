/**
 * The React binding for the data layer — the only provider in the app.
 *
 * Responsibilities are deliberately thin: hold the current `AppState`, expose loading/error
 * flags and a `retry`, and forward every action to `officeService`. All business logic,
 * offline queueing and Supabase access live in the service, which keeps this file readable
 * and lets the service be tested without rendering anything.
 *
 * State flow: `officeService.getInitialCache()` supplies the first render (cache-backed, so a
 * returning user sees data instantly), then `retry()` fetches the authoritative state and
 * replaces it. Every action returns the fresh state and is stored as-is, so there is exactly
 * one source of truth at any moment.
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { createStaffAccount, resetStaffAccount } from "./staff-account.functions";
import { officeService, type StaffResult, type VisitorFields } from "@/services/ovms";
import type { AuthResult } from "./rules";
import type { AppState, Role, StaffUser, Visitor } from "./types";

// The contract handed to components via context. Async because every action may hit the
// network, be queued for later, or fail loudly (validation/permission errors throw;
// connectivity errors are absorbed into the offline queue and the state still updates).
interface Store {
  hydrated: boolean;
  loading: boolean;
  error: string | null;
  retry: () => Promise<void>;
  state: AppState;
  currentUser: StaffUser | null;
  sessionExpired: boolean;
  login: (username: string, password: string) => Promise<AuthResult>;
  logout: () => Promise<void>;
  expireSession: () => Promise<void>;
  touchSession: () => Promise<void>;
  clearExpired: () => void;
  registerVisitor: (input: VisitorFields) => Promise<Visitor>;
  checkOut: (id: string) => Promise<void>;
  editVisitor: (id: string, changes: VisitorFields, reason: string) => Promise<void>;
  archiveVisitors: (ids: string[]) => Promise<void>;
  restoreVisitors: (ids: string[]) => Promise<void>;
  addStaff: (input: {
    name: string;
    username: string;
    role: Role;
    password: string;
  }) => Promise<StaffResult>;
  updateStaff: (
    id: string,
    input: { name: string; username: string; role: Role },
  ) => Promise<StaffResult>;
  setStaffStatus: (id: string, status: StaffUser["status"]) => Promise<void>;
  resetPassword: (id: string) => Promise<string>;
  logExport: (details: string) => Promise<void>;
}
const Ctx = createContext<Store | null>(null);

/**
 * Loads state, keeps it fresh and exposes it to the tree.
 *
 * Freshness strategy: fetch on mount, then every 30 seconds while online, plus immediately
 * on `online` and `storage` events (the latter keeps two tabs roughly in agreement). The
 * cache seeded by the service makes the first paint instant instead of a spinner.
 */
export function OvmsProvider({ children }: { children: ReactNode }) {
  const provisionStaff = useServerFn(createStaffAccount);
  const resetStaff = useServerFn(resetStaffAccount);
  const [initialCache] = useState(() => officeService.getInitialCache());
  const [state, setState] = useState<AppState>(initialCache.state);
  const [hydrated, setHydrated] = useState(initialCache.cached);
  const [loading, setLoading] = useState(!initialCache.cached);
  const [error, setError] = useState<string | null>(null);
  const [sessionExpired, setSessionExpired] = useState(false);
  const expiryRunning = useRef(false);
  const retry = useCallback(async () => {
    if (!initialCache.cached) setLoading(true);
    setError(null);
    try {
      setState(await officeService.load());
      setHydrated(true);
    } catch (e) {
      const message = e instanceof Error ? e.message : "Records could not be loaded. Please retry.";
      setError(message);
      setHydrated(true);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }, [initialCache.cached]);
  useEffect(() => {
    void retry();
    const refresh = () => {
      void retry();
    };
    const timer = window.setInterval(() => {
      if (navigator.onLine) void retry();
    }, 30_000);
    window.addEventListener("online", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("online", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, [retry]);
  const run = useCallback(async <T,>(action: () => Promise<{ state: AppState; result: T }>) => {
    try {
      const next = await action();
      setState(next.state);
      setError(null);
      if ("queued" in next && next.queued) toast.info("Saved on this device and queued for sync.");
      return next.result;
    } catch (e) {
      const message =
        e instanceof Error ? e.message : "This change could not be saved. Please retry.";
      toast.error(message);
      throw e;
    }
  }, []);
  const store = useMemo<Store>(
    () => ({
      hydrated,
      loading,
      error,
      retry,
      state,
      sessionExpired,
      currentUser:
        state.users.find((u) => u.id === state.session?.userId && u.status === "active") ?? null,
      login: async (username, password) => {
        const result = await run(() => officeService.login(username, password));
        if (result.ok) {
          setSessionExpired(false);
          expiryRunning.current = false;
          if (
            typeof navigator !== "undefined" &&
            navigator.onLine &&
            officeService.getPendingSyncCount() > 0
          ) {
            void officeService
              .syncOfflineQueue()
              .then(async () => setState(await officeService.load()))
              .catch((error: unknown) => {
                console.error("Queued offline changes could not be synced after sign-in.", error);
              });
          }
        }
        return result;
      },
      logout: () => run(() => officeService.logout()),
      expireSession: async () => {
        if (expiryRunning.current) return;
        expiryRunning.current = true;
        try {
          await run(() => officeService.logout(true));
          setSessionExpired(true);
        } catch {
          expiryRunning.current = false;
        }
      },
      touchSession: () => run(() => officeService.touchSession()),
      clearExpired: () => setSessionExpired(false),
      registerVisitor: (input) => run(() => officeService.registerVisitor(input)),
      checkOut: (id) => run(() => officeService.checkOut(id)),
      editVisitor: (id, changes, reason) =>
        run(() => officeService.editVisitor(id, changes, reason)),
      archiveVisitors: (ids) => run(() => officeService.archiveVisitors(ids)),
      restoreVisitors: (ids) => run(() => officeService.restoreVisitors(ids)),
      addStaff: (input) => run(() => officeService.addStaff(input, provisionStaff)),
      updateStaff: (id, input) => run(() => officeService.updateStaff(id, input)),
      setStaffStatus: (id, status) => run(() => officeService.setStaffStatus(id, status)),
      resetPassword: (id) => run(() => officeService.resetPassword(id, resetStaff)),
      logExport: (details) => run(() => officeService.logExport(details)),
    }),
    [state, hydrated, loading, error, retry, sessionExpired, run, provisionStaff, resetStaff],
  );
  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}

// The hook every component uses. Throws when used outside the provider, which turns a
// confusing "undefined is not an object" into a message that names the actual mistake.
export function useOvms() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useOvms must be used inside OvmsProvider");
  return ctx;
}

// Convenience accessor for screens that are only reachable when signed in; throws rather
// than returning null so callers do not each need a null check.
export function useCurrentUser() {
  const { currentUser } = useOvms();
  if (!currentUser) throw new Error("No signed-in user");
  return currentUser;
}
