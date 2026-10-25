import { ChangesTable } from '@/components/ChangesTable';

export default function Changes() {
    return (
        <div className="container mx-auto p-6">
            <div className="flex flex-col gap-4 mb-6">
                <div className="flex flex-col gap-1">
                    <h1 className="text-3xl font-bold">Changes</h1>
                    <p className="text-muted-foreground">
                        Detailed view of all work item changes.
                    </p>
                </div>
            </div>
            
            <ChangesTable />
        </div>
    );
}
