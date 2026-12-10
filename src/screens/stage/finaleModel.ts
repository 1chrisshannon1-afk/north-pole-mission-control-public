import type { Ending } from '../../showrunner';

/** The finale's headline and the line under it, for the show's own ending and for the do-nothing one. */
export function finaleHeadline(ending: Ending): {
  headline: string;
  sub: string;
  tone: 'good' | 'warn' | 'bad';
} {
  const tone =
    ending.outcome === 'saved' ? 'good' : ending.outcome === 'justSaved' ? 'warn' : 'bad';
  if (ending.doNothing) {
    const headline = {
      saved: '🎅 Even with nobody helping, Christmas is saved',
      justSaved: '🎄 Even with nobody helping, Christmas is saved, just',
      cancelled: '😢 CHRISTMAS CANCELLED',
    }[ending.outcome];
    return {
      headline,
      sub: `The do-nothing timeline: ${ending.reason}`,
      tone,
    };
  }
  const headline = {
    saved: '🎅 CHRISTMAS IS SAVED',
    justSaved: '🎄 CHRISTMAS IS SAVED, JUST',
    cancelled: '😢 CHRISTMAS CANCELLED',
  }[ending.outcome];
  return { headline, sub: ending.reason, tone };
}

const number = (n: number): string => n.toLocaleString('en-US');

/** The show's numbers, in the order the finale lists them. */
export function finaleNumbers(ending: Ending): { label: string; value: string }[] {
  return [
    { label: 'gifts delivered', value: number(ending.delivered) },
    { label: 'wishes from the audience', value: number(ending.wishes) },
    { label: 'disasters survived', value: number(ending.disasters) },
    {
      label: ending.elves === 1 ? 'elf on the team' : 'elves on the team',
      value: number(ending.elves),
    },
  ];
}

/** The Top Chaos Agents: only players whose card actually cost points, most points first. */
export function chaosAgents(leaderboard: Ending['leaderboard']): Ending['leaderboard'] {
  return leaderboard.filter((e) => e.chaos > 0);
}

/** The Top Helpers, most taps first, leaving out players who never tapped. */
export function topHelpers(
  leaderboard: Ending['leaderboard'],
): { elfName: string; helps: number }[] {
  return leaderboard
    .flatMap((e) =>
      e.helps !== undefined && e.helps > 0 ? [{ elfName: e.elfName, helps: e.helps }] : [],
    )
    .sort((a, b) => b.helps - a.helps)
    .slice(0, 3);
}

/** How many Top Chaos Agents the projector lists; with more than this it says how many are not shown. */
export const LEADERS_SHOWN = 5;

/** The chaos board as the finale draws it: the top few, and how many more there were. */
export function visibleLeaders(leaderboard: Ending['leaderboard']): {
  shown: Ending['leaderboard'];
  more: number;
} {
  const agents = chaosAgents(leaderboard);
  return {
    shown: agents.slice(0, LEADERS_SHOWN),
    more: Math.max(0, agents.length - LEADERS_SHOWN),
  };
}
