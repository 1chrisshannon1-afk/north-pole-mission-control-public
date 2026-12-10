import { KitTheme } from '../../ui-kit';
import { FIXTURE_NAMES, missionControlFixtures, type FixtureName } from './fixtures';
import { MissionControl } from './MissionControl';
import { joinUrl } from './StageScreen';

/** The fixture a `?state=` query names, or null when it names none. */
export function fixtureFromQuery(search: string): FixtureName | null {
  const wanted = new URLSearchParams(search).get('state') ?? 'normal';
  return FIXTURE_NAMES.find((name) => name === wanted) ?? null;
}

/**
 * Mission Control drawn from a frozen game, for the design pass (dev only). `?state=` picks the
 * fixture: normal, bottleneck or disaster.
 */
export function MissionControlPreview() {
  const name = fixtureFromQuery(window.location.search);
  if (name === null) {
    return (
      <KitTheme>
        <main role="alert">
          <h1>No such fixture</h1>
          <p>Open one of these:</p>
          <ul>
            {FIXTURE_NAMES.map((n) => (
              <li key={n}>
                <a href={`?state=${n}`}>{n}</a>
              </li>
            ))}
          </ul>
        </main>
      </KitTheme>
    );
  }
  return (
    <KitTheme>
      <MissionControl
        scene={missionControlFixtures[name]}
        joinUrl={joinUrl(window.location.origin)}
      />
    </KitTheme>
  );
}
