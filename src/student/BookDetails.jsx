import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Info,
  MapPin,
  Navigation,
  Send,
} from 'lucide-react';
import { Card, CardContent, CardHeader } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import { FormField, Textarea } from '../components/ui/FormField';
import { useToast } from '../components/ui/useToast';
import { useSelectedBook } from '../navigation/useSelectedBook';
import { getDueStatus } from '../utils/dueDateUtils';

const BOOK_METADATA_FIELDS = [
  { key: 'title', label: 'Book Title' },
  { key: 'author', label: 'Author' },
  { key: 'isbn', label: 'ISBN' },
  { key: 'edition', label: 'Edition' },
  { key: 'publication_year', label: 'Year' },
  { key: 'publisher', label: 'Publisher' },
  { key: 'publication_place', label: 'Place of Publication' },
  { key: 'pages', label: 'Pages' },
  { key: 'call_number', label: 'Call Number' },
  { key: 'item_type', label: 'Item Type' },
  { key: 'price', label: 'Price' },
  { key: 'collection_code', label: 'Collection Code' },
  { key: 'subject', label: 'Subject' },
  { key: 'category', label: 'Category' },
  { key: 'availability', label: 'Availability' },
];

const LOCATION_FIELDS = [
  { key: 'floor', label: 'Floor' },
  { key: 'rack', label: 'Rack' },
  { key: 'shelf', label: 'Shelf' },
];

export function BookDetails({ book: bookProp = null }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { showToast } = useToast();
  const {
    selectedBook,
    selectBook,
    refreshRequests,
    raiseBookRequest,
    hasPendingRequest,
  } = useSelectedBook();

  const [requestModalOpen, setRequestModalOpen] = useState(false);
  const [requestNote, setRequestNote] = useState('');
  const [requestSubmitting, setRequestSubmitting] = useState(false);

  const book = bookProp || location.state?.book || selectedBook || null;

  useEffect(() => {
    refreshRequests().catch((error) => {
      showToast({
        title: 'Could not load your requests',
        description: error.message,
        tone: 'warning',
      });
    });
  }, [refreshRequests, showToast]);

  const availabilityText = String(
    book?.availability || book?.status || '',
  ).trim();
  const isIssued = availabilityText.toLowerCase() === 'issued';
  const isUnavailable = ['issued', 'unavailable', 'checked_out'].includes(
    availabilityText.toLowerCase(),
  );
  const dueStatus = isIssued ? getDueStatus(book?.dueDate) : null;
  const alreadyRequested = book ? hasPendingRequest(book.id) : false;

  const handleFindThisBook = () => {
    if (!book) {
      showToast({
        title: 'No book record loaded',
        description:
          'Select a book from Book Search to launch automatic indoor navigation.',
        tone: 'info',
      });
      return;
    }

    selectBook(book);
    navigate('/student/navigation', { state: { book } });
  };

  const handleSubmitRequest = async (e) => {
    e.preventDefault();
    if (!book) {
      setRequestModalOpen(false);
      showToast({
        title: 'No book record selected',
        description: 'Select a book from Book Search before raising a request.',
        tone: 'warning',
      });
      return;
    }

    setRequestSubmitting(true);
    try {
      const request = await raiseBookRequest(book, requestNote);
      showToast({
        title: 'Request submitted',
        description: `Your request for "${request.book_title}" was saved to the library.`,
        tone: 'success',
      });
      setRequestModalOpen(false);
      setRequestNote('');
    } catch (error) {
      showToast({
        title: 'Could not submit request',
        description: error.message,
        tone: 'warning',
      });
    } finally {
      setRequestSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/student/search"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-300 transition-colors hover:text-cyan-300"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Book Search
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          {dueStatus?.isDueSoon && (
            <Badge variant="rose">
              <CalendarClock className="h-3 w-3" />
              {dueStatus.label}
            </Badge>
          )}
          <Badge variant={!book ? 'neutral' : isUnavailable ? 'amber' : 'cyan'}>
            {!book
              ? 'Awaiting Record Binding'
              : availabilityText || 'Status Pending'}
          </Badge>
        </div>
      </div>

      {/* Main Details Card */}
      <Card>
        <CardHeader
          title={book?.title || 'Book Details Interface'}
          subtitle="Structured metadata and registered physical shelf placement"
          icon={BookOpen}
          action={
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="cyan"
                icon={Navigation}
                onClick={handleFindThisBook}
              >
                Find This Book
              </Button>
              {alreadyRequested ? (
                <Badge variant="teal" className="px-3 py-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Request Raised
                </Badge>
              ) : (
                <Button
                  variant={dueStatus?.isDueSoon ? 'teal' : 'violet'}
                  icon={Send}
                  onClick={() => setRequestModalOpen(true)}
                >
                  {isIssued ? 'Raise Request' : 'Request Book'}
                </Button>
              )}
            </div>
          }
        />

        <CardContent className="space-y-6">
          {!book && (
            <div className="flex items-start gap-2.5 rounded-xl border border-cyan-400/20 bg-cyan-500/10 p-3.5 text-xs text-cyan-100">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-cyan-400" />
              <span>
                No book record is currently loaded. Select a book from Book
                Search to inspect its metadata and raise a request or find its
                shelf location.
              </span>
            </div>
          )}

          {book && isUnavailable && (
            <div
              className={`flex flex-wrap items-start justify-between gap-3 rounded-xl border p-4 text-xs ${
                dueStatus?.isDueSoon
                  ? 'border-amber-400/35 bg-amber-500/10 text-amber-100'
                  : 'border-amber-400/25 bg-amber-500/[0.07] text-amber-200'
              }`}
            >
              <div className="flex items-start gap-2.5">
                {dueStatus?.isDueSoon ? (
                  <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                ) : (
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                )}
                <div>
                  <p className="font-semibold text-white">
                    {dueStatus?.isDueSoon
                      ? `Issued Copy Due Soon (${dueStatus.label} · ${dueStatus.formattedDate})`
                      : `Copy Currently ${availabilityText}`}
                  </p>
                  <p className="mt-1 leading-relaxed text-amber-100/85">
                    {dueStatus?.isDueSoon
                      ? 'This book is issued to another student, but its return due date is near. Raise a request now to reserve it as soon as it is returned.'
                      : '                      This book copy cannot be collected from the rack right now. You may view its registered home location or submit a reservation request.'}
                  </p>
                </div>
              </div>
              {!alreadyRequested && (
                <Button
                  variant="teal"
                  size="sm"
                  icon={Send}
                  onClick={() => setRequestModalOpen(true)}
                >
                  Raise Request
                </Button>
              )}
            </div>
          )}

          {/* Bibliographic Fields */}
          <div>
            <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Bibliographic Information
            </h4>
            <dl className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {BOOK_METADATA_FIELDS.map((field) => {
                const val =
                  field.key === 'availability'
                    ? availabilityText
                    : book?.[field.key];
                return (
                  <div
                    key={field.key}
                    className="rounded-xl border border-white/10 bg-slate-950/55 p-3.5"
                  >
                    <dt className="text-xs font-medium text-slate-400">
                      {field.label}
                    </dt>
                    <dd className="mt-1 text-sm font-semibold text-white">
                      {val || '— (Not loaded)'}
                    </dd>
                  </div>
                );
              })}

              {dueStatus && (
                <div className="rounded-xl border border-amber-400/25 bg-amber-500/[0.08] p-3.5 sm:col-span-2 lg:col-span-3">
                  <dt className="text-xs font-medium text-amber-300">
                    Current Loan Due Date
                  </dt>
                  <dd className="mt-1 text-sm font-semibold text-white">
                    {dueStatus.formattedDate} ·{' '}
                    <span className="text-amber-300">{dueStatus.label}</span>
                  </dd>
                </div>
              )}
            </dl>
            {book?.accessionNumbers?.length > 0 && (
              <div className="mt-4 rounded-xl border border-white/10 bg-slate-950/55 p-3.5">
                <h5 className="text-xs font-medium text-slate-400">
                  Accession / Barcode Numbers
                </h5>
                <p className="mt-1 break-words text-sm font-semibold text-white">
                  {book.accessionNumbers.join(', ')}
                </p>
              </div>
            )}
          </div>

          {/* Physical Location Fields */}
          <div className="border-t border-white/10 pt-5">
            <div className="flex items-center gap-2">
              <MapPin className="h-4 w-4 text-cyan-400" />
              <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Physical Library Location
              </h4>
            </div>
            <dl className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-3">
              {LOCATION_FIELDS.map((field) => (
                <div
                  key={field.key}
                  className="rounded-xl border border-cyan-400/20 bg-cyan-500/[0.07] p-3.5"
                >
                  <dt className="text-xs font-medium text-cyan-300">
                    {field.label}
                  </dt>
                  <dd className="mt-1 text-sm font-semibold text-white">
                    {book?.[field.key] || '— (Awaiting copy assignment)'}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </CardContent>
      </Card>

      {/* Raise Request Modal */}
      <Modal
        open={requestModalOpen}
        onClose={() => setRequestModalOpen(false)}
        title={isIssued ? 'Raise Book Request' : 'Request Book'}
        subtitle={
          dueStatus?.isDueSoon
            ? 'Submit a reservation for staff review'
            : 'Submit a request for library staff review'
        }
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => setRequestModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="request-book-form"
              variant="cyan"
              icon={Send}
              disabled={requestSubmitting}
            >
              {requestSubmitting ? 'Submitting…' : 'Submit Request'}
            </Button>
          </>
        }
      >
        <form
          id="request-book-form"
          onSubmit={handleSubmitRequest}
          className="space-y-4"
        >
          <div className="rounded-xl border border-white/10 bg-slate-950/60 p-3.5 text-xs text-slate-300 space-y-1">
            <p>
              Selected Book:{' '}
              <span className="font-semibold text-white">
                {book?.title || 'Unbound catalog record'}
              </span>
            </p>
            {dueStatus && (
              <p className="text-amber-300">
                Expected Return: {dueStatus.formattedDate} ({dueStatus.label})
              </p>
            )}
          </div>

          <FormField
            label="Optional Pickup / Priority Note"
            htmlFor="request-note"
            helper="Your request will be saved to your library account for staff review."
          >
            <Textarea
              id="request-note"
              value={requestNote}
              onChange={(e) => setRequestNote(e.target.value)}
              placeholder="Optional note for the librarian..."
            />
          </FormField>
        </form>
      </Modal>
    </div>
  );
}
