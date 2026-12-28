import { Avatar } from '@squilp/react';
import textStyles from '@squilp/tokens/text-styles.module.css';
import { crestWords, type TeamIdentityProps as SharedTeamIdentityProps, type TeamIdentitySize } from '@volleyxp/core';
import styles from './TeamIdentity.module.css';

export type TeamIdentityProps = SharedTeamIdentityProps;

const cx = (...names: (string | false | undefined)[]) => names.filter(Boolean).join(' ');

// The name grows with the crest; the detail stays small under it.
const nameStyle: Record<TeamIdentitySize, string> = { sm: 'label-sm', md: 'label-md', lg: 'label-lg' };
const detailStyle: Record<TeamIdentitySize, string> = { sm: 'caption', md: 'body-sm', lg: 'body-sm' };

// A team's crest and name (0125). The crest is decorative, because the name
// is written beside it. With href it is one link, with onPress one button.
export function TeamIdentity({ name, crest, detail, size = 'md', href, onPress }: TeamIdentityProps) {
  const content = (
    <>
      <Avatar name={crestWords(name)} src={crest} size={size} shape="square" decorative />
      <span className={styles.words}>
        <span className={cx(styles.name, textStyles[nameStyle[size]])}>{name}</span>
        {detail && <span className={cx(styles.detail, textStyles[detailStyle[size]])}>{detail}</span>}
      </span>
    </>
  );
  const className = cx(styles.team, styles[size], (href || onPress) && styles.pressable);
  if (href) {
    return (
      <a className={className} href={href} onClick={onPress}>
        {content}
      </a>
    );
  }
  if (onPress) {
    return (
      <button type="button" className={className} onClick={onPress}>
        {content}
      </button>
    );
  }
  return <span className={className}>{content}</span>;
}
