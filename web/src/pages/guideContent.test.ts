import { describe, expect, it } from "vitest";
import { FIXES, GLOSSARY, GOALS, ROLES, WHATS_NEW } from "./guideContent";
import { matchServerText } from "../lib/serverText";

// Every source file, so the guide can be checked against what the app really says and where it really goes.
const sources = Object.values(import.meta.glob(["../**/*.{ts,tsx}", "!../**/*.test.*", "!../pages/guide*", "!../components/guide/**"], { query: "?raw", import: "default", eager: true })) as string[];
const routes = import.meta.glob("../main.tsx", { query: "?raw", import: "default", eager: true })["../main.tsx"] as string;
const topics = new Set(ROLES.flatMap((r) => r.topics.map((t) => t.id)));

describe("guide content", () => {
  it("goals, fixes, glossary and news point at topics that exist", () => {
    for (const x of [...GOALS, ...FIXES, ...GLOSSARY, ...WHATS_NEW]) expect(topics.has(x.topic), `no topic "${x.topic}"`).toBe(true);
  });
  it("every message a fix quotes is one the app really shows", () => {
    for (const f of FIXES.filter((x) => x.shows)) {
      const said = matchServerText(f.shows!) !== null || sources.some((src) => src.includes(f.shows!));
      expect(said, `${f.id}: the app never shows "${f.shows}"`).toBe(true);
    }
  });
  it("every Open button goes to a real route", () => {
    for (const tp of ROLES.flatMap((r) => r.topics).filter((x) => x.go)) expect(routes, `${tp.id}: no route ${tp.go!.to}`).toContain(`path: "${tp.go!.to}"`);
  });
  it("news is newest first", () => {
    const dates = WHATS_NEW.map((x) => x.date);
    expect([...dates].sort().reverse()).toEqual(dates);
  });
  it("ids and terms are unique", () => {
    expect(new Set(FIXES.map((x) => x.id)).size).toBe(FIXES.length);
    expect(new Set(GLOSSARY.map((x) => x.term)).size).toBe(GLOSSARY.length);
  });
});
