import { BONUS_RATES } from '@/lib/constants';

/**
 * Calculate conversion rate
 */
export function calculateConversionRate(sales: number, calls: number): number {
  if (calls === 0) return 0;
  return Math.round((sales / calls) * 100 * 100) / 100; // Round to 2 decimal places
}

/**
 * Calculate netto conversion rate
 */
export function calculateNettoConversionRate(sales: number, cancellations: number, calls: number): number {
  if (calls === 0) return 0;
  const nettoSales = Math.max(0, sales - cancellations);
  return Math.round((nettoSales / calls) * 100 * 100) / 100; // Round to 2 decimal places
}

/**
 * Calculate bonus amount based on NCR
 */
export function calculateBonusAmount(sales: number, cancellations: number, calls: number): number {
  const ncr = calculateNettoConversionRate(sales, cancellations, calls);
  const nettoContracts = Math.max(0, sales - cancellations);
  
  if (ncr > BONUS_RATES.HIGH.threshold) {
    return nettoContracts * BONUS_RATES.HIGH.rate;
  } else if (ncr >= BONUS_RATES.MEDIUM.threshold) {
    return nettoContracts * BONUS_RATES.MEDIUM.rate;
  } else {
    return nettoContracts * BONUS_RATES.LOW.rate;
  }
}

/**
 * Get bonus tier based on NCR
 */
export function getBonusTier(ncr: number): 'high' | 'medium' | 'low' {
  if (ncr > BONUS_RATES.HIGH.threshold) return 'high';
  if (ncr >= BONUS_RATES.MEDIUM.threshold) return 'medium';
  return 'low';
}

/**
 * Format currency amount
 */
export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('de-DE', {
    style: 'currency',
    currency: 'EUR',
  }).format(amount);
}

/**
 * Format percentage
 */
export function formatPercentage(value: number): string {
  return `${value.toFixed(2)}%`;
}

/**
 * Get category display name
 */
export function getCategoryDisplayName(category: string): string {
  const displayNames: Record<string, string> = {
    freenet: 'Freenet',
    klarmobil: 'Klarmobil',
  };
  
  return displayNames[category] || category;
}

/**
 * Validate sales data
 */
export function validateSalesData(data: {
  calls: number;
  sales: number;
  cancellations: number;
}): string[] {
  const errors: string[] = [];
  
  if (data.calls < 0) errors.push('Anrufe müssen mindestens 0 sein');
  if (data.sales < 0) errors.push('Sales müssen mindestens 0 sein');
  if (data.cancellations < 0) errors.push('Stornos müssen mindestens 0 sein');
  if (data.sales > data.calls) errors.push('Sales können nicht höher als Anrufe sein');
  if (data.cancellations > data.sales) errors.push('Stornos können nicht höher als Sales sein');
  
  return errors;
}

/**
 * Calculate team totals
 */
export function calculateTeamTotals(salesData: Array<{
  calls: number;
  sales: number;
  cancellations: number;
}>) {
  const totals = salesData.reduce(
    (acc, item) => ({
      calls: acc.calls + item.calls,
      sales: acc.sales + item.sales,
      cancellations: acc.cancellations + item.cancellations,
    }),
    { calls: 0, sales: 0, cancellations: 0 }
  );
  
  return {
    ...totals,
    conversionRate: calculateConversionRate(totals.sales, totals.calls),
    nettoConversionRate: calculateNettoConversionRate(totals.sales, totals.cancellations, totals.calls),
    bonusAmount: calculateBonusAmount(totals.sales, totals.cancellations, totals.calls),
  };
}