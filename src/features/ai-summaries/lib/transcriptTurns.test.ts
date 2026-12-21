import { describe, expect, it } from 'vitest';
import type { TranscriptSegment } from '../types/aiSummary';
import { groupTurns } from './transcriptTurns';

const seg = (speaker: TranscriptSegment['speaker'], startSec: number): TranscriptSegment => ({
  speaker,
  startSec,
  text: `t${startSec}`,
});

describe('groupTurns (ENG-270)', () => {
  it('test_should_group_consecutive_segments_of_same_speaker', () => {
    const turns = groupTurns([
      seg('PROFESIONAL', 1),
      seg('PACIENTE', 2),
      seg('PACIENTE', 3),
      seg('PROFESIONAL', 4),
    ]);

    expect(turns.map((t) => [t.speaker, t.segments.map((s) => s.startSec)])).toEqual([
      ['PROFESIONAL', [1]],
      ['PACIENTE', [2, 3]],
      ['PROFESIONAL', [4]],
    ]);
  });

  it('test_should_return_empty_given_no_segments', () => {
    expect(groupTurns([])).toEqual([]);
  });
});
