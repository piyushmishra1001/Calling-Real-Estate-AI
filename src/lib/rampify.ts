/** Record a conversion with the Rampify tracker (site pages only). Sends only the label, no personal data. */
export function trackConversion(label: string) {
  try {
    const w = window as unknown as { rampify?: { trackConversion?: (e: { label: string }) => void } };
    w.rampify?.trackConversion?.({ label });
  } catch { /* tracker blocked or not loaded */ }
}
