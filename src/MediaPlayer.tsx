import { useRef, useState, type SyntheticEvent } from 'react'
import { Film, Maximize, Music2, Pause, Play, Volume2, VolumeX } from 'lucide-react'
import { useImage } from './useImage'

function time(value: number) {
  const sec = Math.max(0, Math.floor(value))
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`
}

export function MediaPlayer({ file, video }: { file: File; video: boolean }) {
  const source = useImage(file)
  const media = useRef<HTMLMediaElement>(null)
  const [playing, setPlaying] = useState(false)
  const [muted, setMuted] = useState(false)
  const [duration, setDuration] = useState(0)
  const [position, setPosition] = useState(0)
  const [error, setError] = useState('')
  const [started, setStarted] = useState(false)
  function sync(event: SyntheticEvent<HTMLMediaElement>) {
    const element = event.currentTarget
    setPosition(element.currentTime)
    setDuration(Number.isFinite(element.duration) ? element.duration : 0)
  }

  const mediaProps = {
    src: source || undefined, preload: 'none', muted,
    onPlay: () => { setStarted(true); setPlaying(true); setError('') },
    onPause: () => setPlaying(false), onEnded: () => setPlaying(false),
    onTimeUpdate: sync, onDurationChange: sync,
    onError: () => { setError('Браузер не смог воспроизвести файл'); setPlaying(false) },
  }

  return <div className={`media-player${video ? ' video-player' : ''}`} onDoubleClick={event => event.stopPropagation()}>
    {video ? <div className="media-picture">
      <video {...mediaProps} ref={node => { media.current = node }} playsInline aria-label="Локальное видео" />
      {!started && <Film size={28} aria-hidden="true" />}
    </div> : <audio {...mediaProps} ref={node => { media.current = node }} aria-label="Локальное аудио" />}
    <div className="media-transport">
      {!video && <Music2 size={17} aria-hidden="true" />}
      <button type="button" className="icon-button" aria-label={playing ? 'Пауза' : 'Воспроизвести'} disabled={!source} onClick={() => {
        const element = media.current
        if (!element) return
        if (element.paused) void element.play().catch(() => setError('Проверьте формат файла и повторите воспроизведение'))
        else element.pause()
      }}>{playing ? <Pause size={15} /> : <Play size={15} />}</button>
      <input type="range" aria-label="Позиция воспроизведения" min={0} max={duration || 1} step="0.05" value={position} disabled={!duration}
        onChange={event => { if (media.current) media.current.currentTime = Number(event.target.value); setPosition(Number(event.target.value)) }} />
      <time>{time(position)}{duration > 0 && ` / ${time(duration)}`}</time>
      <button type="button" className="icon-button" aria-label={muted ? 'Включить звук' : 'Выключить звук'} onClick={() => setMuted(!muted)}>
        {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
      </button>
      {video && <button type="button" className="icon-button" aria-label="Полный экран видео" disabled={!started} onClick={() => {
        void media.current?.requestFullscreen?.().catch(() => setError('Не удалось открыть полный экран'))
      }}><Maximize size={14} /></button>}
    </div>
    {error && <span className="field-error" role="status">{error}</span>}
  </div>
}
