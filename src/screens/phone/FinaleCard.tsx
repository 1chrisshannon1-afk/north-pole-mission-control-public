import { sourceLink, type PhoneFinale } from './model';

/**
 * The phone's finale card: how the show ended, the final Readiness, the top chaos agents, and the
 * same link to the source the stage shows. With no link configured the card has no link and no gap.
 */
export function FinaleCard({
  finale,
  uid,
  sourceUrl,
}: {
  finale: PhoneFinale;
  /** This phone's player, so their own line in the chaos list can be marked. */
  uid: string;
  sourceUrl: string | null | undefined;
}) {
  const link = sourceLink(sourceUrl);
  return (
    <section
      className="np-finale-card"
      data-saved={finale.saved}
      data-outcome={finale.outcome}
      aria-labelledby="np-finale-title"
    >
      <h2 id="np-finale-title">{finale.headline}</h2>
      {finale.why === '' ? null : <p className="np-finale-card__why">{finale.why}</p>}
      <p className="np-finale-card__readiness">
        <strong>{finale.percent}%</strong> Christmas Readiness
      </p>
      {finale.chaos.length === 0 ? null : (
        <>
          <h3 className="np-phone__region">Top Chaos Agent</h3>
          <ol className="np-finale-card__chaos">
            {finale.chaos.map((entry) => (
              <li key={entry.playerId} data-me={entry.playerId === uid}>
                {entry.elfName}: {entry.chaos} points lost
              </li>
            ))}
          </ol>
        </>
      )}
      {link === null ? null : (
        <p className="np-finale-card__link">
          Get the code:{' '}
          <a href={link} target="_blank" rel="noopener noreferrer">
            {link}
          </a>
        </p>
      )}
    </section>
  );
}
