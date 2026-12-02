# tests 说明

适用范围：`tests/`。同时遵守根 `AGENTS.md`；实现边界见 `src/AGENTS.md`，验收脚本见 `scripts/AGENTS.md`。

- vitest、tsc 和构建必须在 v2 副本执行，不在独立源码安装依赖。
- 单测覆盖配置、输入/短链安全、官方 API 规范化、分 P、下载限额、超时/卸载、去重/缓冲/过滤、等待提示与发送失败。测试服务通过显式依赖注入，不全局 mock 网络。
- 按会话设置：`routing.test.ts` 加载真实 `@chatluna/routing` 与 Satori 服务，覆盖开关关闭不注册且忽略规则、开启时命名空间注册/卸载及默认值、群规则覆盖、链接编号继承与缺少路由服务的回退；`config-form.test.tsx` 用宿主 SchemaForm 渲染整个插件 `Config`（jsdom），断言开关两种状态下的可见分组与每组单一标题；`contracts.test.ts` 断言默认关闭且切换开关不丢失取值。
- 图片测试加载真实 `chatluna-plugin-takumi` 服务生成 PNG，断言格式、尺寸以及远程图片只经 B 站客户端下载；实体解码由 takumi 插件自己测试。端到端通过独立 onebot-sandbox 空间验证真实回复。
- 守卫检查每个分层 AGENTS 已登记且清单路径存在、UI 双语 key 对齐、配置控件契约一致。翻译测试通过与宿主相同的 `@cordisjs/unyaml/vite` 加载实际 YAML，验证扁平键、字符串值及控件使用的标题/说明，不能仅比较源码中的分组名。
- 不提交令牌、下载视频、临时测试页面或运行环境配置。
