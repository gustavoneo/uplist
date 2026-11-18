import { getCountries, getCountryCallingCode, parsePhoneNumberFromString, type CountryCode } from "libphonenumber-js/max";

/** Phone origin, not nationality: national customer numbers use Brazil's existing convention. */
export function customerCountry(phone: string | null | undefined): CountryCode | undefined {
  if (!phone?.trim()) return undefined;
  const digits = phone.replace(/\D/g, "");
  if (!digits) return undefined;
  const explicit = phone.trimStart().startsWith("+");
  if (!explicit && (digits.length === 10 || digits.length === 11)) return "BR";
  if (!explicit && digits.length < 12) return undefined;
  const parsed = parsePhoneNumberFromString(`+${digits}`, { extract: false });
  if (!parsed) return undefined;
  if (parsed.country) return parsed.country;
  // A shared DDI (e.g. +1) alone does not identify one country's flag.
  const candidates = getCountries().filter((country) => getCountryCallingCode(country) === parsed.countryCallingCode);
  return candidates.length === 1 ? candidates[0] : undefined;
}