import { EventEmitter } from 'events';

class LoggerService extends EventEmitter {
  log(type: 'INFO' | 'ERROR' | 'REQUEST', message: string, details?: any) {
    const logEntry = {
      id: Date.now().toString() + Math.random().toString().slice(2),
      timestamp: new Date().toISOString(),
      type,
      message,
      details
    };
    
    // Also print to console for debugging
    const prefix = `[${logEntry.timestamp}] [${type}]`;
    if (type === 'ERROR') {
        console.error(prefix, message, details ? JSON.stringify(details, null, 2) : '');
    } else {
        console.log(prefix, message, details ? JSON.stringify(details) : '');
    }

    this.emit('log', logEntry);
  }
}

export const logger = new LoggerService();
