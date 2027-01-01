"use client";

import { useEffect, useState, type ReactNode } from "react";
import { offerLive } from "@/lib/offer";

/** Shows its children only until the offer ends. The page is static, so the browser checks the date again. */
export function OfferGate({ children }: { children: ReactNode }) {
  const [live, setLive] = useState(true);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- the visitor's clock is only known in the browser
  useEffect(() => { if (!offerLive()) setLive(false); }, []);
  return live ? <>{children}</> : null;
}
