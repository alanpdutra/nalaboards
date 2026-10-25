import { Button } from '@/components/ui/button';
import { Terminal } from 'lucide-react';
import { useLogStore } from '@/store/logStore';

export function LogViewer() {
  const { toggleOpen, isOpen } = useLogStore();

  return (
    <div className="fixed bottom-4 right-4 z-50">
        <Button 
            variant="outline" 
            size="icon" 
            className={`h-12 w-12 rounded-full shadow-lg bg-background border-2 transition-all duration-300 ${isOpen ? 'border-primary scale-110' : 'border-muted-foreground/20'}`}
            onClick={toggleOpen}
        >
            <Terminal className={`h-6 w-6 transition-colors ${isOpen ? 'text-primary' : 'text-muted-foreground'}`} />
        </Button>
    </div>
  );
}
