import { useRef, useCallback } from "react";
import { toJpeg } from "html-to-image";
import jsPDF from "jspdf";
import JSZip from "jszip";
import { format, parseISO } from "date-fns";
import { de } from "date-fns/locale";
import { toast } from "sonner";

// Optimierte Einstellungen fuer kleine Dateigroesse
const IMAGE_OPTIONS = {
  quality: 0.7,
  pixelRatio: 4,
  backgroundColor: "#ffffff",
  skipFonts: true,
  cacheBust: true,
};

interface TeamExportOptions {
  month: string;
  projectName: string;
}

interface IndividualExportOptions {
  month: string;
  agentName: string;
}

interface ZipExportEntry {
  agentName: string;
  prepareTemplate: () => Promise<void>;
}

interface ZipExportOptions {
  month: string;
  projectName: string;
  entries: ZipExportEntry[];
}

export function useTeamSalaryPdfExport() {
  const teamTemplateRef = useRef<HTMLDivElement>(null);
  const individualTemplateRef = useRef<HTMLDivElement>(null);

  const exportTeamToPdf = useCallback(async (options: TeamExportOptions) => {
    if (!teamTemplateRef.current) {
      toast.error("PDF-Vorlage nicht gefunden");
      return;
    }

    const loadingToast = toast.loading("Team-PDF wird erstellt...");

    try {
      // Tatsaechliche Dimensionen des Templates ermitteln
      const templateWidth = teamTemplateRef.current.offsetWidth;
      const templateHeight = teamTemplateRef.current.offsetHeight;

      const dataUrl = await toJpeg(teamTemplateRef.current, IMAGE_OPTIONS);

      // A4 Portrait
      const pdf = new jsPDF({
        orientation: "portrait",
        unit: "mm",
        format: "a4",
      });

      const pageWidth = 210;
      const pageHeight = 297;

      // Proportionale Skalierung berechnen
      const aspectRatio = templateWidth / templateHeight;
      let imgWidth = pageWidth;
      let imgHeight = pageWidth / aspectRatio;

      // Wenn Bild zu hoch, nach Hoehe skalieren
      if (imgHeight > pageHeight) {
        imgHeight = pageHeight;
        imgWidth = pageHeight * aspectRatio;
      }

      // Zentrieren
      const xOffset = (pageWidth - imgWidth) / 2;
      const yOffset = (pageHeight - imgHeight) / 2;

      pdf.addImage(dataUrl, "JPEG", xOffset, yOffset, imgWidth, imgHeight);

      const monthDate = parseISO(options.month + "-01");
      const monthName = format(monthDate, "MMMM_yyyy", { locale: de });
      const projectClean = options.projectName.replace(/\s+/g, "_");
      const fileName = `Gehaltsübersicht_${projectClean}_${monthName}.pdf`;

      pdf.save(fileName);

      toast.dismiss(loadingToast);
      toast.success("Team-PDF erfolgreich heruntergeladen");
    } catch (error) {
      console.error("Team PDF export error:", error);
      toast.dismiss(loadingToast);
      toast.error("Fehler beim Erstellen des Team-PDFs");
    }
  }, []);

  const exportIndividualToPdf = useCallback(async (options: IndividualExportOptions) => {
    if (!individualTemplateRef.current) {
      toast.error("PDF-Vorlage nicht gefunden");
      return;
    }

    const loadingToast = toast.loading("PDF wird erstellt...");

    try {
      const dataUrl = await toJpeg(individualTemplateRef.current, IMAGE_OPTIONS);

      // A4 Portrait
      const pdf = new jsPDF({
        orientation: "portrait",
        unit: "mm",
        format: "a4",
      });

      const pageWidth = 210;
      const pageHeight = 297;

      pdf.addImage(dataUrl, "JPEG", 0, 0, pageWidth, pageHeight);

      const monthDate = parseISO(options.month + "-01");
      const monthName = format(monthDate, "MMMM_yyyy", { locale: de });
      const agentClean = options.agentName.replace(/\s+/g, "_");
      const fileName = `Gehaltsabrechnung_${agentClean}_${monthName}.pdf`;

      pdf.save(fileName);

      toast.dismiss(loadingToast);
      toast.success("PDF erfolgreich heruntergeladen");
    } catch (error) {
      console.error("Individual PDF export error:", error);
      toast.dismiss(loadingToast);
      toast.error("Fehler beim Erstellen des PDFs");
    }
  }, []);

  const generateIndividualPdfBlob = useCallback(async (options: IndividualExportOptions): Promise<Blob | null> => {
    if (!individualTemplateRef.current) {
      return null;
    }

    try {
      const dataUrl = await toJpeg(individualTemplateRef.current, IMAGE_OPTIONS);

      const pdf = new jsPDF({
        orientation: "portrait",
        unit: "mm",
        format: "a4",
      });

      const pageWidth = 210;
      const pageHeight = 297;

      pdf.addImage(dataUrl, "JPEG", 0, 0, pageWidth, pageHeight);

      return pdf.output("blob");
    } catch (error) {
      console.error("PDF generation error:", error);
      return null;
    }
  }, []);

  const exportAllAsZip = useCallback(async (
    options: ZipExportOptions,
    setSelectedEntry: (entry: any) => void,
    getEntryData: (index: number) => any
  ) => {
    const loadingToast = toast.loading(`ZIP wird erstellt (0/${options.entries.length})...`);

    try {
      const zip = new JSZip();
      const monthDate = parseISO(options.month + "-01");
      const monthName = format(monthDate, "MMMM_yyyy", { locale: de });

      for (let i = 0; i < options.entries.length; i++) {
        const entry = options.entries[i];
        
        // Update loading message
        toast.loading(`ZIP wird erstellt (${i + 1}/${options.entries.length})...`, { id: loadingToast });

        // Set the entry to render the template
        const entryData = getEntryData(i);
        setSelectedEntry(entryData);

        // Wait for render
        await new Promise(resolve => setTimeout(resolve, 150));

        // Generate PDF blob
        const pdfBlob = await generateIndividualPdfBlob({
          month: options.month,
          agentName: entry.agentName,
        });

        if (pdfBlob) {
          const agentClean = entry.agentName.replace(/\s+/g, "_");
          const fileName = `Gehaltsabrechnung_${agentClean}_${monthName}.pdf`;
          zip.file(fileName, pdfBlob);
        }
      }

      // Clear selection
      setSelectedEntry(null);

      // Generate and download ZIP
      const projectClean = options.projectName.replace(/\s+/g, "_");
      const zipFileName = `Gehaltsabrechnungen_${projectClean}_${monthName}.zip`;
      
      const zipBlob = await zip.generateAsync({ type: "blob" });
      
      const url = URL.createObjectURL(zipBlob);
      const link = document.createElement("a");
      link.href = url;
      link.download = zipFileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      toast.dismiss(loadingToast);
      toast.success(`${options.entries.length} PDFs als ZIP heruntergeladen`);
    } catch (error) {
      console.error("ZIP export error:", error);
      toast.dismiss(loadingToast);
      toast.error("Fehler beim Erstellen der ZIP-Datei");
    }
  }, [generateIndividualPdfBlob]);

  return {
    teamTemplateRef,
    individualTemplateRef,
    exportTeamToPdf,
    exportIndividualToPdf,
    exportAllAsZip,
  };
}
