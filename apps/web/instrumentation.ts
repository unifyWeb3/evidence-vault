export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { ensureHydrated } = await import("./lib/persistence");
  await ensureHydrated();
}
