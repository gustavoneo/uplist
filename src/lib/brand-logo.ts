export const BRAND_LOGO_KEY = "brand-logo";
export const LOGO_MAX_BYTES = 200 * 1024;
const TYPES = ["image/png", "image/jpeg"];

/** Error message for an invalid logo file, or null when it can be used. */
export function logoFileError(file: { type: string; size: number }): string | null {
  if (!TYPES.includes(file.type)) return "A logo precisa ser PNG ou JPG";
  if (file.size > LOGO_MAX_BYTES) return "A logo pode ter no máximo 200 KB";
  return null;
}
