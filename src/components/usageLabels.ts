import type { Verdict } from '../avatarUsage.js'
import type { FirstUseCopy } from '../firstUseCopy.js'

export function verdictLabel(copy: FirstUseCopy, verdict: Verdict): string {
  return verdict === 'allow' ? copy.usageAllow : verdict === 'deny' ? copy.usageDeny : copy.usageUnknown
}

