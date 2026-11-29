/**
 * The home page's picture of good and evil around the sword, and the title.
 * Phones: a square picture at the top that fades out into the page under the
 * title. Wider screens: a 16:9 picture behind the whole page, darkened where
 * the title and buttons sit. Each device downloads only its own picture.
 */

import { getImageProps } from 'next/image';

const shared = { alt: '', sizes: '100vw', priority: true, quality: 80 };
const full = getImageProps({ ...shared, src: '/home/full.webp', width: 3840, height: 2161 }).props;
const square = getImageProps({
  ...shared,
  src: '/home/moon-square.webp',
  width: 1254,
  height: 1254,
}).props;

/** On phones the picture's bottom half fades out slowly into the page: eased, so there is no edge. */
const FADE =
  'linear-gradient(to bottom, #000 30%, rgba(0,0,0,0.9) 42%, rgba(0,0,0,0.72) 54%, rgba(0,0,0,0.5) 66%, rgba(0,0,0,0.3) 77%, rgba(0,0,0,0.14) 87%, rgba(0,0,0,0.04) 95%, transparent 100%)';

/** On wider screens: dark behind the middle column, lighter toward the edges. */
const SHADE =
  'radial-gradient(ellipse 38% 70% at 50% 58%, rgba(15,23,42,0.82), rgba(15,23,42,0.55) 60%, rgba(15,23,42,0.15) 100%), linear-gradient(to bottom, rgba(15,23,42,0.1), rgba(15,23,42,0.1) 70%, rgba(15,23,42,0.75))';

/** The page around it needs `isolate`, so the background stays above the body's colour. */
export function HomeHeader() {
  return (
    <header className="w-full">
      <div
        className="relative w-full aspect-square [mask-image:var(--fade)] [-webkit-mask-image:var(--fade)] sm:fixed sm:inset-0 sm:-z-10 sm:aspect-auto sm:[mask-image:none] sm:[-webkit-mask-image:none]"
        style={{ '--fade': FADE } as React.CSSProperties}
      >
        <picture>
          <source media="(min-width: 640px)" srcSet={full.srcSet} sizes={full.sizes} />
          {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text -- art direction: getImageProps fills the img */}
          <img {...square} className="absolute inset-0 h-full w-full object-cover object-top" />
        </picture>
        <div className="absolute inset-0 hidden sm:block" style={{ background: SHADE }} />
      </div>
      <div className="relative -mt-24 sm:mt-0 mb-8 space-y-3 px-4 text-center">
        <h1 className="font-display text-6xl font-bold tracking-wide text-avalon-gold [text-shadow:0_2px_16px_rgba(0,0,0,0.9)]">
          AVALON
        </h1>
        <p className="italic text-avalon-text-secondary [text-shadow:0_1px_8px_rgba(0,0,0,0.9)]">
          The Resistance: Social Deduction
        </p>
      </div>
    </header>
  );
}
