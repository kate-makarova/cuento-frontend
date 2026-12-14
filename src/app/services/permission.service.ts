import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from './api.service';
import { EntityAccess, EntitySubjectType, PermissionMatrixResponse, PermissionMatrixSave } from '../models/Permission';

@Injectable({ providedIn: 'root' })
export class PermissionService {
  private apiService = inject(ApiService);

  getPermissionMatrix(): Observable<PermissionMatrixResponse> {
    return this.apiService.get<PermissionMatrixResponse>('permission-matrix/get');
  }

  savePermissionMatrix(save: PermissionMatrixSave) {
    return this.apiService.post('permission-matrix/update', save);
  }

  getEntityAccess(entityType: string, entityId: number): Observable<EntityAccess> {
    return this.apiService.get<EntityAccess>(`entity-access/${entityType}/${entityId}`);
  }

  grantEntityAccess(entityType: string, entityId: number, subjectType: EntitySubjectType, subjectId: number, action: string): Observable<EntityAccess> {
    return this.apiService.post<EntityAccess>(`entity-access/${entityType}/${entityId}/grant`,
      { subject_type: subjectType, subject_id: subjectId, action });
  }

  revokeEntityAccess(grantId: number): Observable<EntityAccess> {
    return this.apiService.post<EntityAccess>(`entity-access/delete/${grantId}`, {});
  }
}
