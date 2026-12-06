/**
 * The credit the game owes the game it is based on: Secret Hitler, used under
 * CC BY-NC-SA 4.0. That license asks for the makers' names, a link back, the
 * license, and what was changed.
 *
 * Written out here and nowhere else, and on purpose not built from names.yml:
 * whatever the game and its roles are called, the credit stays as it is.
 */

export const ORIGINAL_GAME = {
  title: 'Secret Hitler',
  url: 'https://www.secrethitler.com',
  /** As the official rulebook credits them */
  creators: 'Mike Boxleiter, Tommy Maranges and Mac Schubert',
  copyright: '© Goat, Wolf, & Cabbage',
  license: 'Creative Commons BY-NC-SA 4.0',
  licenseUrl: 'https://creativecommons.org/licenses/by-nc-sa/4.0/',
};

const link = 'underline hover:text-avalon-gold';

export function Credit({ className = '' }: { className?: string }) {
  return (
    <p className={`text-xs text-avalon-text-muted ${className}`}>
      This game is based on{' '}
      <a href={ORIGINAL_GAME.url} target="_blank" rel="noopener noreferrer" className={link}>
        {ORIGINAL_GAME.title}
      </a>{' '}
      by {ORIGINAL_GAME.creators} ({ORIGINAL_GAME.copyright}). It is used, and this version&apos;s
      rules and wording are shared, under the{' '}
      <a href={ORIGINAL_GAME.licenseUrl} target="_blank" rel="noopener noreferrer" className={link}>
        {ORIGINAL_GAME.license}
      </a>{' '}
      license. It is an unofficial fan-made version, not affiliated with or endorsed by its makers.
      What is changed: it is played online, the screens and the wording of the rules are new, and
      the names used here may differ from the original.
    </p>
  );
}
