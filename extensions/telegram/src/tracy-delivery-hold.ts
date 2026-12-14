import { AsyncLocalStorage } from "node:async_hooks";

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

type IngressMethod = "deletewebhook" | "setwebhook";
type Route = Readonly<{ held: boolean; account: string }>;
let route: AsyncLocalStorage<Route> | undefined;
let lifecycle: AsyncLocalStorage<IngressMethod> | undefined;

/** Only the polling and webhook owners call this around one lifecycle operation. */
export function withTelegramIngress<T>(method: IngressMethod, operation: () => T): T {
  lifecycle ??= new AsyncLocalStorage<IngressMethod>();
  return lifecycle.run(method, operation);
}

export function withTelegramRoute<T>(
  accountId: string,
  agentId: string,
  sessionKey: string | undefined,
  admittedHold: boolean,
  operation: () => T,
): T {
  route ??= new AsyncLocalStorage<Route>();
  const parent = route.getStore();
  const account = accountId?.trim().toLowerCase();
  const held = Boolean(
    !account ||
    !agentId?.trim() ||
    parent?.held ||
    admittedHold ||
    (parent && parent.account !== account) ||
    holdTelegramDelivery(account, agentId, sessionKey),
  );
  return route.run(Object.freeze({ held, account }), operation);
}

export function telegramRouteHeld(accountId?: string): boolean {
  const current = route?.getStore();
  return Boolean(
    current &&
    (current.held ||
      (accountId !== undefined && current.account !== accountId.trim().toLowerCase())),
  );
}

export function telegramRequestHeld(
  held: boolean,
  accountId: string | undefined,
  method: string | null,
): boolean {
  if (!held && !telegramRouteHeld(accountId)) {
    return false;
  }
  if (method === "getme" || method === "getupdates" || method === "getwebhookinfo") {
    return false;
  }
  if (method === "deletewebhook" || method === "setwebhook") {
    return Boolean(route?.getStore()) || lifecycle?.getStore() !== method;
  }
  return true;
}
