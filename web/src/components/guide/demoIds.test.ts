import { describe, expect, it } from "vitest";
import { DEMO_IDS, WIDE_DEMOS } from "./demoIds";
import { ROLES } from "../../pages/Guide";

describe("guide demos", () => {
  const topics = new Set(ROLES.flatMap((r) => r.topics.map((t) => t.id)));
  it("every demo belongs to a topic that exists in the guide", () => {
    for (const id of DEMO_IDS) expect(topics.has(id), `no guide topic "${id}"`).toBe(true);
  });
  it("wide demos are demos", () => {
    for (const id of WIDE_DEMOS) expect(DEMO_IDS).toContain(id);
  });
});
