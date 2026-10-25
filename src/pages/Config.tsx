import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';
import api from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Loader2, ArrowLeft, Edit2, Save, Trash2, AlertTriangle } from 'lucide-react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

export default function Config() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [validating, setValidating] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [projects, setProjects] = useState<any[]>([]);
  const [teams, setTeams] = useState<any[]>([]);
  const [iterations, setIterations] = useState<any[]>([]);
  const [isEditing, setIsEditing] = useState(true);
  const [hasConfig, setHasConfig] = useState(false);
  // The API never returns the PAT; this only tells us one is saved server-side
  const [hasStoredPat, setHasStoredPat] = useState(false);
  
  const { register, handleSubmit, watch, setValue, getValues } = useForm({
    defaultValues: {
      organization: '',
      patToken: '',
      selectedProjects: [] as string[],
      selectedTeams: [] as string[], 
      selectedIterations: [] as string[],
      monitoredFields: 'System.State,System.AssignedTo,Microsoft.VSTS.Scheduling.RemainingWork,Microsoft.VSTS.Scheduling.Effort',
      workItemTypes: 'User Story,Bug,Task',
      pollingInterval: 300
    }
  });

  const org = watch('organization');
  const pat = watch('patToken');
  const selectedProjects = watch('selectedProjects');
  const selectedTeams = watch('selectedTeams');
  const canQueryAdo = !!org && (!!pat || hasStoredPat);

  useEffect(() => {
    // Load config
    api.get('/config').then(res => {
      if (res.data && res.data.organization) {
        setHasConfig(true);
        setIsEditing(false);
        const d = res.data;
        if (d.organization) setValue('organization', d.organization);
        setHasStoredPat(!!d.hasPatToken);
        
        try {
            if (d.selectedProjects) {
                const parsed = JSON.parse(d.selectedProjects);
                setValue('selectedProjects', Array.isArray(parsed) ? parsed : []);
            }
        } catch (e) { console.error(e); }

        try {
            if (d.selectedTeams) {
                const parsed = JSON.parse(d.selectedTeams);
                setValue('selectedTeams', Array.isArray(parsed) ? parsed : []);
            }
        } catch (e) { console.error(e); }

        try {
            if (d.selectedIterations) {
                const parsed = JSON.parse(d.selectedIterations);
                setValue('selectedIterations', Array.isArray(parsed) ? parsed : []);
            }
        } catch (e) { console.error(e); }

        try {
            if (d.monitoredFields) {
                const parsed = JSON.parse(d.monitoredFields);
                setValue('monitoredFields', Array.isArray(parsed) ? parsed.join(',') : d.monitoredFields);
            }
        } catch (e) { setValue('monitoredFields', d.monitoredFields); }

        try {
            if (d.workItemTypes) {
                const parsed = JSON.parse(d.workItemTypes);
                setValue('workItemTypes', Array.isArray(parsed) ? parsed.join(',') : d.workItemTypes);
            }
        } catch (e) { setValue('workItemTypes', d.workItemTypes); }

        if (d.pollingInterval) setValue('pollingInterval', d.pollingInterval);
        
        // Initial fetch of projects
        if (d.organization && d.hasPatToken) {
             fetchProjects(d.organization);
        }
      }
    });
  }, [setValue]);

  // Fetch Teams when Projects change
  useEffect(() => {
      if (selectedProjects.length > 0 && projects.length > 0 && canQueryAdo) {
          const fetchTeams = async () => {
              const allTeams: any[] = [];
              for (const projName of selectedProjects) {
                  const proj = projects.find(p => p.name === projName);
                  if (proj) {
                      try {
                          const res = await api.get('/ado/teams', { params: { organization: org, patToken: pat || undefined, projectId: proj.id } });
                          // Add project context to team
                          const projTeams = res.data.teams.map((t: any) => ({ ...t, projectName: projName }));
                          allTeams.push(...projTeams);
                      } catch (e) { console.error(`Error fetching teams for ${projName}`, e); }
                  }
              }
              setTeams(allTeams);
          };
          fetchTeams();
      } else {
          setTeams([]);
      }
  }, [selectedProjects, projects, org, pat, canQueryAdo]);

  // Fetch Iterations when Teams change
  useEffect(() => {
      if (selectedTeams.length > 0 && teams.length > 0 && canQueryAdo) {
          const fetchIterations = async () => {
              const allIterations: any[] = [];
              for (const teamId of selectedTeams) {
                  const team = teams.find(t => t.id === teamId);
                  if (team) {
                      try {
                          const res = await api.get('/ado/iterations', { 
                              params: { organization: org, patToken: pat || undefined, project: team.projectName, team: team.id } 
                          });
                          allIterations.push(...res.data.iterations);
                      } catch (e) { console.error(`Error fetching iterations for team ${teamId}`, e); }
                  }
              }
              setIterations(allIterations);
          };
          fetchIterations();
      } else {
          setIterations([]);
      }
  }, [selectedTeams, teams, org, pat, canQueryAdo]);

  const onValidate = async () => {
    setValidating(true);
    try {
      const res = await api.post('/auth/validate', { organization: org, patToken: pat || undefined });
      if (res.data.valid) {
        fetchProjects(org, pat || undefined);
      } else {
        alert('Invalid Credentials');
      }
    } catch (e) {
      alert('Error validating credentials');
    } finally {
      setValidating(false);
    }
  };

  const fetchProjects = async (organization: string, patToken?: string) => {
    try {
        const res = await api.get('/ado/projects', { params: { organization, patToken } });
        setProjects(res.data.projects);
    } catch (e) {
        console.error(e);
    }
  };
  
  const onClearData = async () => {
      setClearing(true);
      try {
          await api.post('/data/clear');
          alert('Database cleared successfully');
      } catch (e) {
          alert('Failed to clear database');
      } finally {
          setClearing(false);
      }
  };

  const onSubmit = async (data: any) => {
      setLoading(true);
      
      const finalData = {
          ...data,
          monitoredFields: data.monitoredFields.split(',').map((s: string) => s.trim()),
          workItemTypes: data.workItemTypes.split(',').map((s: string) => s.trim()),
          selectedProjects: Array.isArray(data.selectedProjects) ? data.selectedProjects : [data.selectedProjects].filter(Boolean),
          selectedTeams: Array.isArray(data.selectedTeams) ? data.selectedTeams : [data.selectedTeams].filter(Boolean),
          selectedIterations: Array.isArray(data.selectedIterations) ? data.selectedIterations : [data.selectedIterations].filter(Boolean)
      };
      
      try {
          await api.post('/config', finalData);
          setHasConfig(true);
          setIsEditing(false);
      } catch (e) {
          alert('Error saving configuration');
      } finally {
          setLoading(false);
      }
  };

  const formValues = getValues();

  return (
    <div className="container mx-auto p-6 max-w-4xl">
      <div className="mb-6 flex items-center justify-end">
          <AlertDialog>
              <AlertDialogTrigger asChild>
                  <Button variant="destructive" size="sm">
                      <Trash2 className="h-4 w-4 mr-2" />
                      Clear Database
                  </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                  <AlertDialogHeader>
                      <AlertDialogTitle className="flex items-center gap-2">
                          <AlertTriangle className="h-5 w-5 text-red-500" />
                          Clear all data?
                      </AlertDialogTitle>
                      <AlertDialogDescription>
                          This will delete all work items and change history from the local database. 
                          The configuration will be kept, but the next sync will re-fetch everything from scratch.
                      </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                      <AlertDialogCancel>Cancel</AlertDialogCancel>
                      <AlertDialogAction onClick={onClearData} className="bg-red-500 hover:bg-red-600">
                          {clearing ? <Loader2 className="animate-spin h-4 w-4 mr-2" /> : null}
                          {clearing ? 'Clearing...' : 'Yes, clear everything'}
                      </AlertDialogAction>
                  </AlertDialogFooter>
              </AlertDialogContent>
          </AlertDialog>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle>Azure DevOps Configuration</CardTitle>
          {!isEditing && hasConfig && (
              <Button variant="outline" size="sm" onClick={() => setIsEditing(true)}>
                  <Edit2 className="h-4 w-4 mr-2" />
                  Edit Configuration
              </Button>
          )}
        </CardHeader>
        <CardContent className="pt-6">
           {!isEditing && hasConfig ? (
               <div className="flex flex-col gap-4 p-4 bg-muted/50 rounded-lg border">
                   <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-sm">
                       <div className="flex flex-col gap-1">
                           <span className="text-muted-foreground font-medium">Organization</span>
                           <span className="font-semibold">{formValues.organization}</span>
                       </div>
                       <div className="flex flex-col gap-1">
                           <span className="text-muted-foreground font-medium">Polling</span>
                           <span className="font-semibold">{formValues.pollingInterval}s</span>
                       </div>
                   </div>
                   
                   <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-sm">
                       <div className="flex flex-col gap-1">
                           <span className="text-muted-foreground font-medium">Projects</span>
                           <span className="font-semibold truncate" title={String(formValues.selectedProjects)}>
                               {Array.isArray(formValues.selectedProjects) ? formValues.selectedProjects.join(', ') : formValues.selectedProjects}
                           </span>
                       </div>
                        <div className="flex flex-col gap-1">
                           <span className="text-muted-foreground font-medium">Teams</span>
                           <span className="font-semibold truncate" title={String(formValues.selectedTeams)}>
                               {Array.isArray(formValues.selectedTeams) ? formValues.selectedTeams.length : 0} selected
                           </span>
                       </div>
                       <div className="flex flex-col gap-1">
                           <span className="text-muted-foreground font-medium">Iterations</span>
                           <span className="font-semibold truncate" title={String(formValues.selectedIterations)}>
                               {Array.isArray(formValues.selectedIterations) ? formValues.selectedIterations.length : 0} selected
                           </span>
                       </div>
                   </div>

                   <div className="text-xs text-muted-foreground pt-2 border-t mt-2">
                       Last updated: Just now
                   </div>
               </div>
           ) : (
               <form onSubmit={handleSubmit(onSubmit)} className="space-y-6 animate-in fade-in slide-in-from-top-4 duration-300">
                   <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                       <div className="space-y-2">
                           <Label>Organization</Label>
                           <Input {...register('organization')} placeholder="e.g. my-org" />
                       </div>
                       <div className="space-y-2">
                           <Label>PAT Token</Label>
                           <div className="flex gap-2">
                               <Input {...register('patToken')} type="password" placeholder={hasStoredPat ? "Saved — leave blank to keep current PAT" : "Personal Access Token"} className="flex-1" />
                               <Button type="button" onClick={onValidate} disabled={validating || !canQueryAdo} variant="secondary">
                                   {validating ? <Loader2 className="animate-spin h-4 w-4" /> : 'Validate'}
                               </Button>
                           </div>
                       </div>
                   </div>
                   
                   {/* Projects */}
                   {projects.length > 0 && (
                       <div className="space-y-2">
                           <Label>Select Projects (Cmd/Ctrl + Click for multiple)</Label>
                           <select 
                               multiple 
                               {...register('selectedProjects')} 
                               className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 h-32"
                            >
                               {projects.map(p => (
                                   <option key={p.id} value={p.name}>{p.name}</option>
                               ))}
                           </select>
                       </div>
                   )}

                   {/* Teams */}
                   {teams.length > 0 && (
                       <div className="space-y-2 animate-in fade-in slide-in-from-top-2">
                           <Label>Select Teams</Label>
                           <select 
                               multiple 
                               {...register('selectedTeams')} 
                               className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 h-32"
                            >
                               {teams.map(t => (
                                   <option key={t.id} value={t.id}>{t.name} ({t.projectName})</option>
                               ))}
                           </select>
                       </div>
                   )}

                   {/* Iterations */}
                   {iterations.length > 0 && (
                       <div className="space-y-2 animate-in fade-in slide-in-from-top-2">
                           <Label>Select Sprints/Iterations</Label>
                           <select 
                               multiple 
                               {...register('selectedIterations')} 
                               className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 h-32"
                            >
                               {iterations.map(i => (
                                   <option key={i.id} value={i.path}>{i.name} ({i.path})</option>
                               ))}
                           </select>
                           <p className="text-xs text-muted-foreground">Select the sprints you want to monitor.</p>
                       </div>
                   )}
                   
                   <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                       <div className="space-y-2">
                           <Label>Monitored Fields (comma separated)</Label>
                           <Input {...register('monitoredFields')} placeholder="System.State, System.AssignedTo..." />
                       </div>
                       
                       <div className="space-y-2">
                           <Label>Work Item Types (comma separated)</Label>
                           <Input {...register('workItemTypes')} placeholder="User Story, Bug, Task..." />
                       </div>
                   </div>
                   
                   <div className="space-y-2">
                       <Label>Polling Interval (seconds)</Label>
                       <Input {...register('pollingInterval')} type="number" className="max-w-[200px]" />
                   </div>

                   <div className="flex justify-end gap-4 pt-4">
                       {hasConfig && (
                           <Button type="button" variant="ghost" onClick={() => setIsEditing(false)}>
                               Cancel
                           </Button>
                       )}
                       <Button type="submit" disabled={loading}>
                           {loading ? <Loader2 className="animate-spin h-4 w-4 mr-2" /> : <Save className="h-4 w-4 mr-2" />}
                           {loading ? 'Saving...' : 'Save Configuration'}
                       </Button>
                   </div>
               </form>
           )}
        </CardContent>
      </Card>
    </div>
  );
}
