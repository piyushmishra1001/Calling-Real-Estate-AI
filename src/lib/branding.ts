export type Brand = { name: string | null; color: string | null; logoUrl: string | null; hidePoweredBy: boolean };

export const DEFAULT_BRAND_NAME = "LeadPilot AI";

/** Only a plain 6-digit hex colour is ever put into a style attribute. */
export function safeBrandColor(value: string | null | undefined): string | null {
  return value && /^#[0-9a-fA-F]{6}$/.test(value.trim()) ? value.trim() : null;
}

/** Logos must be https URLs. Anything else is dropped. */
export function safeLogoUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const u = new URL(value.trim());
    return u.protocol === "https:" ? u.toString() : null;
  } catch {
    return null;
  }
}

/** Text colour that stays readable on the brand colour. */
export function readableOn(hex: string): "#ffffff" | "#0b0b0c" {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.4 ? "#0b0b0c" : "#ffffff";
}
