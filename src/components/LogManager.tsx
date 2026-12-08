import { useEffect } from 'react';
import { useLogStore, type LogEntry } from '@/store/logStore';

export function LogManager() {
  const addLog = useLogStore(state => state.addLog);

  useEffect(() => {
    const eventSource = new EventSource('/api/logs/stream');

    eventSource.onopen = () => {
        addLog({
            id: 'sys-open-' + Date.now(),
            timestamp: new Date().toISOString(),
            type: 'INFO',
            message: 'Connected to log stream'
        });
    };

    eventSource.onmessage = (event) => {
        try {
            addLog(JSON.parse(event.data) as LogEntry);
        } catch {
            // keep-alive comments are not JSON
        }
    };

    eventSource.onerror = () => {
        eventSource.close();
    };

    return () => eventSource.close();
  }, [addLog]);

  return null; // Headless component
}
