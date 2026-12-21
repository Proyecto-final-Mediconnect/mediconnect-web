// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { EarningsBreakdown } from './EarningsBreakdown';
import type { AppointmentEarnings } from '../types/appointment';

const ACREDITADO: AppointmentEarnings = {
  commissionPercent: 10,
  isFirstConsultation: true,
  commission: 1500,
  netBeforeMercadoPago: 13500,
  mercadopagoFee: 980.55,
  debtRecovered: 0,
  net: 12519.45,
};

afterEach(cleanup);

const fila = (texto: RegExp) => screen.getByText(texto).closest('div');

describe('EarningsBreakdown (ENG-212)', () => {
  it('test_should_show_commission_mp_fee_and_net_given_credited_payment', () => {
    render(<EarningsBreakdown price={15000} currency="ARS" earnings={ACREDITADO} />);

    // ENG-300: el porcentaje y el porqué, debajo del título.
    const comision = fila(/10 % por ser la primera consulta de este paciente/);
    expect(comision).toHaveTextContent('Comisión de MediConnect');
    expect(comision).toHaveTextContent(/1\.500/);
    expect(fila(/Cargo de MercadoPago/)).toHaveTextContent(/980,55/);
    expect(fila(/^Te queda$/)).toHaveTextContent(/12\.519,45/);
    expect(screen.queryByText(/Saldo pendiente/)).toBeNull();
  });

  it('test_should_not_estimate_mp_fee_given_payment_not_credited', () => {
    render(
      <EarningsBreakdown
        price={15000}
        currency="ARS"
        earnings={{
          ...ACREDITADO,
          commissionPercent: 5,
          isFirstConsultation: false,
          commission: 750,
          netBeforeMercadoPago: 14250,
          mercadopagoFee: null,
          net: null,
        }}
      />,
    );

    expect(fila(/consulta siguiente/)).toHaveTextContent(/750/);
    expect(fila(/Cargo de MercadoPago/)).toHaveTextContent('Se informa al acreditarse el pago');
    expect(fila(/antes del cargo de MercadoPago/)).toHaveTextContent(/14\.250/);
  });

  it('test_should_show_debt_line_given_recovered_debt', () => {
    render(
      <EarningsBreakdown
        price={15000}
        currency="ARS"
        earnings={{ ...ACREDITADO, debtRecovered: 500, net: 12019.45 }}
      />,
    );

    expect(fila(/Saldo pendiente descontado/)).toHaveTextContent(/500/);
    expect(fila(/^Te queda$/)).toHaveTextContent(/12\.019,45/);
  });
});
