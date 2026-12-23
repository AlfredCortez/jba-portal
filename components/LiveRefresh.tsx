"use client";

import { useLiveJobs } from "./useLiveJobs";

// Drop this on a page to keep its jobs up to date. It shows nothing itself.
export default function LiveRefresh() {
  useLiveJobs();
  return null;
}
