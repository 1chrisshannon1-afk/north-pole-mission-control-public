// contracts: the shared shapes that cross a module boundary (GameState, Action, GameEvent, Command,
// PublicSnapshot, Plan, Content), defined once. Imports nothing from this repository.

/**
 * The browser routes. The front end mounts a screen on each, and the service will serve the site on
 * each, so the list is defined here once rather than in both.
 */
export const APP_ROUTES = ['/stage', '/join', '/director'] as const;

export type AppRoute = (typeof APP_ROUTES)[number];

export * from './ids';
export * from './content';
export * from './actions';
export * from './events';
export * from './round';
export * from './state';
export * from './command';
export * from './player-name';
export * from './snapshot';
export * from './alert';
export * from './plan';
export * from './explain';
export * from './forecast';
export * from './json-schema';
export * from './config';
export * from './link';
export * from './flight';
