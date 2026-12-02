import { Schema } from '@chatluna/schema'

export type Output = 'card' | 'video' | 'link' | 'log'
export type FilterAction = 'card' | 'notice' | 'silent'

/** 只影响单个对话行为的字段，开启「按会话设置」后由对话设置按会话覆盖。 */
export interface RouteSettings {
  enabled: boolean
  outputs: Output[]
  waitTip: string
  forward: boolean
  showError: boolean
  showLink: boolean
  /** 只在 showLink 开启时由表单显示和解析，缺省按 BV 号处理。 */
  idPreference?: 'bv' | 'av'
  downloadVideo: boolean
  minDuration: number
  maxDuration: number
  filterAction: FilterAction
  parseLinks: boolean
  parseShares: boolean
  parseIds: boolean
  parseLimit: number
  shortTip: string
  longTip: string
  sizeTip: string
  cooldown: number
}

/** 进程级字段：媒体编码器、队列与网络客户端全局共用，始终留在插件设置。 */
export interface Config extends RouteSettings {
  enableConversationSettings: boolean
  maxFileSize: number
  bufferDelay: number
  queueLimit: number
  requestTimeout: number
  downloadTimeout: number
  userAgent: string
  debug: boolean
}

export const defaultRouteSettings: RouteSettings = {
  enabled: true,
  outputs: ['card', 'video'],
  waitTip: '',
  forward: false,
  showError: false,
  showLink: false,
  downloadVideo: true,
  minDuration: 0,
  maxDuration: 25,
  filterAction: 'card',
  parseLinks: true,
  parseShares: true,
  parseIds: true,
  parseLimit: 3,
  shortTip: '视频时长低于解析下限',
  longTip: '视频时长超过解析上限',
  sizeTip: '视频大小超过发送上限',
  cooldown: 180
}

/** 会话级分组；默认值由调用方给出，开启「按会话设置」后插件设置中的取值作为对话设置未设置时的默认值。 */
function routeGroups(d: RouteSettings) {
  return {
    output: Schema.object({
      enabled: Schema.boolean().label('启用解析').description('关闭后不解析消息中的视频链接').default(d.enabled),
      outputs: Schema.array(Schema.union([
        Schema.const('card').description('图片卡片'),
        Schema.const('video').description('视频'),
        Schema.const('link').description('视频直链'),
        Schema.const('log').description('解析日志')
      ])).role('bilibili-videolink-card:outputs').label('输出内容')
        .description('每个视频发送的内容，可多选；未选择时不解析').default([...d.outputs]),
      waitTip: Schema.string().label('等待提示').description('处理期间发送，结束后撤回；留空不发送').default(d.waitTip)
    }).description('解析与输出'),
    message: Schema.object({
      forward: Schema.boolean().label('合并转发').description('仅 OneBot 生效，其他平台按顺序发送').default(d.forward),
      showError: Schema.boolean().label('发送失败提示').description('卡片生成或视频流获取失败时发送说明').default(d.showError),
      showLink: Schema.boolean().label('附带视频网页链接').description('附在图片卡片后，可能触发其他机器人的解析').default(d.showLink)
    }).description('消息与卡片'),
    idPreference: Schema.union([Schema.const('bv').description('BV 号'), Schema.const('av').description('AV 号')])
      .role('radio').label('网页链接编号').description('附带网页链接使用的视频编号').default(d.idPreference ?? 'bv'),
    video: Schema.object({
      downloadVideo: Schema.boolean().label('下载后发送').description('关闭时发送远程 MP4 地址，协议端可能因防盗链而发送失败').default(d.downloadVideo),
      minDuration: Schema.number().min(0).label('最小时长（分钟）').description('短于此时长的视频按受限处理').default(d.minDuration),
      maxDuration: Schema.number().min(0).label('最大时长（分钟）').description('0 表示不限制').default(d.maxDuration),
      filterAction: Schema.union([
        Schema.const('card').description('发送已选图片卡片及提示'),
        Schema.const('notice').description('仅发送提示'),
        Schema.const('silent').description('不发送任何内容')
      ]).role('radio').label('时长或大小受限时').description('视频时长或大小超出限制时的处理方式').default(d.filterAction)
    }).description('视频发送'),
    scope: Schema.object({
      parseLinks: Schema.boolean().label('文本链接').description('视频网页链接与 b23.tv 等短链').default(d.parseLinks),
      parseShares: Schema.boolean().label('分享卡片').description('QQ 小程序等 JSON 分享卡片').default(d.parseShares),
      parseIds: Schema.boolean().label('独立 BV / AV 号').description('以空白或标点分隔的视频编号').default(d.parseIds),
      parseLimit: Schema.number().min(1).max(10).step(1).label('单条消息最多解析视频数')
        .description('一条消息包含多个视频时只处理前几个，其余忽略').default(d.parseLimit),
      cooldown: Schema.number().min(0).max(86400).label('重复视频间隔（秒）')
        .description('按机器人、频道、视频及分 P 去重，0 表示不限制').default(d.cooldown)
    }).description('解析范围与去重').collapse(),
    tips: Schema.object({
      shortTip: Schema.string().label('时长不足').description('视频短于最小时长时发送').default(d.shortTip),
      longTip: Schema.string().label('时长超限').description('视频超过最大时长时发送').default(d.longTip),
      sizeTip: Schema.string().label('大小超限').description('视频超过大小上限时发送').default(d.sizeTip)
    }).description('受限提示文案').collapse()
  }
}

/** 对话设置「插件」标签页的会话级 Schema。 */
export function routeSchema(defaults: RouteSettings): Schema<RouteSettings> {
  const g = routeGroups(defaults)
  return Schema.intersect([
    g.output,
    g.message,
    // A rule that leaves showLink unset inherits the default, so the link branch must match an empty value when it is on.
    Schema.union([
      Schema.object({ showLink: defaults.showLink ? Schema.const(true) : Schema.const(true).required(), idPreference: g.idPreference }),
      Schema.object({})
    ]),
    g.video,
    g.scope,
    g.tips
  ])
}

/**
 * 会话级分组在插件设置中的位置：关闭「按会话设置」时作为全局取值显示；开启后只隐藏字段，作为对话设置未设置时的默认值。
 * 两个分支共用同一批字段，切换开关不丢失取值；分支本身不能 hidden，否则宿主表单选分支前会丢弃它而退回显示全部分支。
 */
function pluginGroup(group: Schema): Schema {
  const fields = Object.entries(group.dict ?? {})
  // The switch tag joins the group's own object, so the group keeps a single heading and its collapse state.
  const shown = Schema.object({ enableConversationSettings: Schema.const(false), ...Object.fromEntries(fields) })
    .description(String(group.meta.description))
  return Schema.union([
    group.meta.collapse ? shown.collapse() : shown,
    Schema.object({
      enableConversationSettings: Schema.const(true).required(),
      ...Object.fromEntries(fields.map(([key, field]) => [key, field.hidden()]))
    })
  ])
}

const route = routeGroups(defaultRouteSettings)

export const Config: Schema<Config> = Schema.intersect([
  Schema.object({
    enableConversationSettings: Schema.boolean().label('按会话设置')
      .description('开启后，解析、输出、卡片与视频发送等会话级设置移至「对话设置 → 插件 → B 站视频卡片」，会话规则优先，插件设置中的取值作为未设置时的默认值；关闭时所有会话使用插件设置')
      .default(false)
  }).description('基础设置'),
  pluginGroup(route.output),
  pluginGroup(route.message),
  Schema.union([
    Schema.object({ enableConversationSettings: Schema.const(false), showLink: Schema.const(true).required(), idPreference: route.idPreference }),
    // With 按会话设置 on, keep a saved value hidden so turning it back off restores it.
    Schema.object({ enableConversationSettings: Schema.const(true).required(), idPreference: route.idPreference.hidden() }),
    Schema.object({})
  ]),
  pluginGroup(route.video),
  pluginGroup(route.scope),
  pluginGroup(route.tips),
  Schema.object({
    maxFileSize: Schema.number().min(1).max(200).label('视频大小上限（MiB）')
      .description('下载时同时检查响应头和实际字节数；远程发送时由协议端限制').default(50),
    bufferDelay: Schema.number().min(0).max(30).label('消息缓冲（秒）')
      .description('从第一条消息开始计时，结束后串行处理').default(5),
    queueLimit: Schema.number().min(1).max(256).step(1).label('待处理消息上限').description('超出时新消息不再解析').default(64)
  }).description('下载与队列').collapse(),
  Schema.object({
    requestTimeout: Schema.number().min(1).max(120).label('API 请求超时（秒）').default(15),
    downloadTimeout: Schema.number().min(1).max(300).label('视频下载超时（秒）').default(120),
    userAgent: Schema.string().label('User-Agent').default('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'),
    debug: Schema.boolean().label('调试日志').description('记录任务状态，不记录媒体正文或签名视频地址').default(false)
  }).description('网络与调试').collapse()
])
