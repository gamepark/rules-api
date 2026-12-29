import { MaterialMove } from '../MaterialMove'
import { MoveKind } from '../MoveKind'
import { ChronometerMoveCommon, ChronometerMoveType } from './ChronometerMove'

/**
 * Pauses a chronometer: the time left does not change until it is resumed with {@link ResumeChronometer}.
 * The chronometer must exist. Pausing a paused chronometer is useless: it only logs a warning.
 */
export type PauseChronometer = ChronometerMoveCommon & {
  type: typeof ChronometerMoveType.Pause
}

export function isPauseChronometer<P extends number, M extends number, L extends number>(move: MaterialMove<P, M, L>): move is PauseChronometer {
  return move.kind === MoveKind.ChronometerMove && move.type === ChronometerMoveType.Pause
}
