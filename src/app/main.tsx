import { createRoot } from 'react-dom/client';
import { FirebaseErrorBoundary } from '../components/common/FirebaseErrorBoundary';
import { AppDataProvider } from '../contexts/AppDataContext';
import App from './App.tsx';
import '../styles/index.css';

createRoot(document.getElementById('root')!).render(
  <FirebaseErrorBoundary>
    <AppDataProvider>
      <App />
    </AppDataProvider>
  </FirebaseErrorBoundary>
);
