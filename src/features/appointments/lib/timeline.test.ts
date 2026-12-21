import { withDeadlines } from '../testing/withDeadlines';
import { describe, expect, it } from 'vitest';
import { appointmentTimeline, refundStep } from './timeline';
import type { Appointment } from '../types/appointment';

const NOW = new Date('2026-10-22T15:00:00Z');

const BASE: Appointment = withDeadlines({
  id: 't',
  scheduledAt: '2026-10-28T13:30:00.000Z',
  date: '2026-10-28',
  startTime: '10:30',
  durationMinutes: 30,
  price: 15000,
  currency: 'ARS',
  status: 'CONFIRMADO',
  professional: null,
  patient: null,
  createdAt: '2026-10-21T21:35:00.000Z',
});

const titulos = (a: Appointment, pago: Parameters<typeof appointmentTimeline>[1] = null) =>
  appointmentTimeline(a, pago, NOW).map((p) => p.title);

describe('appointmentTimeline (ENG-178)', () => {
  it('un turno pagado: reserva, pago, confirmado y la consulta que viene', () => {
    const pasos = titulos(BASE);
    expect(pasos).toHaveLength(4);
    expect(pasos[0]).toBe('Reservaste el turno');
    expect(pasos[1]).toMatch(/^Pagaste \$15\.000 con MercadoPago$/);
    expect(pasos.slice(2)).toEqual(['Quedó confirmado', 'Consulta']);
  });

  it('visto por el profesional, los pasos hablan del paciente', () => {
    const pasos = appointmentTimeline(
      { ...BASE, status: 'COMPLETADO', rescheduledAt: '2026-10-22T12:00:00.000Z' },
      null,
      NOW,
      'PROFESIONAL',
    ).map((p) => p.title);
    expect(pasos).toEqual([
      'El paciente reservó el turno',
      'Pago acreditado',
      'Se reprogramó el turno',
      'Quedó confirmado',
      'Se realizó la consulta',
    ]);
  });

  it('test_should_date_payment_and_confirmation_given_professional_with_paid_at', () => {
    // ENG-301: el profesional no lee el pago; la fecha viene del desglose.
    const pasos = appointmentTimeline(
      {
        ...BASE,
        status: 'CONFIRMADO',
        earnings: {
          commissionPercent: 10,
          isFirstConsultation: true,
          commission: 1500,
          netBeforeMercadoPago: 13500,
          mercadopagoFee: null,
          debtRecovered: 0,
          net: null,
          paidAt: '2026-10-21T21:40:00.000Z',
        },
      },
      null,
      NOW,
      'PROFESIONAL',
    );
    const fecha = (key: string) => pasos.find((p) => p.key === key)?.when;
    expect(fecha('pago')).toBe('21 de octubre · 18:40');
    expect(fecha('confirmado')).toBe('21 de octubre · 18:40');
  });

  it('la reserva lleva la fecha en hora argentina', () => {
    expect(appointmentTimeline(BASE, null, NOW)[0].when).toBe('21 de octubre · 18:35');
  });

  it('sin pagar: falta el pago y no está confirmado', () => {
    expect(titulos({ ...BASE, status: 'RESERVADO_SIN_PAGAR' })).toEqual([
      'Reservaste el turno',
      'Falta pagarlo para confirmarlo',
      'Consulta',
    ]);
  });

  it('reprogramado y cancelado con reembolso', () => {
    expect(
      titulos(
        {
          ...BASE,
          status: 'CANCELADO',
          rescheduledAt: '2026-10-22T12:00:00.000Z',
          cancelledAt: '2026-10-22T13:00:00.000Z',
        },
        { appointmentId: 't', status: 'REEMBOLSADO', appointmentStatus: 'CANCELADO' },
      ),
    ).toEqual([
      'Reservaste el turno',
      'Te devolvimos el pago',
      'Lo reprogramaste',
      'Se canceló el turno',
    ]);
  });

  describe('estado del reembolso (ENG-174)', () => {
    const CANCELADO: Appointment = {
      ...BASE,
      status: 'CANCELADO',
      cancelledAt: '2026-10-22T13:00:00.000Z',
    };
    const PAGO_APROBADO = {
      appointmentId: 't',
      status: 'APROBADO',
      appointmentStatus: 'CANCELADO',
    } as const;

    it('un reembolso parcial acreditado dice cuánto se devolvió, después de cancelar', () => {
      const pasos = titulos(
        { ...CANCELADO, refundState: { amount: 7500, status: 'PROCESADO' } },
        PAGO_APROBADO,
      );
      expect(pasos[1]).toMatch(/^Pagaste \$15\.000/);
      expect(pasos[2]).toBe('Se canceló el turno');
      expect(pasos[3]).toMatch(/^Te devolvimos \$7\.500$/);
    });

    it('uno pendiente se ve en curso, sin decir que no se devolvió nada', () => {
      const [paso] = appointmentTimeline(
        { ...CANCELADO, refundState: { amount: 15000, status: 'PENDIENTE' } },
        PAGO_APROBADO,
        NOW,
      ).slice(-1);
      expect(paso.title).toMatch(/^Reembolso de \$15\.000 en curso$/);
      expect(paso.tone).toBe('current');
    });

    // Con uno acreditado y otro rechazado el backend manda lo acreditado como
    // monto y RECHAZADO como estado: el texto no puede afirmar esa cifra.
    // ENG-261: un rechazado lo devuelve el equipo a mano por transferencia.
    it('uno rechazado sigue en curso, sin monto, por transferencia', () => {
      const [paso] = appointmentTimeline(
        { ...CANCELADO, refundState: { amount: 7500, status: 'RECHAZADO' } },
        PAGO_APROBADO,
        NOW,
      ).slice(-1);
      expect(paso.title).toBe(
        'Te devolvemos la plata por transferencia: te escribimos para coordinarlo',
      );
      expect(paso.title).not.toMatch(/\$/);
      expect(paso.tone).toBe('current');
    });

    it('test_should_say_transfer_given_refund_returned_manually', () => {
      const [paso] = appointmentTimeline(
        {
          ...CANCELADO,
          refundState: { amount: 15000, status: 'PROCESADO', returnedManually: true },
        },
        PAGO_APROBADO,
        NOW,
      ).slice(-1);
      expect(paso.title).toMatch(/^Te devolvimos \$15\.000 por transferencia$/);
      expect(paso.tone).toBe('done');
    });

    it('uno total con el pago ya reembolsado no repite "te devolvimos el pago"', () => {
      const pasos = titulos(
        { ...CANCELADO, refundState: { amount: 15000, status: 'PROCESADO' } },
        { ...PAGO_APROBADO, status: 'REEMBOLSADO' },
      );
      expect(pasos).not.toContain('Te devolvimos el pago');
      expect(pasos.at(-1)).toMatch(/^Te devolvimos \$15\.000$/);
    });

    it('un liberado con reembolso lo muestra después de liberar el horario', () => {
      const pasos = titulos(
        { ...BASE, status: 'LIBERADO', refundState: { amount: 15000, status: 'PROCESADO' } },
        { ...PAGO_APROBADO, appointmentStatus: 'LIBERADO' },
      );
      expect(pasos.at(-2)).toBe('Se liberó el horario porque no se pagó a tiempo');
      expect(pasos.at(-1)).toMatch(/^Te devolvimos \$15\.000$/);
    });

    // El backend no le manda el reembolso al profesional; si algún día llegara,
    // no se le muestra un texto pensado para el paciente.
    it('el profesional no ve el paso del reembolso', () => {
      const pasos = appointmentTimeline(
        { ...CANCELADO, refundState: { amount: 7500, status: 'PROCESADO' } },
        PAGO_APROBADO,
        NOW,
        'PROFESIONAL',
      ).map((p) => p.key);
      expect(pasos).not.toContain('reembolso');
    });

    it('un estado que no conoce no muestra nada', () => {
      const refundState = {
        amount: 7500,
        status: 'NUEVO',
      } as unknown as Appointment['refundState'];
      expect(refundStep({ ...CANCELADO, refundState })).toBeNull();
    });

    it('un cancelado sin pago no muestra nada de reembolso', () => {
      const pasos = titulos({ ...CANCELADO, refundState: null });
      expect(pasos.join(' ')).not.toMatch(/reembolso|devolvi/i);
    });

    it('con un backend anterior (sin el campo) se ve como antes', () => {
      expect('refundState' in CANCELADO).toBe(false);
      expect(titulos(CANCELADO, { ...PAGO_APROBADO, status: 'REEMBOLSADO' })).toContain(
        'Te devolvimos el pago',
      );
    });
  });

  it('liberado por falta de pago', () => {
    expect(titulos({ ...BASE, status: 'LIBERADO' })).toContain(
      'Se liberó el horario porque no se pagó a tiempo',
    );
  });

  it('completado', () => {
    expect(titulos({ ...BASE, status: 'COMPLETADO' })).toContain('Tuviste la consulta');
  });
});

describe('appointmentTimeline cuando cancela el profesional (ENG-204)', () => {
  const PRO = { id: 'pro', firstName: 'Ana', lastName: 'Pérez' };
  const PAC = { id: 'pac', firstName: 'Julián', lastName: 'Paciente' };
  const CANCELADO_POR_PRO: Appointment = {
    ...BASE,
    professional: PRO,
    patient: PAC,
    status: 'A_REPROGRAMAR',
    cancelledBy: 'PROFESIONAL',
    cancelledAt: '2026-10-22T14:00:00.000Z',
    cancellationReason: 'Congreso',
    reprogramDeadline: '2026-10-24T14:00:00.000Z',
  };

  it('a reprogramar, visto por el paciente: quién canceló y qué tiene que elegir', () => {
    const pasos = appointmentTimeline(CANCELADO_POR_PRO, null, NOW);
    expect(pasos.map((p) => p.title)).toEqual([
      'Reservaste el turno',
      'Pagaste $15.000 con MercadoPago',
      'Quedó confirmado',
      'Ana Pérez canceló el turno',
      'Elegí otro horario o pedí el reembolso del 100 % (hasta el 24 de octubre · 11:00)',
    ]);
    expect(pasos.at(-1)?.tone).toBe('current');
    expect(pasos.at(-2)?.when).toBe('22 de octubre · 11:00');
  });

  it('a reprogramar, visto por el profesional', () => {
    const titulos = appointmentTimeline(CANCELADO_POR_PRO, null, NOW, 'PROFESIONAL').map(
      (p) => p.title,
    );
    expect(titulos).toContain('Cancelaste el turno');
    expect(titulos.at(-1)).toBe(
      'Julián tiene que elegir otro horario o el reembolso (hasta el 24 de octubre · 11:00)',
    );
  });

  it('el paciente eligió el reembolso', () => {
    const titulos = appointmentTimeline(
      {
        ...CANCELADO_POR_PRO,
        status: 'CANCELADO',
        refundState: { amount: 15000, status: 'PROCESADO' },
      },
      null,
      NOW,
    ).map((p) => p.title);
    expect(titulos.slice(-3)).toEqual([
      'Ana Pérez canceló el turno',
      'Elegiste el reembolso del 100 %',
      'Te devolvimos $15.000',
    ]);
  });

  it('venció el plazo y el sistema devolvió el 100 %', () => {
    const titulos = appointmentTimeline(
      {
        ...CANCELADO_POR_PRO,
        status: 'CANCELADO',
        cancelledBy: 'SISTEMA',
        refundState: { amount: 15000, status: 'PROCESADO' },
      },
      null,
      NOW,
    ).map((p) => p.title);
    expect(titulos.slice(-3)).toEqual([
      'Ana Pérez canceló el turno',
      'Venció el plazo para elegir otro horario',
      'Te devolvimos $15.000',
    ]);
  });

  it('el paciente eligió otro horario (ENG-203): vuelve a confirmado y lo cuenta', () => {
    const titulos = appointmentTimeline(
      { ...CANCELADO_POR_PRO, status: 'CONFIRMADO', reprogramDeadline: null },
      null,
      NOW,
    ).map((p) => p.title);
    expect(titulos).toEqual([
      'Reservaste el turno',
      'Pagaste $15.000 con MercadoPago',
      'Ana Pérez canceló el turno',
      'Elegiste otro horario',
      'Quedó confirmado',
      'Consulta',
    ]);
    expect(
      appointmentTimeline(
        { ...CANCELADO_POR_PRO, status: 'CONFIRMADO' },
        null,
        NOW,
        'PROFESIONAL',
      ).map((p) => p.title),
    ).toContain('Julián eligió otro horario');
  });

  it('una cancelación del paciente sigue diciendo "Se canceló el turno"', () => {
    const titulos = appointmentTimeline(
      { ...BASE, status: 'CANCELADO', cancelledBy: 'PACIENTE' },
      null,
      NOW,
    ).map((p) => p.title);
    expect(titulos.at(-1)).toBe('Se canceló el turno');
  });
});

describe('appointmentTimeline de una consulta que no se realizó (ENG-237)', () => {
  const PRO = { id: 'pro', firstName: 'Ana', lastName: 'Pérez' };
  const PAC = { id: 'pac', firstName: 'Julián', lastName: 'Paciente' };
  const SIN_PROFESIONAL: Appointment = {
    ...BASE,
    professional: PRO,
    patient: PAC,
    status: 'A_REPROGRAMAR',
    cancelledBy: 'PROFESIONAL',
    cancelledAt: '2026-10-22T14:00:00.000Z',
    cancellationReason: 'El profesional no se conectó a la consulta.',
    reprogramDeadline: '2026-10-24T14:00:00.000Z',
    reprogramCause: 'AUSENCIA_PROFESIONAL',
  };

  it('no dice "canceló" si el profesional no se conectó', () => {
    const paciente = appointmentTimeline(SIN_PROFESIONAL, null, NOW).map((p) => p.title);
    expect(paciente).toContain('Ana Pérez no se conectó a la consulta');
    expect(paciente.join(' ')).not.toContain('canceló');

    const profesional = appointmentTimeline(SIN_PROFESIONAL, null, NOW, 'PROFESIONAL').map(
      (p) => p.title,
    );
    expect(profesional).toContain('No te conectaste a la consulta');
  });

  it('la falla técnica se cuenta como tal, también después de elegir otro horario', () => {
    const titulos = appointmentTimeline(
      { ...SIN_PROFESIONAL, status: 'CONFIRMADO', reprogramCause: 'FALLA_TECNICA' },
      null,
      NOW,
    ).map((p) => p.title);
    expect(titulos).toContain('Ana Pérez informó una falla técnica');
    expect(titulos).toContain('Elegiste otro horario');
  });
});
