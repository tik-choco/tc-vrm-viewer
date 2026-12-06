import { glb } from './vrmFixtures.js'

/** A generated humanoid skeleton with bone names, parents and local offsets. */
const SKELETON: [bone: string, parent: string | undefined, translation: [number, number, number]][] = [
  ['hips', undefined, [0, 1, 0]],
  ['spine', 'hips', [0, 0.1, 0]],
  ['chest', 'spine', [0, 0.1, 0]],
  ['neck', 'chest', [0, 0.2, 0]],
  ['head', 'neck', [0, 0.1, 0]],
  ['leftUpperLeg', 'hips', [0.1, -0.05, 0]],
  ['leftLowerLeg', 'leftUpperLeg', [0, -0.4, 0]],
  ['leftFoot', 'leftLowerLeg', [0, -0.4, 0]],
  ['rightUpperLeg', 'hips', [-0.1, -0.05, 0]],
  ['rightLowerLeg', 'rightUpperLeg', [0, -0.4, 0]],
  ['rightFoot', 'rightLowerLeg', [0, -0.4, 0]],
  ['leftUpperArm', 'chest', [0.15, 0.1, 0]],
  ['leftLowerArm', 'leftUpperArm', [0.25, 0, 0]],
  ['leftHand', 'leftLowerArm', [0.25, 0, 0]],
  ['rightUpperArm', 'chest', [-0.15, 0.1, 0]],
  ['rightLowerArm', 'rightUpperArm', [-0.25, 0, 0]],
  ['rightHand', 'rightLowerArm', [-0.25, 0, 0]],
]

function skeletonNodes() {
  const index = new Map(SKELETON.map(([bone], i) => [bone, i]))
  const nodes: { name: string; translation: number[]; children?: number[] }[] =
    SKELETON.map(([bone, , translation]) => ({ name: bone, translation }))
  SKELETON.forEach(([, parent], child) => {
    if (parent === undefined) return
    const node = nodes[index.get(parent)!]
    node.children ??= []
    node.children.push(child)
  })
  return { nodes, index }
}

export function loadableVrm1(): Uint8Array {
  const { nodes, index } = skeletonNodes()
  return glb({
    asset: { version: '2.0' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes,
    extensionsUsed: ['VRMC_vrm'],
    extensions: {
      VRMC_vrm: {
        specVersion: '1.0',
        meta: { name: 'Test model 1.0', authors: ['Test'], licenseUrl: 'https://vrm.dev/licenses/1.0/' },
        humanoid: { humanBones: Object.fromEntries([...index].map(([bone, node]) => [bone, { node }])) },
      },
    },
  })
}

export function loadableVrm0(): Uint8Array {
  const { nodes, index } = skeletonNodes()
  return glb({
    asset: { version: '2.0' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes,
    extensionsUsed: ['VRM'],
    extensions: {
      VRM: {
        specVersion: '0.0',
        meta: { title: 'Test model 0.x', author: 'Test', licenseName: 'Redistribution_Prohibited' },
        humanoid: { humanBones: [...index].map(([bone, node]) => ({ bone, node })) },
      },
    },
  })
}

/** A one-second VRMA: the spine bends from 0 to 0.5 rad around Z, and the hips rise by 0.1. */
export function loadableVrma(): Uint8Array {
  const times = [0, 1]
  const rotations = [0, 0, 0, 1, 0, 0, Math.sin(0.25), Math.cos(0.25)]
  const translations = [0, 1, 0, 0, 1.1, 0]
  const values = [...times, ...rotations, ...translations]
  const floatSize = Float32Array.BYTES_PER_ELEMENT
  const bin = new Uint8Array(values.length * floatSize)
  const view = new DataView(bin.buffer)
  values.forEach((value, index) => view.setFloat32(index * floatSize, value, true))
  const json = {
    asset: { version: '2.0' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ name: 'hips', translation: [0, 1, 0], children: [1] }, { name: 'spine', translation: [0, 0.1, 0] }],
    buffers: [{ byteLength: bin.byteLength }],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: bin.byteLength }],
    accessors: [
      { bufferView: 0, byteOffset: 0, componentType: 5126, count: 2, type: 'SCALAR', min: [0], max: [1] },
      { bufferView: 0, byteOffset: times.length * floatSize, componentType: 5126, count: 2, type: 'VEC4' },
      { bufferView: 0, byteOffset: (times.length + rotations.length) * floatSize, componentType: 5126, count: 2, type: 'VEC3' },
    ],
    animations: [{
      samplers: [{ input: 0, output: 1, interpolation: 'LINEAR' }, { input: 0, output: 2, interpolation: 'LINEAR' }],
      channels: [
        { sampler: 0, target: { node: 1, path: 'rotation' } },
        { sampler: 1, target: { node: 0, path: 'translation' } },
      ],
    }],
    extensionsUsed: ['VRMC_vrm_animation'],
    extensions: {
      VRMC_vrm_animation: {
        specVersion: '1.0',
        humanoid: { humanBones: { hips: { node: 0 }, spine: { node: 1 } } },
      },
    },
  }
  return glb(json, bin)
}
