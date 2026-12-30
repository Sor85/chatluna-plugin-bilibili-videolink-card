import type { Context } from 'cordis'
import { httpFetch, loggerOf } from '@chatluna/utils'
import { identityOf, routeOf } from '@chatluna/satori'
import type {} from 'koishi'
import type {} from '@chatluna/chat'
import type {} from '@chatluna/ui-server'
import type {} from '@chatluna/storage-files'
import type {} from '@cordisjs/http'
import type {} from 'chatluna-plugin-takumi'
import { Config } from './config'
import { extractTargets } from './links'
import { BilibiliClient } from './network'
import { CardRenderer } from './card'
import { VideoQueue } from './queue'
import { bufferedVideoEncoder } from './media'
import { VideoSettings } from './settings'

export const name = 'chatluna-bilibili-videolink-card'
export { Config }
export const inject = ['koishi', 'std:http', 'chat', 'chatluna:storage', 'takumi']

export function apply(ctx: Context, config: Config) {
  ctx.inject(['chatluna:webui'], (ctx) => {
    ctx.chatluna.webui.addEntry({ baseUrl: import.meta.url, source: '../client/index.ts', bundle: '../dist/client.js' })
  })
  const settings = new VideoSettings(ctx, config)
  // With 按会话设置 on, conversation-level fields move to 对话设置 → 插件; otherwise the plugin config holds them.
  if (config.enableConversationSettings) ctx.inject(['chatluna:routing'], (ctx) => settings.register(ctx))
  else if (!config.enabled) return
  const lifetime = new AbortController()
  ctx.chat.encoder('onebot', bufferedVideoEncoder(
    (id) => ctx.chatluna.storage.readFile(id), config.maxFileSize * 1024 * 1024, lifetime.signal
  ))
  const client = new BilibiliClient(config, httpFetch(ctx.std.http), lifetime.signal, loggerOf(ctx))
  const renderer = new CardRenderer(ctx.takumi, client, lifetime.signal)
  const queue = new VideoQueue(config, client, renderer, loggerOf(ctx), lifetime.signal)
  ctx.effect(() => () => {
    lifetime.abort()
    queue.dispose()
  })
  ctx.on('attach', (session) => {
    if (!session.elements || session.userId === session.selfId || session.event.user?.isBot) return
    const current = settings.of(session)
    if (!current.enabled) return
    const targets = extractTargets(session.elements, current)
    if (!targets.length) return
    const route = routeOf(identityOf(session))
    queue.enqueue(targets, {
      scope: route.id,
      platform: session.platform,
      botId: session.selfId,
      botName: session.bot.user?.name ?? session.selfId,
      send: async (content) => (await ctx.chat.send(route, content)).messageIds,
      recall: (id) => ctx.chat.recall(route, id, { notice: false })
    }, current)
  })
}
