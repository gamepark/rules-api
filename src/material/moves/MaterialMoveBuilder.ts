import { MaterialItem } from '../items'
import { Location } from '../location'
import {
  ChangeView,
  CustomMove, DisplayHelp, DropItem,
  EndGame,
  EndPlayerTurn,
  HelpDisplay, HelpDisplayType, HelpHistory,
  LocalMoveType,
  MoveKind,
  RuleMoveType,
  StartPlayerTurn,
  StartRule,
  StartSimultaneousRule
} from './index'
import {
  ChronometerMove,
  ChronometerMoveType,
  PauseChronometer,
  ResumeChronometer,
  StartChronometer,
  StopChronometer,
  TimeUp,
  UpdateChronometer
} from './chronometer'

/**
 * Common namespaces for all the helper function that creates the different types of {@link MaterialMove} objects.
 */
export namespace MaterialMoveBuilder {

  /**
   * Creates a {@link StartPlayerTurn} object
   */
  export const startPlayerTurn = <P extends number = number, R extends number = number>(id: R, player: P): StartPlayerTurn<P, R> =>
    ({ kind: MoveKind.RulesMove, type: RuleMoveType.StartPlayerTurn, id, player })

  /**
   * Creates a {@link StartSimultaneousRule} object
   */
  export const startSimultaneousRule = <P extends number = number, R extends number = number>(id: R, players?: P[]): StartSimultaneousRule<P, R> => {
    const move: StartSimultaneousRule<P, R> = { kind: MoveKind.RulesMove, type: RuleMoveType.StartSimultaneousRule, id }
    if (players) move.players = players
    return move
  }

  /**
   * Creates a {@link EndPlayerTurn} object
   */
  export const endPlayerTurn = <P extends number = number>(player: P): EndPlayerTurn<P> =>
    ({ kind: MoveKind.RulesMove, type: RuleMoveType.EndPlayerTurn, player })

  /**
   * Creates a {@link StartRule} object
   */
  export const startRule = <R extends number = number>(id: R): StartRule<R> => ({ kind: MoveKind.RulesMove, type: RuleMoveType.StartRule, id })

  /**
   * Creates a {@link CustomMove} object
   */
  export const customMove = <Type extends number = number, Data = any>(type: Type, data?: Data): CustomMove<Type, Data> => {
    const move: CustomMove<Type, Data> = { kind: MoveKind.CustomMove, type }
    if (data !== undefined) move.data = data
    return move
  }

  /**
   * Creates a {@link EndGame} object
   */
  export const endGame = (): EndGame => ({ kind: MoveKind.RulesMove, type: RuleMoveType.EndGame })

  /**
   * Creates a {@link StartChronometer} object
   * @param duration Number of seconds before the time is up
   * @param id Identifies the chronometer when several can run at once
   */
  export const startChronometer = (duration: number, id?: number): StartChronometer =>
    chronometerMove({ kind: MoveKind.ChronometerMove, type: ChronometerMoveType.Start, duration }, id)

  /**
   * Creates a {@link UpdateChronometer} object: the time left becomes time left × multiply + add
   * @param update The factor applied to the time left (default 1), then the seconds added (default 0)
   * @param id Identifies the chronometer when several can run at once
   */
  export const updateChronometer = (update: { multiply?: number, add?: number }, id?: number): UpdateChronometer =>
    chronometerMove({ kind: MoveKind.ChronometerMove, type: ChronometerMoveType.Update, ...update }, id)

  /**
   * Creates a {@link UpdateChronometer} object that adds time to a chronometer, or removes time with a negative number
   * @param seconds Number of seconds to add
   * @param id Identifies the chronometer when several can run at once
   */
  export const addChronometerTime = (seconds: number, id?: number): UpdateChronometer => updateChronometer({ add: seconds }, id)

  /**
   * Creates a {@link PauseChronometer} object
   * @param id Identifies the chronometer when several can run at once
   */
  export const pauseChronometer = (id?: number): PauseChronometer =>
    chronometerMove({ kind: MoveKind.ChronometerMove, type: ChronometerMoveType.Pause }, id)

  /**
   * Creates a {@link ResumeChronometer} object
   * @param id Identifies the chronometer when several can run at once
   */
  export const resumeChronometer = (id?: number): ResumeChronometer =>
    chronometerMove({ kind: MoveKind.ChronometerMove, type: ChronometerMoveType.Resume }, id)

  /**
   * Creates a {@link StopChronometer} object
   * @param id Identifies the chronometer when several can run at once
   */
  export const stopChronometer = (id?: number): StopChronometer =>
    chronometerMove({ kind: MoveKind.ChronometerMove, type: ChronometerMoveType.Stop }, id)

  /**
   * Creates a {@link TimeUp} object. Only the platform plays it, once the time of the chronometer is over.
   * @param id Identifies the chronometer which time is up, when several can run at once
   */
  export const timeUp = (id?: number): TimeUp => chronometerMove({ kind: MoveKind.ChronometerMove, type: ChronometerMoveType.TimeUp }, id)

  function chronometerMove<Move extends ChronometerMove>(move: Move, id?: number): Move {
    if (id !== undefined) move.id = id
    return move
  }

  /**
   * Creates a {@link DisplayHelp} object
   * @param helpDisplay The help to display, undefined to close the help dialog
   * @param history What becomes of the help already displayed: by default, it is replaced (see {@link HelpHistory})
   */
  export const displayHelp = <P extends number = number, M extends number = number, L extends number = number>
  (helpDisplay?: HelpDisplay<P, M, L>, history?: HelpHistory): DisplayHelp<P, M, L> =>
    ({ kind: MoveKind.LocalMove, type: LocalMoveType.DisplayHelp, helpDisplay, ...(history && { history }) })

  /**
   * Creates a {@link DisplayHelp} object that displays again the last help kept in history
   */
  export const displayPreviousHelp = <P extends number = number, M extends number = number, L extends number = number>
  (): DisplayHelp<P, M, L> =>
    ({ kind: MoveKind.LocalMove, type: LocalMoveType.DisplayHelp, history: HelpHistory.Back })

  /**
   * Creates a {@link DisplayHelp} object holding a {@link MaterialHelpDisplay}
   */
  export const displayMaterialHelp = <P extends number = number, M extends number = number, L extends number = number>
  (itemType: M, item: Partial<MaterialItem<P, L>> = {}, itemIndex?: number, displayIndex?: number): DisplayHelp<P, M, L> =>
    displayHelp({ type: HelpDisplayType.Material, itemType, itemIndex, displayIndex, item })

  /**
   * Creates a {@link DisplayHelp} object holding a {@link LocationHelpDisplay}
   */
  export const displayLocationHelp = <P extends number = number, M extends number = number, L extends number = number>
  (location: Location<P, L>): DisplayHelp<P, M, L> =>
    displayHelp({ type: HelpDisplayType.Location, location })

  /**
   * Creates a {@link DisplayHelp} object holding a {@link RulesHelpDisplay}
   */
  export const displayRulesHelp = <P extends number = number, M extends number = number, L extends number = number, RuleId extends number = number>
  (ruleId: RuleId): DisplayHelp<P, M, L> =>
    displayHelp({ type: HelpDisplayType.Rules, ruleId })

  /**
   * Creates a {@link DropItem} object
   */
  export function dropItemMove<M extends number = number>(type: M, index: number, displayIndex: number): DropItem<M> {
    return { kind: MoveKind.LocalMove, type: LocalMoveType.DropItem, item: { type, index, displayIndex } }
  }

  /**
   * Creates a {@link ChangeView} object
   */
  export const changeView = <View extends number = number>(view: View): ChangeView<View> =>
    ({ kind: MoveKind.LocalMove, type: LocalMoveType.ChangeView, view })
}
