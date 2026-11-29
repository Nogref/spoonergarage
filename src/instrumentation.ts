// Next.js calls register() once when the server starts.
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { startup } = await import('./lib/startup');
    // Don't block the server from serving requests while this runs.
    void startup().catch((e) => console.error('[spooner-garage] startup error:', e));
  }
}
