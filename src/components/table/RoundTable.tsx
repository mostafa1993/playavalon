'use client';

/**
 * The round table both games are played at: the players in a circle around a
 * centre that says what is going on. Each game says who sits where and what
 * each seat shows (Avalon: PlayerSeats; Usurper: UsurperTable).
 *
 * Fill colours say what is happening to a seat, border colours whose it is.
 * Scales down in proportion to fit a small screen.
 */

import { useEffect, useRef, useState, type ReactNode } from 'react';

/** The table is drawn at this width and height, then scaled to the room it has */
const BASE_SIZE = 520;
const CENTER = BASE_SIZE / 2;
/** From the centre to a seat: works up to 10 players */
const RADIUS = 210;

export type SeatVote = 'yes' | 'no';

export interface TableSeat {
  id: string;
  name: string;
  /** The viewer's own seat: gold border, "You" for a name */
  isMe: boolean;
  /** picked: being chosen right now. proposed: put forward to the table. */
  state: 'idle' | 'picked' | 'proposed';
  /** Wears the crown */
  leader?: boolean;
  /** A pick that is still being made: the seat pulses */
  pulsing?: boolean;
  /** Drawn a little larger: the viewer's own pick */
  raised?: boolean;
  /** Can't be chosen: drawn faded */
  faded?: boolean;
  clickable?: boolean;
  disconnected?: boolean;
  /** The yellow tick of a vote that is in but not shown yet */
  hasVoted?: boolean;
  /** The seat's vote. Fills the seat while the table shows the votes. */
  vote?: SeatVote;
  /** A token beside the seat */
  token?: { icon: string; title: string };
  /** Out of the game: grey, with its name struck through */
  out?: boolean;
  /** A small mark of the vote the seat cast last, kept after the votes were shown */
  lastVote?: SeatVote;
  /** A line under the name */
  note?: ReactNode;
}

interface RoundTableProps {
  seats: TableSeat[];
  /** What the centre of the table says: a TableMessage or a TableVoteResult */
  center: ReactNode;
  /** Every seat shows its vote, or a question mark when it cast none */
  showVotes?: boolean;
  onSeatClick?: (seatId: string) => void;
}

/** The centre of the table: two short lines */
export function TableMessage({ line1, line2 }: { line1: string; line2: string }) {
  return (
    <div className="flex flex-col items-center justify-center h-full text-center px-3">
      <span className="text-xl font-bold text-amber-500 leading-tight">{line1}</span>
      <span className="text-sm text-amber-400 leading-tight mt-1">{line2}</span>
    </div>
  );
}

/** The centre of the table while the votes are shown: passed or not, and the count */
export function TableVoteResult({ passed, yes, no }: { passed: boolean; yes: number; no: number }) {
  return (
    <div className="flex flex-col items-center justify-center h-full text-center px-3 animate-vote-reveal">
      <span className="text-4xl mb-1">{passed ? '✅' : '❌'}</span>
      <span className="text-2xl font-bold text-amber-400">
        {yes}-{no}
      </span>
    </div>
  );
}

function fillColor(state: TableSeat['state']): string {
  if (state === 'picked') return 'bg-sky-700';
  if (state === 'proposed') return 'bg-emerald-700';
  return 'bg-slate-700';
}

function borderColor(isMe: boolean, state: TableSeat['state']): string {
  if (isMe) return 'border-amber-400';
  if (state === 'picked') return 'border-sky-400';
  if (state === 'proposed') return 'border-emerald-400';
  return 'border-slate-400';
}

function initialColor(isMe: boolean, state: TableSeat['state']): string {
  if (state === 'picked') return 'text-sky-100';
  if (state === 'proposed') return 'text-emerald-100';
  if (isMe) return 'text-amber-200';
  return 'text-slate-200';
}

function shownVoteColor(vote: SeatVote | undefined): string {
  if (vote === 'yes') return 'bg-emerald-600 border-emerald-400';
  if (vote === 'no') return 'bg-red-600 border-red-400';
  return 'bg-slate-600 border-slate-400';
}

function nameColor(seat: TableSeat): string {
  if (seat.out) return 'text-slate-500 line-through';
  if (seat.disconnected) return 'text-red-400';
  if (seat.isMe) return 'text-amber-300 font-bold';
  return 'text-slate-100';
}

export function RoundTable({ seats, center, showVotes = false, onSeatClick }: RoundTableProps) {
  const angleStep = (2 * Math.PI) / seats.length;

  // The first seat is at the top
  const position = (index: number) => {
    const angle = angleStep * index - Math.PI / 2;
    return { x: Math.cos(angle) * RADIUS + CENTER, y: Math.sin(angle) * RADIUS + CENTER };
  };

  // The width there is, measured: CSS holds the size until then
  const containerRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState<number | null>(null);

  useEffect(() => {
    const updateWidth = () => {
      if (containerRef.current) {
        setContainerWidth(containerRef.current.offsetWidth);
      }
    };
    updateWidth();
    window.addEventListener('resize', updateWidth);
    return () => window.removeEventListener('resize', updateWidth);
  }, []);

  const scale = containerWidth ? Math.min(1, containerWidth / BASE_SIZE) : 1;

  return (
    <div ref={containerRef} className="w-full max-w-[520px] mx-auto">
      <div className="relative w-full" style={{ aspectRatio: '1 / 1', maxWidth: BASE_SIZE }}>
        <div
          className="absolute inset-0 origin-top-left"
          style={{ width: BASE_SIZE, height: BASE_SIZE, transform: `scale(${scale})` }}
        >
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-36 h-36 rounded-full bg-gradient-to-br from-amber-800 to-amber-950 border-4 border-amber-700 shadow-lg">
            {center}
          </div>

          {seats.map((seat, index) => {
            const { x, y } = position(index);
            // A seat that is out of the game cast no vote: it keeps its own look
            const showsVote = showVotes && !seat.out;

            return (
              <div
                key={seat.id}
                className="absolute -translate-x-1/2 -translate-y-1/2"
                style={{ left: x, top: y }}
              >
                <button
                  onClick={() => seat.clickable && onSeatClick?.(seat.id)}
                  disabled={!seat.clickable}
                  className={`
                    relative flex flex-col items-center transition-all duration-200
                    ${seat.clickable ? 'cursor-pointer hover:scale-110' : 'cursor-default'}
                    ${seat.raised ? 'scale-110' : ''}
                    ${seat.faded ? 'opacity-50' : ''}
                  `}
                >
                  <div
                    className={`
                      w-20 h-20 rounded-full flex items-center justify-center text-2xl font-bold
                      transition-all duration-300
                      ${showsVote ? shownVoteColor(seat.vote) : fillColor(seat.state)}
                      ${showsVote ? '' : borderColor(seat.isMe, seat.state)}
                      ${showsVote ? 'text-white' : initialColor(seat.isMe, seat.state)}
                      ${seat.leader ? 'ring-4 ring-amber-400 ring-offset-2 ring-offset-avalon-midnight' : ''}
                      ${seat.pulsing ? 'animate-pulse shadow-lg shadow-sky-400/50' : ''}
                      ${seat.out ? 'grayscale opacity-50' : ''}
                    `}
                    style={{ borderWidth: seat.isMe ? '4px' : '3px' }}
                  >
                    {showsVote ? (
                      seat.vote ? (
                        <span className="text-4xl font-bold text-white animate-vote-reveal">
                          {seat.vote === 'yes' ? '✓' : '✗'}
                        </span>
                      ) : (
                        <span className="text-4xl font-bold text-white/70 animate-vote-reveal">?</span>
                      )
                    ) : (
                      seat.name.charAt(0).toUpperCase()
                    )}
                  </div>

                  {seat.leader && (
                    <div className="absolute -top-4 left-1/2 -translate-x-1/2 text-2xl">👑</div>
                  )}

                  {seat.token && (
                    <div
                      className="absolute -right-3 top-1/2 -translate-y-1/2 text-xl"
                      title={seat.token.title}
                    >
                      {seat.token.icon}
                    </div>
                  )}

                  {seat.hasVoted && (
                    <div
                      className="absolute -left-3 top-1/2 -translate-y-1/2 w-5 h-5 bg-yellow-500 rounded-full flex items-center justify-center text-xs text-black font-bold"
                      title="Has voted"
                    >
                      ✓
                    </div>
                  )}

                  {seat.lastVote && !showsVote && !seat.hasVoted && (
                    <div
                      className={`absolute -left-3 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full flex items-center justify-center text-xs text-white font-bold ${
                        seat.lastVote === 'yes' ? 'bg-emerald-600' : 'bg-red-600'
                      }`}
                    >
                      {seat.lastVote === 'yes' ? '✓' : '✗'}
                    </div>
                  )}

                  <span className={`mt-3 text-base font-semibold whitespace-nowrap ${nameColor(seat)}`}>
                    {seat.isMe ? 'You' : seat.name}
                  </span>

                  {seat.note}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
