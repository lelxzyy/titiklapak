"use client";

import { useEffect } from "react";

export function VisitTracker({ standCode }: { standCode: string }) {
  useEffect(() => {
    fetch(`/api/stands/${encodeURIComponent(standCode)}/visit`, {
      method: "POST",
    }).catch(() => {});
  }, [standCode]);

  return null;
}
