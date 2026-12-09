/** Espeja `GET /professionals/me/earnings` (ENG-194). */
export type EarningState = 'COBRADO' | 'REEMBOLSO_PARCIAL' | 'REEMBOLSADO' | 'REEMBOLSO_PENDIENTE';

/** Dónde está la plata (ENG-213): retenida por MercadoPago, disponible o sin dato. */
export type ReleaseState = 'A_LIBERAR' | 'LIBERADO' | 'SIN_DATO';

export interface EarningRow {
  appointmentId: string;
  paidAt: string;
  date: string;
  startTime: string;
  patient: string;
  amount: number;
  refunded: number;
  refundPending: number;
  /** `null` en los pagos anteriores a la comisión. */
  commissionPercent: number | null;
  commission: number | null;
  /** `null` si MercadoPago no informó el costo. */
  mercadopagoFee: number | null;
  /** Deuda con MediConnect descontada de este cobro. */
  debtRecovered: number;
  net: number;
  state: EarningState;
  refundPercent: number | null;
  releaseAt: string | null;
  release: ReleaseState;
}

export interface EarningsTotals {
  cobrado: number;
  reembolsado: number;
  comision: number;
  costoMercadoPago: number;
  deudaRecuperada: number;
  neto: number;
  pendiente: number;
  aLiberar: number;
  liberado: number;
  turnos: number;
}

export interface EarningsView {
  from: string;
  to: string;
  currency: string;
  totals: EarningsTotals;
  rows: EarningRow[];
  pagina: number;
  hayMas: boolean;
  /** Los pacientes con cobros en el período, sin filtrar. */
  pacientes: string[];
}

export type EarningsOrder = 'RECIENTES' | 'ANTIGUOS' | 'MAYOR_MONTO';

/** Recortan la tabla, los totales y el Excel por igual. */
export interface EarningsFilters {
  estado?: EarningState;
  paciente?: string;
  orden?: EarningsOrder;
}

/** Espeja `GET /professionals/me/debts` (ADR-019 §5): lo que se usa en "Mis cobros". */
export interface MyDebtsView {
  totalBalance: number;
  nextDelistAt: string | null;
  delisted: boolean;
  recoveryCapPercent: number;
}
