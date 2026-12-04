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
}

export function canRecoverFromFileError(error: ViewerError | undefined, hasModel: boolean): boolean {
  return typeof error === 'object' && (
    error.key === 'unsupportedFormat' ||
    (!hasModel && (error.key === 'modelFailed' || error.key === 'importFailed'))
  )
}

export function FileErrorBanner({ copy, error, hasModel, sampleLoading, onChooseModel, onTrySample }: FileErrorBannerProps) {
  return (
    <div class="banner banner--error">
      <div role="alert">
        {typeof error === 'string' ? error : copy[error.key].replace('{file}', () => error.file ?? '')}
      </div>
      {canRecoverFromFileError(error, hasModel) && (
        <div class="banner__actions">
          <button class="btn btn--sm" type="button" onClick={onChooseModel}>
            {copy.chooseModel}
          </button>
          <button class="btn btn--primary btn--sm" type="button" onClick={onTrySample} disabled={sampleLoading}>
            {sampleLoading ? copy.sampleLoading : copy.trySample}
          </button>
        </div>
      )}
    </div>
  )
}
