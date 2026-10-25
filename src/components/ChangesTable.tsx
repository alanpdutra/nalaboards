import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Loader2, RefreshCw, Filter, ExternalLink, Eye, ChevronLeft, ChevronRight, AlertCircle, ArrowUpDown, ArrowUp, ArrowDown } from 'lucide-react';
import { MultiSelect, Option } from '@/components/ui/multi-select';
import { Badge } from '@/components/ui/badge';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import api from '@/lib/api';
import { WorkItemPreviewModal } from '@/components/WorkItemPreviewModal';
import { useSearchParams } from 'react-router-dom';

interface ChangesTableProps {
    showHeader?: boolean;
    title?: string;
}

export function ChangesTable({ showHeader = true, title = "Recent Changes" }: ChangesTableProps) {
    const [searchParams] = useSearchParams();
    const [changes, setChanges] = useState<any[]>([]);
    const [loading, setLoading] = useState(false);
    
    // Pagination
    const [page, setPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);
    const [totalItems, setTotalItems] = useState(0);
    const LIMIT = 20;

    // Sorting
    const [sortBy, setSortBy] = useState<string>('changedAt');
    const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

    // Filters
    const [showFilters, setShowFilters] = useState(false);
    const [selectedWorkItems, setSelectedWorkItems] = useState<string[]>([]);
    const [selectedChangedBy, setSelectedChangedBy] = useState<string[]>([]);
    const [selectedTypes, setSelectedTypes] = useState<string[]>([]);
    const [selectedFields, setSelectedFields] = useState<string[]>([]);
    
    // Filter Options
    const [filterOptions, setFilterOptions] = useState<{
        workItems: Option[],
        changedBy: Option[],
        types: Option[],
        fields: Option[]
    }>({ workItems: [], changedBy: [], types: [], fields: [] });

    // Preview Modal
    const [previewItem, setPreviewItem] = useState<{id: number, project: string} | null>(null);
    const [config, setConfig] = useState<any>(null);

    const teamId = searchParams.get('team');
    const iterationPath = searchParams.get('iteration');

    const [teams, setTeams] = useState<any[]>([]);

    useEffect(() => {
        loadConfig();
        loadOptions();
    }, []);

    useEffect(() => {
        loadData(page);
    }, [page, selectedWorkItems, selectedChangedBy, selectedTypes, selectedFields, teamId, iterationPath, sortBy, sortOrder]);

    const loadConfig = async () => {
        try {
            const res = await api.get('/config');
            if (res.data) {
                setConfig(res.data);
                
                // Fetch Teams for display
                if (res.data.organization && res.data.hasPatToken) {
                    const projects = JSON.parse(res.data.selectedProjects || '[]');
                    const selectedTeamIds = JSON.parse(res.data.selectedTeams || '[]');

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
        } catch (e) { console.error(e); }
    };

    const loadOptions = async () => {
        try {
            const res = await api.get('/data/options');
            if (res.data) setFilterOptions(res.data);
        } catch (e) { console.error(e); }
    };

    const loadData = async (currentPage: number) => {
        setLoading(true);
        try {
            const params: any = { 
                page: currentPage, 
                limit: LIMIT,
                workItemIds: selectedWorkItems.length > 0 ? selectedWorkItems.join(',') : undefined,
                changedBy: selectedChangedBy.length > 0 ? selectedChangedBy.join(',') : undefined,
                types: selectedTypes.length > 0 ? selectedTypes.join(',') : undefined,
                fields: selectedFields.length > 0 ? selectedFields.join(',') : undefined,
                iteration: iterationPath,
                team: teamId, // Backend needs to support this
                sortBy,
                sortOrder
            };
    
            const res = await api.get('/data/changes', { params });
    
            if (res.data.data) {
                setChanges(res.data.data);
                setTotalPages(res.data.pagination.pages);
                setTotalItems(res.data.pagination.total);
            } else {
                setChanges(res.data);
            }
        } catch (e) {
            console.error(e);
        } finally {
            setLoading(false);
        }
    };

    const handleSort = (field: string) => {
        if (sortBy === field) {
            setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
        } else {
            setSortBy(field);
            setSortOrder('asc'); // Default to asc for new field? Or desc? Usually asc.
        }
    };

    const SortIcon = ({ field }: { field: string }) => {
        if (sortBy !== field) return <ArrowUpDown className="h-3 w-3 ml-1 opacity-30" />;
        return sortOrder === 'asc' ? <ArrowUp className="h-3 w-3 ml-1" /> : <ArrowDown className="h-3 w-3 ml-1" />;
    };

    const formatFieldName = (field: string) => {
        return field.replace('System.', '').replace('Microsoft.VSTS.Scheduling.', '');
    };
  
    const parseValue = (val: string) => {
        try {
            if (val && (val.startsWith('{') || val.startsWith('['))) {
                const parsed = JSON.parse(val);
                if (parsed.displayName) return parsed.displayName;
                if (parsed.name) return parsed.name;
                return JSON.stringify(parsed); 
            }
        } catch (e) { }
        return val;
    };
  
    const formatDateTime = (dateStr: string) => {
        return format(new Date(dateStr), "dd/MM/yy HH:mm", { locale: ptBR });
    };

    const getTeamName = (id: string) => {
        const t = teams.find(t => t.id === id);
        return t ? t.name : id;
    };

    const formatIteration = (path: string) => {
        if (!path) return '-';
        const parts = path.split('\\');
        return parts[parts.length - 1];
    };

    return (
        <div className="w-full">
            {totalItems === 0 && !loading && iterationPath && (
                 <div className="flex flex-col items-center justify-center p-12 bg-muted/10 rounded-lg border border-dashed mb-6">
                     <AlertCircle className="h-10 w-10 text-muted-foreground opacity-50 mb-4" />
                     <h3 className="text-lg font-medium">No changes found for this sprint</h3>
                     <p className="text-muted-foreground text-sm text-center max-w-sm mt-2">
                         Try selecting a different sprint or check if the sync has completed recently.
                     </p>
                 </div>
            )}

            <Card>
                <CardHeader className="flex flex-col gap-4">
                    {showHeader && (
                        <div className="flex flex-row items-center justify-between">
                            <CardTitle className="flex items-center gap-2">
                                {title}
                                <Badge variant="secondary" className="ml-2">{totalItems}</Badge>
                            </CardTitle>
                            <Button 
                                variant="ghost" 
                                size="sm" 
                                className={showFilters ? "bg-muted" : ""}
                                onClick={() => setShowFilters(!showFilters)}
                            >
                                <Filter className="h-4 w-4 mr-2" />
                                Filters
                            </Button>
                        </div>
                    )}
                    
                    {showFilters && (
                        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 p-4 bg-muted/30 rounded-lg border animate-in slide-in-from-top-2">
                            <div className="space-y-2">
                                <label className="text-xs font-medium">Work Item Type</label>
                                <MultiSelect 
                                    options={filterOptions.types} 
                                    selected={selectedTypes} 
                                    onChange={setSelectedTypes} 
                                    placeholder="All Types" 
                                />
                            </div>
                            <div className="space-y-2">
                                <label className="text-xs font-medium">Changed By</label>
                                <MultiSelect 
                                    options={filterOptions.changedBy} 
                                    selected={selectedChangedBy} 
                                    onChange={setSelectedChangedBy} 
                                    placeholder="All Users" 
                                />
                            </div>
                            <div className="space-y-2">
                                <label className="text-xs font-medium">Field</label>
                                <MultiSelect 
                                    options={filterOptions.fields} 
                                    selected={selectedFields} 
                                    onChange={setSelectedFields} 
                                    placeholder="All Fields" 
                                />
                            </div>
                             <div className="flex items-end">
                                <Button 
                                    variant="ghost" 
                                    size="sm" 
                                    className="w-full text-muted-foreground hover:text-destructive"
                                    onClick={() => {
                                        setSelectedTypes([]);
                                        setSelectedChangedBy([]);
                                        setSelectedFields([]);
                                        setSelectedWorkItems([]);
                                    }}
                                >
                                    Clear Filters
                                </Button>
                            </div>
                        </div>
                    )}
                </CardHeader>
                <CardContent>
                    <div className="relative overflow-x-auto rounded-md border">
                        <table className="w-full text-sm text-left">
                            <thead className="text-xs uppercase bg-muted/50">
                                <tr>
                                    <th className="px-6 py-3 font-medium cursor-pointer hover:bg-muted" onClick={() => handleSort('changedAt')}>
                                        <div className="flex items-center">Time <SortIcon field="changedAt" /></div>
                                    </th>
                                    <th className="px-6 py-3 font-medium cursor-pointer hover:bg-muted" onClick={() => handleSort('adoId')}>
                                        <div className="flex items-center">Work Item <SortIcon field="adoId" /></div>
                                    </th>
                                    <th className="px-6 py-3 font-medium cursor-pointer hover:bg-muted" onClick={() => handleSort('team')}>
                                        <div className="flex items-center">Team <SortIcon field="team" /></div>
                                    </th>
                                    <th className="px-6 py-3 font-medium cursor-pointer hover:bg-muted" onClick={() => handleSort('iteration')}>
                                        <div className="flex items-center">Sprint <SortIcon field="iteration" /></div>
                                    </th>
                                    <th className="px-6 py-3 font-medium cursor-pointer hover:bg-muted" onClick={() => handleSort('fieldName')}>
                                        <div className="flex items-center">Field <SortIcon field="fieldName" /></div>
                                    </th>
                                    <th className="px-6 py-3 font-medium cursor-pointer hover:bg-muted" onClick={() => handleSort('oldValue')}>
                                        <div className="flex items-center">Old Value <SortIcon field="oldValue" /></div>
                                    </th>
                                    <th className="px-6 py-3 font-medium cursor-pointer hover:bg-muted" onClick={() => handleSort('newValue')}>
                                        <div className="flex items-center">New Value <SortIcon field="newValue" /></div>
                                    </th>
                                    <th className="px-6 py-3 font-medium cursor-pointer hover:bg-muted" onClick={() => handleSort('changedBy')}>
                                        <div className="flex items-center">Changed By <SortIcon field="changedBy" /></div>
                                    </th>
                                    <th className="px-6 py-3 font-medium text-right">Action</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y">
                                {loading ? (
                                    <tr>
                                        <td colSpan={9} className="px-6 py-16 text-center text-muted-foreground">
                                            <div className="flex flex-col items-center gap-2">
                                                <Loader2 className="h-8 w-8 animate-spin text-primary" />
                                                <p>Loading changes...</p>
                                            </div>
                                        </td>
                                    </tr>
                                ) : changes.length > 0 ? (
                                    changes.map(change => (
                                        <tr key={change.id} className="hover:bg-muted/50 transition-colors">
                                            <td className="px-6 py-4 whitespace-nowrap text-muted-foreground">
                                                {formatDateTime(change.changedAt)}
                                            </td>
                                            <td className="px-6 py-4">
                                                {change.workItem ? (
                                                    <div className="flex flex-col">
                                                        <span className="font-medium flex items-center gap-1">
                                                            <span className="text-xs px-1.5 py-0.5 rounded-full bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-100 whitespace-nowrap">
                                                                {change.workItem.workItemType}
                                                            </span>
                                                            #{change.workItem.adoId}
                                                        </span>
                                                        <span className="text-xs text-muted-foreground truncate max-w-[200px]" title={change.workItem.title}>
                                                            {change.workItem.title}
                                                        </span>
                                                    </div>
                                                ) : change.workItemId}
                                            </td>
                                            <td className="px-6 py-4 whitespace-nowrap text-xs text-muted-foreground">
                                                {change.workItem?.team ? getTeamName(change.workItem.team) : '-'}
                                            </td>
                                            <td className="px-6 py-4 whitespace-nowrap text-xs text-muted-foreground" title={change.workItem?.iteration}>
                                                {change.workItem?.iteration ? formatIteration(change.workItem.iteration) : '-'}
                                            </td>
                                            <td className="px-6 py-4 font-mono text-xs">
                                                {formatFieldName(change.fieldName)}
                                            </td>
                                            <td className="px-6 py-4 text-destructive line-through break-all max-w-[150px] opacity-70 text-xs">
                                                {parseValue(change.oldValue)}
                                            </td>
                                            <td className="px-6 py-4 text-green-600 font-medium break-all max-w-[150px] text-xs">
                                                {parseValue(change.newValue)}
                                            </td>
                                            <td className="px-6 py-4">
                                                <div className="flex items-center gap-2">
                                                    <div className="w-6 h-6 rounded-full bg-slate-200 dark:bg-slate-700 flex items-center justify-center text-[10px] font-bold">
                                                        {change.changedBy?.charAt(0).toUpperCase()}
                                                    </div>
                                                    <span className="truncate max-w-[100px]" title={change.changedBy}>{change.changedBy}</span>
                                                </div>
                                            </td>
                                            <td className="px-6 py-4 text-right">
                                                {config?.organization && change.workItem && (
                                                    <div className="flex items-center justify-end gap-1">
                                                        <Button 
                                                            variant="ghost" 
                                                            size="icon" 
                                                            className="h-8 w-8 text-muted-foreground hover:text-primary"
                                                            onClick={() => setPreviewItem({ id: change.workItem.adoId, project: change.workItem.project })}
                                                            title="Quick Preview"
                                                        >
                                                            <Eye className="h-4 w-4" />
                                                        </Button>
                                                        <a 
                                                            href={`https://dev.azure.com/${config.organization}/${change.workItem.project}/_workitems/edit/${change.workItem.adoId}`} 
                                                            target="_blank" 
                                                            rel="noopener noreferrer"
                                                            className="inline-flex items-center justify-center w-8 h-8 rounded-md hover:bg-muted transition-colors text-muted-foreground hover:text-primary"
                                                            title="Open in Azure Boards"
                                                        >
                                                            <ExternalLink className="h-4 w-4" />
                                                        </a>
                                                    </div>
                                                )}
                                            </td>
                                        </tr>
                                    ))
                                ) : (
                                    <tr>
                                        <td colSpan={9} className="px-6 py-16 text-center text-muted-foreground">
                                            <div className="flex flex-col items-center gap-2">
                                                <RefreshCw className="h-8 w-8 opacity-20" />
                                                <p>No changes found.</p>
                                                {showFilters && <p className="text-xs">Try adjusting your filters.</p>}
                                            </div>
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>

                    {/* Pagination Controls */}
                    {totalPages > 1 && (
                        <div className="flex items-center justify-between mt-4">
                            <div className="text-sm text-muted-foreground">
                                Page {page} of {totalPages}
                            </div>
                            <div className="flex gap-2">
                                <Button 
                                    variant="outline" 
                                    size="sm" 
                                    onClick={() => setPage(p => Math.max(1, p - 1))}
                                    disabled={page === 1}
                                >
                                    <ChevronLeft className="h-4 w-4" />
                                    Previous
                                </Button>
                                <Button 
                                    variant="outline" 
                                    size="sm" 
                                    onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                                    disabled={page === totalPages}
                                >
                                    Next
                                    <ChevronRight className="h-4 w-4" />
                                </Button>
                            </div>
                        </div>
                    )}
                </CardContent>
            </Card>

            {config && previewItem && (
                <WorkItemPreviewModal 
                    isOpen={!!previewItem}
                    onClose={() => setPreviewItem(null)}
                    workItemId={previewItem.id}
                    organization={config.organization}
                    project={previewItem.project}
                />
            )}
        </div>
    );
}
