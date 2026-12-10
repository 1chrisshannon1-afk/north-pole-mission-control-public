import qrcode from 'qrcode-generator';
import { tokens } from './tokens';

/** The module grid of the QR code for a text, true where a module is dark. */
export function qrModules(text: string): boolean[][] {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  const size = qr.getModuleCount();
  return Array.from({ length: size }, (_, row) =>
    Array.from({ length: size }, (_, col) => qr.isDark(row, col)),
  );
}

const QUIET_ZONE = 4;

/**
 * A QR code as an SVG: dark modules on a white square with the four-module quiet zone scanners need,
 * whatever the page's theme (so it reads the token values directly and needs no stylesheet). It draws the text it is given and nothing else.
 */
export function QrCode({
  value,
  label,
  size = 256,
}: {
  value: string;
  label: string;
  size?: number;
}) {
  const modules = qrModules(value);
  const span = modules.length + 2 * QUIET_ZONE;
  const path = modules
    .flatMap((cells, row) =>
      cells.flatMap((dark, col) =>
        dark ? [`M${String(col + QUIET_ZONE)} ${String(row + QUIET_ZONE)}h1v1h-1z`] : [],
      ),
    )
    .join('');
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${String(span)} ${String(span)}`}
      width={size}
      height={size}
      shapeRendering="crispEdges"
    >
      <rect width={span} height={span} fill={tokens.colour.paper} />
      <path d={path} fill={tokens.colour.code} />
    </svg>
  );
}
