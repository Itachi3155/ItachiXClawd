import { useState, useCallback, useRef } from "react";
import { toPng } from "html-to-image";
import JSZip from "jszip";

interface ScreenshotConfig {
  label: string;
  width: number;
  height: number;
  pixelRatio: number;
  suffix: string;
}

interface PageConfig {
  path: string;
  name: string;
}

const AGENT_PAGES: PageConfig[] = [
  { path: "/dashboard", name: "Dashboard" },
  { path: "/neuigkeiten", name: "Neuigkeiten" },
  { path: "/agent-time-tracking", name: "Zeiterfassung" },
  { path: "/agent-schedule", name: "Dienstplan" },
  { path: "/vacation-request", name: "Urlaubsantrag" },
  { path: "/sick-request", name: "Krankmeldung" },
  { path: "/feedback-view", name: "Feedback" },
  { path: "/agent-work-history", name: "Arbeitshistorie" },
  { path: "/my-salary", name: "Gehalt" },
];

const SCREENSHOT_CONFIGS: ScreenshotConfig[] = [
  { label: "Desktop", width: 1280, height: 800, pixelRatio: 3, suffix: "desktop" },
  { label: "Mobile", width: 393, height: 852, pixelRatio: 3, suffix: "mobile" },
];

export function usePageScreenshots() {
  const [capturing, setCapturing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [currentPage, setCurrentPage] = useState("");
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  const waitForIframeLoad = (iframe: HTMLIFrameElement, timeout = 8000): Promise<void> => {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => resolve(), timeout);
      iframe.onload = () => {
        clearTimeout(timer);
        // Extra wait for React rendering + animations
        setTimeout(resolve, 2500);
      };
      iframe.onerror = () => {
        clearTimeout(timer);
        reject(new Error("Iframe konnte nicht geladen werden"));
      };
    });
  };

  const captureIframe = async (
    iframe: HTMLIFrameElement,
    config: ScreenshotConfig
  ): Promise<string | null> => {
    try {
      const doc = iframe.contentDocument;
      if (!doc || !doc.body) return null;

      const dataUrl = await toPng(doc.body, {
        width: config.width,
        height: config.height,
        pixelRatio: config.pixelRatio,
        cacheBust: true,
        quality: 1.0,
        style: {
          overflow: "hidden",
        },
        filter: (node) => {
          // Filter out any toast/notification overlays
          if (node instanceof HTMLElement) {
            const role = node.getAttribute("role");
            if (role === "status" || node.classList?.contains("toaster")) {
              return false;
            }
          }
          return true;
        },
      });

      return dataUrl;
    } catch (err) {
      console.error("Screenshot-Fehler:", err);
      return null;
    }
  };

  const captureAllPages = useCallback(async () => {
    setCapturing(true);
    setProgress(0);

    const zip = new JSZip();
    const totalSteps = AGENT_PAGES.length * SCREENSHOT_CONFIGS.length;
    let completed = 0;

    // Create hidden iframe container
    const container = document.createElement("div");
    container.style.cssText =
      "position:fixed;top:-99999px;left:-99999px;opacity:0;pointer-events:none;z-index:-1;";
    document.body.appendChild(container);

    const iframe = document.createElement("iframe");
    iframe.style.border = "none";
    iframe.style.overflow = "hidden";
    container.appendChild(iframe);
    iframeRef.current = iframe;

    try {
      for (const config of SCREENSHOT_CONFIGS) {
        iframe.style.width = `${config.width}px`;
        iframe.style.height = `${config.height}px`;

        const folder = zip.folder(config.suffix) || zip;

        for (const page of AGENT_PAGES) {
          setCurrentPage(`${config.label}: ${page.name}`);

          // Navigate iframe to page
          iframe.src = `${window.location.origin}${page.path}`;
          await waitForIframeLoad(iframe);

          const dataUrl = await captureIframe(iframe, config);

          if (dataUrl) {
            // Convert data URL to blob
            const base64 = dataUrl.split(",")[1];
            folder.file(`${page.name}.png`, base64, { base64: true });
          }

          completed++;
          setProgress(Math.round((completed / totalSteps) * 100));
        }
      }

      // Generate and download ZIP
      const blob = await zip.generateAsync({ type: "blob" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `FLINE_Screenshots_${new Date().toISOString().slice(0, 10)}.zip`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error("Screenshot-Capture fehlgeschlagen:", err);
    } finally {
      // Cleanup
      container.remove();
      iframeRef.current = null;
      setCapturing(false);
      setProgress(0);
      setCurrentPage("");
    }
  }, []);

  return { capturing, progress, currentPage, captureAllPages };
}
