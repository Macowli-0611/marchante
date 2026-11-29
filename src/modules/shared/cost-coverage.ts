/** Un costo positivo queda registrado directamente. Un cero requiere confirmación. */
export function hasRecordedCost(costCop: number, zeroCostConfirmed: boolean) {
  return costCop > 0 || zeroCostConfirmed;
}

export function lineMissingCost(line: { unitCostCop: number; zeroCostConfirmed: boolean }) {
  return !hasRecordedCost(line.unitCostCop, line.zeroCostConfirmed);
}

export function missingCostMessage(salesCount: number) {
  const subject = salesCount === 1 ? 'Una venta tiene' : `${salesCount} ventas tienen`;
  return `${subject} productos sin costo confirmado. La ganancia del periodo puede estar sobreestimada.`;
}
