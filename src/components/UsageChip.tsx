import type { JSX } from 'preact'
import { Ban, Check, CircleHelp, Info } from 'lucide-preact'
import './UsageChip.css'
import type { Verdict } from '../avatarUsage.js'
import type { FirstUseCopy } from '../firstUseCopy.js'
import { verdictLabel } from './usageLabels.js'

type UsageChipProps = {
  copy: FirstUseCopy
  verdict: Verdict
  /** Shown before the verdict, e.g. "Use it myself". */
  label?: string
  /** Use the short "Unknown" text instead of the long explanation. */
  compact?: boolean
  condition?: string
}

const VERDICT_ICON = { allow: Check, deny: Ban, unknown: CircleHelp }

export function UsageChip({ copy, verdict, label, compact = false, condition }: UsageChipProps): JSX.Element {
  const text = condition ?? (compact && verdict === 'unknown' ? copy.sourceUnknown : verdictLabel(copy, verdict))
  const Icon = condition ? Info : VERDICT_ICON[verdict]
  return (
    <span class={`usage-chip usage-chip--${condition ? 'unknown' : verdict}`}>
      <Icon size={12} aria-hidden="true" />
      {label ? `${label}: ${text}` : text}
    </span>
  )
}
