import { lazy } from "react";
import { AuthProvider } from "@/features/auth/AuthProvider";
import { HashRouter, Route, Routes, Navigate } from "react-router-dom";
import { MotionConfig } from "framer-motion";
import { AppShell } from "@/components/layout/AppShell";
import { ContentProvider } from "@/services/content";

const MapsPage = lazy(() => import("@/features/maps/MapsPage").then((m) => ({ default: m.MapsPage })));
const MapDetailPage = lazy(() => import("@/features/maps/MapDetailPage").then((m) => ({ default: m.MapDetailPage })));
const GrenadeLabPage = lazy(() => import("@/features/grenades/GrenadeLabPage").then((m) => ({ default: m.GrenadeLabPage })));
const LibraryPage = lazy(() => import("@/features/library/LibraryPage").then((m) => ({ default: m.LibraryPage })));
const FavoritesPage = lazy(() => import("@/features/favorites/FavoritesPage").then((m) => ({ default: m.FavoritesPage })));
const HomePage = lazy(() => import("@/features/home/HomePage").then((m) => ({ default: m.HomePage })));
const LookupPage = lazy(() => import("@/features/lookup/LookupPage").then((m) => ({ default: m.LookupPage })));
const PlayerPage = lazy(() => import("@/features/lookup/PlayerPage").then((m) => ({ default: m.PlayerPage })));
const LoginPage = lazy(() => import("@/features/auth/AuthPages").then((m) => ({ default: m.LoginPage })));
const RegisterPage = lazy(() => import("@/features/auth/AuthPages").then((m) => ({ default: m.RegisterPage })));
const ResetPage = lazy(() => import("@/features/auth/AuthPages").then((m) => ({ default: m.ResetPage })));
const MePage = lazy(() => import("@/features/account/MePage").then((m) => ({ default: m.MePage })));
const PulsePage = lazy(() => import("@/features/pulse/PulsePage").then((m) => ({ default: m.PulsePage })));
const SettingsPage = lazy(() => import("@/features/settings/SettingsPage").then((m) => ({ default: m.SettingsPage })));

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ContentProvider>
        <AuthProvider>
        <HashRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <Routes>
            <Route element={<AppShell />}>
              <Route index element={<HomePage />} />
              <Route path="lookup" element={<LookupPage />} />
              <Route path="player/:q" element={<PlayerPage />} />
              <Route path="maps" element={<MapsPage />} />
              <Route path="maps/:id" element={<MapDetailPage />} />
              <Route path="grenades" element={<GrenadeLabPage />} />
              <Route path="pulse" element={<PulsePage />} />
              <Route path="login" element={<LoginPage />} />
              <Route path="register" element={<RegisterPage />} />
              <Route path="reset" element={<ResetPage />} />
              <Route path="me" element={<MePage />} />
              <Route path="favorites" element={<FavoritesPage />} />
              <Route path="library" element={<LibraryPage />} />
              <Route path="settings" element={<SettingsPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
        </HashRouter>
        </AuthProvider>
      </ContentProvider>
    </MotionConfig>
  );
}
