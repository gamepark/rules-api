import { MaterialMove } from '../MaterialMove'
import { MoveKind } from '../MoveKind'
import { ChronometerMoveCommon, ChronometerMoveType } from './ChronometerMove'

/**
 * Resumes a chronometer paused with {@link PauseChronometer}: its time left starts to run again.
 * The chronometer must exist. Resuming a running chronometer is useless: it only logs a warning.
 */
export type ResumeChronometer = ChronometerMoveCommon & {
  type: typeof ChronometerMoveType.Resume
}

export function isResumeChronometer<P extends number, M extends number, L extends number>(move: MaterialMove<P, M, L>): move is ResumeChronometer {
  return move.kind === MoveKind.ChronometerMove && move.type === ChronometerMoveType.Resume
}
