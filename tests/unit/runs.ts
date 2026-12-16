// Property-test run counts. Full counts by default; mutation testing lowers them with FC_RUNS so that
// each of the thousand-odd mutants finishes in seconds. The full counts still run in CI on every push.
export function runs(n: number): number {
  const cap = Number(process.env['FC_RUNS']);
  return Number.isFinite(cap) && cap > 0 ? Math.min(n, cap) : n;
}
