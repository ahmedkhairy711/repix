import { ActionHttpMethod, ActionRiskTier, type ActionDefinitionDto } from '@repix/contracts';
import { routePermittedActions } from './tool-router.js';

function makeAction(
  slug: string,
  pathTemplate: string,
  displayNameAr: string,
  displayNameEn: string,
  riskTier: ActionRiskTier = ActionRiskTier.Tier0Read,
): ActionDefinitionDto {
  return {
    id: `act-${slug}`,
    systemId: 'sys-1',
    slug,
    displayNameAr,
    displayNameEn,
    description: `${displayNameEn} (${displayNameAr})`,
    httpMethod:
      riskTier === ActionRiskTier.Tier0Read ? ActionHttpMethod.Get : ActionHttpMethod.Post,
    pathTemplate,
    inputSchemaJson: { type: 'object', properties: {} },
    requestMappingJson: [],
    responseRootPath: null,
    errorMessagePath: null,
    serverBoundParamsJson: [],
    lookupBindingsJson: null,
    outputAllowlist: [],
    riskTier,
    requiredRoles: [],
    requiredPermissions: [],
    isEnabled: true,
    version: 1,
    createdAt: '2026-11-21T00:00:00.000Z',
    updatedAt: '2026-11-21T00:00:00.000Z',
  };
}

describe('routePermittedActions (019-copilot-pro-ux-and-routing)', () => {
  it('returns all permitted actions unchanged when catalog size is within maxTools', () => {
    const actions = [
      makeAction('list_clients', '/api/v1/clients', 'قائمة العملاء', 'List Clients'),
      makeAction('list_tasks', '/api/v1/tasks', 'قائمة المهام', 'List Tasks'),
    ];
    const routed = routePermittedActions({
      permittedActions: actions,
      prompt: 'هاتلي العملاء',
      maxTools: 16,
    });
    expect(routed).toHaveLength(2);
  });

  it('routes Arabic prompt intent, active CRM route, and recent session tools cleanly from 30+ actions', () => {
    const filler = Array.from({ length: 24 }, (_, idx) =>
      makeAction(
        `misc_resource_${String(idx)}`,
        `/api/v1/misc/${String(idx)}`,
        `إجراء إضافي ${String(idx)}`,
        `Misc Action ${String(idx)}`,
        ActionRiskTier.Tier1WriteLow,
      ),
    );
    const listShipments = makeAction(
      'list_shipments',
      '/api/v1/shipments',
      'عرض الشحنات',
      'List Shipments',
    );
    const createClientNote = makeAction(
      'add_client_note',
      '/api/v1/clients/{id}/notes',
      'إضافة ملاحظة لعميل',
      'Add Client Note',
      ActionRiskTier.Tier1WriteLow,
    );
    const listInvoices = makeAction(
      'list_invoices',
      '/api/v1/invoices',
      'عرض الفواتير',
      'List Invoices',
    );

    const routed = routePermittedActions({
      permittedActions: [...filler, listShipments, createClientNote, listInvoices],
      prompt: 'هاتلي الشحنات المفتوحة',
      pageContext: {
        route: '/clients/42',
        activeEntity: { type: 'client', id: '42' },
      },
      recentToolNames: ['list_invoices'],
      maxTools: 8,
    });

    expect(routed).toHaveLength(8);
    const slugs = routed.map((a) => a.slug);
    expect(slugs).toContain('list_shipments');
    expect(slugs).toContain('add_client_note');
    expect(slugs).toContain('list_invoices');
  });
});
