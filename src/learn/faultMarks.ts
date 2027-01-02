// Marks what is broken in an exhibit: a red frame around it and a tag that says what happened.
import * as THREE from 'three'
import type { Fault } from './kit'

/** Room for the caption, in pixels */
const CAPTION = 370
/** Height of a tag with its margin, in pixels */
const TAG = 30
/** How far the middle of a tag floats above its point, in pixels */
const TAG_UP = 27
const RED = new THREE.Color('#ff3d2e')

export class FaultMarks {
  private marks = new Map<string, { fault: Fault; group: THREE.Group; tag: HTMLDivElement }>()
  private line = new THREE.MeshBasicMaterial({ color: RED, toneMapped: false })
  private fill = new THREE.MeshBasicMaterial({ color: RED, transparent: true, opacity: 0.12, depthWrite: false, toneMapped: false })

  constructor(faults: Record<string, Fault>, scene: THREE.Scene, tags: HTMLElement) {
    for (const [id, fault] of Object.entries(faults)) {
      const group = new THREE.Group()
      group.visible = false
      const box = new THREE.BoxGeometry(1, 1, 1)
      const body = new THREE.Mesh(box, this.fill)
      body.scale.set(...fault.size)
      group.add(body)
      const bar = THREE.MathUtils.clamp(Math.max(...fault.size) * 0.008, 0.012, 0.05)
      // The twelve edges: four along each axis
      for (const axis of [0, 1, 2]) for (const a of [-0.5, 0.5]) for (const b of [-0.5, 0.5]) {
        const [u, w] = [0, 1, 2].filter((n) => n !== axis)
        const edge = new THREE.Mesh(box, this.line)
        const size = [bar, bar, bar]
        const pos = [0, 0, 0]
        size[axis] = fault.size[axis] + bar
        pos[u] = a * fault.size[u]
        pos[w] = b * fault.size[w]
        edge.scale.set(size[0], size[1], size[2])
        edge.position.set(pos[0], pos[1], pos[2])
        group.add(edge)
      }
      scene.add(group)
      const tag = document.createElement('div')
      tag.textContent = fault.label
      tag.dataset.fault = id
      tag.style.cssText = 'position:absolute;left:0;top:0;padding:5px 9px;border-radius:4px;font:bold 12px/1.2 monospace;white-space:nowrap;background:#c8281b;color:#fff;z-index:3;visibility:hidden'
      tags.append(tag)
      this.marks.set(id, { fault, group, tag })
    }
  }

  show(ids: string[]) {
    for (const [id, { group }] of this.marks) group.visible = ids.includes(id)
  }

  /** Pulses slowly. `seconds` is null with reduced motion, and the mark stays steady */
  update(seconds: number | null) {
    const level = seconds === null ? 1 : 0.7 + 0.3 * Math.sin(seconds * 4)
    this.line.color.copy(RED).multiplyScalar(level)
    this.fill.opacity = 0.13 * level
    for (const { fault, group } of this.marks.values()) if (group.visible) group.position.copy(fault.at())
  }

  /** Keeps each tag just above its frame */
  place(camera: THREE.Camera, width: number, height: number, label: { x: number; y: number; w: number; h: number } | null) {
    const placed: { x: number; y: number; half: number }[] = []
    for (const { fault, group, tag } of this.marks.values()) {
      const p = fault.at()
      p.y += fault.size[1] / 2
      p.project(camera)
      const seen = group.visible && p.z < 1 && Math.abs(p.x) < 1 && Math.abs(p.y) < 1
      tag.style.visibility = seen ? 'visible' : 'hidden'
      if (!seen) continue
      // Whole on screen, even when the fault is near an edge
      const half = tag.offsetWidth / 2 + 4
      // The caption sits in the top left corner, and takes the whole width of a phone
      const top = width > 600 ? 44 : 146
      let y = Math.max(top, ((1 - p.y) / 2) * height)
      const left = y < 124 && width > 600 ? CAPTION + half : half
      const x = Math.min(width - half, Math.max(left, ((p.x + 1) / 2) * width))
      // The example's label stays readable: the tag goes above it, or below where there is no room
      const middle = y - TAG_UP
      if (label && Math.abs(label.x - x) < label.w + half && Math.abs(label.y - middle) < label.h + TAG / 2) {
        const above = label.y - label.h - TAG / 2 + TAG_UP
        y = above >= top ? above : label.y + label.h + TAG / 2 + TAG_UP
      }
      // Two tags never cover each other: the later one moves below
      for (const o of placed) if (Math.abs(o.x - x) < o.half + half && Math.abs(o.y - y) < TAG) y = o.y + TAG
      placed.push({ x, y, half })
      tag.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, calc(-100% - 14px))`
    }
  }
}
