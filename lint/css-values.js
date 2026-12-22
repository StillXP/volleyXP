import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import css from '@eslint/css';

// The raw-value check for components' CSS Modules (0066). Components style with
// Squilp's CSS variables only, and set text through the text styles (0044, 0045).

const catalogFile = fileURLToPath(import.meta.resolve('@squilp/tokens/tokens.json'));

function loadTokens() {
  if (!existsSync(catalogFile)) throw new Error('The CSS Modules check reads @squilp/tokens. Run pnpm install first.');
  const { tokens } = JSON.parse(readFileSync(catalogFile, 'utf8'));
  const variables = new Set(Object.values(tokens).map(({ cssVariable }) => cssVariable).filter(Boolean));
  // Media and container queries cannot read variables, so they take a token's value.
  const widths = new Set(
    Object.values(tokens)
      .filter(({ category }) => category === 'breakpoint' || category === 'size-class')
      .map(({ value }) => value),
  );
  return { variables, widths };
}

// Lengths that are sizes. Percentages, fr and viewport or container units are layout, not sizes.
const sizeUnits = new Set(['px', 'rem', 'em', 'ch', 'ex', 'cap', 'ic', 'lh', 'rlh', 'cm', 'mm', 'q', 'in', 'pt', 'pc']);
const timeUnits = new Set(['s', 'ms']);
const colorFunctions = new Set(['rgb', 'rgba', 'hsl', 'hsla', 'hwb', 'lab', 'lch', 'oklab', 'oklch', 'color', 'color-mix', 'light-dark']);
const easingFunctions = new Set(['cubic-bezier', 'steps', 'linear']);
const easingKeywords = new Set(['ease', 'ease-in', 'ease-out', 'ease-in-out', 'linear', 'step-start', 'step-end']);
const easingProperties = new Set(['transition', 'transition-timing-function', 'animation', 'animation-timing-function']);
const textProperties = new Set(['font', 'font-family', 'font-size', 'font-weight', 'line-height', 'letter-spacing']);
const scaleVariable = /^--squilp-(font-size|font-weight|line-height|letter-spacing|text-family)-/;

// CSS named colors, which are raw colors too.
const namedColors = new Set(
  `aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood
  cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod darkgray
  darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen
  darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey dodgerblue
  firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow grey honeydew
  hotpink indianred indigo ivory khaki lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan
  lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray
  lightslategrey lightsteelblue lightyellow lime limegreen linen magenta maroon mediumaquamarine mediumblue
  mediumorchid mediumpurple mediumseagreen mediumslateblue mediumspringgreen mediumturquoise mediumvioletred
  midnightblue mintcream mistyrose moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid
  palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum powderblue purple
  rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue
  slateblue slategray slategrey snow springgreen steelblue tan teal thistle tomato turquoise violet wheat white
  whitesmoke yellow yellowgreen`.split(/\s+/),
);

const messages = {
  color: 'Raw colors bypass Squilp tokens. Use a --squilp-color-* variable.',
  size: 'Raw sizes bypass Squilp tokens. Use a --squilp-space-*, --squilp-size-*, --squilp-radius-* or --squilp-border-* variable.',
  duration: 'Raw durations bypass Squilp tokens. Use a --squilp-motion-duration-* variable.',
  easing: 'Raw easing bypasses Squilp tokens. Use a --squilp-motion-easing-* variable.',
  layer: 'Plain z-index numbers bypass Squilp tokens. Use a --squilp-layer-* variable.',
  opacity: 'Plain opacity values bypass Squilp tokens. Use a semantic color instead.',
  text: "Set text with a text style: import textStyles from '@squilp/tokens/text-styles.module.css' and add textStyles['body-md'] (0071).",
  scale: "Components use the text styles, not the type scale: import textStyles from '@squilp/tokens/text-styles.module.css' and add textStyles['body-md'] (0071).",
  unknown: '{{name}} is not a Squilp variable.',
  redefine: 'Components do not set Squilp variables. Only the tokens build does.',
  query: 'Queries cannot read variables. Use the value of a Squilp breakpoint or size class token.',
};

// Every node in a value, depth first.
function* nodesIn(node) {
  if (!node || typeof node !== 'object') return;
  if (typeof node.type === 'string') yield node;
  for (const [key, child] of Object.entries(node)) {
    if (key === 'loc') continue;
    if (Array.isArray(child)) for (const item of child) yield* nodesIn(item);
    else if (child && typeof child === 'object' && typeof child.type === 'string') yield* nodesIn(child);
  }
}

// A custom property's value is not parsed, so it is checked as text.
const rawText = [
  [/#[0-9a-f]{3,8}\b/i, 'color'],
  [new RegExp(`\\b(${[...colorFunctions].join('|')})\\(`, 'i'), 'color'],
  [new RegExp(`(^|[^\\w-])(?!0[a-z])\\d*\\.?\\d+(${[...sizeUnits].join('|')})\\b`, 'i'), 'size'],
  [/(^|[^\w-])\d*\.?\d+m?s\b/i, 'duration'],
  [/\b(cubic-bezier|steps)\(/i, 'easing'],
];

const valuesRule = {
  meta: {
    type: 'problem',
    languages: ['css/css'],
    docs: { description: 'Components use Squilp CSS variables and text styles, never raw values (0066)' },
    messages,
  },
  create(context) {
    const { variables, widths } = loadTokens();
    const report = (node, messageId, data) => context.report({ node, messageId, data });

    function checkValue(value, property) {
      for (const node of nodesIn(value)) {
        if (node.type === 'Hash') report(node, 'color');
        else if (node.type === 'Identifier') {
          const name = node.name.toLowerCase();
          if (namedColors.has(name)) report(node, 'color');
          else if (easingProperties.has(property) && easingKeywords.has(name)) report(node, 'easing');
        } else if (node.type === 'Function') {
          const name = node.name.toLowerCase();
          if (colorFunctions.has(name)) report(node, 'color');
          else if (easingFunctions.has(name)) report(node, 'easing');
        } else if (node.type === 'Dimension' && Number(node.value) !== 0) {
          const unit = node.unit.toLowerCase();
          if (sizeUnits.has(unit)) report(node, 'size');
          else if (timeUnits.has(unit)) report(node, 'duration');
        } else if (node.type === 'Raw') {
          // Such as a var() fallback, which is not parsed.
          const found = rawText.find(([pattern]) => pattern.test(node.value));
          if (found) report(node, found[1]);
        } else if (node.type === 'Number') {
          if (property === 'z-index') report(node, 'layer');
          else if (property === 'opacity' && !['0', '1'].includes(node.value)) report(node, 'opacity');
        }
      }
      for (const node of nodesIn(value)) {
        if (node.type !== 'Function' || node.name.toLowerCase() !== 'var') continue;
        const [first] = node.children ?? [];
        const name = first?.name;
        if (!name?.startsWith('--squilp-')) continue;
        if (scaleVariable.test(name)) report(first, 'scale');
        else if (!variables.has(name)) report(first, 'unknown', { name });
      }
    }

    return {
      Declaration(node) {
        const property = node.property.toLowerCase();
        if (property.startsWith('--squilp-')) report(node, 'redefine');
        if (textProperties.has(property)) {
          report(node, 'text');
          return;
        }
        if (property.startsWith('--') && node.value.type === 'Raw') {
          const text = node.value.value;
          const found = rawText.find(([pattern]) => pattern.test(text));
          if (found) report(node, found[1]);
          for (const [, name] of text.matchAll(/var\(\s*(--squilp-[\w-]+)/g)) {
            if (scaleVariable.test(name)) report(node, 'scale');
            else if (!variables.has(name)) report(node, 'unknown', { name });
          }
          return;
        }
        checkValue(node.value, property);
      },
      Atrule(node) {
        if (!['media', 'container'].includes(node.name.toLowerCase())) return;
        for (const part of nodesIn(node.prelude)) {
          if (part.type === 'Dimension' && !widths.has(`${Number(part.value)}${part.unit}`)) report(part, 'query');
        }
      },
    };
  },
};

// For components' CSS Modules. Apps use Tailwind instead (0030).
export const cssModuleRules = {
  files: ['packages/*/src/**/*.module.css'],
  plugins: { css, squilp: { rules: { 'css-values': valuesRule } } },
  language: 'css/css',
  rules: { 'squilp/css-values': 'error' },
};
