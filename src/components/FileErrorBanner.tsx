import type { JSX } from 'preact'
import { useRef } from 'preact/hooks'
import type { FirstUseCopy } from '../firstUseCopy.js'

type FileError = 'libraryFailed' | 'sampleFailed' | 'modelFailed' | 'importFailed' | 'animationFailed' | 'unsupportedFormat'
export type ViewerError = string | { key: FileError; file?: string }

type FileErrorBannerProps = {
  copy: FirstUseCopy
  error: ViewerError
  hasModel: boolean
  sampleLoading: boolean
  onChooseModel: () => void
  onTrySample: () => void
  onLoadAnimation?: (file: File) => void
}

export function canRecoverFromFileError(error: ViewerError | undefined, hasModel: boolean): boolean {
  return typeof error === 'object' && (
    error.key === 'sampleFailed' ||
    error.key === 'unsupportedFormat' ||
    (!hasModel && (error.key === 'modelFailed' || error.key === 'importFailed'))
  )
}

export function canChooseAnotherAnimation(error: ViewerError | undefined): boolean {
  return typeof error === 'object' && error.key === 'animationFailed'
}

export function FileErrorBanner({ copy, error, hasModel, sampleLoading, onChooseModel, onTrySample, onLoadAnimation }: FileErrorBannerProps) {
  const animationInputRef = useRef<HTMLInputElement>(null)
  const showSampleAction = canRecoverFromFileError(error, hasModel)
  const sampleFailed = typeof error === 'object' && error.key === 'sampleFailed'
  const showModelPicker = !sampleFailed && (showSampleAction || (typeof error === 'object' && error.key === 'modelFailed'))
  const sampleLabel = sampleFailed ? copy.retrySample : copy.trySample
  const handleAnimationInput = (event: JSX.TargetedEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0]
    if (file) onLoadAnimation?.(file)
    event.currentTarget.value = ''
  }

  return (
    <div class="banner banner--error">
      <div role="alert">
        {typeof error === 'string' ? error : copy[error.key].replace('{file}', () => error.file ?? '')}
      </div>
      {(showModelPicker || showSampleAction) && (
        <div class="banner__actions">
          {showModelPicker && (
            <button class="btn btn--sm" type="button" onClick={onChooseModel}>
              {copy.chooseModel}
            </button>
          )}
          {showSampleAction && (
            <button class="btn btn--primary btn--sm" type="button" onClick={onTrySample} disabled={sampleLoading}>
              {sampleLoading ? copy.sampleLoading : sampleLabel}
            </button>
          )}
        </div>
      )}
      {onLoadAnimation && canChooseAnotherAnimation(error) && (
        <div class="banner__actions">
          <button class="btn btn--primary btn--sm" type="button" onClick={() => animationInputRef.current?.click()}>
            {copy.chooseAnimation}
          </button>
          <input ref={animationInputRef} type="file" accept=".vrma" hidden tabIndex={-1} onChange={handleAnimationInput} />
        </div>
      )}
    </div>
  )
}
