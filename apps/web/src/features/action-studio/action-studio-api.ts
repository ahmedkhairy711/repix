import type {
  ActionDefinitionDto,
  ActionPolicyRuleDto,
  ApprovalRequestDto,
  ApprovalRequestStatus,
  BulkToggleActionsInput,
  BulkToggleActionsResultDto,
  CommitDiscoveredActionsInput,
  CommitDiscoveredActionsResultDto,
  CreateActionDefinitionInput,
  CreateActionPolicyRuleInput,
  CreateExternalSystemInput,
  DecideApprovalInput,
  DryRunActionInput,
  DryRunActionResultDto,
  EnrichDiscoveredActionsInput,
  EnrichDiscoveredActionsResultDto,
  ExternalSystemDto,
  ExternalSystemWithSecretsDto,
  ImportOpenApiInput,
  ImportOpenApiResultDto,
  PreviewActionDiscoveryInput,
  PreviewActionDiscoveryResultDto,
  RotateExternalSystemSecretsInput,
  SystemAuditSummaryDto,
  TestSystemHandshakeResultDto,
  UpdateActionDefinitionInput,
  UpdateExternalSystemInput,
} from '@repix/contracts';
import { apiRequest, apiRequestVoid } from '@/lib/api-client';

const wsBase = (workspaceId: string): string =>
  `/api/v1/workspaces/${encodeURIComponent(workspaceId)}`;

export const actionStudioApi = {
  listSystems(workspaceId: string, signal?: AbortSignal): Promise<ExternalSystemDto[]> {
    return apiRequest<ExternalSystemDto[]>(`${wsBase(workspaceId)}/external-systems`, { signal });
  },

  createSystem(
    workspaceId: string,
    input: CreateExternalSystemInput,
  ): Promise<ExternalSystemWithSecretsDto> {
    return apiRequest<ExternalSystemWithSecretsDto>(`${wsBase(workspaceId)}/external-systems`, {
      method: 'POST',
      body: input,
    });
  },

  updateSystem(
    workspaceId: string,
    systemId: string,
    input: UpdateExternalSystemInput,
  ): Promise<ExternalSystemDto> {
    return apiRequest<ExternalSystemDto>(
      `${wsBase(workspaceId)}/external-systems/${encodeURIComponent(systemId)}`,
      { method: 'PATCH', body: input },
    );
  },

  rotateSecrets(
    workspaceId: string,
    systemId: string,
    input: RotateExternalSystemSecretsInput,
  ): Promise<ExternalSystemWithSecretsDto> {
    return apiRequest<ExternalSystemWithSecretsDto>(
      `${wsBase(workspaceId)}/external-systems/${encodeURIComponent(systemId)}/rotate-secrets`,
      { method: 'POST', body: input },
    );
  },

  testHandshake(workspaceId: string, systemId: string): Promise<TestSystemHandshakeResultDto> {
    return apiRequest<TestSystemHandshakeResultDto>(
      `${wsBase(workspaceId)}/external-systems/${encodeURIComponent(systemId)}/test-handshake`,
      { method: 'POST' },
    );
  },

  deleteSystem(workspaceId: string, systemId: string): Promise<void> {
    return apiRequestVoid(
      `${wsBase(workspaceId)}/external-systems/${encodeURIComponent(systemId)}`,
      { method: 'DELETE' },
    );
  },

  listActions(
    workspaceId: string,
    systemId: string,
    signal?: AbortSignal,
  ): Promise<ActionDefinitionDto[]> {
    return apiRequest<ActionDefinitionDto[]>(
      `${wsBase(workspaceId)}/external-systems/${encodeURIComponent(systemId)}/actions`,
      { signal },
    );
  },

  createAction(
    workspaceId: string,
    systemId: string,
    input: CreateActionDefinitionInput,
  ): Promise<ActionDefinitionDto> {
    return apiRequest<ActionDefinitionDto>(
      `${wsBase(workspaceId)}/external-systems/${encodeURIComponent(systemId)}/actions`,
      { method: 'POST', body: input },
    );
  },

  updateAction(
    workspaceId: string,
    systemId: string,
    actionId: string,
    input: UpdateActionDefinitionInput,
  ): Promise<ActionDefinitionDto> {
    return apiRequest<ActionDefinitionDto>(
      `${wsBase(workspaceId)}/external-systems/${encodeURIComponent(systemId)}/actions/${encodeURIComponent(actionId)}`,
      { method: 'PATCH', body: input },
    );
  },

  deleteAction(workspaceId: string, systemId: string, actionId: string): Promise<void> {
    return apiRequestVoid(
      `${wsBase(workspaceId)}/external-systems/${encodeURIComponent(systemId)}/actions/${encodeURIComponent(actionId)}`,
      { method: 'DELETE' },
    );
  },

  importOpenApi(
    workspaceId: string,
    systemId: string,
    input: ImportOpenApiInput,
  ): Promise<ImportOpenApiResultDto> {
    return apiRequest<ImportOpenApiResultDto>(
      `${wsBase(workspaceId)}/external-systems/${encodeURIComponent(systemId)}/actions/import-openapi`,
      { method: 'POST', body: input },
    );
  },

  previewDiscovery(
    workspaceId: string,
    systemId: string,
    input: PreviewActionDiscoveryInput,
  ): Promise<PreviewActionDiscoveryResultDto> {
    return apiRequest<PreviewActionDiscoveryResultDto>(
      `${wsBase(workspaceId)}/external-systems/${encodeURIComponent(systemId)}/actions/discovery/preview`,
      { method: 'POST', body: input },
    );
  },

  enrichDiscovery(
    workspaceId: string,
    systemId: string,
    input: EnrichDiscoveredActionsInput,
  ): Promise<EnrichDiscoveredActionsResultDto> {
    return apiRequest<EnrichDiscoveredActionsResultDto>(
      `${wsBase(workspaceId)}/external-systems/${encodeURIComponent(systemId)}/actions/discovery/enrich`,
      { method: 'POST', body: input },
    );
  },

  commitDiscovery(
    workspaceId: string,
    systemId: string,
    input: CommitDiscoveredActionsInput,
  ): Promise<CommitDiscoveredActionsResultDto> {
    return apiRequest<CommitDiscoveredActionsResultDto>(
      `${wsBase(workspaceId)}/external-systems/${encodeURIComponent(systemId)}/actions/discovery/commit`,
      { method: 'POST', body: input },
    );
  },

  bulkToggleActions(
    workspaceId: string,
    systemId: string,
    input: BulkToggleActionsInput,
  ): Promise<BulkToggleActionsResultDto> {
    return apiRequest<BulkToggleActionsResultDto>(
      `${wsBase(workspaceId)}/external-systems/${encodeURIComponent(systemId)}/actions/bulk-toggle`,
      { method: 'POST', body: input },
    );
  },

  getSystemAudit(
    workspaceId: string,
    systemId: string,
    signal?: AbortSignal,
  ): Promise<SystemAuditSummaryDto> {
    return apiRequest<SystemAuditSummaryDto>(
      `${wsBase(workspaceId)}/external-systems/${encodeURIComponent(systemId)}/audit`,
      { signal },
    );
  },

  dryRunAction(
    workspaceId: string,
    systemId: string,
    actionId: string,
    input: DryRunActionInput,
  ): Promise<DryRunActionResultDto> {
    return apiRequest<DryRunActionResultDto>(
      `${wsBase(workspaceId)}/external-systems/${encodeURIComponent(systemId)}/actions/${encodeURIComponent(actionId)}/dry-run`,
      { method: 'POST', body: input },
    );
  },

  listPolicyRules(
    workspaceId: string,
    actionId: string,
    signal?: AbortSignal,
  ): Promise<ActionPolicyRuleDto[]> {
    return apiRequest<ActionPolicyRuleDto[]>(
      `${wsBase(workspaceId)}/actions/${encodeURIComponent(actionId)}/policy-rules`,
      { signal },
    );
  },

  createPolicyRule(
    workspaceId: string,
    actionId: string,
    input: CreateActionPolicyRuleInput,
  ): Promise<ActionPolicyRuleDto> {
    return apiRequest<ActionPolicyRuleDto>(
      `${wsBase(workspaceId)}/actions/${encodeURIComponent(actionId)}/policy-rules`,
      { method: 'POST', body: input },
    );
  },

  deletePolicyRule(workspaceId: string, actionId: string, ruleId: string): Promise<void> {
    return apiRequestVoid(
      `${wsBase(workspaceId)}/actions/${encodeURIComponent(actionId)}/policy-rules/${encodeURIComponent(ruleId)}`,
      { method: 'DELETE' },
    );
  },

  listApprovals(
    workspaceId: string,
    status?: ApprovalRequestStatus,
    signal?: AbortSignal,
  ): Promise<ApprovalRequestDto[]> {
    const query = status ? `?status=${encodeURIComponent(status)}` : '';
    return apiRequest<ApprovalRequestDto[]>(`${wsBase(workspaceId)}/approvals${query}`, { signal });
  },

  decideApproval(
    workspaceId: string,
    approvalId: string,
    input: DecideApprovalInput,
  ): Promise<ApprovalRequestDto> {
    return apiRequest<ApprovalRequestDto>(
      `${wsBase(workspaceId)}/approvals/${encodeURIComponent(approvalId)}/decide`,
      { method: 'POST', body: input },
    );
  },
};
