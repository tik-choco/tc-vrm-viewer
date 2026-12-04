import { firstUseCopy, type FirstUseCopy } from '../firstUseCopy.js'
import type { JSX } from 'preact'
import './AnimationPanel.css'
import { Film, Info, Pause, Play, Square, Upload } from 'lucide-preact'

type AnimationPanelProps = {
  copy?: FirstUseCopy
  animationName?: string
  isPlaying: boolean
  hasModel: boolean
  sampleLoading: boolean
  onChooseModel?: () => void
  onTrySample: () => void
  onPlaySample: () => void
  onLoadFile: (file: File) => void
  onTogglePlaying: (playing: boolean) => void
  onClear: () => void
}

export function AnimationPanel({ copy = firstUseCopy.en, animationName, isPlaying, hasModel, sampleLoading, onChooseModel, onTrySample, onPlaySample, onLoadFile, onTogglePlaying, onClear }: AnimationPanelProps): JSX.Element {
  const handleInputChange = (event: JSX.TargetedEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0]
    if (file) onLoadFile(file)
    event.currentTarget.value = ''
  }

  return (
    <div class="animation-panel anim-in">
      {!hasModel && !animationName && (
        <div class="empty-state">
          <span class="empty-state__icon" aria-hidden="true">
            <Film size={22} />
          </span>
          <p class="empty-state__text">
            {copy.animationEmpty}
          </p>
        </div>
      )}
      <label class="btn btn--sm animation-panel__picker">
        <Upload size={14} aria-hidden="true" />
        <span>{animationName ? copy.replaceAnimation : copy.chooseAnimation}</span>
        <input type="file" class="animation-panel__input" accept=".vrma" onChange={handleInputChange} />
      </label>

      {animationName ? (
        <div class="animation-panel__now-playing">
          <span class="animation-panel__name truncate" title={animationName}>
            {animationName}
          </span>
          <div class="animation-panel__controls">
            <button
              type="button"
              class="btn btn--icon"
              aria-label={isPlaying ? copy.pauseAnimation : copy.playAnimation}
              disabled={!hasModel}
              onClick={() => onTogglePlaying(!isPlaying)}
            >
              {isPlaying ? <Pause size={15} /> : <Play size={15} />}
            </button>
            <button type="button" class="btn btn--icon" aria-label={copy.clearAnimation} onClick={onClear}>
              <Square size={15} />
            </button>
          </div>
        </div>
      ) : hasModel ? (
        <button type="button" class="btn btn--primary btn--sm" onClick={onPlaySample}>
          <Play size={14} aria-hidden="true" />
          {copy.playSample}
        </button>
      ) : null}

      {animationName && !hasModel && (
        <p class="animation-panel__hint">
          <Info size={14} aria-hidden="true" />
          <span>{copy.animationNeedsAvatar}</span>
        </p>
      )}
      {!hasModel && (
        <div class="empty-state__actions">
          {onChooseModel && (
            <button type="button" class="btn btn--sm" onClick={onChooseModel}>
              {copy.chooseModel}
            </button>
          )}
          <button class="btn btn--primary btn--sm" type="button" onClick={onTrySample} disabled={sampleLoading}>
            {sampleLoading ? copy.sampleLoading : copy.trySample}
          </button>
        </div>
      )}
    </div>
  )
}
