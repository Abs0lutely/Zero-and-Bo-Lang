# 零和博弈 · ZERO SUM

[进入游戏](https://abs0lutely.github.io/Zero-and-Bo-Lang/) · [单文件版](https://github.com/Abs0lutely/Zero-and-Bo-Lang/raw/refs/heads/main/docs/index.html) · [部署 Cloudflare 联机后端](https://deploy.workers.cloudflare.com/?url=https://github.com/Abs0lutely/Zero-and-Bo-Lang)

简体中文策略游戏。六种玩法都支持 2～8 人，人机练习在浏览器本地运行。积分只用于教学，没有充值、交易或提现。

## 怎么玩

- 点击玩法卡片查看规则、示例和博弈知识，再选择「人机练习」或「创建房间」。
- 人机练习预置一位自适应对手。房主可在「房间成员」里调整对手、添加电脑。激进型、保守型、随机型和自适应型各有不同倾向。
- 新建联机房间使用四位数字码，开头的零也需要输入。点击房间码可复制邀请链接。
- 大厅实时展示使用同一服务器的可加入房间，点击「加入」即可入座。公开内容限于玩法、房间码、交流方式和已占座位数（含电脑）。房间满员、开始游戏或所有真人断线后自动隐藏。
- 云端房间默认公开。创建时取消「在大厅公开房间」即可隐藏，但知道或猜中四位码的人仍可加入。人机练习与 WebRTC 直连房间不在列表中。
- 开局前可切换开放聊天、仅表情或完全隔离。点击聊天中的昵称可在本机屏蔽，房主可禁言。隔离时不会向其他人展示实时提交状态。
- 每局按累计积分排名，同分并列。复盘可选择不同玩家查看统计，人机练习可打开「显示电脑策略与决策依据」，联机对局中关闭。选择「对照实验」只更改一个条件。最近 20 局保存在当前浏览器。
- 人机练习手动翻轮。联机揭晓停留 15 秒，未被接管的在场真人全员就绪即可提前继续。最后一轮也要先揭晓再结算。
- [六模式 AI 验收数据与改动明细](BALANCE.md) 可用 `npm run balance` 复现。
- 普通回合超时按规则面板所示的默认选择结算，连续两次超时交由电脑接管。贪婪时刻不点击即等待。刷新原标签可恢复身份，断线 15 秒后有其他在线真人时触发转交或接管。

| 模式 | 结算 | 对照变量 |
| --- | --- | --- |
| 贪婪时刻 | 首秒后开放，主持端最先收到的有效抢夺获得当前整数秒奖金，其他人均摊扣除，无人抢则零分 | 交流环境 |
| 暗标战争 | 全局 100 枚筹码，每轮出价均消耗，唯一最高者赢得本轮目标 | 公开目标顺序 |
| 最小唯一数 | 选最小不重复数字的人获 100 分，无唯一数则零分 | 1～20 或 1～10 |
| 三线争夺 | 分配 100 点资源，三个区域各自奖励唯一最高者 | 区域价值分布 |
| 循环克制 | 逐对计算石头剪刀布的胜负，胜负各变动 10 分 | 显示出招频率 |
| 猜心博弈 | 环形座位猜下家，猜中左侧 20 分、右侧 10 分，猜错扣 10 分，被猜者反向结算 | 左侧奖励变为 10 分 |

前三种和三线争夺的赢家收益由其他玩家均摊扣除。1 分在内部用 420 个单位表示，可对 1 至 7 个对手精确平分。每轮检查所有得分为安全整数且合计为 0。

## 联机方式

**GitHub Pages** 提供静态页面。所有运行所需的代码和图片都打包进一个 HTML。正式版已连接 [Cloudflare Worker](https://zero-and-bo-lang.bakshade.workers.dev/health)，打开游戏即可创建房间，无需配置账号或服务器。此前保存的非空自定义地址会保留。可在设置里点击「恢复默认服务器」并保存。

**可选的好友直连** 在设置中清空联机服务器并保存后使用 PeerJS 公共信令和 WebRTC，房主页面主持游戏，需要保持前台和网络连接。部分内网、浏览器策略、运营商网络或信令服务不可达会导致失败。直连模式适合熟人，房主可控制本机运行环境。房主转移时按最近一次公开快照恢复并重新开始未结束的轮次。直连下全员关闭页面后没有常驻服务器。

**Cloudflare Workers + Durable Objects** 是默认联机后端。大厅由独立的 Lobby 对象通过只读 WebSocket 推送列表变化。每个房间对应一个 SQLite 型 Durable Object，统一处理抢夺、计时和消息。通过 WebSocket 发送状态，存储房间快照，使用定时器和 alarm 推进对局，最后一名真人断线约 30 分钟后清理房间。网络延迟会影响抢夺顺序。部署前确认账号套餐、配额和费用。workers.dev 和 GitHub Pages 在中国大陆的可用性视当地网络而定。

### 可选：自行部署另一套后端

1. 可以点击顶部的部署链接，在 Cloudflare 账号中确认部署。也可以使用 Node.js 24，在仓库根目录运行以下命令。

   ```sh
   npm ci
   npx wrangler login
   npm run worker:deploy
   ```

2. 访问返回的 HTTPS 域名加上 `/health`，应看到 `{"ok":true,"protocol":1}`。
3. 打开游戏右上角「设置」，将 Worker 的 HTTPS 或 WSS 根地址填入「联机服务器」，保存。只填域名，不追加路径。房主复制的邀请链接会携带服务器地址，加入时请核实域名。无需重新打包。清空设置恢复直连。
4. 正式版地址来自 `src/session.ts` 中的 `defaultServer`。如需覆盖默认服务，构建时设置 `VITE_GAME_SERVER=wss://你的域名`。公开网页只包含服务地址。禁止将 API Token、私钥或账户密码写入网页、仓库或邀请链接。

服务端只保存随机身份的摘要。普通回合先提交含随机盐的 SHA-256 承诺，锁定后统一请求揭晓并校验。客户端不能自行指定计分或抢夺时间。每轮电脑先依据历史决定动作。公开部署适合小规模好友局，生产环境请配置防滥用限流并关注 Cloudflare 用量。请勿在聊天室发送个人敏感信息。

**自托管备选** 可用 `npm run server` 启动独立 Node WebSocket 服务，默认端口 8787，房间保存在内存。公网须通过 HTTPS 反向代理支持 WebSocket Upgrade，代理路径为 `/room/<四位数字房间码>` 和 `/lobby`。进程重启会结束房间。

## 本地开发和测试

```sh
npm ci
npm run dev
npm test
npm run build
npm run worker:build
npm run worker:dev -- --port 8899
```

另一个终端运行 `npm run test:directory` 检查房间目录和重号处理，运行 `npm run test:online`，用八个 WebSocket 客户端检验隔离、出招、积分和对照实验。可用 `GAME_URL=ws://127.0.0.1:8787 npm run test:online` 测试 Node 版。开发环境可用 `npx peerjs --port 9011 --host 127.0.0.1` 搭配 `VITE_PEER_PORT=9011 npm run dev` 运行自己的测试信令。浏览器仍需支持 WebRTC 网络连接。

## 维护和发布

- `src/game.ts` 管理规则、整数计分与电脑策略，`src/room.ts` 管理房间、行动校验与结算，`src/session.ts` 对接本地、直连和 WebSocket。
- `npm run build` 输出 `docs/index.html` 和 `docs/.nojekyll`。GitHub Pages 从 `gh-pages` 根目录发布。同步构建后，将 docs 文件夹内容推送到发布分支。在 main 分支提交构建后，可使用下方命令以保留发布分支历史。

```sh
git fetch origin gh-pages
git push origin "$(git commit-tree HEAD:docs -p origin/gh-pages -m 'Update game site')":refs/heads/gh-pages
```

测试和部署分别运行，部署前请提交最新构建。网页中的 3D 插图由 Blender 程序化建模渲染。
