import { firstUseCopy, type FirstUseCopy } from '../firstUseCopy.js'
import type { JSX } from 'preact'
import './ExpressionPanel.css'
import { SlidersHorizontal } from 'lucide-preact'

const expressionPresets = ['happy', 'angry', 'sad', 'relaxed', 'surprised'] as const

type ExpressionPanelProps = {
  copy?: FirstUseCopy
  hasModel: boolean
  expressionNames: string[]
  weights: Record<string, number>
  onChange: (name: string, weight: number) => void
  autoBlink: boolean
  onToggleAutoBlink: (enabled: boolean) => void
  sampleLoading?: boolean
  onChooseModel?: () => void
  onTrySample?: () => void
}

export function ExpressionPanel({ copy = firstUseCopy.en, hasModel, expressionNames, weights, onChange, autoBlink, onToggleAutoBlink, sampleLoading = false, onChooseModel, onTrySample }: ExpressionPanelProps): JSX.Element {
  if (expressionNames.length === 0) {
    return (
      <div class="empty-state">
        <span class="empty-state__icon" aria-hidden="true">
          <SlidersHorizontal size={22} />
        </span>
        <p class="empty-state__text">
          {hasModel
            ? copy.noExpressions
            : copy.expressionsEmpty}
        </p>
        {((!hasModel && onChooseModel) || onTrySample) && (
          <div class="empty-state__actions">
            {!hasModel && onChooseModel && (
              <button type="button" class="btn btn--sm" onClick={onChooseModel}>
                {copy.chooseModel}
              </button>
            )}
            {onTrySample && (
              <button type="button" class="btn btn--primary btn--sm" onClick={onTrySample} disabled={sampleLoading}>
                {sampleLoading ? copy.sampleLoading : hasModel ? copy.switchToSample : copy.trySample}
              </button>
            )}
          </div>
        )}
      </div>
    )
  }
  const availablePresets = expressionPresets.filter((name) => expressionNames.includes(name))
  return (
    <div class="expression-panel anim-in">
      {availablePresets.length > 0 && (
        <div class="expression-panel__presets">
          {availablePresets.map((preset) => (
            <button
              key={preset}
              type="button"
              class="btn"
              onClick={() => {
                for (const name of expressionNames) onChange(name, name === preset ? 1 : 0)
              }}
            >
              {copy.expressionPresets[preset]}
            </button>
          ))}
        </div>
      )}
      <label class="expression-panel__toggle">
        <span class="expression-panel__toggle-label">Auto-blink</span>
        <span class="switch">
          <input
            type="checkbox"
            class="switch__input"
            checked={autoBlink}
            onChange={(event) => onToggleAutoBlink(event.currentTarget.checked)}
          />
          <span class="switch__track" aria-hidden="true">
            <span class="switch__thumb" />
          </span>
        </span>
      </label>
      <button
        type="button"
        class="btn btn--sm"
        disabled={expressionNames.every((name) => (weights[name] ?? 0) === 0)}
        onClick={() => {
          for (const name of expressionNames) onChange(name, 0)
        }}
      >
        {copy.resetExpressions}
      </button>
      <div class="expression-panel__list">
        {expressionNames.map((name) => (
          <label key={name} class="expression-panel__row">
            <span class="expression-panel__row-head">
              <span class="expression-panel__label truncate">{name}</span>
              <span class="expression-panel__value mono">{Math.round((weights[name] ?? 0) * 100)}%</span>
            </span>
            <input
              type="range"
              min="0"
              max="1"
              step="0.01"
              value={weights[name] ?? 0}
              aria-valuetext={`${Math.round((weights[name] ?? 0) * 100)}%`}
              onInput={(event) => onChange(name, Number(event.currentTarget.value))}
            />
          </label>
        ))}
      </div>
    </div>
  )
}
