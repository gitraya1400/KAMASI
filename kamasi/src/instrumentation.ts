export async function register() {
  if (
    process.env.NEXT_RUNTIME === "nodejs" &&
    process.env.NEXT_PHASE !== "phase-production-build" &&
    !process.env.VERCEL
  ) {
    const { startPipelineWorker } = await import("@/lib/pipeline/jobs");
    await startPipelineWorker();
  }
}
