import { PART_IDS, type GameState, type PartId } from '../contracts';

/** The parts' display names, as the stage shows them. */
const PART_LABELS: Record<PartId, string> = {
  wood: 'Wood',
  plastic: 'Plastic',
  electronics: 'Electronics',
  fabric: 'Fabric',
  paint: 'Paint',
  wrapping: 'Wrapping',
};

export function partLabel(part: PartId): string {
  return PART_LABELS[part];
}

/** Display names of the content's stations, teams, reindeer and toys, with what the model might write for each. */
function entries(state: GameState): { key: string; name: string }[] {
  const { stations, teams, reindeer, toys } = state.content;
  const named = [...stations, ...teams, ...reindeer, ...toys];
  const found: { key: string; name: string }[] = [];
  for (const { id, name } of named) {
    // A station called "Electronics" or "Wrapping" shares its word with a part: prose is left as written.
    if ((PART_IDS as readonly string[]).includes(id)) continue;
    // The name itself maps to itself, so "Teddy bear" is not turned into "Teddy Teddy bear".
    found.push({ key: name, name });
    // Only a camel-case id (paintShop) is replaced bare: lower-case ids (blocks, holly) are also plain words.
    if (id !== id.toLowerCase()) found.push({ key: id, name });
  }
  return found;
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Text with the ids of stations, teams, reindeer and toys replaced by their display names ("paintShop"
 * and "Paint Shop" both become "Paint Shop", "team holly" becomes "Team Holly"). It is the backstop
 * for anything the model writes: the brief asks for names, and this makes sure the screen shows them.
 */
export function withDisplayNames(state: GameState, text: string): string {
  const byKey = new Map<string, string>();
  for (const { key, name } of entries(state)) byKey.set(key.toLowerCase(), name);
  const keys = [...byKey.keys()].sort((a, b) => b.length - a.length);
  if (keys.length === 0) return text;
  const pattern = new RegExp(`(?<!\\w)(${keys.map(escape).join('|')})(?![\\w])`, 'gi');
  return text.replace(pattern, (match: string) => byKey.get(match.toLowerCase()) ?? match);
}
