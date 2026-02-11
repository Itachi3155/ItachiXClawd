-- Korrektur-Migration: Bestehende salary_entries mit korrekten Brutto-Netto-Werten aktualisieren

-- Temporaere Funktion fuer progressive Steuerberechnung
CREATE OR REPLACE FUNCTION temp_calculate_progressive_tax(tax_base numeric) 
RETURNS numeric AS $$
DECLARE
  tax numeric := 0;
  bracket1 numeric;
  bracket2 numeric;
  bracket3 numeric;
BEGIN
  -- 0% auf die ersten 250 EUR
  bracket1 := LEAST(tax_base, 250);
  tax := tax + bracket1 * 0.00;
  
  -- 8% auf 250-450 EUR
  bracket2 := LEAST(GREATEST(tax_base - 250, 0), 200);
  tax := tax + bracket2 * 0.08;
  
  -- 10% auf alles ueber 450 EUR
  bracket3 := GREATEST(tax_base - 450, 0);
  tax := tax + bracket3 * 0.10;
  
  RETURN ROUND(tax, 2);
END;
$$ LANGUAGE plpgsql;

-- Alle bestehenden Eintraege aktualisieren
UPDATE salary_entries se
SET 
  -- Brutto = base_salary + sum(bonuses) (total_salary enthielt bereits das Brutto)
  gross_salary = COALESCE(se.total_salary, se.base_salary),
  
  -- Tax Class aus users-Tabelle holen (Default: 1)
  tax_class = COALESCE(
    (SELECT u.tax_class FROM users u WHERE u.id = se.agent_id),
    1
  ),
  
  -- Rentenbeitrag: 5% fuer Steuerklasse 1, 0% fuer Steuerklasse 2
  pension_contribution = CASE 
    WHEN COALESCE((SELECT u.tax_class FROM users u WHERE u.id = se.agent_id), 1) = 1 
    THEN ROUND(COALESCE(se.total_salary, se.base_salary) * 0.05, 2)
    ELSE 0 
  END,
  
  -- Steuerbasis = Brutto - Rentenbeitrag
  tax_base = COALESCE(se.total_salary, se.base_salary) - CASE 
    WHEN COALESCE((SELECT u.tax_class FROM users u WHERE u.id = se.agent_id), 1) = 1 
    THEN ROUND(COALESCE(se.total_salary, se.base_salary) * 0.05, 2)
    ELSE 0 
  END,
  
  -- Einkommensteuer: Progressive Berechnung
  income_tax = temp_calculate_progressive_tax(
    COALESCE(se.total_salary, se.base_salary) - CASE 
      WHEN COALESCE((SELECT u.tax_class FROM users u WHERE u.id = se.agent_id), 1) = 1 
      THEN ROUND(COALESCE(se.total_salary, se.base_salary) * 0.05, 2)
      ELSE 0 
    END
  ),
  
  -- Netto = Brutto - Rentenbeitrag - Steuer
  net_salary = COALESCE(se.total_salary, se.base_salary) 
    - CASE 
        WHEN COALESCE((SELECT u.tax_class FROM users u WHERE u.id = se.agent_id), 1) = 1 
        THEN ROUND(COALESCE(se.total_salary, se.base_salary) * 0.05, 2)
        ELSE 0 
      END
    - temp_calculate_progressive_tax(
        COALESCE(se.total_salary, se.base_salary) - CASE 
          WHEN COALESCE((SELECT u.tax_class FROM users u WHERE u.id = se.agent_id), 1) = 1 
          THEN ROUND(COALESCE(se.total_salary, se.base_salary) * 0.05, 2)
          ELSE 0 
        END
      )
WHERE se.gross_salary = 0 OR se.gross_salary IS NULL OR se.net_salary = 0 OR se.net_salary IS NULL;

-- Temporaere Funktion wieder entfernen
DROP FUNCTION IF EXISTS temp_calculate_progressive_tax(numeric);