import type { PlayerRecord } from '../../contracts';
import { QrCode } from '../../ui-kit';
import { NAMES_SHOWN } from './lobbyModel';
import { lobbyCss } from './lobbyCss';

/** Where the room stands: being opened, open under a code, or not to be had (and why). */
export type LobbyRoom =
  | { status: 'opening' }
  | { status: 'open'; roomId: string }
  | { status: 'failed'; problem: string };

/**
 * The lobby on the projector: a large code that takes a phone into the room, and the elves who have
 * joined, newest first. The show starts from the remote or the keyboard, not from this screen.
 */
export function Lobby({
  joinUrl,
  room,
  players,
  problem = null,
}: {
  /** Where the code leads: the site's join page, with the room's code once the room is open. */
  joinUrl: string;
  room: LobbyRoom;
  players: readonly PlayerRecord[];
  /** The last thing the room refused or failed to do, or null. */
  problem?: string | null;
}) {
  const newest = [...players].reverse();
  const shown = newest.slice(0, NAMES_SHOWN);
  const hidden = newest.length - shown.length;
  return (
    <div className="np-lobby">
      <style>{lobbyCss()}</style>
      <h1 className="np-lobby__title">
        <span aria-hidden="true">❄</span> NORTH POLE MISSION CONTROL
      </h1>
      <figure className="np-lobby__code" data-room={room.status}>
        {room.status === 'open' ? (
          <>
            <QrCode value={joinUrl} label={`QR code to join: ${joinUrl}`} />
            <figcaption className="np-lobby__scan">SCAN TO JOIN</figcaption>
            <span className="np-lobby__room">{room.roomId}</span>
          </>
        ) : room.status === 'opening' ? (
          <p className="np-lobby__status" role="status">
            Opening the room…
          </p>
        ) : (
          <p className="np-lobby__status" role="alert">
            ⚠ The room could not be opened, so no phone can join. {room.problem}
          </p>
        )}
      </figure>
      <section className="np-lobby__elves" aria-label="Elves who have joined">
        <p className="np-lobby__count" aria-live="polite">
          {players.length}
          <small>{players.length === 1 ? 'elf has joined' : 'elves have joined'}</small>
        </p>
        {players.length === 0 ? (
          <p className="np-lobby__waiting">Waiting for the first elf…</p>
        ) : (
          <ul className="np-lobby__names">
            {shown.map((player) => (
              <li key={player.uid} className="np-lobby__name">
                {player.elfName}
              </li>
            ))}
            {hidden > 0 ? <li className="np-lobby__more">+ {hidden} more</li> : null}
          </ul>
        )}
      </section>
      {problem === null ? null : (
        <p className="np-lobby__problem" role="alert">
          ⚠ {problem}
        </p>
      )}
      <p className="np-lobby__hint">
        Press <kbd>Space</kbd> or <kbd>Enter</kbd>, or use the remote, to start the show.
      </p>
    </div>
  );
}
