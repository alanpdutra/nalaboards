import { useState, useEffect } from 'react';
import { NavLink, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { 
    LayoutDashboard, 
    Settings, 
    Home, 
    ChevronRight, 
    Users, 
    Calendar, 
    Filter,
    LogOut,
    RefreshCw,
    Loader2
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import api from '@/lib/api';

export function Sidebar() {
    const location = useLocation();
    const navigate = useNavigate();
    const [searchParams, setSearchParams] = useSearchParams();
    
    const [teams, setTeams] = useState<any[]>([]);
    const [iterations, setIterations] = useState<any[]>([]);
    const [loading, setLoading] = useState(false);
    const [syncing, setSyncing] = useState(false);

    // Load available filters from config
    useEffect(() => {
        loadConfigFilters();
    }, []);

    const loadConfigFilters = async () => {
        try {
            const res = await api.get('/config');
            if (res.data) {
                // ... existing logic ...
                if (res.data.organization && res.data.hasPatToken) {
                    const projects = JSON.parse(res.data.selectedProjects || '[]');
                    const selectedTeamIds = JSON.parse(res.data.selectedTeams || '[]');
                    const selectedIterationPaths = JSON.parse(res.data.selectedIterations || '[]');

                    if (projects.length > 0) {
                        const allTeams = [];
                        for (const proj of projects) {
                             const pRes = await api.get('/ado/projects', { params: { organization: res.data.organization } });
                             const pObj = pRes.data.projects.find((p: any) => p.name === proj);
                             
                             if (pObj) {
                                 const tRes = await api.get('/ado/teams', { params: { organization: res.data.organization, projectId: pObj.id } });
                                 const relevantTeams = tRes.data.teams.filter((t: any) => selectedTeamIds.includes(t.id));
                                 allTeams.push(...relevantTeams.map((t: any) => ({...t, projectName: proj})));
                             }
                        }
                        setTeams(allTeams);
                    }
                }
            }
        } catch (e) {
            console.error("Failed to load sidebar filters", e);
        }
    };

    // Load iterations when team changes in filter
    useEffect(() => {
        const currentTeamId = searchParams.get('team');
        if (currentTeamId) {
            loadIterationsForTeam(currentTeamId);
        } else {
            setIterations([]);
        }
        // teams: on a page load with ?team= in the URL, teams arrive after the first run
    }, [searchParams, teams]);

    const loadIterationsForTeam = async (teamId: string) => {
        const team = teams.find(t => t.id === teamId);
        if (!team) return;

        try {
            const res = await api.get('/config');
            if (res.data) {
                 const iRes = await api.get('/ado/iterations', { 
                    params: { 
                        organization: res.data.organization, 
                        project: team.projectName, 
                        team: team.id 
                    } 
                });
                const configuredIterations = JSON.parse(res.data.selectedIterations || '[]');
                const relevant = iRes.data.iterations.filter((i: any) => configuredIterations.includes(i.path));
                setIterations(relevant);
            }
        } catch (e) {
            console.error(e);
        }
    };

    const updateFilter = (key: string, value: string) => {
        const newParams = new URLSearchParams(searchParams);
        if (value && value !== 'all') {
            newParams.set(key, value);
        } else {
            newParams.delete(key);
        }
        
        if (key === 'team') {
            newParams.delete('iteration');
        }

        setSearchParams(newParams);
        
        if (location.pathname !== '/dashboard' && location.pathname !== '/changes') {
            navigate(`/dashboard?${newParams.toString()}`);
        }
    };

    const onSync = async () => {
        setSyncing(true);
        try {
            await api.post('/polling');
            // Refresh current page data
            window.location.reload();
        } catch (e) {
            alert('Sync failed');
        } finally {
            setSyncing(false);
        }
    };

    const currentTeam = searchParams.get('team');
    const currentIteration = searchParams.get('iteration');

    return (
        <div className="flex flex-col h-full border-r bg-muted/10 w-64 transition-all">
            <div className="p-6 flex items-center gap-2 font-bold text-xl text-primary">
                <LayoutDashboard className="h-6 w-6" />
                <span>NalaBoards</span>
            </div>

            <ScrollArea className="flex-1 px-4">
                <div className="space-y-6">
                    <div className="space-y-2">
                        <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">
                            Menu
                        </h4>
                        <nav className="flex flex-col gap-1">
                            <NavLink 
                                to="/" 
                                className={({ isActive }) => cn(
                                    "flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium transition-colors",
                                    isActive ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground"
                                )}
                            >
                                <Home className="h-4 w-4" />
                                Home
                            </NavLink>
                            <NavLink 
                                to="/dashboard" 
                                className={({ isActive }) => cn(
                                    "flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium transition-colors",
                                    isActive ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground"
                                )}
                            >
                                <LayoutDashboard className="h-4 w-4" />
                                Dashboard
                            </NavLink>
                            <NavLink 
                                to="/changes" 
                                className={({ isActive }) => cn(
                                    "flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium transition-colors",
                                    isActive ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground"
                                )}
                            >
                                <Filter className="h-4 w-4" />
                                Changes
                            </NavLink>
                            <NavLink 
                                to="/config"  
                                className={({ isActive }) => cn(
                                    "flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium transition-colors",
                                    isActive ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground"
                                )}
                            >
                                <Settings className="h-4 w-4" />
                                Configuration
                            </NavLink>
                        </nav>
                    </div>

                    <Separator />

                    <div className="space-y-4">
                        <div className="flex items-center justify-between">
                            <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-2">
                                <Filter className="h-3 w-3" />
                                Context Filters
                            </h4>
                            <Button 
                                variant="ghost" 
                                size="icon" 
                                className="h-6 w-6" 
                                onClick={onSync}
                                disabled={syncing}
                                title="Sync Now"
                            >
                                {syncing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                            </Button>
                        </div>
                        
                        {/* Team Selector */}
                        <div className="space-y-1.5">
                            <label className="text-xs font-medium flex items-center gap-1.5 text-muted-foreground">
                                <Users className="h-3.5 w-3.5" />
                                Team
                            </label>
                            <Select 
                                value={currentTeam || 'all'} 
                                onValueChange={(v) => updateFilter('team', v)}
                                disabled={teams.length === 0}
                            >
                                <SelectTrigger className="w-full h-8 text-xs">
                                    <SelectValue placeholder={teams.length === 0 ? "Loading..." : "Select Team"} />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="all">All Teams</SelectItem>
                                    {teams.map(t => (
                                        <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>

                        {/* Iteration Selector */}
                        <div className="space-y-1.5">
                            <label className="text-xs font-medium flex items-center gap-1.5 text-muted-foreground">
                                <Calendar className="h-3.5 w-3.5" />
                                Sprint / Iteration
                            </label>
                            <Select 
                                value={currentIteration || 'all'} 
                                onValueChange={(v) => updateFilter('iteration', v)}
                                disabled={!currentTeam || iterations.length === 0}
                            >
                                <SelectTrigger className="w-full h-8 text-xs">
                                    <SelectValue placeholder={!currentTeam ? "Select Team First" : "Select Sprint"} />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="all">All Sprints</SelectItem>
                                    {iterations.map(i => (
                                        <SelectItem key={i.id} value={i.path}>{i.name}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        
                        {syncing && (
                            <div className="text-xs text-center text-muted-foreground animate-pulse">
                                Syncing data...
                            </div>
                        )}
                    </div>
                </div>
            </ScrollArea>

            <div className="p-4 border-t">
                <div className="text-xs text-muted-foreground text-center">
                    v0.1.0 • Connected
                </div>
            </div>
        </div>
    );
}
