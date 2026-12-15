import { describe, expect, it } from "vitest";
import { asTelegramClientFetch, createTelegramClientFetch } from "./client-fetch.js";
import { withTelegramIngress, withTelegramRoute } from "./tracy-delivery-hold.js";

function client(accountId: string, calls: string[]) {
  const invoke = createTelegramClientFetch({
    accountId,
    ownerAgentId: accountId,
    fetchImpl: asTelegramClientFetch(async (url: unknown) => {
      calls.push(String(url).split("/").pop() ?? "");
      return new Response(null, { status: 200 });
    }),
  });
  return (verb: string) => invoke("https://example.invalid/bot123:fixture/" + verb);
}

describe("Telegram held requests through the actual client", () => {
  it("keeps ingress usable without allowing ordinary webhook mutation", async () => {
    const calls: string[] = [];
    const run = client("tracy", calls);
    await withTelegramIngress("deletewebhook", () => run("deleteWebhook"));
    await run("getUpdates");
    await withTelegramIngress("setwebhook", () => run("setWebhook"));
    await expect(run("deleteWebhook")).rejects.toThrow("tracy_external_release_disabled");
    await expect(run("setWebhook")).rejects.toThrow("tracy_external_release_disabled");
    expect(calls).toEqual(["deleteWebhook", "getUpdates", "setWebhook"]);
  });

  it("denies routed previews and progress but preserves the shared client's control", async () => {
    const calls: string[] = [];
    const run = client("main", calls);
    await Promise.all([
      withTelegramRoute("main", "tracy", undefined, false, async () => {
        for (const verb of ["sendMessageDraft", "sendMessage", "editMessageText", "sendDocument"]) {
          await expect(run(verb)).rejects.toThrow("tracy_external_release_disabled");
        }
      }),
      withTelegramRoute("main", "main", undefined, false, () => run("sendMessage")),
    ]);
    expect(calls).toEqual(["sendMessage"]);
  });
});
