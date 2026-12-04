type ContextSource = { getContext: (contextId: string) => unknown }

/** Returns true when the browser can create a WebGL2 or WebGL context for the 3D viewer. */
export function isWebGLAvailable(createCanvas: () => ContextSource = () => document.createElement('canvas')): boolean {
  try {
    const canvas = createCanvas()
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'))
  } catch {
    return false
  }
}
