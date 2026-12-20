/** Віддалені модулі (Module Federation); їхні remoteEntry.js віддає edge. */
export const EDGE_URL = 'http://localhost:8090';

export const remotes = {
  catalog: { container: 'catalog-mfe', entry: `${EDGE_URL}/static/catalog-mfe/remoteEntry.js`, roles: ['guarantor', 'academicOffice'] },
  selection: { container: 'selection-mfe', entry: `${EDGE_URL}/static/selection-mfe/remoteEntry.js`, roles: ['student'] },
  plans: { container: 'plans-mfe', entry: `${EDGE_URL}/static/plans-mfe/remoteEntry.js`, roles: ['student', 'dean'] },
} as const;

export type RemoteName = keyof typeof remotes;
