import { useId, useState } from 'react';
import { formatMoney } from '../../../shared/lib/formatMoney';
import { ConfirmDialog } from '../../../shared/ui/ConfirmDialog';
import { MAX_SETTLEMENT_NOTE, MIN_SETTLEMENT_NOTE, type AdminDebt } from '../api/adminDebtsApi';
import { useSettleDebt } from '../hooks/useAdmin';

/**
 * Registrar que el profesional saldó una deuda por fuera de la app (ENG-253),
 * por ejemplo con una transferencia. Salda el saldo entero y, si era su última
 * deuda vencida, vuelve al catálogo. La nota queda en la auditoría.
 */
export function SettleDebtDialog({
  debt,
  onClose,
  onDone,
}: {
  debt: AdminDebt | null;
  onClose: () => void;
  /** `conflict`: otro administrador la saldó o el saldo cambió recién. */
  onDone: (message: string, kind: 'ok' | 'conflict') => void;
}) {
  const settle = useSettleDebt();
  const [note, setNote] = useState('');
  const [touched, setTouched] = useState(false);
  const fieldId = useId();
  const helpId = useId();

  const trimmed = note.trim();
  const tooShort = trimmed.length < MIN_SETTLEMENT_NOTE;
  const nombre = debt ? `${debt.professional.firstName} ${debt.professional.lastName}` : '';

  function cerrar() {
    settle.reset();
    setNote('');
    setTouched(false);
    onClose();
  }

  return (
    <ConfirmDialog
      open={debt !== null}
      titulo={`¿Registrar el pago de ${nombre}?`}
      confirmar={settle.isPending ? 'Registrando…' : 'Registrar pago'}
      cancelar="Volver"
      pendiente={settle.isPending}
      onCancel={cerrar}
      onConfirm={() => {
        setTouched(true);
        if (!debt || tooShort) return;
        settle.mutate(
          { id: debt.id, note: trimmed },
          {
            onSuccess: () => {
              onDone(
                debt.overdue
                  ? `Registraste el pago de ${nombre}. Si no tiene otra deuda vencida, ya vuelve a aparecer en el catálogo.`
                  : `Registraste el pago de ${nombre}.`,
                'ok',
              );
              cerrar();
            },
            onError: (error) => {
              if ((error as { status?: number }).status === 409) {
                onDone(error.message, 'conflict');
                cerrar();
              }
            },
          },
        );
      }}
    >
      {debt && (
        <>
          <p>
            Se salda el saldo entero:{' '}
            <span className="font-semibold text-ink">{formatMoney(debt.balance, 'ARS', 2)}</span>.
            Usalo cuando el profesional te lo pagó por fuera de la app, por ejemplo con una
            transferencia.
          </p>
          <div className="mt-4 grid gap-1.5">
            <label htmlFor={fieldId} className="text-sm font-semibold text-ink">
              Nota
            </label>
            <textarea
              id={fieldId}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              onBlur={() => setTouched(true)}
              maxLength={MAX_SETTLEMENT_NOTE}
              rows={3}
              required
              aria-invalid={touched && tooShort}
              aria-describedby={helpId}
              placeholder="Por ejemplo: transferencia del 10/12, comprobante 4821."
              className="rounded-[10px] border border-line px-3 py-2 text-sm text-ink focus:border-brand focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
            />
            <p
              id={helpId}
              className={`text-xs ${touched && tooShort ? 'text-danger' : 'text-muted'}`}
            >
              {touched && tooShort
                ? `Escribí al menos ${MIN_SETTLEMENT_NOTE} caracteres: queda en la auditoría.`
                : 'Queda en la auditoría junto con quién registró el pago.'}
            </p>
          </div>
          {settle.isError && (settle.error as { status?: number }).status !== 409 && (
            <p role="alert" className="mt-3 text-danger">
              {settle.error.message}
            </p>
          )}
        </>
      )}
    </ConfirmDialog>
  );
}
