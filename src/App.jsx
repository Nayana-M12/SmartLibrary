import React from 'react';
import { ToastProvider } from './components/ui/ToastContext';
import { ThemeProvider } from './components/ui/ThemeContext';
import { SelectedBookProvider } from './navigation/SelectedBookContext';
import { AppRouter } from './navigation/AppRouter';

export function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <SelectedBookProvider>
          <AppRouter />
        </SelectedBookProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}

export default App;
