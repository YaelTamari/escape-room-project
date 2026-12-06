import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import Login from './pages/Login/Login';
import Register from './pages/Register/Register';
import Lobby from './pages/Lobby/Lobby';
import DeveloperDashboard from './pages/DeveloperDashboard/DeveloperDashboard';
import CreateRoom from './pages/CreateRoom/CreateRoom';
import ManageRoomQuestions from './pages/ManageRoomQuestions/ManageRoomQuestions';
import EditRoom from './pages/EditRoom/EditRoom';
import PlayRoom from './pages/PlayRoom/PlayRoom';
import ManageUsers from './pages/ManageUsers/ManageUsers';
import Info from './pages/Info/Info';
import NotFound from './pages/NotFound/NotFound';
import ProtectedRoute from './components/ProtectedRoute/ProtectedRoute'; 

import './assets/fonts/fonts.css';


function App() {
  return (
    <Routes>
      {/* 1. הראוטים הציבוריים (נשארו נקיים כרגיל) */}
      <Route path="/" element={<Navigate to="/login" />} />
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />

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
  );
}

export default App;
