// Runs once when the server starts. Stop here rather than fail mid-party.
export async function register() {
  const { readServerEnv } = await import("@/server/env");
  readServerEnv();
}
