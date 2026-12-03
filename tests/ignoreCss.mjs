// The component tests render markup without loading browser stylesheets.
export function resolve(specifier, context, nextResolve) {
  if (specifier.endsWith('.css')) {
    return { url: 'data:text/javascript,export {}', shortCircuit: true }
  }
  return nextResolve(specifier, context)
}
