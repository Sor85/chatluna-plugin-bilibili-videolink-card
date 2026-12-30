import { loggerOf } from '@chatluna/utils'
import { afterEach, describe, expect, it } from 'vitest'
import { Context } from 'cordis'
import { installNamespace } from 'chatluna/namespace'
import { Satori, Session } from '@satorijs/core'
import Routing from '@chatluna/routing'
import { Config, type Config as Settings } from '../src/config'
import { ROUTE_NAMESPACE, VideoSettings } from '../src/settings'

const cleanup: Context[] = []
afterEach(async () => { for (const ctx of cleanup.splice(0)) await ctx.fiber.dispose() })

function rule(id: string, guild: string | undefined, values: Record<string, unknown>) {
  return {
    id, enabled: true, revision: 1, createdAt: 0, updatedAt: 0,
    filter: guild === undefined ? { kind: 'true' } : { kind: 'scope', field: 'guild', values: [guild] },
    values: { [ROUTE_NAMESPACE]: values }
  }
}

async function setup(patch: Partial<Settings>, rules: unknown[]) {
  const ctx = installNamespace(new Context())
  cleanup.push(ctx)
  await ctx.plugin(Satori)
  await ctx.plugin(Routing, { rules })
  const settings = new VideoSettings(ctx, Config.parse(patch))
  if (settings.config.enableConversationSettings) await ctx.inject(['chatluna:routing'], (ctx) => settings.register(ctx))
  const bot = { ctx, platform: 'onebot', selfId: 'bot', user: { id: 'bot', name: '机器人' }, logger: loggerOf(ctx) }
  const session = (guild: string) => new Session(bot, {
    type: 'message', selfId: 'bot', platform: 'onebot', user: { id: 'user', name: '测试用户' },
    guild: { id: guild }, channel: { id: guild, type: 0 }, message: { id: `message-${guild}` }
  })
  return { ctx, settings, of: (guild: string) => settings.of(session(guild)) }
}

describe('按会话设置', () => {
  it('关闭时不注册命名空间，所有会话使用插件设置', async () => {
    const app = await setup({ outputs: ['card'], cooldown: 60 }, [rule('quiet', 'quiet', { enabled: false, outputs: ['video'] })])
    expect(app.ctx.chatluna.routing.namespace(ROUTE_NAMESPACE)).toBeUndefined()
    expect(app.of('quiet')).toMatchObject({ enabled: true, outputs: ['card'], cooldown: 60 })
  })

  it('开启时注册到插件标签页，插件设置作为未设置时的默认值', async () => {
    const app = await setup({ enableConversationSettings: true, outputs: ['card'], showLink: true, idPreference: 'av' }, [])
    const decl = app.ctx.chatluna.routing.namespace(ROUTE_NAMESPACE)
    expect(decl).toMatchObject({ tab: 'rules.plugins', applies: 'live' })
    expect(decl?.schema.meta.label).toBe('B 站视频卡片')
    const defaults = decl?.schema.parse({})
    expect(defaults).toMatchObject({ enabled: true, outputs: ['card'], showLink: true, idPreference: 'av', cooldown: 180 })
    for (const key of ['enableConversationSettings', 'maxFileSize', 'bufferDelay', 'queueLimit', 'requestTimeout', 'userAgent', 'debug'])
      expect(defaults).not.toHaveProperty(key)
    for (const group of decl?.schema.list ?? []) {
      for (const field of Object.values(group.dict ?? {})) {
        expect(field.meta.label).toBeTruthy()
        expect(field.meta.description).toBeTruthy()
      }
    }
    await app.ctx.fiber.dispose()
    expect(app.ctx.get('chatluna:routing')?.namespace(ROUTE_NAMESPACE)).toBeUndefined()
  })

  it('群规则覆盖全局规则，未匹配的群沿用全局值，进程级字段不受规则影响', async () => {
    const app = await setup({ enableConversationSettings: true, outputs: ['card', 'video'], maxFileSize: 20 }, [
      rule('global', undefined, { cooldown: 30 }),
      rule('quiet', 'quiet', { enabled: false }),
      rule('cards', 'cards', { outputs: ['card'], showLink: true })
    ])
    expect(app.of('group')).toMatchObject({ enabled: true, outputs: ['card', 'video'], cooldown: 30, maxFileSize: 20 })
    expect(app.of('quiet')).toMatchObject({ enabled: false, cooldown: 30 })
    expect(app.of('cards')).toMatchObject({ outputs: ['card'], showLink: true, idPreference: 'bv', cooldown: 30, maxFileSize: 20 })
  })

  it('插件设置开启附带链接时，规则只改编号或关闭链接都按规则生效', async () => {
    const app = await setup({ enableConversationSettings: true, showLink: true, idPreference: 'av' }, [
      rule('bv', 'bv', { idPreference: 'bv' }),
      rule('plain', 'plain', { showLink: false })
    ])
    expect(app.of('group')).toMatchObject({ showLink: true, idPreference: 'av' })
    expect(app.of('bv')).toMatchObject({ showLink: true, idPreference: 'bv' })
    expect(app.of('plain')).toMatchObject({ showLink: false })
  })

  it('开启但缺少路由服务时只用插件设置', async () => {
    const ctx = installNamespace(new Context())
    cleanup.push(ctx)
    await ctx.plugin(Satori)
    const config = Config.parse({ enableConversationSettings: true, outputs: ['link'] })
    const bot = { ctx, platform: 'onebot', selfId: 'bot', user: { id: 'bot' }, logger: loggerOf(ctx) }
    const session = new Session(bot, { type: 'message', selfId: 'bot', platform: 'onebot', guild: { id: 'g' }, channel: { id: 'g', type: 0 } })
    expect(new VideoSettings(ctx, config).of(session)).toBe(config)
  })
})
