import { redirect } from "next/navigation";

export default function CustomizeAliasPage({
  params,
}: {
  params: { jobId: string };
}) {
  redirect(`/personalizar/${encodeURIComponent(params.jobId)}`);
}
