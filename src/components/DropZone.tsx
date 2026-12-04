import { firstUseCopy, type FirstUseCopy } from '../firstUseCopy.js'
import { useState } from 'preact/hooks'
import type { JSX, Ref } from 'preact'
import './DropZone.css'
import { Upload } from 'lucide-preact'

type DropZoneProps = {
  copy?: FirstUseCopy
  onFiles: (files: File[]) => void
  inputRef?: Ref<HTMLInputElement>
}

export function DropZone({ copy = firstUseCopy.en, onFiles, inputRef }: DropZoneProps): JSX.Element {
  const [isOver, setIsOver] = useState(false)

  const handleDrop = (event: DragEvent) => {
    event.preventDefault()
    setIsOver(false)
    const files = [...(event.dataTransfer?.files ?? [])]
    if (files.length) onFiles(files)
  }

  const handleInputChange = (event: JSX.TargetedEvent<HTMLInputElement>) => {
    const files = [...(event.currentTarget.files ?? [])]
    if (files.length) onFiles(files)
    event.currentTarget.value = ''
  }

  return (
    <div
      class={`drop-zone ${isOver ? 'drop-zone--active' : ''}`}
      onDragOver={(event) => {
        event.preventDefault()
        setIsOver(true)
      }}
      onDragLeave={() => setIsOver(false)}
      onDrop={handleDrop}
    >
      <span class="drop-zone__icon" aria-hidden="true">
        <Upload size={20} />
      </span>
      <p class="drop-zone__title">{copy.dropModel}</p>
      <p class="drop-zone__hint">{copy.modelFormats}</p>
      <p class="drop-zone__hint" id="drop-zone-local-note">{copy.localFilesStayOnDevice}</p>
      <label class="drop-zone__picker btn btn--sm">
        {copy.chooseModel}
        <input
          ref={inputRef}
          type="file"
          aria-describedby="drop-zone-local-note"
          class="drop-zone__input"
          accept=".vrm,.glb,.json"
          multiple
          onChange={handleInputChange}
        />
      </label>
    </div>
  )
}
