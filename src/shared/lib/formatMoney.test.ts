import { describe, expect, it } from 'vitest';
import { formatMoney } from './formatMoney';

describe('formatMoney', () => {
  it('pesos sin espacio entre el símbolo y el número, como en mobile', () => {
    expect(formatMoney(18000, 'ARS')).toBe('$18.000');
    expect(formatMoney(0, 'ARS')).toBe('$0');
  });

  it('un código de moneda inválido no rompe: muestra el código y el número', () => {
    expect(formatMoney(15000, 'XX')).toBe('$15.000');
  });

  it('con un código de letras conserva el espacio', () => {
    expect(formatMoney(15000, 'USD')).not.toMatch(/[A-Z]\d/);
  });
});

describe('formatMoney con centavos (ENG-212)', () => {
  it('test_should_show_cents_only_when_present_given_two_decimals', () => {
    expect(formatMoney(980.55, 'ARS', 2)).toBe('$980,55');
    expect(formatMoney(1500, 'ARS', 2)).toBe('$1.500');
    // Sin el parámetro, los precios siguen sin centavos.
    expect(formatMoney(980.55, 'ARS')).toBe('$981');
  });

  it('test_should_pad_cents_to_two_digits_given_one_decimal', () => {
    expect(formatMoney(4.3, 'ARS', 2)).toBe('$4,30');
    expect(formatMoney(90.7, 'ARS', 2)).toBe('$90,70');
    expect(formatMoney(-4.3, 'ARS', 2)).toBe('-$4,30');
    expect(formatMoney(100.004, 'ARS', 2)).toBe('$100');
  });
});
