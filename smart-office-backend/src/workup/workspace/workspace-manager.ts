export type WorkspaceResourceType = 'room' | 'desk';
export interface WorkspaceResource { id: number; name: string; type: WorkspaceResourceType; status: string; floor?: string; x?: number; y?: number; capacity?: number; }
export interface WorkspaceStore {
  list(type?: WorkspaceResourceType): Promise<WorkspaceResource[]>;
  get(id: number, type: WorkspaceResourceType): Promise<WorkspaceResource | null>;
  setStatus(id: number, type: WorkspaceResourceType, status: string): Promise<WorkspaceResource>;
}

export class WorkspaceManager {
  constructor(private readonly store: WorkspaceStore) {}
  listLayout(type?: WorkspaceResourceType): Promise<WorkspaceResource[]> { return this.store.list(type); }
  getResource(id: number, type: WorkspaceResourceType): Promise<WorkspaceResource | null> { return this.store.get(id, type); }
  async setStatus(id: number, type: WorkspaceResourceType, status: string): Promise<WorkspaceResource> {
    if (!Number.isInteger(id) || id < 1 || !status.trim()) throw new Error('A valid resource id and status are required');
    return this.store.setStatus(id, type, status.trim().toUpperCase());
  }
}
