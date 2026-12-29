/**
 * The different kind of moves that exists in a game implemented with {@link MaterialRules}.
 * The values are stored with the moves of the games: new kinds must be added at the end.
 */
export enum MoveKind {
  ItemMove = 1, RulesMove = 2, CustomMove = 3, LocalMove = 4, ChronometerMove = 5
}
