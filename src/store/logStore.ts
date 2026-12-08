import { create } from 'zustand';

export interface LogEntry {
  id: string;
  timestamp: string;
  type: 'INFO' | 'ERROR' | 'REQUEST';
  message: string;
  details?: { status?: number; duration?: string; error?: string; [key: string]: unknown };
}

interface LogStore {
  logs: LogEntry[];
  isOpen: boolean;
  addLog: (log: LogEntry) => void;
  toggleOpen: () => void;
  setOpen: (open: boolean) => void;
  clearLogs: () => void;
}

export const useLogStore = create<LogStore>((set) => ({
  logs: [],
  isOpen: false,
  addLog: (log) => set((state) => ({ logs: [...state.logs.slice(-99), log] })),
  toggleOpen: () => set((state) => ({ isOpen: !state.isOpen })),
  setOpen: (open) => set({ isOpen: open }),
  clearLogs: () => set({ logs: [] }),
}));
