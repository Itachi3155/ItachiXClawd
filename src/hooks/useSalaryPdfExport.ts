import { useRef, useCallback } from "react";
import { toPng } from "html-to-image";
import jsPDF from "jspdf";
import { format, parseISO } from "date-fns";
import { de } from "date-fns/locale";
import { toast } from "sonner";

interface ExportOptions {
  month: string;
  agentName: string;
}

export function useSalaryPdfExport() {
  const templateRef = useRef<HTMLDivElement>(null);

  const exportToPdf = useCallback(async (options: ExportOptions) => {
    if (!templateRef.current) {
      toast.error("PDF-Vorlage nicht gefunden");
      return;
    }

    const loadingToast = toast.loading("PDF wird erstellt...");

    try {
      // Generate PNG from the template
      const dataUrl = await toPng(templateRef.current, {
        quality: 1,
        pixelRatio: 3,
        backgroundColor: "#ffffff",
        skipFonts: true,
        cacheBust: true,
      });

      // Create PDF (A4 dimensions)
      const pdf = new jsPDF({
        orientation: "portrait",
        unit: "mm",
        format: "a4",
      });

      // A4 dimensions in mm
      const pageWidth = 210;
      const pageHeight = 297;

      // Add image to PDF
      pdf.addImage(dataUrl, "PNG", 0, 0, pageWidth, pageHeight);

      // Generate filename
      const monthDate = parseISO(options.month + "-01");
      const monthName = format(monthDate, "MMMM_yyyy", { locale: de });
      const fileName = `Gehaltsabrechnung_FLINE_${monthName}.pdf`;

      // Download
      pdf.save(fileName);

      toast.dismiss(loadingToast);
      toast.success("PDF erfolgreich heruntergeladen");
    } catch (error) {
      console.error("PDF export error:", error);
      toast.dismiss(loadingToast);
      toast.error("Fehler beim Erstellen des PDFs");
    }
  }, []);

  return {
    templateRef,
    exportToPdf,
  };
}
