import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { VRMAnimationLoaderPlugin, createVRMAnimationClip, VRMAnimation } from '@pixiv/three-vrm-animation'
import type { VRM } from '@pixiv/three-vrm'

export type { VRMAnimation }

export type VrmAnimationHandle = {
  mixer: THREE.AnimationMixer
  action: THREE.AnimationAction
}

export function createSampleAnimation(): VRMAnimation {
  const animation = new VRMAnimation()
  animation.duration = 3
  const times = [0, 0.75, 1.5, 2.25, 3]
  const rollAxis = new THREE.Vector3(0, 0, 1)
  const rotation = new THREE.Quaternion()
  animation.humanoidTracks.rotation.set('spine', new THREE.QuaternionKeyframeTrack(
    'spine.quaternion',
    times,
    [0, 0.22, 0, -0.22, 0].flatMap((angle) => rotation.setFromAxisAngle(rollAxis, angle).toArray()),
  ))
  return animation
}

const loader = new GLTFLoader()
loader.register((parser) => new VRMAnimationLoaderPlugin(parser))

export async function loadVrmAnimationFromBytes(bytes: Uint8Array): Promise<VRMAnimation> {
  const arrayBuffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
  const gltf = await loader.parseAsync(arrayBuffer, '')
  const animations = gltf.userData.vrmAnimations as VRMAnimation[] | undefined
  const animation = animations?.[0]
  if (!animation) throw new Error('No VRM animation found in this file')
  return animation
}

export function playVrmAnimation(vrm: VRM, animation: VRMAnimation): VrmAnimationHandle {
  const clip = createVRMAnimationClip(animation, vrm)
  const mixer = new THREE.AnimationMixer(vrm.scene)
  const action = mixer.clipAction(clip)
  action.play()
  return { mixer, action }
}
