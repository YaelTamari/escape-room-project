import React, { useContext } from 'react';

import { Navigate, Outlet } from 'react-router-dom'; 
import { AuthContext } from '../../context/AuthContext';
import styles from './ProtectedRoute.module.css';

const ProtectedRoute = ({ children, allowedRoles }) => {
    const { user, loading } = useContext(AuthContext);

    if (loading) return <div className={styles.loading}>טוען...</div>;
    if (!user) return <Navigate to="/login" replace />;

    if (allowedRoles && !allowedRoles.includes(user.role)) {
        return <Navigate to={user.role === 'developer' ? '/developer' : '/lobby'} replace />;
    }

    return children ? children : <Outlet />;
};

export default ProtectedRoute;
