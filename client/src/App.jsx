import React, { Suspense, lazy } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import Login from './pages/Login/Login';
import Register from './pages/Register/Register';
import Lobby from './pages/Lobby/Lobby';
import NotFound from './pages/NotFound/NotFound';
import ProtectedRoute from './components/ProtectedRoute/ProtectedRoute';
import loadingStyles from './styles/LoadingScreen.module.css';

// טעינה לפי דרישה (code splitting): כל עמוד כאן הוא קובץ JS נפרד, שנטען רק כשנכנסים אליו.
// כך שחקנית שנכנסת ללובי לא מורידה את העורכים של המנהלים
const PlayRoom = lazy(() => import('./pages/PlayRoom/PlayRoom'));
const Info = lazy(() => import('./pages/Info/Info'));
const DeveloperDashboard = lazy(() => import('./pages/DeveloperDashboard/DeveloperDashboard'));
const CreateRoom = lazy(() => import('./pages/CreateRoom/CreateRoom'));
const EditRoom = lazy(() => import('./pages/EditRoom/EditRoom'));
const ManageRoomQuestions = lazy(() => import('./pages/ManageRoomQuestions/ManageRoomQuestions'));
const ManageUsers = lazy(() => import('./pages/ManageUsers/ManageUsers'));
const ForgotPassword = lazy(() => import('./pages/ForgotPassword/ForgotPassword'));
const ResetPassword = lazy(() => import('./pages/ResetPassword/ResetPassword'));

import './assets/fonts/fonts.css';


function App() {
  return (
    // בזמן שקובץ של עמוד נטען: מסך הטעינה השקוף (על רקע היער של backdrop.css)
    <Suspense fallback={<div className={loadingStyles.screen} role="status">פותחים את השער…</div>}>
    <Routes>
      {/* 1. הראוטים הציבוריים (נשארו נקיים כרגיל) */}
      <Route path="/" element={<Navigate to="/login" />} />
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />

      {/* 2. אזור המשחק: שחקנים, וגם מנהלים שרוצים לבדוק חדרים (בלי נעילת נקודות) */}
      <Route element={<ProtectedRoute allowedRoles={['player', 'developer']} />}>
        <Route path="/lobby" element={<Lobby />} />
        <Route path="/play/:roomId" element={<PlayRoom />} />
        <Route path="/info" element={<Info />} />
      </Route>

      {/* 3. אזור המפתחים בלבד (שומר אחד עוטף את הכל!) */}
      <Route element={<ProtectedRoute allowedRoles={['developer']} />}>
        <Route path="/developer" element={<DeveloperDashboard />} />
        <Route path="/developer/create-room" element={<CreateRoom />} />
        <Route path="/developer/edit-room/:roomId" element={<EditRoom />} />
        <Route path="/manage-room/:roomId" element={<ManageRoomQuestions />} />
        <Route path="/developer/users" element={<ManageUsers />} />
      </Route>

      {/* 4. כל כתובת אחרת: "השער לא נמצא" (404) */}
      <Route path="*" element={<NotFound />} />

    </Routes>
    </Suspense>
  );
}

export default App;
