import { forwardRef } from "react";
import { format, parseISO } from "date-fns";
import { de } from "date-fns/locale";
import { formatCurrency, getTaxClassLabel } from "@/lib/utils/salaryCalculation";
import flineLogo from "@/assets/fline-logo-new.png";

interface SalaryPdfTemplateProps {
  agentName: string;
  month: string;
  taxClass: number | null;
  baseSalary: number;
  bonuses: { name: string; amount: number }[];
  rankingPosition: number | null;
  rankingBonus: number;
  grossSalary: number;
  pensionContribution: number;
  taxBase: number;
  incomeTax: number;
  netSalary: number;
}

export const SalaryPdfTemplate = forwardRef<HTMLDivElement, SalaryPdfTemplateProps>(
  (
    {
      agentName,
      month,
      taxClass,
      baseSalary,
      bonuses,
      rankingPosition,
      rankingBonus,
      grossSalary,
      pensionContribution,
      taxBase,
      incomeTax,
      netSalary,
    },
    ref
  ) => {
    const monthDate = parseISO(month + "-01");
    const formattedMonth = format(monthDate, "MMMM yyyy", { locale: de });
    const createdDate = format(new Date(), "dd.MM.yyyy, HH:mm", { locale: de });

    // Calculate tax brackets
    const bracket2Amount = Math.min(Math.max(taxBase - 250, 0), 200);
    const bracket2Tax = bracket2Amount * 0.08;
    const bracket3Amount = Math.max(taxBase - 450, 0);
    const bracket3Tax = bracket3Amount * 0.10;

    return (
      <div
        ref={ref}
        style={{
          width: "794px",
          minHeight: "1123px",
          backgroundColor: "#ffffff",
          fontFamily: "Arial, Helvetica, sans-serif",
          color: "#1a1a2e",
          padding: "24px",
          boxSizing: "border-box",
        }}
      >
        {/* Header with Gradient - with print margin */}
        <div
          style={{
            background: "linear-gradient(135deg, #3B82F6 0%, #8B5CF6 50%, #DB5C9C 100%)",
            padding: "28px 32px",
            borderRadius: "8px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
            <img
              src={flineLogo}
              alt="FLINE Logo"
              style={{
                width: "64px",
                height: "64px",
                borderRadius: "50%",
                border: "3px solid rgba(255,255,255,0.3)",
                objectFit: "cover",
              }}
            />
            <div>
              <h1
                style={{
                  fontSize: "32px",
                  fontWeight: "400",
                  color: "#ffffff",
                  margin: "0",
                  letterSpacing: "0.15em",
                  textTransform: "uppercase",
                }}
              >
                FLINE
              </h1>
              <p style={{ color: "rgba(255,255,255,0.9)", margin: "2px 0 0", fontSize: "12px", letterSpacing: "0.05em" }}>
                A People's Company for the People!
              </p>
            </div>
          </div>
          <div style={{ textAlign: "right" }}>
            <p
              style={{
                fontSize: "11px",
                fontWeight: "500",
                color: "rgba(255,255,255,0.8)",
                margin: "0",
                textTransform: "uppercase",
                letterSpacing: "0.05em",
              }}
            >
              Gehaltsabrechnung
            </p>
            <p
              style={{
                fontSize: "22px",
                fontWeight: "600",
                color: "#ffffff",
                margin: "4px 0 0",
              }}
            >
              {formattedMonth}
            </p>
          </div>
        </div>

        {/* Content */}
        <div style={{ padding: "28px 8px" }}>
          {/* Employee Info */}
          <div
            style={{
              backgroundColor: "#f8fafc",
              borderRadius: "8px",
              padding: "18px 22px",
              marginBottom: "24px",
              border: "1px solid #e2e8f0",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div>
                <p style={{ color: "#64748b", fontSize: "11px", margin: "0", textTransform: "uppercase", letterSpacing: "0.08em", fontWeight: "500" }}>
                  Mitarbeiter
                </p>
                <p style={{ fontSize: "18px", fontWeight: "600", margin: "4px 0 0", color: "#1e293b" }}>
                  {agentName}
                </p>
              </div>
              <div style={{ textAlign: "right" }}>
                <p style={{ color: "#64748b", fontSize: "11px", margin: "0", textTransform: "uppercase", letterSpacing: "0.08em", fontWeight: "500" }}>
                  Steuerklasse
                </p>
                <p style={{ fontSize: "15px", fontWeight: "500", margin: "4px 0 0", color: "#1e293b" }}>
                  {getTaxClassLabel(taxClass)}
                </p>
              </div>
            </div>
          </div>

          {/* Gross Salary Composition */}
          <div style={{ marginBottom: "24px" }}>
            <h2 style={{ fontSize: "12px", fontWeight: "600", color: "#374151", margin: "0 0 12px", textTransform: "uppercase", letterSpacing: "0.08em", borderBottom: "2px solid #3B82F6", paddingBottom: "8px", display: "inline-block" }}>
              Brutto-Zusammensetzung
            </h2>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "13px" }}>
              <tbody>
                <tr style={{ borderBottom: "1px solid #e5e7eb" }}>
                  <td style={{ padding: "10px 0", color: "#374151" }}>Grundgehalt</td>
                  <td style={{ padding: "10px 0", textAlign: "right", fontWeight: "500" }}>{formatCurrency(baseSalary)}</td>
                </tr>
                {bonuses.map((bonus, i) =>
                  bonus.amount > 0 ? (
                    <tr key={i} style={{ borderBottom: "1px solid #e5e7eb" }}>
                      <td style={{ padding: "10px 0", color: "#374151" }}>{bonus.name}</td>
                      <td style={{ padding: "10px 0", textAlign: "right", fontWeight: "500", color: "#16a34a" }}>+{formatCurrency(bonus.amount)}</td>
                    </tr>
                  ) : null
                )}
                {rankingPosition && rankingPosition >= 1 && rankingPosition <= 3 && (
                  <tr style={{ borderBottom: "1px solid #e5e7eb" }}>
                    <td style={{ padding: "10px 0", color: "#374151" }}>
                      Platzierungsbonus ({rankingPosition}. Platz)
                    </td>
                    <td style={{ padding: "10px 0", textAlign: "right", fontWeight: "500", color: "#16a34a" }}>+{formatCurrency(rankingBonus)}</td>
                  </tr>
                )}
                <tr style={{ backgroundColor: "#f0fdf4" }}>
                  <td style={{ padding: "12px 8px", fontWeight: "700", color: "#1e293b", fontSize: "14px" }}>Bruttogehalt</td>
                  <td style={{ padding: "12px 8px", textAlign: "right", fontWeight: "700", color: "#1e293b", fontSize: "14px" }}>{formatCurrency(grossSalary)}</td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Deductions */}
          <div style={{ marginBottom: "24px" }}>
            <h2 style={{ fontSize: "12px", fontWeight: "600", color: "#374151", margin: "0 0 12px", textTransform: "uppercase", letterSpacing: "0.08em", borderBottom: "2px solid #dc2626", paddingBottom: "8px", display: "inline-block" }}>
              Abzüge
            </h2>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "13px" }}>
              <tbody>
                {/* Pension */}
                <tr style={{ borderBottom: "1px solid #e5e7eb" }}>
                  <td style={{ padding: "10px 0", color: "#374151" }}>
                    Rentenbeitrag ({taxClass === 1 ? "5%" : "0%"} vom Brutto)
                  </td>
                  <td style={{ padding: "10px 0", textAlign: "right", fontWeight: "500", color: "#dc2626" }}>-{formatCurrency(pensionContribution)}</td>
                </tr>

                {/* Tax Base Info */}
                <tr style={{ borderBottom: "1px solid #e5e7eb" }}>
                  <td style={{ padding: "10px 0", color: "#64748b", fontSize: "12px" }}>Steuerbasis (Brutto - Rente)</td>
                  <td style={{ padding: "10px 0", textAlign: "right", color: "#374151", fontSize: "12px" }}>{formatCurrency(taxBase)}</td>
                </tr>

                {/* Income Tax */}
                <tr style={{ borderBottom: "1px solid #e5e7eb" }}>
                  <td style={{ padding: "10px 0", color: "#374151" }}>
                    Einkommensteuer (progressiv)
                  </td>
                  <td style={{ padding: "10px 0", textAlign: "right", fontWeight: "500", color: "#dc2626" }}>-{formatCurrency(incomeTax)}</td>
                </tr>

                {/* Tax Breakdown */}
                <tr>
                  <td colSpan={2} style={{ padding: "12px 16px", backgroundColor: "#fafafa" }}>
                    <div style={{ fontSize: "11px", color: "#6b7280" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "4px" }}>
                        <span>0 - 250 €:</span>
                        <span>0% = 0,00 €</span>
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "4px" }}>
                        <span>250 - 450 €:</span>
                        <span>8% = {formatCurrency(bracket2Tax)}</span>
                      </div>
                      {bracket3Amount > 0 && (
                        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "4px" }}>
                          <span>Über 450 EUR ({formatCurrency(bracket3Amount)}):</span>
                          <span>10% = {formatCurrency(bracket3Tax)}</span>
                        </div>
                      )}
                      <div style={{ display: "flex", justifyContent: "space-between", borderTop: "1px solid #e5e7eb", paddingTop: "6px", marginTop: "4px", fontWeight: "600", color: "#374151" }}>
                        <span>Gesamt:</span>
                        <span>{formatCurrency(incomeTax)}</span>
                      </div>
                    </div>
                  </td>
                </tr>

                {/* Total Deductions */}
                <tr style={{ backgroundColor: "#fef2f2" }}>
                  <td style={{ padding: "12px 8px", fontWeight: "700", color: "#1e293b", fontSize: "14px" }}>Gesamte Abzüge</td>
                  <td style={{ padding: "12px 8px", textAlign: "right", fontWeight: "700", color: "#dc2626", fontSize: "14px" }}>-{formatCurrency(pensionContribution + incomeTax)}</td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Net Salary - Print friendly */}
          <div
            style={{
              backgroundColor: "#f8fafc",
              borderRadius: "8px",
              padding: "24px 28px",
              marginBottom: "24px",
              borderLeft: "4px solid #3b82f6",
              border: "1px solid #e2e8f0",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div>
                <p style={{ color: "#64748b", fontSize: "12px", margin: "0", textTransform: "uppercase", letterSpacing: "0.08em", fontWeight: "500" }}>
                  Auszahlungsbetrag
                </p>
                <p style={{ color: "#6b7280", fontSize: "12px", margin: "8px 0 0" }}>
                  {formatCurrency(grossSalary)} - {formatCurrency(pensionContribution)} - {formatCurrency(incomeTax)}
                </p>
              </div>
              <div style={{ textAlign: "right" }}>
                <p
                  style={{
                    fontSize: "32px",
                    fontWeight: "700",
                    color: "#1e293b",
                    margin: "0",
                  }}
                >
                  {formatCurrency(netSalary)}
                </p>
                <p style={{ color: "#64748b", fontSize: "11px", margin: "4px 0 0", textTransform: "uppercase", letterSpacing: "0.05em" }}>
                  Nettogehalt
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div
          style={{
            borderTop: "1px solid #e2e8f0",
            padding: "20px 8px",
            marginTop: "auto",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
            {/* Company Info - Left */}
            <div style={{ fontSize: "10px", color: "#64748b", lineHeight: "1.6" }}>
              <p style={{ margin: "0", fontWeight: "600", color: "#374151", fontSize: "11px" }}>FLINE SH.P.K</p>
              <p style={{ margin: "2px 0 0" }}>Vorsitzender - Faton Orlishta</p>
              <p style={{ margin: "8px 0 0" }}>Unique identification number: 811849316</p>
              <p style={{ margin: "2px 0 0" }}>VAT Reg No.: 330487183</p>
            </div>

            {/* Contact Info - Right */}
            <div style={{ fontSize: "10px", color: "#64748b", lineHeight: "1.6", textAlign: "right" }}>
              <p style={{ margin: "0" }}>P.n Ana Lin, Vushtrri 42000</p>
              <p style={{ margin: "2px 0 0" }}>Telefon: +383 48 523 599</p>
              <p style={{ margin: "2px 0 0" }}>Website: www.fline-go.com</p>
              <p style={{ margin: "12px 0 0", fontSize: "9px", color: "#94a3b8" }}>
                Erstellt am {createdDate} - Maschinell erstellt
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }
);

SalaryPdfTemplate.displayName = "SalaryPdfTemplate";
