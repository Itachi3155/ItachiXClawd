/**
 * Gehaltsberechnungs-Utilities fuer Kosovo Steuerrecht
 * 
 * Steuerklasse 1 (Kosovo): 5% Rentenbeitrag, dann progressive Steuer
 * Steuerklasse 2 (Ausland): 0% Rentenbeitrag, nur progressive Steuer
 * 
 * Progressive Steuerstaffelung:
 * - 0% auf 0-250 EUR
 * - 8% auf 250-450 EUR
 * - 10% auf alles ueber 450 EUR
 */

export interface SalaryCalculationResult {
  grossSalary: number;
  pensionContribution: number;
  taxBase: number;
  incomeTax: number;
  netSalary: number;
  taxClass: number;
}

export interface SalaryComponents {
  baseSalary: number;
  bonuses: number[];
  rankingBonus: number;
}

/**
 * Berechnet die progressive Einkommensteuer nach Kosovo-Staffelung
 * 
 * @param taxBase - Steuerbasis (Brutto minus Rentenbeitrag)
 * @returns Steuerbetrag
 */
export function calculateProgressiveTax(taxBase: number): number {
  if (taxBase <= 0) return 0;
  
  let tax = 0;
  
  // 0% auf die ersten 250 EUR
  // bracket1 = min(taxBase, 250), keine Steuer
  
  // 8% auf 250-450 EUR (also 200 EUR Spanne)
  if (taxBase > 250) {
    const bracket2Amount = Math.min(taxBase - 250, 200);
    tax += bracket2Amount * 0.08;
  }
  
  // 10% auf alles ueber 450 EUR
  if (taxBase > 450) {
    const bracket3Amount = taxBase - 450;
    tax += bracket3Amount * 0.10;
  }
  
  return Math.round(tax * 100) / 100; // Auf 2 Dezimalstellen runden
}

/**
 * Berechnet das Bruttogehalt aus allen Komponenten
 * 
 * @param components - Gehaltskomponenten (Grundgehalt, Boni, Ranking-Bonus)
 * @returns Bruttogehalt
 */
export function calculateGrossSalary(components: SalaryComponents): number {
  const bonusTotal = components.bonuses.reduce((sum, bonus) => sum + (bonus || 0), 0);
  return components.baseSalary + bonusTotal + components.rankingBonus;
}

/**
 * Berechnet das Nettogehalt basierend auf Steuerklasse
 * 
 * Steuerklasse 1 (Kosovo): 5% Rentenbeitrag
 * Steuerklasse 2 (Ausland): 0% Rentenbeitrag
 * 
 * @param grossSalary - Bruttogehalt
 * @param taxClass - Steuerklasse (1 oder 2)
 * @returns Vollstaendige Berechnung mit allen Zwischenwerten
 */
export function calculateNetSalary(grossSalary: number, taxClass: number): SalaryCalculationResult {
  // Rentenbeitrag: 5% bei Steuerklasse 1, 0% bei Steuerklasse 2
  const pensionRate = taxClass === 1 ? 0.05 : 0.00;
  const pensionContribution = Math.round(grossSalary * pensionRate * 100) / 100;
  
  // Steuerbasis = Brutto - Rente
  const taxBase = Math.round((grossSalary - pensionContribution) * 100) / 100;
  
  // Progressive Steuer berechnen
  const incomeTax = calculateProgressiveTax(taxBase);
  
  // Netto = Brutto - Rente - Steuer
  const netSalary = Math.round((grossSalary - pensionContribution - incomeTax) * 100) / 100;
  
  return {
    grossSalary: Math.round(grossSalary * 100) / 100,
    pensionContribution,
    taxBase,
    incomeTax,
    netSalary,
    taxClass,
  };
}

/**
 * Vollstaendige Gehaltsberechnung von Komponenten bis Netto
 * 
 * @param components - Gehaltskomponenten
 * @param taxClass - Steuerklasse (1 oder 2)
 * @returns Vollstaendige Berechnung
 */
export function calculateFullSalary(
  components: SalaryComponents,
  taxClass: number
): SalaryCalculationResult {
  const grossSalary = calculateGrossSalary(components);
  return calculateNetSalary(grossSalary, taxClass);
}

/**
 * Formatiert einen Geldbetrag fuer die Anzeige
 * Mit Tausendertrennzeichen im deutschen Format (1.234,56 EUR)
 * 
 * @param amount - Betrag
 * @returns Formatierter String mit EUR
 */
export function formatCurrency(amount: number): string {
  return `${amount.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
}

/**
 * Gibt das Label fuer eine Steuerklasse zurueck
 * 
 * @param taxClass - Steuerklasse (1 oder 2)
 * @returns Label-String
 */
export function getTaxClassLabel(taxClass: number | null): string {
  if (taxClass === 1) return "Steuerklasse 1 (Kosovo)";
  if (taxClass === 2) return "Steuerklasse 2 (Ausland)";
  return "Nicht definiert";
}

/**
 * Gibt das kurze Label fuer eine Steuerklasse zurueck
 * 
 * @param taxClass - Steuerklasse (1 oder 2)
 * @returns Kurzes Label
 */
export function getTaxClassShortLabel(taxClass: number | null): string {
  if (taxClass === 1) return "Kosovo";
  if (taxClass === 2) return "Ausland";
  return "-";
}
