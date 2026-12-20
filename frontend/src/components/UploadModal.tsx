import { Download, Upload, X } from "lucide-react";
import { useState, type SyntheticEvent } from "react";

interface UploadModalProps {
  open: boolean;
  onClose: () => void;
  onUploaded: (tenantId: string) => void;
}

export function UploadModal({ open, onClose, onUploaded }: UploadModalProps) {
  const [file, setFile] = useState<File | null>(null);
  const [salonName, setSalonName] = useState("");
  const [city, setCity] = useState("Delhi NCR");
  const [chairs, setChairs] = useState(4);
  const [weeklyOff, setWeeklyOff] = useState("Tuesday");
  const [gstRegistered, setGstRegistered] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  async function handleSubmit(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!file) {
      setError("Select a POS transaction CSV file to validate.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("salon_name", salonName.trim() || "Custom Uploaded Salon");
      form.append("city", city.trim() || "Delhi NCR");
      form.append("chairs", String(chairs));
      form.append("weekly_off", weeklyOff);
      form.append("gst_registered", String(gstRegistered));

      const res = await fetch("/api/ingest/upload", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || "CSV validation failed");
      }
      onUploaded(data.tenant_id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/35 flex items-center justify-center p-4">
      <div className="card w-full max-w-lg p-6 shadow-xl">
        <div className="flex items-center justify-between pb-4 border-b border-[#E6E5E0]">
          <div>
            <h2 className="text-[16px] font-semibold text-[#141413]">Import Salon POS Export</h2>
            <p className="text-[12px] text-[#6B6B66] mt-0.5">
              Overlay onboarding from MioSalon, Zylu, Vyapar, or billing CSV via Pandera validation.
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-md text-[#6B6B66] hover:bg-[#F4F3EF]"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="flex items-center justify-between rounded-lg bg-[#F4F3EF] px-3.5 py-2.5 text-[12px]">
            <span className="text-[#52524E]">Need the expected column contract?</span>
            <a
              href="/api/ingest/template.csv"
              download="velora_pos_template.csv"
              className="inline-flex items-center gap-1.5 font-medium text-[#0F6E66] hover:underline"
            >
              <Download className="w-3.5 h-3.5" />
              Download template.csv
            </a>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] font-medium text-[#52524E] mb-1">Salon Name</label>
              <input
                type="text"
                value={salonName}
                onChange={(e) => setSalonName(e.target.value)}
                placeholder="e.g. Studio Kora"
                className="w-full rounded-md border border-[#E6E5E0] bg-white px-3 py-2 text-[13px] focus:outline-none focus:border-[#0F6E66]"
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium text-[#52524E] mb-1">City</label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full rounded-md border border-[#E6E5E0] bg-white px-3 py-2 text-[13px] focus:outline-none focus:border-[#0F6E66]"
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium text-[#52524E] mb-1">Active Chairs</label>
              <input
                type="number"
                min={1}
                max={15}
                value={chairs}
                onChange={(e) => setChairs(Number(e.target.value))}
                className="num w-full rounded-md border border-[#E6E5E0] bg-white px-3 py-2 text-[13px] focus:outline-none focus:border-[#0F6E66]"
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium text-[#52524E] mb-1">Weekly Off</label>
              <select
                value={weeklyOff}
                onChange={(e) => setWeeklyOff(e.target.value)}
                className="w-full rounded-md border border-[#E6E5E0] bg-white px-3 py-2 text-[13px] focus:outline-none focus:border-[#0F6E66]"
              >
                {["Monday", "Tuesday", "Wednesday", "Thursday", "None"].map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <label className="flex items-center gap-2 text-[13px] text-[#52524E]">
            <input
              type="checkbox"
              checked={gstRegistered}
              onChange={(e) => setGstRegistered(e.target.checked)}
              className="rounded border-[#D4D3CE] accent-[#0F6E66]"
            />
            GST-registered outlet (apply 5% output / 18% unrecoverable input GST economics)
          </label>

          <div>
            <label className="block text-[12px] font-medium text-[#52524E] mb-1">POS CSV File</label>
            <label className="flex flex-col items-center justify-center rounded-lg border border-dashed border-[#C9C7BE] bg-[#FAFAF8] px-4 py-6 cursor-pointer hover:border-[#0F6E66]">
              <Upload className="w-5 h-5 text-[#6B6B66] mb-1.5" />
              <span className="text-[13px] font-medium text-[#141413]">
                {file ? file.name : "Choose a .csv POS export"}
              </span>
              <span className="text-[11px] text-[#6B6B66] mt-0.5">
                Validated in-memory with Pandera; zero PII columns accepted
              </span>
              <input
                type="file"
                accept=".csv"
                className="hidden"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              />
            </label>
          </div>

          {error && (
            <div className="rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[12px] text-[#B91C1C]">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-md text-[13px] font-medium text-[#52524E] hover:bg-[#F4F3EF]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-md text-[13px] font-medium bg-[#0F6E66] text-white hover:bg-[#0B5750] disabled:opacity-50"
            >
              {submitting ? "Validating..." : "Validate & Open Workspace"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}