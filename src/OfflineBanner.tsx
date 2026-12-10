import { KitTheme, Toast, v } from './ui-kit';

/**
 * The stage and the phones are running on this machine only: no cloud room, so a phone on another
 * device cannot join. It stays on screen for as long as that is true (ground rule 7: a fallback is
 * never silent). It is a small card in the bottom-left corner, with the reason one tap away, so it does not cover the
 * stage's top bar or the phone's buttons.
 */
export function OfflineBanner({ reason }: { reason: string }) {
  return (
    <KitTheme>
      <style>{`
.np-root:has(.np-offline-banner) { min-height: 0; padding: 0; background: transparent; }
.np-offline-banner { position: fixed; bottom: 0; left: 0; z-index: 10; padding: ${v.space['s2']}; opacity: 0.92; font-size: ${v.text['sm']}; }
.np-offline-banner summary { cursor: pointer; }
/* On the stage the notice is one line in the foot under the screen's content (size.stageFoot), so it never lies over a station's name. */
body:has(.np-mc, .np-eve, .np-finale, .np-lobby) .np-offline-banner { padding: 0 ${v.space['s3']}; height: ${v.size['stageFoot']}; display: flex; align-items: center; opacity: 1; }
body:has(.np-mc, .np-eve, .np-finale, .np-lobby) .np-offline-banner .np-toast { display: flex; align-items: center; gap: ${v.space['s3']}; padding: 0 ${v.space['s3']}; border-radius: ${v.radius['sm']}; }
body:has(.np-mc, .np-eve, .np-finale, .np-lobby) .np-offline-banner .np-toast p, body:has(.np-mc, .np-eve, .np-finale, .np-lobby) .np-offline-banner details { margin: 0; display: inline; }
body:has(.np-mc, .np-eve, .np-finale, .np-lobby) .np-offline-banner .np-toast__title, body:has(.np-mc, .np-eve, .np-finale, .np-lobby) .np-offline-banner .np-toast__body { font-size: ${v.text['sm']}; white-space: nowrap; }
`}</style>
      <div className="np-offline-banner">
        <Toast tone="warn" title="Offline: this room is on this machine only">
          <details>
            <summary>Why</summary>
            {reason}
          </details>
        </Toast>
      </div>
    </KitTheme>
  );
}
