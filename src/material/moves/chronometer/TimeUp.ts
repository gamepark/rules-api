import { MaterialMove } from '../MaterialMove'
import { MoveKind } from '../MoveKind'
import { ChronometerMoveCommon, ChronometerMoveType } from './ChronometerMove'

/**
 * The time of a chronometer is over (see {@link StartChronometer}).
 * No player can play this move: the platform plays it, with no player, once the time is up.
 * It is never a legal move, and the current rules step handles it with {@link MaterialRulesPart.onTimeUp}.
 */
export type TimeUp = ChronometerMoveCommon & {
  type: typeof ChronometerMoveType.TimeUp
}

export function isTimeUp<P extends number, M extends number, L extends number>(move: MaterialMove<P, M, L>): move is TimeUp {
  return move.kind === MoveKind.ChronometerMove && move.type === ChronometerMoveType.TimeUp
}
