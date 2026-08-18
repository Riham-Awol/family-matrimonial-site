import React from "react";
import { createRoot } from "react-dom/client";
import { HashRouter, Routes, Route, Navigate } from "react-router-dom";

// Reuse the classic app's stylesheet — single source of truth for design.
import "../../css/styles.css";

import { LangProvider } from "./lib/i18n.jsx";
import { ToastProvider } from "./state/toast.jsx";
import { ConfirmProvider } from "./components/ConfirmModal.jsx";
import { AuthProvider, useAuth } from "./state/auth.jsx";
import { AppUIProvider } from "./state/appui.jsx";

import Layout from "./components/Layout.jsx";
import Home from "./pages/Home.jsx";
import About from "./pages/About.jsx";
import Services from "./pages/Services.jsx";
import Pricing from "./pages/Pricing.jsx";
import Contact from "./pages/Contact.jsx";
import SignIn from "./pages/SignIn.jsx";
import Register from "./pages/Register.jsx";
import Matches from "./pages/Matches.jsx";
import MyMatch from "./pages/MyMatch.jsx";
import MatchOfDay from "./pages/MatchOfDay.jsx";
import Family from "./pages/Family.jsx";
import Connections from "./pages/Connections.jsx";
import Visitors from "./pages/Visitors.jsx";
import Likes from "./pages/Likes.jsx";
import Requests from "./pages/Requests.jsx";
import Appointments from "./pages/Appointments.jsx";
import Account from "./pages/Account.jsx";
import Admin from "./pages/Admin.jsx";
import Matchmaker from "./pages/Matchmaker.jsx";

function Protected({ children }) {
  const { user, ready } = useAuth();
  if (!ready) return null;
  if (!user) return <Navigate to="/signin" replace />;
  return children;
}

function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="about" element={<About />} />
        <Route path="services" element={<Services />} />
        <Route path="pricing" element={<Pricing />} />
        <Route path="contact" element={<Contact />} />
        <Route path="signin" element={<SignIn />} />
        <Route path="create" element={<Register />} />
        <Route path="matches" element={<Protected><Matches /></Protected>} />
        <Route path="mymatch" element={<Protected><MyMatch /></Protected>} />
        <Route path="motd" element={<Protected><MatchOfDay /></Protected>} />
        <Route path="family" element={<Protected><Family /></Protected>} />
        <Route path="connections" element={<Protected><Connections /></Protected>} />
        <Route path="visitors" element={<Protected><Visitors /></Protected>} />
        <Route path="likes" element={<Protected><Likes /></Protected>} />
        <Route path="requests" element={<Protected><Requests /></Protected>} />
        <Route path="appointments" element={<Protected><Appointments /></Protected>} />
        <Route path="account" element={<Protected><Account /></Protected>} />
        <Route path="admin" element={<Protected><Admin /></Protected>} />
        <Route path="matchmaker" element={<Protected><Matchmaker /></Protected>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <HashRouter>
      <LangProvider>
        <ToastProvider>
          <ConfirmProvider>
            <AuthProvider>
              <AppUIProvider>
                <App />
              </AppUIProvider>
            </AuthProvider>
          </ConfirmProvider>
        </ToastProvider>
      </LangProvider>
    </HashRouter>
  </React.StrictMode>
);
