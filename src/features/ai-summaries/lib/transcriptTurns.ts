import type { TranscriptSegment } from '../types/aiSummary';

/** Frases seguidas de la misma persona, que se muestran juntas. */
export interface TranscriptTurn {
  speaker: TranscriptSegment['speaker'];
  segments: TranscriptSegment[];
}

/** Agrupa las frases seguidas del mismo hablante, sin cambiar el orden. */
export function groupTurns(segments: TranscriptSegment[]): TranscriptTurn[] {
  const turns: TranscriptTurn[] = [];
  for (const segment of segments) {
    const last = turns.at(-1);
    if (last && last.speaker === segment.speaker) last.segments.push(segment);
    else turns.push({ speaker: segment.speaker, segments: [segment] });
  }
  return turns;
}
