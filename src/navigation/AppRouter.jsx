import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { PortalLayout } from '../layouts/PortalLayout';
import { LIBRARIAN_NAV_ITEMS, STUDENT_NAV_ITEMS } from './navConfig';

// Public & Auth pages
import { WelcomePage } from '../pages/WelcomePage';
import { StudentLoginPage } from '../pages/StudentLoginPage';
import { LibrarianLoginPage } from '../pages/LibrarianLoginPage';
import { RegisterPage } from '../pages/RegisterPage';
import { NotFoundPage } from '../pages/NotFoundPage';

// Student portal pages
import { StudentDashboard } from '../student/StudentDashboard';
import { BookSearch } from '../student/BookSearch';
import { BookDetails } from '../student/BookDetails';
import { IndoorNavigation } from '../student/IndoorNavigation';
import { MyRequests } from '../student/MyRequests';
import { MyIssuedBooks } from '../student/MyIssuedBooks';
import { StudentProfile } from '../student/StudentProfile';

// Librarian portal pages
import { LibrarianDashboard } from '../librarian/LibrarianDashboard';
import { BookManagement } from '../librarian/BookManagement';
import { CopyLocationManagement } from '../librarian/CopyLocationManagement';
import { QrBarcodeManagement } from '../librarian/QrBarcodeManagement';
import { IssueReturnManagement } from '../librarian/IssueReturnManagement';
import { RequestManagement } from '../librarian/RequestManagement';
import { FloorManagement } from '../librarian/FloorManagement';
import { LibraryRulesManagement } from '../librarian/LibraryRulesManagement';

export function AppRouter() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Welcome & Separate Login UI Screens */}
        <Route path="/" element={<WelcomePage />} />
        <Route path="/login/student" element={<StudentLoginPage />} />
        <Route path="/login/librarian" element={<LibrarianLoginPage />} />
        <Route
          path="/signup/student"
          element={<RegisterPage role="student" />}
        />
        <Route path="/signup/librarian" element={<Navigate to="/login/librarian" replace />} />

        {/* Student Portal */}
        <Route
          path="/student"
          element={
            <PortalLayout
              portalName="Student Portal"
              portalBadge="Student Interface"
              portalRole="Student User"
              navItems={STUDENT_NAV_ITEMS}
            />
          }
        >
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" element={<StudentDashboard />} />
          <Route path="search" element={<BookSearch />} />
          <Route path="book-details" element={<BookDetails />} />
          <Route path="books/:bookId" element={<BookDetails />} />
          <Route path="navigation" element={<IndoorNavigation />} />
          <Route path="requests" element={<MyRequests />} />
          <Route path="issued" element={<MyIssuedBooks />} />
          <Route path="profile" element={<StudentProfile />} />
        </Route>

        {/* Librarian Portal */}
        <Route
          path="/librarian"
          element={
            <PortalLayout
              portalName="Librarian Portal"
              portalBadge="Admin / Staff Interface"
              portalRole="Librarian Staff"
              navItems={LIBRARIAN_NAV_ITEMS}
              switchPortalPath="/student/dashboard"
              switchPortalLabel="Switch to Student Portal"
            />
          }
        >
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" element={<LibrarianDashboard />} />
          <Route path="books" element={<BookManagement />} />
          <Route path="copies" element={<CopyLocationManagement />} />
          <Route path="qr-barcode" element={<QrBarcodeManagement />} />
          <Route path="circulation" element={<IssueReturnManagement />} />
          <Route path="rules" element={<LibraryRulesManagement />} />
          <Route path="requests" element={<RequestManagement />} />
          <Route path="floors" element={<FloorManagement />} />
        </Route>

        {/* Fallback */}
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </BrowserRouter>
  );
}
