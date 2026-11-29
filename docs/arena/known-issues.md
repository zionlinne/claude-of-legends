# 已知问题

## 模拟和规格

- 近战普攻的 bin 里有 `missileSpeed` 467，但没有 `mMissileSpec`。普攻在前摇结束时结算，不发射一枚 467 速度的子弹。远程才会用那个速度。
- Tavrek W 的 bin 带 missileSpeed 1750。技能是 0.75 秒后的锥形，不是飞过去的导弹，所以没有用 1750 做命中。
- Tavrek R 的 tether missileSpeed 是 1200。扑击时长跟 Wiki 的 0.5 秒，不跟 1200 换算。
- Orinel W 射程用 750（bin 与 Data Dragon）。Wiki 写 900。
- 标记识别半径用 1100（bin）。Wiki 写 1200。
- 标记移速衰减用 Wiki 的 1.85 秒。bin 另有一条 2.0 秒的持续时间。
- 飞扑击退 300 码不在 bin 里，是显式配置。
- 默认等级是 1。护盾是 10% 最大生命，二段 Q 的真实伤害比例是 40%。满级曲线在规格里，把 `level` 调到 16 会走到 100%。
- 额外攻击力用“配置攻击力减公开基础攻击力”。120 攻击力对 Orinel 只有 54 点额外攻击力。若希望比率吃满 120，改角色的 `baseAd` 或共用攻击力。

## Baseline 和平衡

- `baseline-chaser` 对 `baseline-idle` 能赢。Orinel 的 chaser 对 Tavrek 的 chaser 在这 1000 场里是 600 比 0。Tavrek 镜像 200 场打满 45 秒平局。baseline 只是把技能朝敌人按，不会找墙后的角度，也不搜索。不要把这个胜率当成角色强度结论。
- 没有官方选手，也没有写死的反制连招。

## 裁判和外部语言

- 内存限制是一次 `decide` 前后的堆增量，不是操作系统沙箱。对手可以在调用之间留着大数组。
- Python 接口是行协议和 `scripts/arena_policy.mjs` 示例。`runMatch` 不会自己拉起子进程。要接入的话，在宿主里读子进程的 stdout，再把动作交给 `Judge.submit`。
- 人类点击也走 20 ms 延迟。100 Hz 下是 2 步，手感上很短，但和 bot 是同一条规则。

## 客户端

- 画面是几何图形，不是模型。Three.js 的 MOBA 客户端还在，这页不用它。
- 回放时间轴播放的是上一场人机。没有单独的文件选择器。样本文件在 `docs/arena/replays/sample.json`。
- 没有账号、匹配队列或排行榜。

## 还没做

- 小兵波、更复杂的地形、团战。接口在 `src/sim/arena/extensions.ts`，`active` 为 false。
- 法力、等级成长、装备、金钱、防御塔、补刀。竞技场里没有这些。原来的 5v5 仍然有，而且没有改成 100 Hz。
