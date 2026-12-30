import { redirect } from "next/navigation";

export default function VistaPreviaAliasPage({
  params,
}: {
  params: { jobId: string };
}) {
  redirect(`/preview/${encodeURIComponent(params.jobId)}`);
}
