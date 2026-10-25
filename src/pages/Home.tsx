import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ArrowRight, LayoutDashboard, Settings, Activity } from 'lucide-react';
import { Link } from 'react-router-dom';

export default function Home() {
    return (
        <div className="container mx-auto p-12 max-w-5xl h-full flex flex-col items-center justify-center">
            <div className="text-center space-y-4 mb-12">
                <div className="inline-flex items-center justify-center p-3 bg-primary/10 rounded-full mb-4">
                    <Activity className="h-8 w-8 text-primary" />
                </div>
                <h1 className="text-4xl font-bold tracking-tight">Welcome to NalaBoards</h1>
                <p className="text-xl text-muted-foreground max-w-2xl mx-auto">
                    Your smart change monitor for Azure DevOps. Track work items, visualize changes, and stay in sync with your team.
                </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 w-full max-w-3xl">
                <Link to="/dashboard">
                    <Card className="h-full hover:shadow-lg transition-all hover:-translate-y-1 cursor-pointer border-primary/10 hover:border-primary/30">
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <LayoutDashboard className="h-5 w-5 text-primary" />
                                Go to Dashboard
                            </CardTitle>
                            <CardDescription>
                                View recent changes, stats, and monitor activity across your projects.
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            <Button variant="ghost" className="w-full justify-between group">
                                Open Dashboard 
                                <ArrowRight className="h-4 w-4 group-hover:translate-x-1 transition-transform" />
                            </Button>
                        </CardContent>
                    </Card>
                </Link>

                <Link to="/config">
                    <Card className="h-full hover:shadow-lg transition-all hover:-translate-y-1 cursor-pointer border-primary/10 hover:border-primary/30">
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <Settings className="h-5 w-5 text-primary" />
                                Configuration
                            </CardTitle>
                            <CardDescription>
                                Manage Azure DevOps connection, monitored projects, and sync settings.
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            <Button variant="ghost" className="w-full justify-between group">
                                Manage Settings
                                <ArrowRight className="h-4 w-4 group-hover:translate-x-1 transition-transform" />
                            </Button>
                        </CardContent>
                    </Card>
                </Link>
            </div>
            
            <div className="mt-12 text-center text-sm text-muted-foreground">
                <p>Select a team in the sidebar to filter your dashboard view.</p>
            </div>
        </div>
    );
}
