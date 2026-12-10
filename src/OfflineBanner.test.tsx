import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { OfflineBanner } from './OfflineBanner';

describe('the offline banner', () => {
  it('says the room is on this machine only, and why, as an alert', () => {
    const html = renderToStaticMarkup(<OfflineBanner reason="No cloud project." />);
    expect(html).toContain('Offline: this room is on this machine only');
    expect(html).toContain('No cloud project.');
    expect(html).toContain('role="alert"');
  });
});
