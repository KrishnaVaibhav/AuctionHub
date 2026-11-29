import { t } from "./i18n";

/**
 * Text the database writes (error messages, notifications, chat lines) is
 * English. This shows it in the app's language: fixed sentences are looked
 * up as they are, and sentences with names or amounts in them are matched by
 * pattern and rebuilt from a translated template. Anything unknown stays as
 * written. serverText.test.ts checks every message in supabase/migrations is
 * covered, so a new server message can't slip through untranslated.
 */
const PATTERNS: [RegExp, string][] = [
  // Notifications
  [/^Outbid on "(?<lot>.+)"$/s, 'Outbid on "{lot}"'],
  [/^You won "(?<lot>.+)"$/s, 'You won "{lot}"'],
  [/^"(?<lot>.+)" sold to another offer$/s, '"{lot}" sold to another offer'],
  [/^"(?<lot>.+)" sold$/s, '"{lot}" sold'],
  [/^"(?<lot>.+)" closed unsold \(reserve not met\)$/s, '"{lot}" closed unsold (reserve not met)'],
  [/^"(?<lot>.+)" closed unsold$/s, '"{lot}" closed unsold'],
  [/^"(?<lot>.+)" closes soon$/s, '"{lot}" closes soon'],
  [/^"(?<lot>.+)" is live$/s, '"{lot}" is live'],
  [/^"(?<lot>.+)" was withdrawn by the host$/s, '"{lot}" was withdrawn by the host'],
  [/^(?<host>.+) started the auction\. Join the room\.$/s, "{host} started the auction. Join the room."],
  [/^Current bid (?<amount>.+)\. Bid again before it closes\.$/s, "Current bid {amount}. Bid again before it closes."],
  [/^Current bid (?<amount>.+)\. Last chance to bid\.$/s, "Current bid {amount}. Last chance to bid."],
  [/^Final price (?<amount>.+)\. Arrange payment and delivery with the host\.$/s, "Final price {amount}. Arrange payment and delivery with the host."],
  [/^Sold for (?<amount>.+)\.$/s, "Sold for {amount}."],
  [/^New message about "(?<lot>.+)"$/s, 'New message about "{lot}"'],
  [/^New offer on "(?<lot>.+)"$/s, 'New offer on "{lot}"'],
  [/^(?<name>.+) offered (?<amount>.+)\.$/s, "{name} offered {amount}."],
  [/^Offer declined on "(?<lot>.+)"$/s, 'Offer declined on "{lot}"'],
  [/^Your offer of (?<amount>.+) was declined\. You can make a new one\.$/s, "Your offer of {amount} was declined. You can make a new one."],
  [/^Right to match: "(?<lot>.+)"$/s, 'Right to match: "{lot}"'],
  [/^Match (?<amount>.+) to keep this player\. Decide quickly\.$/s, "Match {amount} to keep this player. Decide quickly."],
  [/^(?<team>.+) accepted your trade\.$/s, "{team} accepted your trade."],
  [/^(?<team>.+) rejected your trade\.$/s, "{team} rejected your trade."],
  [/^You earned the "(?<badge>.+)" badge\.$/s, 'You earned the "{badge}" badge.'],
  [/^Starting soon: (?<title>.+)$/s, "Starting soon: {title}"],
  [/^Match week (?<week>\d+) starts tomorrow$/s, "Match week {week} starts tomorrow"],
  [/^New lots for "your search"$/s, 'New lots for "your search"'],
  [/^New lots for "(?<query>.+)"$/s, 'New lots for "{query}"'],
  [/^(?<n>\d+) new matching lots\.$/s, "{n} new matching lots."],
  // Chat lines
  [/^SOLD: "(?<lot>.+)" to (?<name>.+) via Buy Now at (?<amount>.+)$/s, 'SOLD: "{lot}" to {name} via Buy Now at {amount}'],
  [/^SOLD: "(?<lot>.+)" to (?<name>.+) at (?<amount>.+) \(Dutch\)$/s, 'SOLD: "{lot}" to {name} at {amount} (Dutch)'],
  [/^SOLD: "(?<lot>.+)" to (?<name>.+) at (?<amount>.+) \(offer accepted\)$/s, 'SOLD: "{lot}" to {name} at {amount} (offer accepted)'],
  [/^SOLD: "(?<lot>.+)" to (?<name>.+) at (?<amount>.+)$/s, 'SOLD: "{lot}" to {name} at {amount}'],
  [/^(?<name>.+) leads "(?<lot>.+)" at (?<amount>.+)$/s, '{name} leads "{lot}" at {amount}'],
  [/^(?<team>.+) can use a right to match on "(?<lot>.+)" at (?<amount>.+)$/s, '{team} can use a right to match on "{lot}" at {amount}'],
  [/^(?<team>.+) matched and keeps "(?<lot>.+)"$/s, '{team} matched and keeps "{lot}"'],
  [/^(?<team>.+) bids (?<amount>.+) for (?<lot>.+)$/s, "{team} bids {amount} for {lot}"],
  [/^(?<n>\d+) unsold players are back for another round$/s, "{n} unsold players are back for another round"],
  [/^Trade done: (?<a>.+) and (?<b>.+)$/s, "Trade done: {a} and {b}"],
  // Errors with a value in them
  [/^Minimum bid is (?<amount>.+)$/s, "Minimum bid is {amount}"],
  [/^Minimum offer is (?<amount>.+)$/s, "Minimum offer is {amount}"],
  [/^Not enough purse: (?<amount>.+?) left \(must keep (?<keep>.+) for remaining squad\)$/s, "Not enough purse: {amount} left (must keep {keep} for remaining squad)"],
  [/^Not enough purse: (?<amount>.+) left$/s, "Not enough purse: {amount} left"],
  [/^Slow mode: wait (?<n>\d+) seconds between messages$/s, "Slow mode: wait {n} seconds between messages"],
  [/^Your team already has (?<n>\d+) (?<category>.+) players$/s, "Your team already has {n} {category} players"],
  [/^This auction only takes the next bid: (?<amount>.+)$/s, "This auction only takes the next bid: {amount}"],
  [/^This league only takes the next bid: (?<amount>.+)$/s, "This league only takes the next bid: {amount}"],
];

/** The template keys the patterns rebuild into (tests check each has translations). */
export const SERVER_TEMPLATES = PATTERNS.map(([, key]) => key);

/** Which template, if any, matches a server sentence (exported for tests). */
export function matchServerText(text: string): { key: string; vars: Record<string, string> } | null {
  for (const [re, key] of PATTERNS) {
    const m = re.exec(text);
    if (m) return { key, vars: { ...m.groups } };
  }
  return null;
}

/** A sentence written by the server, in the app's language. */
export function serverText(text: string): string {
  if (!text) return text;
  const exact = t(text);
  if (exact !== text) return exact;
  const hit = matchServerText(text);
  return hit ? t(hit.key, hit.vars) : text;
}
