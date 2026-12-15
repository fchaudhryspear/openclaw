import { describe, expect, it } from "vitest";
import {
  holdTelegramDelivery,
  telegramRequestHeld,
  telegramRouteHeld,
  withTelegramIngress,
  withTelegramRoute,
} from "./tracy-delivery-hold.js";

describe("Telegram delivery admission", () => {
  it.each(["deletewebhook", "setwebhook"] as const)("scopes %s to ingress", async (method) => {
    expect(telegramRequestHeld(true, "tracy", method)).toBe(true);
    await withTelegramIngress(method, async () => {
      await Promise.resolve();
      expect(telegramRequestHeld(true, "tracy", method)).toBe(false);
      const other = method === "setwebhook" ? "deletewebhook" : "setwebhook";
      expect(telegramRequestHeld(true, "tracy", other)).toBe(true);
      expect(telegramRequestHeld(true, "tracy", "sendmessage")).toBe(true);
    });
    expect(telegramRequestHeld(true, "tracy", method)).toBe(true);
  });

  it("keeps polling available on a held account", () => {
    for (const method of ["getupdates", "getme", "getwebhookinfo"]) {
      expect(telegramRequestHeld(true, "tracy", method)).toBe(false);
    }
  });

  it("holds only the routed conversation across parallel tasks on one account", async () => {
    const shared = "main";
    const tasks = Array.from({ length: 40 }, (_, i) => {
      const tracy = i % 2 === 0;
      const agent = tracy ? "tracy" : "main";
      return withTelegramRoute(shared, agent, undefined, false, async () => {
        await new Promise<void>((resolve) => {
          setImmediate(resolve);
        });
        for (const method of [
          "sendmessagedraft",
          "sendmessage",
          "editmessagetext",
          "senddocument",
          "setmessagereaction",
          "sendchataction",
          "copymessage",
          "unknown",
          null,
        ]) {
          expect(telegramRequestHeld(false, shared, method)).toBe(tracy);
        }
        expect(telegramRouteHeld()).toBe(tracy);
      });
    });
    await Promise.all(tasks);
    expect(telegramRouteHeld()).toBe(false);
  });

  it("preserves an inherited hold and rejects a change of target", () => {
    withTelegramRoute("main", "main", undefined, true, () => {
      withTelegramRoute("main", "main", undefined, false, () => {
        expect(telegramRouteHeld()).toBe(true);
      });
      withTelegramIngress("setwebhook", () => {
        expect(telegramRequestHeld(false, "main", "setwebhook")).toBe(true);
      });
    });
    withTelegramRoute("main", "main", undefined, false, () => {
      expect(telegramRouteHeld("main")).toBe(false);
      expect(telegramRouteHeld("other")).toBe(true);
    });
  });

  it("holds mixed or incomplete routes without widening anonymous requests", () => {
    expect(holdTelegramDelivery()).toBe(true);
    expect(holdTelegramDelivery("main", " agent:TRACY:test ")).toBe(true);
    for (const [account, agent, session] of [
      ["main", "main", "agent:tracy:direct"],
      ["", "main", ""],
      ["main", "", ""],
    ] as const) {
      withTelegramRoute(account, agent, session, false, () => {
        expect(telegramRouteHeld()).toBe(true);
      });
    }
  });
});
