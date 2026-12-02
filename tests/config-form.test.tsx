// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { SchemaForm } from '@chatluna/ui-schema-form/client'
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest'
import { Config } from '../src/config'

vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
vi.stubGlobal('ResizeObserver', class {
  observe() {}
  unobserve() {}
  disconnect() {}
})
afterAll(() => vi.unstubAllGlobals())

let root: Root | undefined
let container: HTMLDivElement

afterEach(async () => {
  await act(async () => root?.unmount())
  root = undefined
  container?.remove()
})

/** The plugin settings page as the host renders it: the whole `Config` in one SchemaForm. */
async function mount(value: Record<string, unknown>) {
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  await act(async () => root?.render(<SchemaForm schema={Config} value={value} initial={value} onChange={() => {}} />))
  return container.textContent ?? ''
}

// The 按会话设置 description names some groups itself, so check titles and fields it does not mention.
const conversation = ['解析与输出', '启用解析', '消息与卡片', '合并转发', '解析范围与去重', '受限提示文案', '最大时长（分钟）']
const plugin = ['基础设置', '按会话设置', '下载与队列', '网络与调试']

describe('插件设置表单', () => {
  it('按会话设置关闭时显示会话级分组，每组只有一个标题', async () => {
    const text = await mount({})
    for (const title of [...plugin, ...conversation]) expect(text).toContain(title)
    for (const title of ['解析与输出', '消息与卡片', '受限提示文案']) expect(text.split(title)).toHaveLength(2)
    expect(text).not.toContain('网页链接编号')
    expect(await mount({ showLink: true })).toContain('网页链接编号')
  })

  it('按会话设置开启时不再显示会话级分组与字段', async () => {
    const text = await mount({ enableConversationSettings: true, showLink: true })
    for (const title of plugin) expect(text).toContain(title)
    for (const title of [...conversation, '网页链接编号']) expect(text).not.toContain(title)
  })
})
