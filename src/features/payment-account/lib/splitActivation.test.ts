import { describe, expect, it } from 'vitest';
import type { PublicConfig } from '../../../shared/config/publicConfig';
import type { PaymentAccountView } from '../types';
import { splitActivationNotice } from './splitActivation';

const cuenta = (extra: Partial<PaymentAccountView> = {}): PaymentAccountView => ({
  available: true,
  status: 'SIN_VINCULAR',
  mpUserId: null,
  linkedAt: null,
  liveMode: null,
  ...extra,
});

const config = (paymentsSplit?: PublicConfig['paymentsSplit']) =>
  ({ paymentsSplit }) as PublicConfig;

const FECHA = '2027-01-15T03:00:00.000Z';

describe('splitActivationNotice (ENG-255)', () => {
  it('avisa la fecha a quien no vinculó, con el split apagado', () => {
    expect(splitActivationNotice(cuenta(), config({ enabled: false, startsAt: FECHA }))).toEqual({
      kind: 'upcoming',
      startsAt: FECHA,
    });
  });

  it('con el split prendido avisa que no aparece, aunque no pueda vincular', () => {
    expect(
      splitActivationNotice(
        cuenta({ available: false, status: 'REVOCADA' }),
        config({ enabled: true, startsAt: null }),
      ),
    ).toEqual({ kind: 'active' });
  });

  it.each(['VINCULADA', 'ERROR'] as const)('con la cuenta %s no avisa nada', (status) => {
    expect(
      splitActivationNotice(cuenta({ status }), config({ enabled: true, startsAt: FECHA })),
    ).toBeNull();
  });

  it('sin fecha, con el split apagado o sin datos, no avisa nada', () => {
    expect(splitActivationNotice(cuenta(), config({ enabled: false, startsAt: null }))).toBeNull();
    expect(splitActivationNotice(cuenta(), config())).toBeNull();
    expect(splitActivationNotice(undefined, config({ enabled: true, startsAt: null }))).toBeNull();
    expect(splitActivationNotice(cuenta(), undefined)).toBeNull();
  });
});
