import { NextRequest, NextResponse } from "next/server";
import { getJobById } from "@/lib/supabase";
import { getSessionUser, isAdminRole } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } },
) {
  const jobId = params.id;
  const initialJob = await getJobById(jobId);

  if (!initialJob) {
    return NextResponse.json(
      { success: false, error: "Trabajo no encontrado" },
      { status: 404 },
    );
  }

  // Mismo aislamiento por usuario que GET /api/jobs/[id] (invitados con userId === null siguen fluyendo libremente)
  if (initialJob.userId) {
    const sessionUser = await getSessionUser(req).catch(() => null);
    if (!sessionUser) {
      return NextResponse.json(
        { success: false, error: "No autenticado." },
        { status: 401 },
      );
    }
    if (sessionUser.id !== initialJob.userId && !isAdminRole(sessionUser.role)) {
      return NextResponse.json(
        { success: false, error: "Esta creación pertenece a otra cuenta." },
        { status: 403 },
      );
    }
  }

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      let isDone = false;
      let lastProgress = -1;
      let attempts = 0;
      const maxAttempts = 55; // Close cleanly before 60s serverless limit; client polling continues seamlessly

      const emitJob = (job: NonNullable<Awaited<ReturnType<typeof getJobById>>>) => {
        const {
          client_ip_hash: _omitIpHash,
          master_variants: _omitMasterVariants,
          ...publicSettings
        } = (job.settings || {}) as Record<string, unknown>;
        const safeClientJob = {
          ...job,
          hdOutputImageUrl: job.outputImageUrl,
          settings: job.settings ? publicSettings : undefined,
        };
        controller.enqueue(
          encoder.encode(
            `event: message\ndata: ${JSON.stringify(safeClientJob)}\n\n`,
          ),
        );
      };

      const interval = setInterval(async () => {
        attempts++;
        const job = await getJobById(jobId);

        if (!job) {
          controller.enqueue(
            encoder.encode(
              `event: error\ndata: ${JSON.stringify({ error: "Job no encontrado" })}\n\n`,
            ),
          );
          clearInterval(interval);
          controller.close();
          return;
        }

        // Send update if progress or status changed
        if (
          job.progress !== lastProgress ||
          job.status === "completed" ||
          job.status === "failed"
        ) {
          lastProgress = job.progress;
          emitJob(job);
        } else if (attempts % 10 === 0) {
          // Heartbeat comment to keep mobile / proxy SSE connections alive
          controller.enqueue(encoder.encode(": keepalive\n\n"));
        }

        if (
          job.status === "completed" ||
          job.status === "failed" ||
          attempts >= maxAttempts
        ) {
          isDone = true;
          clearInterval(interval);
          controller.close();
        }
      }, 1000);

      req.signal.addEventListener("abort", () => {
        clearInterval(interval);
        if (!isDone) controller.close();
      });
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
