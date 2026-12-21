import { describe, expect, it } from 'vitest';
import { FIELD_LABELS, formatDateTime, formatIssueValue } from './reconciliation';

/** ENG-254 — cómo se muestran los valores de una diferencia. */
describe('formatIssueValue', () => {
  it('los montos van con moneda y centavos si los tienen', () => {
    expect(formatIssueValue('amount', '15000.00')).toBe('$15.000');
    expect(formatIssueValue('mercadopago_fee', '980.55')).toBe('$980,55');
    expect(formatIssueValue('marketplace_fee', '1500.00')).toBe('$1.500');
  });

  it('la fecha de liberación va como fecha de Argentina', () => {
    expect(formatIssueValue('money_release_date', '2026-12-22T02:00:00.000Z')).toBe('21 de diciembre');
  });

  it('los estados, nuestros y de MercadoPago, en castellano', () => {
    expect(formatIssueValue('status', 'APROBADO')).toBe('Aprobado');
    expect(formatIssueValue('status', 'charged_back')).toBe('Contracargo');
    expect(formatIssueValue('status', 'otro_estado')).toBe('otro_estado');
  });

  it('sin dato de un lado lo dice', () => {
    expect(formatIssueValue('mercadopago_fee', null)).toBe('Sin dato');
  });

  it('la cuenta que cobró va tal cual', () => {
    expect(formatIssueValue('collector_id', '555')).toBe('555');
  });

  it('cada campo tiene su nombre', () => {
    expect(FIELD_LABELS.money_release_date).toBe('Fecha de liberación');
  });

  it('fecha y hora en hora de Argentina', () => {
    // ENG-303: mismo formato que el resto de la web.
    expect(formatDateTime('2026-12-08T09:15:00.000Z')).toBe('8 de diciembre · 06:15');
  });
});
