import { MaterialMove } from '../MaterialMove'
import { MoveKind } from '../MoveKind'
import { ChronometerMoveCommon, ChronometerMoveType } from './ChronometerMove'

/**
 * Stops a chronometer before its time is up: no {@link TimeUp} move will be played for it.
 * Stopping a chronometer that does not exist is useless: it only logs a warning.
 */
export type StopChronometer = ChronometerMoveCommon & {
  type: typeof ChronometerMoveType.Stop
}

export function isStopChronometer<P extends number, M extends number, L extends number>(move: MaterialMove<P, M, L>): move is StopChronometer {
  return move.kind === MoveKind.ChronometerMove && move.type === ChronometerMoveType.Stop
}
