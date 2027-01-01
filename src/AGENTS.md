# src 说明

适用范围：`src/`。同时遵守根 `AGENTS.md`；客户端见 `client/AGENTS.md`，测试见 `tests/AGENTS.md`。

- 配置分两处，同一字段只出现在一处：只影响单个对话行为的字段（`RouteSettings`：启用、输出、等待提示、合并转发、失败提示、网页链接与编号、下载方式、时长范围与受限处理、解析来源与每条上限、重复间隔、受限提示文案）是会话级；视频大小上限（媒体编码器与下载共用）、缓冲、队列上限、超时、User-Agent、调试是进程级，始终留在插件 `Config`。新增字段先按此归类。
- `enableConversationSettings`（「按会话设置」，默认关闭，位于基础设置组）决定会话级字段的位置：关闭时显示在插件设置，所有会话使用插件设置，不注册路由命名空间、不读取规则，`enabled` 关闭时直接不监听；开启时 `routeSchema` 以 `ctx.chatluna.routing.define('bilibili-videolink-card', { applies: 'live', ui: { tab: 'rules.plugins' } })` 注册到「对话设置 → 插件」，插件设置中的同名取值作为命名空间默认值，不自动写入规则，监听器始终注册、按会话判断 `enabled`。关闭开关后规则中已保存的值由宿主保留，重新开启即恢复。
- 插件 `Config` 中每个会话级组由 `pluginGroup` 生成按开关取分支的 union：`false` 分支显示该组（标题与折叠只在此声明一次，开关标记与组内字段放在同一个 `Schema.object`），`true` 分支同一批字段各自 `.hidden()`；分支本身不能 `.hidden()`，否则宿主表单选分支前会丢弃它而退回显示全部分支。`idPreference` 依赖 `showLink`，单独写成三分支 union，开启开关时同样隐藏保留。`routeSchema` 中链接分支在默认 `showLink` 为真时不能 `required`，否则未设置 `showLink` 的规则会丢失编号。切换开关不丢失取值。
- `settings.ts` 的 `VideoSettings.of(session)` 是会话取值的唯一入口：开关开启且 `routing` 服务存在时用 `routing.resolve(routing.matchInput(session))` 读取命名空间值，否则返回插件配置；每条消息在 `attach` 时读取，不在注册时缓存。`RuleValueMap` 用模块增强声明，不用类型断言。队列每个任务携带自己的会话设置，队列上限、缓冲与调试日志仍取插件配置。
- 入口仅装配 Config、依赖与生命周期。监听宿主 Koishi 兼容服务的 `attach` 事件：已通过用户/群过滤，不受 AI 是否应答影响，不消费后续消息；只借用宿主适配层，不加载旧版插件。
- 发送通过 `ctx.chat.send`，撤回通过 `ctx.chat.recall`；空 messageIds 是发送失败。使用当前消息的 route，不接受用户参数指定发送目标。
- `media.ts` 为本插件标记的已下载 OneBot 视频注册原生 `chat.encoder`：用 `@chatluna/storage-files/ref` 的 `fileBytes` 读取宿主已解析文件的受限字节并保持 data URI，避免宿主默认 5 MiB 阈值把较大媒体变成协议端无法访问的 file://。不接管其他插件媒体、不修改宿主全局媒体配置。
- 链接支持 BV/AV、视频完整链接、b23.tv 与 bili22/23/33/2233.cn 短链、JSON 分享卡片；保留分 P。引用和合并转发内容不递归触发。
- 仅访问 B 站官方 API 与受信 CDN；短链重定向每跳检查 HTTPS 和域名，保留原短链域名，限制跳数。下载逐块检查大小，不能只信 Content-Length；请求同时响应总超时与卸载取消。
- 视频从官方 playurl 获取单段 MP4。不伪造 DASH 无声视频为完整视频，不发送付费或需要权限的内容。附加信息或图片失败可降级，失败原因记录但不记录 Cookie、媒体正文和签名直链。
- 每条消息独立上限，队列串行且有界；缓冲以第一条消息计时，持续输入不无限推迟。去重按平台、机器人、频道、视频与分 P，只在成功处理后记入，过期清理。
- 卡片保留封面、标题、在线人数、标签、五项统计、UP 主、简介、弹幕和热门评论。渲染交给必需服务 `takumi`（`chatluna-plugin-takumi`），本插件不直接依赖 `@takumi-rs/*` 或字体包；用户文本 HTML 转义，远程图片只经 `BilibiliClient.image` 校验并限额后作为 `fetch` 交给服务，长文本显式截断。
- 卡片版式以旧版插件为准（`cardHtml`）：封面底部渐变显示时长，在线人数带图标并固定在标题行右侧，统计项只显示填充式图标与数字，评论显示日期、时分秒（Asia/Shanghai）和点赞图标。
- 仅输出图片时不请求视频流。视频时长/大小受限时按配置保留卡片及提示；等待消息无论成功、失败或过滤都在 finally 撤回。
