import type { JSX } from 'preact'
import { useState } from 'preact/hooks'
import './ModelDetailsForm.css'
import { canDistribute, evaluateModelUsage } from '../avatarUsage.js'
import { firstUseCopy, type FirstUseCopy } from '../firstUseCopy.js'
import { modelLicense, substituteCandidates } from '../share/modelSharing.js'
import type { FileRecord, ModelSource, ModelSourceKind, ModelTermOverrides, ModelTerms, TermOverride } from '../storage/domain.js'
import type { ModelDetailsPatch } from '../storage/library.js'
import { safeHttpUrl } from '../storage/vrmMeta.js'

type ModelDetailsFormProps = {
  copy?: FirstUseCopy
  model: FileRecord
  library: readonly FileRecord[]
  onSave: (patch: ModelDetailsPatch) => Promise<void>
  onCancel: () => void
}

const SOURCE_KINDS: { kind: ModelSourceKind; label: 'sourcePurchase' | 'sourceDistribution' | 'sourceOwn' | 'sourceUnknown' }[] = [
  { kind: 'purchased', label: 'sourcePurchase' },
  { kind: 'distributed', label: 'sourceDistribution' },
  { kind: 'own', label: 'sourceOwn' },
  { kind: 'unknown', label: 'sourceUnknown' },
]

const OVERRIDES = [
  ['selfUse', 'usageSelfUse'],
  ['distribute', 'usageDistribute'],
  ['commercial', 'usageCommercial'],
  ['modify', 'usageModify'],
] as const

const text = (value: string) => value.trim() || undefined

/** Turns the form fields into the optional record fields; empty groups are removed from the record. */
export function buildDetailsPatch(draft: {
  sourceKind: ModelSourceKind
  shopName: string
  productUrl: string
  acquiredAt: string
  termsUrl: string
  termsNote: string
  overrides: ModelTermOverrides
  credit: string
  fallbackModelChecksum: string
}): ModelDetailsPatch {
  const source: ModelSource = { kind: draft.sourceKind }
  if (text(draft.shopName)) source.shopName = draft.shopName.trim()
  if (text(draft.productUrl)) source.productUrl = draft.productUrl.trim()
  if (text(draft.acquiredAt)) source.acquiredAt = draft.acquiredAt.trim()
  const terms: ModelTerms = {}
  const overrides: ModelTermOverrides = {}
  for (const [key] of OVERRIDES) {
    const value = draft.overrides[key]
    if (value === 'allowed' || value === 'denied') overrides[key] = value
  }
  if (Object.keys(overrides).length) terms.overrides = overrides
  if (text(draft.termsUrl)) terms.url = draft.termsUrl.trim()
  if (text(draft.termsNote)) terms.note = draft.termsNote.trim()
  return {
    source: Object.keys(source).length > 1 || source.kind !== 'unknown' ? source : undefined,
    terms: Object.keys(terms).length > 0 ? terms : undefined,
    credit: text(draft.credit)?.slice(0, 500),
    fallbackModelChecksum: text(draft.fallbackModelChecksum),
  }
}

export function ModelDetailsForm({ copy = firstUseCopy.en, model, library, onSave, onCancel }: ModelDetailsFormProps): JSX.Element {
  const [sourceKind, setSourceKind] = useState<ModelSourceKind>(model.source?.kind ?? 'unknown')
  const [shopName, setShopName] = useState(model.source?.shopName ?? '')
  const [productUrl, setProductUrl] = useState(model.source?.productUrl ?? '')
  const [acquiredAt, setAcquiredAt] = useState(model.source?.acquiredAt?.slice(0, 10) ?? '')
  const [termsUrl, setTermsUrl] = useState(model.terms?.url ?? '')
  const [termsNote, setTermsNote] = useState(model.terms?.note ?? '')
  const [overrides, setOverrides] = useState<ModelTermOverrides>(model.terms?.overrides ?? {})
  const [credit, setCredit] = useState(model.credit ?? '')
  const [fallbackModelChecksum, setFallbackModelChecksum] = useState(model.fallbackModelChecksum ?? '')
  const [error, setError] = useState<'urlInvalid' | 'detailsSaveFailed'>()
  const [saving, setSaving] = useState(false)

  const candidates = substituteCandidates(model, library)
  const { meta } = modelLicense(model)
  const draft = buildDetailsPatch({
    sourceKind, shopName, productUrl, termsUrl, termsNote, overrides, credit, fallbackModelChecksum,
    acquiredAt: acquiredAt === model.source?.acquiredAt?.slice(0, 10) ? model.source.acquiredAt : acquiredAt,
  })
  const needsSubstitute = !canDistribute(evaluateModelUsage({ ...draft, meta }))

  const submit = async (event: Event) => {
    event.preventDefault()
    if ([productUrl, termsUrl].some((url) => url.trim() && !safeHttpUrl(url.trim()))) {
      setError('urlInvalid')
      return
    }
    setSaving(true)
    setError(undefined)
    try {
      await onSave(draft)
    } catch {
      setError('detailsSaveFailed')
      setSaving(false)
    }
  }

  return (
    <form class="details-form anim-in" onSubmit={submit}>
      <fieldset class="details-form__group">
        <legend class="details-form__legend">{copy.sourceHeading}</legend>
        <label class="field">
          <span class="field__label">{copy.sourceKind}</span>
          <select class="input" value={sourceKind} onChange={(event) => setSourceKind(event.currentTarget.value as ModelSourceKind)}>
            {SOURCE_KINDS.map(({ kind, label }) => <option key={kind} value={kind}>{copy[label]}</option>)}
          </select>
        </label>
        <label class="field">
          <span class="field__label">{copy.sourceShop}</span>
          <input class="input" type="text" maxLength={120} value={shopName} onInput={(event) => setShopName(event.currentTarget.value)} />
        </label>
        <label class="field">
          <span class="field__label">{copy.sourceUrl}</span>
          <input class="input" type="url" maxLength={2000} value={productUrl} onInput={(event) => setProductUrl(event.currentTarget.value)} />
        </label>
        <label class="field">
          <span class="field__label">{copy.sourceDate}</span>
          <input class="input" type="date" value={acquiredAt} onInput={(event) => setAcquiredAt(event.currentTarget.value)} />
        </label>
      </fieldset>

      <fieldset class="details-form__group">
        <legend class="details-form__legend">{copy.termsHeading}</legend>
        <label class="field">
          <span class="field__label">{copy.termsUrl}</span>
          <input class="input" type="url" maxLength={2000} value={termsUrl} onInput={(event) => setTermsUrl(event.currentTarget.value)} />
        </label>
        <label class="field">
          <span class="field__label">{copy.termsNote}</span>
          <textarea class="input" rows={3} maxLength={2000} value={termsNote} onInput={(event) => setTermsNote(event.currentTarget.value)} />
        </label>
        <p class="details-form__hint">{copy.termsOverrideHeading}. {copy.termsOverrideNote}</p>
        {OVERRIDES.map(([key, label]) => (
          <label class="field" key={key}>
            <span class="field__label">{copy[label]}</span>
            <select
              class="input"
              value={overrides[key] ?? ''}
              onChange={(event) => setOverrides((current) => ({ ...current, [key]: (event.currentTarget.value || undefined) as TermOverride | undefined }))}
            >
              <option value="">{copy.termsFollow}</option>
              <option value="allowed">{copy.termsAllow}</option>
              <option value="denied">{copy.termsDeny}</option>
            </select>
          </label>
        ))}
      </fieldset>

      <label class="field">
        <span class="field__label">{copy.creditField}</span>
        <input class="input" type="text" maxLength={500} value={credit} placeholder={modelLicense(model).usage.creditText} onInput={(event) => setCredit(event.currentTarget.value)} />
      </label>

      {(needsSubstitute || fallbackModelChecksum) && (
        <label class="field">
          <span class="field__label">{copy.substituteLabel}</span>
          <select class="input" value={fallbackModelChecksum} onChange={(event) => setFallbackModelChecksum(event.currentTarget.value)}>
            <option value="">{copy.substituteNone}</option>
            {fallbackModelChecksum && !candidates.some(({ checksum }) => checksum === fallbackModelChecksum) && (
              <option value={fallbackModelChecksum} disabled>{copy.substituteInvalid}</option>
            )}
            {candidates.map((candidate) => <option key={candidate.id} value={candidate.checksum}>{candidate.name}</option>)}
          </select>
          <span class="details-form__hint">{candidates.length === 0 ? copy.substituteNoCandidates : copy.substituteHint}</span>
        </label>
      )}

      {error && <p class="details-form__error" role="alert">{copy[error]}</p>}
      <div class="details-form__actions">
        <button type="submit" class="btn btn--primary btn--sm" disabled={saving}>{copy.detailsSave}</button>
        <button type="button" class="btn btn--sm" onClick={onCancel} disabled={saving}>{copy.detailsCancel}</button>
      </div>
    </form>
  )
}
