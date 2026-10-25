import { useEffect } from 'react';
import { useLogStore } from '@/store/logStore';

export function LogManager() {
  const { addLog } = useLogStore();

  useEffect(() => {
    let eventSource: EventSource | null = null;

    // Connect to SSE immediately
    eventSource = new EventSource('/api/logs/stream');
    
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
            const log = JSON.parse(event.data);
            addLog(log);
        } catch (e) {
            // Ignore keep-alive
        }
    };

    eventSource.onerror = () => {
        eventSource?.close();
        // Retry logic could be here, but browser usually retries SSE
    };

    return () => {
        if (eventSource) {
            eventSource.close();
        }
    };
  }, []); // Run once on mount

  return null; // Headless component
}
