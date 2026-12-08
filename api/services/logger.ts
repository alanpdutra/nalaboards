import { EventEmitter } from 'events';

export type LogType = 'INFO' | 'ERROR' | 'REQUEST';

export interface LogEntry {
  id: string;
  timestamp: string;
  type: LogType;
  message: string;
  details?: unknown;
}

/** Writes to the console and broadcasts each entry to the live log stream (/api/logs/stream). */
class LoggerService extends EventEmitter {
  private sequence = 0;

  log(type: LogType, message: string, details?: unknown): void {
    const entry: LogEntry = {
      id: `${Date.now()}-${++this.sequence}`,
      timestamp: new Date().toISOString(),
      type,
      message,
      details,
    };

    if (process.env.NODE_ENV !== 'test') {
      const prefix = `[${entry.timestamp}] [${type}]`;
      const extra = details === undefined ? '' : JSON.stringify(details);
      if (type === 'ERROR') console.error(prefix, message, extra);
      else console.log(prefix, message, extra);
    }

    this.emit('log', entry);
  }
}

export const logger = new LoggerService();
