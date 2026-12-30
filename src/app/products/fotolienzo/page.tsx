import { redirect } from "next/navigation";

export default function LegacyFotolienzoRedirectPage({
  searchParams,
}: {
  searchParams?: Record<string, string | string[] | undefined>;
}) {
  const qs = new URLSearchParams();
  if (searchParams) {
    for (const [key, value] of Object.entries(searchParams)) {
      if (Array.isArray(value)) {
        for (const item of value) qs.append(key, item);
      } else if (typeof value === "string") {
        qs.set(key, value);
      }
    }
  }
  const query = qs.toString();
  redirect(query ? `/productos/fotolienzo?${query}` : "/productos/fotolienzo");
}
