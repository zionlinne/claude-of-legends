# Policy API

Humans and policies submit the same `Action`. The judge in `src/arena/judge.ts` is the only way into a ranked or batch match. `applyCommand` exists so tests can poke one skill. A match that bypasses the judge is not a legal match.

```ts
interface BattlePolicy {
  id: string;
  version: string;
  label: string;
  baseline: boolean;
  initialize?(info: { seed: number; selfId: number; characterId: string }): void;
  decide(obs: Observation, ctx: DecideContext): Action | null | { action: Action | null; note?: string };
  onMatchEnd?(result: MatchResult): void;
}

interface DecideContext {
  predict(script: { offset: number; fighterId: number; action: Action }[], ticks: number): Prediction;
}
```

`baseline: true` marks a development bot. `baseline-chaser` and `baseline-idle` in `src/arena/policies.ts` are baselines. They are not contest entries and they do not encode a combo against the other kit.

## What you see

`observe()` builds a fresh object. The runner freezes it. It contains:

- sim time and tick
- your pose, velocity, hp, shield, deaths, cooldowns, cast, dash, statuses, vitals on bodies, zones, missiles
- the same public fields for enemies
- the map, including walls
- which action kinds are currently legal
- the last public combat events
- `pendingSelf`: your own command that has not become effective yet

It does not contain the rng state, the opponent's queued command, opponent cooldown numbers, or a future event.

`predict` clones the world, replaces the rng with a fixed stream that is not the match stream, and steps hypothetical commands. Those commands are whatever you pass in. Omitting the opponent means you do not learn the command they already queued. Mutating the prediction does not touch the match.

## Actions

```ts
{ t: 'move'; x: number; z: number }
{ t: 'attack'; targetId: number }
{ t: 'skill'; key: 'Q' | 'W' | 'E' | 'R'; x: number; z: number; targetId: number }
{ t: 'stop' }
{ t: 'cancel' }
```

`null` means no command. A malformed action is illegal and dropped. A well formed action that is illegal when it becomes effective (cooldown, stun, range) is also counted and dropped. You cannot edit a submitted command. A later stop or move is a new command.

## Judge rules

- 100 Hz sim. A command submitted at tick T becomes effective at tick T+2, which is 20 ms later.
- Both seats are asked every 2 ticks, so the action rate matches.
- Same-tick commands apply in fighter id order, then sequence. Movement samples positions once, so a higher id does not walk toward a body that already moved.
- Wall-clock budget defaults to 15 ms per `decide`. The sim is not paused. Over budget: the action is dropped and a timeout is counted.
- Heap growth above 64 MB during one `decide` is a memory fault. The action is dropped. This is a delta of `process.memoryUsage().heapUsed`, not a sandbox.
- An exception is an illegal action.

Wall-clock time and sim time are different. A slow policy loses the decision. It does not freeze the opponent.

## External languages

`src/arena/external.ts` and `scripts/arena_policy.mjs` define a line protocol: `init`, `decide`, `end`, one JSON object per line. The sample process walks toward the enemy. A Python worker can speak the same lines. The in-process runner does not spawn it for you. Wire a host that blocks on the child's stdout if you want that seat in `runMatch`.

## Replay

`runMatch` returns a replay: engine version, spec version, policy versions, map, seed, each command with submit tick and effective tick, combat events, a result, and state hashes. `replayMatch` rebuilds the world and applies only those commands. Policies are not called again.

`note` on a decide result is stored as a decision log. It does not change resolution. Use it later for predicted positions or values. The field is optional.
