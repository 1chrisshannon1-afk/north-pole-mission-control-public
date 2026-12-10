import { describe, expect, it } from 'vitest';
import { directorLink, parseDirectorLink } from './link';

describe('the remote link', () => {
  it('carries the room in the query and the key in the fragment, and reads both back', () => {
    const href = directorLink('https://show.example', 'ABCD', 'k e/y+1');
    const url = new URL(href);
    expect(url.pathname).toBe('/director');
    expect(url.search).toBe('?room=ABCD');
    expect(url.search).not.toContain('k');
    expect(parseDirectorLink(url.search, url.hash)).toEqual({ roomId: 'ABCD', key: 'k e/y+1' });
  });

  it('reads a link with no key, or no room, as null for that part', () => {
    expect(parseDirectorLink('?room=abcd', '')).toEqual({ roomId: 'ABCD', key: null });
    expect(parseDirectorLink('?room=ABCD', '#key=')).toEqual({ roomId: 'ABCD', key: null });
    expect(parseDirectorLink('', '#key=abc')).toEqual({ roomId: null, key: 'abc' });
    expect(parseDirectorLink('?key=abc', '')).toEqual({ roomId: null, key: null });
  });
});
