import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Upload, FileText, AlertCircle, CheckCircle2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Progress } from "@/components/ui/progress";
import { z } from "zod";

// Comprehensive validation schema for user data
const userSchema = z.object({
  name: z
    .string()
    .min(1, "Name ist erforderlich")
    .max(100, "Name darf maximal 100 Zeichen lang sein")
    .regex(/^[\p{L}\s\-'.]+$/u, "Name darf nur Buchstaben, Leerzeichen, Bindestriche und Apostrophe enthalten"),
  email: z
    .string()
    .email("Ungueltige E-Mail-Adresse")
    .max(254, "E-Mail-Adresse zu lang"),
  role: z.enum(['HR', 'TEAMLEADER', 'AGENT', 'WMF'], {
    errorMap: () => ({ message: "Ungueltige Rolle. Erlaubt: HR, TEAMLEADER, AGENT, WMF" })
  }),
  monthly_contract_hours: z
    .number()
    .min(0, "Vertragsstunden muessen mindestens 0 sein")
    .max(280, "Vertragsstunden duerfen maximal 280 sein")
    .optional()
    .default(160)
});

type ValidatedUser = z.infer<typeof userSchema>;

interface BulkUserUploadProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

interface ParsedUser {
  name: string;
  email: string;
  role: 'HR' | 'TEAMLEADER' | 'AGENT' | 'WMF';
  monthly_contract_hours?: number;
}

interface UploadResult {
  success: boolean;
  email: string;
  name: string;
  error?: string;
}

export function BulkUserUpload({ isOpen, onClose, onSuccess }: BulkUserUploadProps) {
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [results, setResults] = useState<UploadResult[]>([]);
  const [showResults, setShowResults] = useState(false);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (selectedFile) {
      // Accept both .csv and text/csv MIME types, and also files without MIME type
      const isCSV = selectedFile.name.toLowerCase().endsWith('.csv') || 
                    selectedFile.type === 'text/csv' || 
                    selectedFile.type === '';
      
      if (isCSV) {
        setFile(selectedFile);
        setResults([]);
        setShowResults(false);
        console.log('CSV-Datei ausgewählt:', selectedFile.name);
      } else {
        toast({
          title: "Fehler",
          description: "Bitte wählen Sie eine CSV-Datei aus (.csv)",
          variant: "destructive",
        });
      }
    }
  };

  // Sanitize name field to prevent potential issues
  const sanitizeName = (name: string): string => {
    // Remove any HTML tags and trim whitespace
    return name
      .replace(/<[^>]*>/g, '')
      .replace(/[<>]/g, '')
      .trim();
  };

  const parseCSV = async (file: File): Promise<{ users: ValidatedUser[]; errors: string[] }> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      
      reader.onload = (e) => {
        try {
          const text = e.target?.result as string;
          // Handle different line endings (Windows, Unix, Mac)
          const lines = text.split(/\r?\n/).filter(line => line.trim());
          
          if (lines.length < 2) {
            reject(new Error('CSV-Datei muss mindestens eine Kopfzeile und eine Datenzeile enthalten'));
            return;
          }
          
          // Skip header row
          const dataLines = lines.slice(1);
          
          const users: ValidatedUser[] = [];
          const errors: string[] = [];
          
          for (let i = 0; i < dataLines.length; i++) {
            const line = dataLines[i];
            const lineNumber = i + 2; // Account for header row
            
            // Handle CSV with possible quotes
            const values = line.split(',').map(v => v.trim().replace(/^["']|["']$/g, ''));
            
            if (values.length < 2) {
              errors.push(`Zeile ${lineNumber}: Nicht genug Spalten (mindestens Name und Email erforderlich)`);
              continue;
            }
            
            // Sanitize and prepare raw data
            const rawName = sanitizeName(values[0] || '');
            const rawEmail = (values[1] || '').trim().toLowerCase();
            const rawRole = (values[2] || 'AGENT').toUpperCase();
            const rawHours = values[3] ? parseInt(values[3], 10) : 160;
            
            // Validate using zod schema
            const validationResult = userSchema.safeParse({
              name: rawName,
              email: rawEmail,
              role: rawRole,
              monthly_contract_hours: isNaN(rawHours) ? 160 : rawHours
            });
            
            if (!validationResult.success) {
              const errorMessages = validationResult.error.errors
                .map(err => `${err.path.join('.')}: ${err.message}`)
                .join(', ');
              errors.push(`Zeile ${lineNumber} (${rawEmail || rawName || 'unbekannt'}): ${errorMessages}`);
              continue;
            }
            
            users.push(validationResult.data);
          }
          
          if (users.length === 0 && errors.length > 0) {
            reject(new Error(`Keine gueltigen Benutzerdaten gefunden.\n\nFehler:\n${errors.slice(0, 5).join('\n')}${errors.length > 5 ? `\n...und ${errors.length - 5} weitere Fehler` : ''}`));
            return;
          }
          
          resolve({ users, errors });
        } catch (error) {
          console.error('CSV-Parsing-Fehler:', error);
          reject(error);
        }
      };
      
      reader.onerror = () => {
        console.error('Fehler beim Lesen der Datei:', reader.error);
        reject(reader.error);
      };
      
      reader.readAsText(file, 'UTF-8');
    });
  };

  const handleUpload = async () => {
    if (!file) {
      toast({
        title: "Fehler",
        description: "Bitte wählen Sie eine CSV-Datei aus",
        variant: "destructive",
      });
      return;
    }

    try {
      setUploading(true);
      setProgress(0);
      setResults([]);

      console.log('Starte CSV-Upload für Datei:', file.name);

      // Parse and validate CSV
      const { users, errors: validationErrors } = await parseCSV(file);
      
      console.log('CSV geparst, gefundene Benutzer:', users.length, 'Validierungsfehler:', validationErrors.length);
      
      // Show validation errors as warnings if some users are valid
      if (validationErrors.length > 0 && users.length > 0) {
        toast({
          title: "Validierungshinweise",
          description: `${validationErrors.length} Zeile(n) wurden aufgrund von Validierungsfehlern uebersprungen.`,
        });
      }
      
      if (users.length === 0) {
        toast({
          title: "Fehler",
          description: "Keine gueltigen Benutzerdaten in der CSV-Datei gefunden. Bitte ueberpruefen Sie das Format.",
          variant: "destructive",
        });
        setUploading(false);
        return;
      }

      const uploadResults: UploadResult[] = [];

      // Create users one by one using secure Edge Function
      for (let i = 0; i < users.length; i++) {
        const user = users[i];
        
        console.log(`Erstelle Benutzer ${i + 1}/${users.length}:`, user.email);
        
        try {
          // Call the secure Edge Function to create user
          // Password is generated server-side, not exposed to client
          const { data, error } = await supabase.functions.invoke('create-user-no-login', {
            body: {
              email: user.email,
              name: user.name,
              role: user.role,
              monthly_contract_hours: user.monthly_contract_hours
            }
          });

          if (error) {
            console.error(`Fehler beim Erstellen von ${user.email}:`, error);
            throw error;
          }

          if (data?.error) {
            throw new Error(data.error);
          }

          console.log(`Benutzer erstellt: ${user.email}`);

          uploadResults.push({
            success: true,
            email: user.email,
            name: user.name,
          });
        } catch (error: any) {
          console.error(`Fehler bei ${user.email}:`, error);
          uploadResults.push({
            success: false,
            email: user.email,
            name: user.name,
            error: error.message,
          });
        }

        // Update progress
        setProgress(Math.round(((i + 1) / users.length) * 100));
      }

      setResults(uploadResults);
      setShowResults(true);

      const successCount = uploadResults.filter(r => r.success).length;
      const failCount = uploadResults.filter(r => !r.success).length;

      toast({
        title: "Upload abgeschlossen",
        description: `${successCount} Benutzer erfolgreich erstellt, ${failCount} Fehler. Benutzer erhalten eine E-Mail zum Setzen ihres Passworts.`,
      });

      if (successCount > 0) {
        onSuccess();
      }
    } catch (error: any) {
      console.error('Error uploading users:', error);
      toast({
        title: "Fehler",
        description: error.message || "Fehler beim Hochladen der Benutzer",
        variant: "destructive",
      });
    } finally {
      setUploading(false);
    }
  };

  const handleClose = () => {
    setFile(null);
    setResults([]);
    setShowResults(false);
    setProgress(0);
    onClose();
  };

  const successfulUploads = results.filter(r => r.success).length;
  const failedUploads = results.filter(r => !r.success).length;

  return (
    <Dialog open={isOpen} onOpenChange={handleClose}>
      <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Upload className="h-5 w-5" />
            Benutzer CSV-Upload
          </DialogTitle>
          <DialogDescription>
            Laden Sie eine CSV-Datei hoch, um mehrere Benutzer gleichzeitig zu erstellen.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* CSV Format Info */}
          <Alert>
            <FileText className="h-4 w-4" />
            <AlertDescription>
              <strong>CSV-Format:</strong> Name, Email, Rolle, Vertragsstunden<br />
              <strong>Rollen:</strong> HR, TEAMLEADER, AGENT, WMF<br />
              <strong>Beispiel:</strong><br />
              <code className="text-xs bg-muted p-1 rounded">
                Name,Email,Rolle,Vertragsstunden<br />
                Max Mustermann,max@example.com,AGENT,160<br />
                Anna Schmidt,anna@example.com,TEAMLEADER,160
              </code><br />
              <strong className="text-primary">Benutzer erhalten automatisch eine E-Mail zum Setzen ihres Passworts.</strong>
            </AlertDescription>
          </Alert>

          {/* File Input */}
          {!showResults && (
            <div className="space-y-2">
              <label className="block">
                <div className="flex items-center justify-center w-full h-32 px-4 transition border-2 border-dashed rounded-lg appearance-none cursor-pointer hover:border-primary focus:outline-none">
                  <div className="flex flex-col items-center space-y-2">
                    <Upload className="w-8 h-8 text-muted-foreground" />
                    <span className="text-sm text-muted-foreground">
                      {file ? file.name : "Klicken Sie hier oder ziehen Sie eine CSV-Datei"}
                    </span>
                  </div>
                  <input
                    type="file"
                    accept=".csv"
                    className="hidden"
                    onChange={handleFileChange}
                    disabled={uploading}
                  />
                </div>
              </label>
            </div>
          )}

          {/* Upload Progress */}
          {uploading && (
            <div className="space-y-2">
              <div className="flex justify-between text-sm">
                <span>Benutzer werden erstellt...</span>
                <span>{progress}%</span>
              </div>
              <Progress value={progress} />
            </div>
          )}

          {/* Results */}
          {showResults && (
            <div className="space-y-3">
              <div className="flex gap-4 text-sm">
                <div className="flex items-center gap-2 text-success">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>{successfulUploads} erfolgreich</span>
                </div>
                <div className="flex items-center gap-2 text-destructive">
                  <AlertCircle className="h-4 w-4" />
                  <span>{failedUploads} Fehler</span>
                </div>
              </div>

              <div className="max-h-60 overflow-y-auto space-y-2 border rounded-lg p-3">
                {results.map((result, index) => (
                  <div
                    key={index}
                    className={`flex items-start gap-2 text-sm p-2 rounded ${
                      result.success ? 'bg-success/10' : 'bg-destructive/10'
                    }`}
                  >
                    {result.success ? (
                      <CheckCircle2 className="h-4 w-4 text-success mt-0.5 flex-shrink-0" />
                    ) : (
                      <AlertCircle className="h-4 w-4 text-destructive mt-0.5 flex-shrink-0" />
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="font-medium truncate">
                        {result.name} ({result.email})
                      </div>
                      {result.error && (
                        <div className="text-xs text-destructive truncate">
                          {result.error}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <DialogFooter>
          {showResults ? (
            <Button onClick={handleClose}>Schließen</Button>
          ) : (
            <>
              <Button variant="outline" onClick={handleClose} disabled={uploading}>
                Abbrechen
              </Button>
              <Button onClick={handleUpload} disabled={!file || uploading}>
                {uploading ? "Wird hochgeladen..." : "Benutzer erstellen"}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
