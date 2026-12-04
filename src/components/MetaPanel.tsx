import { firstUseCopy, type FirstUseCopy } from '../firstUseCopy.js'
import type { JSX } from 'preact'
import './MetaPanel.css'
import { Box } from 'lucide-preact'
import type { VrmMeta } from '../viewer/vrmLoader.js'

type MetaPanelProps = {
  copy?: FirstUseCopy
  meta?: VrmMeta
  hasModel?: boolean
  sampleLoading?: boolean
  onChooseModel?: () => void
  onTrySample?: () => void
}

export function MetaPanel({ copy = firstUseCopy.en, meta, hasModel = false, sampleLoading = false, onChooseModel, onTrySample }: MetaPanelProps): JSX.Element {
  if (!meta) {
    return (
      <div class="empty-state">
        <span class="empty-state__icon" aria-hidden="true">
          <Box size={22} />
        </span>
        <p class="empty-state__text">{copy.metaEmpty}</p>
        {!hasModel && (onChooseModel || onTrySample) && (
          <div class="empty-state__actions">
            {onChooseModel && (
              <button type="button" class="btn btn--sm" onClick={onChooseModel}>
                {copy.chooseModel}
              </button>
            )}
            {onTrySample && (
              <button type="button" class="btn btn--primary btn--sm" onClick={onTrySample} disabled={sampleLoading}>
                {sampleLoading ? copy.sampleLoading : copy.trySample}
              </button>
            )}
          </div>
        )}
      </div>
    )
  }
  return (
    <dl class="meta-panel anim-in">
      <div class="meta-panel__row">
        <dt class="meta-panel__label">{copy.metaName}</dt>
        <dd class="meta-panel__value">{meta.name || copy.metaUnknown}</dd>
      </div>
      <div class="meta-panel__row">
        <dt class="meta-panel__label">{copy.metaAuthors}</dt>
        <dd class="meta-panel__value">{meta.authors.length ? meta.authors.join(', ') : copy.metaUnknown}</dd>
      </div>
      <div class="meta-panel__row">
        <dt class="meta-panel__label">{copy.metaLicense}</dt>
        <dd class="meta-panel__value">
          {meta.licenseUrl ? (
            <a href={meta.licenseUrl} target="_blank" rel="noreferrer">
              {meta.licenseName || meta.licenseUrl}
            </a>
          ) : (
            meta.licenseName || copy.metaUnknown
          )}
        </dd>
      </div>
    </dl>
  )
}
