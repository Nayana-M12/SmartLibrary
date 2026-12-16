import { createContext, useContext } from 'react';

export const SelectedBookContext = createContext(null);

export function useSelectedBook() {
  const ctx = useContext(SelectedBookContext);
  if (!ctx) {
    throw new Error(
      'useSelectedBook must be used within a SelectedBookProvider',
    );
  }
  return ctx;
}
