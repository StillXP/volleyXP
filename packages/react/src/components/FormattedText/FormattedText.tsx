import { Heading, Link, Text } from '@squilp/react';
import textStyles from '@squilp/tokens/text-styles.module.css';
import { formattedTextLevel, type FormattedTextProps as SharedFormattedTextProps } from '@volleyxp/core';
import Markdown, { type Components } from 'react-markdown';
import styles from './FormattedText.module.css';

export type FormattedTextProps = SharedFormattedTextProps;

// What Markdown may draw (0150). Anything else, such as a table, shows as its
// text; raw HTML is never drawn.
const allowed = ['p', 'strong', 'em', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'li', 'a', 'blockquote', 'br', 'img'];

interface Node {
  type: string;
  value?: string;
  children?: Node[];
}

// A link's words, as Squilp's Link takes text: bold or italics inside a link drop.
const words = (node?: Node): string => (node?.type === 'text' ? (node.value ?? '') : (node?.children ?? []).map(words).join(''));

// A tournament's description and other text people format with Markdown
// (0150), in Squilp's text styles: headings start one level under the
// section's heading and are small, so they never outsize it, links to other sites open in a new tab and say so, and
// images show as their description until images have a decision of their own.
export function FormattedText({ children, headingLevel = 3 }: FormattedTextProps) {
  const heading = (depth: number): Components['h1'] =>
    function FormattedHeading({ children: content }) {
      return <Heading level={formattedTextLevel(depth, headingLevel)} size="xs">{content}</Heading>;
    };
  const components: Components = {
    p: ({ children: content }) => <Text>{content}</Text>,
    h1: heading(1),
    h2: heading(2),
    h3: heading(3),
    h4: heading(4),
    h5: heading(5),
    h6: heading(6),
    ul: ({ children: content }) => <ul className={styles.list}>{content}</ul>,
    ol: ({ children: content }) => <ol className={styles.list}>{content}</ol>,
    li: ({ children: content }) => <li className={textStyles['body-md']}>{content}</li>,
    blockquote: ({ children: content }) => <blockquote className={styles.quote}>{content}</blockquote>,
    a: ({ href = '', node }) => (
      <Link href={href} external={/^https?:/i.test(href)}>
        {words(node as Node) || href}
      </Link>
    ),
    img: ({ alt }) => (alt ? <span>{alt}</span> : null),
  };
  return (
    <div className={styles.text}>
      <Markdown allowedElements={allowed} unwrapDisallowed skipHtml components={components}>
        {children}
      </Markdown>
    </div>
  );
}
