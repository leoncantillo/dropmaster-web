import { BrowserRouter, NavLink, Route, Routes } from 'react-router-dom';
import CatalogPage from './pages/CatalogPage';
import DiscoveryPage from './pages/DiscoveryPage';
import HomePage from './pages/HomePage';
import OrdersPage from './pages/OrdersPage';
import PreparationPage from './pages/PreparationPage';
import ShortlistPage from './pages/ShortlistPage';
import SuppliersPage from './pages/SuppliersPage';
import { SettingsPage } from './pages/SettingsPage';

const navLinkClass = ({ isActive }: { isActive: boolean }) =>
  `block rounded-md px-4 py-2 text-sm font-medium transition-colors ${
    isActive
      ? 'bg-slate-700 text-white'
      : 'text-slate-300 hover:bg-slate-800 hover:text-white'
  }`;

export default function App() {
  return (
    <BrowserRouter>
      <div className="flex min-h-screen bg-slate-100">
        <aside className="flex w-60 flex-col bg-slate-900">
          <div className="px-6 py-6 text-lg font-semibold text-white">
            Dropmaster
          </div>
          <nav className="flex flex-col gap-1 px-3">
            <NavLink to="/" end className={navLinkClass}>
              Home
            </NavLink>
            <NavLink to="/catalog" className={navLinkClass}>
              Catálogo
            </NavLink>
            <NavLink to="/discovery" className={navLinkClass}>
              Descubrimiento
            </NavLink>
            <NavLink to="/shortlist" className={navLinkClass}>
              Selección
            </NavLink>
            <NavLink to="/orders" className={navLinkClass}>
              Órdenes
            </NavLink>
            <NavLink to="/suppliers" className={navLinkClass}>
              Proveedores
            </NavLink>
            <NavLink to="/settings" className={navLinkClass}>
              Ajustes
            </NavLink>
          </nav>
        </aside>
        <main className="flex-1 overflow-x-auto p-8">
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/catalog" element={<CatalogPage />} />
            <Route path="/discovery" element={<DiscoveryPage />} />
            <Route path="/shortlist" element={<ShortlistPage />} />
            <Route path="/products/:id/preparation" element={<PreparationPage />} />
            <Route path="/orders" element={<OrdersPage />} />
            <Route path="/suppliers" element={<SuppliersPage />} />
            <Route path="/settings" element={<SettingsPage />} />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  );
}
