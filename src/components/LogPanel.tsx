import { useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Activity, X } from 'lucide-react';
import { format } from 'date-fns';
import { useLogStore } from '@/store/logStore';

export function LogPanel() {
  const { logs, clearLogs, setOpen } = useLogStore();
  const scrollRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to bottom when logs change
  useEffect(() => {
    if (scrollRef.current) {
        // Use setTimeout to allow DOM to update first
        setTimeout(() => {
            if (scrollRef.current) {
                scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
            }
        }, 50);
    }
  }, [logs]);

  const getStatusColor = (status?: number) => {
      if (!status) return 'text-gray-500';
      if (status >= 500) return 'text-red-500';
      if (status >= 400) return 'text-yellow-500';
      if (status >= 200) return 'text-green-500';
      return 'text-blue-500';
  };

  return (
    <div className="flex flex-col h-full border-l bg-background w-[450px] shadow-xl transition-all duration-300 ease-in-out">
        <div className="flex items-center justify-between p-4 border-b bg-muted/30">
            <div className="flex items-center gap-2 font-semibold">
                <Activity className="h-4 w-4 text-primary animate-pulse" />
                Live Logs
            </div>
            <div className="flex items-center gap-2">
                <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setOpen(false)}>
                    <X className="h-4 w-4" />
                </Button>
            </div>
        </div>
        
        <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-3 font-mono text-xs">
            {logs.length === 0 && (
                <div className="text-center text-muted-foreground py-10">Waiting for logs...</div>
            )}
            {logs.map((log) => (
                <div key={log.id} className="border-b border-border/50 pb-2 last:border-0 last:pb-0 animate-in fade-in slide-in-from-bottom-2 duration-300">
                    <div className="flex items-center gap-2 mb-1.5 text-muted-foreground">
                        <span className="opacity-70">{format(new Date(log.timestamp), 'HH:mm:ss.SSS')}</span>
                        <span className={`font-bold px-1.5 py-0.5 rounded-[4px] text-[10px] tracking-wide ${
                            log.type === 'ERROR' ? 'bg-red-500/15 text-red-600 dark:text-red-400' :
                            log.type === 'REQUEST' ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400' :
                            'bg-gray-500/15 text-gray-600 dark:text-gray-400'
                        }`}>
                            {log.type}
                        </span>
                    </div>
                    <div className="break-all whitespace-pre-wrap leading-relaxed">
                        {log.message}
                    </div>
                    {log.details && (
                        <div className="mt-2 ml-2 pl-3 border-l-2 border-border/50 text-muted-foreground bg-muted/20 p-2 rounded-r">
                            {log.details.status && (
                                <div className="flex items-center gap-2">
                                    <span className="text-[10px] uppercase tracking-wider opacity-70">Status</span>
                                    <span className={`font-bold ${getStatusColor(log.details.status)}`}>
                                        {log.details.status}
                                    </span>
                                </div>
                            )}
                            {log.details.duration && (
                                <div className="flex items-center gap-2">
                                    <span className="text-[10px] uppercase tracking-wider opacity-70">Duration</span>
                                    <span>{log.details.duration}</span>
                                </div>
                            )}
                            {log.details.error && (
                                <div className="text-red-500 dark:text-red-400 mt-1 font-medium">
                                    {log.details.error}
                                </div>
                            )}
                            {/* Render other details */}
                            {Object.entries(log.details)
                                .filter(([k]) => !['status', 'duration', 'error'].includes(k))
                                .map(([k, v]) => (
                                    <div key={k} className="mt-1">
                                        <span className="text-[10px] uppercase tracking-wider opacity-70 mr-2">{k}:</span> 
                                        <span>{JSON.stringify(v)}</span>
                                    </div>
                                ))
                            }
                        </div>
                    )}
                </div>
            ))}
        </div>
        
        <div className="p-2 border-t bg-muted/20 flex justify-between items-center">
             <span className="text-[10px] text-muted-foreground uppercase tracking-wider">
                 {logs.length} Events
             </span>
             <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={clearLogs}>Clear History</Button>
        </div>
    </div>
  );
}
