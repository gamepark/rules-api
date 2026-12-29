import { MaterialMove } from '../MaterialMove'
import { MoveKind } from '../MoveKind'
import { ChronometerMoveCommon, ChronometerMoveType } from './ChronometerMove'

/**
 * Starts a chronometer: when the duration is over, the platform plays a {@link TimeUp} move.
 * The game state only keeps the duration: the platform records the date the time is up (see {@link Chronometer}).
 * Starting a chronometer that runs, or is paused, restarts it for the whole duration.
 */
export type StartChronometer = ChronometerMoveCommon & {
  type: typeof ChronometerMoveType.Start
  /** Number of seconds before the time is up */
  duration: number
}

export function isStartChronometer<P extends number, M extends number, L extends number>(move: MaterialMove<P, M, L>): move is StartChronometer {
  return move.kind === MoveKind.ChronometerMove && move.type === ChronometerMoveType.Start
}
