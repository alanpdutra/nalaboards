import { useCallback, useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Loader2, ExternalLink, Maximize2, Minimize2, AlertCircle } from 'lucide-react';
import api from '@/lib/api';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import type { AdoFieldValue, AdoIdentity, AdoWorkItem, AdoWorkItemUpdate } from '@/types';

const display = (value: AdoFieldValue): string =>
    value !== null && typeof value === 'object' ? value.displayName ?? JSON.stringify(value) : String(value ?? '');

interface WorkItemPreviewModalProps {
    isOpen: boolean;
    onClose: () => void;
    workItemId: number; // ADO ID
    organization: string;
    project: string;
}

export function WorkItemPreviewModal({ isOpen, onClose, workItemId, organization, project }: WorkItemPreviewModalProps) {
    const [loading, setLoading] = useState(false);
    const [item, setItem] = useState<AdoWorkItem | null>(null);
    const [historyItems, setHistoryItems] = useState<AdoWorkItemUpdate[]>([]);
    const [loadingHistory, setLoadingHistory] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [isMaximized, setIsMaximized] = useState(false);
    const [activeTab, setActiveTab] = useState("details");

    const fetchDetails = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const { data } = await api.get<AdoWorkItem>(`/ado/work-items/${workItemId}`, { params: { organization } });
            setItem(data);
        } catch (err) {
            console.error('Failed to load work item', err);
            setError("Failed to load work item details. Access might be restricted.");
        } finally {
            setLoading(false);
        }
    }, [workItemId, organization]);

    const fetchHistory = useCallback(async () => {
        setLoadingHistory(true);
        try {
            const { data } = await api.get<AdoWorkItemUpdate[]>(`/ado/work-items/${workItemId}/updates`, {
                params: { organization },
            });
            setHistoryItems(data);
        } catch (err) {
            console.error('Failed to load work item history', err);
        } finally {
            setLoadingHistory(false);
        }
    }, [workItemId, organization]);

    useEffect(() => {
        setHistoryItems([]);
        if (isOpen && workItemId) {
            fetchDetails();
        } else {
            setItem(null);
            setError(null);
        }
    }, [isOpen, workItemId, fetchDetails]);

    const historyLoaded = historyItems.length > 0;
    useEffect(() => {
        if (activeTab === 'history' && item && !historyLoaded) fetchHistory();
    }, [activeTab, item, historyLoaded, fetchHistory]);

    /** Field as display text ("" when empty). Identities show their display name. */
    const text = (name: string): string => {
        const value = item?.fields[name];
        if (value === null || value === undefined) return '';
        return typeof value === 'object' ? value.displayName ?? '' : String(value);
    };

    const person = (name: string): AdoIdentity | undefined => {
        const value = item?.fields[name];
        return value && typeof value === 'object' ? value : undefined;
    };


    const formatDateTime = (dateStr: string | undefined) => {
        if (!dateStr) return "-";
        return format(new Date(dateStr), "dd/MM/yy HH:mm", { locale: ptBR });
    };

    const getInitials = (name: string | undefined) => {
        return name?.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase() || '??';
    };

    const renderField = (label: string, displayValue: string) => {
        if (!displayValue) return null;
        return (
            <div className="flex flex-col gap-1 mb-4">
                <span className="text-xs font-medium text-muted-foreground uppercase">{label}</span>
                <span className="text-sm font-medium">{displayValue}</span>
            </div>
        );
    };

    const externalUrl = `https://dev.azure.com/${organization}/${project}/_workitems/edit/${workItemId}`;

    return (
        <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className={`${isMaximized ? 'w-[95vw] h-[95vh] max-w-none' : 'max-w-3xl h-[80vh]'} flex flex-col p-0 gap-0 transition-all duration-300`}>
                <DialogHeader className="p-4 border-b flex flex-row items-center justify-between space-y-0">
                    <div className="flex flex-col gap-1 pr-8">
                        <DialogTitle className="flex items-center gap-2 text-lg">
                            {text('System.WorkItemType') && (
                                <Badge variant="outline">{text('System.WorkItemType')}</Badge>
                            )}
                            <span className="truncate">
                                {item ? `${text('System.Title')}` : `Loading Item #${workItemId}...`}
                            </span>
                        </DialogTitle>
                        <DialogDescription>
                            #{workItemId} • {project}
                        </DialogDescription>
                    </div>
                    <div className="flex items-center gap-2">
                        <Button variant="ghost" size="icon" onClick={() => setIsMaximized(!isMaximized)}>
                            {isMaximized ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
                        </Button>
                        <Button variant="ghost" size="icon" asChild title="Open in New Tab">
                            <a href={externalUrl} target="_blank" rel="noopener noreferrer">
                                <ExternalLink className="h-4 w-4" />
                            </a>
                        </Button>
                    </div>
                </DialogHeader>

                <div className="flex-1 overflow-hidden flex flex-col">
                    {loading ? (
                        <div className="flex flex-col items-center justify-center h-full gap-4">
                            <Loader2 className="h-8 w-8 animate-spin text-primary" />
                            <p className="text-muted-foreground">Loading details from Azure DevOps...</p>
                        </div>
                    ) : error ? (
                        <div className="flex flex-col items-center justify-center h-full gap-4 p-8 text-center">
                            <AlertCircle className="h-12 w-12 text-destructive opacity-20" />
                            <p className="text-lg font-medium text-destructive">{error}</p>
                            <Button onClick={fetchDetails} variant="outline">Try Again</Button>
                        </div>
                    ) : item ? (
                        <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col overflow-hidden">
                            <div className="px-4 border-b bg-muted/30">
                                <TabsList className="bg-transparent">
                                    <TabsTrigger value="details" className="data-[state=active]:bg-background data-[state=active]:shadow-sm">Details</TabsTrigger>
                                    <TabsTrigger value="history" className="data-[state=active]:bg-background data-[state=active]:shadow-sm">History</TabsTrigger>
                                    <TabsTrigger value="iframe" className="data-[state=active]:bg-background data-[state=active]:shadow-sm">Embedded View</TabsTrigger>
                                </TabsList>
                            </div>

                            <TabsContent value="details" className="flex-1 overflow-hidden m-0">
                                <ScrollArea className="h-full">
                                    <div className="p-6 grid grid-cols-1 md:grid-cols-3 gap-8">
                                        {/* Main Content */}
                                        <div className="md:col-span-2 space-y-6">
                                            <div className="space-y-2">
                                                <h3 className="text-sm font-semibold text-muted-foreground">Description</h3>
                                                <div 
                                                    className="prose dark:prose-invert max-w-none text-sm border rounded-md p-4 bg-background min-h-[100px]"
                                                    dangerouslySetInnerHTML={{ __html: text('System.Description') || '<span class="text-muted-foreground italic">No description provided.</span>' }}
                                                />
                                            </div>
                                            
                                            {text('Microsoft.VSTS.Common.AcceptanceCriteria') && (
                                                <div className="space-y-2">
                                                    <h3 className="text-sm font-semibold text-muted-foreground">Acceptance Criteria</h3>
                                                    <div 
                                                        className="prose dark:prose-invert max-w-none text-sm border rounded-md p-4 bg-background"
                                                        dangerouslySetInnerHTML={{ __html: text('Microsoft.VSTS.Common.AcceptanceCriteria') }}
                                                    />
                                                </div>
                                            )}
                                        </div>

                                        {/* Sidebar */}
                                        <div className="space-y-6 border-l pl-6">
                                            <div>
                                                <h3 className="text-sm font-semibold mb-4">Status</h3>
                                                {renderField('State', text('System.State'))}
                                                {renderField('Reason', text('System.Reason'))}
                                                {renderField('Area Path', text('System.AreaPath'))}
                                                {renderField('Iteration', text('System.IterationPath'))}
                                            </div>
                                            
                                            <Separator />
                                            
                                            <div>
                                                <h3 className="text-sm font-semibold mb-4">People</h3>
                                                <div className="flex flex-col gap-4">
                                                    <div className="flex items-center gap-3">
                                                        <Avatar className="h-8 w-8">
                                                            <AvatarImage src={person('System.AssignedTo')?.imageUrl} />
                                                            <AvatarFallback>{getInitials(person('System.AssignedTo')?.displayName)}</AvatarFallback>
                                                        </Avatar>
                                                        <div className="flex flex-col">
                                                            <span className="text-xs font-medium text-muted-foreground uppercase">Assigned To</span>
                                                            <span className="text-sm font-medium">{person('System.AssignedTo')?.displayName || 'Unassigned'}</span>
                                                        </div>
                                                    </div>
                                                    <div className="flex items-center gap-3">
                                                        <Avatar className="h-8 w-8">
                                                            <AvatarImage src={person('System.CreatedBy')?.imageUrl} />
                                                            <AvatarFallback>{getInitials(person('System.CreatedBy')?.displayName)}</AvatarFallback>
                                                        </Avatar>
                                                        <div className="flex flex-col">
                                                            <span className="text-xs font-medium text-muted-foreground uppercase">Created By</span>
                                                            <span className="text-sm font-medium">{person('System.CreatedBy')?.displayName}</span>
                                                        </div>
                                                    </div>
                                                </div>
                                            </div>

                                            <Separator />

                                            <div>
                                                <h3 className="text-sm font-semibold mb-4">Planning</h3>
                                                {renderField('Effort', text('Microsoft.VSTS.Scheduling.Effort') || text('Microsoft.VSTS.Scheduling.StoryPoints'))}
                                                {renderField('Remaining Work', text('Microsoft.VSTS.Scheduling.RemainingWork'))}
                                                {renderField('Priority', text('Microsoft.VSTS.Common.Priority'))}
                                            </div>
                                            
                                            <div className="pt-4 text-xs text-muted-foreground">
                                                Created: {formatDateTime(text('System.CreatedDate'))}<br/>
                                                Updated: {formatDateTime(text('System.ChangedDate'))}
                                            </div>
                                        </div>
                                    </div>
                                </ScrollArea>
                            </TabsContent>

                            <TabsContent value="history" className="flex-1 overflow-hidden m-0">
                                <ScrollArea className="h-full">
                                    <div className="p-6">
                                        {loadingHistory ? (
                                            <div className="flex flex-col items-center justify-center py-8">
                                                <Loader2 className="h-8 w-8 animate-spin text-primary mb-2" />
                                                <p className="text-sm text-muted-foreground">Loading history...</p>
                                            </div>
                                        ) : historyItems.length === 0 ? (
                                            <div className="text-center py-8 text-muted-foreground">No history found.</div>
                                        ) : (
                                            <div className="space-y-6">
                                                {historyItems.map(update => (
                                                    <div key={update.id} className="flex gap-4">
                                                        <div className="flex flex-col items-center">
                                                            <div className="w-2 h-2 rounded-full bg-primary mt-2" />
                                                            <div className="w-px h-full bg-border mt-2" />
                                                        </div>
                                                        <div className="flex-1 pb-4">
                                                            <div className="flex items-center gap-2 mb-1">
                                                                <span className="text-sm font-semibold">{update.revisedBy?.displayName || 'Unknown'}</span>
                                                                <span className="text-xs text-muted-foreground">{formatDateTime(update.revisedDate)}</span>
                                                            </div>
                                                            <div className="text-xs text-muted-foreground mb-2">
                                                                Revision {update.rev}
                                                            </div>
                                                            {update.fields && Object.keys(update.fields).length > 0 && (
                                                                <div className="bg-muted/30 rounded-md p-3 text-sm space-y-2 border">
                                                                    {Object.entries(update.fields).map(([key, value]) => (
                                                                        <div key={key} className="grid grid-cols-[1fr,2fr] gap-2">
                                                                            <span className="font-medium text-xs text-muted-foreground truncate" title={key}>
                                                                                {key.replace('System.', '').replace('Microsoft.VSTS.', '')}:
                                                                            </span>
                                                                            <div className="flex flex-col text-xs">
                                                                                {value.oldValue !== undefined && (
                                                                                    <span className="text-destructive line-through opacity-70 mb-0.5">
                                                                                        {display(value.oldValue)}
                                                                                    </span>
                                                                                )}
                                                                                <span className="text-green-600 font-medium">
                                                                                    {display(value.newValue)}
                                                                                </span>
                                                                            </div>
                                                                        </div>
                                                                    ))}
                                                                </div>
                                                            )}
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                </ScrollArea>
                            </TabsContent>

                            <TabsContent value="iframe" className="flex-1 overflow-hidden m-0 bg-white">
                                <div className="relative w-full h-full flex flex-col">
                                    <div className="bg-yellow-50 p-2 text-xs text-yellow-800 text-center border-b border-yellow-100">
                                        Note: Azure DevOps may block embedding. If this fails, use the external link.
                                    </div>
                                    <iframe 
                                        src={externalUrl} 
                                        className="w-full h-full border-0"
                                        title="Azure DevOps Embedded View"
                                        sandbox="allow-same-origin allow-scripts allow-popups allow-forms"
                                    />
                                </div>
                            </TabsContent>
                        </Tabs>
                    ) : null}
                </div>
            </DialogContent>
        </Dialog>
    );
}
