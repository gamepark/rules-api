import { MaterialMove } from '../MaterialMove'
import { MoveKind } from '../MoveKind'
import { ChronometerMoveCommon, ChronometerMoveType } from './ChronometerMove'

/**
 * Changes the time left of a chronometer: time left × multiply + add, and never less than 0 (the time is then up at once).
 * The rules do not know the time left: the platform computes it (see {@link nextChronometerDeadlines}). For instance:
 * - 10 more seconds: { add: 10 }
 * - 10 seconds less: { add: -10 }
 * - turning over an hourglass of 3 minutes: { multiply: -1, add: 180 }
 *
 * The chronometer must exist: updating a chronometer that does not is an error. A paused chronometer stays paused.
 */
export type UpdateChronometer = ChronometerMoveCommon & {
  type: typeof ChronometerMoveType.Update
  /** Factor applied to the time left. Default: 1 */
  multiply?: number
  /** Number of seconds added to the time left, after the factor. Default: 0 */
  add?: number
}

export function isUpdateChronometer<P extends number, M extends number, L extends number>(move: MaterialMove<P, M, L>): move is UpdateChronometer {
  return move.kind === MoveKind.ChronometerMove && move.type === ChronometerMoveType.Update
}
