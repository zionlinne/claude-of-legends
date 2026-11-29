# 验收报告（Arena V0.1）

环境：Node v22.23.4，pnpm 10.34.5，本机 Linux。日期 2026-11-29。

## 怎么跑

```
pnpm install
pnpm arena
```

浏览器打开 http://127.0.0.1:5173/arena.html 。左边选自己的角色，右边选对手角色和 baseline 策略，Restart 开打。右键地面移动，右键对手普攻，QWER 朝光标施放。

```
pnpm arena:test
pnpm arena:batch
pnpm check
```

## 证据

| 验收项 | 结果 |
|---|---|
| 1. 安装与启动 | `pnpm install` 成功。`pnpm arena` / `pnpm dev` 提供 `arena.html`。旧的 headless `pnpm env` 对 `{"t":"info"}` 返回 contract 0。 |
| 2. 两个角色的核心技能 | `tests/arena/mechanics.test.ts`：标记方向、Q 命中减冷却、W 格挡、E 段数在攻击测试里通过重置、R 与 Tavrek 的 Q 二段时机、W 锥且引导中可以走、E 钩墙、R 锁定都走同一套结算。死亡不立刻结束比赛：默认 3 条命，约 2 秒后在出生点满血重生，冷却保留。先到 3 次死亡的人输掉。Close the Ring 在施法者死亡 1 秒后结束，被锁目标死亡则解除禁锢。 |
| 3. 人对 bot | 客户端左座是人，右座是 `baseline-chaser` 或 `baseline-idle`。 |
| 4. 两个策略对打 | `runMatch(chaser, idle)` 与 batch 里的 chaser 对 chaser。 |
| 5. 20 ms 延迟由裁判执行 | `Judge.submit` 把生效 tick 设为当前 + 2。测试里 tick 1 位置不变，tick 2 才动。 |
| 6. 看不到未来和对方未生效指令 | 观察对象没有 rng。`predict` 不改比赛 rng，也不包含对方已经排队的指令。篡改观察里的 hp 不会写回世界。 |
| 7. 前摇、后摇、控制、冲刺、冷却、取消攻击 | 同一文件里的独立用例：前摇取消不造成伤害，后摇取消不归还攻击间隔，晕眩打断引导并留下冷却，冲刺穿不过墙。 |
| 8. 同种子同指令同结果 | `replayMatch` 比对状态哈希和胜负，测试通过。 |
| 9. 实时步进和快进步进 | 每帧 1 步和每帧 3 步得到同一个哈希和生命值。渲染不推进模拟，只画 `World`。 |
| 10. 1000 场 | `tests/arena/batch.test.ts` 在 3 条命规则下重跑 1000 场，约 53 秒。摘要在 `docs/arena/batch/summary.json`，每行有 `deaths`。 |
| 11. 回放重建 | batch 测试把一场 chaser 对 idle 写成 `docs/arena/replays/sample.json`，`replayMatch` 返回 ok。 |
| 12. 非法指令、超时、篡改 | NaN 坐标被裁判拒绝。超过 15 ms 的忙等记超时。单次分配约 8e6 数字记内存故障。观察被冻结。 |

开跑前的上游回归：`tests/architecture.test.ts` 与 `tests/determinism.test.ts` 共 18 个通过。

## 1000 场（3 条命，maxTicks 4500，即 45 秒）

- 场次 1000
- 左胜 200，右胜 0，平局 800
- 平均 4486.4 tick（约 44.9 秒）
- baseline chaser 对 baseline idle（都是 Orinel）：200 胜 0 负，原因是 `lives`。样本 seed 0 在 4432 tick 结束，死亡数 0 对 3
- Orinel chaser 对 Tavrek chaser，以及 Tavrek 镜像：800 场都在 45 秒平局，双方都没到 3 次死亡

45 秒不够这两个 baseline 互刷 3 条命。这不是技能缺失。钩墙、飞扑、格挡、重生和 Close the Ring 的死亡规则在 `tests/arena/mechanics.test.ts` 里单独执行。

超时和非法在样本行里是 0。

## 没有当成通过的东西

没有把 baseline 的胜负说成角色已经平衡。已知问题见 `known-issues.md`。
