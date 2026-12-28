// Which nodes are known to support the hybrid folder key handover. A P-256-only grant from one of
// them is refused, because it is a downgrade or a replay.
//
// The storage key is the one of tc-storage (src/folder/hybridAccessPeers.ts): on the same origin
// both apps share a DID, so a node that one of them confirmed is confirmed for the other as well.
// One entry per node, only ever added, so that two tabs cannot overwrite each other's entries.
const hybridAccessPeerPrefix = 'tc-storage-hybrid-access-peer-v1:'

// Also kept here, so that a full storage quota does not lift the protection before a reload.
const confirmed = new Set<string>()

/** Call only after a hybrid grant from the node was opened. */
export function confirmHybridAccessPeer(nodeId: string): void {
  confirmed.add(nodeId)
  try {
    localStorage.setItem(hybridAccessPeerPrefix + nodeId, '1')
  } catch {
    // See `confirmed`.
  }
}

export function isHybridAccessPeer(nodeId: string): boolean {
  if (confirmed.has(nodeId)) return true
  try {
    return localStorage.getItem(hybridAccessPeerPrefix + nodeId) !== null
  } catch {
    return false
  }
}
