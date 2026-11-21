import type { ChannelDto, ChannelListDto, ConnectChannelInputDto } from '@repix/contracts';
import { apiRequest } from '@/lib/api-client';

const base = (workspaceId: string): string =>
  `/api/v1/workspaces/${encodeURIComponent(workspaceId)}/channels`;

export const channelsApi = {
  list(workspaceId: string, signal?: AbortSignal): Promise<ChannelListDto> {
    return apiRequest<ChannelListDto>(base(workspaceId), { signal });
  },

  connect(workspaceId: string, input: ConnectChannelInputDto): Promise<ChannelDto> {
    return apiRequest<ChannelDto>(base(workspaceId), { method: 'POST', body: input });
  },

  refresh(workspaceId: string, channelId: string): Promise<ChannelDto> {
    return apiRequest<ChannelDto>(`${base(workspaceId)}/${encodeURIComponent(channelId)}/refresh`, {
      method: 'POST',
    });
  },

  disconnect(workspaceId: string, channelId: string): Promise<ChannelDto> {
    return apiRequest<ChannelDto>(`${base(workspaceId)}/${encodeURIComponent(channelId)}`, {
      method: 'DELETE',
    });
  },
};
