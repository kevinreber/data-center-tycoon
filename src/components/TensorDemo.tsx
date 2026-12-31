import { useState } from 'react'

const A = [[2, 1, 0, 3], [1, 0, 2, 1], [0, 3, 1, 2], [1, 2, 1, 0]]
const B = [[1, 0, 2, 1], [3, 1, 0, 2], [0, 2, 1, 1], [1, 1, 3, 0]]
const N = 4
const answer = (row: number, col: number) => A[row].reduce((sum, a, i) => sum + a * B[i][col], 0)

function Grid({ label, value, lit }: { label: string; value: (r: number, c: number) => number | string; lit: (r: number, c: number) => boolean }) {
  return (
    <div>
      <p className="mb-1 text-xs text-foreground/70">{label}</p>
      <div className="grid grid-cols-4 gap-0.5">
        {Array.from({ length: N * N }, (_, i) => {
          const r = Math.floor(i / N)
          const c = i % N
          return <span key={i} className={`flex h-6 items-center justify-center rounded-sm text-xs tabular-nums ${lit(r, c) ? 'bg-neon-cyan font-bold text-background' : 'bg-foreground/10 text-foreground'}`}>{value(r, c)}</span>
        })}
      </div>
    </div>
  )
}

/** Multiply two small grids by hand, one answer at a time, then all together as a tensor core does */
export function TensorDemo() {
  const [done, setDone] = useState(1)
  const [together, setTogether] = useState(false)
  const row = Math.floor((done - 1) / N)
  const col = (done - 1) % N
  const btn = 'cursor-pointer rounded border border-border px-2 py-1.5 text-xs text-foreground/90 hover:border-neon-cyan/50 hover:text-neon-cyan disabled:cursor-not-allowed disabled:opacity-40'
  return (
    <div className="mt-4 rounded border border-border p-3" data-testid="tensor-demo">
      <div className="grid grid-cols-3 gap-3">
        <Grid label="Grid A" value={(r, c) => A[r][c]} lit={(r) => together || r === row} />
        <Grid label="Grid B" value={(r, c) => B[r][c]} lit={(_, c) => together || c === col} />
        <Grid label="Answer" value={(r, c) => (r * N + c < done ? answer(r, c) : '')} lit={(r, c) => together || (r === row && c === col)} />
      </div>
      <p className="mt-3 min-h-10 text-sm leading-relaxed text-foreground/90" role="status">
        {together ? 'All 16 answers in one turn. That was 64 multiply-adds, and a tensor core has room for 512.'
          : <>{A[row].map((a, i) => `${a}×${B[i][col]}`).join(' + ')} = <strong>{answer(row, col)}</strong>. One core has now taken {done * N} turns.</>}
      </p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        <button type="button" disabled={done === N * N} onClick={() => setDone(done + 1)} className={btn}>Next answer</button>
        <button type="button" disabled={together} onClick={() => { setDone(N * N); setTogether(true) }} className={btn}>All at once</button>
        <button type="button" onClick={() => { setDone(1); setTogether(false) }} className={btn}>Start over</button>
      </div>
    </div>
  )
}
