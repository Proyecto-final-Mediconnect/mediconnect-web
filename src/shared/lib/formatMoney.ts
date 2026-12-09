/**
 * Un monto con su moneda, como lo muestra mobile: "$18.000", sin espacio.
 *
 * `Intl` en es-AR pone un espacio duro entre el símbolo y el número ("$ 18.000")
 * y la web y la app mostraban el mismo precio de dos formas. Se arma con
 * `formatToParts` para sacar solo ese espacio.
 *
 * `Intl.NumberFormat` tira `RangeError` con un código que no sea ISO 4217: en
 * ese caso se muestra el código y el número ("XXX 15.000"), o "$15.000" si ni
 * siquiera es un código.
 *
 * `maxFractionDigits`: 0 para precios; 2 para un desglose (comisión, costo de
 * MercadoPago, neto, ENG-212), donde los renglones tienen que sumar al centavo.
 * Los centavos aparecen solo si el monto los tiene, y entonces completos:
 * "$4,30", no "$4,3".
 */
export function formatMoney(amount: number, currency: string, maxFractionDigits = 0): string {
  const escala = 10 ** maxFractionDigits;
  const minFractionDigits =
    maxFractionDigits > 0 && Math.round(Math.abs(amount) * escala) % escala !== 0
      ? maxFractionDigits
      : 0;
  try {
    const partes = new Intl.NumberFormat('es-AR', {
      style: 'currency',
      currency,
      minimumFractionDigits: minFractionDigits,
      maximumFractionDigits: maxFractionDigits,
    }).formatToParts(amount);
    // Solo se pega a un símbolo ("$"): un código ("USD 15") necesita el espacio.
    const simbolo = !/[A-Za-z]/.test(partes.find((p) => p.type === 'currency')?.value ?? '');
    return partes
      .filter((p) => !(simbolo && p.type === 'literal' && p.value.trim() === ''))
      .map((p) => p.value)
      .join('');
  } catch {
    const amountText = new Intl.NumberFormat('es-AR', {
      minimumFractionDigits: minFractionDigits,
      maximumFractionDigits: maxFractionDigits,
    }).format(amount);
    return /^[A-Za-z]{3}$/.test(currency)
      ? `${currency.toUpperCase()} ${amountText}`
      : `$${amountText}`;
  }
}
