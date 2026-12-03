import React, { Suspense, lazy } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import { Spinner } from './components/ui/feedback';
import RouteTransition from './components/RouteTransition';
import CursorInteraction from './components/CursorInteraction';

// Route-level splitting keeps public and authenticated surfaces independent.
const Home = lazy(() => import('./pages/Home'));
const Docs = lazy(() => import('./pages/Docs'));
const Login = lazy(() => import('./pages/Login'));
const Layout = lazy(() => import('./Layout'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Incidents = lazy(() => import('./pages/Incidents'));
const IncidentDetail = lazy(() => import('./pages/IncidentDetail'));
const IncidentGroupDetail = lazy(() => import('./pages/IncidentGroupDetail'));
const Users = lazy(() => import('./pages/Users'));
const Clusters = lazy(() => import('./pages/Clusters'));

const PageFallback = () => (
    <div className="flex min-h-screen items-center justify-center bg-app">
        <Spinner size={28} label="Loading" />
    </div>
);

function App() {
    return (
        <AuthProvider>
            <CursorInteraction />
            <Suspense fallback={<PageFallback />}>
                <RouteTransition>
                    <Routes>
                        <Route path="/" element={<Home />} />
                        <Route path="/docs/*" element={<Docs />} />
                        <Route path="/login" element={<Login />} />
                        <Route
                            path="/app"
                            element={
                                <ProtectedRoute>
                                    <Layout />
                                </ProtectedRoute>
                            }
                        >
                            <Route index element={<Dashboard />} />
                            <Route path="incidents" element={<Incidents />} />
                            <Route path="incidents/group/:title" element={<IncidentGroupDetail />} />
                            <Route path="incidents/:id" element={<IncidentDetail />} />
                            <Route path="users" element={<Users />} />
                            <Route path="clusters" element={<Clusters />} />
                            {/* Clusters absorbed escalation policies. The old
                                route is kept as a redirect so existing bookmarks
                                and in-app links do not 404. */}
                            <Route path="policies" element={<Navigate to="/app/clusters" replace />} />
                        </Route>
                        {/* Retired route — send visitors to the landing page. */}
                        <Route path="/cpet" element={<Navigate to="/" replace />} />
                        <Route path="/incidents/*" element={<Navigate to="/app/incidents" replace />} />
                        <Route path="*" element={<Navigate to="/app" replace />} />
                    </Routes>
                </RouteTransition>
            </Suspense>
        </AuthProvider>
    );
}

export default App;
