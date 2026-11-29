import { ACTION_DELAY_TICKS } from '../sim/arena/spec';
import type { Action, DueCommand, SkillKey } from '../sim/arena/types';

export interface QueuedCommand {
  fighterId: number;
  action: Action;
  submitTick: number;
  effectiveTick: number;
  seq: number;
}

export interface SubmitReport {
  status: 'queued' | 'illegal' | 'empty';
  reason: string;
  command: QueuedCommand | null;
}

// Commands become effective ACTION_DELAY_TICKS after the tick they were
// submitted on. A submitted command is not edited. A later cancel is a new
// command with its own delay.
export class Judge {
  private seq = 1;
  private queue: QueuedCommand[] = [];
  readonly illegal = [0, 0];

  submit(fighterId: number, action: Action | null, nowTick: number): SubmitReport {
    if (action === null) return { status: 'empty', reason: '', command: null };
    if (!wellFormed(action)) {
      this.illegal[fighterId] = (this.illegal[fighterId] ?? 0) + 1;
      return { status: 'illegal', reason: 'malformed', command: null };
    }
    const command: QueuedCommand = {
      fighterId,
      action,
      submitTick: nowTick,
      effectiveTick: nowTick + ACTION_DELAY_TICKS,
      seq: this.seq,
    };
    this.seq += 1;
    this.queue.push(command);
    return { status: 'queued', reason: '', command };
  }

  take(tick: number): DueCommand[] {
    const due: DueCommand[] = [];
    const keep: QueuedCommand[] = [];
    for (const command of this.queue) {
      if (command.effectiveTick === tick) {
        due.push({ fighterId: command.fighterId, action: command.action, seq: command.seq });
      } else keep.push(command);
    }
    this.queue = keep;
    return due;
  }

  pending(fighterId: number): Action | null {
    for (let i = this.queue.length - 1; i >= 0; i--) {
      const command = this.queue[i];
      if (command && command.fighterId === fighterId) return command.action;
    }
    return null;
  }

  // Test hook: the queue is not on the observation. Length is for audits.
  get depth(): number {
    return this.queue.length;
  }
}

function wellFormed(action: Action): boolean {
  if (action.t === 'stop' || action.t === 'cancel') return true;
  if (action.t === 'move') return Number.isFinite(action.x) && Number.isFinite(action.z);
  if (action.t === 'attack') return Number.isInteger(action.targetId);
  if (action.t === 'skill') {
    const key: SkillKey | string = action.key;
    return (
      (key === 'Q' || key === 'W' || key === 'E' || key === 'R') &&
      Number.isFinite(action.x) &&
      Number.isFinite(action.z) &&
      Number.isInteger(action.targetId)
    );
  }
  return false;
}
