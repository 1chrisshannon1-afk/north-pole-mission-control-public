import { REPLAY_PLAYLIST_URL } from '../../content';
import type { Ending } from '../../showrunner';
import { QrCode } from '../../ui-kit';
import { finaleCss } from './finaleCss';
import { finaleHeadline, finaleNumbers, topHelpers, visibleLeaders } from './finaleModel';

/**
 * The finale on the projector: how the show ended, final Readiness, the show's numbers, the Top Chaos
 * Agents, and a QR code and link to the source. The link is drawn only when the deployment names one
 * (`sourceUrl`); with none, that part is left out and nothing stands in its place. During the
 * do-nothing ending it says so and tells the presenter how to rewind.
 */
export function Finale({
  ending,
  sourceUrl,
  onAudit,
}: {
  ending: Ending;
  sourceUrl: string | null;
  /** Opens the show's audit: every wish, disaster and AI exchange. Without it the link is left out. */
  onAudit?: () => void;
}) {
  const { headline, sub, tone } = finaleHeadline(ending);
  const { shown, more } = visibleLeaders(ending.leaderboard);
  const helpers = topHelpers(ending.leaderboard);
  return (
    <div
      className="np-finale"
      data-outcome={ending.outcome}
      data-tone={tone}
      data-ending={ending.doNothing ? 'do-nothing' : 'show'}
    >
      <style>{finaleCss()}</style>
      <header className="np-finale__head">
        <h1 className="np-finale__headline">{headline}</h1>
        <p className="np-finale__sub">{sub}</p>
      </header>
      <section className="np-finale__result" aria-label="The show’s result">
        <p className="np-finale__readiness">
          {Math.round(ending.readiness)}%<small>Christmas Readiness</small>
        </p>
        <dl className="np-finale__numbers">
          {finaleNumbers(ending).map((n) => (
            <div key={n.label} className="np-finale__number">
              <dt>{n.label}</dt>
              <dd>{n.value}</dd>
            </div>
          ))}
        </dl>
      </section>
      <div className="np-finale__side">
        {shown.length === 0 ? null : (
          <section className="np-finale__board" aria-label="Top Chaos Agent">
            <h2>TOP CHAOS AGENT</h2>
            <ol className="np-finale__chaos">
              {shown.map((entry) => (
                <li key={entry.playerId}>
                  <span>{entry.elfName}</span>
                  <span>{entry.chaos} points lost</span>
                </li>
              ))}
            </ol>
            {more > 0 ? <p className="np-finale__more">and {more} more</p> : null}
          </section>
        )}
        <section className="np-finale__board" aria-label="Top Helper">
          <h2>TOP HELPER</h2>
          {helpers.length === 0 ? (
            <p className="np-finale__calm">Nobody tapped to help.</p>
          ) : (
            <ol className="np-finale__chaos">
              {helpers.map((h) => (
                <li key={h.elfName}>
                  <span>{h.elfName}</span>
                  <span>{h.helps} taps</span>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
      <footer className="np-finale__foot">
        <p className="np-finale__hint">
          {ending.doNothing ? (
            <>
              This is what would have happened. Press <kbd>R</kbd> to rewind.
            </>
          ) : (
            <>
              Press <kbd>D</kbd> to show the do-nothing ending.
            </>
          )}
        </p>
        {sourceUrl === null ? null : (
          <figure className="np-finale__code" data-source="shown">
            <QrCode value={sourceUrl} label={`QR code to the source: ${sourceUrl}`} />
            <div className="np-finale__code-text">
              <h2>GET THE CODE</h2>
              <figcaption className="np-finale__link">{sourceUrl}</figcaption>
            </div>
          </figure>
        )}
        {onAudit === undefined ? null : (
          <p className="np-finale__audit">
            <a
              href="#audit"
              onClick={(event) => {
                event.preventDefault();
                onAudit();
              }}
            >
              How the AI decided: the full audit of this show →
            </a>
          </p>
        )}
        <p className="np-finale__audit">
          <a href={REPLAY_PLAYLIST_URL} target="_blank" rel="noreferrer">
            ▶ The AI-narrated replay of this show, posted in a few minutes:{' '}
            {REPLAY_PLAYLIST_URL.replace('https://www.', '')}
          </a>
        </p>
      </footer>
    </div>
  );
}
