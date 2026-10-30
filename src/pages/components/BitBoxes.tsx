// Shows bits as a row of boxes: filled = 1, empty = 0.
export default function BitBoxes({ label, bits }: { label: string; bits: number[] }) {
  return (
    <div className="bits">
      <span className="bits-label">{label}</span>
      {bits.map((b, i) => (
        // key includes the value, so a bit that changes re-mounts and plays its flip animation
        <span key={`${i}-${b}`} className={b ? 'bit on' : 'bit'}>
          {b}
        </span>
      ))}
    </div>
  )
}
