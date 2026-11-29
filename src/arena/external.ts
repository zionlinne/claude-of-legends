// Line protocol for a policy in another language. The match runner stays
// synchronous and in-process. A host that wants Python or an RL worker
// speaks these JSON lines on stdin/stdout. One message per line.
//
//   -> {"t":"init","seed":1,"selfId":0,"characterId":"orinel"}
//   <- {"t":"ready"}
//   -> {"t":"decide","obs":{...}}
//   <- {"t":"action","action":{"t":"move","x":0,"z":0}}
//   -> {"t":"end","result":{...}}
//   <- {"t":"bye"}
//
// "action" may be null. Anything that is not a legal Action is ignored.

import type { Action, Observation } from '../sim/arena/types';

export interface InitMessage {
  t: 'init';
  seed: number;
  selfId: number;
  characterId: string;
}

export interface DecideMessage {
  t: 'decide';
  obs: Observation;
}

export interface EndMessage {
  t: 'end';
}

export type HostMessage = InitMessage | DecideMessage | EndMessage;

export function encodeMessage(message: HostMessage): string {
  return JSON.stringify(message);
}

export function decodeAction(line: string): Action | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(line);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object') return null;
  const record = parsed as { t?: string; action?: Action | null };
  if (record.t !== 'action') return null;
  const action = record.action;
  if (!action) return null;
  if (
    action.t === 'stop' ||
    action.t === 'cancel' ||
    action.t === 'move' ||
    action.t === 'attack'
  ) {
    return action;
  }
  if (action.t === 'skill') return action;
  return null;
}
