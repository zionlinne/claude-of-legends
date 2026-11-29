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
| 2. 两个角色的核心技能 | `tests/arena/mechanics.test.ts`：标记方向、Q 命中减冷却、W 格挡、E 段数在攻击测试里通过重置、R 与 Tavrek 的 Q 二段时机、W 锥、E 钩墙、R 锁定都走同一套结算。 |
| 3. 人对 bot | 客户端左座是人，右座是 `baseline-chaser` 或 `baseline-idle`。 |
| 4. 两个策略对打 | `runMatch(chaser, idle)` 与 batch 里的 chaser 对 chaser。 |
| 5. 20 ms 延迟由裁判执行 | `Judge.submit` 把生效 tick 设为当前 + 2。测试里 tick 1 位置不变，tick 2 才动。 |
| 6. 看不到未来和对方未生效指令 | 观察对象没有 rng。`predict` 不改比赛 rng，也不包含对方已经排队的指令。篡改观察里的 hp 不会写回世界。 |
| 7. 前摇、后摇、控制、冲刺、冷却、取消攻击 | 同一文件里的独立用例：前摇取消不造成伤害，后摇取消不归还攻击间隔，晕眩打断引导并留下冷却，冲刺穿不过墙。 |
| 8. 同种子同指令同结果 | `replayMatch` 比对状态哈希和胜负，测试通过。 |
| 9. 实时步进和快进步进 | 每帧 1 步和每帧 3 步得到同一个哈希和生命值。渲染不推进模拟，只画 `World`。 |
| 10. 1000 场 | `tests/arena/batch.test.ts` 跑完 1000 场，约 16 到 24 秒。摘要在 `docs/arena/batch/summary.json`。 |
| 11. 回放重建 | batch 测试把一场 chaser 对 idle 写成 `docs/arena/replays/sample.json`，`replayMatch` 返回 ok。 |
| 12. 非法指令、超时、篡改 | NaN 坐标被裁判拒绝。超过 15 ms 的忙等记超时。单次分配约 8e6 数字记内存故障。观察被冻结。 |

开跑前的上游回归：`tests/architecture.test.ts` 与 `tests/determinism.test.ts` 共 18 个通过。

## 1000 场（maxTicks 4500，即 45 秒）

- 场次 1000
- 左胜 800，右胜 0，平局 200
- 平均 2002.9 tick（约 20.0 秒）
- baseline chaser 对 baseline idle（都是 Orinel）：200 胜 0 负（含换边出生）
- baseline chaser Orinel 对 baseline chaser Tavrek：600 胜 0 负
- Tavrek 镜像：200 场全部平局（打满时间）

样本里一场 Orinel 对 Tavrek（seed 1001）双方伤害都超过 1900，Orinel 治疗 35，在 1347 tick 击杀。平局集中在 Tavrek 对 Tavrek：这个 baseline 的钩锁和走位打不满 45 秒的斩杀。这是 baseline 的问题，不是“Tavrek 技能不存在”。技能用例单独覆盖了钩墙、飞扑和格挡。

超时和非法在这 1000 场的样本行里是 0。策略计算时间在样本里大约 0.2 到 2 ms。

## 没有当成通过的东西

没有把 Orinel 对 Tavrek 的 600 比 0 说成两个角色已经平衡。baseline 不会搜索，也不会专门打 Tavrek 的挂墙。已知问题见 `known-issues.md`。
