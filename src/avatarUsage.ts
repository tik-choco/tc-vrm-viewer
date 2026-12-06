import type { ModelSource, ModelTerms, TermOverride } from './storage/domain.js'
import type { AvatarMeta } from './storage/vrmMeta.js'

// The pinned mistseed release normalizes metadata but does not export
// classifyVrmUsage yet. Keep the fallback rules here for replacement.
export type Verdict = 'allow' | 'deny' | 'unknown'

type AxisUsage = {
  verdict: Verdict
  fromMeta: Verdict
  override?: TermOverride
  conflict: boolean
}

export type ModelUsage = {
  selfUse: AxisUsage
  distribute: AxisUsage
  commercial: AxisUsage
  modify: AxisUsage
  credit: 'required' | 'unnecessary' | 'unknown'
  creditText?: string
  mode: 'share' | 'local-only' | 'blocked'
  distributionReason?: 'vrm0' | 'additional-terms' | 'missing-credit'
  hasMeta: boolean
}

export function flagVerdict(value: boolean | undefined): Verdict {
  return value === true ? 'allow' : value === false ? 'deny' : 'unknown'
}

function combine(fromMeta: Verdict, override: TermOverride | undefined): AxisUsage {
  const explicit = override === 'allowed' ? 'allow' : override === 'denied' ? 'deny' : undefined
  const verdict = fromMeta === 'deny' || explicit === 'deny' ? 'deny' : explicit ?? fromMeta
  return { verdict, fromMeta, override, conflict: explicit !== undefined && fromMeta !== 'unknown' && explicit !== fromMeta }
}

function commercialVerdict(value: string | undefined): Verdict {
  switch (value) {
    case 'corporation':
    case 'personalProfit':
    case 'Allow':
      return 'allow'
    case 'personalNonProfit':
    case 'Disallow':
      return 'deny'
    default:
      return 'unknown'
  }
}

function modificationVerdict(value: string | undefined): Verdict {
  if (value === 'prohibited') return 'deny'
  return value === 'allowModification' || value === 'allowModificationRedistribution' ? 'allow' : 'unknown'
}

export function evaluateModelUsage(input: { meta?: AvatarMeta | null; source?: ModelSource; terms?: ModelTerms; credit?: string }): ModelUsage {
  const { meta, source } = input
  const overrides = input.terms?.overrides
  const permission = meta?.avatarPermission
  const personalPermission = source?.kind === 'own' || permission === 'everyone'
    ? 'allow'
    : permission === 'author' ? 'deny' : 'unknown'
  const selfUse = combine(personalPermission, overrides?.selfUse)
  const redistribution = meta?.vrmVersion === '1.0' ? flagVerdict(meta.allowRedistribution) : 'deny'
  const distribute = combine(redistribution, overrides?.distribute)
  const credit = meta?.creditNotation === 'required' || meta?.licenseName?.startsWith('CC_BY')
    ? 'required'
    : meta?.creditNotation === 'unnecessary' || meta?.licenseName === 'CC0' ? 'unnecessary' : 'unknown'
  const defaultCredit = [meta?.authors.join(', '), meta?.copyrightInformation].filter(Boolean).join(' · ')
  const creditText = input.credit?.trim().slice(0, 500) || (credit === 'required' ? defaultCredit || undefined : undefined)

  let distributionReason: ModelUsage['distributionReason']
  if (meta?.vrmVersion === '0.x') distributionReason = 'vrm0'
  if (distribute.verdict === 'allow' && meta?.additionalTerms && overrides?.distribute !== 'allowed') {
    distributionReason = 'additional-terms'
  }
  if (distribute.verdict === 'allow' && credit === 'required' && !creditText && !distributionReason) {
    distributionReason = 'missing-credit'
  }
  if (distribute.verdict === 'allow') {
    if (selfUse.verdict !== 'allow') distribute.verdict = selfUse.verdict
    else if (meta?.allowRedistribution !== true || distributionReason === 'additional-terms') distribute.verdict = 'unknown'
    else if (distributionReason) distribute.verdict = 'deny'
  }
  const mode = selfUse.verdict !== 'allow' ? 'blocked' : distribute.verdict === 'allow' ? 'share' : 'local-only'

  return {
    selfUse,
    distribute,
    commercial: combine(commercialVerdict(meta?.commercialUsage), overrides?.commercial),
    modify: combine(modificationVerdict(meta?.modification), overrides?.modify),
    credit,
    creditText,
    mode,
    distributionReason,
    hasMeta: Boolean(meta),
  }
}

export const canSelfUse = (usage: ModelUsage): boolean => usage.selfUse.verdict === 'allow'
export const canDistribute = (usage: ModelUsage): boolean => usage.distribute.verdict === 'allow'
