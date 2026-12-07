/**
 * Contract every "pluggable" game implements. The shared layer (match.service) owns persistence,
 * room membership, atomicity and lifecycle; a game module only holds pure rules.
 */
export interface GameModule<State, Options, Action> {
  type: string;
  /** Build the initial state. players = [hostId, guestId]. */
  create(players: [string, string], options: Options): State;
  /** Return the next state, or throw an AppError if the action is not allowed. Must not mutate `state`. */
  apply(state: State, playerId: string, action: Action): { state: State; completed: boolean };
  /** What `viewerId` is allowed to see. Secrets must be removed here. */
  view(state: State, viewerId: string, finished: boolean): unknown;
  /** Points per player so far. */
  scores(state: State): Record<string, number>;
}
