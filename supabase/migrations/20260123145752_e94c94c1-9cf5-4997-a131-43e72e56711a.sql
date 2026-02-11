-- Erweitere salary_entries mit Brutto-Netto-Berechnungsspalten
ALTER TABLE salary_entries
ADD COLUMN IF NOT EXISTS gross_salary numeric NOT NULL DEFAULT 0,
ADD COLUMN IF NOT EXISTS pension_contribution numeric NOT NULL DEFAULT 0,
ADD COLUMN IF NOT EXISTS tax_base numeric NOT NULL DEFAULT 0,
ADD COLUMN IF NOT EXISTS income_tax numeric NOT NULL DEFAULT 0,
ADD COLUMN IF NOT EXISTS net_salary numeric NOT NULL DEFAULT 0,
ADD COLUMN IF NOT EXISTS tax_class integer DEFAULT NULL;

-- Kommentare hinzufuegen fuer Dokumentation
COMMENT ON COLUMN salary_entries.gross_salary IS 'Bruttogehalt: Grundgehalt + Boni + Ranking-Bonus';
COMMENT ON COLUMN salary_entries.pension_contribution IS 'Rentenbeitrag: 5% bei Steuerklasse 1, 0% bei Steuerklasse 2';
COMMENT ON COLUMN salary_entries.tax_base IS 'Steuerbasis: Brutto - Rente';
COMMENT ON COLUMN salary_entries.income_tax IS 'Einkommensteuer nach progressiver Staffelung';
COMMENT ON COLUMN salary_entries.net_salary IS 'Nettogehalt: Brutto - Rente - Steuer';
COMMENT ON COLUMN salary_entries.tax_class IS 'Steuerklasse zum Zeitpunkt der Berechnung (1=Kosovo, 2=Ausland)';