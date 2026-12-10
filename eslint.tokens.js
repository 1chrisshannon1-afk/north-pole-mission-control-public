// One visual language, defined once (issue #12): no colour or size literal outside the tokens file.
// This config bans the ways to write one in `src`: a hex or functional colour, a length or time with
// a unit, a named colour on a colour property, and a number in an inline style. Components name a
// token (`v.colour.panel`) instead. Test files are exempt, since they check the literals' effect.

const TOKENS_FILE = 'src/ui-kit/tokens.ts';

const colour =
  '(^|[^\\w&])#[0-9a-fA-F]{3,8}($|[^\\w])|\\b(rgb|rgba|hsl|hsla|hwb|lab|lch|oklab|oklch|color-mix)\\(';
const size = '(^|[^\\w.-])-?\\d*\\.?\\d+(px|rem|em|vh|vw|vmin|vmax|ch|pt|ms|s)($|[^\\w])';
const colourProperties =
  'color|fill|stroke|stopColor|floodColor|background|backgroundColor|borderColor|outlineColor';
const notAToken = '^(?!var\\(|none$|transparent$|inherit$|currentColor$|currentcolor$)';

const useAToken = 'Use a token from src/ui-kit/tokens.ts (`v.…`) instead of a literal.';

const restrict = (selector, what) => ({
  selector,
  message: `A ${what} literal is not allowed outside the tokens file. ${useAToken}`,
});

/** @type {import('eslint').Linter.Config[]} */
export const tokenLiterals = [
  {
    files: ['src/**/*.{ts,tsx}'],
    ignores: [TOKENS_FILE, 'src/**/*.test.{ts,tsx}'],
    rules: {
      'no-restricted-syntax': [
        'error',
        restrict(`Literal[value=/${colour}/]`, 'colour'),
        restrict(`TemplateElement[value.raw=/${colour}/]`, 'colour'),
        restrict(`Literal[value=/${size}/]`, 'size'),
        restrict(`TemplateElement[value.raw=/${size}/]`, 'size'),
        restrict(
          `Property[key.name=/^(${colourProperties})$/] > Literal[value=/${notAToken}/]`,
          'colour',
        ),
        restrict(
          `JSXAttribute[name.name=/^(${colourProperties})$/] > Literal[value=/${notAToken}/]`,
          'colour',
        ),
        restrict(
          "JSXAttribute[name.name='style'] ObjectExpression > Property > Literal[value>1]",
          'size',
        ),
      ],
    },
  },
];
