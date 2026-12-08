import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import api from '@/lib/api';
import { Button } from '@/components/ui/button';
import { formatDistanceToNow, addSeconds } from 'date-fns';
import { Loader2, RefreshCw, Clock } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { DashboardStats } from '@/components/DashboardStats';
import { ChangesTable } from '@/components/ChangesTable';
import { isAxiosError } from 'axios';
import type { MonitoringConfig } from '@/types';

export default function Dashboard() {
  const [searchParams] = useSearchParams();
  const [polling, setPolling] = useState(false);
  const [config, setConfig] = useState<MonitoringConfig | null>(null);
  const [nextSync, setNextSync] = useState<Date | null>(null);
  
  const iterationPath = searchParams.get('iteration');

  useEffect(() => {
    loadConfig();
  }, []);

  // Update "next sync" countdown every minute
  useEffect(() => {
      if (!config?.lastPoll || !config?.pollingInterval) return;
      
      const interval = setInterval(() => {
          // Force re-render for time calculation
          setNextSync(new Date(nextSync?.getTime() || Date.now()));
      }, 60000);

      return () => clearInterval(interval);
  }, [config, nextSync]);

  const loadConfig = async () => {
      try {
          const res = await api.get<MonitoringConfig | null>('/config');
          if (res.data) {
              setConfig(res.data);
              if (res.data.lastPoll && res.data.pollingInterval) {
                  const last = new Date(res.data.lastPoll);
                  const next = addSeconds(last, res.data.pollingInterval);
                  setNextSync(next);
              }
          }
      } catch (e) {
          console.error("Failed to load config", e);
      }
  };

  const onPoll = async () => {
      setPolling(true);
      try {
          await api.post('/polling');
          await loadConfig();
          // Force reload to update stats and table
          window.location.reload(); 
      } catch (error) {
          const message = isAxiosError<{ error?: string }>(error) ? error.response?.data?.error : undefined;
          alert(message || 'Sync failed');
          setPolling(false);
      }
  };

  const renderSyncStatus = () => {
      if (!config) return null;
      if (!config.lastPoll) return <span className="text-muted-foreground text-sm">Never synced</span>;

      const lastSynced = new Date(config.lastPoll);
      const now = new Date();
      
      let nextSyncText = '';
      if (nextSync && nextSync > now) {
          nextSyncText = `• Next sync ${formatDistanceToNow(nextSync, { addSuffix: true })}`;
      } else if (config.pollingInterval) {
           nextSyncText = `• Next sync soon`;
      }

      return (
          <div className="flex items-center gap-2 text-sm text-muted-foreground bg-muted/30 px-3 py-1.5 rounded-md border">
              <Clock className="h-3.5 w-3.5" />
              <span>
                  Last synced {formatDistanceToNow(lastSynced, { addSuffix: true })} {nextSyncText}
              </span>
          </div>
      );
  };

  return (
    <div className="container mx-auto p-6">
        <div className="flex flex-col gap-4 mb-6">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div className="flex flex-col gap-1">
                    <h1 className="text-3xl font-bold">Dashboard</h1>
                    <div className="flex items-center gap-2">
                        {renderSyncStatus()}
                        {iterationPath && (
                            <Badge variant="outline" className="text-xs bg-primary/5 border-primary/20 text-primary">
                                {iterationPath}
                            </Badge>
                        )}
                    </div>
                </div>
                
                <div className="flex items-center gap-2">
                    <Button variant="outline" onClick={onPoll} disabled={polling}>
                        {polling ? <Loader2 className="animate-spin h-4 w-4 mr-2" /> : <RefreshCw className="h-4 w-4 mr-2" />}
                        {polling ? 'Syncing...' : 'Sync Now'}
                    </Button>
                    <Link to="/config">
                        <Button>Configuration</Button>
                    </Link>
                </div>
            </div>
        </div>

        <DashboardStats />
        
        <div className="grid gap-6">
            <ChangesTable />
        </div>
    </div>
  );
}
