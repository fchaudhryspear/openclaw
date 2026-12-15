import { describe, expect, it } from "vitest";
import { decideTurnGrant } from "./operator-admission.js";

describe("External delivery at operator admission", () => {
  it("holds even an administrator when the target is Tracy", () => {
    const grant = decideTurnGrant(["operator.admin"], "  TrAcY ");
    expect(Object.isFrozen(grant)).toBe(true);
    expect(grant.owner).toBe(true);
    expect(grant.externalDelivery).toBe("held");
    expect(decideTurnGrant([], "main", grant).externalDelivery).toBe("held");
  });
  it("keeps other grants unchanged", () => {
    expect(decideTurnGrant(["operator.write"], "main")).toEqual(
      decideTurnGrant(["operator.write"]),
    );
  });
});
