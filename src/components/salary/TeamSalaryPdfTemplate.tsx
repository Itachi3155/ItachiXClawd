import { forwardRef } from "react";
import { format, parseISO } from "date-fns";
import { de } from "date-fns/locale";
import { formatCurrency, getTaxClassShortLabel } from "@/lib/utils/salaryCalculation";
import flineLogo from "@/assets/fline-logo-new.png";

interface SalaryEntryData {
  agent_name: string;
  tax_class: number | null;
  base_salary: number;
  bonuses: number[];
  ranking_position: number | null;
  gross_salary: number;
  pension_contribution: number;
  income_tax: number;
  net_salary: number;
}

interface TeamSalaryPdfTemplateProps {
  projectName: string;
  month: string;
  entries: SalaryEntryData[];
  bonusNames: string[];
  rankingEnabled: boolean;
}

export const TeamSalaryPdfTemplate = forwardRef<HTMLDivElement, TeamSalaryPdfTemplateProps>(
  ({ projectName, month, entries, bonusNames, rankingEnabled }, ref) => {
    const monthDate = parseISO(month + "-01");
    const formattedMonth = format(monthDate, "MMMM yyyy", { locale: de });
    const createdDate = format(new Date(), "dd.MM.yyyy, HH:mm", { locale: de });

    const totalGross = entries.reduce((sum, e) => sum + e.gross_salary, 0);
    const totalPension = entries.reduce((sum, e) => sum + e.pension_contribution, 0);
    const totalTax = entries.reduce((sum, e) => sum + e.income_tax, 0);
    const totalNet = entries.reduce((sum, e) => sum + e.net_salary, 0);

    const getBonusColumnName = (index: number) => {
      return bonusNames[index] && bonusNames[index].trim() !== "" 
        ? bonusNames[index] 
        : `Bonus ${index + 1}`;
    };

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
          display: "flex",
          flexDirection: "column",
        }}
      >
        {/* Header with Gradient - with print margin */}
        <div
          style={{
            background: "linear-gradient(135deg, #3B82F6 0%, #8B5CF6 50%, #DB5C9C 100%)",
            padding: "20px 28px",
            borderRadius: "8px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
            <img
              src={flineLogo}
              alt="FLINE Logo"
              style={{
                width: "52px",
                height: "52px",
                borderRadius: "50%",
                border: "3px solid rgba(255,255,255,0.3)",
                objectFit: "cover",
              }}
            />
            <div>
              <h1
                style={{
                  fontSize: "26px",
                  fontWeight: "400",
                  color: "#ffffff",
                  margin: "0",
                  letterSpacing: "0.15em",
                  textTransform: "uppercase",
                }}
              >
                FLINE
              </h1>
              <p style={{ color: "rgba(255,255,255,0.9)", margin: "2px 0 0", fontSize: "10px", letterSpacing: "0.05em" }}>
                A People's Company for the People!
              </p>
            </div>
          </div>
          <div style={{ textAlign: "right" }}>
            <p style={{ color: "rgba(255,255,255,0.8)", margin: "0", fontSize: "10px", textTransform: "uppercase", letterSpacing: "0.05em" }}>
              Gehaltsübersicht - {projectName}
            </p>
            <p
              style={{
                fontSize: "18px",
                fontWeight: "600",
                color: "#ffffff",
                margin: "4px 0 0",
              }}
            >
              {formattedMonth}
            </p>
            <p style={{ color: "rgba(255,255,255,0.8)", margin: "2px 0 0", fontSize: "10px" }}>
              {entries.length} Mitarbeiter
            </p>
          </div>
        </div>

        {/* Table Content */}
        <div style={{ padding: "16px 4px", flex: "1" }}>
          <table
            style={{
              width: "100%",
              borderCollapse: "collapse",
              fontSize: "10px",
            }}
          >
            <thead>
              <tr style={{ backgroundColor: "#f8fafc" }}>
                <th style={{ padding: "10px 8px", textAlign: "left", fontWeight: "600", color: "#374151", borderBottom: "2px solid #e2e8f0", fontSize: "10px", textTransform: "uppercase", letterSpacing: "0.05em" }}>
                  Name
                </th>
                <th style={{ padding: "10px 6px", textAlign: "center", fontWeight: "600", color: "#374151", borderBottom: "2px solid #e2e8f0", fontSize: "10px", textTransform: "uppercase", letterSpacing: "0.05em" }}>
                  SK
                </th>
                <th style={{ padding: "10px 6px", textAlign: "right", fontWeight: "600", color: "#374151", borderBottom: "2px solid #e2e8f0", fontSize: "10px", textTransform: "uppercase", letterSpacing: "0.05em" }}>
                  Grundgehalt
                </th>
                {bonusNames.map((_, i) => (
                  <th key={i} style={{ padding: "10px 6px", textAlign: "right", fontWeight: "600", color: "#374151", borderBottom: "2px solid #e2e8f0", fontSize: "10px", textTransform: "uppercase", letterSpacing: "0.05em" }}>
                    {getBonusColumnName(i)}
                  </th>
                ))}
                {rankingEnabled && (
                  <th style={{ padding: "10px 6px", textAlign: "center", fontWeight: "600", color: "#374151", borderBottom: "2px solid #e2e8f0", fontSize: "10px", textTransform: "uppercase", letterSpacing: "0.05em" }}>
                    Rang
                  </th>
                )}
                <th style={{ padding: "10px 6px", textAlign: "right", fontWeight: "600", color: "#374151", borderBottom: "2px solid #e2e8f0", fontSize: "10px", textTransform: "uppercase", letterSpacing: "0.05em" }}>
                  Brutto
                </th>
                <th style={{ padding: "10px 6px", textAlign: "right", fontWeight: "600", color: "#374151", borderBottom: "2px solid #e2e8f0", fontSize: "10px", textTransform: "uppercase", letterSpacing: "0.05em" }}>
                  Rente
                </th>
                <th style={{ padding: "10px 6px", textAlign: "right", fontWeight: "600", color: "#374151", borderBottom: "2px solid #e2e8f0", fontSize: "10px", textTransform: "uppercase", letterSpacing: "0.05em" }}>
                  Steuer
                </th>
                <th style={{ padding: "10px 8px", textAlign: "right", fontWeight: "700", color: "#1e293b", borderBottom: "2px solid #e2e8f0", fontSize: "10px", textTransform: "uppercase", letterSpacing: "0.05em" }}>
                  Netto
                </th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry, index) => (
                <tr
                  key={index}
                  style={{
                    backgroundColor: index % 2 === 0 ? "#ffffff" : "#fafafa",
                  }}
                >
                  <td style={{ padding: "8px", fontWeight: "500", color: "#1e293b", borderBottom: "1px solid #f1f5f9" }}>
                    {entry.agent_name}
                  </td>
                  <td style={{ padding: "8px 6px", textAlign: "center", color: "#64748b", borderBottom: "1px solid #f1f5f9" }}>
                    {entry.tax_class ? getTaxClassShortLabel(entry.tax_class) : "-"}
                  </td>
                  <td style={{ padding: "8px 6px", textAlign: "right", color: "#374151", borderBottom: "1px solid #f1f5f9" }}>
                    {formatCurrency(entry.base_salary)}
                  </td>
                  {bonusNames.map((_, i) => (
                    <td key={i} style={{ padding: "8px 6px", textAlign: "right", color: "#374151", borderBottom: "1px solid #f1f5f9" }}>
                      {entry.bonuses[i] ? formatCurrency(entry.bonuses[i]) : "-"}
                    </td>
                  ))}
                  {rankingEnabled && (
                    <td style={{ padding: "8px 6px", textAlign: "center", borderBottom: "1px solid #f1f5f9", color: "#374151" }}>
                      {entry.ranking_position ? `${entry.ranking_position}.` : "-"}
                    </td>
                  )}
                  <td style={{ padding: "8px 6px", textAlign: "right", fontWeight: "500", color: "#1e293b", borderBottom: "1px solid #f1f5f9" }}>
                    {formatCurrency(entry.gross_salary)}
                  </td>
                  <td style={{ padding: "8px 6px", textAlign: "right", color: "#dc2626", borderBottom: "1px solid #f1f5f9" }}>
                    -{formatCurrency(entry.pension_contribution)}
                  </td>
                  <td style={{ padding: "8px 6px", textAlign: "right", color: "#dc2626", borderBottom: "1px solid #f1f5f9" }}>
                    -{formatCurrency(entry.income_tax)}
                  </td>
                  <td style={{ padding: "8px", textAlign: "right", fontWeight: "600", color: "#1e293b", borderBottom: "1px solid #f1f5f9" }}>
                    {formatCurrency(entry.net_salary)}
                  </td>
                </tr>
              ))}
              {/* Sum Row */}
              <tr style={{ backgroundColor: "#f0f9ff", borderTop: "2px solid #3B82F6" }}>
                <td
                  colSpan={3 + bonusNames.length + (rankingEnabled ? 1 : 0)}
                  style={{ padding: "12px 8px", textAlign: "right", fontWeight: "700", color: "#1e293b", fontSize: "11px" }}
                >
                  Gesamt ({entries.length} Mitarbeiter)
                </td>
                <td style={{ padding: "12px 6px", textAlign: "right", fontWeight: "700", color: "#1e293b", fontSize: "11px" }}>
                  {formatCurrency(totalGross)}
                </td>
                <td style={{ padding: "12px 6px", textAlign: "right", fontWeight: "700", color: "#dc2626", fontSize: "11px" }}>
                  -{formatCurrency(totalPension)}
                </td>
                <td style={{ padding: "12px 6px", textAlign: "right", fontWeight: "700", color: "#dc2626", fontSize: "11px" }}>
                  -{formatCurrency(totalTax)}
                </td>
                <td style={{ padding: "12px 8px", textAlign: "right", fontWeight: "700", color: "#1e293b", fontSize: "12px" }}>
                  {formatCurrency(totalNet)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Footer */}
        <div
          style={{
            borderTop: "1px solid #e2e8f0",
            padding: "16px 4px",
            marginTop: "auto",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
            {/* Company Info - Left */}
            <div style={{ fontSize: "9px", color: "#64748b", lineHeight: "1.5" }}>
              <p style={{ margin: "0", fontWeight: "600", color: "#374151", fontSize: "10px" }}>FLINE SH.P.K</p>
              <p style={{ margin: "2px 0 0" }}>Vorsitzender - Faton Orlishta</p>
              <p style={{ margin: "6px 0 0" }}>Unique identification number: 811849316</p>
              <p style={{ margin: "2px 0 0" }}>VAT Reg No.: 330487183</p>
            </div>

            {/* Contact Info - Right */}
            <div style={{ fontSize: "9px", color: "#64748b", lineHeight: "1.5", textAlign: "right" }}>
              <p style={{ margin: "0" }}>P.n Ana Lin, Vushtrri 42000</p>
              <p style={{ margin: "2px 0 0" }}>Telefon: +383 48 523 599</p>
              <p style={{ margin: "2px 0 0" }}>Website: www.fline-go.com</p>
              <p style={{ margin: "10px 0 0", fontSize: "8px", color: "#94a3b8" }}>
                Erstellt am {createdDate} - Maschinell erstellt
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }
);

TeamSalaryPdfTemplate.displayName = "TeamSalaryPdfTemplate";
