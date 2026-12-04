export function getModelFileRoute(name: string): 'unsupportedFormat' | 'bundle' | 'model' {
  const lowerName = name.toLowerCase()
  if (/\.(pmx|fbx|vroid)$/.test(lowerName)) return 'unsupportedFormat'
  return lowerName.endsWith('.json') ? 'bundle' : 'model'
}
