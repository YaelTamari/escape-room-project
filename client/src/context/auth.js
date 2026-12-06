// אובייקט הקונטקסט של ההתחברות, בקובץ נפרד מהקומפוננטה (AuthProvider ב-AuthContext.jsx).
// כך Fast Refresh של Vite עובד: קובץ JSX מייצא רק קומפוננטות.
import { createContext } from 'react';

export const AuthContext = createContext();
