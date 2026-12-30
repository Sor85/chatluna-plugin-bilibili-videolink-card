import type { Context } from 'cordis'
import type { Session } from '@satorijs/core'
import type { Schema } from '@chatluna/schema'
import type {} from '@chatluna/routing'
import { isPlainObject } from '@chatluna/utils/object'
import { type Config, type RouteSettings, routeSchema } from './config'

export const ROUTE_NAMESPACE = 'bilibili-videolink-card'

/**
 * Per-conversation settings: with 按会话设置 on, the routing rules' namespace over the plugin config, whose
 * conversation fields act as the namespace defaults; with it off, the plugin config alone for every conversation.
 */
export class VideoSettings {
  readonly schema: Schema<RouteSettings>

  constructor(private ctx: Context, readonly config: Config) {
    this.schema = routeSchema(config)
  }

  /** Shows the namespace under 对话设置 → 插件; the owner's disposal removes it. */
  register(ctx: Context) {
    ctx.chatluna.routing.define(ROUTE_NAMESPACE, {
      schema: this.schema.label('B 站视频卡片'),
      applies: 'live',
      ui: { tab: 'rules.plugins' }
    })
  }

  /** The settings in effect for a platform message, read per message so rule edits apply at once. */
  of(session: Session): Config {
    // Rules only apply while 按会话设置 is on; values saved meanwhile stay in the rules for when it is turned back on.
    const routing = this.config.enableConversationSettings ? this.ctx.get('chatluna:routing') : undefined
    if (!routing) return this.config
    // `get` throws while the namespace is unregistered; read `values` so that window falls back to the plugin config.
    const values = routing.resolve(routing.matchInput(session)).values[ROUTE_NAMESPACE]
    return { ...this.config, ...this.schema.parse(structuredClone(isPlainObject(values) ? values : {})) }
  }
}

declare module '@chatluna/routing' {
  interface RuleValueMap {
    'bilibili-videolink-card': Partial<RouteSettings> | undefined
  }
}
