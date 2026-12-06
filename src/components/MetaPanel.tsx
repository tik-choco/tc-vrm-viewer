import { firstUseCopy, type FirstUseCopy } from '../firstUseCopy.js'
import type { ComponentChildren, JSX } from 'preact'
import './MetaPanel.css'
import { Box } from 'lucide-preact'
import { flagVerdict, type ModelUsage } from '../avatarUsage.js'
import { safeHttpUrl, type AvatarMeta } from '../storage/vrmMeta.js'
import type { SubstituteStatus } from '../share/modelSharing.js'
import type { FileRecord } from '../storage/domain.js'
import type { VrmMeta } from '../viewer/vrmLoader.js'
import { UsageChip } from './UsageChip.js'

type MetaPanelProps = {
  copy?: FirstUseCopy
  meta?: VrmMeta
  /** Terms of use of the shown model. Without it the terms are not shown. */
  usage?: ModelUsage
  /** Normalized VRM metadata of the shown model, for the terms the VRM itself states. */
  vrmMeta?: AvatarMeta | null
  /** The library record of the shown model, when it comes from the library. */
  model?: FileRecord
  substitute?: SubstituteStatus
  onEditDetails?: () => void
  hasModel?: boolean
  sampleLoading?: boolean
  onChooseModel?: () => void
  onTrySample?: () => void
}

export function MetaPanel({ copy = firstUseCopy.en, meta, usage, vrmMeta, model, substitute, onEditDetails, hasModel = false, sampleLoading = false, onChooseModel, onTrySample }: MetaPanelProps): JSX.Element {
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
  const licenseUrl = safeHttpUrl(meta.licenseUrl)
  return (
    <>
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
          {licenseUrl ? (
            <a href={licenseUrl} target="_blank" rel="noopener noreferrer">
              {meta.licenseName || licenseUrl}
            </a>
          ) : (
            meta.licenseName || copy.metaUnknown
          )}
        </dd>
      </div>
    </dl>
    {usage && <UsageSection copy={copy} usage={usage} vrmMeta={vrmMeta} model={model} substitute={substitute} onEditDetails={onEditDetails} />}
    </>
  )
}

type UsageSectionProps = Pick<MetaPanelProps, 'copy' | 'vrmMeta' | 'model' | 'substitute' | 'onEditDetails'> & { copy: FirstUseCopy; usage: ModelUsage }

const AVATAR_PERMISSION_LABEL = {
  everyone: 'avatarPermissionEveryone',
  author: 'avatarPermissionAuthor',
  licensed: 'avatarPermissionLicensed',
  unknown: 'usageUnknown',
} as const

const SOURCE_LABEL = {
  purchased: 'sourcePurchase',
  distributed: 'sourceDistribution',
  own: 'sourceOwn',
  unknown: 'sourceUnknown',
} as const

const COMMERCIAL_LABEL = {
  personalNonProfit: 'usagePersonalNonProfit',
  personalProfit: 'usagePersonalProfit',
  corporation: 'usageCorporation',
  Allow: 'usageAllow',
  Disallow: 'usageDeny',
} as const

const MODIFICATION_LABEL = {
  prohibited: 'usageDeny',
  allowModification: 'usageModifyAllowed',
  allowModificationRedistribution: 'usageModifyRedistribute',
} as const

const DISPLAY_MODE_LABEL = {
  share: 'usageShareMode',
  'local-only': 'usageLocalMode',
  blocked: 'usageBlockedMode',
} as const

const DISTRIBUTION_REASON = {
  vrm0: 'usageNoVrm0Redistribution',
  'additional-terms': 'usageCheckAdditionalTerms',
  'missing-credit': 'usageMissingCredit',
} as const

function TermsLink({ url }: { url: string }): JSX.Element {
  return <a href={url} target="_blank" rel="noopener noreferrer">{url}</a>
}

function Condition({ label, children }: { label: string; children: ComponentChildren }): JSX.Element {
  return (
    <div class="meta-panel__row">
      <dt class="meta-panel__label">{label}</dt>
      <dd class="meta-panel__value">{children}</dd>
    </div>
  )
}

export function UsageConditions({ copy, usage, vrmMeta }: { copy: FirstUseCopy; usage: ModelUsage; vrmMeta?: AvatarMeta | null }): JSX.Element {
  const axes = [
    ['usageSelfUse', usage.selfUse],
    ['usageDistribute', usage.distribute],
    ['usageCommercial', usage.commercial],
    ['usageModify', usage.modify],
  ] as const
  const commercialKey = vrmMeta?.commercialUsage as keyof typeof COMMERCIAL_LABEL
  const modificationKey = vrmMeta?.modification as keyof typeof MODIFICATION_LABEL
  const commercial = Object.hasOwn(COMMERCIAL_LABEL, commercialKey) ? COMMERCIAL_LABEL[commercialKey] : undefined
  const modification = Object.hasOwn(MODIFICATION_LABEL, modificationKey) ? MODIFICATION_LABEL[modificationKey] : undefined
  return (
    <>
      <dl class="meta-panel">
        <Condition label={copy.usageDisplayMode}>{copy[DISPLAY_MODE_LABEL[usage.mode]]}</Condition>
        {axes.map(([label, axis]) => (
          <Condition key={label} label={copy[label]}>
            <UsageChip
              copy={copy}
              verdict={axis.verdict}
              condition={label === 'usageCommercial' && axis.verdict === 'allow' && commercialKey === 'personalProfit' ? copy.usagePersonalProfit : undefined}
            />
            {axis.override && <div>{copy.termsHeading} · {copy[axis.override === 'allowed' ? 'usageAllow' : 'usageDeny']}</div>}
          </Condition>
        ))}
        {usage.distributionReason && <Condition label={copy.usageRedistribution}>{copy[DISTRIBUTION_REASON[usage.distributionReason]]}</Condition>}
      </dl>
      {axes.some(([, axis]) => axis.conflict) && <p class="usage-section__note">{copy.usageConflict}</p>}
      {vrmMeta ? (
        <>
          <h4 class="usage-section__heading">{copy.usageMetadataHeading}</h4>
          <dl class="meta-panel">
            <Condition label={copy.usageAvatarPermission}>{copy[AVATAR_PERMISSION_LABEL[vrmMeta.avatarPermission]]}</Condition>
            <Condition label={copy.usageRedistribution}>
              {vrmMeta.vrmVersion === '0.x' ? copy.usageNoVrm0Redistribution : <UsageChip copy={copy} verdict={flagVerdict(vrmMeta.allowRedistribution)} />}
            </Condition>
            <Condition label={copy.usageCommercial}>{commercial ? copy[commercial] : copy.usageUnknown}</Condition>
            <Condition label={copy.usageModify}>{modification ? copy[modification] : copy.usageUnknown}</Condition>
            <Condition label={copy.usageViolent}><UsageChip copy={copy} verdict={flagVerdict(vrmMeta.violent)} /></Condition>
            <Condition label={copy.usageSexual}><UsageChip copy={copy} verdict={flagVerdict(vrmMeta.sexual)} /></Condition>
            {vrmMeta.politicalOrReligious !== undefined && (
              <Condition label={copy.usagePoliticalOrReligious}><UsageChip copy={copy} verdict={flagVerdict(vrmMeta.politicalOrReligious)} /></Condition>
            )}
            {vrmMeta.antisocialOrHate !== undefined && (
              <Condition label={copy.usageAntisocialOrHate}><UsageChip copy={copy} verdict={flagVerdict(vrmMeta.antisocialOrHate)} /></Condition>
            )}
            {vrmMeta.additionalTerms && (
              <Condition label={copy.usageAdditionalTerms}>
                {vrmMeta.additionalTermsUrls.length === 0 ? copy.usageUnknown : vrmMeta.additionalTermsUrls.map((url) => <div key={url}><TermsLink url={url} /></div>)}
              </Condition>
            )}
            <Condition label={copy.usageCredit}>
              {usage.credit === 'required' ? copy.creditRequired : usage.credit === 'unnecessary' ? copy.creditUnnecessary : copy.metaUnknown}
              {usage.creditText && <div class="usage-section__text">{usage.creditText}</div>}
            </Condition>
          </dl>
        </>
      ) : (
        <>
          <p class="usage-section__note">{copy.usageNoMeta}</p>
          {usage.creditText && <dl class="meta-panel"><Condition label={copy.usageCredit}>{usage.creditText}</Condition></dl>}
        </>
      )}
    </>
  )
}

function UsageSection({ copy, usage, vrmMeta, model, substitute, onEditDetails }: UsageSectionProps): JSX.Element {
  const source = model?.source
  const termsUrl = safeHttpUrl(model?.terms?.url)
  const productUrl = safeHttpUrl(source?.productUrl)
  return (
    <section class="usage-section anim-in" aria-labelledby="usage-heading">
      <h3 class="section-heading" id="usage-heading">{copy.usageHeading}</h3>
      <UsageConditions copy={copy} usage={usage} vrmMeta={vrmMeta} />
      {model && (
        <dl class="meta-panel">
          <Condition label={copy.sourceHeading}>
            {copy[SOURCE_LABEL[source?.kind ?? 'unknown']]}
            {source?.shopName && ` · ${source.shopName}`}
            {source?.acquiredAt && ` · ${source.acquiredAt}`}
            {productUrl && <div><TermsLink url={productUrl} /></div>}
          </Condition>
          {(termsUrl || model.terms?.note) && (
            <Condition label={copy.termsHeading}>
              {termsUrl && <div><TermsLink url={termsUrl} /></div>}
              {model.terms?.note && <div class="usage-section__text">{model.terms.note}</div>}
            </Condition>
          )}
          {substitute && substitute.state !== 'not-needed' && (
            <Condition label={copy.substituteLabel}>
              {substitute.state === 'set' ? substitute.substitute.name : substitute.state === 'invalid' ? copy.substituteInvalid : copy.substituteUnset}
            </Condition>
          )}
        </dl>
      )}
      {source?.kind === 'purchased' && !model?.terms && <p class="usage-section__note">{copy.usagePurchaseCheck}</p>}
      {onEditDetails && <button type="button" class="btn btn--sm" onClick={onEditDetails}>{copy.detailsEdit}</button>}
    </section>
  )
}
