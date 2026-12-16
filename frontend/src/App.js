import { lazy, Suspense, useEffect } from 'react';
import { createBrowserRouter, createMemoryRouter, RouterProvider, Outlet, useLocation } from 'react-router-dom';
import { Toaster } from 'sonner';
import { Header } from './components/Header';
import { LeaveConfirmation } from './components/LeaveConfirmation';
import { AppLoader } from './components/AppLoader';
import { WorkspaceReady } from './components/WorkspaceReady';
import Launcher from './pages/Launcher';
import { insideBlankWindow } from './lib/blankWindow';
import { initialAppPath, rememberAppPath } from './lib/appRoutes';
import './App.css';
import './companion.css';

const Games = lazy(() => import('./pages/Games'));
const Calculator = lazy(() => import('./pages/Calculator'));
const Browser = lazy(() => import('./pages/Browser'));
const Chat = lazy(() => import('./pages/Chat'));
const Code = lazy(() => import('./pages/Code'));

function Shell() {
  const location = useLocation();
  useEffect(() => { rememberAppPath(`${location.pathname}${location.search}${location.hash}`); }, [location.pathname, location.search, location.hash]);
  return <><Header /><Suspense fallback={<AppLoader />}><Outlet /><WorkspaceReady /></Suspense><LeaveConfirmation /><Toaster position="bottom-right" /></>;
}
const workspaceRoutes = [{ element: <Shell />, children: [
  { path: '/', element: <Calculator /> },
  { path: '/testing/kentucky/scientific', element: <Calculator /> },
  { path: '/games', element: <Games /> },
  { path: '/games/:gameId', element: <Games /> },
  { path: '/library', element: <Games /> },
  { path: '/library/:gameId', element: <Games /> },
  { path: '/browser', element: <Browser /> },
  { path: '/web', element: <Browser /> },
  { path: '/ai', element: <Chat /> },
  { path: '/notes', element: <Chat /> },
  { path: '/code', element: <Code /> },
  { path: '*', element: <Calculator /> },
]}];
// App sections use in-memory navigation: no document reloads or iframe history writes.
const router = insideBlankWindow()
  ? createMemoryRouter(workspaceRoutes, { initialEntries: [initialAppPath()] })
  : createBrowserRouter([{ path: '*', element: <Launcher /> }]);
export default function App() { return <RouterProvider router={router} />; }