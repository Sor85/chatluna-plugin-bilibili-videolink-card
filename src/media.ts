import { h } from '@satorijs/core'
import type { MediaEncoder } from '@chatluna/chat'
import { fileBytes } from '@chatluna/storage-files/ref'

export const BUFFERED_VIDEO = 'bilibiliBuffered'

export function bufferedVideoEncoder(maxBytes: number, signal: AbortSignal): MediaEncoder {
  return async (target, next) => {
    if (target.kind !== 'video' || target.element.attrs[BUFFERED_VIDEO] !== true) return next()
    signal.throwIfAborted()
    if (target.media.size > maxBytes) throw new Error('Buffered video exceeds the configured limit')
    const video = await fileBytes(target.media)
    signal.throwIfAborted()
    if (video.length > maxBytes) throw new Error('Buffered video exceeds the configured limit')
    // OneBot may run on another machine. Keep this plugin's downloaded bytes portable instead of file://.
    return h.video(video, target.media.mediaType)
  }
}
