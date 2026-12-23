"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";

export type LiveStatus = "connecting" | "live" | "offline";
type JobChange = { id?: string; title?: string; stage?: string };

let channelNumber = 0;

const JOBS_ONLY = ["jobs"];

// Listens for job changes and refreshes the page's data when one arrives.
// The message is only a nudge: the page then asks the server for fresh data,
// so everything shown has been through the database's rules.
export function useLiveJobs(onChange?: (job: JobChange) => void, tables: string[] = JOBS_ONLY): LiveStatus {
  const router = useRouter();
  const [status, setStatus] = useState<LiveStatus>("connecting");
  const tableList = tables.join(",");
  const latestOnChange = useRef(onChange);
  useEffect(() => {
    latestOnChange.current = onChange;
  });

  useEffect(() => {
    const supabase = createClient();
    let channel: RealtimeChannel | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    let missedSome = false;

    // Several changes in a row cause one refresh, not one each.
    const refreshSoon = () => {
      clearTimeout(timer);
      timer = setTimeout(() => router.refresh(), 300);
    };

    async function start() {
      await supabase.realtime.setAuth(); // listen as the person who's logged in
      if (stopped) return;
      channel = supabase.channel(`jobs-${++channelNumber}`);
      for (const table of tableList.split(",")) {
        channel.on("postgres_changes", { event: "*", schema: "public", table }, (message) => {
          if (table === "jobs") latestOnChange.current?.(message.new as JobChange);
          refreshSoon();
        });
      }
      channel.subscribe((state) => {
        if (stopped) return;
        if (state === "SUBSCRIBED") {
          setStatus("live");
          if (missedSome) refreshSoon(); // catch up after a dropped connection
          missedSome = false;
        } else {
          setStatus("offline");
          missedSome = true;
        }
      });
    }
    start().catch(() => !stopped && setStatus("offline"));

    return () => {
      stopped = true;
      clearTimeout(timer);
      if (channel) supabase.removeChannel(channel);
    };
  }, [router, tableList]);

  return status;
}
