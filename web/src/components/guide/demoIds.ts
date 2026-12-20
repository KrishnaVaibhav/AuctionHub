/** Guide topics (by id) that open with a live demo. components/guide/demos.tsx must have one for each. */
export const DEMO_IDS = ["bid", "autobid", "snipe", "sale-types", "room-fun", "my-squad", "lots", "league-setup", "progress", "look", "create", "rules", "photos", "join-league", "league-bid", "practice", "run-room", "games", "season"] as const;
export type DemoId = (typeof DEMO_IDS)[number];
export const hasDemo = (id: string): id is DemoId => (DEMO_IDS as readonly string[]).includes(id);
/** Demos that need the full width of the topic (shown under the steps, not beside them). */
export const WIDE_DEMOS: readonly DemoId[] = ["autobid", "sale-types", "my-squad", "lots", "league-setup", "create", "rules", "photos", "run-room", "season"];
