import { StrictMode, Suspense, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, NavLink, Route, Routes } from 'react-router-dom';
import { applyTheme, type ThemePref } from './theme';
import LibraryPage from './pages/LibraryPage';
import BookDetailPage from './pages/BookDetailPage';
import SettingsPage from './pages/SettingsPage';
import BackupReminder from './components/BackupReminder';
import './styles.css';

const AddBookPage = lazy(() => import('./pages/AddBookPage'));
const StatsPage = lazy(() => import('./pages/StatsPage'));
const WishlistPage = lazy(() => import('./pages/WishlistPage'));
const ReadingPage = lazy(() => import('./pages/ReadingPage'));
const ShelfScanPage = lazy(() => import('./pages/ShelfScanPage'));
const AuthorPage = lazy(() => import('./pages/AuthorPage'));
const QuotesPage = lazy(() => import('./pages/QuotesPage'));
const SeriesListPage = lazy(() => import('./pages/SeriesPage').then((m) => ({ default: m.SeriesListPage })));
const SeriesDetailPage = lazy(() => import('./pages/SeriesPage').then((m) => ({ default: m.SeriesDetailPage })));

applyTheme((localStorage.getItem('theme') as ThemePref) ?? 'system');

// Alt menü (telefon)
const NAV = [
  { to: '/', label: 'Kütüphane', icon: '📚', end: true },
  { to: '/reading', label: 'Okuma', icon: '📖' },
  { to: '/add', label: 'Ekle', icon: '＋' },
  { to: '/wishlist', label: 'Listem', icon: '🛒' },
  { to: '/stats', label: 'İstatistik', icon: '📊' },
];

// Üst menü (masaüstü)
const TOP_NAV = [
  { to: '/', label: 'Kütüphane', end: true },
  { to: '/reading', label: 'Okuma' },
  { to: '/wishlist', label: 'İstek listem' },
  { to: '/series', label: 'Seriler' },
  { to: '/quotes', label: 'Alıntılar' },
  { to: '/stats', label: 'İstatistik' },
  { to: '/add', label: '＋ Ekle' },
  { to: '/settings', label: 'Ayarlar' },
];

function App() {
  return (
    <BrowserRouter>
      <header className="topbar">
        <NavLink to="/" className="brand">🦅 Kütüphanem</NavLink>
        <nav className="topnav">
          {TOP_NAV.map((n) => <NavLink key={n.to} to={n.to} end={n.end}>{n.label}</NavLink>)}
        </nav>
        <NavLink to="/settings" className="settings-link" aria-label="Ayarlar">⚙</NavLink>
      </header>
      <main className="container">
        <BackupReminder />
        <Suspense fallback={null}>
        <Routes>
          <Route path="/" element={<LibraryPage />} />
          <Route path="/add" element={<AddBookPage />} />
          <Route path="/book/:id" element={<BookDetailPage />} />
          <Route path="/book/:id/edit" element={<BookDetailPage edit />} />
          <Route path="/reading" element={<ReadingPage />} />
          <Route path="/scan" element={<ShelfScanPage />} />
          <Route path="/author/:name" element={<AuthorPage />} />
          <Route path="/stats" element={<StatsPage />} />
          <Route path="/wishlist" element={<WishlistPage />} />
          <Route path="/quotes" element={<QuotesPage />} />
          <Route path="/series" element={<SeriesListPage />} />
          <Route path="/series/:id" element={<SeriesDetailPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="*" element={<LibraryPage />} />
        </Routes>
        </Suspense>
      </main>
      <nav className="bottomnav">
        {NAV.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.end} className={n.to === '/add' ? 'add' : ''}>
            <span className="ico">{n.icon}</span>
            <span>{n.label}</span>
          </NavLink>
        ))}
      </nav>
    </BrowserRouter>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
