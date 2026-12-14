# 力记 · 个人健身记录 PWA

## 1. 默认假设

1. 日期保存为设备本地日历日期，周一为一周的起点。同一天可以记录多次训练。
2. 重量统一以 kg 存储，kg/lb 切换只改变显示和录入单位。腰围使用 cm。
3. 正式、递减、力竭、超级组默认计入容量，热身组默认排除。每组可单独覆盖，切换组类型会恢复该类型的默认设置。
4. 自重动作使用该训练日期及之前最近的体重，按组保存体重和系数。可以在组详情补填体重。系数留空或体重缺失时累计次数。
5. 周训练频率按有至少一组正次数的训练计数。同日多次分别计数，连续训练按天计数。今天还没训练时，连练截至昨天。
6. 云端使用 Supabase 邮箱密码登录。个人项目由管理员预先创建自己的账号，可以关闭公开注册。PIN 保存在本设备。
7. Codex 示例工作区和个人工作区各自独立。应用在生产地址默认进入空白个人工作区。

## 2. MVP 与页面流程

| 页面 | 主要流程 |
| --- | --- |
| 今日训练 | 选日期 → 新增训练 → 搜索或选最近动作 → 调整重量、次数、RPE、RIR → 复制上组或启动休息计时。修改自动保存 |
| 日历 | 切换月份 → 查看每天的部位色块、总容量、时长和 PR → 编辑某次训练或补录 |
| 动作库与趋势 | 筛选肌群、器械或名称 → 查看动作记录、e1RM、容量趋势、同重量次数和 PR → 自定义动作 |
| 统计 | 切换周/月 → 查看频率、容量分布、连续天数、近期 PR → 添加训练频率或动作重量目标 |
| 模板 | 编辑内置推拉腿、全身 A/B 或自建模板 → 选日期套用 → 进入训练记录；也可复制最近一次训练 |
| 身体指标 | 由统计或设置进入 → 记录或编辑体重、体脂、腰围 → 查看各自趋势 |
| 设置 | 选主题、单位、默认休息和 RPE → 管理 PIN、备份和登录 → 查看同步与安装状态 |

组容量为计入组的有效重量乘次数。动作容量为当前训练中该动作的计入组之和。全场容量为各动作容量之和。自重有效重量使用体重快照乘系数快照。PR 依照日期、创建时间及 ID 排序，第一次正值和严格超过历史值才记为 PR。同一场训练的同类 PR 保留该场最高值，同重量次数 PR 则按动作和重量分别计数。最高重量、e1RM 和同重量次数均使用计入容量、且次数大于零的组。e1RM 使用 Epley，公式为 `重量 × (1 + 次数 / 30)`，仅作趋势参考。

## 3. 文件树

```text
iron-log/
├── .env.example
├── .gitignore
├── README.md
├── index.html
├── package.json
├── package-lock.json
├── tsconfig.json
├── vercel.json
├── vite.config.ts
├── public/
│   ├── icons/{apple-touch-icon,icon-192,icon-512,maskable-512}.png
│   └── images/training.jpg
├── scripts/
│   └── codex-preview.mjs
├── src/
│   ├── App.tsx
│   ├── ctx.ts
│   ├── main.tsx
│   ├── style.css
│   ├── types.ts
│   ├── components/{Trend,Trend.preview,ui}.tsx
│   ├── lib/{backup,db,pin,stats,supabase,supabase.preview}.ts
│   └── pages/{Body,Calendar,Exercises,Settings,Stats,Templates,Today}.tsx
├── supabase/
│   ├── schema.sql
│   └── queries.sql
└── tests/
    ├── domain.test.ts
    ├── sql.test.ts
    └── smoke.mjs
```

## 4. 数据库与同步

[schema.sql](supabase/schema.sql) 可在新的 Supabase 项目一次执行。它创建八张表、复合主外键、唯一约束、索引、RLS、冲突合并 RPC 和统计视图。[queries.sql](supabase/queries.sql) 给出容量、动作 PR、日历、周/月和肌群统计查询。查询文件中的 `:参数` 替换为绑定值或经过正确引用的 SQL 参数。

前端通过 Dexie 保存后立刻刷新，不需要等待网络。登录设备与云端以表顺序同步父记录和关联记录。同步以 `updated_at` 判定新旧，同一时间戳的删除标记优先，其他平局保留先入库的云端值。RPC 在 PostgreSQL 内检查版本，本地应用远端值前也会再读一次当前版本。登录、回到在线、记录变化时触发同步。停留在前台时会每隔约 20 秒检查远端。合并访客数据需要在设置中显式确认。

## 5. 前端完整源码

源码在 [src](src)。[types.ts](src/types.ts) 定义表字段，[db.ts](src/lib/db.ts) 负责 Dexie 和本地操作，[supabase.ts](src/lib/supabase.ts) 负责 Auth 客户端和同步，[stats.ts](src/lib/stats.ts) 计算容量、PR、日历和连续训练，[backup.ts](src/lib/backup.ts) 实现备份校验与恢复。各页面位于 [pages](src/pages)。[vite.config.ts](vite.config.ts) 生成 manifest 和 service worker，预缓存应用壳、脚本、样式、安装图标和首页照片。默认情况下 API 请求不进入离线缓存。

### JSON 备份格式

```json
{
  "format": "iron-log",
  "version": 1,
  "exported_at": "2026-12-14T10:00:00.000Z",
  "data": {
    "exercises": [],
    "workouts": [],
    "workout_sets": [],
    "templates": [],
    "template_items": [],
    "body_metrics": [],
    "goals": [],
    "settings": []
  }
}
```

导出会带上八张表的实际记录和删除标记。导入只接受版本 1，文件上限 32 MB，每表上限 100,000 行。表内 ID 必须唯一，记录只能属于同一原始账户。校验 UUID、真实本地日期、UTC 时间戳及先后顺序、枚举、数值上下限、字符串长度、设置单例和外键。可空字段使用 JSON 的 `null`。恢复时重绑当前账户，使用单个 IndexedDB 事务替换记录。现有而备份缺失的行会写入删除标记。导入前需要二次确认。CSV 使用 UTF-8 BOM，包含有效训练组、固定 kg 单位和体重快照，供表格查看。

## 6. 环境变量与本地运行

Node.js 22 或更新版本。

```powershell
npm.cmd ci
npm.cmd run dev
```

打开 [示例工作区](http://127.0.0.1:4173/?demo=1) 或 [空白个人工作区](http://127.0.0.1:4173/?demo=0)。开发服务器提供实时编辑。要测试安装和离线缓存，在停止开发服务器后运行生产预览。

```powershell
npm.cmd run build
npm.cmd run preview
```

不配置环境变量即可在个人工作区离线记录。云同步需要将 [.env.example](.env.example) 复制为 `.env.local`，填入项目 URL 和 Publishable key。旧版 anon key 也可填在同一个变量。网页端只需这两个配置。

## 7. Vercel + Supabase 部署

1. 创建 Supabase 项目。在 SQL Editor 一次执行 [schema.sql](supabase/schema.sql)。应用表和视图由 RLS 按登录用户隔离。 [Supabase RLS 文档](https://supabase.com/docs/guides/database/postgres/row-level-security)
2. 在 Authentication → Users 创建自己的邮箱与密码账户，并确认邮箱。在用户只由 Dashboard 创建的个人项目中关闭公开注册。应用通过密码登录。 [Supabase Auth 文档](https://supabase.com/docs/reference/javascript/auth-signinwithpassword)
3. 将项目源码推到自己的仓库并导入 Vercel，选择 Vite。根目录指向 `iron-log` 所在目录，Node.js 选 22 或以上，构建命令 `npm run build`，输出目录 `dist`。添加 `VITE_SUPABASE_URL`、`VITE_SUPABASE_PUBLISHABLE_KEY` 后部署。 [Vercel 的 Vite 部署文档](https://vercel.com/docs/frameworks/frontend/vite)
4. 通过 Vercel 的 HTTPS 地址打开站点，在「设置 → 云同步」用同一 Supabase 账号登录。已有访客记录可先导出备份，再点击合并本机访客记录。
5. iPhone Safari 使用「分享 → 添加到主屏幕」，如有「作为网页 App 打开」选项，请开启。首次在线完整打开一次，之后可用飞行模式验证本地记录和应用壳。 [Apple iPhone 使用手册](https://support.apple.com/en-az/guide/iphone/iph42ab2f3a7/ios)

## 8. 验收和测试

`npm test` 执行 IndexedDB 业务与恢复、PostgreSQL 视图和 RLS 回归测试。浏览器验收脚本使用 `node tests/smoke.mjs`，默认以 Windows Edge 访问运行中的生产预览。可通过 `IRON_BROWSER` 指定 Chromium 系浏览器路径，或通过 `IRON_URL` 指定预览网址。

| 真机步骤 | 预期 |
| --- | --- |
| 在 iPhone Safari 打开、滚动、旋转，再添加到主屏幕 | 刘海、底部手势区和软键盘有足够空间，底栏和主要按钮可触达 |
| 建立一组 40 kg × 10 热身，再记录 60 kg × 8 两组 | 表头容量 960 kg。切换 lb 后容量换算显示，切回 kg 仍为 960 |
| 录入数字、点重量加减两次、复制上组 | 显示小数键盘，次数显示数字键盘，加减账面一致，复制后开始休息计时 |
| 自重组设 70 kg、系数 0.65、10 次，再改今天的体重记录 | 该组容量保持 455 kg。无系数动作显示次数 |
| 查询动作趋势和 PR | 60 kg × 8 的 e1RM 为 76 kg。同重量新增 9 次后独立刷新次数 PR |
| 临近午夜补录，选择周日、周一和跨月日期 | 日期始终按输入显示，周一切换统计周，月历色块与训练内容一致 |
| 先取消删除，再确认删除 | 取消保留原数据，确认后各页面和同步视图移除该记录 |
| JSON 导出、导入坏文件、恢复正确文件，CSV 用表格打开 | 坏文件有错误且原数据保留；恢复前确认；CSV 可识别中文 |
| 开启 PIN，关闭后再打开，分别输错和输入正确 PIN | 记录内容锁定；多次错误短暂限流；正确时解锁 |
| 在线加载一次后开启飞行模式，记一组并完全关闭再打开 | 单机数据能重新打开，显示离线状态 |
| 两台设备登录同一账号，交替离线编辑或删除，同步后刷新 | 普通改动可恢复，冲突按时间戳，删除记录保留标记 |
| 在 320–430 CSS px 检查日历和趋势图 | 页面不横向溢出，窄屏训练表可在表格内部横向滑动 |

## 9. 限制与扩展

- 账号凭据、两台 iPhone 和实际的 Vercel/Supabase 项目需要在真实部署环境验收。Codex 内嵌使用会话内存、轻量趋势图和独立示例，关闭或重载后可重新试用。浏览器预览使用 IndexedDB，可验证离线和 PIN。
- PIN 是界面锁，浏览器存储仍保留可被具备本机权限的人访问的原始数据。系统清除站点数据时，本地未同步内容需要从 JSON 找回。
- 多设备使用客户端时钟解决同一行的冲突。后台期间不会自动同步，回到应用并联网后继续。同步当前按分页读取全量行，适合个人规模。
- 递减、力竭、超级组作为组标签管理。有氧沿用次数记录。可进一步扩展为关联超级组、时距有氧、增量同步和 Passkey。
- 首页照片由内置图像生成工具生成，保存于 [training.jpg](public/images/training.jpg)。

> Photorealistic editorial sports photograph for a premium personal lifting log website hero, panoramic horizontal composition 3:1. Dark moody industrial weightlifting gym, close shot of a powerful adult man's chalked forearm and hands gripping a heavy Olympic barbell at floor level, his dark sleeveless clothing and torso only partly seen, no face needed. The lifter and clearly recognizable black barbell plates occupy only the rightmost 50% of the wide composition. Left half is subdued empty near-black charcoal gym atmosphere to place white UI text later. Warm amber rim light from upper right across skin and plate edges, strong cinematic contrast, large metal window grid very soft in background, genuine practical gym scene, restrained gritty realism, premium magazine image, muted earth tones, no lettering, no logos, no watermark.
