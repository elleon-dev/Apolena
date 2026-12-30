import { redirect } from "next/navigation";

export default function ProductSlugAliasPage({
  params,
}: {
  params: { slug: string };
}) {
  redirect(`/producto/${encodeURIComponent(params.slug)}`);
}
