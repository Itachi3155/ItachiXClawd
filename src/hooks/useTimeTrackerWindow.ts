import { useCallback } from 'react';

let popupWindowRef: Window | null = null;

export function useTimeTrackerWindow() {
  // Oeffnet das Pop-up Fenster oder fokussiert es
  const openPopup = useCallback(() => {
    // Pruefen ob Fenster noch offen ist
    if (popupWindowRef && !popupWindowRef.closed) {
      popupWindowRef.focus();
      return;
    }

    // Neues Fenster oeffnen
    const width = 320;
    const height = 400;
    const left = window.screen.width - width - 20;
    const top = 60;

    popupWindowRef = window.open(
      '/time-tracker-popup',
      'TimeTracker',
      `width=${width},height=${height},left=${left},top=${top},resizable=yes,scrollbars=no,toolbar=no,menubar=no,location=no,status=no`
    );

    // Fokus setzen
    if (popupWindowRef) {
      popupWindowRef.focus();
    }
  }, []);

  // Schliesst das Pop-up Fenster
  const closePopup = useCallback(() => {
    if (popupWindowRef && !popupWindowRef.closed) {
      popupWindowRef.close();
      popupWindowRef = null;
    }
  }, []);

  return {
    openPopup,
    closePopup,
    isOpen: () => popupWindowRef !== null && !popupWindowRef.closed
  };
}
