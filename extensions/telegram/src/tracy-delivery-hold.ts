// Deployment-specific temporary hold. Keep independent of the workspace plugin.
// A conflict always takes precedence over another agent's positive identity.
export function holdTelegramDelivery(...signals: unknown[]): boolean {
  let identified = false;
  for (const signal of signals) {
    if (signal == null || signal === "") {
      continue;
    }
    if (typeof signal !== "string") {
      return true;
    }
    const id = signal.trim().toLowerCase();
    if (id === "tracy" || id === "agent:tracy" || id.startsWith("agent:tracy:")) {
      return true;
    }
    if (id) {
      identified = true;
    }
  }
  return !identified;
}
