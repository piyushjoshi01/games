import type { IGameRoom } from '../models';

/** Facade so REST controllers/services can trigger realtime pushes without importing Socket.IO. */
export const realtime = {
  playerJoined: (_room: IGameRoom, _userId: string): void => {},
  stateChanged: (_roomCode: string): void => {},
};
