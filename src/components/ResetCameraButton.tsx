import { Focus } from 'lucide-preact'
import type { FirstUseCopy } from '../firstUseCopy.js'

type ResetCameraButtonProps = {
  copy: FirstUseCopy
  hasModel: boolean
  onReset: () => void
}

export function ResetCameraButton({ copy, hasModel, onReset }: ResetCameraButtonProps) {
  if (!hasModel) return null
  return (
    <button
      class="icon-button viewer-reset-camera"
      type="button"
      aria-label={copy.resetCamera}
      title={copy.resetCamera}
      onClick={onReset}
    >
      <Focus size={18} />
    </button>
  )
}
