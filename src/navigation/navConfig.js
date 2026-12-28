import {
  BookCopy,
  BookOpen,
  BookOpenCheck,
  ClipboardList,
  Compass,
  LayoutDashboard,
  Layers,
  Library,
  QrCode,
  Repeat,
  Search,
  Settings2,
  User,
} from 'lucide-react';

export const STUDENT_NAV_ITEMS = [
  {
    label: 'Dashboard',
    path: '/student/dashboard',
    icon: LayoutDashboard,
    title: 'Student Dashboard',
  },
  {
    label: 'Book Search',
    path: '/student/search',
    icon: Search,
    title: 'Search Library Catalog',
  },
  {
    label: 'Book Details',
    path: '/student/book-details',
    icon: BookOpen,
    title: 'Book Details',
  },
  {
    label: 'Indoor Navigation',
    path: '/student/navigation',
    icon: Compass,
    title: '2D Indoor Floor Navigation',
  },
  {
    label: 'My Requests',
    path: '/student/requests',
    icon: ClipboardList,
    title: 'My Book Requests',
  },
  {
    label: 'My Issued Books',
    path: '/student/issued',
    icon: BookOpenCheck,
    title: 'My Issued Books',
  },
  {
    label: 'Student Profile',
    path: '/student/profile',
    icon: User,
    title: 'Student Profile',
  },
];

export const LIBRARIAN_NAV_ITEMS = [
  {
    label: 'Dashboard',
    path: '/librarian/dashboard',
    icon: LayoutDashboard,
    title: 'Librarian Dashboard',
  },
  {
    label: 'Book Management',
    path: '/librarian/books',
    icon: Library,
    title: 'Book Catalog Management',
  },
  {
    label: 'Copy & Location',
    path: '/librarian/copies',
    icon: BookCopy,
    title: 'Book Copy & Location Management',
  },
  {
    label: 'QR & Barcode',
    path: '/librarian/qr-barcode',
    icon: QrCode,
    title: 'QR Code & Barcode Management',
  },
  {
    label: 'Issue & Return',
    path: '/librarian/circulation',
    icon: Repeat,
    title: 'Issue & Return Management',
  },
  {
    label: 'Circulation Rules',
    path: '/librarian/rules',
    icon: Settings2,
    title: 'Demonstration Circulation Rules',
  },
  {
    label: 'Student Requests',
    path: '/librarian/requests',
    icon: ClipboardList,
    title: 'Student Request Management',
  },
  {
    label: 'Floor Management',
    path: '/librarian/floors',
    icon: Layers,
    title: 'Library Floor & Rack Management',
  },
];
