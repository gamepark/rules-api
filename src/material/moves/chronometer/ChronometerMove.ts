import { MaterialMove } from '../MaterialMove'
import { MoveKind } from '../MoveKind'
import { PauseChronometer } from './PauseChronometer'
import { ResumeChronometer } from './ResumeChronometer'
import { StartChronometer } from './StartChronometer'
import { StopChronometer } from './StopChronometer'
import { TimeUp } from './TimeUp'
import { UpdateChronometer } from './UpdateChronometer'

/**
 * Moves about the chronometers of the game (see {@link Chronometer}).
 * The rules never know the time: these moves tell the platform what to do with the time, and the platform plays {@link TimeUp} once the
 * time of a chronometer is up.
 */
export type ChronometerMove = StartChronometer | UpdateChronometer | PauseChronometer | ResumeChronometer | StopChronometer | TimeUp

/**
 * The values are stored with the moves of the games: new types must be added at the end.
 */
export enum ChronometerMoveType {
  Start = 1, Update, Pause, Resume, Stop, TimeUp
}

export type ChronometerMoveCommon = {
  kind: typeof MoveKind.ChronometerMove
  /** Identifies the chronometer when several can run at once, for example one per player */
  id?: number
}

export function isChronometerMove<P extends number, M extends number, L extends number>(move: MaterialMove<P, M, L>): move is ChronometerMove {
  return move.kind === MoveKind.ChronometerMove
}
