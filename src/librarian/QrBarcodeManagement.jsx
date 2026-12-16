import React, { useState } from 'react';
import {
  Barcode,
  Camera,
  CameraOff,
  QrCode,
  ScanLine,
  Search,
} from 'lucide-react';
import { Card, CardContent, CardHeader } from '../components/ui/Card';
import { Tabs } from '../components/ui/Tabs';
import { FormField, Input } from '../components/ui/FormField';
import { Button } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';
import { Badge } from '../components/ui/Badge';
import { useToast } from '../components/ui/useToast';
import { apiRequest, apiUrl } from '../utils/api';

const TABS = [
  { id: 'generate', label: 'QR & Barcode Generator', icon: QrCode },
  { id: 'scan', label: 'Scan Book & Camera Screen', icon: ScanLine },
];

export function QrBarcodeManagement() {
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState('generate');

  const [copyIdInput, setCopyIdInput] = useState('');
  const [barcodeInput, setBarcodeInput] = useState('');
  const [genError, setGenError] = useState('');
  const [qrImageUrl, setQrImageUrl] = useState('');
  const [qrBook, setQrBook] = useState(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [manualScanCode, setManualScanCode] = useState('');
  const [scannedCopy, setScannedCopy] = useState(null);
  const [lookupError, setLookupError] = useState('');
  const [lookingUp, setLookingUp] = useState(false);

  const handleGenerateSubmit = async (e) => {
    e.preventDefault();
    setQrBook(null);
    setQrImageUrl('');
    const bookId = Number(copyIdInput);
    if (!Number.isInteger(bookId) || bookId <= 0) {
      setGenError('Enter a valid catalog Book ID.');
      return;
    }
    try {
      const book = await apiRequest(`/books/${bookId}`);
      setQrBook(book);
      setQrImageUrl(apiUrl(`/books/${bookId}/qr`));
      setGenError('');
    } catch (error) {
      setQrBook(null);
      setQrImageUrl('');
      setGenError(error.message);
    }
  };

  const handleManualLookup = async (e) => {
    e.preventDefault();
    if (!manualScanCode.trim()) return;
    setLookingUp(true);
    setLookupError('');
    setScannedCopy(null);
    try {
      const [copies, books, locations] = await Promise.all([
        apiRequest('/book-copies/'),
        apiRequest('/books/'),
        apiRequest('/library-locations/'),
      ]);
      const searchCode = manualScanCode.trim().toLowerCase();
      const copy = copies.find(
        (item) =>
          String(item.id) === searchCode ||
          item.accession_number.toLowerCase() === searchCode,
      );
      if (!copy) throw new Error('No copy matches that ID or accession number.');

      const book = books.find((item) => item.id === copy.book_id);
      const location = book
        ? locations.find((item) => item.id === book.library_location_id)
        : null;
      setScannedCopy({
        ...copy,
        bookTitle: book?.title || 'Unknown book',
        floor: location?.floor_number ?? '—',
        rack: location?.rack_number || '—',
        shelf: location?.shelf_number || '—',
      });
    } catch (error) {
      setLookupError(error.message);
    } finally {
      setLookingUp(false);
    }
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader
          title="QR Code & Barcode Management"
          subtitle="Generate backend book-location QR codes and look up physical copies by ID or accession number"
          icon={QrCode}
        />
        <div className="px-5">
          <Tabs tabs={TABS} activeTab={activeTab} onChange={setActiveTab} />
        </div>

        <CardContent>
          {activeTab === 'generate' ? (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <form
                onSubmit={handleGenerateSubmit}
                className="space-y-4 lg:col-span-5"
                noValidate
              >
                <FormField
                  label="Catalog Book ID (QR Code)"
                  htmlFor="gen-copy-id"
                  error={genError}
                  helper="The backend generates a QR code for the book's registered library location."
                >
                  <Input
                    id="gen-copy-id"
                    value={copyIdInput}
                    onChange={(e) => {
                      setCopyIdInput(e.target.value);
                      setQrBook(null);
                      setQrImageUrl('');
                      if (genError) setGenError('');
                    }}
                    placeholder="Enter numeric Book ID"
                  />
                </FormField>

                <FormField
                  label="Barcode Value"
                  htmlFor="gen-barcode-val"
                  helper="Optional accession/barcode text for label reference"
                >
                  <Input
                    id="gen-barcode-val"
                    value={barcodeInput}
                    onChange={(e) => {
                      setBarcodeInput(e.target.value);
                      if (genError) setGenError('');
                    }}
                    placeholder="Enter Barcode ID"
                  />
                </FormField>

                <div className="flex flex-wrap gap-2 pt-2">
                  <Button type="submit" variant="cyan" icon={QrCode}>
                    Prepare Label Layout
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setCopyIdInput('');
                      setBarcodeInput('');
                      setQrBook(null);
                      setQrImageUrl('');
                      setGenError('');
                    }}
                  >
                    Clear
                  </Button>
                </div>
              </form>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-7">
                {/* QR Display Frame */}
                <div className="flex flex-col items-center justify-between rounded-2xl border border-white/10 bg-slate-950/60 p-5 text-center">
                  <div className="flex w-full items-center justify-between">
                    <span className="text-xs font-semibold text-slate-200">
                      QR Code Display
                    </span>
                    <Badge variant={qrImageUrl ? 'teal' : 'neutral'}>
                      {qrImageUrl ? 'Live QR' : 'Awaiting Book'}
                    </Badge>
                  </div>

                  <div className="my-5 flex h-40 w-40 items-center justify-center rounded-xl border border-dashed border-cyan-400/30 bg-slate-900/80 p-4">
                    {qrImageUrl ? (
                      <img
                        src={qrImageUrl}
                        alt={`Location QR code for ${qrBook?.title || 'book'}`}
                        className="h-full w-full object-contain"
                        onError={() => {
                          setQrImageUrl('');
                          setGenError('The API could not generate a QR code for this book.');
                        }}
                      />
                    ) : (
                      <div className="flex flex-col items-center text-slate-400">
                        <QrCode className="h-16 w-16 stroke-[1.4] text-cyan-400/75" />
                        <span className="mt-2 text-[11px] font-medium text-slate-300">
                          Enter a Book ID to generate
                        </span>
                      </div>
                    )}
                  </div>

                  <p className="text-[11px] text-slate-400">
                    {qrBook
                      ? `${qrBook.title} · Location QR`
                      : 'QR image is supplied by the backend'}
                  </p>
                </div>

                {/* Barcode Display Frame */}
                <div className="flex flex-col items-center justify-between rounded-2xl border border-white/10 bg-slate-950/60 p-5 text-center">
                  <div className="flex w-full items-center justify-between">
                    <span className="text-xs font-semibold text-slate-200">
                      Barcode Display
                    </span>
                    <Badge variant="neutral">Text Only</Badge>
                  </div>

                  <div className="my-5 flex h-40 w-full flex-col items-center justify-center rounded-xl border border-dashed border-cyan-400/30 bg-slate-900/80 px-4">
                    <Barcode className="h-16 w-28 stroke-[1.4] text-cyan-400/75" />
                    <span className="mt-2 font-mono text-xs text-slate-300">
                      {barcodeInput.trim() || '— — — — — — — —'}
                    </span>
                  </div>

                  <p className="text-[11px] text-slate-400">
                    Barcode image generation is not available in the backend.
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="space-y-4 lg:col-span-6">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-sm font-semibold text-white">
                      Camera Scan Screen
                    </h4>
                    <p className="text-xs text-slate-400">
                      Optical viewfinder area for QR &amp; barcode capture
                    </p>
                  </div>
                  <Button
                    variant={cameraActive ? 'danger' : 'cyan'}
                    size="sm"
                    icon={cameraActive ? CameraOff : Camera}
                    onClick={() => {
                      const next = !cameraActive;
                      setCameraActive(next);
                      showToast({
                        title: next
                          ? 'Camera viewfinder preview enabled'
                          : 'Camera viewfinder stopped',
                        description:
                          'Hardware camera stream and decoder SDK will attach here without simulated scans.',
                        tone: 'info',
                      });
                    }}
                  >
                    {cameraActive ? 'Stop Viewfinder' : 'Activate Viewfinder'}
                  </Button>
                </div>

                <div className="relative flex h-72 flex-col items-center justify-center overflow-hidden rounded-2xl border border-white/10 bg-[#030712] p-6 text-center text-slate-300">
                  <div className="relative flex h-44 w-56 items-center justify-center">
                    <span className="absolute left-0 top-0 h-5 w-5 border-l-2 border-t-2 border-cyan-400" />
                    <span className="absolute right-0 top-0 h-5 w-5 border-r-2 border-t-2 border-cyan-400" />
                    <span className="absolute bottom-0 left-0 h-5 w-5 border-b-2 border-l-2 border-cyan-400" />
                    <span className="absolute bottom-0 right-0 h-5 w-5 border-b-2 border-r-2 border-cyan-400" />

                    <div className="flex flex-col items-center gap-2 px-4">
                      {cameraActive ? (
                        <>
                          <ScanLine className="h-8 w-8 text-cyan-400" />
                          <span className="text-xs font-medium text-white">
                            Camera preview only
                          </span>
                          <span className="text-[11px] text-slate-400">
                            Camera capture and decoding are not connected.
                          </span>
                        </>
                      ) : (
                        <>
                          <CameraOff className="h-8 w-8 text-slate-500" />
                          <span className="text-xs font-medium text-slate-300">
                            Camera Stream Inactive
                          </span>
                          <span className="text-[11px] text-slate-500">
                            Click &quot;Activate Viewfinder&quot; to inspect scan
                            frame
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <form
                  onSubmit={handleManualLookup}
                  className="flex flex-wrap items-end gap-2 pt-1"
                >
                  <FormField
                    label="Manual Copy / Barcode Entry"
                    htmlFor="manual-scan-code"
                    className="flex-1 min-w-[200px]"
                  >
                    <Input
                      id="manual-scan-code"
                      value={manualScanCode}
                      onChange={(e) => setManualScanCode(e.target.value)}
                      placeholder="Enter scanned Copy ID or Barcode..."
                    />
                  </FormField>
                  <Button
                    type="submit"
                    variant="cyan"
                    icon={Search}
                    disabled={lookingUp}
                  >
                    {lookingUp ? 'Looking up…' : 'Identify Copy'}
                  </Button>
                </form>
              </div>

              <div className="lg:col-span-6">
                <div className="h-full rounded-2xl border border-white/10 bg-slate-950/60 p-5">
                  <div className="flex items-center justify-between border-b border-white/10 pb-3">
                    <div>
                      <h4 className="text-sm font-semibold text-white">
                        Book Copy Identification Screen
                      </h4>
                      <p className="text-xs text-slate-400">
                        Displays copy metadata and location after scan lookup
                      </p>
                    </div>
                    <Badge variant={scannedCopy ? 'teal' : 'neutral'}>
                      {scannedCopy ? 'Copy Found' : 'Awaiting Lookup'}
                    </Badge>
                  </div>

                  {!scannedCopy && (
                    <EmptyState
                      icon={ScanLine}
                      title={lookupError ? 'Copy lookup failed' : 'No copy looked up'}
                      description={
                        lookupError ||
                        'Enter a numeric copy ID or accession number to load live copy details.'
                      }
                    />
                  )}

                  {scannedCopy && (
                    <dl className="mt-2 grid grid-cols-2 gap-3 border-t border-white/10 pt-4">
                      {[
                        ['Copy ID', scannedCopy.id],
                        ['Accession Number', scannedCopy.accession_number],
                        ['Book Title', scannedCopy.bookTitle],
                        [
                          'Floor / Rack / Shelf',
                          `${scannedCopy.floor} / ${scannedCopy.rack} / ${scannedCopy.shelf}`,
                        ],
                        ['Availability Status', scannedCopy.status],
                      ].map(([label, value]) => (
                      <div
                        key={label}
                        className="rounded-xl border border-white/10 bg-slate-900/70 p-3"
                      >
                        <dt className="text-[11px] font-medium text-slate-400">
                          {label}
                        </dt>
                        <dd className="mt-1 text-xs font-semibold text-white">
                          {value}
                        </dd>
                      </div>
                      ))}
                    </dl>
                  )}
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
