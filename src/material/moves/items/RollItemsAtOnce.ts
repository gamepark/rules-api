import { Location } from '../../location'
import { MaterialMove } from '../MaterialMove'
import { MoveKind } from '../MoveKind'
import { MaterialMoveCommon } from './ItemMove'
import { ItemMoveType } from './ItemMoveType'

/**
 * Move object that will "roll" multiple {@link MaterialItem} together when played: a handful of dice thrown at once.
 * Use {@link Material} utility to build the move easily.
 * Unlike several {@link RollItem} moves, which are played and animated one after the other, all the items roll at the same time.
 * Each item gets its own random value from the "roll" function in {@link MaterialRules}, called once per item.
 *
 * @property indexes indexes of the items to roll
 * @property location the new location for the items. Without a type, every item keeps its own location, changed only by the given properties.
 * @property rotations the randomized "location.rotation" of each item, by index, after {@link RandomMove} is applied.
 * With {@link HiddenMaterialRules}, the rotations a player must not see are missing from the view of the move.
 */
export type RollItemsAtOnce<P extends number = number, M extends number = number, L extends number = number> = MaterialMoveCommon<M> & {
  type: typeof ItemMoveType.RollAtOnce
  indexes: number[]
  location: Partial<Location<P, L>>
  rotations?: Record<number, any>
}

/**
 * Type guard to test if a {@link MaterialMove} is a {@link RollItemsAtOnce} move
 * @param move Move to test
 * @returns true if move is a {@link RollItemsAtOnce}
 */
export function isRollItemsAtOnce<P extends number, M extends number, L extends number>(move: MaterialMove<P, M, L>): move is RollItemsAtOnce<P, M, L> {
  return move.kind === MoveKind.ItemMove && move.type === ItemMoveType.RollAtOnce
}

/**
 * Function to get a type guard for a {@link RollItemsAtOnce} move for specific item types.
 * @param type Item type to test
 * @returns a type guard similar as {@link isRollItemsAtOnce} but that also verify the item type.
 */
export function isRollItemTypeAtOnce<T extends number>(
  type: T
): <P extends number, L extends number>(move: MaterialMove<P, number, L>) => move is RollItemsAtOnce<P, T, L> {
  return <P extends number, L extends number>(move: MaterialMove<P, number, L>): move is RollItemsAtOnce<P, T, L> =>
    isRollItemsAtOnce(move) && move.itemType === type
}
