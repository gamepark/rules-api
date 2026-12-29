import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Action } from '../Action'
import { ChronometerDeadline, chronometerTimeLeft, expiredChronometers, hasChronometer, nextChronometerDeadlines } from '../Chronometer'
import {
  ChronometerMoveType,
  isChronometerMove,
  isStartChronometer,
  isStopChronometer,
  ItemMoveType,
  MaterialGame,
  MaterialMove,
  MaterialMoveBuilder,
  MaterialRules,
  MaterialRulesPart,
  MaterialRulesPartCreator,
  MoveKind,
  PlayerTurnRule,
  TimeUp
} from '../material'
import { Rules } from '../Rules'
import { playAction, replayActions } from '../utils'

const { startChronometer, updateChronometer, addChronometerTime, pauseChronometer, resumeChronometer, stopChronometer, timeUp, startPlayerTurn, startRule, startSimultaneousRule } = MaterialMoveBuilder

enum M { Die = 1 }

enum L { Hand = 1, Board = 2 }

/** A round in real time, like in Sky Team: the dice are rolled, then the players place them until they all are or the time is up */
enum R { RoundStart = 1, Place, RoundEnd }

type Move = MaterialMove<number, M, L, R>
type Game = MaterialGame<number, M, L, R>

const roundTime = 60

const timeUpContexts: any[] = []

class RoundStartRule extends MaterialRulesPart<number, M, L, R> {
  onRuleStart(): Move[] {
    return [startChronometer(roundTime), startPlayerTurn(R.Place, 1)]
  }
}

class PlaceRule extends PlayerTurnRule<number, M, L, R> {
  getPlayerMoves(): Move[] {
    return this.material(M.Die).location(L.Hand).player(this.player).moveItems({ type: L.Board })
  }

  afterItemMove(): Move[] {
    const hand = this.material(M.Die).location(L.Hand)
    if (hand.player(this.player).length > 0) return []
    if (hand.length > 0) return [startPlayerTurn(R.Place, this.nextPlayer)]
    return [stopChronometer(), startRule(R.RoundEnd)]
  }

  onTimeUp(_move: TimeUp, context?: any): Move[] {
    timeUpContexts.push(context)
    return [startRule(R.RoundEnd)]
  }
}

class RoundEndRule extends MaterialRulesPart<number, M, L, R> {
}

class RoundRules extends MaterialRules<number, M, L, R> {
  rules: Record<R, MaterialRulesPartCreator<number, M, L, R>> = {
    [R.RoundStart]: RoundStartRule,
    [R.Place]: PlaceRule,
    [R.RoundEnd]: RoundEndRule
  }
  locationsStrategies = {}
}

function newGame(): Game {
  return {
    players: [1, 2],
    items: { [M.Die]: [{ location: { type: L.Hand, player: 1 } }, { location: { type: L.Hand, player: 2 } }] },
    memory: {}
  }
}

/** Starts the round, as the action of the player who rolled the dice */
function startRound(game = newGame()) {
  const rules = new RoundRules(game)
  const action = playAction(rules, startRule(R.RoundStart), 1)
  return { rules, action }
}

/** The platform plays the time up with no player */
const playTimeUp = (rules: RoundRules) => playAction(rules, rules.getTimeUpMove(), undefined as unknown as number)

const placeDie = (rules: RoundRules, player: number) => playAction(rules, rules.getLegalMoves(player)[0], player)

beforeEach(() => {
  timeUpContexts.length = 0
})

describe('Chronometer', () => {

  describe('moves', () => {
    const K = MoveKind.ChronometerMove

    it('should build the chronometer moves in their own kind', () => {
      expect(startChronometer(30)).toEqual({ kind: K, type: ChronometerMoveType.Start, duration: 30 })
      expect(updateChronometer({ multiply: -1, add: 180 })).toEqual({ kind: K, type: ChronometerMoveType.Update, multiply: -1, add: 180 })
      expect(addChronometerTime(-10)).toEqual({ kind: K, type: ChronometerMoveType.Update, add: -10 })
      expect(pauseChronometer()).toEqual({ kind: K, type: ChronometerMoveType.Pause })
      expect(resumeChronometer()).toEqual({ kind: K, type: ChronometerMoveType.Resume })
      expect(stopChronometer()).toEqual({ kind: K, type: ChronometerMoveType.Stop })
      expect(timeUp()).toEqual({ kind: K, type: ChronometerMoveType.TimeUp })
    })

    it('should carry the id of the chronometer only when there is one', () => {
      expect(startChronometer(30, 2)).toEqual({ kind: K, type: ChronometerMoveType.Start, duration: 30, id: 2 })
      expect(startChronometer(30, 0)).toEqual({ kind: K, type: ChronometerMoveType.Start, duration: 30, id: 0 })
      expect(addChronometerTime(5, 1)).toEqual({ kind: K, type: ChronometerMoveType.Update, add: 5, id: 1 })
      expect(pauseChronometer(1)).toEqual({ kind: K, type: ChronometerMoveType.Pause, id: 1 })
      expect(stopChronometer(1)).toEqual({ kind: K, type: ChronometerMoveType.Stop, id: 1 })
      expect(timeUp(1)).toEqual({ kind: K, type: ChronometerMoveType.TimeUp, id: 1 })
    })

    it('should keep the stored values of the former move kinds', () => {
      expect([MoveKind.ItemMove, MoveKind.RulesMove, MoveKind.CustomMove, MoveKind.LocalMove]).toEqual([1, 2, 3, 4])
    })

    it('should tell the chronometer moves from the others', () => {
      expect(isChronometerMove(timeUp())).toBe(true)
      expect(isChronometerMove(startRule(R.Place))).toBe(false)
    })
  })

  describe('state', () => {
    it('should record the duration of the chronometer in the game', () => {
      const { rules } = startRound()
      expect(rules.game.chronometers).toEqual([{ duration: roundTime }])
      expect(rules.getChronometers()).toEqual([{ duration: roundTime }])
      expect(rules.getChronometer()).toEqual({ duration: roundTime })
    })

    it('should tell the platform what an action does to the chronometers', () => {
      const { rules, action } = startRound()
      expect(rules.getChronometerEvents([action.move, ...action.consequences])).toEqual([{ type: 'start', duration: roundTime }])
      const place = placeDie(rules, 1)
      expect(rules.getChronometerEvents([place.move, ...place.consequences])).toEqual([])
      expect(rules.getChronometerEvents([
        startChronometer(30, 1), updateChronometer({ multiply: -1, add: 180 }), addChronometerTime(5, 1), pauseChronometer(), resumeChronometer(1),
        stopChronometer(), timeUp(2)
      ])).toEqual([
        { type: 'start', id: 1, duration: 30 }, { type: 'update', multiply: -1, add: 180 }, { type: 'update', id: 1, add: 5 }, { type: 'pause' },
        { type: 'resume', id: 1 }, { type: 'stop' }, { type: 'timeUp', id: 2 }
      ])
    })

    it('should run several chronometers at once', () => {
      const { rules } = startRound()
      rules.play(startChronometer(30, 1))
      rules.play(startChronometer(90, 2))
      expect(rules.getChronometers()).toEqual([{ duration: roundTime }, { id: 1, duration: 30 }, { id: 2, duration: 90 }])
      rules.play(stopChronometer(1))
      expect(rules.getChronometers()).toEqual([{ duration: roundTime }, { id: 2, duration: 90 }])
      rules.play(stopChronometer())
      rules.play(stopChronometer(2))
      expect(rules.game.chronometers).toBeUndefined()
    })

    it('should restart a running chronometer with the same id only', () => {
      const { rules } = startRound()
      rules.play(startChronometer(30, 1))
      rules.play(startChronometer(20, 1))
      expect(rules.getChronometers()).toEqual([{ duration: roundTime }, { id: 1, duration: 20 }])
    })

    it('should replace a running chronometer', () => {
      const { rules } = startRound()
      rules.play(startChronometer(10))
      expect(rules.getChronometers()).toEqual([{ duration: 10 }])
    })

    it('should stop the chronometer', () => {
      const { rules } = startRound()
      placeDie(rules, 1)
      const last = placeDie(rules, 2)
      expect(last.consequences.some(isStopChronometer)).toBe(true)
      expect(rules.getChronometer()).toBeUndefined()
      expect(rules.game.rule?.id).toBe(R.RoundEnd)
    })

    it('should keep the duration of a chronometer when its time changes', () => {
      const { rules } = startRound()
      rules.play(addChronometerTime(10))
      rules.play(updateChronometer({ multiply: 0.5 }))
      expect(rules.getChronometers()).toEqual([{ duration: roundTime }])
    })

    it('should refuse to update, pause or resume a chronometer that does not exist', () => {
      const { rules } = startRound()
      expect(() => rules.play(addChronometerTime(10, 1))).toThrow()
      expect(() => rules.play(updateChronometer({ multiply: -1, add: 180 }, 2))).toThrow()
      expect(() => rules.play(pauseChronometer(1))).toThrow()
      expect(() => rules.play(resumeChronometer(2))).toThrow()
      expect(rules.getChronometers()).toEqual([{ duration: roundTime }])
    })

    it('should warn about useless moves', () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
      const { rules } = startRound()
      rules.play(resumeChronometer())
      expect(warn).toHaveBeenCalledTimes(1)
      rules.play(pauseChronometer())
      rules.play(pauseChronometer())
      expect(warn).toHaveBeenCalledTimes(2)
      rules.play(stopChronometer(1))
      expect(warn).toHaveBeenCalledTimes(3)
      expect(rules.getChronometers()).toEqual([{ duration: roundTime, paused: true }])
      warn.mockRestore()
    })

    it('should pause and resume a chronometer', () => {
      const { rules } = startRound()
      rules.play(pauseChronometer())
      expect(rules.getChronometer()).toEqual({ duration: roundTime, paused: true })
      rules.play(addChronometerTime(10))
      expect(rules.getChronometer()).toEqual({ duration: roundTime, paused: true })
      rules.play(resumeChronometer())
      expect(rules.getChronometer()).toEqual({ duration: roundTime })
    })

    it('should restart a paused chronometer', () => {
      const { rules } = startRound()
      rules.play(pauseChronometer())
      rules.play(startChronometer(30))
      expect(rules.getChronometer()).toEqual({ duration: 30 })
    })

    it('should not change the current rule', () => {
      const { rules } = startRound()
      for (const move of [pauseChronometer(), resumeChronometer(), addChronometerTime(5), stopChronometer(), startChronometer(10)]) {
        rules.play(move)
      }
      expect(rules.game.rule).toEqual({ id: R.Place, player: 1 })
    })
  })

  describe('time up', () => {
    it('should let the current rule handle the time up, with no player', () => {
      const { rules } = startRound()
      placeDie(rules, 1)
      const action = playTimeUp(rules)
      expect(action.consequences).toEqual([startRule(R.RoundEnd)])
      expect(timeUpContexts).toEqual([{ player: undefined }])
      expect(rules.game.rule?.id).toBe(R.RoundEnd)
      expect(rules.getChronometer()).toBeUndefined()
      expect(rules.material(M.Die).location(L.Hand).player(2).length).toBe(1)
    })

    it('should ignore a time up when no chronometer runs', () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
      const { rules } = startRound()
      placeDie(rules, 1)
      placeDie(rules, 2)
      expect(playTimeUp(rules).consequences).toEqual([])
      expect(timeUpContexts).toEqual([])
      expect(warn).toHaveBeenCalled()
      warn.mockRestore()
    })

    it('should ignore a time up while the chronometer is paused', () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
      const { rules } = startRound()
      rules.play(pauseChronometer())
      expect(playTimeUp(rules).consequences).toEqual([])
      expect(rules.getChronometer()).toEqual({ duration: roundTime, paused: true })
      warn.mockRestore()
    })

    it('should do nothing by default', () => {
      const game = newGame()
      game.rule = { id: R.RoundEnd }
      game.chronometers = [{ duration: 10 }]
      const rules = new RoundRules(game)
      expect(playTimeUp(rules).consequences).toEqual([])
      expect(rules.getChronometer()).toBeUndefined()
    })

    it('should only end the chronometer which time is up', () => {
      const { rules } = startRound()
      rules.play(startChronometer(30, 1))
      const action = playAction(rules, rules.getTimeUpMove(1), undefined as unknown as number)
      expect(action.move).toEqual(timeUp(1))
      expect(timeUpContexts).toEqual([{ player: undefined }])
      expect(rules.getChronometers()).toEqual([{ duration: roundTime }])
    })

    it('should never be a legal move', () => {
      const { rules } = startRound()
      expect(rules.isLegalMove(1, timeUp())).toBe(false)
      expect(rules.isLegalMove(2, timeUp())).toBe(false)
    })

    it('should not be predicted by the clients', () => {
      const { rules } = startRound()
      expect(rules.isUnpredictableMove(timeUp(), 1)).toBe(true)
      expect(rules.isUnpredictableMove(startChronometer(10), 1)).toBe(false)
      expect(rules.isUnpredictableMove(addChronometerTime(10), 1)).toBe(false)
      expect(rules.isUnpredictableMove(pauseChronometer(), 1)).toBe(false)
      expect(rules.isUnpredictableMove(stopChronometer(), 1)).toBe(false)
    })

    it('should be replayed like any action', () => {
      const { rules, action } = startRound()
      const place = placeDie(rules, 1)
      const time = playTimeUp(rules)
      const replay = new RoundRules(newGame())
      replayActions(replay, [action, place, time])
      expect(replay.game).toEqual(rules.game)
    })
  })

  describe('sequential and unpredictable moves', () => {
    it('should not wait for the animations', () => {
      const rules = new RoundRules(newGame())
      expect(rules.isSequentialMove(startChronometer(10))).toBe(false)
      expect(rules.isSequentialMove(addChronometerTime(10))).toBe(false)
      expect(rules.isSequentialMove(pauseChronometer())).toBe(false)
      expect(rules.isSequentialMove(stopChronometer())).toBe(false)
      expect(rules.isSequentialMove(timeUp())).toBe(false)
      expect(rules.isSequentialMove(startRule(R.Place))).toBe(true)
    })

    it('should predict the chronometer moves during interleaving', () => {
      const rules = new RoundRules(newGame())
      rules.play(startSimultaneousRule(R.RoundEnd))
      expect(rules.isUnpredictableMove(startChronometer(10), 1)).toBe(false)
      expect(rules.isUnpredictableMove(pauseChronometer(), 1)).toBe(false)
      expect(rules.isUnpredictableMove(startRule(R.Place), 1)).toBe(true)
    })
  })

  describe('undo', () => {
    it('should not undo the action that starts a chronometer', () => {
      const game = newGame()
      game.rule = { id: R.Place, player: 1 }
      const rules = new RoundRules(game)
      const action: Action<Move, number> = { playerId: 1, move: startChronometer(10), consequences: [] }
      expect(rules.canUndo(action, [])).toBe(false)
    })

    it('should not undo the action that stops the chronometer', () => {
      const rules = new RoundRules(newGame())
      const move: Move = { kind: MoveKind.ItemMove, type: ItemMoveType.Move, itemType: M.Die, itemIndex: 0, location: { type: L.Board } }
      const action: Action<Move, number> = { playerId: 1, move, consequences: [stopChronometer()] }
      expect(rules.canUndo(action, [])).toBe(false)
    })

    it('should not undo the actions that change the time of a chronometer', () => {
      const rules = new RoundRules(newGame())
      for (const move of [addChronometerTime(10), updateChronometer({ multiply: 2 }), pauseChronometer(), resumeChronometer()]) {
        expect(rules.canUndo({ playerId: 1, move, consequences: [] }, [])).toBe(false)
      }
    })

    it('should undo a move played while the chronometer runs', () => {
      const game = newGame()
      game.items[M.Die]!.push({ location: { type: L.Hand, player: 1 } })
      const { rules } = startRound(game)
      const place = placeDie(rules, 1)
      expect(rules.canUndo(place, [])).toBe(true)
    })

    it('should not undo a move once the time is up', () => {
      const game = newGame()
      game.items[M.Die]!.push({ location: { type: L.Hand, player: 1 } })
      const { rules } = startRound(game)
      const place = placeDie(rules, 1)
      const time = playTimeUp(rules)
      expect(rules.canUndo(place, [time])).toBe(false)
    })
  })

  describe('interface', () => {
    it('should be implemented by the material rules', () => {
      expect(hasChronometer(new RoundRules(newGame()))).toBe(true)
      expect(new RoundRules(newGame()).getTimeUpMove()).toEqual(timeUp())
      expect(new RoundRules(newGame()).getTimeUpMove(3)).toEqual(timeUp(3))
    })

    it('should not be implemented by rules that do not declare it', () => {
      class PlainRules extends Rules<{}, string, number> {
        isTurnToPlay() { return false }
      }
      expect(hasChronometer(new PlainRules({}))).toBe(false)
    })

    it('should be detected in the consequences', () => {
      const { action } = startRound()
      expect(action.consequences.filter(isStartChronometer)).toEqual([startChronometer(roundTime)])
    })
  })
})

describe('Chronometer deadlines', () => {
  const now = 1_000_000
  const seconds = (count: number) => count * 1000

  it('should start a chronometer from now', () => {
    expect(nextChronometerDeadlines([], [{ type: 'start', duration: 60 }], now)).toEqual([{ duration: 60, endDate: now + seconds(60) }])
  })

  it('should restart a running chronometer', () => {
    const running: ChronometerDeadline[] = [{ duration: 60, endDate: now + seconds(5) }]
    expect(nextChronometerDeadlines(running, [{ type: 'start', duration: 60 }], now)).toEqual([{ duration: 60, endDate: now + seconds(60) }])
  })

  it('should forget the chronometers stopped or up', () => {
    const running: ChronometerDeadline[] = [{ duration: 60, endDate: now + seconds(5) }, { id: 1, duration: 30, endDate: now }]
    expect(nextChronometerDeadlines(running, [{ type: 'stop' }], now)).toEqual([{ id: 1, duration: 30, endDate: now }])
    expect(nextChronometerDeadlines(running, [{ type: 'timeUp', id: 1 }], now)).toEqual([{ duration: 60, endDate: now + seconds(5) }])
  })

  it('should add and remove time', () => {
    const running: ChronometerDeadline[] = [{ duration: 60, endDate: now + seconds(20) }]
    expect(nextChronometerDeadlines(running, [{ type: 'update', add: 10 }], now)).toEqual([{ duration: 60, endDate: now + seconds(30) }])
    expect(nextChronometerDeadlines(running, [{ type: 'update', add: -5 }], now)).toEqual([{ duration: 60, endDate: now + seconds(15) }])
    expect(nextChronometerDeadlines(running, [{ type: 'update', multiply: 0.5 }], now)).toEqual([{ duration: 60, endDate: now + seconds(10) }])
  })

  it('should be up at once when more time is removed than left', () => {
    const running: ChronometerDeadline[] = [{ duration: 60, endDate: now + seconds(5) }]
    expect(nextChronometerDeadlines(running, [{ type: 'update', add: -10 }], now)).toEqual([{ duration: 60, endDate: now }])
  })

  it('should turn an hourglass over', () => {
    // 3 minutes of sand, 50 seconds have passed: 50 seconds are left once turned over
    const running: ChronometerDeadline[] = [{ id: 0, duration: 180, endDate: now + seconds(130) }]
    const flip = { type: 'update', id: 0, multiply: -1, add: 180 } as const
    expect(nextChronometerDeadlines(running, [flip], now)).toEqual([{ id: 0, duration: 180, endDate: now + seconds(50) }])
  })

  it('should ignore the update of a chronometer it has no record of', () => {
    expect(nextChronometerDeadlines([], [{ type: 'update', id: 1, add: 10 }], now)).toEqual([])
  })

  it('should pause and resume a chronometer', () => {
    const running: ChronometerDeadline[] = [{ duration: 60, endDate: now + seconds(20) }]
    const paused = nextChronometerDeadlines(running, [{ type: 'pause' }], now)
    expect(paused).toEqual([{ duration: 60, timeLeft: seconds(20) }])
    expect(chronometerTimeLeft(paused[0], now + seconds(100))).toBe(seconds(20))
    expect(nextChronometerDeadlines(paused, [{ type: 'resume' }], now + seconds(100))).toEqual([{ duration: 60, endDate: now + seconds(120) }])
  })

  it('should change the time left of a paused chronometer, which stays paused', () => {
    const paused: ChronometerDeadline[] = [{ duration: 60, timeLeft: seconds(20) }]
    expect(nextChronometerDeadlines(paused, [{ type: 'update', add: 10 }], now)).toEqual([{ duration: 60, timeLeft: seconds(30) }])
  })

  it('should not pause a paused chronometer, nor resume a running one', () => {
    const paused: ChronometerDeadline[] = [{ duration: 60, timeLeft: seconds(20) }]
    const running: ChronometerDeadline[] = [{ duration: 60, endDate: now + seconds(20) }]
    expect(nextChronometerDeadlines(paused, [{ type: 'pause' }], now + seconds(5))).toEqual(paused)
    expect(nextChronometerDeadlines(running, [{ type: 'resume' }], now + seconds(5))).toEqual(running)
    expect(nextChronometerDeadlines([], [{ type: 'pause' }, { type: 'resume' }], now)).toEqual([])
  })

  it('should restart a paused chronometer', () => {
    const paused: ChronometerDeadline[] = [{ duration: 60, timeLeft: seconds(20) }]
    expect(nextChronometerDeadlines(paused, [{ type: 'start', duration: 30 }], now)).toEqual([{ duration: 30, endDate: now + seconds(30) }])
  })

  it('should apply the events in order', () => {
    const events = [{ type: 'start', id: 1, duration: 60 }, { type: 'stop', id: 1 }, { type: 'start', duration: 30 }] as const
    expect(nextChronometerDeadlines([], [...events], now)).toEqual([{ duration: 30, endDate: now + seconds(30) }])
  })

  it('should keep the other chronometers running', () => {
    const running: ChronometerDeadline[] = [{ id: 1, duration: 30, endDate: now + seconds(5) }]
    expect(nextChronometerDeadlines(running, [{ type: 'start', id: 2, duration: 60 }], now)).toEqual([
      { id: 1, duration: 30, endDate: now + seconds(5) }, { id: 2, duration: 60, endDate: now + seconds(60) }
    ])
  })

  it('should drop the deadlines of the chronometers the game state does not run', () => {
    const running: ChronometerDeadline[] = [{ duration: 60, endDate: now + seconds(5) }, { id: 1, duration: 30, endDate: now }]
    expect(nextChronometerDeadlines(running, [], now, [{ id: 1, duration: 30 }])).toEqual([{ id: 1, duration: 30, endDate: now }])
  })

  it('should list the chronometers which time is up, the first one first', () => {
    const deadlines: ChronometerDeadline[] = [
      { id: 1, duration: 30, endDate: now },
      { id: 2, duration: 30, endDate: now + 1 },
      { id: 3, duration: 30, endDate: now - seconds(2) }
    ]
    expect(expiredChronometers(deadlines, now).map(deadline => deadline.id)).toEqual([3, 1])
    expect(expiredChronometers([{ duration: 30, timeLeft: 0 }], now)).toEqual([])
  })
})
