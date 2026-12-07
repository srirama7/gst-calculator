import { BrowserRouter as Router, Routes, Route, Link, useLocation } from 'react-router-dom'
import { Toaster } from 'react-hot-toast'
import { useState, useEffect } from 'react'
import Dashboard from './pages/Dashboard'
import CreateInvoice from './pages/CreateInvoice'
import ViewInvoice from './pages/ViewInvoice'
import EditInvoice from './pages/EditInvoice'
import Settings from './pages/Settings'
import Customers from './pages/Customers'
import Products from './pages/Products'
import Reports from './pages/Reports'
import CalculatorWidget from './components/CalculatorWidget'

const NAV_LINKS = [
  { path: '/', label: 'Dashboard', mobileLabel: 'Home', icon: '\u{1F4CA}' },
  { path: '/invoice/new', label: 'New Invoice', mobileLabel: 'New', icon: '\u{1F4DD}' },
  { path: '/customers', label: 'Customers', mobileLabel: 'Parties', icon: '\u{1F465}' },
  { path: '/products', label: 'Products', mobileLabel: 'Items', icon: '\u{1F4E6}' },
  { path: '/reports', label: 'Reports', mobileLabel: 'Reports', icon: '\u{1F4C8}' },
  { path: '/settings', label: 'Settings', mobileLabel: 'Setup', icon: '\u{2699}\uFE0F' },
];

function DesktopNav({ theme, toggleTheme }) {
  const location = useLocation();
  const isActive = (path) => path === '/' ? location.pathname === '/' : location.pathname.startsWith(path);

  return (
    <nav className="sticky top-0 z-50 nav-bg safe-top">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="flex items-center justify-between h-12 sm:h-16">
          <Link to="/" className="flex items-center gap-2 sm:gap-3 shrink-0">
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg flex items-center justify-center font-bold text-sm sm:text-lg"
              style={{ background: 'linear-gradient(135deg, #00ffcc, #00ccff)', color: 'var(--logo-text)', boxShadow: '0 0 20px rgba(0,255,204,0.3)' }}>
              GST
            </div>
            <span className="text-sm sm:text-lg font-bold text-gradient">GST Invoice</span>
          </Link>

          <div className="hidden sm:flex items-center gap-1 md:gap-2">
            {NAV_LINKS.map(item => (
              <Link
                key={item.path}
                to={item.path}
                className={`nav-link-dark text-sm px-3 md:px-4 py-2 ${isActive(item.path) ? 'nav-link-active' : ''}`}
              >
                {item.label}
              </Link>
            ))}
            <button onClick={toggleTheme} className="theme-toggle-btn ml-2" title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}>
              {theme === 'dark' ? '\u2600\uFE0F' : '\uD83C\uDF19'}
            </button>
          </div>

          <div className="sm:hidden">
            <button onClick={toggleTheme} className="theme-toggle-btn" title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}>
              {theme === 'dark' ? '\u2600\uFE0F' : '\uD83C\uDF19'}
            </button>
          </div>
        </div>
      </div>
    </nav>
  );
}

function BottomNav() {
  const location = useLocation();
  const isActive = (path) => path === '/' ? location.pathname === '/' : location.pathname.startsWith(path);

  return (
    <nav className="bottom-nav">
      {NAV_LINKS.map(item => (
        <Link
          key={item.path}
          to={item.path}
          className={`bottom-nav-item ${isActive(item.path) ? 'bottom-nav-active' : ''}`}
        >
          <span className="bottom-nav-icon">{item.icon}</span>
          <span className="bottom-nav-label">{item.mobileLabel}</span>
        </Link>
      ))}
    </nav>
  );
}

function App() {
  const [theme, setTheme] = useState(() => localStorage.getItem('theme') || 'dark');

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('theme', theme);
  }, [theme]);

  const toggleTheme = () => setTheme(t => t === 'dark' ? 'light' : 'dark');

  return (
    <Router basename={import.meta.env.BASE_URL}>
      <Toaster position="top-right" toastOptions={{
        style: {
          background: 'var(--toast-bg)',
          color: 'var(--text-primary)',
          border: '1px solid var(--border-color)',
        },
      }} />
      <div className="min-h-screen app-bg">
        <DesktopNav theme={theme} toggleTheme={toggleTheme} />
        <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 pb-24 sm:pb-12">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/invoice/new" element={<CreateInvoice />} />
            <Route path="/invoice/:id" element={<ViewInvoice />} />
            <Route path="/invoice/:id/edit" element={<EditInvoice />} />
            <Route path="/customers" element={<Customers />} />
            <Route path="/products" element={<Products />} />
            <Route path="/reports" element={<Reports />} />
            <Route path="/settings" element={<Settings />} />
          </Routes>
        </main>
        <BottomNav />
        <CalculatorWidget />
      </div>
    </Router>
  )
}

export default App
