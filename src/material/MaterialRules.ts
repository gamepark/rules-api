import { difference, randomInt, shuffle, union } from 'es-toolkit'
import { Action } from '../Action'
import { Chronometer, ChronometerEvent, ChronometerState } from '../Chronometer'
import { RandomMove } from '../RandomMove'
import { PlayMoveContext, Rules } from '../Rules'
import { hasTimeLimit, TimeLimit } from '../TimeLimit'
import { Undo } from '../Undo'
import { SequentialMoves } from '../SequentialMove'
import { UnpredictableMoves } from '../UnpredictableMove'
import { Material, MaterialMutator, SimultaneousContext } from './items'
import { LocationStrategy } from './location'
import { MaterialGame } from './MaterialGame'
import { GameMemory, PlayerMemory } from './memory'
import {
  ChronometerMove,
  ChronometerMoveType,
  CustomMove,
  DisplayHelp,
  HelpDisplay,
  HelpHistory,
  isChronometerMove,
  isEndGame,
  isEndPlayerTurn,
  isRoll,
  isRollItemsAtOnce,
  isSelectItem,
  isShuffle,
  isStartPlayerTurn,
  isStartSimultaneousRule,
  isTimeUp,
  ItemMove,
  ItemMoveRandomized,
  ItemMoveType,
  ItemMoveView,
  LocalMoveType,
  MaterialMove,
  MaterialMoveBuilder,
  MaterialMoveRandomized,
  MaterialMoveView,
  MoveKind,
  RollItem,
  RollItemsAtOnce,
  RuleMove,
  RuleMoveType
} from './moves'
import { isSimultaneousRule, MaterialRulesPart, MaterialRulesPartCreator } from './rules'

/**
 * The MaterialRules class is the main class to implement the rules of a board game with the "Material oriented" approach.
 * With this approach, the game state and the game moves is structured around the game material items and their movements.
 * The rules are also automatically split into small parts.
 * Finally, a "memory" util is available to store temporary information which is not part of the material or the rules state.
 * If you need to implement game with hidden information, see {@link HiddenMaterialRules} or {@link SecretMaterialRules}.
 *
 * @typeparam Player - identifier of a player. Either a number or a numeric enum (eg: PlayerColor)
 * @typeparam MaterialType - Numeric enum of the types of material manipulated in the game
 * @typeparam LocationType - Numeric enum of the types of location in the game where the material can be located
 */
export abstract class MaterialRules<Player extends number = number, MaterialType extends number = number, LocationType extends number = number, RuleId extends number = number, View extends number = number>
  extends Rules<MaterialGame<Player, MaterialType, LocationType, RuleId, View>, MaterialMove<Player, MaterialType, LocationType, RuleId, View>, Player>
  implements RandomMove<MaterialMove<Player, MaterialType, LocationType, RuleId, View>, MaterialMoveRandomized<Player, MaterialType, LocationType, RuleId, View>, Player>,
    Undo<MaterialGame<Player, MaterialType, LocationType, RuleId, View>, MaterialMove<Player, MaterialType, LocationType, RuleId, View>, Player>,
    UnpredictableMoves<MaterialMove<Player, MaterialType, LocationType, RuleId, View>>,
    SequentialMoves<MaterialMove<Player, MaterialType, LocationType, RuleId, View>>,
    Chronometer<MaterialGame<Player, MaterialType, LocationType, RuleId, View>, MaterialMove<Player, MaterialType, LocationType, RuleId, View>, Player>,
    TimeLimit<MaterialGame<Player, MaterialType, LocationType, RuleId, View>, MaterialMove<Player, MaterialType, LocationType, RuleId, View>, Player> {

  /**
   * When you implement a game using the "material" approach, you are also strongly advised to split the rules of the game into many small parts.
   * You should usually create a numeric enum class "RuleId" that will list all those small parts.
   * This "rules" property must be implemented to map each "rule id" with the corresponding MaterialRulesPart class.
   * This way, the behavior of the rules can be delegated to the corresponding rule part at each step of the game.
   */
  abstract readonly rules: Record<RuleId, MaterialRulesPartCreator<Player, MaterialType, LocationType, RuleId, View>>

  /**
   * The "location strategies" are global rules that always apply in a game when we want to maintain a consistency in the position of the material.
   * For example, we usually want the cards in a player hand to always go from x=0 to x=n without a gap, so we use a {@link PositiveSequenceStrategy} to enforce
   * the rule once and for all. If we want to create a "river" of card we can use a {@link FillGapStrategy}.
   * Games with more complex use cases can implement their own {@link LocationStrategy}.
   */
  abstract readonly locationsStrategies: Partial<Record<MaterialType, Partial<Record<LocationType, LocationStrategy<Player, MaterialType, LocationType>>>>>

  /**
   * Helper function to manipulate the material items of the game. See {@link Material}.
   *
   * @param type The type of Material we want to work on
   * @returns a Material instance to manipulate all the material of that type in current game state.
   */
  material(type: MaterialType): Material<Player, MaterialType, LocationType> {
    return new Material(type, this.game.items[type])
  }

  /**
   * Shortcut for this.game.players
   * @returns array of the players identifiers
   */
  get players(): Player[] {
    return this.game.players
  }

  /**
   * @return the active player if exactly one player is active
   */
  get activePlayer(): Player | undefined {
    return this.getActivePlayer()
  }

  /**
   * @returns all the active players
   */
  get activePlayers(): Player[] {
    return this.game.rule?.player !== undefined ? [this.game.rule.player] : this.game.rule?.players ?? []
  }

  /**
   * Utility function to access the memory tool for the game or on player.
   * this.game.memory can be used to store any data that is not available through the state of the material, or current rule.
   *
   * @param player Optional, identifier of the player if we want to manipulate a specific player's memory
   * @returns {@link GameMemory} or {@link PlayerMemory} utility
   * @protected
   */
  protected getMemory(player?: Player): GameMemory<Player> | PlayerMemory<Player> {
    return player === undefined ? new GameMemory<Player>(this.game) : new PlayerMemory<Player>(this.game, player)
  }

  /**
   * Save a new value inside the memory.
   * @param key The key to index the memorized value.
   * @param value Any JSON serializable value to store, or a function that takes previous stored value and returns the new value to store.
   * @param player optional, if we need to memorize a different value for each player.
   */
  memorize<T = any>(key: keyof any, value: T | ((lastValue: T) => T), player?: Player): T {
    return this.getMemory(player).memorize(key, value)
  }

  /**
   * Retrieve the value memorized under a given key.
   * Shortcut for this.game.memory[key] or this.game.memory[key][player]
   *
   * @param key Key under which the memory is store. Usually a value of a numeric enum named "Memory".
   * @param player optional, if we need to memorize a different value for each player.
   */
  remind<T = any>(key: keyof any, player?: Player): T {
    return this.getMemory(player).remind(key)
  }

  /**
   * Delete a value from the memory
   * @param key Key of the value to delete
   * @param player optional, if we need to memorize a different value for each player.
   */
  forget(key: keyof any, player?: Player): void {
    this.getMemory(player).forget(key)
  }

  startPlayerTurn = MaterialMoveBuilder.startPlayerTurn
  startSimultaneousRule = MaterialMoveBuilder.startSimultaneousRule
  startRule = MaterialMoveBuilder.startRule
  customMove = MaterialMoveBuilder.customMove
  endGame = MaterialMoveBuilder.endGame

  /**
   * Instantiates the class that handled the rules of the game corresponding to the current rule id.
   * This function reads the current value in this.game.rule.id and instantiate the corresponding class in the {@link rules} property.
   *
   * @returns the class that handled the rules of the game, at current specific game state.
   */
  get rulesStep(): MaterialRulesPart<Player, MaterialType, LocationType, RuleId, View> | undefined {
    if (!this.game.rule) return
    const RulesStep = this.rules[this.game.rule.id]
    if (!RulesStep) {
      console.error(`The rules class for rules id ${this.game.rule.id} is missing`)
      return
    }
    return new RulesStep(this.game)
  }

  /**
   * Returns a utility class to change the state of the items.
   * Used by the framework to apply the Material moves on the items (should not be manipulated directly in the games).
   *
   * @param type MaterialType of the item we want to modify
   * @returns a MaterialMutator to change the state of the items
   */
  mutator(type: MaterialType): MaterialMutator<Player, MaterialType, LocationType> {
    if (!this.game.items[type]) this.game.items[type] = []
    const interleaving = this.game.rule?.interleaving
    if (interleaving) {
      if (!(type in interleaving.availableIndexes)) {
        const items = this.game.items[type]!
        const available: number[] = []
        for (let i = 0; i < items.length; i++) {
          if (items[i].quantity === 0) available.push(i)
        }
        available.push(items.length)
        interleaving.availableIndexes[type] = available
      }
      const simultaneousContext: SimultaneousContext = {
        availableIndexes: interleaving.availableIndexes[type],
        players: interleaving.players
      }
      return new MaterialMutator(type, this.game.items[type]!, this.locationsStrategies[type], this.itemsCanMerge(type), this.constructor.name, simultaneousContext)
    }
    return new MaterialMutator(type, this.game.items[type]!, this.locationsStrategies[type], this.itemsCanMerge(type))
  }

  /**
   * Items can sometime be stored with a quantity (for example, coins).
   * By default, if you create or move similar items to the exact same location, they will merge into one item with a quantity.
   * However, if you have 2 cards that can be at the same spot for a short time (swapping or replacing), you can override this function to prevent them to merge
   *
   * @param _type type of items
   * @returns true if items can merge into one item with a quantity (default behavior)
   */
  itemsCanMerge(_type: MaterialType): boolean {
    return true
  }

  /**
   * In the material approach, the rules behavior is delegated to the current {@link rulesStep}. See {@link Rules.delegate}
   */
  delegate(): Rules<MaterialGame<Player, MaterialType, LocationType, RuleId, View>, MaterialMove<Player, MaterialType, LocationType, RuleId, View>, Player> | undefined {
    return this.rulesStep
  }

  /**
   * Randomize Shuffle of Roll moves (see {@link RandomMove.randomize})
   * @param move The Material Move to randomize
   * @returns the randomized move
   */
  randomize(
    move: MaterialMove<Player, MaterialType, LocationType, RuleId, View>
  ): MaterialMove<Player, MaterialType, LocationType, RuleId, View> & MaterialMoveRandomized<Player, MaterialType, LocationType, RuleId, View> {
    if (isShuffle(move)) {
      return { ...move, newIndexes: shuffle(move.indexes) }
    } else if (isRoll(move)) {
      return { ...move, location: { ...move.location, rotation: this.roll(move) } }
    } else if (isRollItemsAtOnce(move)) {
      return { ...move, rotations: this.rollAtOnce(move) }
    }
    return move
  }

  /**
   * When a RollItem or a RollItemsAtOnce move is created, it has to be randomized on the server side before it is saved and shared.
   * This function provides the random value. By default, it returns a value between 0 and 5 assuming a 6 sided dice is rolled.
   * If you need to flip a coin or roll non-cubic dice, you need to override this function.
   *
   * @param _move The RollItem move to randomize
   * @returns a random rolled value, by default a value between 0 and 5 (cubic dice result)
   */
  roll(_move: RollItem<Player, MaterialType, LocationType>) {
    return randomInt(6)
  }

  /** Each item is rolled as if it was alone, so that a game only has {@link roll} to override */
  private rollAtOnce({ kind, itemType, indexes, location }: RollItemsAtOnce<Player, MaterialType, LocationType>): Record<number, any> {
    return Object.fromEntries(indexes.map((itemIndex) => {
      const itemLocation = location.type === undefined ? { ...this.material(itemType).getItem(itemIndex).location, ...location } : location
      const move = { kind, type: ItemMoveType.Roll, itemType, itemIndex, location: itemLocation } as RollItem<Player, MaterialType, LocationType>
      return [itemIndex, this.roll(move)]
    }))
  }

  /**
   * Execution of the Material Moves. See {@link Rules.play}.
   *
   * @param move Material move to play on the game state
   * @param context Context in which the move was played
   * @returns Consequences of the move
   */
  play(
    move: MaterialMoveRandomized<Player, MaterialType, LocationType, RuleId, View> | MaterialMoveView<Player, MaterialType, LocationType, RuleId, View>, context?: PlayMoveContext
  ): MaterialMove<Player, MaterialType, LocationType, RuleId, View>[] {

    const consequences: MaterialMove<Player, MaterialType, LocationType, RuleId, View>[] = []
    switch (move.kind) {
      case MoveKind.ItemMove:
        consequences.push(...this.onPlayItemMove(move, context))
        break
      case MoveKind.RulesMove:
        consequences.push(...this.onPlayRulesMove(move, context))
        break
      case MoveKind.CustomMove:
        consequences.push(...this.onCustomMove(move, context))
        break
      case MoveKind.ChronometerMove:
        consequences.push(...this.onPlayChronometerMove(move, context))
        break
      case MoveKind.LocalMove:
        switch (move.type) {
          case LocalMoveType.DisplayHelp:
            this.applyHelpDisplay(move)
            break
          case LocalMoveType.DropItem:
            if (!this.game.droppedItems) {
              this.game.droppedItems = []
            }
            this.game.droppedItems.push(move.item)
            break
          case LocalMoveType.SetTutorialStep:
            this.game.tutorial!.step = move.step
            this.game.tutorial!.stepComplete = false
            this.game.tutorial!.popupClosed = false
            break
          case LocalMoveType.CloseTutorialPopup:
            this.game.tutorial!.popupClosed = true
            break
          case LocalMoveType.ChangeView:
            this.game.view = move.view
            break
        }
    }

    const endGameIndex = consequences.findIndex(isEndGame)
    if (endGameIndex !== -1) {
      return consequences.slice(0, endGameIndex + 1)
    }
    return consequences
  }

  protected onPlayItemMove(move: ItemMoveRandomized<Player, MaterialType, LocationType> | ItemMoveView<Player, MaterialType, LocationType>,
                           context?: PlayMoveContext): MaterialMove<Player, MaterialType, LocationType, RuleId, View>[] {
    const consequences: MaterialMove<Player, MaterialType, LocationType, RuleId, View>[] = []
    if (!context?.transient) {
      consequences.push(...this.beforeItemMove(move, context))
    }
    const mutator = this.mutator(move.itemType)
    mutator.applyMove(move)
    if (this.game.droppedItems) {
      this.game.droppedItems = this.game.droppedItems.filter((droppedItem) => {
        if (move.itemType !== droppedItem.type) {
          return true
        }
        switch (move.type) {
          case ItemMoveType.Move:
          case ItemMoveType.Delete:
            return move.itemIndex !== droppedItem.index
          case ItemMoveType.MoveAtOnce:
            return !move.indexes.includes(droppedItem.index)
        }
      })
    }
    const indexes = getItemMoveIndexes(move)
    if (context?.transient) {
      // A selection only changes whether the item is selected: an undo keeps the item where the replay puts it
      const field = move.type === ItemMoveType.Select ? 'transientSelections' : 'transientItems'
      if (!this.game[field]) this.game[field] = {}
      this.game[field][move.itemType] = union(this.game[field][move.itemType] ?? [], indexes)
    } else {
      for (const field of ['transientItems', 'transientSelections'] as const) {
        if (this.game[field]) this.game[field][move.itemType] = difference(this.game[field][move.itemType] ?? [], indexes)
      }
    }
    if (!context?.transient) {
      consequences.push(...this.afterItemMove(move, context))
    }
    return consequences
  }

  protected beforeItemMove(move: ItemMove<Player, MaterialType, LocationType>, context?: PlayMoveContext): MaterialMove<Player, MaterialType, LocationType, RuleId, View>[] {
    return this.rulesStep?.beforeItemMove(move, context) ?? []
  }

  protected afterItemMove(move: ItemMove<Player, MaterialType, LocationType>, context?: PlayMoveContext): MaterialMove<Player, MaterialType, LocationType, RuleId, View>[] {
    return this.rulesStep?.afterItemMove(move, context) ?? []
  }

  protected onCustomMove(move: CustomMove, context?: PlayMoveContext): MaterialMove<Player, MaterialType, LocationType, RuleId, View>[] {
    return this.rulesStep?.onCustomMove(move, context) ?? []
  }

  private onPlayRulesMove(move: RuleMove<Player, RuleId>, context?: PlayMoveContext): MaterialMove<Player, MaterialType, LocationType, RuleId, View>[] {
    const consequences: MaterialMove<Player, MaterialType, LocationType, RuleId, View>[] = []
    const rulesStep = this.rulesStep
    if (move.type === RuleMoveType.EndPlayerTurn) {
      if (this.game.rule?.players?.includes(move.player)) {
        this.game.rule.players = this.game.rule.players.filter(player => player !== move.player)
        if (isSimultaneousRule(rulesStep)) {
          consequences.push(...rulesStep.onPlayerTurnEnd(move, context))
          if (this.game.rule.players.length === 0) {
            consequences.push(...rulesStep.getMovesAfterPlayersDone())
          }
        }
      } else {
        console.warn(`${this.constructor.name}: endPlayerTurn was triggered for player ${move.player} which is already inactive: ${JSON.parse(JSON.stringify(this.game.rule))}`)
      }
    } else {
      consequences.push(...this.changeRule(move, context))
    }
    return consequences
  }

  private onPlayChronometerMove(move: ChronometerMove, context?: PlayMoveContext): MaterialMove<Player, MaterialType, LocationType, RuleId, View>[] {
    const chronometer = this.getChronometer(move.id)
    switch (move.type) {
      case ChronometerMoveType.Start:
        this.setChronometer(move.id, { duration: move.duration })
        return []
      case ChronometerMoveType.Update:
        if (!chronometer) throw new Error(this.missingChronometer('change the time of', move.id))
        return []
      case ChronometerMoveType.Pause:
        if (!chronometer) throw new Error(this.missingChronometer('pause', move.id))
        if (chronometer.paused) {
          console.warn(`${this.constructor.name}: chronometer ${move.id ?? ''} is already paused, this move is useless`)
        } else {
          this.setChronometer(move.id, { ...chronometer, paused: true })
        }
        return []
      case ChronometerMoveType.Resume:
        if (!chronometer) throw new Error(this.missingChronometer('resume', move.id))
        if (!chronometer.paused) {
          console.warn(`${this.constructor.name}: chronometer ${move.id ?? ''} is not paused, this move is useless`)
        } else {
          this.setChronometer(move.id, { duration: chronometer.duration })
        }
        return []
      case ChronometerMoveType.Stop:
        if (!chronometer) {
          console.warn(`${this.constructor.name}: chronometer ${move.id ?? ''} does not exist, this move is useless`)
        } else {
          this.removeChronometer(move.id)
        }
        return []
      case ChronometerMoveType.TimeUp:
        if (!chronometer || chronometer.paused) {
          console.warn(`${this.constructor.name}: the time is up while chronometer ${move.id ?? ''} is not running`)
          return []
        }
        this.removeChronometer(move.id)
        return this.rulesStep?.onTimeUp(move, context) ?? []
    }
  }

  private missingChronometer(action: string, id?: number) {
    return `${this.constructor.name}: you are trying to ${action} chronometer ${id ?? ''} that does not exist`
  }

  private setChronometer(id: number | undefined, chronometer: Omit<ChronometerState, 'id'>) {
    const others = this.game.chronometers?.filter(chronometer => chronometer.id !== id) ?? []
    this.game.chronometers = [...others, id === undefined ? chronometer : { id, ...chronometer }]
  }

  private removeChronometer(id?: number) {
    const chronometers = this.game.chronometers?.filter(chronometer => chronometer.id !== id) ?? []
    if (chronometers.length) {
      this.game.chronometers = chronometers
    } else {
      delete this.game.chronometers
    }
  }

  private changeRule(move: RuleMove<Player, RuleId>, context?: PlayMoveContext): MaterialMove<Player, MaterialType, LocationType, RuleId, View>[] {
    this.rulesStep?.onRuleEnd(move, context)
    const rule = this.game.rule
    switch (move.type) {
      case RuleMoveType.StartPlayerTurn:
        this.game.rule = { id: move.id, player: move.player }
        break
      case RuleMoveType.StartSimultaneousRule: {
        const players = move.players ?? this.game.players
        const availableIndexes: Record<number, number[]> = {}
        for (const type in this.game.items) {
          const items = this.game.items[type]!
          const available: number[] = []
          for (let i = 0; i < items.length; i++) {
            if (items[i].quantity === 0) available.push(i)
          }
          available.push(items.length)
          availableIndexes[type] = available
        }
        this.game.rule = {
          id: move.id,
          players: [...players],
          interleaving: { players: [...players].sort((a, b) => a - b), availableIndexes }
        }
        break
      }
      case RuleMoveType.StartRule:
        this.game.rule = { id: move.id, player: this.game.rule?.player }
        break
      case RuleMoveType.EndGame:
        delete this.game.rule
        break
    }
    return this.rulesStep?.onRuleStart(move, rule, context) ?? []
  }

  /**
   * By default, a Material Move can be undone if no player became active and no dice was rolled.
   * See {@link Undo.canUndo} and {@link HiddenMaterialRules.canUndo}
   *
   * @param action Action to consider
   * @param consecutiveActions Action played in between
   * @returns true if the action can be undone by the player that played it
   */
  canUndo(action: Action<MaterialMove<Player, MaterialType, LocationType, RuleId, View>, Player>,
          consecutiveActions: Action<MaterialMove<Player, MaterialType, LocationType, RuleId, View>, Player>[]): boolean {
    for (let i = consecutiveActions.length - 1; i >= 0; i--) {
      if (this.consecutiveActionBlocksUndo(action, consecutiveActions[i])) {
        return false
      }
    }
    return !this.actionBlocksUndo(action)
  }

  private consecutiveActionBlocksUndo(action: Action<MaterialMove<Player, MaterialType, LocationType, RuleId, View>, Player>,
                                      consecutiveAction: Action<MaterialMove<Player, MaterialType, LocationType, RuleId, View>, Player>): boolean {
    if (this.actionActivatesPlayer(consecutiveAction) || this.actionMovesChronometer(consecutiveAction)) {
      return true
    }
    if (consecutiveAction.playerId === action.playerId) {
      if (!isSelectItem(consecutiveAction.move) || !isSelectItem(action.move)) {
        return true
      }
    }
    return false
  }

  private actionBlocksUndo(action: Action<MaterialMove<Player, MaterialType, LocationType, RuleId, View>, Player>): boolean {
    if (this.actionEndedSimultaneousPhase(action)) return true
    for (let i = action.consequences.length - 1; i >= 0; i--) {
      if (this.moveBlocksUndo(action.consequences[i], action.playerId)) {
        return true
      }
    }
    return this.moveBlocksUndo(action.move, action.playerId)
  }

  /**
   * A player should never be able to undo an action that ended a simultaneous phase,
   * because going back into a simultaneous phase after a rule change is not allowed.
   */
  private actionEndedSimultaneousPhase(action: Action<MaterialMove<Player, MaterialType, LocationType, RuleId, View>, Player>): boolean {
    const { move, consequences } = action
    const hasEndTurn = (isEndPlayerTurn(move) && move.player === action.playerId)
      || consequences.some(c => isEndPlayerTurn(c) && c.player === action.playerId)
    if (!hasEndTurn) return false
    return consequences.some(c => c.kind === MoveKind.RulesMove && !isEndPlayerTurn(c))
  }

  /**
   * The chronometers are counted by the platform: undoing a move about a chronometer would give the players time back, or
   * bring back a chronometer which time is lost.
   */
  private actionMovesChronometer(action: Action<MaterialMove<Player, MaterialType, LocationType, RuleId, View>, Player>): boolean {
    return isChronometerMove(action.move) || action.consequences.some(isChronometerMove)
  }

  private actionActivatesPlayer(action: Action<MaterialMove<Player, MaterialType, LocationType, RuleId, View>, Player>): boolean {
    for (let i = action.consequences.length - 1; i >= 0; i--) {
      if (this.moveActivatesPlayer(action.consequences[i])) {
        return true
      }
    }
    return this.moveActivatesPlayer(action.move)
  }

  /**
   * @protected
   * If a moves blocks the undo, any action with this move cannot be undone.
   * By default, a move block the undo if it activates a player, exposes new information (roll result, hidden information revealed...),
   * or is about the chronometer (see {@link Chronometer})
   *
   * @param move The move to consider
   * @param player The player that triggered the move
   * @returns true if the move blocks the undo
   */
  protected moveBlocksUndo(move: MaterialMove<Player, MaterialType, LocationType, RuleId, View>, player?: Player): boolean {
    return this.moveActivatesPlayer(move, player) || isRoll(move) || isRollItemsAtOnce(move) || isChronometerMove(move)
  }

  private moveActivatesPlayer(move: MaterialMove<Player, MaterialType, LocationType, RuleId>, player?: Player): boolean {
    return (isStartPlayerTurn(move) && move.player !== player)
      || (isStartSimultaneousRule(move) && (move.players ?? this.game.players).some((p) => p !== player))
  }

  private applyHelpDisplay(move: DisplayHelp<Player, MaterialType, LocationType>) {
    const history = this.game.helpHistory ?? []
    if (move.history === HelpHistory.Back) {
      this.game.helpDisplay = history[history.length - 1]
      this.updateHelpHistory(history.slice(0, -1))
    } else if (!move.helpDisplay) {
      delete this.game.helpDisplay
      delete this.game.helpHistory
    } else {
      if (this.game.helpDisplay && move.history === HelpHistory.Keep) {
        this.updateHelpHistory([...history, this.game.helpDisplay])
      }
      this.game.helpDisplay = move.helpDisplay
    }
  }

  private updateHelpHistory(history: HelpDisplay<Player, MaterialType, LocationType>[]) {
    if (history.length) {
      this.game.helpHistory = history
    } else {
      delete this.game.helpHistory
    }
  }

  /**
   * Restore help display & local item moves
   */
  restoreTransientState(previousState: MaterialGame<Player, MaterialType, LocationType, RuleId, View>) {
    this.game.helpDisplay = previousState.helpDisplay
    this.game.helpHistory = previousState.helpHistory
    this.game.transientItems = previousState.transientItems
    this.game.transientSelections = previousState.transientSelections
    this.game.view = previousState.view
    for (const type in previousState.transientItems) {
      const items = this.game.items[type] ?? (this.game.items[type] = [])
      previousState.transientItems[type]!.forEach(index => items[index] = previousState.items[type]![index])
    }
    // A selected item keeps where the replay puts it, which the move undone may have changed: only its selection is restored
    for (const type in previousState.transientSelections) {
      const items = this.game.items[type]
      previousState.transientSelections[type]!.forEach(index => {
        const item = items?.[index]
        if (!item) return
        const selected = previousState.items[type]?.[index]?.selected
        if (selected === undefined || selected === false) delete item.selected
        else item.selected = selected
      })
    }
  }

  /**
   * Random moves, or moves that reveals something to me, are unpredictable.
   * Unpredictable moves cannot be precomputed on client side, the server side's response is necessary.
   * See {@link Rules.isUnpredictableMove}
   *
   * @param move Material move to consider
   * @param _player The player playing the move
   * @returns true if the move outcome cannot be predicted on client side
   */
  isUnpredictableMove(move: MaterialMove<Player, MaterialType, LocationType, RuleId>, _player: Player): boolean {
    if (isTimeUp(move)) return true
    if (this.game.rule?.interleaving && move.kind === MoveKind.RulesMove && move.type !== RuleMoveType.EndPlayerTurn) return true
    return isRoll(move) || isRollItemsAtOnce(move)
  }

  /**
   * Rule-changing moves must wait for all concurrent animations to complete before being played,
   * because they recompute shared state (e.g. availableIndexes for interleaving).
   * See {@link SequentialMoves.isSequentialMove}
   *
   * @param move Material move to consider
   * @returns true if the move must wait for all other animations to complete
   */
  isSequentialMove(move: MaterialMove<Player, MaterialType, LocationType, RuleId, View>): boolean {
    return move.kind === MoveKind.RulesMove && move.type !== RuleMoveType.EndPlayerTurn
  }

  /**
   * See {@link Chronometer.getChronometers}
   * @returns the chronometers, running or paused
   */
  getChronometers(): ChronometerState[] {
    return this.game.chronometers ?? []
  }

  /**
   * @param id Identifies the chronometer, when several can run at once
   * @returns the chronometer, if it exists
   */
  getChronometer(id?: number): ChronometerState | undefined {
    return this.game.chronometers?.find(chronometer => chronometer.id === id)
  }

  /**
   * See {@link Chronometer.getChronometerEvents}
   * @param moves A move and its consequences
   * @returns what the chronometer moves among them do
   */
  getChronometerEvents(moves: MaterialMove<Player, MaterialType, LocationType, RuleId, View>[]): ChronometerEvent[] {
    const events: ChronometerEvent[] = []
    for (const move of moves) {
      if (!isChronometerMove(move)) continue
      const id = move.id === undefined ? {} : { id: move.id }
      switch (move.type) {
        case ChronometerMoveType.Start:
          events.push({ type: 'start', ...id, duration: move.duration })
          break
        case ChronometerMoveType.Update:
          events.push({
            type: 'update', ...id, ...(move.multiply !== undefined && { multiply: move.multiply }), ...(move.add !== undefined && { add: move.add })
          })
          break
        case ChronometerMoveType.Pause:
          events.push({ type: 'pause', ...id })
          break
        case ChronometerMoveType.Resume:
          events.push({ type: 'resume', ...id })
          break
        case ChronometerMoveType.Stop:
          events.push({ type: 'stop', ...id })
          break
        case ChronometerMoveType.TimeUp:
          events.push({ type: 'timeUp', ...id })
          break
      }
    }
    return events
  }

  /**
   * See {@link Chronometer.getTimeUpMove}
   * @param id Identifies the chronometer which time is up
   * @returns a {@link TimeUp} move
   */
  getTimeUpMove(id?: number): MaterialMove<Player, MaterialType, LocationType, RuleId, View> {
    return MaterialMoveBuilder.timeUp(id)
  }

  /**
   * A Material Game is over when there is no rule left to execute. This state results of a {@link EndGame} move.
   *
   * @returns true if game is over
   */
  isOver(): boolean {
    return !this.game.rule
  }

  /**
   * Amount of time given to a player everytime it is their turn to play.
   * @param playerId Id of the player, if you want to give different time depending on the id for asymmetric games.
   * @return number of seconds to add to the player's clock
   */
  giveTime(playerId: Player): number {
    const rule = this.rulesStep
    return rule && hasTimeLimit(rule) ? rule.giveTime(playerId) : 60
  }
}

/**
 * Signature interface of the constructor of a class that implements MaterialRules
 */
export interface MaterialRulesCreator<P extends number = number, M extends number = number, L extends number = number, R extends number = number, V extends number = number> {
  new(state: MaterialGame<P, M, L, R, V>, client?: {
    player?: P
  }): MaterialRules<P, M, L, R, V>
}

function getItemMoveIndexes(move: ItemMove): number[] {
  switch (move.type) {
    case ItemMoveType.Move:
    case ItemMoveType.Delete:
    case ItemMoveType.Roll:
    case ItemMoveType.Select:
      return [move.itemIndex]
    case ItemMoveType.MoveAtOnce:
    case ItemMoveType.DeleteAtOnce:
    case ItemMoveType.RollAtOnce:
    case ItemMoveType.Shuffle:
      return move.indexes
    default:
      return []
  }
}
