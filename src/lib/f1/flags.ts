/**
 * Country flags, bundled locally (vendored from the MIT-licensed "flag-icons" project) so they render offline and in
 * sandboxed previews. Previously these came from an external CDN (flagcdn.com), which showed as broken images
 * anywhere that couldn't reach it.
 */
const FILES = import.meta.glob("@/assets/flags/*.svg", { eager: true, query: "?url", import: "default" }) as Record<string, string>;
const BY_CODE = new Map<string, string>();
for (const path in FILES) {
  const code = path.split("/").pop()!.replace(".svg", "");
  BY_CODE.set(code, FILES[path]);
}
/** The generic "no flag" placeholder, used for any code we don't recognise. */
export const UNKNOWN_FLAG = BY_CODE.get("xx")!;

/** Local asset URL for a two-letter (or "eu") country code; the generic placeholder for anything else recognisable as an attempted code, or null if `code` isn't flag-shaped at all. */
export function flagAssetUrl(code: string): string | null {
  const c = (code || "").toLowerCase().trim();
  if (!/^[a-z]{2,3}$/.test(c)) return null;
  return BY_CODE.get(c) ?? UNKNOWN_FLAG;
}
