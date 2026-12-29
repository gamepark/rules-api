import { Rules } from './Rules'

/**
 * A chronometer of the game, as the game state records it.
 * The rules stay deterministic: they never know a date nor the time left. The platform records the date the time is up, and plays the
 * move given by {@link Chronometer.getTimeUpMove} once it is.
 */
export type ChronometerState = {
  /** Identifies the chronometer when several can run at once, for example one per player */
  id?: number
  /** Number of seconds the chronometer was started with */
  duration: number
  /** True while the chronometer is paused: its time left does not run */
  paused?: boolean
}

/**
 * What a move does to a chronometer, for the platform to count the time:
 * - start: the time is up in `duration` seconds from now;
 * - update: the time left becomes time left × multiply + add (in seconds), never less than 0;
 * - pause: the time left stops running, until resume;
 * - stop or timeUp: the chronometer does not exist anymore.
 */
export type ChronometerEvent =
  | { type: 'start', id?: number, duration: number }
  | { type: 'update', id?: number, multiply?: number, add?: number }
  | { type: 'pause', id?: number }
  | { type: 'resume', id?: number }
  | { type: 'stop', id?: number }
  | { type: 'timeUp', id?: number }

/**
 * A chronometer as the platform records it: it has an end date while it runs, and a time left while it is paused.
 * @property endDate Time the chronometer is up, in milliseconds since the epoch, while it runs
 * @property timeLeft Number of milliseconds left, while it is paused
 */
export type ChronometerDeadline =
  | { id?: number, duration: number, endDate: number, timeLeft?: never }
  | { id?: number, duration: number, timeLeft: number, endDate?: never }

/**
 * In games played in real time, some steps of the rules can be limited in time: the players have a few seconds to do something, then the
 * game goes on whatever they did. The rules cannot count the time: they tell the platform what happens to the chronometers, and the
 * platform plays a move, with no player, once the time of one is up.
 *
 * The platform:
 * - after every action, updates its chronometers with {@link nextChronometerDeadlines}, from the events of the action (see
 * {@link getChronometerEvents});
 * - once the time of a chronometer is up, plays {@link getTimeUpMove} before any other move, so that no move is accepted after the time is
 * up (see {@link expiredChronometers});
 * - only offers the game, or those of its options, that need the players to play at the same time in real time games (see
 * {@link OptionsSpecV2.realTimeOnly} and {@link OptionValueSpec.realTimeOnly}).
 *
 * See {@link MaterialRules}, which implements it with the {@link ChronometerMove}s.
 */
export interface Chronometer<Game = any, Move = string, PlayerId = number> extends Rules<Game, Move, PlayerId> {
  /**
   * @returns the chronometers in the current state of the game, running or paused
   */
  getChronometers(): ChronometerState[]

  /**
   * @param moves A move and its consequences
   * @returns what these moves do to the chronometers, in order
   */
  getChronometerEvents(moves: Move[]): ChronometerEvent[]

  /**
   * @param id Identifies the chronometer which time is up
   * @returns the move the platform plays, with no player, once the time of the chronometer is up
   */
  getTimeUpMove(id?: number): Move
}

/**
 * Type guard for {@link Chronometer} interface
 * @param rules Rules of the game
 * @returns true if rules implements {@link Chronometer}
 */
export function hasChronometer<Game, Move, PlayerId>(rules: Rules<Game, Move, PlayerId>): rules is Chronometer<Game, Move, PlayerId> {
  const chronometer = rules as Chronometer<Game, Move, PlayerId>
  return typeof chronometer.getChronometers === 'function' && typeof chronometer.getChronometerEvents === 'function'
    && typeof chronometer.getTimeUpMove === 'function'
}

/**
 * @param deadline A chronometer as the platform records it
 * @param now Current time, in milliseconds since the epoch
 * @returns the number of milliseconds left
 */
export function chronometerTimeLeft(deadline: ChronometerDeadline, now: number): number {
  return deadline.endDate !== undefined ? Math.max(0, deadline.endDate - now) : deadline.timeLeft
}

/**
 * Computes the chronometers after an action. It lives here so that the platform and a game running locally count the time the same way.
 *
 * The rules refuse to update, pause or resume a chronometer that does not exist: if the platform has no record of it, the event is ignored.
 * Pausing a paused chronometer, or resuming a running one, changes nothing.
 *
 * @param deadlines The chronometers before the action
 * @param events What the action did to the chronometers (see {@link Chronometer.getChronometerEvents})
 * @param now Time of the action, in milliseconds since the epoch
 * @param chronometers The chronometers of the game state after the action, if known: a chronometer that does not exist there anymore is
 * dropped (after an undo for instance)
 * @returns the chronometers after the action
 */
export function nextChronometerDeadlines(
  deadlines: ChronometerDeadline[], events: ChronometerEvent[], now: number, chronometers?: ChronometerState[]
): ChronometerDeadline[] {
  let result = [...deadlines]
  for (const event of events) {
    const current = result.find((deadline) => deadline.id === event.id)
    const others = result.filter((deadline) => deadline !== current)
    switch (event.type) {
      case 'start':
        result = [...others, running(event.id, event.duration, now + event.duration * 1000)]
        break
      case 'update': {
        if (!current) break
        const timeLeft = Math.max(0, Math.round(chronometerTimeLeft(current, now) * (event.multiply ?? 1) + (event.add ?? 0) * 1000))
        result = [...others, current.timeLeft !== undefined ? paused(event.id, current.duration, timeLeft) : running(event.id, current.duration, now + timeLeft)]
        break
      }
      case 'pause':
        if (current?.endDate !== undefined) result = [...others, paused(event.id, current.duration, chronometerTimeLeft(current, now))]
        break
      case 'resume':
        if (current?.timeLeft !== undefined) result = [...others, running(event.id, current.duration, now + current.timeLeft)]
        break
      case 'stop':
      case 'timeUp':
        result = others
        break
    }
  }
  return chronometers ? result.filter((deadline) => chronometers.some((chronometer) => chronometer.id === deadline.id)) : result
}

function running(id: number | undefined, duration: number, endDate: number): ChronometerDeadline {
  return id === undefined ? { duration, endDate } : { id, duration, endDate }
}

function paused(id: number | undefined, duration: number, timeLeft: number): ChronometerDeadline {
  return id === undefined ? { duration, timeLeft } : { id, duration, timeLeft }
}

/**
 * @param deadlines The chronometers recorded by the platform
 * @param now Current time, in milliseconds since the epoch
 * @returns the running chronometers which time is up, in the order the platform must play their {@link Chronometer.getTimeUpMove}
 */
export function expiredChronometers(deadlines: ChronometerDeadline[], now: number): ChronometerDeadline[] {
  return deadlines.filter((deadline) => deadline.endDate !== undefined && deadline.endDate <= now).sort((a, b) => a.endDate! - b.endDate!)
}
