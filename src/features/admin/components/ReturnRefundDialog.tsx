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
  const [checked, setChecked] = useState(false);
  const fieldId = useId();
  const helpId = useId();
  const checkHelpId = useId();

  const trimmed = note.trim();
  const tooShort = trimmed.length < MIN_SETTLEMENT_NOTE;
  // Sin la cuenta del profesional no se puede consultar MercadoPago: lo
  // confirma el administrador por fuera y queda en la auditoría.
  const manualCheck = refund?.manualCheck ?? null;
  const missingCheck = manualCheck !== null && !checked;
  const paciente = refund ? `${refund.patient.firstName} ${refund.patient.lastName}` : '';

  function cerrar() {
    mark.reset();
    setNote('');
    setTouched(false);
    setChecked(false);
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
        if (!refund || tooShort || missingCheck) return;
        mark.mutate(
          {
            id: refund.id,
            note: trimmed,
            ...(manualCheck !== null && { verifiedWithoutMercadoPago: true }),
          },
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
          {refund.mercadopagoRefundId && manualCheck === null && (
            <p className="mt-3 font-semibold text-tag-warm-ink">
              Este reembolso ya se había pedido en MercadoPago ({refund.mercadopagoRefundId}). Antes
              de transferir, verificá allá que no se haya acreditado.
            </p>
          )}
          {manualCheck !== null && (
            <div className="mt-3 grid gap-1.5">
              <p id={checkHelpId} className="font-semibold text-tag-warm-ink">
                {manualCheck === 'VERIFICADO_EN_MERCADOPAGO'
                  ? `El profesional ya no tiene la cuenta de MercadoPago vinculada y este reembolso ya se había pedido (${refund.mercadopagoRefundId ?? 'sin número'}): no podemos ver si se acreditó. Pedile que lo busque desde su cuenta antes de transferir.`
                  : 'El profesional ya no tiene la cuenta de MercadoPago vinculada: no podemos ver si el paciente reclamó el pago a su banco. Si lo hizo, ya recuperó la plata. Preguntale antes de transferir.'}
              </p>
              <label className="flex items-start gap-2 text-sm text-ink">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={(e) => setChecked(e.target.checked)}
                  aria-describedby={checkHelpId}
                  aria-invalid={touched && missingCheck}
                  className="mt-0.5 h-4 w-4 accent-brand"
                />
                {manualCheck === 'VERIFICADO_EN_MERCADOPAGO'
                  ? 'Verifiqué que en MercadoPago figura rechazado o cancelado.'
                  : 'El paciente me confirmó que no reclamó el pago a su banco.'}
              </label>
              {touched && missingCheck && (
                <p className="text-xs text-danger">
                  Confirmalo antes de registrar la devolución. Anotá en la nota cómo lo verificaste.
                </p>
              )}
            </div>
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
