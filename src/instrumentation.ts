export async function register() {
  // The outbox worker needs Node APIs and the DB; never load it in the Edge runtime.
  if (process.env.NEXT_RUNTIME === 'nodejs' && process.env.NEXT_PHASE !== 'phase-production-build') {
    const { startBackgroundWorker } = await import('@/server/worker');
    startBackgroundWorker();
  }
}
