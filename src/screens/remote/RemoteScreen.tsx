import { useState } from 'react';
import type { DisasterId, RemoteBody } from '../../contracts';
import type { RoomService } from '../../room';
import { Button, KitTheme } from '../../ui-kit';
import { disasterBody, GROUPS, usable, type Control } from './model';
import { remoteCss } from './remoteCss';
import { useRemoteRoom, type Link } from './useRemoteRoom';

export interface RemoteScreenProps {
  service: RoomService;
  /** The room the link named, or null when it named none. */
  roomId: string | null;
  /** The key the link's fragment carried, or null when it carried none. */
  remoteKey: string | null;
  /** The disasters the remote can play, by name. The composition root hands them over. */
  disasters: readonly { id: DisasterId; name: string }[];
}

const LINK_TEXT: Record<Link, string> = {
  connecting: 'Connecting to the stage…',
  waiting: 'Connected. Waiting for the stage…',
  live: 'Live with the stage',
  offline: 'No connection. Showing the last update.',
  failed: 'Cannot reach the stage.',
};

const PHASE_TEXT = {
  lobby: 'Lobby: waiting to start',
  running: 'Running',
  christmasEve: 'Christmas Eve: ready to launch',
  finale: 'Finale',
} as const;

/** The presenter's phone: every control of the show in one hand, and the phase and Readiness to read. */
export function RemoteScreen(props: RemoteScreenProps) {
  const { roomId, remoteKey } = props;
  return (
    <KitTheme>
      <style>{remoteCss()}</style>
      <main className="np-remote">
        <h1>Director</h1>
        {roomId === null || remoteKey === null ? (
          <p role="alert">
            This link has no {roomId === null ? 'room' : 'key'} in it, so it cannot run the show.
            Open the remote link from the stage (press K on the stage laptop).
          </p>
        ) : (
          <Remote {...props} roomId={roomId} remoteKey={remoteKey} />
        )}
      </main>
    </KitTheme>
  );
}

function Remote({
  service,
  roomId,
  remoteKey,
  disasters,
}: RemoteScreenProps & { roomId: string; remoteKey: string }) {
  const { link, snapshot, problem, send } = useRemoteRoom({ service, roomId, remoteKey });
  const [sent, setSent] = useState<string | null>(null);
  const [armed, setArmed] = useState<string | null>(null);
  const [disaster, setDisaster] = useState<DisasterId | null>(disasters[0]?.id ?? null);
  const phase = snapshot?.phase ?? null;

  const go = (label: string, body: RemoteBody): void => {
    setSent(null);
    void send(body).then((ok) => {
      if (ok) setSent(`Sent: ${label}`);
    });
  };
  const press = (control: Control): void => {
    if (control.confirm === true && armed !== control.id) {
      setArmed(control.id);
      return;
    }
    setArmed(null);
    go(control.label, control.body);
  };

  return (
    <>
      <p className="np-remote__status" data-link={link} role="status">
        {LINK_TEXT[link]}
      </p>
      {snapshot === null ? null : (
        <p className="np-remote__readout">
          <strong aria-label="Christmas Readiness">
            {String(Math.round(snapshot.readiness))}%
          </strong>
          <span>Readiness</span>
          <span>{PHASE_TEXT[snapshot.phase]}</span>
          <span>Dec {String(snapshot.date)}</span>
        </p>
      )}
      {problem === null ? null : (
        <p className="np-remote__problem" role="alert">
          {problem}
        </p>
      )}
      {sent === null ? null : (
        <p className="np-remote__sent" role="status">
          {sent}
        </p>
      )}
      {GROUPS.map((group) => (
        <fieldset key={group.id} className="np-remote__group">
          <legend>{group.title}</legend>
          <div className="np-remote__row">
            {group.controls.map((control) => (
              <Button
                key={control.id}
                variant={control.variant}
                size="lg"
                disabled={!usable(control, phase)}
                onClick={() => {
                  press(control);
                }}
              >
                {armed === control.id ? 'Tap again to reset' : control.label}
              </Button>
            ))}
          </div>
          {group.id === 'show' ? (
            <div className="np-remote__row">
              <label className="np-remote__field">
                Disaster
                <select
                  value={disaster ?? ''}
                  onChange={(event) => {
                    setDisaster(event.target.value as DisasterId);
                  }}
                >
                  {disasters.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.name}
                    </option>
                  ))}
                </select>
              </label>
              <Button
                variant="danger"
                size="lg"
                disabled={disaster === null || phase !== 'running'}
                onClick={() => {
                  if (disaster !== null) go('play the disaster', disasterBody(disaster));
                }}
              >
                Play the disaster
              </Button>
            </div>
          ) : null}
        </fieldset>
      ))}
    </>
  );
}
