export function shouldAutoLoadSample(location: Pick<Location, 'search' | 'hash'>): boolean {
  return new URLSearchParams(location.search).has('sample') || location.hash === '#sample'
}
