import type { AudioView } from '../../audio';

/** What the sound control says, so the room can always tell whether to expect sound. */
export function soundLabel(view: AudioView): { icon: string; text: string; note: string | null } {
  const note = view.remembered ? null : 'This choice will not be remembered after a reload.';
  switch (view.status) {
    case 'on':
      return { icon: '🔊', text: 'Sound on', note };
    case 'muted':
      return { icon: '🔇', text: 'Muted', note };
    case 'locked':
      return { icon: '🔈', text: 'Sound starts at your first click or key press', note };
    case 'unavailable':
      return { icon: '🔇', text: 'This browser cannot play sound', note };
  }
}
