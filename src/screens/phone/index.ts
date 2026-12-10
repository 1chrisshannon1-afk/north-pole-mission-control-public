// screens/phone: the audience's phone screens (join, wish, track, chaos card). Imports contracts,
// room, feedback and ui-kit. The workshop's content comes in as a prop: the composition root hands it over.

export {
  FLASH_MS,
  ENDED_GUARD_MS,
  ENDED_SETTLE_MS,
  HELP_TAP_GUARD_MS,
  PhoneScreen,
  ROUND_TAKEOVER_MS,
  type PhoneScreenProps,
} from './PhoneScreen';
export { CHAOS_SHOW_MS } from './model';
export type { PhoneContent } from './model';
