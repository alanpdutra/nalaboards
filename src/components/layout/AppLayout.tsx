import { Outlet } from "react-router-dom";
import { Sidebar } from "./Sidebar";
import { useLogStore } from "@/store/logStore";
import { LogPanel } from "@/components/LogPanel";
import { LogViewer } from "@/components/LogViewer";
import { LogManager } from "@/components/LogManager";

export function AppLayout() {
    const { isOpen } = useLogStore();

    return (
        <div className="flex h-screen overflow-hidden bg-background text-foreground">
            {/* Sidebar */}
            <Sidebar />

            {/* Main Content */}
            <div className="flex-1 flex flex-col h-full overflow-hidden transition-all duration-300 relative">
                <main className="flex-1 overflow-auto bg-slate-50 dark:bg-slate-950/50">
                    <Outlet />
                </main>
            </div>
            
            {/* Log Panel Overlay */}
            {isOpen && (
                <div className="h-full border-l animate-in slide-in-from-right duration-300 w-[400px] bg-background shadow-xl absolute right-0 top-0 z-50">
                    <LogPanel />
                </div>
            )}
            
            <LogViewer />
            <LogManager />
        </div>
    );
}
