import { customerCountry } from "@/lib/customer-country";

const countryNames = new Intl.DisplayNames(["pt-BR"], { type: "region" });

export function CustomerCountryFlag({ phone }: { phone?: string | null | undefined }) {
  const country = customerCountry(phone);
  if (!country) return null;
  const name = countryNames.of(country) ?? country;
  return <span role="img" aria-label={`País do telefone: ${name}`} title={name} className={`fi fi-${country.toLowerCase()} shrink-0 rounded-sm text-sm ring-1 ring-border`} />;
}