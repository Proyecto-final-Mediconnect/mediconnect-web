import { describe, expect, it } from 'vitest';
import { checkBlockForm, type BlockForm } from './blockForm';

const HOY = '2099-09-01';
const VACIO: BlockForm = { blockDate: '', startTime: '', endTime: '', reason: '' };

describe('checkBlockForm (ENG-272)', () => {
  it('test_should_reject_given_empty_form', () => {
    expect(checkBlockForm(VACIO, HOY)).toEqual({ ok: false, message: 'Elegí una fecha' });
  });

  it('test_should_accept_full_day_given_only_a_date', () => {
    const r = checkBlockForm({ ...VACIO, blockDate: '2099-09-02' }, HOY);
    expect(r).toEqual({ ok: true, payload: { blockDate: '2099-09-02' } });
  });

  it('test_should_accept_given_date_and_valid_range_without_reason', () => {
    const r = checkBlockForm(
      { ...VACIO, blockDate: '2099-09-02', startTime: '09:00', endTime: '12:00' },
      HOY,
    );
    expect(r).toEqual({
      ok: true,
      payload: { blockDate: '2099-09-02', startTime: '09:00', endTime: '12:00' },
    });
  });

  it('test_should_keep_trimmed_reason_given_a_reason', () => {
    const r = checkBlockForm({ ...VACIO, blockDate: '2099-09-02', reason: '  Congreso ' }, HOY);
    expect(r.ok && r.payload.reason).toBe('Congreso');
  });

  it('test_should_reject_given_only_one_time', () => {
    const r = checkBlockForm({ ...VACIO, blockDate: '2099-09-02', startTime: '09:00' }, HOY);
    expect(r.ok).toBe(false);
  });

  it.each([
    ['12:00', '09:00'],
    ['09:00', '09:00'],
  ])('test_should_reject_given_end_%s_not_after_start_%s', (startTime, endTime) => {
    const r = checkBlockForm({ ...VACIO, blockDate: '2099-09-02', startTime, endTime }, HOY);
    expect(r).toEqual({
      ok: false,
      message: 'La hora de fin tiene que ser posterior a la de inicio.',
    });
  });

  it('test_should_reject_given_malformed_date', () => {
    expect(checkBlockForm({ ...VACIO, blockDate: '2/9/2099' }, HOY).ok).toBe(false);
  });

  it('test_should_reject_given_past_date', () => {
    const r = checkBlockForm({ ...VACIO, blockDate: '2099-08-31' }, HOY);
    expect(r).toEqual({ ok: false, message: 'La fecha no puede ser anterior a hoy.' });
  });

  it('test_should_accept_given_today', () => {
    expect(checkBlockForm({ ...VACIO, blockDate: HOY }, HOY).ok).toBe(true);
  });
});
