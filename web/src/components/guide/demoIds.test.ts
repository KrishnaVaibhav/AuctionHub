import { describe, expect, it } from "vitest";
import { DEMO_IDS, WIDE_DEMOS } from "./demoIds";
import { ROLES, TUTORIALS } from "../../pages/guideContent";

describe("guide demos", () => {
  const topics = new Set(ROLES.flatMap((r) => r.topics.map((t) => t.id)));
  it("every demo belongs to a topic that exists in the guide", () => {
    for (const id of DEMO_IDS) expect(topics.has(id), `no guide topic "${id}"`).toBe(true);
  });
  it("every tutorial chapter opens a topic that exists", () => {
    for (const tut of TUTORIALS) for (const c of tut.chapters) expect(topics.has(c.topic), `${tut.id}: no topic "${c.topic}"`).toBe(true);
  });
  it("topic ids are unique", () => {
    const ids = ROLES.flatMap((r) => r.topics.map((t) => t.id));
    expect(new Set(ids).size).toBe(ids.length);
  });
  it("wide demos are demos", () => {
    for (const id of WIDE_DEMOS) expect(DEMO_IDS).toContain(id);
  });
});
