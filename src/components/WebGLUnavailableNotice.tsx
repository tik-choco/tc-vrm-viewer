import type { FirstUseCopy } from '../firstUseCopy.js'

export function WebGLUnavailableNotice({ copy }: { copy: FirstUseCopy }) {
  return (
    <div class="viewer-hint viewer-hint--empty viewer-hint--error" role="alert">
      <strong>{copy.webglUnavailableTitle}</strong>
      <span>{copy.webglUnavailable}</span>
    </div>
  )
}
