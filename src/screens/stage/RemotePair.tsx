import { QrCode, v } from '../../ui-kit';

const { colour, space, radius, line, text, weight, leading, size } = v;

const css = `
.np-pair { position: fixed; inset: auto ${space.s5} ${space.s5} auto; z-index: 20; display: grid; gap: ${space.s3};
  justify-items: center; max-width: ${size.toast}; padding: ${space.s4}; background: ${colour.panel};
  border: ${line.thick} solid ${colour.warn}; border-radius: ${radius.md}; color: ${colour.text}; }
.np-pair h2 { margin: 0; font-size: ${text.lg}; line-height: ${leading.tight}; }
.np-pair p { margin: 0; font-size: ${text.sm}; color: ${colour.muted}; text-align: center; }
.np-pair strong { color: ${colour.warn}; font-weight: ${weight.bold}; }
.np-pair code { overflow-wrap: anywhere; font-size: ${text.sm}; }
`;

/**
 * The presenter's remote link as a code, shown when the presenter asks (the K key). The link carries
 * the key that runs the show, so anyone who scans it can run the show: it is never on by itself.
 */
export function RemotePair({ link }: { link: string | null }) {
  return (
    <aside className="np-pair" aria-label="Remote link">
      <style>{css}</style>
      <h2>Presenter’s remote</h2>
      {link === null ? (
        <p role="status">The room is not open yet, so there is no link.</p>
      ) : (
        <>
          <QrCode value={link} label="QR code that opens the presenter’s remote" />
          <p>
            <strong>Whoever scans this can run the show.</strong> Scan it with the presenter’s
            phone, then press K to hide it.
          </p>
          <code>{link}</code>
        </>
      )}
    </aside>
  );
}
