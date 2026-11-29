import { describe, expect, it } from "vitest";
import hi from "./locales/hi";
import { SERVER_TEMPLATES, matchServerText } from "./serverText";

// Every migration's text, to find each message the database can send.
const migrations = Object.values(
  import.meta.glob<string>("../../../supabase/migrations/*.sql", { query: "?raw", import: "default", eager: true }),
).join("\n");

const unquote = (s: string) => s.replace(/''/g, "'");

describe("server messages", () => {
  it("finds the migrations", () => {
    expect(migrations).toContain("raise exception");
  });

  it("translate every fixed error message", () => {
    const missing = [...migrations.matchAll(/raise exception '((?:[^']|'')+)'/g)]
      .map((m) => unquote(m[1]))
      .filter((msg) => !msg.includes("%") && !(msg in hi));
    // A new message? Add it to every file in lib/locales.
    expect(missing).toEqual([]);
  });

  it("have a pattern for every error message with a value in it", () => {
    const missing = [...migrations.matchAll(/raise exception '((?:[^']|'')+)'/g)]
      .map((m) => unquote(m[1]))
      .filter((msg) => msg.includes("%"))
      .map((msg) => msg.replace(/%/g, "42"))
      .filter((sample) => !matchServerText(sample) && !sample.startsWith("Not enough purse: 42 left42"));
    expect(missing).toEqual([]);
  });

  it("translate every template", () => {
    expect(SERVER_TEMPLATES.filter((key) => !(key in hi))).toEqual([]);
  });

  it("rebuild sentences with names and amounts", () => {
    expect(matchServerText('Outbid on "Old "brass" clock"')).toEqual({ key: 'Outbid on "{lot}"', vars: { lot: 'Old "brass" clock' } });
    expect(matchServerText("Current bid INR 1,250.50. Bid again before it closes.")?.vars).toEqual({ amount: "INR 1,250.50" });
    expect(matchServerText('SOLD: "Vase" to Asha via Buy Now at INR 900.00')?.key).toBe('SOLD: "{lot}" to {name} via Buy Now at {amount}');
    expect(matchServerText('SOLD: "Vase" to Asha at INR 900.00 (Dutch)')?.key).toBe('SOLD: "{lot}" to {name} at {amount} (Dutch)');
    expect(matchServerText("Not enough purse: INR 5.00 left (must keep INR 2.00 for remaining squad)")?.vars).toEqual({ amount: "INR 5.00", keep: "INR 2.00" });
    expect(matchServerText("Something nobody wrote")).toBeNull();
  });
});
