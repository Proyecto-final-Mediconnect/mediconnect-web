import { useId, useState } from 'react';
import { formatMoney } from '../../../shared/lib/formatMoney';
import { ConfirmDialog } from '../../../shared/ui/ConfirmDialog';
import { MAX_SETTLEMENT_NOTE, MIN_SETTLEMENT_NOTE, type ManualRefund } from '../api/adminDebtsApi';
import { useMarkRefundReturned } from '../hooks/useAdmin';

/**
 * Registrar que MediConnect ya le devolvió al paciente un reembolso que no
 * pudo salir por MercadoPago (ENG-261). La nota queda en la auditoría.
 */
export function ReturnRefundDialog({
  refund,
  onClose,
  onDone,
}: {
  refund: ManualRefund | null;
  onClose: () => void;
  /** `conflict`: otro administrador ya lo registró. */
  onDone: (message: string, kind: 'ok' | 'conflict') => void;
}) {
  const mark = useMarkRefundReturned();
  const [note, setNote] = useState('');
  const [touched, setTouched] = useState(false);
  const fieldId = useId();
  const helpId = useId();

  const trimmed = note.trim();
  const tooShort = trimmed.length < MIN_SETTLEMENT_NOTE;
  const paciente = refund ? `${refund.patient.firstName} ${refund.patient.lastName}` : '';

  function cerrar() {
    mark.reset();
    setNote('');
    setTouched(false);
    onClose();
  }

  return (
    <ConfirmDialog
      open={refund !== null}
      titulo={`¿Ya le devolviste la plata a ${paciente}?`}
      confirmar={mark.isPending ? 'Registrando…' : 'Registrar devolución'}
      cancelar="Volver"
      pendiente={mark.isPending}
      onCancel={cerrar}
      onConfirm={() => {
        setTouched(true);
        if (!refund || tooShort) return;
        mark.mutate(
          { id: refund.id, note: trimmed },
          {
            onSuccess: () => {
              onDone(`Registraste la devolución a ${paciente}.`, 'ok');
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
      {refund && (
        <>
          <p>
            Usalo después de transferirle{' '}
            <span className="font-semibold text-ink">{formatMoney(refund.amount, 'ARS', 2)}</span>{' '}
            al paciente. El reembolso sale de esta lista; la deuda del profesional sigue abajo hasta
            que se recupere.
          </p>
          {refund.mercadopagoRefundId && (
            <p className="mt-3 font-semibold text-tag-warm-ink">
              Este reembolso ya se había pedido en MercadoPago ({refund.mercadopagoRefundId}). Antes
              de transferir, verificá allá que no se haya acreditado.
            </p>
          )}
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
              placeholder="Por ejemplo: transferencia del 14/12, comprobante 4821."
              className="rounded-[10px] border border-line px-3 py-2 text-sm text-ink focus:border-brand focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
            />
            <p
              id={helpId}
              className={`text-xs ${touched && tooShort ? 'text-danger' : 'text-muted'}`}
            >
              {touched && tooShort
                ? `Escribí al menos ${MIN_SETTLEMENT_NOTE} caracteres: queda en la auditoría.`
                : 'Queda en la auditoría junto con quién registró la devolución.'}
            </p>
          </div>
          {mark.isError && (mark.error as { status?: number }).status !== 409 && (
            <p role="alert" className="mt-3 text-danger">
              {mark.error.message}
            </p>
          )}
        </>
      )}
    </ConfirmDialog>
  );
}
