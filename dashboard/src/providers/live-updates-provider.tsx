import { useQueryClient } from "@tanstack/react-query";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { queryKeys } from "@/lib/query-client.ts";
import { supabase } from "@/lib/supabase.ts";

/** live: changes arrive as they happen. connecting: first connection. offline: lost, retrying. */
export type LiveStatus = "connecting" | "live" | "offline";

const LiveStatusContext = createContext<LiveStatus>("connecting");

/** Several changes usually come together (clock-out also ends a break): refresh once for all of them. */
const SETTLE_MS = 400;

/**
 * Listens for clock-ins, breaks, clock-outs, corrections and approvals through Supabase Realtime and
 * refreshes every list of entries, the KPIs and the reports when one happens. The change itself is
 * only a signal: the data is reloaded through the API, which checks the role as for any request.
 */
export function LiveUpdatesProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<LiveStatus>("connecting");

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let wasOffline = false;

    const refresh = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        void queryClient.invalidateQueries({ queryKey: queryKeys.entries });
        void queryClient.invalidateQueries({ queryKey: queryKeys.reports });
      }, SETTLE_MS);
    };

    const channel = supabase
      .channel("time-entries-live")
      .on("postgres_changes", { event: "*", schema: "public", table: "time_entries" }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "breaks" }, refresh)
      .subscribe((state) => {
        if (state === "SUBSCRIBED") {
          // Changes made while the connection was down never arrive: reload once to catch up.
          if (wasOffline) refresh();
          wasOffline = false;
          setStatus("live");
        } else if (state === "CHANNEL_ERROR" || state === "TIMED_OUT" || state === "CLOSED") {
          wasOffline = true;
          setStatus("offline");
        }
      });

    return () => {
      clearTimeout(timer);
      void supabase.removeChannel(channel);
    };
  }, [queryClient]);

  return <LiveStatusContext.Provider value={status}>{children}</LiveStatusContext.Provider>;
}

export function useLiveStatus(): LiveStatus {
  return useContext(LiveStatusContext);
}
