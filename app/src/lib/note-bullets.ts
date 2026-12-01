export function noteBullets(notes: string): string[] {
  const segmenter = new Intl.Segmenter(undefined, { granularity: 'sentence' })
  return notes.split(/\r?\n/).flatMap((line) => Array.from(segmenter.segment(line), (part) => part.segment.trim().replace(/^[-•]\s*/, '')).filter(Boolean))
}
