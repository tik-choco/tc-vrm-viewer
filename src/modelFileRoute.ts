export function getModelFileRoute(name: string): 'unsupportedFormat' | 'bundle' | 'model' | 'animation' {
  const lowerName = name.toLowerCase()
  if (/\.(pmx|fbx|vroid)$/.test(lowerName)) return 'unsupportedFormat'
  if (lowerName.endsWith('.vrma')) return 'animation'
  return lowerName.endsWith('.json') ? 'bundle' : 'model'
}
