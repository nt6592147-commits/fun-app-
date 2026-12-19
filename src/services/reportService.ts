import { handleSupabaseError, OperationType } from '../lib/errors';
import { callTrustedBackend, supabase } from '../lib/supabase';
import type { ModerationReport, ReportReason, ReportStatus } from '../types';

function mapReportRow(row: Record<string, unknown>): ModerationReport {
  return {
    id: String(row.id || ''),
    messageId: String(row.message_id || ''),
    reporterId: String(row.reporter_id || ''),
    reportedUsername: String(row.reported_username || ''),
    reason: (row.reason as ReportReason) || 'other',
    details: String(row.details || ''),
    status: (row.status as ReportStatus) || 'open',
    createdAt: row.created_at ? new Date(String(row.created_at)) : new Date(),
    updatedAt: row.updated_at ? new Date(String(row.updated_at)) : new Date(),
  };
}

export async function reportMessage(input: {
  messageId: string;
  reporterId: string;
  reportedUsername: string;
  reason: ReportReason;
  details: string;
}): Promise<void> {
  const { error: reportErr } = await supabase.from('reports').insert({
    message_id: input.messageId,
    reporter_id: input.reporterId,
    reported_username: input.reportedUsername.toLowerCase(),
    reason: input.reason,
    details: input.details.trim().slice(0, 400),
    status: 'open',
  });

  if (reportErr) {
    handleSupabaseError(reportErr, OperationType.CREATE, 'reports');
  }

  const { error: msgErr } = await supabase
    .from('messages')
    .update({ is_reported: true })
    .eq('id', input.messageId);

  if (msgErr) {
    handleSupabaseError(msgErr, OperationType.UPDATE, 'messages');
  }
}

export async function listReportsAdmin(): Promise<ModerationReport[]> {
  const res = await callTrustedBackend<{ reports?: Record<string, unknown>[] }>({
    functionName: 'admin-actions',
    apiPath: '/api/admin/actions',
    body: { action: 'list-reports' },
  });
  if (!res.ok) {
    throw new Error(res.data.error || 'Could not load reports.');
  }
  return (res.data.reports || []).map(mapReportRow);
}

export async function updateReportStatusAdmin(
  id: string,
  status: ReportStatus
): Promise<void> {
  const res = await callTrustedBackend<{ ok: boolean }>({
    functionName: 'admin-actions',
    apiPath: '/api/admin/actions',
    body: { action: 'update-report-status', reportId: id, status },
  });
  if (!res.ok) {
    throw new Error(res.data.error || 'Could not update report status.');
  }
}
