import type { ReactNode } from 'react';

/**
 * Short phrases set as one line, "a · b · c", that wraps only between phrases, never inside one, so
 * "not on the portal yet" or "75% needed" stays whole. Each phrase carries its dot in front, and the box is
 * pulled left by one dot's width inside a clipping one: whichever phrase starts a line has its dot cut off,
 * so no line starts or ends with a dot. A phrase too long for one line wraps inside itself with a hanging indent, so its
 * later lines line up with its text, not under the clipped dot: the phrase is padded by one dot's width and the dot
 * pulled back into the padding. Not text-indent: it's inherited, and the dot (an inline-block) would shift off centre.
 * Left-aligned text only. Empty parts (false, null, '') are skipped.
 */
export function Phrases({ parts }: { parts: ReactNode[] }) {
  const shown = parts.filter((part) => part !== false && part !== null && part !== undefined && part !== '');
  return (
    <span className="block overflow-hidden">
      <span className="-ml-[.9em] flex flex-wrap">
        {shown.map((part, index) => (
          <span key={index} className="pl-[.9em]">
            <span aria-hidden="true" className="-ml-[.9em] inline-block w-[.9em] text-center">·</span>
            {part}
          </span>
        ))}
      </span>
    </span>
  );
}
