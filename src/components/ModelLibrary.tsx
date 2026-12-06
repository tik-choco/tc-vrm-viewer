import { firstUseCopy, type FirstUseCopy } from '../firstUseCopy.js'
import type { JSX } from 'preact'
import './ModelLibrary.css'
import { Boxes, Pencil, X } from 'lucide-preact'
import type { FileRecord } from '../storage/domain.js'
import { formatBytes } from '../storage/domain.js'
import type { ModelDetailsPatch } from '../storage/library.js'
import { modelLicense, substituteStatus } from '../share/modelSharing.js'
import { UsageConditions } from './MetaPanel.js'
import { ModelDetailsForm } from './ModelDetailsForm.js'
import { UsageChip } from './UsageChip.js'

type ModelLibraryProps = {
  copy?: FirstUseCopy
  models: FileRecord[]
  selectedId?: string
  /** The model whose details form is open. */
  editingId?: string
  onSelect: (model: FileRecord) => void
  onRemove: (model: FileRecord) => void
  onEdit?: (model: FileRecord | undefined) => void
  onSaveDetails?: (model: FileRecord, patch: ModelDetailsPatch) => Promise<void>
}

export function ModelLibrary({ copy = firstUseCopy.en, models, selectedId, editingId, onSelect, onRemove, onEdit, onSaveDetails }: ModelLibraryProps): JSX.Element {
  return (
    <section class="model-library">
      <h3 class="section-heading">
        {copy.library}
        <span class="section-heading__count">{models.length}</span>
      </h3>
      {models.length === 0 ? (
        <div class="empty-state">
          <span class="empty-state__icon" aria-hidden="true">
            <Boxes size={22} />
          </span>
          <p class="empty-state__text">{copy.libraryEmpty}</p>
        </div>
      ) : (
        <ul class="model-library__list">
          {models.map((model) => {
            const { meta, usage } = modelLicense(model)
            const substitute = substituteStatus(model, models)
            return (
              <li
                key={model.id}
                class={`model-library__item anim-in ${model.id === selectedId ? 'model-library__item--selected' : ''}`}
              >
                <button
                  type="button"
                  class="model-library__select"
                  aria-pressed={model.id === selectedId}
                  onClick={() => onSelect(model)}
                >
                  <span class="model-library__name truncate">{model.name}</span>
                  <span class="model-library__size mono">{formatBytes(model.size)}</span>
                  <span class="model-library__usage">
                    <UsageChip copy={copy} verdict={usage.selfUse.verdict} label={copy.usageSelfUse} compact />
                    <UsageChip copy={copy} verdict={usage.distribute.verdict} label={copy.usageDistribute} compact />
                  </span>
                  {substitute.state !== 'not-needed' && (
                    <span class="model-library__substitute">
                      {copy.substituteLabel}: {substitute.state === 'set' ? substitute.substitute.name : substitute.state === 'invalid' ? copy.substituteInvalid : copy.substituteUnset}
                    </span>
                  )}
                </button>
                {onEdit && (
                  <button
                    type="button"
                    class="model-library__edit btn btn--icon"
                    aria-label={copy.detailsEditFor.replace('{name}', () => model.name)}
                    aria-expanded={model.id === editingId}
                    onClick={() => onEdit(model.id === editingId ? undefined : model)}
                  >
                    <Pencil size={14} />
                  </button>
                )}
                <button
                  type="button"
                  class="model-library__remove btn btn--icon"
                  aria-label={copy.libraryRemove.replace('{name}', () => model.name)}
                  onClick={() => onRemove(model)}
                >
                  <X size={14} />
                </button>
                <details class="model-library__conditions">
                  <summary>{copy.usageHeading}</summary>
                  <UsageConditions copy={copy} usage={usage} vrmMeta={meta} />
                </details>
                {onSaveDetails && model.id === editingId && (
                  <ModelDetailsForm
                    copy={copy}
                    model={model}
                    library={models}
                    onSave={(patch) => onSaveDetails(model, patch)}
                    onCancel={() => onEdit?.(undefined)}
                  />
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
