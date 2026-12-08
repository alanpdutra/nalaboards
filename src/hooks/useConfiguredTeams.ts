import { useEffect, useState } from 'react';
import api from '@/lib/api';
import { parseList, type AdoProject, type AdoTeam, type ConfiguredTeam, type MonitoringConfig } from '@/types';

/** Saved config plus the teams selected in it, resolved through the Azure DevOps API. */
export function useConfiguredTeams() {
  const [config, setConfig] = useState<MonitoringConfig | null>(null);
  const [teams, setTeams] = useState<ConfiguredTeam[]>([]);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      const { data } = await api.get<MonitoringConfig | null>('/config');
      if (cancelled || !data) return;
      setConfig(data);
      if (!data.organization || !data.hasPatToken) return;

      const selectedTeams = parseList(data.selectedTeams);
      const projectNames = parseList(data.selectedProjects);
      if (projectNames.length === 0) return;

      const { data: projectsRes } = await api.get<{ projects: AdoProject[] }>('/ado/projects');
      const found: ConfiguredTeam[] = [];
      for (const project of projectsRes.projects.filter(p => projectNames.includes(p.name))) {
        const { data: teamsRes } = await api.get<{ teams: AdoTeam[] }>('/ado/teams', {
          params: { projectId: project.id },
        });
        found.push(
          ...teamsRes.teams.filter(t => selectedTeams.includes(t.id)).map(t => ({ ...t, projectName: project.name })),
        );
      }
      if (!cancelled) setTeams(found);
    }

    load().catch(error => console.error('Failed to load configured teams', error));
    return () => {
      cancelled = true;
    };
  }, []);

  return { config, teams };
}
