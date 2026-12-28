import { firstUseCopy, type FirstUseCopy } from '../firstUseCopy.js'
import { useEffect, useRef, useState } from 'preact/hooks'
import type { JSX } from 'preact'
import './TcStorageImportPanel.css'
import { File as FileIcon, Folder, Link2, Loader } from 'lucide-preact'
import type { AccessRequestKey } from '../storage/accessGrantCrypto.js'
import { createAccessRequestKey, decryptFolderKeyGrant } from '../storage/accessGrantCrypto.js'
import { accessGrantSuite, accessGrantVersion, createHybridAccessRequestKey, decryptFolderKeyHybrid, hybridAccessRequestId, type HybridAccessRequestKey } from '../storage/accessGrantHybrid.js'
import { confirmHybridAccessPeer, isHybridAccessPeer } from '../storage/hybridAccessPeers.js'
import { matchesFolderKeyHash } from '../storage/folderKeyProof.js'
import { loadEncryptedFileFromMist, loadEncryptedFolderFromMist } from '../storage/mistStorage.js'
import type { FileRecord, FolderBundle } from '../storage/domain.js'
import { formatBytes } from '../storage/domain.js'
import { joinRoomReceiveOnly, sendToPeer } from '../p2p/p2pMist.js'
import { signShareEnvelope, verifyShareEnvelope } from '../p2p/p2pEnvelope.js'
import { isEd25519DidKey } from '@tik-choco/mistseed/identity/core'
import { readShareLink, useShareLinkImport, type PendingShare } from '../share/shareLinks.js'
import type { MistModule, ShareEnvelope } from '../p2p/p2pTypes.js'

type Phase = 'idle' | 'parsed' | 'requesting' | 'denied' | 'loading-folder' | 'folder-ready' | 'error'

type RequestEntry = {
  requestId: string
  accessKey: AccessRequestKey
  hybridKey: HybridAccessRequestKey
  requesterDid: string
  folderId: string
  folderName: string | undefined
  folderKeyHash: string
  ownerNodeId: string
  accessGrantMode: 'owner' | 'shared'
  roomId: string
}

// An owner that supports the hybrid method waits for that request when only the P-256 one arrived,
// so a lost message needs a resend.
const requestResendIntervalMs = 30_000

type TcStorageImportPanelProps = {
  copy?: FirstUseCopy
  mistAvailable: boolean
  mist: MistModule | undefined
  nodeId: string
  did: string | undefined
  onImportFile: (file: FileRecord) => Promise<void>
}

export function TcStorageImportPanel({ copy = firstUseCopy.en, mistAvailable, mist, nodeId, did, onImportFile }: TcStorageImportPanelProps): JSX.Element {
  const [linkInput, setLinkInput] = useState('')
  const [share, setShare] = useState<PendingShare | undefined>(undefined)
  const [phase, setPhase] = useState<Phase>('idle')
  const [message, setMessage] = useState<string | undefined>(undefined)
  const [folderBundle, setFolderBundle] = useState<FolderBundle | undefined>(undefined)
  const [busyFileId, setBusyFileId] = useState<string | undefined>(undefined)
  const [importedFileId, setImportedFileId] = useState<string | undefined>(undefined)

  const requestRef = useRef<RequestEntry | undefined>(undefined)
  const requestAttemptRef = useRef(0)
  const folderKeyRef = useRef<string | undefined>(undefined)
  const joinedRoomRef = useRef<(() => void) | undefined>(undefined)
  const resendTimerRef = useRef<ReturnType<typeof setInterval> | undefined>(undefined)

  const stopResending = () => {
    clearInterval(resendTimerRef.current)
    resendTimerRef.current = undefined
  }

  const clearRequest = () => {
    stopResending()
    requestAttemptRef.current += 1
    requestRef.current = undefined
    folderKeyRef.current = undefined
    joinedRoomRef.current?.()
    joinedRoomRef.current = undefined
  }

  useEffect(() => clearRequest, [mist])

  const reset = (nextShare: PendingShare | undefined) => {
    clearRequest()
    setFolderBundle(undefined)
    setImportedFileId(undefined)
    setMessage(undefined)
    setShare(nextShare)
    setPhase(nextShare ? 'parsed' : 'idle')
  }

  useShareLinkImport((linked) => {
    setLinkInput('')
    reset(linked)
  })

  const handleParse = () => {
    const parsed = parseShareInput(linkInput)
    if (!parsed) {
      reset(undefined)
      setPhase('error')
      setMessage('Paste the share URL copied from tc-storage or its #tc-share=... fragment. If you have an exported .json bundle, use Choose a file in the sidebar to open it.')
      return
    }
    reset(parsed)
  }

  const handleEnvelope = (envelope: ShareEnvelope) => {
    const entry = requestRef.current
    if (!entry || envelope.requestId !== entry.requestId) return
    if (envelope.type === 'folder-access-denied') {
      void handleDenial(envelope, entry)
      return
    }
    if (envelope.type === 'folder-access-grant' || envelope.type === 'folder-access-grant-v2') {
      void handleGrant(envelope, entry)
      return
    }
    if ((envelope.type === 'folder-share' || envelope.type === 'folder-state') && envelope.folderId === entry.folderId && envelope.cid && folderKeyRef.current) {
      void loadFolder(envelope.cid, folderKeyRef.current, entry)
    }
  }

  // Anyone in the room can see the request id, so only a signed denial from the owner named in the
  // share link counts; anything else is ignored and the request goes on. Every published tc-storage
  // signs its denials and names the requester in targetNodeId, so there is no unsigned legacy form
  // to accept. The target must match: the owner may deny someone else who reused this request id.
  // With shared approval any member may answer, but only the owner's DID is known here; a later
  // grant from another member still opens the folder.
  const handleDenial = async (envelope: ShareEnvelope, entry: RequestEntry) => {
    if (envelope.from !== entry.ownerNodeId || envelope.targetNodeId !== entry.requesterDid || envelope.folderId !== entry.folderId) return
    const verified = await verifyShareEnvelope(envelope).catch(() => false)
    // A late denial must not hide a folder whose key has already arrived.
    if (!verified || requestRef.current !== entry || folderKeyRef.current) return
    stopResending()
    setPhase('denied')
    setMessage('The folder owner denied this access request.')
  }

  const handleGrant = async (envelope: ShareEnvelope, entry: RequestEntry) => {
    const hybrid = envelope.type === 'folder-access-grant-v2'
    // A method this version does not know: keep waiting.
    if (hybrid && (envelope.accessVersion !== accessGrantVersion || envelope.accessSuite !== accessGrantSuite)) return
    try {
      const verified = await verifyShareEnvelope(envelope)
      if (requestRef.current !== entry) return
      if (!verified) {
        setPhase('error')
        setMessage('Could not verify the access grant signature.')
        return
      }
      if (entry.accessGrantMode === 'shared') {
        if (!isEd25519DidKey(envelope.from)) {
          setPhase('error')
          setMessage('The access grant sender is not a valid did:key.')
          return
        }
      } else if (envelope.from !== entry.ownerNodeId) {
        setPhase('error')
        setMessage('The access grant did not come from the folder owner.')
        return
      }
      if (!hybrid && isHybridAccessPeer(envelope.from)) {
        // A late or replayed grant must not hide a folder that is already open.
        if (folderKeyRef.current) return
        setPhase('error')
        setMessage('Refused an access grant that uses an older, weaker method. Ask the sender to update tc-storage and approve the request again.')
        return
      }
      if (!envelope.accessGrantCipherText || !envelope.accessGrantIv || !envelope.accessGrantPublicKey || (hybrid && !envelope.accessGrantKemCipherText)) {
        setPhase('error')
        setMessage('The access grant is missing required fields.')
        return
      }
      const folderKey = hybrid
        ? await decryptFolderKeyHybrid({
          cipherText: envelope.accessGrantCipherText,
          iv: envelope.accessGrantIv,
          kemCipherText: envelope.accessGrantKemCipherText ?? '',
          publicKey: envelope.accessGrantPublicKey,
        }, entry.hybridKey, {
          roomId: entry.roomId,
          folderId: entry.folderId,
          folderKeyHash: entry.folderKeyHash,
          requestId: entry.requestId,
          requesterNodeId: entry.requesterDid,
          approverNodeId: envelope.from,
        })
        : await decryptFolderKeyGrant({
          cipherText: envelope.accessGrantCipherText,
          iv: envelope.accessGrantIv,
          privateKey: entry.accessKey.privateKey,
          publicKey: envelope.accessGrantPublicKey,
        })
      if (requestRef.current !== entry) return
      if (!matchesFolderKeyHash(entry.folderId, folderKey, entry.folderKeyHash)) {
        setPhase('error')
        setMessage('The granted folder key does not match the share link.')
        return
      }
      if (hybrid) confirmHybridAccessPeer(envelope.from)
      stopResending()
      folderKeyRef.current = folderKey
      const cid = envelope.cid
      if (cid) {
        await loadFolder(cid, folderKey, entry)
      } else {
        setMessage('Access granted. Waiting for the folder manifest...')
      }
    } catch (error) {
      if (requestRef.current !== entry) return
      setPhase('error')
      setMessage(describeError(error, 'Could not process the access grant'))
    }
  }

  const loadFolder = async (cid: string, folderKey: string, entry: RequestEntry) => {
    setPhase('loading-folder')
    setMessage(undefined)
    try {
      const bundle = await loadEncryptedFolderFromMist(cid, folderKey, { nodeId })
      if (requestRef.current !== entry) return
      setFolderBundle(bundle)
      setPhase('folder-ready')
    } catch (error) {
      if (requestRef.current !== entry) return
      setPhase('error')
      setMessage(describeError(error, 'Could not load the shared folder'))
    }
  }

  // Offers both methods at once instead of falling back after a timeout: whoever can hold back
  // messages could force a timeout. An owner that supports the hybrid method ignores the P-256-only
  // request because of its requestId, an older one ignores the unknown type of the hybrid request.
  const sendAccessRequest = async (mist: MistModule, entry: RequestEntry) => {
    const common = {
      from: entry.requesterDid,
      roomId: entry.roomId,
      sentAt: new Date().toISOString(),
      clock: 0,
      folderId: entry.folderId,
      folderName: entry.folderName,
      accessGrantMode: entry.accessGrantMode,
      folderKeyHash: entry.folderKeyHash,
      targetNodeId: entry.accessGrantMode === 'shared' ? undefined : entry.ownerNodeId,
      requestId: entry.requestId,
    }
    const envelopes: ShareEnvelope[] = [{
      ...common,
      type: 'folder-access-request-v2',
      accessVersion: accessGrantVersion,
      accessSuite: accessGrantSuite,
      accessPublicKey: entry.hybridKey.publicKey,
      accessKemPublicKey: entry.hybridKey.kemPublicKey,
    }]
    // Only the owner may answer and is known to support the hybrid method: do not offer less.
    if (entry.accessGrantMode === 'shared' || !isHybridAccessPeer(entry.ownerNodeId)) {
      envelopes.push({ ...common, type: 'folder-access-request', accessPublicKey: entry.accessKey.publicKey })
    }
    const signed = await Promise.all(envelopes.map(signShareEnvelope))
    if (requestRef.current !== entry) return
    for (const envelope of signed) sendToPeer(mist, entry.ownerNodeId, envelope)
  }

  const requestFolderAccess = async () => {
    if (!share || share.type !== 'folder-share' || !share.folderId) return
    if (!mist) {
      setPhase('error')
      setMessage('Failed to load the mistlib P2P engine.')
      return
    }
    if (!did) {
      setMessage('Waiting for the local DID identity to be ready...')
      return
    }
    if (!share.ownerNodeId || !isEd25519DidKey(share.ownerNodeId)) {
      setPhase('error')
      setMessage('This share link is not signed with a valid owner DID.')
      return
    }
    if (!share.folderKeyHash) {
      setPhase('error')
      setMessage('This share link is missing folder key verification data.')
      return
    }
    clearRequest()
    const attempt = requestAttemptRef.current
    setPhase('requesting')
    setMessage('Requesting access from the folder owner...')
    try {
      const accessKey = await createAccessRequestKey()
      const hybridKey = await createHybridAccessRequestKey()
      if (requestAttemptRef.current !== attempt) return
      const entry: RequestEntry = {
        requestId: hybridAccessRequestId(hybridKey),
        accessKey,
        hybridKey,
        requesterDid: did,
        folderId: share.folderId,
        folderName: share.folderName,
        folderKeyHash: share.folderKeyHash,
        ownerNodeId: share.ownerNodeId,
        accessGrantMode: share.accessGrantMode === 'shared' ? 'shared' : 'owner',
        roomId: share.roomId,
      }
      requestRef.current = entry
      joinedRoomRef.current = joinRoomReceiveOnly(mist, nodeId, share.roomId, handleEnvelope)
      await sendAccessRequest(mist, entry)
      // An answer may have arrived, or the request may have been replaced, while signing.
      if (requestRef.current !== entry || folderKeyRef.current) return
      resendTimerRef.current = setInterval(() => {
        sendAccessRequest(mist, entry).catch(() => { /* the next tick tries again */ })
      }, requestResendIntervalMs)
    } catch (error) {
      if (requestAttemptRef.current !== attempt) return
      clearRequest()
      setPhase('error')
      setMessage(describeError(error, 'Could not send the access request'))
    }
  }

  const importFileShare = async () => {
    if (!share || share.type !== 'file-share' || !share.cid || !share.key) return
    setBusyFileId(share.fileId ?? share.cid)
    setMessage(undefined)
    try {
      const bundle = await loadEncryptedFileFromMist(share.cid, share.key, { nodeId })
      await onImportFile(bundle.file)
      setImportedFileId(bundle.file.id)
      setMessage(`Imported "${bundle.file.name}" into the library.`)
    } catch (error) {
      setPhase('error')
      setMessage(describeError(error, 'Could not import the shared file'))
    } finally {
      setBusyFileId(undefined)
    }
  }

  const loadFolderFile = async (file: FileRecord) => {
    if (!folderKeyRef.current) return
    const cid = file.lastCid
    if (!cid) {
      setMessage(`"${file.name}" has no stored content to load.`)
      return
    }
    setBusyFileId(file.id)
    setMessage(undefined)
    try {
      const bundle = await loadEncryptedFileFromMist(cid, folderKeyRef.current, { nodeId })
      await onImportFile(bundle.file)
      setImportedFileId(bundle.file.id)
      setMessage(`Imported "${bundle.file.name}" into the library.`)
    } catch (error) {
      setMessage(describeError(error, `Could not load "${file.name}"`))
    } finally {
      setBusyFileId(undefined)
    }
  }

  if (!mistAvailable) {
    return (
      <div class="tc-import tc-import--setup card anim-in">
        <div class="tc-import__setup-head">
          <span class="tc-import__setup-icon" aria-hidden="true">
            <Link2 size={16} />
          </span>
          <span class="card__title">Share import unavailable</span>
        </div>
        <p class="tc-import__setup-text">Failed to load the mistlib P2P engine. Try reloading the page.</p>
      </div>
    )
  }

  return (
    <div class="tc-import">
      {phase === 'idle' && (
        <p class="empty-state__text">
          {copy.storageShareLinkSource}{' '}
          <a href="https://tik-choco.github.io/tc-storage/" target="_blank" rel="noopener">TC Storage</a>
        </p>
      )}
      <p class="empty-state__text" id="tc-import-guidance">
        {copy.storageGuidance}
      </p>
      <form
        class="tc-import__form"
        onSubmit={(event: JSX.TargetedEvent<HTMLFormElement>) => {
          event.preventDefault()
          handleParse()
        }}
      >
        <div class="field">
          <label class="field__label" for="tc-import-link">
            tc-storage share link
          </label>
          <input
            id="tc-import-link"
            class="input"
            type="text"
            aria-describedby="tc-import-guidance"
            value={linkInput}
            onInput={(event) => setLinkInput(event.currentTarget.value)}
            placeholder="Paste a tc-storage share URL or #tc-share=... fragment"
          />
        </div>
        <button type="submit" class="btn btn--primary btn--block">
          {copy.storageOpenShareLink}
        </button>
      </form>

      {phase === 'error' && message && (
        <p class="banner banner--error" role="alert">
          {message}
        </p>
      )}

      {share?.type === 'file-share' && (phase === 'parsed' || (phase === 'error' && importedFileId === undefined)) && (
        <div class="card tc-import__card anim-in">
          <div class="tc-import__card-head">
            <span class="tc-import__badge" aria-hidden="true">
              <FileIcon size={18} />
            </span>
            <div class="tc-import__card-headings">
              <span class="section-heading">File share</span>
              <span class="tc-import__card-title truncate" title={share.fileName ?? 'Untitled file'}>
                {share.fileName ?? 'Untitled file'}
              </span>
            </div>
          </div>
          {message && phase !== 'error' && <p class="banner banner--info">{message}</p>}
          <button
            type="button"
            class="btn btn--primary btn--block"
            disabled={Boolean(busyFileId)}
            onClick={() => void importFileShare()}
          >
            {busyFileId ? 'Importing...' : 'Import'}
          </button>
        </div>
      )}

      {share?.type === 'folder-share' && phase === 'parsed' && (
        <div class="card tc-import__card anim-in">
          <div class="tc-import__card-head">
            <span class="tc-import__badge" aria-hidden="true">
              <Folder size={18} />
            </span>
            <div class="tc-import__card-headings">
              <span class="section-heading">Folder share</span>
              <span class="tc-import__card-title truncate" title={share.folderName ?? 'Untitled folder'}>
                {share.folderName ?? 'Untitled folder'}
              </span>
            </div>
          </div>
          <button type="button" class="btn btn--primary btn--block" onClick={() => void requestFolderAccess()}>
            Request access
          </button>
        </div>
      )}

      {phase === 'requesting' && (
        <div class="card tc-import__card anim-in">
          <p class="tc-import__status">
            <span class="spin" aria-hidden="true">
              <Loader size={15} />
            </span>
            Waiting for approval...
          </p>
          <SkeletonRows />
        </div>
      )}

      {phase === 'denied' && (
        <div class="card tc-import__card anim-in">
          <p class="banner banner--error" role="alert">
            {message ?? 'Access denied.'}
          </p>
          <button type="button" class="btn btn--block" onClick={() => void requestFolderAccess()}>
            Retry
          </button>
        </div>
      )}

      {phase === 'loading-folder' && (
        <div class="card tc-import__card anim-in">
          <p class="tc-import__status">
            <span class="spin" aria-hidden="true">
              <Loader size={15} />
            </span>
            Loading folder...
          </p>
          <SkeletonRows />
        </div>
      )}

      {phase === 'folder-ready' && folderBundle && (
        <div class="card tc-import__card anim-in">
          <div class="tc-import__card-head">
            <span class="tc-import__badge" aria-hidden="true">
              <Folder size={18} />
            </span>
            <div class="tc-import__card-headings">
              <span class="section-heading">
                Shared folder <span class="section-heading__count">{folderBundle.files.length}</span>
              </span>
              <span class="tc-import__card-title truncate" title={folderBundle.folder.name}>
                {folderBundle.folder.name}
              </span>
            </div>
          </div>
          {message && <p class="banner banner--info">{message}</p>}
          {folderBundle.files.length === 0 ? (
            <p class="empty-state__text">This folder has no files. Use Choose a file in the sidebar to load a local model.</p>
          ) : (
            <ul class="tc-import__files">
              {folderBundle.files.map((file) => (
                <li key={file.id} class={isVrmFile(file) ? 'tc-import__file' : 'tc-import__file tc-import__file--dim'}>
                  <div class="tc-import__file-info">
                    <span class="tc-import__file-name truncate" title={file.name}>
                      {file.name}
                    </span>
                    <span class="tc-import__file-meta">
                      {formatBytes(file.size)}
                      {!isVrmFile(file) && ' · not a VRM'}
                    </span>
                  </div>
                  <button
                    type="button"
                    class="btn btn--sm tc-import__file-action"
                    disabled={busyFileId === file.id}
                    onClick={() => void loadFolderFile(file)}
                  >
                    {busyFileId === file.id ? 'Loading...' : importedFileId === file.id ? 'Imported' : 'Load'}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}

function SkeletonRows(): JSX.Element {
  return (
    <div class="tc-import__skeletons" aria-hidden="true">
      <span class="skeleton tc-import__skeleton-row" />
      <span class="skeleton tc-import__skeleton-row tc-import__skeleton-row--short" />
      <span class="skeleton tc-import__skeleton-row tc-import__skeleton-row--shorter" />
    </div>
  )
}

function isVrmFile(file: FileRecord): boolean {
  return /\.vrm$/i.test(file.name) || /vrm|gltf-binary|glb/i.test(file.mimeType)
}

function parseShareInput(value: string): PendingShare | undefined {
  const trimmed = value.trim()
  if (!trimmed) return undefined
  if (trimmed.includes('#')) return readShareLink(trimmed.slice(trimmed.indexOf('#')))
  if (trimmed.startsWith('tc-share=')) return readShareLink(`#${trimmed}`)
  return readShareLink(`#tc-share=${trimmed}`)
}

function describeError(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback
}
