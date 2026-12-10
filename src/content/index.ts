// content: data only (toys and their parts lists, stations, teams, reindeer, cities, the disaster
// deck, elf names, tuning numbers). Imports contracts only.
import type { Content } from '../contracts';
import { cities } from './cities';
import { disasters } from './disasters';
import { elfNameParts } from './elf-names';
import { tuning } from './tuning';
import { reindeer, stations, teams, toys } from './workshop';

export { composeElfName } from './elf-names';
export { REPLAY_PLAYLIST_URL } from './links';

/** The whole workshop. The engine is handed this and holds nothing of its own. */
export const content: Content = {
  toys,
  stations,
  teams,
  reindeer,
  cities,
  disasters,
  elfNames: elfNameParts,
  tuning,
};
